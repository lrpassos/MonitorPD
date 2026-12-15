import { HttpError } from './api';
import { db, TZ } from './db';
import { KIND_LABEL } from './format';
import type { Outage, Report, ReportRow } from './types';

export async function monthlyReport(month: string): Promise<Report> {
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(month)) throw new HttpError(400, 'Mês inválido.');
  const [y, m] = month.split('-').map(Number);
  const next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  return { month, ...(await periodReport(`${month}-01`, next)) };
}

/** Relatório de um período de dias inteiros no fuso do app: de d0 (incluso) a d1 (excluso), datas AAAA-MM-DD. */
export async function periodReport(d0: string, d1: string): Promise<Omit<Report, 'month'>> {
  const sql = await db();
  const first = d0;
  const rows = await sql<(Omit<ReportRow, 'outages'> & { elapsedS: number; latSum: number; okChecks: number })[]>`
    with p as (
      select d0, d1, d0::timestamp at time zone ${TZ} as t0, d1::timestamp at time zone ${TZ} as t1
      from (select ${first}::date as d0, ${d1}::date as d1) x
    ), s as (
      select target_id, sum(monitored_s) as monitored_s, sum(offline_s) as offline_s, sum(maint_s) as maint_s, sum(lat_sum) as lat_sum,
             sum(ok_checks)::int as ok_checks, max(lat_max) as max_latency
      from np_daily, p where day >= p.d0 and day < p.d1 group by target_id
    ), i as (
      select target_id, count(*)::int as incidents,
             (count(*) filter (where diagnosis = 'sem_resposta'))::int as sem_resposta,
             (count(*) filter (where diagnosis = 'latencia_alta'))::int as latencia_alta,
             (count(*) filter (where diagnosis = 'oscilacao'))::int as oscilacao
      from np_incidents, p where started_at >= p.t0 and started_at < p.t1 group by target_id
    )
    select t.id, t.name, t.kind, t.host,
           coalesce(s.monitored_s, 0) as monitored_s, coalesce(s.offline_s, 0) as offline_s, coalesce(s.maint_s, 0) as maint_s,
           coalesce(s.lat_sum, 0) as lat_sum, coalesce(s.ok_checks, 0) as ok_checks, s.max_latency,
           coalesce(i.incidents, 0) as incidents, coalesce(i.sem_resposta, 0) as sem_resposta,
           coalesce(i.latencia_alta, 0) as latencia_alta, coalesce(i.oscilacao, 0) as oscilacao,
           extract(epoch from least(now(), p.t1) - greatest(t.created_at, p.t0))::float8 as elapsed_s
    from np_targets t cross join p
    left join s on s.target_id = t.id left join i on i.target_id = t.id
    where t.created_at < p.t1 order by t.name`;

  // Cada queda que tocou o período, cortada nas bordas dele (a que segue aberta vai até agora).
  const outages = await sql<(Outage & { targetId: string })[]>`
    with p as (
      select ${first}::date::timestamp at time zone ${TZ} as t0, ${d1}::date::timestamp at time zone ${TZ} as t1
    )
    select i.target_id, i.started_at, i.ended_at,
           greatest(0, extract(epoch from least(coalesce(i.ended_at, now()), p.t1) - greatest(i.started_at, p.t0)))::float8 as seconds
    from np_incidents i, p
    where i.diagnosis = 'sem_resposta' and i.started_at < p.t1 and coalesce(i.ended_at, now()) > p.t0
    order by i.started_at`;
  const byTarget = new Map<string, Outage[]>();
  for (const { targetId, ...o } of outages) byTarget.set(targetId, [...(byTarget.get(targetId) ?? []), o]);

  const sum = (f: (r: (typeof rows)[number]) => number) => rows.reduce((a, r) => a + f(r), 0);
  const monitored = sum((r) => r.monitoredS);
  const offlineS = sum((r) => r.offlineS);
  const okChecks = sum((r) => r.okChecks);
  return {
    generatedAt: new Date().toISOString(),
    rows: rows.map(({ elapsedS, latSum, okChecks: ok, ...r }) => ({
      ...r,
      uptime: r.monitoredS > 0 ? 1 - r.offlineS / r.monitoredS : null,
      coverage: elapsedS > 0 ? Math.min(1, (r.monitoredS + r.maintS) / elapsedS) : null,
      avgLatency: ok > 0 ? latSum / ok : null,
      outages: byTarget.get(r.id) ?? [],
    })),
    totals: {
      uptime: monitored > 0 ? 1 - offlineS / monitored : null,
      offlineS,
      maintS: sum((r) => r.maintS),
      avgLatency: okChecks > 0 ? sum((r) => r.latSum) / okChecks : null,
      maxLatency: rows.reduce<number | null>((a, r) => (r.maxLatency === null ? a : Math.max(a ?? 0, r.maxLatency)), null),
      incidents: sum((r) => r.incidents),
    },
  };
}

/** CSV no padrão do Excel em português (ponto e vírgula, vírgula decimal, acentos). */
export function reportCsv(r: Report): string {
  const num = (v: number | null, d: number) => (v === null ? '' : v.toFixed(d).replace('.', ','));
  const pct = (v: number | null, d: number) => num(v === null ? null : v * 100, d);
  const text = (v: string) => {
    const safe = /^[=+\-@\t]/.test(v) ? `'${v}` : v; // impede que o Excel execute o texto como fórmula
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const head = ['Ponto', 'Equipamento', 'IP externo', 'Disponibilidade (%)', 'Tempo offline (min)', 'Em manutenção (min)', 'Latência média (ms)', 'Pico de latência (ms)',
    'Incidentes', 'Sem resposta', 'Latência alta', 'Oscilação', 'Cobertura do monitoramento (%)'];
  const lines = r.rows.map((x) => [
    text(x.name), KIND_LABEL[x.kind], text(x.host), pct(x.uptime, 3), num(x.offlineS / 60, 1), num(x.maintS / 60, 1),
    num(x.avgLatency, 1), num(x.maxLatency, 1), x.incidents, x.semResposta, x.latenciaAlta, x.oscilacao, pct(x.coverage, 1),
  ]);
  return '﻿' + [head, ...lines].map((l) => l.join(';')).join('\r\n');
}
