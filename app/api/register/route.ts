import { handle, readBody } from '@/lib/api';
import { pushTo } from '@/lib/push';
import { pause, register } from '@/lib/users';

/** Criar conta: fica aguardando até o administrador aprovar. */
export const POST = (req: Request) =>
  handle(async () => {
    await pause(400);
    await register(await readBody(req));
    await pushTo('admin');
  });
