'use client';

import { useState } from 'react';
import { IncidentList } from '@/components/IncidentList';
import { ErrorBox, Loading } from '@/components/ui';
import { DIAGNOSIS_LABEL } from '@/lib/format';
import type { DiagnosisType, Incident } from '@/lib/types';
import { useApi } from '@/lib/useApi';

const FILTERS: [DiagnosisType | 'todos' | 'abertos', string][] = [
  ['todos', 'Todos'],
  ['abertos', 'Em aberto'],
  ...(Object.entries(DIAGNOSIS_LABEL) as [DiagnosisType, string][]),
];

export default function IncidentsPage() {
  const { data, error, refresh } = useApi<Incident[]>('/api/incidents', 60_000);
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>('todos');
  const items = (data ?? []).filter((i) => filter === 'todos' || (filter === 'abertos' ? !i.endedAt : i.diagnosis === filter));
  return (
    <>
      <h1 className="mb-4 text-3xl font-extrabold tracking-tight">Incidentes</h1>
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
