'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { ago, dateTime } from '@/lib/format';
import type { Target, TrafficData, TrafficRange } from '@/lib/types';
import { send, useApi } from '@/lib/useApi';
import { hour, niceTop } from './Charts';
import { Icon } from './Icon';
import { ErrorBox, Loading } from './ui';

const DOWN = 'var(--color-sky)';
const UP = 'var(--color-ok)';

const RANGES: [TrafficRange, string][] = [['6h', '6 h'], ['24h', '24 h'], ['7d', '7 dias'], ['30d', '30 dias']];

/** bits por segundo em texto: 850 kbps, 12,4 Mbps, 1,2 Gbps */
export function rate(bps: number | null | undefined): string {
  if (bps === null || bps === undefined || !Number.isFinite(bps)) return '—';
  const f = (v: number, d: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: d });
  if (bps >= 1e9) return `${f(bps / 1e9, 2)} Gbps`;
  if (bps >= 1e6) return `${f(bps / 1e6, bps >= 1e8 ? 0 : 1)} Mbps`;
  return `${f(bps / 1e3, 0)} kbps`;
}

function Stat({ label, value, hint, color }: { label: string; value: string; hint?: string; color: string }) {
  return (
    <div className="rounded-2xl border border-line p-3">
      <div className="flex items-center gap-1.5 text-sm text-mute"><span className="size-2.5 rounded-full" style={{ background: color }} /> {label}</div>
      <div className="mt-0.5 text-xl font-extrabold tracking-tight">{value}</div>
      {hint && <div className="text-xs text-mute">{hint}</div>}
    </div>
  );
}

/** Seção da página do MikroTik: download e upload da WAN, enviados pelo próprio equipamento. */
export function TrafficSection({ target, admin, onChanged }: { target: Target; admin: boolean; onChanged: () => void }) {
  const [range, setRange] = useState<TrafficRange>('24h');
  const [scripting, setScripting] = useState(false);
  const { data, error, refresh } = useApi<TrafficData>(`/api/targets/${target.id}/traffic?range=${range}`, 60_000);

  const last = data?.points[data.points.length - 1];
  const fresh = !!last && Date.now() - new Date(last.at).getTime() < 3 * 60_000;
  const lastAt = data?.lastAt ?? target.trafficAt;
  const silent = target.trafficOn && (!lastAt || Date.now() - new Date(lastAt).getTime() > 5 * 60_000);

  return (
    <section className="card mb-5 p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">Tráfego da internet <span className="font-mono text-sm font-normal text-mute">({target.trafficIface})</span></h2>
        <div className="flex flex-wrap gap-1.5">
          {RANGES.map(([k, l]) => (
            <button key={k} className={`btn px-3! py-1.5! text-sm ${range === k ? 'border-brand! text-sky' : ''}`} onClick={() => setRange(k)}>{l}</button>
          ))}
          {admin && <button className="btn px-3! py-1.5! text-sm" onClick={() => setScripting(true)}><Icon name="key" size={15} /> Script do MikroTik</button>}
        </div>
      </div>

      {!target.trafficOn ? (
        <p className="rounded-2xl border border-line p-4 text-mute">
          O gráfico ainda não foi ligado neste MikroTik. {admin ? 'Clique em "Script do MikroTik", copie o script e cole no terminal do Winbox.' : 'Peça ao administrador para gerar o script.'}
        </p>
      ) : !data ? (
        error ? <ErrorBox message={error} onRetry={refresh} /> : <Loading />
      ) : (
        <>
          {silent && (
            <p role="alert" className="mb-3 rounded-xl border border-warn/50 p-3 text-sm">
              <strong className="text-warn">O MikroTik não envia dados {lastAt ? `desde ${dateTime(lastAt)}` : 'ainda'}.</strong>{' '}
              Confira se o script e o agendamento <span className="font-mono">monitorpd-trafego</span> estão no MikroTik e se o nome da interface está certo (veja o Log do Winbox).
            </p>
          )}
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Download agora" value={fresh ? rate(last!.rx) : '—'} hint={fresh ? `atualizado ${ago(last!.at)}` : 'sem dado recente'} color={DOWN} />
            <Stat label="Upload agora" value={fresh ? rate(last!.tx) : '—'} hint={fresh ? `atualizado ${ago(last!.at)}` : 'sem dado recente'} color={UP} />
            <Stat label="Pico de download" value={rate(data.peak?.rx)} hint={`média ${rate(data.avg?.rx)}`} color={DOWN} />
            <Stat label="Pico de upload" value={rate(data.peak?.tx)} hint={`média ${rate(data.avg?.tx)}`} color={UP} />
          </div>
          <TrafficChart data={data} />
        </>
      )}

      {scripting && <ScriptDialog target={target} onClose={() => { setScripting(false); refresh(); onChanged(); }} />}
    </section>
  );
}

