import { handle, HttpError } from '@/lib/api';
import { runOne } from '@/lib/monitor';
import { getTarget } from '@/lib/targets';
import { requireAdmin } from '@/lib/users';

export const maxDuration = 60;

export const POST = (_: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    await requireAdmin();
    const target = await getTarget((await params).id);
    if (!target.active) throw new HttpError(409, 'Ponto pausado. Ative para verificar.');
    return runOne(target);
  });
