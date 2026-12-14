'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { chime, getDuration, setSilenced, silencedUntil, soundReady, startAlarm, stopAlarm, unlockSound } from '@/lib/alarm';
import { dateTime, STATUS_LABEL } from '@/lib/format';
import { silenceDevice } from '@/lib/pushClient';
import { Icon } from './Icon';
import { useMe } from './Me';

const QUIET_KEY = 'np-quiet';
const QUIET_MIN_DAYS = 2;

/** Janela de alarme (queda ou latência alta) e aviso de cadastro novo, com o app aberto em qualquer tela. */
export function AlarmCenter() {
  const { me, refreshMe } = useMe();
  const [silenced, setLocal] = useState<number | null>(null);
  const [newcomer, setNewcomer] = useState(false);
  const [muted, setMuted] = useState(false);
  const pendingBefore = useRef<number | undefined>(undefined);
  const button = useRef<HTMLButtonElement>(null);

  const alarms = silenced === null ? [] : (me?.alarms ?? []).filter((a) => new Date(a.at).getTime() > silenced);
  const newest = alarms.reduce((a, x) => Math.max(a, new Date(x.at).getTime()), 0);
  const latest = (me?.alarms ?? []).reduce((a, x) => Math.max(a, new Date(x.at).getTime()), 0);
  const latestRef = useRef(latest);
  latestRef.current = latest;

  // Dias seguidos sem ocorrência: aparece uma vez a cada novo dia completo, a partir de 2, em cada aparelho.
  const [quietSeen, setQuietSeen] = useState<string | null | undefined>(undefined);
  const quietSince = me?.quietSince ?? null;
  const quietDays = quietSince ? Math.floor((Date.now() - new Date(quietSince).getTime()) / 86_400_000) : 0;
  const quietKey = `${quietSince}|${quietDays}`;
  const showQuiet = quietDays >= QUIET_MIN_DAYS && quietSeen !== undefined && quietSeen !== quietKey;
  function quietOk() {
    localStorage.setItem(QUIET_KEY, quietKey);
    setQuietSeen(quietKey);
  }

  useEffect(() => {
    setQuietSeen(localStorage.getItem(QUIET_KEY));
    setLocal(silencedUntil());
    window.addEventListener('pointerdown', unlockSound);
    window.addEventListener('keydown', unlockSound);
    unlockSound();
    const soundCheck = setInterval(() => setMuted(!soundReady()), 1000);
    const quiet = () => {
      setSilenced(latestRef.current);
      setLocal(latestRef.current);
    };
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type === 'np-refresh') void refreshMe();
      if (e.data?.type === 'np-silenced') quiet();
      if (e.data?.type === 'np-test') startAlarm(5);
    };
    // desligado em outra aba deste aparelho
    const onStorage = (e: StorageEvent) => e.key === 'np-silenced' && setLocal(silencedUntil());
    navigator.serviceWorker?.addEventListener('message', onMessage);
    window.addEventListener('storage', onStorage);
    return () => {
      clearInterval(soundCheck);
      window.removeEventListener('pointerdown', unlockSound);
      window.removeEventListener('keydown', unlockSound);
      window.removeEventListener('storage', onStorage);
      navigator.serviceWorker?.removeEventListener('message', onMessage);
    };
  }, [refreshMe]);

  // Problema novo: toca. Tudo voltou ou foi desligado: para.
  useEffect(() => {
    if (!newest) return;
    startAlarm(getDuration());
    button.current?.focus();
    return stopAlarm;
  }, [newest]);

  const pending = me?.pending.length;
  useEffect(() => {
    if (pending === undefined) return;
    if (pendingBefore.current !== undefined && pending > pendingBefore.current) {
      setNewcomer(true);
      chime();
    }
    if (!pending) setNewcomer(false);
    pendingBefore.current = pending;
  }, [pending]);

  function off() {
    setSilenced(newest);
    setLocal(newest);
    void silenceDevice().catch(() => undefined);
  }

  if (alarms.length) {
    return (
      <div className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-5 backdrop-blur-sm print:hidden">
        <div role="alertdialog" aria-labelledby="alarm-title" className="card w-full max-w-md border-bad/60! bg-panel! p-7 text-center shadow-[0_0_70px_rgb(255_107_120/0.35)]">
          <span className="live mx-auto grid size-20 place-items-center rounded-full bg-bad/20 text-bad"><Icon name="bell" size={42} /></span>
          <h2 id="alarm-title" className="mt-4 text-2xl font-extrabold tracking-tight">{alarms.length > 1 ? `${alarms.length} pontos com problema` : alarms[0].status === 'offline' ? 'Ponto fora do ar' : 'Conexão ruim'}</h2>
          <ul className="mt-3 max-h-48 space-y-1 overflow-auto">
            {alarms.map((a) => (
              <li key={a.id}><Link href={`/pontos/${a.id}`} onClick={off} className="font-bold text-sky hover:underline">{a.name}</Link> <span className="font-mono text-sm text-mute">{a.host}</span>{alarms.length > 1 && <span className="text-sm"> {STATUS_LABEL[a.status]}</span>}</li>
            ))}
          </ul>
          <button ref={button} className="btn btn-primary mt-6 w-full text-base!" onClick={off}>Desligar alarme</button>
          {muted && <p className="mt-3 text-sm text-warn">O navegador bloqueou o som. Toque em qualquer lugar para liberar.</p>}
        </div>
      </div>
    );
  }
  if (showQuiet) {
    return (
      <div className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-5 backdrop-blur-sm print:hidden">
        <div role="dialog" aria-modal="true" aria-labelledby="quiet-title" className="card w-full max-w-md border-ok/60! bg-panel! p-7 text-center shadow-[0_0_70px_rgb(47_224_143/0.3)]">
          <span className="mx-auto grid size-20 place-items-center rounded-full bg-ok/20 text-ok"><Icon name="check" size={42} /></span>
          <h2 id="quiet-title" className="mt-4 text-2xl font-extrabold tracking-tight">{quietDays} dias sem ocorrência</h2>
          <p className="mt-2 text-mute">Nenhum ponto caiu ou ficou lento desde {dateTime(quietSince)}. Rede estável!</p>
          <button autoFocus className="btn btn-primary mt-6 w-full text-base!" onClick={quietOk}>Ótimo!</button>
        </div>
      </div>
    );
  }
  if (newcomer && me?.pending.length) {
    return (
      <div role="alertdialog" aria-label="Novo cadastro" className="card fixed inset-x-4 top-4 z-40 mx-auto flex max-w-md flex-wrap items-center gap-3 border-brand/60! bg-panel! p-4 shadow-2xl print:hidden">
        <span className="text-sky"><Icon name="users" size={26} /></span>
        <p className="min-w-0 flex-1 text-sm"><strong className="block text-base">Novo cadastro</strong>{me.pending.join(', ')} aguarda sua aprovação.</p>
        <div className="flex gap-2">
          <button className="btn" onClick={() => setNewcomer(false)}>Depois</button>
          <Link className="btn btn-primary" href="/admin" onClick={() => setNewcomer(false)}>Ver</Link>
        </div>
      </div>
    );
  }
  if (muted) {
    return (
      <button className="btn fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+84px)] z-30 border-warn/60! bg-panel! shadow-2xl lg:bottom-5 print:hidden" onClick={() => chime()}>
        <span className="text-warn"><Icon name="bell" size={18} /></span> Toque para ligar o som do alarme
      </button>
    );
  }
  return null;
}
