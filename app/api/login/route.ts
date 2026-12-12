import { NextResponse } from 'next/server';
import { handle, HttpError, readBody } from '@/lib/api';
import { ADMIN_ID, checkMaster, createSession, SESSION_COOKIE, sessionCookieOptions } from '@/lib/auth';
import { loginUser, pause } from '@/lib/users';

// Tentativas erradas da senha do administrador (por instância do servidor).
const fails = { count: 0, until: 0 };

async function loginAdmin(password: string) {
  if (fails.until > Date.now()) throw new HttpError(429, 'Muitas tentativas. Aguarde alguns minutos.');
  if (!(await checkMaster(password))) {
    if (++fails.count >= 8) Object.assign(fails, { count: 0, until: Date.now() + 5 * 60_000 });
    await pause(700);
    throw new HttpError(401, 'Senha incorreta');
  }
  fails.count = 0;
  return { uid: ADMIN_ID, ver: 0 };
}

/** { admin: true, password } para o administrador ou { email, password } para pessoas aprovadas. */
export const POST = (req: Request) =>
  handle(async () => {
    const { admin, email, password } = await readBody(req);
    if (typeof password !== 'string' || !password) throw new HttpError(400, 'Informe a senha.');
    const session = admin === true ? await loginAdmin(password) : await loginUser(email, password);
    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE, await createSession(session), sessionCookieOptions);
    return res;
  });

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, '', { path: '/', maxAge: 0 });
  return res;
}
