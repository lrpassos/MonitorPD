// Sessão de login com senha única. Usa só Web Crypto, para funcionar no middleware.
// Cookie: validade . assinatura. A assinatura inclui a senha: trocar APP_PASSWORD
// derruba na hora todas as sessões antigas.

export const SESSION_COOKIE = 'np_session';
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

function sign(exp: string) {
  const { secret, password } = secrets();
  return hmacHex(`${exp}|${password}`, secret);
}

export async function checkPassword(input: string): Promise<boolean> {
  return sameSecret(input, secrets().password);
}

export async function createSession(): Promise<string> {
  const exp = String(Date.now() + SESSION_DAYS * 86_400_000);
  return `${exp}.${await sign(exp)}`;
}

export async function verifySession(token: string | undefined): Promise<boolean> {
  const [exp, sig, extra] = (token ?? '').split('.');
  if (!exp || !sig || extra !== undefined) return false;
  if (!(Number(exp) > Date.now())) return false;
  try {
    return safeEqual(await sign(exp), sig);
  } catch {
    return false;
  }
}

export const sessionCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  maxAge: SESSION_DAYS * 86_400,
};
