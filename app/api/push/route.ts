import { handle, HttpError, readBody } from '@/lib/api';
import { inbox, publicKey, silence, subscribe, testPush, unsubscribe } from '@/lib/push';
import { requireUser } from '@/lib/users';

export const dynamic = 'force-dynamic';

export const GET = () =>
  handle(async () => {
    await requireUser();
    return { publicKey: await publicKey() };
  });

/** Notificações deste aparelho: { action, endpoint, device? } */
export const POST = (req: Request) =>
  handle(async () => {
    const who = await requireUser();
    const { action, endpoint, device } = await readBody(req);
    switch (action) {
      case 'subscribe': return subscribe(who, endpoint, device);
      case 'unsubscribe': return unsubscribe(endpoint);
      case 'silence': return silence(endpoint);
      case 'test': return testPush(who, endpoint);
      case 'inbox': return { items: await inbox(who, endpoint) };
      default: throw new HttpError(400, 'Ação desconhecida.');
    }
  });
