import { handle } from '@/lib/api';
import { incidents } from '@/lib/targets';

export const dynamic = 'force-dynamic';
export const GET = () => handle(() => incidents(null, 200));
