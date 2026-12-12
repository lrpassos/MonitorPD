import { handle } from '@/lib/api';
import { incidents } from '@/lib/targets';
import { requireUser } from '@/lib/users';

export const dynamic = 'force-dynamic';
export const GET = () =>
  handle(async () => {
    await requireUser();
    return incidents(null, 200);
  });
