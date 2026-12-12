import { NextResponse } from 'next/server';
import { sameSecret } from './auth';

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function readBody(req: Request): Promise<Record<string, unknown>> {
  const body = await req.json().catch(() => null);
  return body && typeof body === 'object' && !Array.isArray(body) ? body : {};
}

/** Executa a rota e transforma erros em JSON, sem expor detalhes internos. */
export async function handle(fn: () => Promise<unknown>): Promise<Response> {
  try {
    const out = await fn();
    return out instanceof Response ? out : NextResponse.json(out ?? { ok: true });
  } catch (e) {
    if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error('[api]', e);
    const config = e instanceof Error && /^(DATABASE_URL|AUTH_SECRET|APP_PASSWORD) /.test(e.message);
    return NextResponse.json(
      { error: config ? (e as Error).message : 'Erro interno. Confira a conexão com o banco e os logs da Vercel.' },
      { status: 500 },
    );
  }
}

/** Rotas automáticas: exigem "Authorization: Bearer CRON_SECRET". */
export async function requireCron(req: Request) {
  const secret = process.env.CRON_SECRET ?? '';
  if (secret.length < 16) throw new HttpError(503, 'CRON_SECRET ausente ou muito curto (use 16+ caracteres).');
  if (!(await sameSecret(req.headers.get('authorization') ?? '', `Bearer ${secret}`))) throw new HttpError(401, 'Não autorizado');
}
