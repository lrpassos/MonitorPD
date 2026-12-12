import { handle, HttpError, readBody } from '@/lib/api';
import { deleteTarget, detail, getTarget, parseInput, setActive, updateTarget } from '@/lib/targets';
import { requireAdmin, requireUser } from '@/lib/users';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };

export const GET = (_: Request, { params }: Ctx) =>
  handle(async () => {
    await requireUser();
    return detail((await params).id);
  });

export const PUT = (req: Request, { params }: Ctx) =>
  handle(async () => {
    await requireAdmin();
    const target = await getTarget((await params).id);
    await updateTarget(target, await parseInput(await readBody(req)));
  });

/** Pausar ou ativar: { active: boolean } */
export const PATCH = (req: Request, { params }: Ctx) =>
  handle(async () => {
    await requireAdmin();
    const { active } = await readBody(req);
    if (typeof active !== 'boolean') throw new HttpError(400, 'Informe active.');
    const target = await getTarget((await params).id);
    if (target.active !== active) await setActive(target.id, active);
  });

export const DELETE = (_: Request, { params }: Ctx) =>
  handle(async () => {
    await requireAdmin();
    const target = await getTarget((await params).id);
    await deleteTarget(target.id);
  });
