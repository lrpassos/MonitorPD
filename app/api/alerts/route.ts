import { handle, HttpError } from '@/lib/api';
import { db, TZ } from '@/lib/db';
import { dateTime } from '@/lib/format';
import { debounceMin } from '@/lib/monitor';
import { channels, notify } from '@/lib/notify';
import type { AlertRow, AlertsInfo } from '@/lib/types';
import { requireAdmin, requireUser } from '@/lib/users';

export const dynamic = 'force-dynamic';

export const GET = () =>
  handle(async (): Promise<AlertsInfo> => {
    await requireUser();
    const sql = await db();
    const rows = await sql<AlertRow[]>`select a.id::int, a.at, t.name as target_name, a.event, a.message, a.telegram, a.whatsapp, a.push
      from np_alerts a left join np_targets t on t.id = a.target_id order by a.at desc limit 100`;
    return { channels: channels(), debounceMin: debounceMin(), rows };
  });

/** Envia uma mensagem de teste pelo Telegram e WhatsApp configurados. */
export const POST = () =>
  handle(async () => {
    await requireAdmin();
    const c = channels();
    if (!c.telegram && !c.whatsapp) throw new HttpError(400, 'Nenhum canal configurado na Vercel.');
    const text = `🔵 TESTE do MonitorPD\nSe você recebeu esta mensagem, os alertas estão funcionando.\nHorário: ${dateTime(new Date(), TZ)}`;
    const { telegram, whatsapp } = await notify(text);
    const sql = await db();
    await sql`insert into np_alerts (event, message, telegram, whatsapp) values ('teste', ${text}, ${telegram}, ${whatsapp})`;
    return { telegram, whatsapp };
  });
