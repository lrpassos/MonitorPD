import { handle } from '@/lib/api';
import { trafficCards } from '@/lib/traffic';
import { requireUser } from '@/lib/users';

export const dynamic = 'force-dynamic';

/** Tela Tráfego: os MikroTik com a última hora de download e upload. */
export const GET = () =>
  handle(async () => {
    await requireUser();
    return trafficCards();
  });
