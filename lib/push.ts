import { createPrivateKey, generateKeyPairSync, sign } from 'node:crypto';
import { HttpError } from './api';
import { db } from './db';
import type { PushItem } from './types';
import type { Who } from './users';

// Notificações no aparelho, mesmo com o app fechado (Web Push).
//
// O aviso vai SEM conteúdo: o service worker (public/sw.js) acorda e pergunta ao servidor
// o que mostrar (inbox). Assim não é preciso criptografar nada nem usar biblioteca extra.
// As chaves (VAPID) são geradas na primeira vez e ficam guardadas no banco.

/** O alarme toca de novo a cada rodada (1 min) durante este tempo, até ser desligada no aparelho. */
const REPEAT_MIN = 5;

interface Keys {
  publicKey: string;
  jwk: { kty: string; crv: string; x: string; y: string; d: string };
}

let cached: Keys | undefined;

async function keys(): Promise<Keys> {
  if (cached) return cached;
  const sql = await db();
  const read = async () => (await sql<{ value: string }[]>`select value from np_meta where key = 'vapid'`)[0]?.value;
  let value = await read();
  if (!value) {
    const jwk = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' }) as Keys['jwk'];
    const point = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]);
    await sql`insert into np_meta (key, value) values ('vapid', ${JSON.stringify({ publicKey: point.toString('base64url'), jwk })}) on conflict (key) do nothing`;
    value = await read(); // se duas instâncias geraram juntas, vale a primeira
  }
  return (cached = JSON.parse(value!) as Keys);
}

export const publicKey = async () => (await keys()).publicKey;

