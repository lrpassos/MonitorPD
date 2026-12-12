import { NextResponse } from 'next/server';
import { handle, HttpError, readBody } from '@/lib/api';
import { checkPassword, createSession, SESSION_COOKIE, sessionCookieOptions } from '@/lib/auth';

// Tentativas erradas (por instância do servidor).
const fails = { count: 0, until: 0 };

export const POST = (req: Request) =>
  handle(async () => {
    const { password } = await readBody(req);
    if (fails.until > Date.now()) throw new HttpError(429, 'Muitas tentativas. Aguarde alguns minutos.');
    if (typeof password !== 'string' || !(await checkPassword(password))) {
      if (++fails.count >= 8) Object.assign(fails, { count: 0, until: Date.now() + 5 * 60_000 });
      await new Promise((r) => setTimeout(r, 700));
      throw new HttpError(401, 'Senha incorreta');
    }
    fails.count = 0;
    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE, await createSession(), sessionCookieOptions);
    return res;
  });

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, '', { path: '/', maxAge: 0 });
  return res;
}
