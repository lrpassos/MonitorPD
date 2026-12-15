import { handle } from '@/lib/api';
import { ingest } from '@/lib/traffic';

export const dynamic = 'force-dynamic';

/** Chamada pelo script do MikroTik a cada 5 minutos (sem login: vale o token do próprio equipamento). */
export const POST = (req: Request) => handle(() => ingest(req));
