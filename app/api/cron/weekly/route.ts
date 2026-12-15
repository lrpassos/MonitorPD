import { handle, requireCron } from '@/lib/api';
import { sendWeekly } from '@/lib/weekly';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Relatório da semana anterior pelo Telegram. Chamada pelo agendador externo toda segunda às 07:59.
 * Não repete a mesma semana; ?force=1 envia de novo.
 */
export const GET = (req: Request) =>
  handle(async () => {
    await requireCron(req);
    return sendWeekly(new URL(req.url).searchParams.get('force') === '1');
  });
export const POST = GET;