function authorization(k: Keys, endpoint: string): string {
  const site = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const part = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const body = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: site ? `https://${site}` : 'mailto:admin@example.com',
  })}`;
  const key = createPrivateKey({ key: k.jwk, format: 'jwk' });
  const sig = sign('sha256', Buffer.from(body), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  return `vapid t=${body}.${sig}, k=${k.publicKey}`;
}

/** Toca os aparelhos e devolve quantos receberam. Nunca lança erro. */
async function ring(endpoints: string[]): Promise<number> {
  if (!endpoints.length) return 0;
  const k = await keys();
  const gone: string[] = [];
  let sent = 0;
  await Promise.all(
    endpoints.map(async (endpoint) => {
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { Authorization: authorization(k, endpoint), TTL: '3600', Urgency: 'high', 'Content-Length': '0' },
          signal: AbortSignal.timeout(6000),
        });
        if (res.ok) sent++;
        else if (res.status === 404 || res.status === 410) gone.push(endpoint); // aparelho desativou
        else console.warn('[push] recusado', res.status, new URL(endpoint).hostname);
      } catch (e) {
        console.warn('[push] falha', e instanceof Error ? e.message : e);
      }
    }),
  );
  if (gone.length) {
    const sql = await db();
    await sql`delete from np_push where endpoint in ${sql(gone)}`;
  }
  return sent;
}

/** Avisa todos os aparelhos de contas ativas, ou só os do administrador. */
export async function pushTo(who: 'all' | 'admin'): Promise<number> {
  try {
    const sql = await db();
    const subs = await sql<{ endpoint: string }[]>`select p.endpoint from np_push p left join np_users u on u.id = p.user_id
      where p.user_id is null ${who === 'all' ? sql`or u.status = 'active'` : sql`or (u.status = 'active' and u.role = 'admin')`}`;
    return await ring(subs.map((s) => s.endpoint));
  } catch (e) {
    console.error('[push]', e);
    return 0;
  }
}

/** Alarme recente e ainda não desligado no aparelho: toca de novo. */
export async function repeatAlarms(): Promise<void> {
  try {
    const sql = await db();
    const subs = await sql<{ endpoint: string }[]>`select p.endpoint from np_push p left join np_users u on u.id = p.user_id
      where (p.user_id is null or u.status = 'active') and exists (
        select 1 from np_targets t where t.active and t.status in ('offline', 'degraded')
          and t.alarm_at between now() - ${REPEAT_MIN} * interval '1 minute' and now() - interval '40 seconds'
          and t.alarm_at > coalesce(p.silenced_at, '-infinity'))`;
    await ring(subs.map((s) => s.endpoint));
  } catch (e) {
    console.error('[push]', e);
  }
}

/** Só aceita os serviços de push conhecidos (Google, Mozilla, Apple e Microsoft). */
function checkEndpoint(v: unknown): string {
  if (typeof v === 'string' && v.length < 1000 && URL.canParse(v)) {
    const u = new URL(v);
    if (u.protocol === 'https:' && /(^|\.)(googleapis\.com|mozilla\.com|push\.apple\.com|notify\.windows\.com)$/.test(u.hostname)) return v;
  }
  throw new HttpError(400, 'Este navegador não é compatível com as notificações.');
}

export async function subscribe(who: Who, endpoint: unknown, device: unknown) {
  const sql = await db();
  const name = typeof device === 'string' ? device.slice(0, 60) : '';
  await sql`insert into np_push (endpoint, user_id, device) values (${checkEndpoint(endpoint)}, ${who.id}, ${name})
    on conflict (endpoint) do update set user_id = excluded.user_id, device = excluded.device,
      seen_at = case when np_push.user_id is distinct from excluded.user_id then now() else np_push.seen_at end`;
}

export async function unsubscribe(endpoint: unknown) {
  const sql = await db();
  await sql`delete from np_push where endpoint = ${String(endpoint ?? '')}`;
}

/** Desliga o alarme neste aparelho. Uma queda nova volta a tocar. */
export async function silence(endpoint: unknown) {
  const sql = await db();
  await sql`update np_push set silenced_at = now() where endpoint = ${String(endpoint ?? '')}`;
}

export async function testPush(who: Who, endpoint: unknown) {
  const sql = await db();
  const [sub] = await sql<{ endpoint: string }[]>`update np_push set test = true
    where endpoint = ${String(endpoint ?? '')} and user_id is not distinct from ${who.id} returning endpoint`;
  if (!sub) throw new HttpError(404, 'Ative as notificações neste aparelho antes de testar.');
  if (!(await ring([sub.endpoint]))) throw new HttpError(502, 'O serviço de notificações recusou o envio. Desative e ative de novo.');
}

/** O que este aparelho deve mostrar agora (chamado pelo service worker). */
export async function inbox(who: Who, endpoint: unknown): Promise<PushItem[]> {
  const sql = await db();
  const [me] = await sql<{ test: boolean; seenAt: Date; silencedAt: Date | null }[]>`select test, seen_at, silenced_at from np_push
    where endpoint = ${String(endpoint ?? '')} and user_id is not distinct from ${who.id}`;
  if (!me) return [];
  const items: PushItem[] = [];
  let seen = me.seenAt;

  if (me.test) {
    items.push({ tag: 'teste', title: '🔔 Teste do MonitorPD', body: 'As notificações estão funcionando neste aparelho.', url: '/alertas', alarm: true });
  }

  const down = await sql<{ id: string; name: string; host: string; status: string; ms: number | null }[]>`select id, name, host, status, last_latency_ms as ms
    from np_targets where active and status in ('offline', 'degraded') and alarm_at > now() - ${REPEAT_MIN + 1} * interval '1 minute'
      and alarm_at > coalesce(${me.silencedAt}::timestamptz, '-infinity') order by alarm_at desc`;
  if (down.length) {
    const one = down.length === 1;
    const off = down.some((d) => d.status === 'offline');
    items.push({
      tag: 'alarme',
      title: one ? (off ? `🔴 Fora do ar: ${down[0].name}` : `🟠 Conexão ruim: ${down[0].name}`) : `${off ? '🔴' : '🟠'} ${down.length} pontos com problema`,
      body: one ? (off ? `${down[0].host} parou de responder.` : `${down[0].host} está lento ou oscilando${down[0].ms === null ? '' : `, resposta de ${Math.round(down[0].ms)} ms`}.`) : down.map((d) => d.name).join(', '),
      url: one ? `/pontos/${down[0].id}` : '/',
      alarm: true,
    });
  }

  const news = await sql<{ at: Date; name: string; id: string; message: string }[]>`select a.at, t.name, t.id, a.message
    from np_alerts a join np_targets t on t.id = a.target_id
    where a.at > ${me.seenAt} and a.at > now() - interval '1 hour' and a.event = 'recuperacao' order by a.at desc limit 5`;
  for (const a of [...news].reverse()) {
    items.push({
      tag: `ponto-${a.id}`,
      title: `🟢 Normalizou: ${a.name}`,
      body: a.message.split('\nResumo: ')[1] ?? '',
      url: `/pontos/${a.id}`,
      alarm: false,
    });
    if (a.at > seen) seen = a.at;
  }

  // dono ou conta com acesso ADM total (o tipo Who fica em users.ts; sem importar a função, para não criar ciclo)
  if (who.admin || who.user.role === 'admin') {
    const people = await sql<{ name: string; createdAt: Date }[]>`select name, created_at from np_users
      where status = 'pending' and created_at > ${me.seenAt} order by created_at`;
    if (people.length) {
      items.push({
        tag: 'cadastro',
        title: '👤 Novo cadastro no MonitorPD',
        body: `${people.map((p) => p.name).join(', ')} aguarda sua aprovação.`,
        url: '/admin',
        alarm: false,
      });
      const last = people[people.length - 1].createdAt;
      if (last > seen) seen = last;
    }
  }

  // +1 ms: o banco guarda microssegundos e a data aqui só vai até milissegundos
  await sql`update np_push set test = false, seen_at = ${seen > me.seenAt ? new Date(seen.getTime() + 1) : me.seenAt} where endpoint = ${String(endpoint)}`;
  return items;
}
