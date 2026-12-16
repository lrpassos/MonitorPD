import { handle } from '@/lib/api';
import { getTarget } from '@/lib/targets';
import { makeScript, parseRange, trafficOf } from '@/lib/traffic';
import { requireAdmin, requireUser } from '@/lib/users';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };

/** Pontos do gráfico de download/upload: ?range=6h|24h|7d|15d */
export const GET = (req: Request, { params }: Ctx) =>
  handle(async () => {
    await requireUser();
    const target = await getTarget((await params).id);
    return trafficOf(target, parseRange(new URL(req.url).searchParams.get('range')));
  });

/** Gera o script do MikroTik com um token novo (o anterior para de valer). */
export const POST = (req: Request, { params }: Ctx) =>
  handle(async () => {
    await requireAdmin();
    const target = await getTarget((await params).id);
    return makeScript(target, process.env.APP_URL?.replace(/\/+$/, '') || new URL(req.url).origin);
  });
