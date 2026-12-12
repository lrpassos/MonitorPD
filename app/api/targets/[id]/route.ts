import { handle, HttpError, readBody } from '@/lib/api';
import { deleteTarget, detail, getTarget, parseInput, setActive, setMaintenance, updateTarget } from '@/lib/targets';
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

/** Pausar ou ativar: { active: boolean }. Manutenção: { maintenance: minutos, 0 (sem prazo) ou null (encerrar) } */
export const PATCH = (req: Request, { params }: Ctx) =>
  handle(async () => {
    await requireAdmin();
    const { active, maintenance } = await readBody(req);
    if (maintenance !== undefined) return setMaintenance(await getTarget((await params).id), maintenance);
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
