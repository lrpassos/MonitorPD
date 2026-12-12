import { handle } from '@/lib/api';
import { overview } from '@/lib/targets';

export const dynamic = 'force-dynamic';
export const GET = () => handle(overview);
