import { handle } from '@/lib/api';
import { requireAdmin } from '@/lib/users';
import { sendWeekly } from '@/lib/weekly';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Botão do administrador: envia agora o relatório da semana anterior. */
export const POST = () =>
  handle(async () => {
    await requireAdmin();
    return sendWeekly(true);
  });
