import { handle, readBody } from '@/lib/api';
import { createService, serviceReport, servicesCsv } from '@/lib/services';
import { requireAdmin, requireServiceAccess } from '@/lib/users';

export const dynamic = 'force-dynamic';

/** ?from=2026-12-01&to=2026-12-31[&status=resolvido][&format=csv] */
export const GET = (req: Request) =>
  handle(async () => {
    await requireServiceAccess();
    const q = new URL(req.url).searchParams;
    const r = await serviceReport(q.get('from'), q.get('to'), q.get('status'));
    if (q.get('format') !== 'csv') return r;
    return new Response(servicesCsv(r), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="atendimentos-${r.from}-a-${r.to}.csv"`,
      },
    });
  });

export const POST = (req: Request) =>
  handle(async () => {
    await requireAdmin();
    return createService(await readBody(req));
  });
