'use client';

import { useEffect, useRef, useState } from 'react';
import { inMaintenance, maintenanceEnd, ms } from '@/lib/format';
import type { Target } from '@/lib/types';
import { send } from '@/lib/useApi';
import { Icon } from './Icon';

const OPTIONS: [number, string][] = [[30, '30 min'], [60, '1 hora'], [120, '2 horas'], [240, '4 horas'], [0, 'Até eu encerrar']];

/** Situação durante a manutenção: até quando vai e se o ponto já responde. */
export function maintenanceText(t: Target): string {
  const now = t.lastError ? 'sem resposta' : t.lastLatencyMs !== null ? `respondendo em ${ms(t.lastLatencyMs)}` : 'aguardando leitura';
  return `Em manutenção ${maintenanceEnd(t.maintUntil!)}. Agora: ${now}.`;
}

/** Janela para iniciar ou encerrar a manutenção. */
export function MaintenanceDialog({ target, onClose, onSaved }: { target: Target; onClose: () => void; onSaved: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => dialog.current?.showModal(), []);
  const on = inMaintenance(target);

  async function save(maintenance: number | null) {
    setBusy(true);
    setError('');
    try {
      await send('PATCH', `/api/targets/${target.id}`, { maintenance });
      onSaved();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} onCancel={(e) => { e.preventDefault(); if (!busy) onClose(); }} aria-labelledby="maint-title"
      className="m-auto w-[min(440px,calc(100vw-24px))] rounded-3xl border border-line bg-panel p-6 text-ink backdrop:bg-black/65 backdrop:backdrop-blur-sm">
      <h2 id="maint-title" className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight"><span className="text-sky"><Icon name="wrench" size={24} /></span> Manutenção: {target.name}</h2>
      <p className="mt-2 text-sm text-mute">
        {on ? `${maintenanceText(target)} Para mudar o prazo, escolha outro tempo.`
          : 'O ponto continua sendo verificado em silêncio: sem alarme e sem contar como queda no relatório. Quando o tempo acabar, volta ao normal sozinho. Um atendimento "Em aberto" é criado em ADM > Atendimentos.'}
      </p>
      <div className="mt-5 grid grid-cols-2 gap-2">
        {OPTIONS.map(([m, label]) => <button key={m} className={`btn ${m === 0 ? 'col-span-2' : ''}`} disabled={busy} onClick={() => void save(m)}>{label}</button>)}
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-bad">{error}</p>}
      <div className="mt-5 flex justify-end gap-2 border-t border-line pt-4">
        <button className="btn" disabled={busy} onClick={onClose}>Fechar</button>
        {on && <button className="btn btn-primary" disabled={busy} onClick={() => void save(null)}><Icon name="check" size={16} /> Encerrar manutenção</button>}
      </div>
    </dialog>
  );
}
