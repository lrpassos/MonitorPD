import { handle, readBody } from '@/lib/api';
import { deleteService, updateService } from '@/lib/services';
import { requireAdmin } from '@/lib/users';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };

export const PUT = (req: Request, { params }: Ctx) =>
  handle(async () => {
    await requireAdmin();
    await updateService((await params).id, await readBody(req));
  });

export const DELETE = (_: Request, { params }: Ctx) =>
  handle(async () => {
    await requireAdmin();
    await deleteService((await params).id);
  });
