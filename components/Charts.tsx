'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { dateTime, duration, ms, percent } from '@/lib/format';
import type { DayStat, Reading } from '@/lib/types';

const BLUE = 'var(--color-brand)';
const RED = 'var(--color-bad)';

/** Últimas leituras em barrinhas: altura = latência; falha = barra vermelha com x. */
export function PulseBars({ readings, limit }: { readings: Reading[]; limit: number }) {
  if (!readings.length) return <span className="text-sm text-mute">sem leituras</span>;
  const top = readings.reduce((a, r) => Math.max(a, r.latencyMs ?? 0), limit / 2) || 1;
  const fails = readings.filter((r) => !r.ok).length;
  const W = 180;
  return (
    <svg viewBox={`0 0 ${W} 48`} className="h-9 w-34 min-w-0 shrink" role="img" aria-label={`Últimas ${readings.length} leituras, ${fails} com falha`}>
      {readings.map((r, i) => {
        const x = W - (readings.length - i) * 6;
        const h = r.ok ? Math.max(4, ((r.latencyMs ?? 0) / top) * 46) : 46;
        return (
          <g key={r.at}>
            <rect x={x} y={48 - h} width={4} height={h} rx={2} fill={r.ok ? BLUE : RED} fillOpacity={r.ok ? 1 : 0.35} />
            {!r.ok && <path d={`M${x} 21l4 4m0-4l-4 4`} stroke={RED} strokeWidth={1.5} />}
            <title>{`${dateTime(r.at)}: ${r.ok ? ms(r.latencyMs) : (r.error ?? 'falha')}`}</title>
          </g>
        );
      })}
    </svg>
  );
}

export function niceTop(v: number): number {
  const p = 10 ** Math.floor(Math.log10(Math.max(v, 1)));
  return [1, 1.5, 2, 3, 4, 5, 8, 10].map((k) => k * p).find((k) => k >= v) ?? v;
}

export const hour = (t: number) => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

