'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { dayKey, SERVICE_STATUS_LABEL } from '@/lib/format';
import type { Service, ServiceStatus } from '@/lib/types';
import { send } from '@/lib/useApi';
import { Icon } from './Icon';

export const SERVICE_TONE: Record<ServiceStatus, string> = {
  aberto: 'text-sky bg-brand/15 border-brand/45',
  pendente: 'text-warn bg-warn/12 border-warn/35',
  resolvido: 'text-ok bg-ok/12 border-ok/35',
};

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold">{label}</span>
      {children}
    </label>
  );
}

/** Novo atendimento ou edição de um existente. */
export function ServiceForm({ service, places, onlyDescription = false, onClose, onSaved }: {
  service?: Service; places: string[]; onlyDescription?: boolean; onClose: () => void; onSaved: () => void;
}) {
  const lock = onlyDescription; // permissão "descrição": os outros campos ficam só para leitura
  const dialog = useRef<HTMLDialogElement>(null);
  const [f, setF] = useState(() => ({
    day: service?.day ?? dayKey(),
    place: service?.place ?? '',
    description: service?.description ?? '',
    status: service?.status ?? ('aberto' as ServiceStatus),
    value: service ? service.value.toFixed(2).replace('.', ',') : '',
  }));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<typeof f>) => setF((old) => ({ ...old, ...patch }));

  useEffect(() => dialog.current?.showModal(), []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await send(service ? 'PUT' : 'POST', service ? `/api/services/${service.id}` : '/api/services', f);
      onSaved();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} onCancel={(e) => { e.preventDefault(); if (!busy) onClose(); }} aria-labelledby="service-title"
      className="m-auto max-h-[92dvh] w-[min(560px,calc(100vw-20px))] overflow-auto rounded-3xl border border-line bg-panel p-0 text-ink backdrop:bg-black/65 backdrop:backdrop-blur-sm">
      <form onSubmit={submit} className="space-y-4 p-5 sm:p-7">
        <div className="flex items-center justify-between">
          <h2 id="service-title" className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight">
            <span className="text-sky"><Icon name="wrench" size={24} /></span> {lock ? 'Editar descrição' : service ? 'Editar atendimento' : 'Novo atendimento'}
          </h2>
          <button type="button" className="grid size-10 place-items-center rounded-full text-mute hover:text-ink" aria-label="Fechar" disabled={busy} onClick={onClose}><Icon name="close" size={20} /></button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Data">
            <input className="field" type="date" required disabled={lock} value={f.day} onChange={(e) => set({ day: e.target.value })} />
          </Field>
          <Field label="Valor (R$)">
            <input className="field" inputMode="decimal" placeholder="0,00" disabled={lock} value={f.value} onChange={(e) => set({ value: e.target.value.replace(/[^\d.,]/g, '') })} />
          </Field>
        </div>
        <Field label="Local">
          <input className="field" required disabled={lock} maxLength={120} list="service-places" placeholder="Ex.: Loja Centro" value={f.place} onChange={(e) => set({ place: e.target.value })} />
          <datalist id="service-places">{places.map((p) => <option key={p} value={p} />)}</datalist>
        </Field>
        <Field label="Descrição do atendimento">
          <textarea className="field min-h-28 resize-y" required maxLength={2000} placeholder="O que foi feito ou o que falta fazer"
            value={f.description} onChange={(e) => set({ description: e.target.value })} />
        </Field>
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">Situação</legend>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(SERVICE_STATUS_LABEL) as ServiceStatus[]).map((s) => (
              <button key={s} type="button" disabled={lock} aria-pressed={f.status === s} onClick={() => set({ status: s })}
                className={`btn px-2! ${f.status === s ? SERVICE_TONE[s] : 'text-mute'}`}>{SERVICE_STATUS_LABEL[s]}</button>
            ))}
          </div>
        </fieldset>

        {error && <p role="alert" className="text-sm font-semibold text-bad">{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn" disabled={busy} onClick={onClose}>Cancelar</button>
          <button className="btn btn-primary" disabled={busy}><Icon name="check" size={17} /> {busy ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </form>
    </dialog>
  );
}
