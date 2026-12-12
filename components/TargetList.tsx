'use client';

import { useState } from 'react';
import type { OverviewTarget } from '@/lib/types';
import { Icon } from './Icon';
import { TargetCard } from './TargetCard';

const PER_PAGE = 12;

/** Sem acento e em minúsculas, para "salao" achar "Salão". */
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Cartões com busca por nome ou IP e 12 por página. */
export function TargetList({ targets, onChange }: { targets: OverviewTarget[]; onChange: () => void }) {
  const [query, setQuery] = useState('');
  const [wanted, setWanted] = useState(0);

  const words = plain(query).split(/\s+/).filter(Boolean);
  const found = targets.filter((t) => {
    const text = plain(`${t.name} ${t.host}`);
    return words.every((w) => text.includes(w));
  });
  const pages = Math.max(1, Math.ceil(found.length / PER_PAGE));
  const page = Math.min(wanted, pages - 1);
  const first = page * PER_PAGE;

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">
          Pontos monitorados <span className="text-base font-semibold text-mute">({words.length ? `${found.length} de ${targets.length}` : targets.length})</span>
        </h2>
        <label className="relative w-full sm:w-72">
          <span className="sr-only">Buscar por nome ou IP</span>
          <span className="pointer-events-none absolute inset-y-0 left-3.5 grid place-items-center text-mute"><Icon name="search" size={18} /></span>
          <input type="search" className="field pl-10.5!" placeholder="Buscar por nome ou IP" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            value={query} onChange={(e) => { setQuery(e.target.value); setWanted(0); }} />
        </label>
      </div>

      {found.length === 0 ? (
        <p className="card p-6 text-mute">Nenhum ponto encontrado com "{query.trim()}".</p>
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
