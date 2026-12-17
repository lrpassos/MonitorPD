import type { AlertEvent, DiagnosisType, Kind, Method, Role, ServiceStatus, Status } from './types';

export const KIND_LABEL: Record<Kind, string> = {
  mikrotik: 'MikroTik',
  roteador: 'Roteador',
  roteador_camera: 'Roteador/Câmera',
  ont_camera: 'ONT/Câmera',
  outro: 'Outro',
};
export const METHOD_LABEL: Record<Method, string> = { tcp: 'TCP', http: 'HTTP', https: 'HTTPS', icmp: 'Ping' };
export const STATUS_LABEL: Record<Status, string> = { unknown: 'Aguardando', online: 'Online', degraded: 'Degradado', offline: 'Offline' };
export const EVENT_LABEL: Record<AlertEvent, string> = { queda: 'Queda', degradacao: 'Degradação', recuperacao: 'Recuperação', teste: 'Teste', semanal: 'Relatório semanal' };
export const DIAGNOSIS_LABEL: Record<DiagnosisType, string> = { sem_resposta: 'Sem resposta', latencia_alta: 'Latência alta', oscilacao: 'Oscilação' };

export const ROLE_LABEL: Record<Role, string> = {
  viewer: 'Somente visualizar',
  descricao: 'Editar nome e descrição dos pontos',
  admin: 'Acesso ADM total',
};

export const SERVICE_STATUS_LABEL: Record<ServiceStatus, string> = { aberto: 'Em aberto', pendente: 'Pendente', resolvido: 'Resolvido' };

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const money = (v: number) => BRL.format(v);

/** AAAA-MM-DD do dia local (sem passar pelo UTC). */
export function dayKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** 2026-12-17 → 17/12/2026 */
export const dayLabel = (day: string) => day.split('-').reverse().join('/');

export function duration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s}s`;
  const m = Math.round(s / 60);
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  return [d && `${d}d`, h && `${h}h`, m % 60 && `${m % 60}min`].filter(Boolean).join(' ');
}

/** Arredonda para baixo: só mostra 100% quando não houve falha nenhuma. */
export function percent(v: number | null | undefined, digits = 2): string {
  if (v === null || v === undefined) return '–';
  const f = 10 ** digits;
  const n = v >= 1 ? 100 : Math.floor(v * 100 * f) / f;
  return `${n.toLocaleString('pt-BR', { maximumFractionDigits: digits })}%`;
}

/** Ano usado no banco para "até eu encerrar". */
export const OPEN_YEAR = 2999;

export const inMaintenance = (t: { maintUntil: string | null }) => !!t.maintUntil && new Date(t.maintUntil).getTime() > Date.now();

export function maintenanceEnd(until: string): string {
  const d = new Date(until);
  if (d.getUTCFullYear() >= OPEN_YEAR) return 'até ser encerrada';
  const time = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? `até ${time}` : `até ${time} de ${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`;
}

export const ms = (v: number | null | undefined) => (v === null || v === undefined ? '–' : `${Math.round(v)} ms`);

export function dateTime(v: string | Date | null, timeZone?: string): string {
  if (!v) return '–';
  return new Date(v).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone });
}

export function ago(v: string | null): string {
  if (!v) return 'nunca';
  const s = (Date.now() - new Date(v).getTime()) / 1000;
  return s < 45 ? 'agora' : `há ${duration(s < 3600 ? s : Math.floor(s / 3600) * 3600)}`;
}

/** Mês atual no formato 2026-12. */
export function monthKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const s = new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  return s[0].toUpperCase() + s.slice(1);
}
