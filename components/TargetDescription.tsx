'use client';

import { useState } from 'react';
import { send } from '@/lib/useApi';
import { Icon } from './Icon';

/** Descrição livre do ponto. Nome e descrição editados por quem tem acesso ADM ou a permissão "Editar nome e descrição dos pontos". */
export function TargetDescription({ id, name, value, canEdit, onSaved }: {
  id: string; name: string; value: string | null; canEdit: boolean; onSaved: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [f, setF] = useState({ name: '', description: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!value && !canEdit) return null;

  function start() {
    setF({ name, description: value ?? '' });
    setError('');
    setEditing(true);
  }

  async function save() {
    setBusy(true);
    setError('');
    try {
      await send('PATCH', `/api/targets/${id}`, f);
      setEditing(false);
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <section className="card mb-5 p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold"><span className="text-sky"><Icon name="info" size={20} /></span> Descrição</h2>
        {canEdit && !editing && (
          <button className="btn" onClick={start}><Icon name="edit" size={16} /> Editar nome e descrição</button>
        )}
      </div>
      {editing ? (
        <div className="mt-3 space-y-3">
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">Nome do ponto</span>
            <input className="field" autoFocus required maxLength={80} disabled={busy} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">Descrição</span>
            <textarea className="field min-h-28 resize-y" maxLength={1000} disabled={busy}
              placeholder="Ex.: endereço, contato no local, onde fica o equipamento, observações" value={f.description}
              onChange={(e) => setF({ ...f, description: e.target.value })} />
            <span className="mt-1 block text-right text-xs text-mute">{f.description.length}/1000</span>
          </label>
          {error && <p role="alert" className="text-sm font-semibold text-bad">{error}</p>}
          <div className="flex justify-end gap-2">
            <button className="btn" disabled={busy} onClick={() => setEditing(false)}>Cancelar</button>
            <button className="btn btn-primary" disabled={busy || !f.name.trim()} onClick={() => void save()}><Icon name="check" size={16} /> {busy ? 'Salvando…' : 'Salvar'}</button>
          </div>
        </div>
      ) : (
        <p className={`mt-2 whitespace-pre-line ${value ? '' : 'text-mute'}`}>{value || 'Nenhuma descrição ainda.'}</p>
      )}
    </section>
  );
}