function TrafficChart({ data }: { data: TrafficData }) {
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

  const pts = data.points.map((p) => ({ ...p, t: new Date(p.at).getTime() }));
  if (!pts.length) {
    return <div ref={box}><p className="text-mute">Ainda não há dados neste período. O primeiro ponto aparece uns 2 minutos depois de o script começar a rodar.</p></div>;
  }

  const H = 240;
  const L = 52;
  const R = 12;
  const T = 14;
  const B = 26;
  const t1 = pts[pts.length - 1].t;
  const t0 = Math.min(pts[0].t, t1 - data.step * 1000);
  const peak = pts.reduce((a, p) => Math.max(a, p.rx, p.tx), 0);
  const mega = peak >= 1e6;
  const unit = mega ? 1e6 : 1e3;
  const top = niceTop(Math.max((peak / unit) * 1.1, mega ? 1 : 10)) * unit;
  const x = (t: number) => L + ((t - t0) / (t1 - t0 || 1)) * (W - L - R);
  const y = (v: number) => T + (1 - v / top) * (H - T - B);

  // Buraco nos envios (MikroTik desligado ou sem internet) interrompe a linha.
  const line = (key: 'rx' | 'tx') => {
    let d = '';
    let prev = 0;
    for (const p of pts) {
      d += `${prev && p.t - prev <= data.step * 3000 ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p[key]).toFixed(1)}`;
      prev = p.t;
    }
    return d;
  };
  const area = (key: 'rx' | 'tx') => {
    // área só nos trechos contínuos
    let d = '';
    let run: typeof pts = [];
    const flush = () => {
      if (run.length > 1) {
        d += `M${x(run[0].t).toFixed(1)} ${y(0).toFixed(1)}` + run.map((p) => `L${x(p.t).toFixed(1)} ${y(p[key]).toFixed(1)}`).join('') + `L${x(run[run.length - 1].t).toFixed(1)} ${y(0).toFixed(1)}Z`;
      }
      run = [];
    };
    for (const p of pts) {
      if (run.length && p.t - run[run.length - 1].t > data.step * 3000) flush();
      run.push(p);
    }
    flush();
    return d;
  };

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
  const long = data.step > 60;
  const tick = (t: number) => (long ? new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : hour(t));
  const axis = (v: number) => (v / unit).toLocaleString('pt-BR', { maximumFractionDigits: 1 });

  return (
    <>
      <div ref={box} className="relative">
        <svg width={W} height={H} className="block max-w-full touch-pan-y" tabIndex={0} role="img"
          aria-label={`Download e upload. Pico de ${rate(peak)}. Use as setas para percorrer.`}
          onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHover(null)} onKeyDown={key} onBlur={() => setHover(null)}>
          {[0, 0.5, 1].map((f) => (
            <g key={f}>
              <line x1={L} x2={W - R} y1={y(top * f)} y2={y(top * f)} stroke="var(--color-line)" />
              <text x={L - 8} y={y(top * f) + 4} textAnchor="end" fontSize={11} fill="var(--color-mute)">{axis(top * f)}</text>
            </g>
          ))}
          {Array.from({ length: ticks }, (_, i) => t0 + ((t1 - t0) * i) / (ticks - 1)).map((t, i) => (
            <text key={t} x={x(t)} y={H - 7} fontSize={11} fill="var(--color-mute)" textAnchor={i === 0 ? 'start' : i === ticks - 1 ? 'end' : 'middle'}>{tick(t)}</text>
          ))}
          <path d={area('rx')} fill={DOWN} fillOpacity={0.12} />
          <path d={area('tx')} fill={UP} fillOpacity={0.1} />
          <path d={line('rx')} fill="none" stroke={DOWN} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          <path d={line('tx')} fill="none" stroke={UP} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {h && (
            <>
              <line x1={x(h.t)} x2={x(h.t)} y1={T} y2={H - B} stroke="var(--color-mute)" />
              <circle cx={x(h.t)} cy={y(h.rx)} r={5} fill={DOWN} stroke="var(--color-panel)" strokeWidth={2} />
              <circle cx={x(h.t)} cy={y(h.tx)} r={5} fill={UP} stroke="var(--color-panel)" strokeWidth={2} />
            </>
          )}
        </svg>
        {h && (
          <div className="pointer-events-none absolute top-2 w-48 rounded-xl border border-line bg-bg px-3 py-2 text-sm shadow-xl"
            style={{ left: Math.max(0, Math.min(W - 192, x(h.t) > W / 2 ? x(h.t) - 204 : x(h.t) + 12)) }}>
            <div className="flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ background: DOWN }} /> Download <strong className="ml-auto">{rate(h.rx)}</strong></div>
            <div className="flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ background: UP }} /> Upload <strong className="ml-auto">{rate(h.tx)}</strong></div>
            <div className="mt-0.5 text-xs text-mute">{dateTime(h.at)}{long ? ` (média de ${data.step >= 3600 ? '1 hora' : '10 min'})` : ''}</div>
          </div>
        )}
      </div>
      <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-mute">
        <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded" style={{ background: DOWN }} /> Download</span>
        <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded" style={{ background: UP }} /> Upload</span>
        <span>Em {mega ? 'Mbps' : 'kbps'}, média de cada {data.step >= 3600 ? 'hora' : data.step > 60 ? '10 minutos' : 'minuto'}.</span>
      </p>
    </>
  );
}

