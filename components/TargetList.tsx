'use client';

import { useEffect, useState } from 'react';
import { inMaintenance } from '@/lib/format';
import type { OverviewTarget } from '@/lib/types';
import { Icon } from './Icon';
import { TargetCard } from './TargetCard';

const PER_PAGE = 12;
const ALL = '';
const NONE = '\u0000sem-grupo';
const KEY = 'np-group';

/** Sem acento e em minúsculas, para "salao" achar "Salão". */
const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const groupOf = (t: OverviewTarget) => t.groupName || NONE;
const watching = (t: OverviewTarget) => t.active && !inMaintenance(t);

interface Group {
  key: string;
  label: string;
  total: number;
  off: number;
  deg: number;
}

function summarize(key: string, label: string, list: OverviewTarget[]): Group {
  const live = list.filter(watching);
  return { key, label, total: list.length, off: live.filter((t) => t.status === 'offline').length, deg: live.filter((t) => t.status === 'degraded').length };
}

/** Botão de grupo: quantos pontos tem e, se algum estiver com problema, fica vermelho ou amarelo. */
function GroupButton({ g, on, pick }: { g: Group; on: boolean; pick: (k: string) => void }) {
  const tone = g.off ? 'border-bad/60! text-bad' : g.deg ? 'border-warn/60! text-warn' : '';
  const alert = g.off ? `${g.off} fora` : g.deg ? `${g.deg} lento${g.deg > 1 ? 's' : ''}` : '';
  return (
    <button type="button" aria-pressed={on} onClick={() => pick(g.key)}
      className={`btn shrink-0 gap-2! ${tone} ${on ? 'bg-linear-to-r! from-brand/30! to-royal/20! border-brand/70! text-ink!' : ''}`}>
      {g.off > 0 && <span className="size-2 rounded-full bg-bad live" aria-hidden="true" />}
      {!g.off && g.deg > 0 && <span className="size-2 rounded-full bg-warn" aria-hidden="true" />}
      <span className="text-ink">{g.label}</span>
      <span className={`rounded-full px-2 text-xs font-bold ${on ? 'bg-brand/40 text-ink' : 'bg-panel-2 text-mute'}`}>{g.total}</span>
      {alert && <span className={`text-xs font-bold ${g.off ? 'text-bad' : 'text-warn'}`}>{alert}</span>}
    </button>
  );
}

/** Cartões separados por grupo, com busca por nome ou IP e 12 por página. */
export function TargetList({ targets, onChange }: { targets: OverviewTarget[]; onChange: () => void }) {
  const [query, setQuery] = useState('');
  const [wanted, setWanted] = useState(0);
  const [chosen, setChosen] = useState(ALL);

  // Lembra o último grupo escolhido neste aparelho.
  useEffect(() => {
    try {
      setChosen(localStorage.getItem(KEY) ?? ALL);
    } catch { /* navegador sem armazenamento */ }
  }, []);
  const pick = (k: string) => {
    setChosen(k);
    setWanted(0);
    try {
      localStorage.setItem(KEY, k);
    } catch { /* idem */ }
  };

  const names = [...new Set(targets.map((t) => t.groupName).filter((g): g is string => !!g))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const loose = targets.filter((t) => !t.groupName);
  const groups: Group[] = names.length ? [
    summarize(ALL, 'Todos', targets),
    ...names.map((n) => summarize(n, n, targets.filter((t) => t.groupName === n))),
    ...(loose.length ? [summarize(NONE, 'Sem grupo', loose)] : []),
  ] : [];
  // Grupo que deixou de existir (renomeado ou vazio) volta para Todos.
  const group = groups.some((g) => g.key === chosen) ? chosen : ALL;
  const current = groups.find((g) => g.key === group);

  // Buscando, procura em todos os grupos, para nada ficar escondido.
  const words = plain(query).split(/\s+/).filter(Boolean);
  const base = words.length || group === ALL ? targets : targets.filter((t) => groupOf(t) === group);
  const found = base.filter((t) => {
    const text = plain(`${t.name} ${t.host} ${t.groupName ?? ''}`);
    return words.every((w) => text.includes(w));
  });
  const pages = Math.max(1, Math.ceil(found.length / PER_PAGE));
  const page = Math.min(wanted, pages - 1);
  const first = page * PER_PAGE;
  const title = group === ALL || words.length ? 'Pontos monitorados' : current?.label ?? 'Pontos monitorados';

  return (
    <section>
      {groups.length > 0 && (
        <nav aria-label="Grupos" className="-mx-1 mb-4 flex gap-2 overflow-x-auto px-1 pb-1">
          {groups.map((g) => <GroupButton key={g.key} g={g} on={g.key === group} pick={pick} />)}
        </nav>
      )}

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">
          {title} <span className="text-base font-semibold text-mute">({words.length ? `${found.length} de ${targets.length}` : base.length})</span>
        </h2>
        <label className="relative w-full sm:w-72">
          <span className="sr-only">Buscar por nome, IP ou grupo</span>
          <span className="pointer-events-none absolute inset-y-0 left-3.5 grid place-items-center text-mute"><Icon name="search" size={18} /></span>
          <input type="search" className="field pl-10.5!" placeholder="Buscar por nome ou IP" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            value={query} onChange={(e) => { setQuery(e.target.value); setWanted(0); }} />
        </label>
      </div>
      {words.length > 0 && group !== ALL && <p className="-mt-1 mb-3 text-sm text-mute">Buscando em todos os grupos.</p>}

      {found.length === 0 ? (
        <p className="card p-6 text-mute">{words.length ? `Nenhum ponto encontrado com "${query.trim()}".` : 'Nenhum ponto neste grupo.'}</p>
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
