import { handle } from '@/lib/api';
import { clearIncidents, incidents } from '@/lib/targets';
import { requireAdmin, requireUser } from '@/lib/users';

export const dynamic = 'force-dynamic';
export const GET = () =>
  handle(async () => {
    await requireUser();
    return incidents(null, 200);
  });

/** Limpa o histórico da lista (só o administrador). Os relatórios não mudam. */
export const DELETE = () =>
  handle(async () => {
    await requireAdmin();
    await clearIncidents();
  });
