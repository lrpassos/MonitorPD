'use client';

import { useState } from 'react';
import { Icon } from '@/components/Icon';
import { IncidentList } from '@/components/IncidentList';
import { useMe } from '@/components/Me';
import { ErrorBox, Loading } from '@/components/ui';
import { DIAGNOSIS_LABEL } from '@/lib/format';
import type { DiagnosisType, Incident } from '@/lib/types';
import { send, useApi } from '@/lib/useApi';

const FILTERS: [DiagnosisType | 'todos' | 'abertos', string][] = [
  ['todos', 'Todos'],
  ['abertos', 'Em aberto'],
  ...(Object.entries(DIAGNOSIS_LABEL) as [DiagnosisType, string][]),
];

export default function IncidentsPage() {
  const { data, error, refresh } = useApi<Incident[]>('/api/incidents', 60_000);
  const { me } = useMe();
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>('todos');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const items = (data ?? []).filter((i) => filter === 'todos' || (filter === 'abertos' ? !i.endedAt : i.diagnosis === filter));
  const closed = (data ?? []).filter((i) => i.endedAt).length;

  async function clear() {
    if (!confirm('Limpar o histórico de incidentes?\n\nSomem da lista os incidentes já encerrados, para todos os usuários. Os que estão em aberto continuam. O relatório mensal e o semanal não mudam.')) return;
    setBusy(true);
    setMsg('');
    try {
      await send('DELETE', '/api/incidents');
      setMsg('Histórico limpo.');
      refresh();
    } catch (e) {
      setMsg((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold tracking-tight">Incidentes</h1>
        {me?.admin && closed > 0 && (
          <button className="btn" disabled={busy} onClick={() => void clear()}><Icon name="trash" size={16} /> {busy ? 'Limpando…' : 'Limpar histórico'}</button>
        )}
      </div>
      {msg && <p role="status" className="mb-3 text-sm">{msg}</p>}
      <div className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map(([key, label]) => (
          <button key={key} className={`btn ${filter === key ? 'border-brand! text-sky' : ''}`} aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>
        ))}
      </div>
      {error && <ErrorBox message={error} onRetry={refresh} />}
      {data ? <IncidentList items={items} showName /> : !error && <Loading />}
      {data && data.length >= 200 && <p className="mt-3 text-sm text-mute">Mostrando os 200 mais recentes.</p>}
    </>
  );
}
