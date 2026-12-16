import { createHash, randomBytes } from 'node:crypto';
import { HttpError } from './api';
import { db } from './db';
import type { Target, TrafficCard, TrafficData, TrafficPoint, TrafficRange } from './types';

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

/** Nome do script e do agendamento criados no MikroTik. */
const NAME = 'monitorpd-trafego';

/** Intervalo aceito entre dois envios para virar um ponto do gráfico (fora disso só guarda os contadores). */
const MIN_GAP_S = 20;
const MAX_GAP_S = 1200; // 20 min: com envio a cada 5 min, tolera até 3 envios perdidos

/** Intervalo do agendamento criado no MikroTik. */
export const SEND_EVERY_MIN = 5;

/**
 * Recebe os contadores da WAN enviados pelo MikroTik ({ rx, tx } em bytes, com "Authorization: Bearer token").
 * A velocidade é a diferença para o envio anterior dividida pelo tempo entre os dois.
 */
export async function ingest(req: Request) {
  const m = /^Bearer ([a-f0-9]{48})$/.exec((req.headers.get('authorization') ?? '').trim());
  if (!m) throw new HttpError(401, 'Não autorizado');
  const body = await req.json().catch(() => null) as { rx?: unknown; tx?: unknown } | null;
  const rx = Number(body?.rx);
  const tx = Number(body?.tx);
  if (!Number.isFinite(rx) || !Number.isFinite(tx) || rx < 0 || tx < 0) throw new HttpError(400, 'Envie rx e tx em bytes.');

  const sql = await db();
  const [row] = await sql<{ id: string; prevRx: string | null; prevTx: string | null; secs: number | null }[]>`
    update np_targets t set traffic_rx = ${String(Math.trunc(rx))}::bigint, traffic_tx = ${String(Math.trunc(tx))}::bigint, traffic_at = now()
    from (select id, traffic_rx, traffic_tx, traffic_at from np_targets where traffic_token = ${hash(m[1])} for update) o
    where t.id = o.id
    returning t.id, o.traffic_rx::text as prev_rx, o.traffic_tx::text as prev_tx, extract(epoch from now() - o.traffic_at)::float8 as secs`;
  if (!row) throw new HttpError(401, 'Não autorizado');

  const { prevRx, prevTx, secs } = row;
  // Sem envio anterior, intervalo estranho ou contador zerado (reinício do MikroTik): só recomeça a contagem.
  if (prevRx === null || prevTx === null || secs === null || secs < MIN_GAP_S || secs > MAX_GAP_S) return { ok: true };
  const dRx = rx - Number(prevRx);
  const dTx = tx - Number(prevTx);
  if (dRx < 0 || dTx < 0) return { ok: true };
  await sql`insert into np_traffic (target_id, at, rx_bps, tx_bps)
    values (${row.id}, now(), ${(dRx * 8) / secs}, ${(dTx * 8) / secs}) on conflict do nothing`;
  return { ok: true };
}

/** Gera um token novo (o anterior para de valer) e devolve o script para colar no terminal do MikroTik. */
export async function makeScript(t: Target, origin: string): Promise<{ script: string }> {
  if (t.kind !== 'mikrotik') throw new HttpError(400, 'O gráfico de tráfego é só para MikroTik.');
  if (!t.trafficIface) throw new HttpError(400, 'Informe a interface WAN no cadastro do ponto (Editar).');
  const token = randomBytes(24).toString('hex');
  const sql = await db();
  await sql`update np_targets set traffic_token = ${hash(token)}, traffic_rx = null, traffic_tx = null where id = ${t.id}`;

  const url = `${origin}/api/traffic`;
  // O agendamento vem antes do bloco { }: na colagem, o terminal do MikroTik às vezes engole o comando logo depois dele.
  const script = [
    `/system scheduler remove [find name="${NAME}"]`,
    `/system script remove [find name="${NAME}"]`,
    `/system scheduler add name="${NAME}" interval=${SEND_EVERY_MIN}m on-event="/system script run ${NAME}" policy=ftp,read,write,test comment="MonitorPD: grafico de trafego"`,
    `/system script add name="${NAME}" dont-require-permissions=yes comment="MonitorPD: envia o trafego da WAN" source={`,
    `:local iface "${t.trafficIface}"`,
    `:local i [/interface find name=$iface]`,
    `:if ([:len $i] = 0) do={ :log warning "MonitorPD: interface $iface nao encontrada"; :error "interface" }`,
    `:local rx [/interface get $i rx-byte]`,
    `:local tx [/interface get $i tx-byte]`,
    `:do { /tool fetch url="${url}" http-method=post http-header-field="Content-Type: application/json,Authorization: Bearer ${token}" http-data="{\\"rx\\":$rx,\\"tx\\":$tx}" output=none check-certificate=no } on-error={ :log warning "MonitorPD: falha ao enviar o trafego" }`,
    `}`,
    '',
  ].join('\n');
  return { script };
}

