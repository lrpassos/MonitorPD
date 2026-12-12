import { handle } from '@/lib/api';
import { monthlyReport, reportCsv } from '@/lib/report';
import { requireUser } from '@/lib/users';

export const dynamic = 'force-dynamic';

/** ?month=2026-12 (JSON) ou ?month=2026-12&format=csv */
export const GET = (req: Request) =>
  handle(async () => {
    await requireUser();
    const q = new URL(req.url).searchParams;
    const report = await monthlyReport(q.get('month') ?? '');
    if (q.get('format') !== 'csv') return report;
    return new Response(reportCsv(report), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="disponibilidade-${report.month}.csv"`,
      },
    });
  });
