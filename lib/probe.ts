import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { ATTEMPTS } from './diagnosis';
import { HostError, resolvePublic } from './ip';
import type { Target } from './types';

const TIMEOUT_MS = 3000;
const PAUSE_MS = 700;
const ROUND_MS = 16_000; // não começa outra tentativa depois disso (agendadores costumam esperar só 30 s)

export interface ProbeResult {
  ok: boolean;
  latencyMs: number | null;
  error: string | null;
}

export type ProbeTarget = Pick<Target, 'host' | 'method' | 'port' | 'refusedIsUp' | 'latencyLimitMs'>;

/** O problema é da checagem (e não do ponto): a leitura não deve ser gravada. */
export class InconclusiveError extends Error {}

const ERRORS: Record<string, string> = {
  ETIMEDOUT: 'Sem resposta (tempo esgotado)',
  ECONNREFUSED: 'Conexão recusada na porta',
  ECONNRESET: 'Conexão derrubada pelo destino',
  EHOSTUNREACH: 'Destino inalcançável',
  ENETUNREACH: 'Rede inalcançável',
};

type Starter = (ok: () => void, fail: (e: NodeJS.ErrnoException) => void) => () => void;

/** Roda uma tentativa medindo o tempo até a resposta, com limite absoluto. */
function attempt(refusedIsUp: boolean, start: Starter): Promise<ProbeResult> {
  return new Promise((resolve) => {
    const t0 = performance.now();
    let done = false;
    let abort: () => void = () => undefined;
    const finish = (success: boolean, code = '') => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      const ms = Math.round((performance.now() - t0) * 10) / 10;
      abort();
      // "Recusada" é uma resposta do equipamento: ele está ligado e com link.
      const ok = success || (code === 'ECONNREFUSED' && refusedIsUp);
      resolve({ ok, latencyMs: ok ? ms : null, error: ok ? null : (ERRORS[code] ?? `Falha na conexão (${code || 'desconhecida'})`) });
    };
    const timer = setTimeout(() => finish(false, 'ETIMEDOUT'), TIMEOUT_MS);
    abort = start(() => finish(true), (e) => finish(false, e.code));
  });
}

function tcp(ip: string, port: number, refusedIsUp: boolean) {
  return attempt(refusedIsUp, (ok, fail) => {
    const s = net.connect({ host: ip, port });
    s.once('connect', ok);
    s.on('error', fail);
    return () => s.destroy();
  });
}

// Qualquer resposta HTTP (até 401 ou 500) prova que o equipamento está no ar.
function web(secure: boolean, host: string, ip: string, port: number, refusedIsUp: boolean) {
  return attempt(refusedIsUp, (ok, fail) => {
    const options: https.RequestOptions = {
      host: ip,
      port,
      path: '/',
      method: 'GET',
      agent: false,
      headers: { Host: host, 'User-Agent': 'MonitorPD' },
      // Roteadores usam certificado próprio; aqui só importa se respondem.
      rejectUnauthorized: false,
      servername: net.isIP(host) ? '' : host,
    };
    const req = secure ? https.request(options) : http.request(options);
    req.once('response', ok);
    req.on('error', fail);
    req.end();
    return () => req.destroy();
  });
}

/** Ping real, feito por um worker seu fora da Vercel (worker/probe.mjs). */
async function icmp(ip: string): Promise<ProbeResult> {
  if (!process.env.PROBE_URL) throw new InconclusiveError('Worker de ping não configurado (PROBE_URL)');
  try {
    const res = await fetch(process.env.PROBE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.PROBE_TOKEN ?? ''}` },
      body: JSON.stringify({ host: ip, timeoutMs: TIMEOUT_MS }),
      signal: AbortSignal.timeout(TIMEOUT_MS + 2000),
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (typeof data.ok !== 'boolean') throw new Error('resposta inválida');
    const latencyMs = data.ok && Number.isFinite(data.latencyMs) ? Number(data.latencyMs) : null;
    return { ok: data.ok, latencyMs, error: data.ok ? null : 'Sem resposta ao ping' };
  } catch (e) {
    throw new InconclusiveError(`Worker de ping indisponível (${e instanceof Error ? e.message : 'erro'})`);
  }
}

async function once(t: ProbeTarget): Promise<ProbeResult> {
  const ip = await resolvePublic(t.host);
  if (t.method === 'icmp') {
    try {
      return await icmp(ip);
    } catch (e) {
      // Worker fora do ar não é queda do ponto: usa a porta reserva, se houver.
      if (e instanceof InconclusiveError && t.port) return tcp(ip, t.port, t.refusedIsUp);
      throw e;
    }
  }
  if (t.method === 'tcp') return tcp(ip, t.port!, t.refusedIsUp);
  const secure = t.method === 'https';
  return web(secure, t.host, ip, t.port ?? (secure ? 443 : 80), t.refusedIsUp);
}

/** Uma única tentativa, para a tela de Ping: nunca lança erro, devolve o motivo da falha. */
export async function pingOnce(t: ProbeTarget): Promise<ProbeResult> {
  try {
    return await once(t);
  } catch (e) {
    if (e instanceof HostError || e instanceof InconclusiveError) return { ok: false, latencyMs: null, error: e.message };
    throw e;
  }
}

/** Uma rodada: até 5 tentativas do zero (DNS e conexão novos), parando na primeira resposta. Lentidão é medida duas vezes. */
export async function probe(t: ProbeTarget): Promise<ProbeResult> {
  let last: ProbeResult = { ok: false, latencyMs: null, error: null };
  const t0 = Date.now();
  for (let i = 0; i < ATTEMPTS && Date.now() - t0 < ROUND_MS; i++) {
    if (i) await new Promise((r) => setTimeout(r, PAUSE_MS));
    try {
      last = await once(t);
    } catch (e) {
      if (!(e instanceof HostError)) throw e;
      last = { ok: false, latencyMs: null, error: e.message };
    }
    if (last.ok) break;
  }
  if (last.ok && (last.latencyMs ?? 0) > t.latencyLimitMs) {
    const again = await once(t).catch(() => null);
    if (again?.ok && again.latencyMs !== null && again.latencyMs < last.latencyMs!) last = again;
  }
  return last;
}

/** O próprio MonitorPD está com internet? Evita acusar queda geral por problema nosso. */
export async function selfOnline(): Promise<boolean> {
  const results = await Promise.all([tcp('1.1.1.1', 443, true), tcp('8.8.8.8', 443, true)]);
  return results.some((r) => r.ok);
}
