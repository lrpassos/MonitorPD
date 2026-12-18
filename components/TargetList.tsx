'use client';

import { useEffect, useState } from 'react';
import { inMaintenance, KIND_LABEL } from '@/lib/format';
import type { Kind, OverviewTarget } from '@/lib/types';
import { Icon } from './Icon';
import { TargetCard } from './TargetCard';

const PER_PAGE = 12;

/** Filtro "Hoje": quem teve latência alta ou queda em algum momento do dia. */
type DayFilter = '' | 'latencia_alta' | 'sem_resposta';
const DAY_FILTERS: { value: DayFilter; label: string; dot?: string; on: string }[] = [
  { value: '', label: 'Todos', on: 'border-brand bg-brand/20 text-ink' },
  { value: 'latencia_alta', label: 'Latência', dot: 'bg-[#ffe14d]', on: 'border-[#ffe14d] bg-[#ffe14d]/15 text-ink' },
  { value: 'sem_resposta', label: 'Queda', dot: 'bg-bad', on: 'border-bad bg-bad/15 text-ink' },
];
const KEY = 'np-group';
const KINDS = Object.keys(KIND_LABEL) as Kind[];

/** Sem acento e em minúsculas, para "salao" achar "Salão". */
const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Texto da opção: quantidade e, se houver, quantos estão com problema. */
function label(name: string, list: OverviewTarget[]): string {
  const live = list.filter((t) => t.active && !inMaintenance(t));
  const off = live.filter((t) => t.status === 'offline').length;
  const deg = live.filter((t) => t.status === 'degraded').length;
  const alert = [off && `${off} fora`, deg && `${deg} lento${deg > 1 ? 's' : ''}`].filter(Boolean).join(', ');
  return `${name} (${list.length})${alert ? ` ⚠ ${alert}` : ''}`;
}

