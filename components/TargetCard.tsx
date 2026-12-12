'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ago, DIAGNOSIS_LABEL, KIND_LABEL, ms, percent } from '@/lib/format';
import type { OverviewTarget } from '@/lib/types';
import { send } from '@/lib/useApi';
import { PulseBars } from './Charts';
import { Icon } from './Icon';
import { StatusPill } from './ui';

const GLOW = {
  online: '',
  unknown: '',
  degraded: 'border-warn/45! shadow-[0_0_28px_rgb(255_190_61/0.12)]',
  offline: 'border-bad/50! shadow-[0_0_28px_rgb(255_107_120/0.16)]',
};

export function TargetCard({ t, onChange }: { t: OverviewTarget; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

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
    <article className={`card relative flex min-w-0 flex-col p-5 transition-transform hover:-translate-y-0.5 ${GLOW[t.active ? t.status : 'unknown']}`}>
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-linear-to-br from-brand to-royal text-white"><Icon name={t.kind} size={24} /></span>
        <div className="min-w-0 flex-1">
          {/* o link cobre o cartão inteiro */}
          <Link href={`/pontos/${t.id}`} className="block truncate text-lg font-bold after:absolute after:inset-0 after:rounded-[18px]">{t.name}</Link>
          <div className="truncate text-sm text-mute">{KIND_LABEL[t.kind]}, <span className="font-mono">{t.host}</span></div>
        </div>
        <StatusPill status={t.status} active={t.active} />
      </div>

      <div className="mt-4 flex items-end justify-between gap-4">
        <div>
          <div className="text-3xl font-extrabold tracking-tight">{ms(t.lastLatencyMs)}</div>
          <div className="text-xs text-mute">latência, limite {t.latencyLimitMs} ms</div>
        </div>
        <PulseBars readings={t.readings} limit={t.latencyLimitMs} />
      </div>

      {t.active && t.diagnosis && <p className="mt-3 text-sm"><strong>{DIAGNOSIS_LABEL[t.diagnosis]}.</strong> {t.summary}</p>}
      {problem && <p role="alert" className="mt-3 text-sm text-warn">{problem}</p>}

      <div className="mt-auto flex items-center justify-between gap-3 pt-4 text-sm text-mute">
        <span><strong className="text-ink">{percent(t.uptimeMonth)}</strong> no mês, visto {ago(t.lastCheckAt)}</span>
        {t.active && (
          <button className="btn relative z-10 px-3.5!" onClick={check} disabled={busy} aria-label={`Verificar ${t.name} agora`}>
            <span className={busy ? 'spin' : ''}><Icon name="refresh" size={16} /></span> {busy ? 'Verificando' : 'Verificar'}
          </button>
        )}
      </div>
    </article>
  );
}
