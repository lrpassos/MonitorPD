'use client';

import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { useMe } from '@/components/Me';
import { rate } from '@/components/Traffic';
import { ErrorBox, Loading, StatusPill } from '@/components/ui';
import { ago, inMaintenance } from '@/lib/format';
import type { TrafficCard, TrafficPoint } from '@/lib/types';
import { useApi } from '@/lib/useApi';

const DOWN = 'var(--color-sky)';
const UP = 'var(--color-ok)';

/** Minigráfico da última hora (download e upload), sem eixos. */
function Spark({ points }: { points: TrafficPoint[] }) {
  const W = 260;
  const H = 54;
  if (points.length < 2) return <div className="grid h-[54px] place-items-center text-xs text-mute">Sem dados na última hora</div>;
  const ts = points.map((p) => new Date(p.at).getTime());
  const t1 = ts[ts.length - 1];
  const t0 = t1 - 3_600_000;
  const top = Math.max(1, ...points.map((p) => Math.max(p.rx, p.tx))) * 1.1;
  const x = (t: number) => ((t - t0) / (t1 - t0)) * W;
  const y = (v: number) => 2 + (1 - v / top) * (H - 4);
  const line = (k: 'rx' | 'tx') => points.map((p, i) => `${i && ts[i] - ts[i - 1] <= 180_000 ? 'L' : 'M'}${x(ts[i]).toFixed(1)} ${y(p[k]).toFixed(1)}`).join('');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block h-[54px] w-full" aria-hidden="true">
      <path d={line('rx')} fill="none" stroke={DOWN} strokeWidth={1.8} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      <path d={line('tx')} fill="none" stroke={UP} strokeWidth={1.8} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

function Card({ c }: { c: TrafficCard }) {
  const last = c.points[c.points.length - 1];
  const fresh = !!last && Date.now() - new Date(last.at).getTime() < 3 * 60_000;
  const silent = c.trafficOn && (!c.trafficAt || Date.now() - new Date(c.trafficAt).getTime() > 5 * 60_000);
  return (
    <Link href={`/trafego/${c.id}`}
      className="card group flex flex-col p-4 transition-colors hover:border-brand/60">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <strong className="block truncate">{c.name}</strong>
          <span className="block truncate font-mono text-xs text-mute">{c.trafficIface ?? 'sem interface WAN'}</span>
        </div>
        <StatusPill status={c.status} active={c.active} maintenance={c.active && inMaintenance(c)} />
      </div>

      {!c.trafficOn ? (
        <p className="mt-3 flex-1 text-sm text-mute">Gráfico ainda não ligado neste MikroTik.</p>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <div>
              <div className="flex items-center gap-1.5 text-xs text-mute"><span className="size-2 rounded-full" style={{ background: DOWN }} /> Download</div>
              <div className="text-lg font-extrabold tracking-tight">{fresh ? rate(last.rx) : '—'}</div>
            </div>
            <div>
              <div className="flex items-center gap-1.5 text-xs text-mute"><span className="size-2 rounded-full" style={{ background: UP }} /> Upload</div>
              <div className="text-lg font-extrabold tracking-tight">{fresh ? rate(last.tx) : '—'}</div>
            </div>
          </div>
          <div className="mt-2"><Spark points={c.points} /></div>
          <p className={`mt-1 text-xs ${silent ? 'font-semibold text-warn' : 'text-mute'}`}>
            {silent ? `Sem envio do MikroTik ${c.trafficAt ? ago(c.trafficAt) : 'ainda'}` : `Atualizado ${ago(c.trafficAt)}`}
          </p>
        </>
      )}
      <span className="mt-2 flex items-center gap-1 text-sm font-semibold text-sky">Ver gráfico <Icon name="next" size={15} /></span>
    </Link>
  );
}

export default function TrafficPage() {
  const { me } = useMe();
  const { data, error, refresh } = useApi<TrafficCard[]>('/api/traffic/overview', 60_000);
  return (
    <>
      <h1 className="text-3xl font-extrabold tracking-tight">Tráfego</h1>
      <p className="mt-1 mb-5 text-mute">Download e upload da internet de cada MikroTik na última hora. Clique num equipamento para ver o gráfico completo.</p>
      {error && <ErrorBox message={error} onRetry={refresh} />}
      {!data ? !error && <Loading /> : data.length === 0 ? (
        <p className="card p-6 text-mute">
          Nenhum MikroTik cadastrado. O gráfico de tráfego é para equipamentos do tipo MikroTik{me?.admin ? ': cadastre ou edite um ponto e informe a interface WAN.' : '.'}
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {data.map((c) => <Card key={c.id} c={c} />)}
        </div>
      )}
    </>
  );
}