function ScriptDialog({ target, onClose }: { target: Target; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [script, setScript] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => dialog.current?.showModal(), []);

  async function generate() {
    setBusy(true);
    setProblem('');
    try {
      setScript((await send<{ script: string }>('POST', `/api/targets/${target.id}/traffic`)).script);
    } catch (e) {
      setProblem((e as Error).message);
    }
    setBusy(false);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(script);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setProblem('Não deu para copiar sozinho. Selecione o texto e copie com Ctrl+C.');
    }
  }

  return (
    <dialog ref={dialog} onCancel={(e) => { e.preventDefault(); onClose(); }} aria-labelledby="script-title"
      className="m-auto max-h-[92dvh] w-[min(720px,calc(100vw-24px))] overflow-auto rounded-3xl border border-line bg-panel p-6 text-ink backdrop:bg-black/65 backdrop:backdrop-blur-sm">
      <h2 id="script-title" className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight">
        <span className="text-sky"><Icon name="key" size={24} /></span> Script do gráfico: {target.name}
      </h2>

      {!script ? (
        <>
          <p className="mt-3">
            O script faz o MikroTik enviar ao MonitorPD, a cada minuto, quanto passou pela interface <span className="font-mono text-sky">{target.trafficIface}</span>.
            Nenhuma porta é aberta no equipamento.
          </p>
          {target.trafficOn && (
            <p className="mt-3 rounded-xl border border-warn/50 p-3 text-sm">
              <strong className="text-warn">Este MikroTik já tem um script.</strong> Gerar outro desliga o anterior: depois cole o novo no Winbox.
            </p>
          )}
        </>
      ) : (
        <>
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm">
            <li>No Winbox, abra <strong>New Terminal</strong>.</li>
            <li>Cole o script inteiro (clique com o botão direito, <strong>Paste</strong>) e tecle Enter.</li>
            <li>Em uns 2 minutos o gráfico começa a aparecer aqui.</li>
          </ol>
          <textarea readOnly value={script} rows={12} onFocus={(e) => e.currentTarget.select()}
            className="mt-3 w-full resize-y rounded-2xl border border-line bg-[#050c1b] p-3 font-mono text-[12px] leading-relaxed text-[#d7e6ff]" />
          <p className="mt-2 text-xs text-mute">
            O script tem uma chave só deste equipamento: não compartilhe. Ele cria em System o script e o agendamento <span className="font-mono">monitorpd-trafego</span>;
            para desligar, apague os dois no Winbox.
          </p>
        </>
      )}
      {problem && <p role="alert" className="mt-3 text-sm text-bad">{problem}</p>}

      <div className="mt-5 flex justify-end gap-2 border-t border-line pt-4">
        {script
          ? <button className="btn btn-primary" onClick={copy}><Icon name="check" size={16} /> {copied ? 'Copiado!' : 'Copiar script'}</button>
          : <button className="btn btn-primary" onClick={generate} disabled={busy}><Icon name="key" size={16} /> {busy ? 'Gerando…' : 'Gerar script'}</button>}
        <button className="btn" onClick={onClose}>Fechar</button>
      </div>
    </dialog>
  );
}
