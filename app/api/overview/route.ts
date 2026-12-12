import { handle } from '@/lib/api';
import { overview } from '@/lib/targets';
import { requireUser } from '@/lib/users';

export const dynamic = 'force-dynamic';
export const GET = () =>
  handle(async () => {
    await requireUser();
    return overview();
  });
