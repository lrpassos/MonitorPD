import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { HttpError } from './api';
import { ADMIN_ID, parseSession, SESSION_COOKIE } from './auth';
import { db } from './db';
import type { Me, Person, Role } from './types';

/** Pessoas aprovadas ao mesmo tempo, além do administrador. */
export const MAX_ACTIVE = 5;
const MAX_PENDING = 10;
const MAX_FAILS = 5;

interface UserRow {
  id: string;
  name: string;
  email: string;
  status: Person['status'];
  secret: string;
  mustChange: boolean;
  ver: number;
  failed: number;
  lockedUntil: Date | null;
  role: Role;
}

const ROLES: Role[] = ['viewer', 'descricao', 'admin'];

export const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------- senhas: só o resumo (scrypt com sal) é guardado ----------

function derive(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => scrypt(password, salt, 64, (e, key) => (e ? reject(e) : resolve(key))));
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${(await derive(password, salt)).toString('hex')}`;
}

async function verifyPassword(password: string, secret: string): Promise<boolean> {
  const [salt, hash] = secret.split(':');
  const want = Buffer.from(hash, 'hex');
  const got = await derive(password, salt);
  return got.length === want.length && timingSafeEqual(got, want);
}

function cleanPassword(v: unknown): string {
  if (typeof v !== 'string' || v.length < 8 || v.length > 200) throw new HttpError(400, 'A senha precisa ter pelo menos 8 caracteres.');
  return v;
}

const cleanEmail = (v: unknown) => (typeof v === 'string' ? v.trim().toLowerCase() : '');

// ---------- quem está logado ----------

export type Who = { admin: true; id: null; name: string } | { admin: false; id: string; name: string; user: UserRow };

/** Exige login com conta ativa. */
export async function requireUser(opts: { allowMustChange?: boolean } = {}): Promise<Who> {
  const s = await parseSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!s) throw new HttpError(401, 'Não autenticado');
  if (s.uid === ADMIN_ID) return { admin: true, id: null, name: 'Administrador' };
  const sql = await db();
  const [user] = await sql<UserRow[]>`select * from np_users where id = ${s.uid} and status = 'active' and ver = ${s.ver}`;
  if (!user) throw new HttpError(401, 'Sessão expirada');
  if (user.mustChange && !opts.allowMustChange) throw new HttpError(403, 'Crie sua nova senha para continuar.');
  return { admin: false, id: user.id, name: user.name, user };
}

/** Dono (APP_PASSWORD) ou conta com acesso ADM total. */
export const canManage = (who: Who) => who.admin || who.user.role === 'admin';

export async function requireAdmin(): Promise<Who> {
  const who = await requireUser();
  if (!canManage(who)) throw new HttpError(403, 'Somente o administrador pode fazer isso.');
  return who;
}

/** Atendimentos: quem administra vê e altera tudo; com a permissão "descricao", vê e altera só a descrição. */
export async function requireServiceAccess(): Promise<{ full: boolean }> {
  const who = await requireUser();
  if (canManage(who)) return { full: true };
  if (!who.admin && who.user.role === 'descricao') return { full: false };
  throw new HttpError(403, 'Você não tem acesso aos atendimentos.');
}

/** Dados do topo do app: quem é, o que está fora do ar e, para o administrador, quem aguarda aprovação. */
export async function getMe(): Promise<Me> {
  const who = await requireUser({ allowMustChange: true });
  const sql = await db();
  // As três consultas vão juntas: o banco fica longe, e cada ida e volta custa caro.
  const [alarms, pending, [quiet]] = await Promise.all([
    sql<Me['alarms']>`select id, name, host, status, alarm_at as at from np_targets
      where active and status in ('offline', 'degraded') and alarm_at > now() - interval '24 hours' order by alarm_at desc`,
    canManage(who) ? sql<{ name: string }[]>`select name from np_users where status = 'pending' order by created_at desc` : Promise.resolve([]),
    // Sem ocorrência desde o fim da última (ou desde o primeiro cadastro, se nunca houve). Ocorrência aberta zera.
    sql<{ open: boolean; since: Date | null }[]>`select
      exists (select 1 from np_incidents where ended_at is null) as open,
      coalesce((select max(ended_at) from np_incidents), (select min(created_at) from np_targets)) as since`,
  ]);
  return {
    admin: canManage(who),
    owner: who.admin,
    role: who.admin ? 'admin' : who.user.role,
    name: who.name,
    mustChange: !who.admin && who.user.mustChange,
    alarms: [...alarms],
    pending: pending.map((p) => p.name),
    quietSince: !quiet.open && quiet.since ? new Date(quiet.since).toISOString() : null,
  };
}

// ---------- cadastro e login ----------

export async function register(b: Record<string, unknown>) {
  const name = typeof b.name === 'string' ? b.name.trim().replace(/\s+/g, ' ').slice(0, 60) : '';
  if (name.length < 2) throw new HttpError(400, 'Informe seu nome.');
  const email = cleanEmail(b.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 160) throw new HttpError(400, 'Informe um e-mail válido.');
  const secret = await hashPassword(cleanPassword(b.password));
  const sql = await db();
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from np_users where status = 'pending'`;
  if (n >= MAX_PENDING) throw new HttpError(429, 'Há muitos cadastros aguardando aprovação. Tente mais tarde.');
  const added = await sql`insert into np_users (name, email, secret) values (${name}, ${email}, ${secret}) on conflict (email) do nothing`;
  if (!added.count) throw new HttpError(409, 'Este e-mail já tem cadastro. Se esqueceu a senha, fale com o administrador.');
}

