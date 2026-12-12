import { NextResponse } from 'next/server';
import { handle, readBody } from '@/lib/api';
import { createSession, SESSION_COOKIE, sessionCookieOptions } from '@/lib/auth';
import { changePassword, getMe } from '@/lib/users';

export const dynamic = 'force-dynamic';
export const GET = () => handle(getMe);

/** Trocar a própria senha: { current?, next }. Os outros aparelhos da pessoa saem. */
export const POST = (req: Request) =>
  handle(async () => {
    const session = await changePassword(await readBody(req));
    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE, await createSession(session), sessionCookieOptions);
    return res;
  });