export function LatencyChart({ readings, limit, intervalMin }: { readings: Reading[]; limit: number; intervalMin: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(800);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const o = new ResizeObserver(() => setW(Math.max(260, el.clientWidth)));
    o.observe(el);
    return () => o.disconnect();
  }, []);

  if (!readings.length) return <p className="text-mute">Ainda não há leituras nas últimas 24 horas.</p>;

  const H = 230;
  const L = 44;
  const R = 12;
  const T = 14;
  const B = 26;
  const pts = readings.map((r) => ({ ...r, t: new Date(r.at).getTime() }));
  const t1 = pts[pts.length - 1].t;
  const t0 = Math.min(pts[0].t, t1 - 60_000);
  const peak = pts.reduce((a, p) => Math.max(a, p.latencyMs ?? 0), 0);
  // O limite só entra na escala quando está perto dos dados; senão achataria a linha.
  const showLimit = limit <= peak * 2.5;
  const top = niceTop(Math.max(peak * 1.1, showLimit ? limit * 1.1 : 0, 10));
  const x = (t: number) => L + ((t - t0) / (t1 - t0)) * (W - L - R);
  const y = (v: number) => T + (1 - v / top) * (H - T - B);

  // Falha ou buraco no monitoramento interrompe a linha.
  let d = '';
  let prev = 0;
  for (const p of pts) {
    if (!p.ok || p.latencyMs === null) {
      prev = 0;
      continue;
    }
    d += `${prev && p.t - prev < intervalMin * 180_000 ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.latencyMs).toFixed(1)}`;
    prev = p.t;
  }

  const move = (e: PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    let best = 0;
    pts.forEach((p, i) => {
      if (Math.abs(x(p.t) - px) < Math.abs(x(pts[best].t) - px)) best = i;
    });
    setHover(best);
  };
  const key = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!step) return;
    e.preventDefault();
    setHover((h) => Math.min(pts.length - 1, Math.max(0, (h ?? pts.length) + step)));
  };
  const h = hover === null ? null : pts[Math.min(hover, pts.length - 1)];
  const ticks = W < 500 ? 3 : 5;
  const fails = pts.filter((p) => !p.ok);

  return (
    <>
      <div ref={box} className="relative">
        <svg width={W} height={H} className="block max-w-full touch-pan-y" tabIndex={0} role="img"
          aria-label={`Latência em 24 horas. Pico de ${ms(peak)}, ${fails.length} falhas. Use as setas para percorrer.`}
          onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHover(null)} onKeyDown={key} onBlur={() => setHover(null)}>
          {[0, 0.5, 1].map((f) => (
            <g key={f}>
              <line x1={L} x2={W - R} y1={y(top * f)} y2={y(top * f)} stroke="var(--color-line)" />
              <text x={L - 8} y={y(top * f) + 4} textAnchor="end" fontSize={11} fill="var(--color-mute)">{Math.round(top * f)}</text>
            </g>
          ))}
          {Array.from({ length: ticks }, (_, i) => t0 + ((t1 - t0) * i) / (ticks - 1)).map((t, i) => (
            <text key={t} x={x(t)} y={H - 7} fontSize={11} fill="var(--color-mute)" textAnchor={i === 0 ? 'start' : i === ticks - 1 ? 'end' : 'middle'}>{hour(t)}</text>
          ))}
          {fails.map((p) => <line key={p.at} x1={x(p.t)} x2={x(p.t)} y1={T} y2={H - B} stroke={RED} strokeWidth={2} strokeOpacity={0.45} />)}
          {showLimit && <line x1={L} x2={W - R} y1={y(limit)} y2={y(limit)} stroke="var(--color-warn)" strokeDasharray="5 5" />}
          <path d={d} fill="none" stroke={BLUE} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {h && (
            <>
              <line x1={x(h.t)} x2={x(h.t)} y1={T} y2={H - B} stroke="var(--color-mute)" />
              {h.ok && h.latencyMs !== null && <circle cx={x(h.t)} cy={y(h.latencyMs)} r={5} fill={BLUE} stroke="var(--color-panel)" strokeWidth={2} />}
            </>
          )}
        </svg>
        {h && (
          <div className="pointer-events-none absolute top-2 w-44 rounded-xl border border-line bg-bg px-3 py-2 text-sm shadow-xl"
            style={{ left: Math.max(0, Math.min(W - 176, x(h.t) > W / 2 ? x(h.t) - 188 : x(h.t) + 12)) }}>
            <strong>{h.ok ? ms(h.latencyMs) : 'Falha'}</strong>
            {!h.ok && <div>{h.error}</div>}
            <div className="text-xs text-mute">{dateTime(h.at)}</div>
          </div>
        )}
      </div>
      <p className="mt-2 text-xs text-mute">
        Em milissegundos. {fails.length > 0 && 'Faixas vermelhas são falhas. '}
        {showLimit ? `A linha tracejada é o limite de ${limit} ms.` : `O limite de ${limit} ms está bem acima das leituras.`}
      </p>
      <details className="mt-2 text-sm">
        <summary className="font-semibold text-sky">Ver últimas leituras em tabela</summary>
        <div className="mt-2 max-h-72 overflow-auto">
          <table className="data w-full">
            <thead><tr><th>Horário</th><th className="num">Latência</th><th>Resultado</th></tr></thead>
            <tbody>
              {pts.slice(-50).reverse().map((p) => (
                <tr key={p.at}><td className="whitespace-nowrap">{dateTime(p.at)}</td><td className="num">{ms(p.latencyMs)}</td><td>{p.ok ? 'Respondeu' : p.error}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}

const dayTone = (u: number | null) => (u === null ? 'bg-mute/20' : u >= 0.999 ? 'bg-ok' : u >= 0.98 ? 'bg-warn' : 'bg-bad');
const dayLabel = (d: string) => d.split('-').reverse().slice(0, 2).join('/');

export function DayStrip({ days }: { days: DayStat[] }) {
  const [sel, setSel] = useState(days.length - 1);
  const s = days[sel];
  return (
    <>
      <div className="flex gap-0.5 sm:gap-1">
        {days.map((d, i) => (
          <button key={d.day} onClick={() => setSel(i)} onPointerEnter={() => setSel(i)} onFocus={() => setSel(i)} aria-label={`${dayLabel(d.day)}: ${percent(d.uptime)}`}
            className={`h-11 min-w-0 flex-1 rounded ${dayTone(d.uptime)} ${i === sel ? 'ring-2 ring-ink' : 'opacity-80'}`} />
        ))}
      </div>
      <p className="mt-3">
        <strong>{dayLabel(s.day)}: {s.uptime === null ? 'sem medição' : `${percent(s.uptime)} disponível`}</strong>
        {s.offlineS > 0 && <span className="text-mute">, {duration(s.offlineS)} offline</span>}
        {s.maintS > 0 && <span className="text-mute">, {duration(s.maintS)} em manutenção</span>}
      </p>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-mute">
        {[['bg-ok', '99,9% ou mais'], ['bg-warn', 'de 98% a 99,9%'], ['bg-bad', 'abaixo de 98%'], ['bg-mute/20', 'sem medição']].map(([c, l]) => (
          <li key={l} className="flex items-center gap-1.5"><span className={`size-2.5 rounded-sm ${c}`} /> {l}</li>
        ))}
      </ul>
    </>
  );
}
