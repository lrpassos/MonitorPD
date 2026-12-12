// Sessão de login. Usa só Web Crypto, para funcionar no middleware.
// Cookie: validade . dono . versão . assinatura
//   dono   = "admin" ou o id da pessoa
//   versão = muda quando a senha da pessoa muda ou a conta é desativada
// A assinatura inclui a APP_PASSWORD: trocá-la derruba todas as sessões.

export const SESSION_COOKIE = 'np_session';
export const ADMIN_ID = 'admin';
const SESSION_DAYS = 180;

const encoder = new TextEncoder();

async function hmacHex(data: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(data));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('');
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Compara dois textos sem revelar tamanho ou conteúdo pelo tempo de resposta. */
export async function sameSecret(a: string, b: string): Promise<boolean> {
  return safeEqual(await hmacHex(a, 'np-compare'), await hmacHex(b, 'np-compare'));
}

function secrets() {
  const secret = process.env.AUTH_SECRET ?? '';
  const password = process.env.APP_PASSWORD ?? '';
  if (secret.length < 16) throw new Error('AUTH_SECRET ausente ou muito curto (use 32+ caracteres).');
  if (!password) throw new Error('APP_PASSWORD não configurada.');
  return { secret, password };
}

function sign(body: string) {
  const { secret, password } = secrets();
  return hmacHex(`${body}|${password}`, secret);
}

export async function checkMaster(input: string): Promise<boolean> {
  return sameSecret(input, secrets().password);
}

export interface Session {
  uid: string;
  ver: number;
}

export async function createSession({ uid, ver }: Session): Promise<string> {
  const body = `${Date.now() + SESSION_DAYS * 86_400_000}.${uid}.${ver}`;
  return `${body}.${await sign(body)}`;
}

/** Confere assinatura e validade. Se a conta continua ativa, quem confere são as rotas (lib/users.ts). */
export async function parseSession(token: string | undefined): Promise<Session | null> {
  const parts = (token ?? '').split('.');
  if (parts.length !== 4) return null;
  const [exp, uid, ver, sig] = parts;
  if (!(Number(exp) > Date.now())) return null;
  try {
    return safeEqual(await sign(`${exp}.${uid}.${ver}`), sig) ? { uid, ver: Number(ver) } : null;
  } catch {
    return null;
  }
}

export const sessionCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  maxAge: SESSION_DAYS * 86_400,
};