/** Cartões com filtro por tipo de equipamento (grupo), busca por nome ou IP e 12 por página. */
export function TargetList({ targets, onChange }: { targets: OverviewTarget[]; onChange: () => void }) {
  const [query, setQuery] = useState('');
  const [wanted, setWanted] = useState(0);
  const [group, setGroup] = useState<Kind | ''>('');
  const [today, setToday] = useState<DayFilter>('');

  // Lembra o último grupo escolhido neste aparelho.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY) as Kind | null;
      if (saved && KINDS.includes(saved)) setGroup(saved);
    } catch { /* navegador sem armazenamento */ }
  }, []);
  const pick = (k: Kind | '') => {
    setGroup(k);
    setWanted(0);
    try {
      localStorage.setItem(KEY, k);
    } catch { /* idem */ }
  };

  const inGroup = group ? targets.filter((t) => t.kind === group) : targets;
  const hadToday = (t: OverviewTarget, f: Exclude<DayFilter, ''>) => (t.dayKinds ?? []).includes(f);
  const counts = { latencia_alta: inGroup.filter((t) => hadToday(t, 'latencia_alta')).length, sem_resposta: inGroup.filter((t) => hadToday(t, 'sem_resposta')).length };
  const inDay = today ? inGroup.filter((t) => hadToday(t, today)) : inGroup;
  const words = plain(query).split(/\s+/).filter(Boolean);
  const found = inDay.filter((t) => {
    const text = plain(`${t.name} ${t.host}`);
    return words.every((w) => text.includes(w));
  });
  const pages = Math.max(1, Math.ceil(found.length / PER_PAGE));
  const page = Math.min(wanted, pages - 1);
  const first = page * PER_PAGE;
  // Algum equipamento fora do grupo escolhido está com problema? Avisa para não ficar escondido.
  const hidden = group ? targets.filter((t) => t.kind !== group && t.active && !inMaintenance(t) && (t.status === 'offline' || t.status === 'degraded')) : [];

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-xl font-bold">
            {group ? KIND_LABEL[group] : 'Pontos monitorados'}{' '}
            <span className="text-base font-semibold text-mute">({words.length || today ? `${found.length} de ${inGroup.length}` : inGroup.length})</span>
          </h2>
          {pages > 1 && (
            <nav aria-label="Páginas (topo)" className="flex items-center gap-1 rounded-full border border-line bg-panel/60 px-1 py-0.5">
              <button className="grid size-8 place-items-center rounded-full text-sky hover:bg-panel disabled:opacity-30" aria-label="Página anterior"
                onClick={() => setWanted(page - 1)} disabled={page === 0}><Icon name="back" size={18} /></button>
              <span className="min-w-12 text-center text-sm font-bold">{page + 1} de {pages}</span>
              <button className="grid size-8 place-items-center rounded-full text-sky hover:bg-panel disabled:opacity-30" aria-label="Próxima página"
                onClick={() => setWanted(page + 1)} disabled={page === pages - 1}><Icon name="next" size={18} /></button>
            </nav>
          )}
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <label className="w-full sm:w-60">
            <span className="sr-only">Grupo de equipamento</span>
            <select className="field" value={group} onChange={(e) => pick(e.target.value as Kind | '')}>
              <option value="">{label('Todos', targets)}</option>
              {KINDS.map((k) => <option key={k} value={k}>{label(KIND_LABEL[k], targets.filter((t) => t.kind === k))}</option>)}
            </select>
          </label>
          <label className="relative w-full sm:w-72">
            <span className="sr-only">Buscar por nome ou IP</span>
            <span className="pointer-events-none absolute inset-y-0 left-3.5 grid place-items-center text-mute"><Icon name="search" size={18} /></span>
            <input type="search" className="field pl-10.5!" placeholder="Buscar por nome ou IP" autoCapitalize="none" autoCorrect="off" spellCheck={false}
              value={query} onChange={(e) => { setQuery(e.target.value); setWanted(0); }} />
          </label>
        </div>
      </div>

      <div role="group" aria-label="Ocorrências de hoje" className="mb-3 flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-mute">Hoje:</span>
        {DAY_FILTERS.map((f) => {
          const n = f.value ? counts[f.value] : null;
          const on = today === f.value;
          return (
            <button key={f.value || 'todos'} type="button" aria-pressed={on} disabled={n === 0 && !on}
              onClick={() => { setToday(on && f.value ? '' : f.value); setWanted(0); }}
              className={`inline-flex min-h-9 items-center gap-2 rounded-full border px-3.5 text-sm font-bold transition-colors disabled:opacity-35 ${on ? f.on : 'border-line bg-panel/60 hover:bg-panel'}`}>
              {f.dot && <span className={`size-2.5 rounded-full ${f.dot}`} aria-hidden />}
              {f.label}{n !== null && <span className="font-semibold opacity-80">({n})</span>}
            </button>
          );
        })}
      </div>

      {hidden.length > 0 && (
        <button type="button" onClick={() => pick('')} className="card mb-3 flex w-full items-center gap-3 border-bad/50! p-3 text-left text-sm">
          <span className="text-bad"><Icon name="alert" size={20} /></span>
          <span><strong>{hidden.length} equipamento{hidden.length > 1 ? 's' : ''} com problema em outro grupo:</strong> {hidden.map((t) => t.name).join(', ')}. <span className="font-semibold text-sky">Ver todos</span></span>
        </button>
      )}

      {found.length === 0 ? (
        <p className="card p-6 text-mute">{words.length ? `Nenhum ponto encontrado com "${query.trim()}".` : today ? 'Nenhum ponto com essa ocorrência hoje.' : 'Nenhum equipamento deste grupo.'}</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {found.slice(first, first + PER_PAGE).map((t) => <TargetCard key={t.id} t={t} onChange={onChange} />)}
        </div>
      )}

      {pages > 1 && (
        <nav aria-label="Páginas" className="mt-4 flex flex-wrap items-center justify-center gap-3">
          <button className="btn" onClick={() => setWanted(page - 1)} disabled={page === 0}><Icon name="back" size={16} /> Anterior</button>
          <span className="text-sm text-mute" aria-live="polite">Página <strong className="text-ink">{page + 1}</strong> de {pages}</span>
          <button className="btn" onClick={() => setWanted(page + 1)} disabled={page === pages - 1}>Próxima <Icon name="next" size={16} /></button>
        </nav>
      )}
    </section>
  );
}
