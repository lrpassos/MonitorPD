import { handle, readBody } from '@/lib/api';
import { listPeople, managePerson, MAX_ACTIVE, requireAdmin } from '@/lib/users';

export const dynamic = 'force-dynamic';

export const GET = () =>
  handle(async () => {
    await requireAdmin();
    return { people: await listPeople(), max: MAX_ACTIVE };
  });

/** { id, action } ou, para mudar a permissão (só o dono), { id, action: 'role', role } */
export const POST = (req: Request) =>
  handle(async () => {
    const who = await requireAdmin();
    const { id, action, role } = await readBody(req);
    return managePerson(who, id, action, role);
  });
