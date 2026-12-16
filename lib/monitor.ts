import type postgres from 'postgres';
import { db, TZ } from './db';
import { diagnose, explain, summarize, WINDOW } from './diagnosis';
import { duration } from './format';
import { alertText, notify } from './notify';
import { pushTo, repeatAlarms } from './push';
import { InconclusiveError, probe, selfOnline, type ProbeResult } from './probe';
import { cleanupTraffic } from './traffic';
import type { Reading, Status, Target } from './types';

const BATCH = 50;
const BUDGET_MS = 8_000; // não começa lote novo depois disso (agendadores costumam esperar só 30 s)
const MAX_ALERTS = 2; // por ponto, dentro da janela anti-repetição

export const debounceMin = () => Math.max(1, Number(process.env.ALERT_DEBOUNCE_MINUTES) || 15);

interface PendingAlert {
  id: number;
  text: string;
  targetId: string;
  from: Status;
  to: Status;
}

/** Tempo coberto por esta leitura. Se a verificação automática parou, o buraco não conta. */
function coveredSeconds(t: Target, at: Date): number {
  if (!t.lastCheckAt || new Date(t.lastCheckAt) < new Date(t.baselineAt)) return 0;
  return Math.max(0, Math.min((at.getTime() - new Date(t.lastCheckAt).getTime()) / 1000, t.intervalMin * 120));
}

/** Em manutenção: mostra se está respondendo, mas não gera incidente, alerta nem queda no relatório. */
async function recordMaintenance(tx: postgres.TransactionSql, t: Target, result: ProbeResult, at: Date) {
  await tx`insert into np_daily as d (target_id, day, maint_s)
    values (${t.id}, (${at}::timestamptz at time zone ${TZ})::date, ${coveredSeconds(t, at)})
    on conflict (target_id, day) do update set maint_s = d.maint_s + excluded.maint_s`;
  await tx`update np_targets set last_check_at = ${at}, last_latency_ms = ${result.latencyMs}, last_error = ${result.error} where id = ${t.id}`;
}

