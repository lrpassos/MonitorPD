'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ago, DIAGNOSIS_LABEL, inMaintenance, KIND_LABEL, ms, percent } from '@/lib/format';
import type { OverviewTarget } from '@/lib/types';
import { send } from '@/lib/useApi';
import { PulseBars } from './Charts';
import { Icon } from './Icon';
import { MaintenanceDialog, maintenanceText } from './Maintenance';
import { useMe } from './Me';
import { StatusPill } from './ui';

const GLOW = {
  online: '',
  unknown: '',
  degraded: 'border-warn/45! shadow-[0_0_28px_rgb(255_190_61/0.12)]',
  offline: 'border-bad/50! shadow-[0_0_28px_rgb(255_107_120/0.16)]',
};

export function TargetCard({ t, onChange }: { t: OverviewTarget; onChange: () => void }) {
  const { me } = useMe();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [planning, setPlanning] = useState(false);
  const maintenance = t.active && inMaintenance(t);

  async function check() {
    setBusy(true);
    setProblem('');
    try {
      const r = await send<{ problem?: string }>('POST', `/api/targets/${t.id}/check`);
      setProblem(r.problem ?? '');
      onChange();
    } catch (e) {
      setProblem((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <article className={`card relative flex min-w-0 flex-col p-3.5 transition-transform hover:-translate-y-0.5 ${maintenance ? 'border-brand/60!' : GLOW[t.active ? t.status : 'unknown']}`}>
      <div className="flex items-center gap-2.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-linear-to-br from-brand to-royal text-white" title={KIND_LABEL[t.kind]}><Icon name={t.kind} size={20} /></span>
        <div className="min-w-0 flex-1 leading-tight">
          {/* o link cobre o cartão inteiro */}
          <Link href={`/pontos/${t.id}`} title={t.name} className="block truncate font-bold after:absolute after:inset-0 after:rounded-[18px]">{t.name}</Link>
          <div className="truncate font-mono text-xs text-mute">{t.host}</div>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <StatusPill status={t.status} active={t.active} maintenance={maintenance} />
        {t.active && me?.admin && (
          <div className="relative z-10 flex gap-1.5">
            <button className="grid size-9 place-items-center rounded-full border border-line bg-panel-2/70 hover:bg-panel-2" onClick={() => setPlanning(true)}
              title="Manutenção" aria-label={`Manutenção de ${t.name}`}><Icon name="wrench" size={16} /></button>
            <button className="grid size-9 place-items-center rounded-full border border-line bg-panel-2/70 hover:bg-panel-2" onClick={check} disabled={busy}
              title="Verificar agora" aria-label={`Verificar ${t.name} agora`}>
              <span className={busy ? 'spin' : ''}><Icon name="refresh" size={16} /></span>
            </button>
          </div>
        )}
      </div>

      <div className="mt-3 flex items-end justify-between gap-3">
        <div className="text-xl leading-none font-extrabold tracking-tight whitespace-nowrap" title={`Limite de ${t.latencyLimitMs} ms`}>{ms(t.lastLatencyMs)}</div>
        <PulseBars readings={t.readings} limit={t.latencyLimitMs} />
      </div>

      {maintenance && <p className="mt-2 text-xs">{maintenanceText(t)}</p>}
      {t.active && t.diagnosis && <p className="mt-2 line-clamp-2 text-xs" title={t.summary ?? ''}><strong>{DIAGNOSIS_LABEL[t.diagnosis]}.</strong> {t.summary}</p>}
      {problem && <p role="alert" className="mt-2 text-xs text-warn">{problem}</p>}

      <div className="mt-auto pt-2.5 text-xs text-mute"><strong className="text-ink">{percent(t.uptimeMonth)}</strong> no mês, visto {ago(t.lastCheckAt)}</div>
      {planning && <MaintenanceDialog target={t} onClose={() => setPlanning(false)} onSaved={() => { setPlanning(false); onChange(); }} />}
    </article>
  );
}
