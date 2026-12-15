'use client';

import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { useMe } from '@/components/Me';
import { FRESH_MS, rate } from '@/components/Traffic';
import { ErrorBox, Loading } from '@/components/ui';
import { ago, inMaintenance, STATUS_LABEL } from '@/lib/format';
import type { Status, TrafficCard, TrafficPoint } from '@/lib/types';
import { useApi } from '@/lib/useApi';

const DOWN = 'var(--color-sky)';
const UP = 'var(--color-ok)';
const DOT: Record<Status, string> = { online: 'bg-ok', degraded: 'bg-warn', offline: 'bg-bad', unknown: 'bg-mute' };

/** Minigráfico da última hora (download e upload), sem eixos. */
function Spark({ points }: { points: TrafficPoint[] }) {
  const W = 200;
  const H = 34;
  if (points.length < 2) return <div className="grid h-[34px] place-items-center text-[11px] text-mute">Sem dados na última hora</div>;
  const ts = points.map((p) => new Date(p.at).getTime());
  const t1 = ts[ts.length - 1];
  const t0 = Math.min(ts[0], t1 - 60_000);
  const top = Math.max(1, ...points.map((p) => Math.max(p.rx, p.tx))) * 1.1;
  const x = (t: number) => ((t - t0) / (t1 - t0)) * W;
  const y = (v: number) => 2 + (1 - v / top) * (H - 4);
  // Linha simples e contínua, ligando todos os pontos.
  const line = (k: 'rx' | 'tx') => points.map((p, i) => `${i ? 'L' : 'M'}${x(ts[i]).toFixed(1)} ${y(p[k]).toFixed(1)}`).join('');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block h-[34px] w-full" aria-hidden="true">
      <path d={line('rx')} fill="none" stroke={DOWN} strokeWidth={1.8} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      <path d={line('tx')} fill="none" stroke={UP} strokeWidth={1.8} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

function Card({ c }: { c: TrafficCard }) {
  const last = c.points[c.points.length - 1];
  const fresh = !!last && Date.now() - new Date(last.at).getTime() < FRESH_MS;
  const silent = c.trafficOn && (!c.trafficAt || Date.now() - new Date(c.trafficAt).getTime() > FRESH_MS);
  const st = !c.active ? 'Pausado' : inMaintenance(c) ? 'Manutenção' : STATUS_LABEL[c.status];
  const dot = !c.active || inMaintenance(c) ? 'bg-mute' : DOT[c.status];
  return (
    <Link href={`/trafego/${c.id}`} title={`${c.name} – ${st}. Clique para ver o gráfico completo.`}
      className="card flex flex-col p-3 transition-colors hover:border-brand/60">
      <div className="flex items-center gap-2">
        <span className={`size-2.5 shrink-0 rounded-full ${dot}`} aria-label={st} />
        <strong className="min-w-0 flex-1 truncate text-sm">{c.name}</strong>
        <span className="text-mute"><Icon name="next" size={14} /></span>
      </div>
      <span className="truncate pl-4.5 font-mono text-[11px] text-mute">{c.trafficIface ?? 'sem interface WAN'}</span>

      {!c.trafficOn ? (
        <p className="mt-2 text-xs text-mute">Gráfico não ligado.</p>
      ) : (
        <>
          <div className="mt-2 grid grid-cols-2 gap-1 text-sm">
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-[11px] text-mute"><span className="size-1.5 rounded-full" style={{ background: DOWN }} /> Down</div>
              <div className="truncate font-extrabold">{fresh ? rate(last.rx) : '—'}</div>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-[11px] text-mute"><span className="size-1.5 rounded-full" style={{ background: UP }} /> Up</div>
              <div className="truncate font-extrabold">{fresh ? rate(last.tx) : '—'}</div>
            </div>
          </div>
          <div className="mt-1.5"><Spark points={c.points} /></div>
          <p className={`mt-1 truncate text-[11px] ${silent ? 'font-semibold text-warn' : 'text-mute'}`}>
            {silent ? `Sem envio ${c.trafficAt ? ago(c.trafficAt) : 'ainda'}` : `Atualizado ${ago(c.trafficAt)}`}
          </p>
        </>
      )}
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
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
          {data.map((c) => <Card key={c.id} c={c} />)}
        </div>
      )}
    </>
  );
}
