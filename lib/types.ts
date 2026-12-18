export type Kind = 'mikrotik' | 'roteador' | 'roteador_camera' | 'ont_camera' | 'outro';
export type Method = 'tcp' | 'http' | 'https' | 'icmp';
export type Status = 'unknown' | 'online' | 'degraded' | 'offline';
export type DiagnosisType = 'sem_resposta' | 'latencia_alta' | 'oscilacao';
export type AlertEvent = 'queda' | 'degradacao' | 'recuperacao' | 'teste' | 'semanal';

export interface TargetInput {
  name: string;
  kind: Kind;
  host: string;
  method: Method;
  port: number | null;
  intervalMin: number;
  latencyLimitMs: number;
  failureLimit: number;
  flapLimit: number;
  refusedIsUp: boolean;
  /** interface WAN do MikroTik para o gráfico de tráfego (só MikroTik) */
  trafficIface: string | null;
}

export interface Target extends TargetInput {
  /** já tem script de tráfego gerado */
  trafficOn: boolean;
  /** último envio de contadores pelo MikroTik */
  trafficAt: string | null;
  /** texto livre sobre o equipamento (local, contato, observações) */
  description: string | null;
  id: string;
  active: boolean;
  status: Status;
  diagnosis: DiagnosisType | null;
  notifiedStatus: Status;
  /** em manutenção até este horário: verifica em silêncio */
  maintUntil: string | null;
  lastCheckAt: string | null;
  lastLatencyMs: number | null;
  lastError: string | null;
  baselineAt: string;
  createdAt: string;
}

export interface Reading {
  at: string;
  ok: boolean;
  latencyMs: number | null;
  error: string | null;
}

export interface Incident {
  id: number;
  targetId: string;
  targetName: string;
  host: string;
  kind: Kind;
  status: Status;
  diagnosis: DiagnosisType;
  startedAt: string;
  endedAt: string | null;
  summary: string;
}

export interface OverviewTarget extends Target {
  readings: Reading[]; // da mais antiga para a mais nova
  uptimeMonth: number | null;
  summary: string | null;
  /** Tipo da última ocorrência de hoje (fuso do app): pinta o contorno do card até 23:59. */
  dayMark: DiagnosisType | null;
  /** Todos os tipos de ocorrência que o ponto teve hoje (filtros "Hoje" do Painel). */
  dayKinds: DiagnosisType[];
}

export interface Overview {
  targets: OverviewTarget[];
  lastCronAt: string | null;
  uptimeMonth: number | null;
}

export interface DayStat {
  day: string;
  uptime: number | null;
  offlineS: number;
  maintS: number;
}

export interface DiagnosisText {
  title: string;
  explain: string;
  causes: string[];
  actions: string[];
}

export interface Metrics {
  avg: number | null;
  max: number | null;
  jitter: number | null;
  failRate: number | null;
}

export interface TargetDetail {
  target: Target;
  readings: Reading[];
  days: DayStat[];
  incidents: Incident[];
  metrics: Metrics;
  diagnosis: DiagnosisText | null;
  summary: string | null;
}

export type TrafficRange = '6h' | '24h' | '7d' | '15d';

export interface TrafficPoint {
  at: string;
  /** download (recebido pela WAN), em bits por segundo */
  rx: number;
  /** upload (enviado pela WAN), em bits por segundo */
  tx: number;
}

export interface TrafficData {
  range: TrafficRange;
  /** segundos de cada ponto (60 = um por minuto) */
  step: number;
  points: TrafficPoint[];
  peak: { rx: number; tx: number } | null;
  avg: { rx: number; tx: number } | null;
  lastAt: string | null;
}

/** Card da tela Tráfego: um MikroTik com a última hora de download/upload. */
export interface TrafficCard {
  id: string;
  name: string;
  host: string;
  active: boolean;
  status: Status;
  maintUntil: string | null;
  trafficIface: string | null;
  trafficOn: boolean;
  trafficAt: string | null;
  points: TrafficPoint[];
}

export interface AlertRow {
  id: number;
  at: string;
  targetName: string | null;
  event: AlertEvent;
  message: string;
  telegram: string;
  whatsapp: string;
  /** aparelhos que receberam a notificação */
  push: number | null;
}

export interface AlertsInfo {
  channels: { telegram: boolean; whatsapp: boolean; probe: boolean };
  debounceMin: number;
  rows: AlertRow[];
}

/** viewer: só vê | descricao: edita a descrição dos pontos monitorados | admin: acesso ADM total */
export type Role = 'viewer' | 'descricao' | 'admin';

export interface Person {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: 'pending' | 'active' | 'disabled';
  mustChange: boolean;
  createdAt: string;
  lastLogin: string | null;
}

export interface Me {
  /** pode administrar (dono ou conta com acesso ADM total) */
  admin: boolean;
  /** é o dono (entrou com a APP_PASSWORD): só ele muda permissões */
  owner: boolean;
  role: Role;
  name: string;
  mustChange: boolean;
  /** pontos com problema e alarme disparado */
  alarms: { id: string; name: string; host: string; at: string; status: Status }[];
  /** nomes aguardando aprovação (só para o administrador) */
  pending: string[];
  /** desde quando não há ocorrência em nenhum ponto (null = há ocorrência aberta ou nada cadastrado) */
  quietSince: string | null;
}

export interface PushItem {
  tag: string;
  title: string;
  body: string;
  url: string;
  alarm: boolean;
}

export interface ReportRow {
  id: string;
  name: string;
  kind: Kind;
  host: string;
  uptime: number | null;
  monitoredS: number;
  offlineS: number;
  maintS: number;
  coverage: number | null;
  avgLatency: number | null;
  maxLatency: number | null;
  incidents: number;
  semResposta: number;
  latenciaAlta: number;
  oscilacao: number;
  outages: Outage[]; // quedas (sem resposta) dentro do mês, da mais antiga para a mais nova
}

export interface Outage {
  startedAt: string;
  endedAt: string | null; // null: ainda fora do ar
  seconds: number; // só a parte dentro do mês
}

export interface Report {
  month: string;
  generatedAt: string;
  rows: ReportRow[];
  totals: { uptime: number | null; offlineS: number; maintS: number; avgLatency: number | null; maxLatency: number | null; incidents: number };
}

// ---------- atendimentos (só o administrador) ----------

export type ServiceStatus = 'aberto' | 'pendente' | 'resolvido';

export interface Service {
  id: number;
  day: string; // AAAA-MM-DD
  place: string;
  description: string;
  status: ServiceStatus;
  value: number;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceReport {
  from: string;
  to: string;
  generatedAt: string;
  items: Service[];
  totals: { count: number; value: number; byStatus: Record<ServiceStatus, { count: number; value: number }> };
  /** Sugestões para o campo Local: pontos cadastrados e locais já usados. */
  places: string[];
}
