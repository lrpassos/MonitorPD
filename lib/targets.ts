import { HttpError } from './api';
import { db, TZ } from './db';
import { explain, metricsOf, summarize, WINDOW } from './diagnosis';
import { inMaintenance, OPEN_YEAR } from './format';
import { cleanHost, HostError, resolvePublic } from './ip';
import { channels } from './notify';
import { createMaintenanceService } from './services';
import type { DayStat, DiagnosisType, Incident, Kind, Method, Overview, OverviewTarget, Reading, Target, TargetDetail, TargetInput } from './types';

const KINDS: Kind[] = ['mikrotik', 'roteador', 'roteador_camera', 'ont_camera', 'outro'];
const METHODS: Method[] = ['tcp', 'http', 'https', 'icmp'];
const INTERVALS = [1, 2, 5, 10, 15, 30, 60];

function int(v: unknown, min: number, max: number, label: string): number {
  const n = v === '' || v === null ? NaN : Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new HttpError(400, `${label}: use um número de ${min} a ${max}.`);
  return n;
}

export async function parseInput(b: Record<string, unknown>): Promise<TargetInput> {
  const name = String(b.name ?? '').trim();
  if (!name || name.length > 80) throw new HttpError(400, 'Informe o nome do ponto (até 80 letras).');
  const kind = b.kind as Kind;
  const method = b.method as Method;
  if (!KINDS.includes(kind)) throw new HttpError(400, 'Tipo de equipamento inválido.');
  if (!METHODS.includes(method)) throw new HttpError(400, 'Método de checagem inválido.');
  const port = b.port === null || b.port === undefined || b.port === '' ? null : int(b.port, 1, 65535, 'Porta');
  if (method === 'tcp' && !port) throw new HttpError(400, 'Informe a porta para a checagem TCP.');
  if (method === 'icmp' && !port && !channels().probe) {
    throw new HttpError(400, 'O ping precisa do worker externo (PROBE_URL). Sem ele, informe uma porta reserva ou use TCP.');
  }
  const intervalMin = Number(b.intervalMin);
  if (!INTERVALS.includes(intervalMin)) throw new HttpError(400, 'Intervalo inválido.');
  let host: string;
  try {
    host = cleanHost(b.host);
    await resolvePublic(host);
  } catch (e) {
    if (e instanceof HostError) throw new HttpError(400, e.message);
    throw e;
  }
  return {
    name,
    kind,
    host,
    method,
    port,
    intervalMin,
    latencyLimitMs: int(b.latencyLimitMs, 5, 3000, 'Limite de latência'),
    failureLimit: int(b.failureLimit, 1, WINDOW, 'Falhas seguidas'),
    flapLimit: int(b.flapLimit, 2, WINDOW - 1, 'Limite de oscilação'),
    refusedIsUp: b.refusedIsUp !== false,
    trafficIface: kind === 'mikrotik' ? cleanIface(b.trafficIface) : null,
  };
}

/** Nome da interface vai dentro do script do MikroTik: só caracteres que não quebram o script. */
function cleanIface(v: unknown): string | null {
  const s = String(v ?? '').trim();
  if (!s) return null;
  if (s.length > 64 || !/^[\w.\-/@:+()<> ]+$/.test(s)) {
    throw new HttpError(400, 'Interface WAN: use o nome exato da interface no MikroTik (letras, números, - _ . /), até 64 caracteres.');
  }
  return s;
}

