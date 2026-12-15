import { NextResponse, type NextRequest } from 'next/server';
import { parseSession, SESSION_COOKIE } from './lib/auth';

// Tudo exige login, exceto a tela de login, o cadastro, os arquivos públicos do PWA
// as rotas /api/cron (que validam o CRON_SECRET por conta própria) e /api/traffic (token do MikroTik).
export async function middleware(req: NextRequest) {
  if (await parseSession(req.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.next();

  if (req.nextUrl.pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = '/login';
  url.search = '';
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon\\.ico$|icon-[a-z0-9-]+\\.png$|icon\\.svg$|apple-icon\\.png$|manifest\\.webmanifest$|sw\\.js$|login$|api/login$|api/register$|api/traffic$|api/cron/).*)',
  ],
};