const RANGES: Record<TrafficRange, { hours: number; step: number }> = {
  '6h': { hours: 6, step: 60 },
  '24h': { hours: 24, step: 60 },
  '7d': { hours: 24 * 7, step: 600 },
  '15d': { hours: 24 * 15, step: 3600 },
};

export function parseRange(v: string | null): TrafficRange {
  return v && v in RANGES ? (v as TrafficRange) : '24h';
}

/** Pontos do gráfico. Em 7 e 15 dias, cada ponto é a média de 10 minutos ou de 1 hora. */
export async function trafficOf(t: Target, range: TrafficRange): Promise<TrafficData> {
  const { hours, step } = RANGES[range];
  const sql = await db();
  const since = sql`now() - ${hours}::int * interval '1 hour'`;
  const [points, [sum]] = await Promise.all([
    step === 60
      ? sql<TrafficPoint[]>`select at, rx_bps::float8 as rx, tx_bps::float8 as tx from np_traffic
          where target_id = ${t.id} and at > ${since} order by at`
      : sql<TrafficPoint[]>`select to_timestamp(floor(extract(epoch from at) / ${step}) * ${step}) as at,
          avg(rx_bps)::float8 as rx, avg(tx_bps)::float8 as tx from np_traffic
          where target_id = ${t.id} and at > ${since} group by 1 order by 1`,
    sql<{ n: number; rxMax: number | null; txMax: number | null; rxAvg: number | null; txAvg: number | null }[]>`
      select count(*)::int as n, max(rx_bps)::float8 as rx_max, max(tx_bps)::float8 as tx_max,
        avg(rx_bps)::float8 as rx_avg, avg(tx_bps)::float8 as tx_avg
      from np_traffic where target_id = ${t.id} and at > ${since}`,
  ]);
  const has = sum.n > 0;
  return {
    range,
    step,
    points: points.map((p) => ({ at: new Date(p.at).toISOString(), rx: p.rx, tx: p.tx })),
    peak: has ? { rx: sum.rxMax ?? 0, tx: sum.txMax ?? 0 } : null,
    avg: has ? { rx: sum.rxAvg ?? 0, tx: sum.txAvg ?? 0 } : null,
    lastAt: t.trafficAt ? new Date(t.trafficAt).toISOString() : null,
  };
}

/** Tela Tráfego: todos os MikroTik, cada um com a última hora (um ponto por minuto). */
export async function trafficCards(): Promise<TrafficCard[]> {
  const sql = await db();
  const rows = await sql<(Omit<TrafficCard, 'points'> & { points: { at: string; rx: number; tx: number }[] })[]>`
    select t.id, t.name, t.host, t.active, t.status, t.maint_until, t.traffic_iface, (t.traffic_token is not null) as traffic_on, t.traffic_at,
      coalesce((select json_agg(json_build_object('at', x.at, 'rx', x.rx_bps, 'tx', x.tx_bps) order by x.at)
        from np_traffic x where x.target_id = t.id and x.at > now() - interval '1 hour'), '[]'::json) as points
    from np_targets t where t.kind = 'mikrotik' order by t.name`;
  return rows.map((r) => ({
    ...r,
    trafficAt: r.trafficAt ? new Date(r.trafficAt).toISOString() : null,
    points: r.points.map((p) => ({ at: new Date(p.at).toISOString(), rx: Number(p.rx), tx: Number(p.tx) })),
  }));
}

/** Limpeza diária: guarda 15 dias de tráfego (16, para o gráfico de 15 dias sair inteiro). */
export async function cleanupTraffic() {
  const sql = await db();
  const r = await sql`delete from np_traffic where at < now() - interval '16 days'`;
  return r.count;
}
