import { handle, readBody } from '@/lib/api';
import { listPeople, managePerson, MAX_ACTIVE, requireAdmin } from '@/lib/users';

export const dynamic = 'force-dynamic';

export const GET = () =>
  handle(async () => {
    await requireAdmin();
    return { people: await listPeople(), max: MAX_ACTIVE };
  });

export const POST = (req: Request) =>
  handle(async () => {
    await requireAdmin();
    const { id, action } = await readBody(req);
    return managePerson(id, action);
  });
