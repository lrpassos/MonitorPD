import { handle } from '@/lib/api';
import { pingOnce } from '@/lib/probe';
import { getTarget } from '@/lib/targets';
import { requireUser } from '@/lib/users';

export const dynamic = 'force-dynamic';
export const maxDuration = 15;

/** Um ping avulso para a tela de Ping. Não grava leitura nem mexe no status do ponto. */
export const POST = (_: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    await requireUser();
    const target = await getTarget((await params).id);
    return pingOnce(target);
  });
