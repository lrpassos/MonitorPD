import { handle, requireCron } from '@/lib/api';
import { cleanup } from '@/lib/monitor';

export const dynamic = 'force-dynamic';

/** Limpeza diária, chamada pelo Cron da própria Vercel (vercel.json). */
export const GET = (req: Request) =>
  handle(async () => {
    await requireCron(req);
    return cleanup();
  });