/** Tira do ponto o que não vai para a tela (hash do token e contadores brutos). */
export function publicTarget(t: Target): Target {
  const { trafficToken, trafficRx, trafficTx, ...rest } = t as Target & { trafficToken?: string | null; trafficRx?: unknown; trafficTx?: unknown };
  void trafficRx;
  void trafficTx;
  return { ...rest, trafficOn: !!trafficToken };
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function getTarget(id: string): Promise<Target> {
  if (UUID.test(id)) {
    const sql = await db();
    const [t] = await sql<Target[]>`select * from np_targets where id = ${id}`;
    if (t) return t;
  }
  throw new HttpError(404, 'Ponto não encontrado.');
}

export async function createTarget(i: TargetInput): Promise<Target> {
  const sql = await db();
  const [t] = await sql<Target[]>`insert into np_targets
    (name, kind, host, method, port, interval_min, latency_limit_ms, failure_limit, flap_limit, refused_is_up, traffic_iface)
    values (${i.name}, ${i.kind}, ${i.host}, ${i.method}, ${i.port}, ${i.intervalMin}, ${i.latencyLimitMs},
            ${i.failureLimit}, ${i.flapLimit}, ${i.refusedIsUp}, ${i.trafficIface}) returning *`;
  return t;
}

/** Pausa ou ativa, recomeçando a análise do zero. Também usada quando o endereço muda (aí a manutenção continua). */
export async function setActive(id: string, active: boolean) {
  const sql = await db();
  await sql.begin(async (tx) => {
    await tx`update np_targets set active = ${active}, status = 'unknown', diagnosis = null, notified_status = 'unknown',
      baseline_at = now(), next_check_at = now(), last_error = null, last_latency_ms = null,
      maint_until = case when ${active} and active then maint_until end where id = ${id}`;
    await tx`update np_incidents set ended_at = now() where target_id = ${id} and ended_at is null`;
  });
}

/** Tempos aceitos, em minutos. Zero é "até eu encerrar". */
const MAINTENANCE = [0, 30, 60, 120, 240];

/** Inicia a manutenção ou, com null, encerra. Nos dois casos a análise recomeça do zero. */
export async function setMaintenance(t: Target, minutes: unknown) {
  if (!t.active) throw new HttpError(409, 'O ponto está pausado.');
  if (minutes !== null && !MAINTENANCE.includes(minutes as number)) throw new HttpError(400, 'Tempo de manutenção inválido.');
  const until = minutes === null ? null : minutes === 0 ? new Date(Date.UTC(OPEN_YEAR, 5, 1)) : new Date(Date.now() + (minutes as number) * 60_000);
  await setActive(t.id, true);
  const sql = await db();
  await sql`update np_targets set maint_until = ${until} where id = ${t.id}`;
  // Só ao entrar em manutenção (mudar o prazo de uma que já está ativa não cria outro).
  if (until && !inMaintenance(t)) await createMaintenanceService(t);
}

/** Nome e descrição do ponto (permissão "Editar nome e descrição dos pontos"). Descrição vazia apaga. */
export async function setNameAndDescription(id: string, name: unknown, description: unknown) {
  const n = typeof name === 'string' ? name.trim() : '';
  if (!n || n.length > 80) throw new HttpError(400, 'Informe o nome do ponto (até 80 letras).');
  if (description !== null && description !== undefined && typeof description !== 'string') throw new HttpError(400, 'Descrição inválida.');
  const text = (description ?? '').trim();
  if (text.length > 1000) throw new HttpError(400, 'A descrição pode ter até 1000 caracteres.');
  const sql = await db();
  await sql`update np_targets set name = ${n}, description = ${text || null} where id = ${id}`;
}

export async function updateTarget(old: Target, i: TargetInput) {
  const sql = await db();
  await sql`update np_targets set name = ${i.name}, kind = ${i.kind}, host = ${i.host}, method = ${i.method}, port = ${i.port},
    interval_min = ${i.intervalMin}, latency_limit_ms = ${i.latencyLimitMs}, failure_limit = ${i.failureLimit},
    flap_limit = ${i.flapLimit}, refused_is_up = ${i.refusedIsUp}, next_check_at = now(),
    traffic_iface = ${i.trafficIface},
    -- trocou a interface (ou deixou de ser MikroTik): o script antigo lê a interface errada, então precisa gerar outro
    traffic_rx = case when traffic_iface is not distinct from ${i.trafficIface}::text then traffic_rx end,
    traffic_tx = case when traffic_iface is not distinct from ${i.trafficIface}::text then traffic_tx end,
    traffic_token = case when traffic_iface is not distinct from ${i.trafficIface}::text then traffic_token end
    where id = ${old.id}`;
  const moved = old.host !== i.host || old.method !== i.method || old.port !== i.port || old.refusedIsUp !== i.refusedIsUp;
  if (moved) await setActive(old.id, old.active);
}

export async function deleteTarget(id: string) {
  const sql = await db();
  await sql`delete from np_targets where id = ${id}`;
}

const newestFirst = (r: Reading[]) => [...r].reverse().slice(0, WINDOW);

export async function overview(): Promise<Overview> {
  const sql = await db();
  const [targets, readings, months, [meta], marks] = await Promise.all([
    sql<Target[]>`select * from np_targets order by name`,
    sql<(Reading & { targetId: string })[]>`select r.target_id, r.at, r.ok, r.latency_ms, r.error from np_targets t
      cross join lateral (select * from np_readings where target_id = t.id and at >= t.baseline_at order by at desc, id desc limit 30) r
      order by r.at, r.id`,
    sql<{ targetId: string; monitored: number; offline: number }[]>`select target_id, sum(monitored_s) as monitored, sum(offline_s) as offline
      from np_daily where day >= date_trunc('month', now() at time zone ${TZ})::date group by target_id`,
    sql<{ at: string }[]>`select at from np_meta where key = 'cron'`,
    // ocorrências que tocaram o dia de hoje (começou, terminou ou segue aberta); à meia-noite somem sozinhas.
    // "last" = tipo da mais recente (cor do card); "kinds" = todos os tipos do dia (filtros)
    sql<{ targetId: string; last: DiagnosisType; kinds: DiagnosisType[] }[]>`select target_id,
        (array_agg(diagnosis order by started_at desc, id desc))[1] as last,
        array_agg(distinct diagnosis) as kinds
      from np_incidents
      where coalesce(ended_at, now()) >= (date_trunc('day', now() at time zone ${TZ}) at time zone ${TZ})
      group by target_id`,
  ]);
  const dayMarks = new Map(marks.map((m) => [m.targetId, m]));
  const ratio = (m: number, off: number) => (m > 0 ? 1 - off / m : null);
  const byTarget = new Map<string, Reading[]>(targets.map((t) => [t.id, []]));
  for (const { targetId, ...r } of readings) byTarget.get(targetId)?.push(r);
  return {
    lastCronAt: meta?.at ?? null,
    uptimeMonth: ratio(months.reduce((a, m) => a + m.monitored, 0), months.reduce((a, m) => a + m.offline, 0)),
    targets: targets.map((t): OverviewTarget => {
      const list = byTarget.get(t.id) ?? [];
      const m = months.find((x) => x.targetId === t.id);
      return {
        ...publicTarget(t),
        readings: list,
        uptimeMonth: m ? ratio(m.monitored, m.offline) : null,
        summary: t.diagnosis ? summarize(t.diagnosis, t, newestFirst(list)) : null,
        dayMark: dayMarks.get(t.id)?.last ?? null,
        dayKinds: dayMarks.get(t.id)?.kinds ?? [],
      };
    }),
  };
}

/**
 * Lista de incidentes. Os já encerrados antes da última "limpeza" ficam de fora da lista,
 * mas continuam no banco: o relatório, o semanal e o "dias sem ocorrência" dependem deles.
 */
export async function incidents(targetId: string | null, limit: number): Promise<Incident[]> {
  const sql = await db();
  return sql<Incident[]>`select i.id::int, i.target_id, t.name as target_name, t.host, t.kind, i.status, i.diagnosis, i.started_at, i.ended_at, i.summary
    from np_incidents i join np_targets t on t.id = i.target_id
    where (i.ended_at is null or i.ended_at > coalesce((select at from np_meta where key = 'incidents_cleared'), '-infinity'))
    ${targetId ? sql`and i.target_id = ${targetId}` : sql``}
    order by i.ended_at is null desc, i.started_at desc limit ${limit}`;
}

/** Limpa o histórico da tela de Incidentes (os abertos continuam aparecendo). */
export async function clearIncidents() {
  const sql = await db();
  await sql`insert into np_meta (key, at) values ('incidents_cleared', now()) on conflict (key) do update set at = now()`;
}

export async function detail(id: string): Promise<TargetDetail> {
  const target = await getTarget(id);
  const sql = await db();
  const [readings, days, list] = await Promise.all([
    sql<Reading[]>`select at, ok, latency_ms, error from np_readings
      where target_id = ${id} and at > now() - interval '24 hours' order by at, id`,
    sql<DayStat[]>`select to_char(g, 'YYYY-MM-DD') as day, coalesce(d.offline_s, 0) as offline_s, coalesce(d.maint_s, 0) as maint_s,
        case when d.monitored_s > 0 then 1 - d.offline_s / d.monitored_s end as uptime
      from generate_series((now() at time zone ${TZ})::date - 29, (now() at time zone ${TZ})::date, interval '1 day') g
      left join np_daily d on d.day = g::date and d.target_id = ${id} order by g`,
    incidents(id, 20),
  ]);
  const current = readings.filter((r) => new Date(r.at) >= new Date(target.baselineAt));
  return {
    target: publicTarget(target),
    readings,
    days,
    incidents: list,
    metrics: metricsOf(readings),
    diagnosis: target.diagnosis ? explain(target.diagnosis, target.kind) : null,
    summary: target.diagnosis ? summarize(target.diagnosis, target, newestFirst(current)) : null,
  };
}
