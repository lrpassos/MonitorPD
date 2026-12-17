import { handle, readBody } from '@/lib/api';
import { deleteService, updateService, updateServiceDescription } from '@/lib/services';
import { requireAdmin, requireServiceAccess } from '@/lib/users';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };

/** Quem tem só a permissão "descrição" altera apenas a descrição; o resto do que vier é ignorado. */
export const PUT = (req: Request, { params }: Ctx) =>
  handle(async () => {
    const { full } = await requireServiceAccess();
    const body = await readBody(req);
    const id = (await params).id;
    if (full) await updateService(id, body);
    else await updateServiceDescription(id, body.description);
  });

export const DELETE = (_: Request, { params }: Ctx) =>
  handle(async () => {
    await requireAdmin();
    await deleteService((await params).id);
  });