export async function loginUser(rawEmail: unknown, password: string): Promise<{ uid: string; ver: number }> {
  const sql = await db();
  const [u] = await sql<UserRow[]>`select * from np_users where email = ${cleanEmail(rawEmail)}`;
  if (u?.lockedUntil && u.lockedUntil > new Date()) {
    throw new HttpError(429, 'Muitas tentativas erradas. Aguarde 10 minutos ou fale com o administrador.');
  }
  if (!u || !(await verifyPassword(password, u.secret))) {
    if (u) {
      await sql`update np_users set failed = case when failed + 1 >= ${MAX_FAILS} then 0 else failed + 1 end,
        locked_until = case when failed + 1 >= ${MAX_FAILS} then now() + interval '10 minutes' end where id = ${u.id}`;
    }
    await pause(700);
    throw new HttpError(401, 'E-mail ou senha incorretos');
  }
  if (u.status === 'pending') throw new HttpError(403, 'Seu cadastro está aguardando a aprovação do administrador.');
  if (u.status === 'disabled') throw new HttpError(403, 'Seu acesso está desativado. Fale com o administrador.');
  await sql`update np_users set failed = 0, locked_until = null, last_login = now() where id = ${u.id}`;
  return { uid: u.id, ver: u.ver };
}

/** A pessoa troca a própria senha. Com senha provisória, não precisa informar a atual. */
export async function changePassword(b: Record<string, unknown>): Promise<{ uid: string; ver: number }> {
  const who = await requireUser({ allowMustChange: true });
  if (who.admin) throw new HttpError(400, 'A senha do administrador é a APP_PASSWORD, na Vercel.');
  const next = cleanPassword(b.next);
  if (!who.user.mustChange && !(await verifyPassword(String(b.current ?? ''), who.user.secret))) {
    await pause(700);
    throw new HttpError(400, 'Senha atual incorreta.');
  }
  if (await verifyPassword(next, who.user.secret)) throw new HttpError(400, 'A nova senha precisa ser diferente da atual.');
  const sql = await db();
  const [{ ver }] = await sql<{ ver: number }[]>`update np_users set secret = ${await hashPassword(next)}, must_change = false, ver = ver + 1
    where id = ${who.id} returning ver`;
  return { uid: who.id, ver };
}

// ---------- administração ----------

export async function listPeople(): Promise<Person[]> {
  const sql = await db();
  return sql<Person[]>`select id, name, email, role, status, must_change, created_at, last_login from np_users
    order by array_position(array['pending','active','disabled'], status), created_at desc`;
}

/**
 * approve (também reativa), disable, reset (senha provisória), delete (também recusa) e role (muda a permissão).
 * Permissões e contas com acesso ADM total só o dono altera, para ninguém tirar o acesso de quem está acima.
 */
export async function managePerson(who: Who, id: unknown, action: unknown, role?: unknown): Promise<{ password?: string }> {
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(400, 'Cadastro inválido.');
  const sql = await db();
  const [target] = await sql<{ role: Role }[]>`select role from np_users where id = ${id}`;
  if (!target) throw new HttpError(404, 'Cadastro não encontrado.');
  if (!who.admin && (action === 'role' || target.role === 'admin')) {
    throw new HttpError(403, 'Só o dono do app (senha do administrador) muda permissões e contas com acesso ADM total.');
  }
  let password: string | undefined;
  let done;
  if (action === 'role') {
    if (!ROLES.includes(role as Role)) throw new HttpError(400, 'Permissão inválida.');
    // Vale no próximo acesso da pessoa (a permissão é lida do banco a cada chamada), sem derrubar a sessão.
    done = await sql`update np_users set role = ${role as Role} where id = ${id}`;
  } else if (action === 'approve') {
    done = await sql`update np_users set status = 'active', failed = 0, locked_until = null where id = ${id}
      and (select count(*) from np_users where status = 'active' and id <> ${id}) < ${MAX_ACTIVE}`;
    if (!done.count) throw new HttpError(409, `O limite é de ${MAX_ACTIVE} pessoas ativas. Desative ou exclua alguém antes.`);
  } else if (action === 'disable') {
    done = await sql`update np_users set status = 'disabled', ver = ver + 1 where id = ${id}`;
  } else if (action === 'reset') {
    const abc = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sem letras que se confundem
    password = Array.from(randomBytes(10), (b) => abc[b % abc.length]).join('');
    done = await sql`update np_users set secret = ${await hashPassword(password)}, must_change = true, ver = ver + 1, failed = 0, locked_until = null
      where id = ${id}`;
  } else if (action === 'delete') {
    done = await sql`delete from np_users where id = ${id}`;
  } else {
    throw new HttpError(400, 'Ação desconhecida.');
  }
  if (!done.count) throw new HttpError(404, 'Cadastro não encontrado.');
  return { password };
}
