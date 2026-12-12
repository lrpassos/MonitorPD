import { handle, readBody } from '@/lib/api';
import { runOne } from '@/lib/monitor';
import { createTarget, parseInput } from '@/lib/targets';
import { requireAdmin } from '@/lib/users';

export const maxDuration = 30;

export const POST = (req: Request) =>
  handle(async () => {
    await requireAdmin();
    const target = await createTarget(await parseInput(await readBody(req)));
    await runOne(target); // primeira leitura na hora
    return { id: target.id };
  });
