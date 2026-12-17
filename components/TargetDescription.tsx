'use client';

import { useState } from 'react';
import { send } from '@/lib/useApi';
import { Icon } from './Icon';

/** Descrição livre do ponto. Edita quem tem acesso ADM ou a permissão "Editar descrição dos pontos". */
export function TargetDescription({ id, value, canEdit, onSaved }: { id: string; value: string | null; canEdit: boolean; onSaved: () => void }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!value && !canEdit) return null;

  function start() {
    setText(value ?? '');
    setError('');
    setEditing(true);
  }

  async function save() {
    setBusy(true);
    setError('');
    try {
      await send('PATCH', `/api/targets/${id}`, { description: text });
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
          <button className="btn" onClick={start}><Icon name="edit" size={16} /> {value ? 'Editar descrição' : 'Adicionar descrição'}</button>
        )}
      </div>
      {editing ? (
        <div className="mt-3">
          <textarea className="field min-h-28 resize-y" autoFocus maxLength={1000} disabled={busy} aria-label="Descrição do ponto"
            placeholder="Ex.: endereço, contato no local, onde fica o equipamento, observações" value={text} onChange={(e) => setText(e.target.value)} />
          <div className="mt-1 text-right text-xs text-mute">{text.length}/1000</div>
          {error && <p role="alert" className="text-sm font-semibold text-bad">{error}</p>}
          <div className="mt-2 flex justify-end gap-2">
            <button className="btn" disabled={busy} onClick={() => setEditing(false)}>Cancelar</button>
            <button className="btn btn-primary" disabled={busy} onClick={() => void save()}><Icon name="check" size={16} /> {busy ? 'Salvando…' : 'Salvar'}</button>
          </div>
        </div>
      ) : (
        <p className={`mt-2 whitespace-pre-line ${value ? '' : 'text-mute'}`}>{value || 'Nenhuma descrição ainda.'}</p>
      )}
    </section>
  );
}
