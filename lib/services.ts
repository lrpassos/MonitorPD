import { HttpError } from './api';
import { db, TZ } from './db';
import { dayLabel, KIND_LABEL, SERVICE_STATUS_LABEL } from './format';
import type { Service, ServiceReport, ServiceStatus, Target } from './types';

const SERVICE_STATUS = Object.keys(SERVICE_STATUS_LABEL) as ServiceStatus[];

const isDay = (v: unknown): v is string => typeof v === 'string' && /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v) && !Number.isNaN(Date.parse(v));

function text(v: unknown, label: string, max: number): string {
  const s = typeof v === 'string' ? v.trim() : '';
  if (!s) throw new HttpError(400, `Informe ${label}.`);
  if (s.length > max) throw new HttpError(400, `${label[0].toUpperCase()}${label.slice(1)} pode ter até ${max} caracteres.`);
  return s;
}

/** Aceita 150, "150", "1.234,56" ou "1234.56". */
function money(v: unknown): number {
  let n: number;
  if (typeof v === 'number') n = v;
  else if (typeof v === 'string' && v.trim()) {
    const s = v.replace(/[R$\s]/g, '');
    n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s);
  } else n = 0;
  if (!Number.isFinite(n) || n < 0 || n > 9_999_999_999) throw new HttpError(400, 'Valor inválido.');
  return Math.round(n * 100) / 100;
}

function parseService(b: Record<string, unknown>) {
  if (!isDay(b.day)) throw new HttpError(400, 'Informe a data.');
  if (!SERVICE_STATUS.includes(b.status as ServiceStatus)) throw new HttpError(400, 'Situação inválida.');
  return {
    day: b.day,
    place: text(b.place, 'o local', 120),
    description: text(b.description, 'a descrição', 2000),
    status: b.status as ServiceStatus,
    value: money(b.value),
  };
}

const COLS = `id, to_char(day, 'YYYY-MM-DD') as day, place, description, status, value::float8 as value, created_at, updated_at`;

export async function createService(b: Record<string, unknown>) {
  const s = parseService(b);
  const sql = await db();
  const [row] = await sql<{ id: number }[]>`insert into np_services (day, place, description, status, value)
    values (${s.day}, ${s.place}, ${s.description}, ${s.status}, ${s.value}) returning id`;
  return { id: Number(row.id) };
}

/** Ponto entrou em manutenção: abre um atendimento com a data de hoje (fuso do app), valor zero e situação "em aberto". */
export async function createMaintenanceService(t: Target) {
  const sql = await db();
  const description = `Equipamento ${t.name} (${KIND_LABEL[t.kind]}) em manutenção.`;
  await sql`insert into np_services (day, place, description, status, value)
    values ((now() at time zone ${TZ})::date, ${t.name}, ${description}, 'aberto', 0)`;
}

export async function updateService(id: string, b: Record<string, unknown>) {
  const s = parseService(b);
  const sql = await db();
  const r = await sql`update np_services set day = ${s.day}, place = ${s.place}, description = ${s.description},
    status = ${s.status}, value = ${s.value}, updated_at = now() where id = ${serviceId(id)}`;
  if (!r.count) throw new HttpError(404, 'Atendimento não encontrado.');
}

/** Permissão "descrição": muda só o texto. */
export async function updateServiceDescription(id: string, description: unknown) {
  const text_ = text(description, 'a descrição', 2000);
  const sql = await db();
  const r = await sql`update np_services set description = ${text_}, updated_at = now() where id = ${serviceId(id)}`;
  if (!r.count) throw new HttpError(404, 'Atendimento não encontrado.');
}

export async function deleteService(id: string) {
  const sql = await db();
  const r = await sql`delete from np_services where id = ${serviceId(id)}`;
  if (!r.count) throw new HttpError(404, 'Atendimento não encontrado.');
}

function serviceId(id: string): number {
  const n = Number(id);
  if (!Number.isSafeInteger(n) || n < 1) throw new HttpError(404, 'Atendimento não encontrado.');
  return n;
}

/** Atendimentos de um período (datas inclusas), com o resumo. Status vazio = todos. */
export async function serviceReport(from: unknown, to: unknown, status: unknown): Promise<ServiceReport> {
  if (!isDay(from) || !isDay(to)) throw new HttpError(400, 'Período inválido.');
  if (from > to) throw new HttpError(400, 'A data inicial é depois da final.');
  const only = SERVICE_STATUS.includes(status as ServiceStatus) ? (status as ServiceStatus) : null;
  const sql = await db();
  const items = await sql.unsafe<Service[]>(
    `select ${COLS} from np_services where day between $1 and $2 ${only ? 'and status = $3' : ''} order by day desc, id desc limit 2000`,
    only ? [from, to, only] : [from, to],
  );
  const places = await sql<{ place: string }[]>`
    select place from (select name as place from np_targets union select place from np_services) x order by lower(place) limit 300`;

  const byStatus = Object.fromEntries(SERVICE_STATUS.map((k) => [k, { count: 0, value: 0 }])) as ServiceReport['totals']['byStatus'];
  let value = 0;
  for (const s of items) {
    s.id = Number(s.id);
    byStatus[s.status].count++;
    byStatus[s.status].value += s.value;
    value += s.value;
  }
  const round = (n: number) => Math.round(n * 100) / 100;
  for (const k of SERVICE_STATUS) byStatus[k].value = round(byStatus[k].value);
  return {
    from, to, generatedAt: new Date().toISOString(), items,
    totals: { count: items.length, value: round(value), byStatus },
    places: places.map((p) => p.place),
  };
}

/** CSV no padrão do Excel em português. */
export function servicesCsv(r: ServiceReport): string {
  const t = (v: string) => `"${(/^[=+\-@\t]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
  const br = dayLabel;
  const head = ['Data', 'Local', 'Descrição', 'Situação', 'Valor (R$)'];
  const lines = r.items.map((s) => [br(s.day), t(s.place), t(s.description), SERVICE_STATUS_LABEL[s.status], s.value.toFixed(2).replace('.', ',')]);
  const total = ['', '', t(`Total: ${r.totals.count} atendimento(s)`), '', r.totals.value.toFixed(2).replace('.', ',')];
  return '\uFEFF' + [head, ...lines, total].map((l) => l.join(';')).join('\r\n');
}