/** Grava a leitura, atualiza status, incidente e resumo do dia. Devolve o alerta a enviar, se houver. */
async function record(probed: Target, result: ProbeResult): Promise<PendingAlert | null> {
  const sql = await db();
  return sql.begin(async (tx): Promise<PendingAlert | null> => {
    const [t] = await tx<Target[]>`select * from np_targets where id = ${probed.id} for update`;
    // Pausado ou alterado enquanto a verificação rodava: descarta.
    if (!t || !t.active || t.host !== probed.host || t.port !== probed.port || t.method !== probed.method) return null;

    const at = new Date();
    const maintUntil = t.maintUntil && new Date(t.maintUntil);
    if (maintUntil && maintUntil > at) {
      await recordMaintenance(tx, t, result, at);
      return null;
    }
    if (maintUntil) {
      // Acabou o tempo de manutenção: recomeça a análise a partir desta leitura.
      Object.assign(t, { status: 'unknown', diagnosis: null, notifiedStatus: 'unknown', baselineAt: at });
      await tx`update np_targets set maint_until = null, baseline_at = ${at} where id = ${t.id}`;
    }
    await tx`insert into np_readings (target_id, at, ok, latency_ms, error)
      values (${t.id}, ${at}, ${result.ok}, ${result.latencyMs}, ${result.error})`;
    // Quem volta de uma queda recomeça do zero: as falhas antigas não contam mais na análise.
    let recent = await tx<Reading[]>`select at, ok, latency_ms, error from np_readings
      where target_id = ${t.id} and at >= ${t.baselineAt}
        and at >= coalesce((select max(ended_at) from np_incidents where target_id = ${t.id} and diagnosis = 'sem_resposta'), '-infinity')
      order by at desc, id desc limit ${WINDOW}`;
    if (t.status === 'offline' && result.ok) recent = recent.slice(0, 1) as typeof recent;

    const covered = coveredSeconds(t, at);
    await tx`insert into np_daily as d (target_id, day, checks, ok_checks, lat_sum, lat_max, monitored_s, offline_s)
      values (${t.id}, (${at}::timestamptz at time zone ${TZ})::date, 1, ${result.ok ? 1 : 0}, ${result.latencyMs ?? 0},
              ${result.latencyMs}, ${covered}, ${result.ok ? 0 : covered})
      on conflict (target_id, day) do update set
        checks = d.checks + 1, ok_checks = d.ok_checks + excluded.ok_checks, lat_sum = d.lat_sum + excluded.lat_sum,
        lat_max = greatest(d.lat_max, excluded.lat_max), monitored_s = d.monitored_s + excluded.monitored_s,
        offline_s = d.offline_s + excluded.offline_s`;

    const v = diagnose(t, recent);
    const summary = v.diagnosis ? summarize(v.diagnosis, t, recent) : '';
    if (v.status !== t.status || v.diagnosis !== t.diagnosis) {
      await tx`update np_incidents set ended_at = greatest(started_at, ${v.since}::timestamptz)
        where target_id = ${t.id} and ended_at is null`;
      if (v.diagnosis) {
        await tx`insert into np_incidents (target_id, status, diagnosis, started_at, summary)
          values (${t.id}, ${v.status}, ${v.diagnosis}, ${v.since}, ${summary})`;
      }
    }

    // Compara com o último status AVISADO (e não com o anterior): assim, um alerta
    // segurado pela janela anti-repetição sai depois, se o problema continuar.
    let notified = t.notifiedStatus;
    let pending: PendingAlert | null = null;
    if (notified === 'unknown' && v.status === 'online') {
      notified = 'online'; // ponto novo e saudável: não há o que avisar
    } else if (v.status !== notified && v.status !== 'unknown') {
      const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from np_alerts
        where target_id = ${t.id} and at > ${new Date(at.getTime() - debounceMin() * 60_000)}`;
      if (n < MAX_ALERTS) {
        const event = v.status === 'offline' ? 'queda' : v.status === 'degraded' ? 'degradacao' : 'recuperacao';
        const [problem] = await tx<{ seconds: number }[]>`select extract(epoch from ended_at - started_at)::float8 as seconds
          from np_incidents where target_id = ${t.id} and ended_at is not null order by ended_at desc, id desc limit 1`;
        const back = [
          problem && `O problema durou ${duration(problem.seconds)}.`,
          result.latencyMs !== null && `Resposta atual: ${Math.round(result.latencyMs)} ms.`,
        ].filter(Boolean).join(' ');
        const text = v.diagnosis
          ? alertText(event, t, at, explain(v.diagnosis, t.kind).title, summary)
          : alertText(event, t, at, 'Ponto respondendo normalmente', back || 'Normalizado.');
        const [row] = await tx<{ id: number }[]>`insert into np_alerts (target_id, event, at, message)
          values (${t.id}, ${event}, ${at}, ${text}) returning id::int`;
        pending = { id: row.id, text, targetId: t.id, from: notified, to: v.status };
        notified = v.status;
        if (event !== 'recuperacao') await tx`update np_targets set alarm_at = ${at} where id = ${t.id}`;
      }
    }

    await tx`update np_targets set status = ${v.status}, diagnosis = ${v.diagnosis}, notified_status = ${notified},
      last_check_at = ${at}, last_latency_ms = ${result.latencyMs}, last_error = ${result.error} where id = ${t.id}`;
    // Falhou: descansa e faz outra rodada no próximo minuto, até voltar, mesmo com intervalo maior.
    if (!result.ok) await tx`update np_targets set next_check_at = least(next_check_at, now() + interval '30 seconds') where id = ${t.id}`;
    return pending;
  });
}

async function deliver(a: PendingAlert) {
  const sql = await db();
  const [r, devices] = await Promise.all([notify(a.text), pushTo('all')]);
  await sql`update np_alerts set telegram = ${r.telegram}, whatsapp = ${r.whatsapp}, push = ${devices} where id = ${a.id}`;
  // Nenhum canal entregou: volta o status avisado, para tentar de novo.
  if (r.undelivered && !devices) {
    await sql`update np_targets set notified_status = ${a.from} where id = ${a.targetId} and notified_status = ${a.to}`;
  }
}

interface Outcome {
  target: Target;
  result?: ProbeResult;
  problem?: string;
}

async function check(target: Target): Promise<Outcome> {
  try {
    return { target, result: await probe(target) };
  } catch (e) {
    if (!(e instanceof InconclusiveError)) console.error('[probe]', e);
    return { target, problem: e instanceof Error ? e.message : 'Erro na verificação' };
  }
}

async function save(o: Outcome) {
  try {
    if (o.result) {
      const alert = await record(o.target, o.result);
      if (alert) await deliver(alert);
    } else {
      const sql = await db();
      await sql`update np_targets set last_error = ${o.problem ?? null} where id = ${o.target.id}`;
    }
  } catch (e) {
    console.error('[monitor]', o.target.id, e);
    o.problem = 'Erro ao gravar a leitura';
  }
}

async function checkAll(targets: Target[]): Promise<Outcome[]> {
  let outcomes = await Promise.all(targets.map(check));
  // Houve falha? Confirma que a internet do próprio MonitorPD está boa antes de acusar.
  if (outcomes.some((o) => o.result && !o.result.ok) && !(await selfOnline())) {
    outcomes = outcomes.map((o) =>
      o.result && !o.result.ok ? { target: o.target, problem: 'O MonitorPD ficou sem internet e a leitura foi descartada' } : o,
    );
  }
  await Promise.all(outcomes.map(save));
  return outcomes;
}

/** Rodada automática: verifica todos os pontos cujo intervalo venceu. */
export async function runDue() {
  const sql = await db();
  const t0 = Date.now();
  await repeatAlarms();
  let checked = 0;
  let failed = 0;
  let problems = 0;
  do {
    // A reserva é atômica: duas rodadas ao mesmo tempo não repetem o mesmo ponto.
    const due = await sql<Target[]>`update np_targets
      set next_check_at = now() + interval_min * interval '1 minute' - interval '15 seconds'
      where id in (select id from np_targets where active and next_check_at <= now()
                   order by next_check_at limit ${BATCH} for update skip locked)
      returning *`;
    if (!due.length) break;
    for (const o of await checkAll(due)) {
      checked++;
      if (o.result && !o.result.ok) failed++;
      if (o.problem) problems++;
    }
  } while (Date.now() - t0 < BUDGET_MS);
  await sql`insert into np_meta (key, at) values ('cron', now()) on conflict (key) do update set at = now()`;
  return { checked, failed, problems, ms: Date.now() - t0 };
}

/** Verificação manual de um ponto. */
export async function runOne(target: Target): Promise<{ result?: ProbeResult; problem?: string }> {
  const [{ result, problem }] = await checkAll([target]);
  return { result, problem };
}

/**
 * Limpeza diária. Prazos: leituras detalhadas 15 dias (RETENTION_DAYS), tráfego 15 dias,
 * alertas 6 meses, incidentes e resumo por dia 18 meses. Incidente em aberto nunca é apagado.
 */
export async function cleanup() {
  const sql = await db();
  const days = Math.max(2, Number(process.env.RETENTION_DAYS) || 15);
  const readings = await sql`delete from np_readings where at < now() - ${days}::int * interval '1 day'`;
  await sql`delete from np_alerts where at < now() - interval '6 months'`;
  const incidents = await sql`delete from np_incidents where ended_at is not null and ended_at < now() - interval '18 months'`;
  const daily = await sql`delete from np_daily where day < (now() at time zone ${TZ})::date - interval '18 months'`;
  return { removed: readings.count, incidents: incidents.count, daily: daily.count, traffic: await cleanupTraffic() };
}
