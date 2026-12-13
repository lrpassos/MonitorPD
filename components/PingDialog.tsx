'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { METHOD_LABEL } from '@/lib/format';
import type { Target } from '@/lib/types';
import { send } from '@/lib/useApi';
import { Icon } from './Icon';

const COUNTS: [number, string][] = [[10, '10'], [30, '30'], [100, '100']];
const GAP_MS = 1000;

interface Line {
  n: number;
  ok: boolean;
  latencyMs: number | null;
  error: string | null;
}

/** Janela estilo terminal: pinga o ponto uma vez por segundo e mostra o resumo no fim. */
export function PingDialog({ target, onClose }: { target: Target; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const run = useRef(0); // cada execução tem um número; trocar o número cancela a anterior
  const [count, setCount] = useState(10);
  const [total, setTotal] = useState(10);
  const [lines, setLines] = useState<Line[]>([]);
  const [running, setRunning] = useState(false);
  const [problem, setProblem] = useState('');

  const start = useCallback(async (howMany: number) => {
    const me = ++run.current;
    setTotal(howMany);
    setLines([]);
    setProblem('');
    setRunning(true);
    for (let n = 1; n <= howMany && run.current === me; n++) {
      const t0 = Date.now();
      try {
        const r = await send<Omit<Line, 'n'>>('POST', `/api/targets/${target.id}/ping`);
        if (run.current !== me) return;
        setLines((l) => [...l, { n, ...r }]);
      } catch (e) {
        if (run.current !== me) return;
        setProblem((e as Error).message);
        break;
      }
      const wait = GAP_MS - (Date.now() - t0);
      if (wait > 0 && n < howMany) await new Promise((r) => setTimeout(r, wait));
    }
    if (run.current === me) setRunning(false);
  }, [target.id]);

  const stop = () => {
    run.current++;
    setRunning(false);
  };

  useEffect(() => {
    dialog.current?.showModal();
    void start(10);
    return () => { run.current++; };
  }, [start]);

  useEffect(() => {
    screen.current?.scrollTo({ top: screen.current.scrollHeight });
  }, [lines, running]);

  const okTimes = lines.filter((l) => l.ok && l.latencyMs !== null).map((l) => l.latencyMs!);
  const lost = lines.length - lines.filter((l) => l.ok).length;
  const fmt = (v: number) => `${Math.round(v)} ms`;
  const close = () => { stop(); onClose(); };
  const where = `${METHOD_LABEL[target.method]}${target.port ? ` na porta ${target.port}` : ''}`;

  return (
    <dialog ref={dialog} onCancel={(e) => { e.preventDefault(); close(); }} aria-labelledby="ping-title"
      className="m-auto w-[min(640px,calc(100vw-24px))] rounded-3xl border border-line bg-panel p-6 text-ink backdrop:bg-black/65 backdrop:backdrop-blur-sm">
      <h2 id="ping-title" className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight">
        <span className="text-sky"><Icon name="ping" size={24} /></span> Ping: {target.name}
      </h2>
      <p className="mt-1 text-sm text-mute">
        Testando <span className="font-mono text-ink">{target.host}</span> ({where}) a partir do servidor do MonitorPD, uma vez por segundo.
      </p>

      <div ref={screen} role="log" aria-live="polite"
        className="mt-4 h-72 overflow-y-auto rounded-2xl border border-line bg-[#050c1b] p-4 font-mono text-[13px] leading-relaxed text-[#d7e6ff]">
        <div className="text-[#8fa3c4]">Disparando {target.host} com {total} tentativas:</div>
        {lines.map((l) => (
          <div key={l.n}>
            {l.ok
              ? <span>Resposta de {target.host}: <span className="text-[#2fe08f]">tempo={fmt(l.latencyMs ?? 0)}</span></span>
              : <span className="text-[#ff6b78]">{l.error ?? 'Sem resposta'}</span>}
          </div>
        ))}
        {running && <div className="text-[#8fa3c4]"><span className="spin inline-block">⟳</span> aguardando resposta…</div>}
        {!running && lines.length > 0 && (
          <div className="mt-3 border-t border-white/10 pt-3">
            <div>Estatísticas do ping para {target.host}:</div>
            <div>
              {'  '}Enviados = {lines.length}, Recebidos = {lines.length - lost},{' '}
              <span className={lost ? 'text-[#ff6b78]' : 'text-[#2fe08f]'}>Perdidos = {lost} ({Math.round((lost / lines.length) * 100)}% de perda)</span>
            </div>
            {okTimes.length > 0 && (
              <div>
                {'  '}Mínimo = {fmt(Math.min(...okTimes))}, Máximo = {fmt(Math.max(...okTimes))}, Média = {fmt(okTimes.reduce((a, b) => a + b, 0) / okTimes.length)}
              </div>
            )}
          </div>
        )}
      </div>
      {problem && <p role="alert" className="mt-3 text-sm text-bad">{problem}</p>}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <div className="flex items-center gap-2 text-sm text-mute">
          Tentativas:
          {COUNTS.map(([n, label]) => (
            <button key={n} className={`btn px-3! py-1.5! ${count === n ? 'border-brand! text-sky' : ''}`} disabled={running}
              onClick={() => setCount(n)}>{label}</button>
          ))}
        </div>
        <div className="flex gap-2">
          {running
            ? <button className="btn" onClick={stop}><Icon name="pause" size={16} /> Parar</button>
            : <button className="btn btn-primary" onClick={() => void start(count)}><Icon name="play" size={16} /> {lines.length ? 'Pingar de novo' : 'Iniciar'}</button>}
          <button className="btn" onClick={close}>Fechar</button>
        </div>
      </div>
    </dialog>
  );
}
