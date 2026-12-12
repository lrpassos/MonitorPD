import { handle, requireCron } from '@/lib/api';
import { runDue } from '@/lib/monitor';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Chamada a cada minuto por um agendador externo (veja o README). */
export const GET = (req: Request) =>
  handle(async () => {
    await requireCron(req);
    return runDue();
  });
export const POST = GET;
