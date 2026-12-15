'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { useMe } from '@/components/Me';
import { TrafficSection } from '@/components/Traffic';
import { ErrorBox, Loading, StatusPill } from '@/components/ui';
import { inMaintenance } from '@/lib/format';
import type { TargetDetail } from '@/lib/types';
import { useApi } from '@/lib/useApi';

/** Só o tráfego de um MikroTik, aberto pela tela Tráfego. */
export default function TrafficDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { me } = useMe();
  const { data, error, refresh } = useApi<TargetDetail>(`/api/targets/${id}`, 60_000);

  if (!data) return error ? <ErrorBox message={error} onRetry={refresh} /> : <Loading />;
  const t = data.target;

  return (
    <>
      <Link href="/trafego" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-sky"><Icon name="back" size={16} /> Tráfego</Link>
      <header className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-extrabold tracking-tight break-words">{t.name}</h1>
            <StatusPill status={t.status} active={t.active} maintenance={t.active && inMaintenance(t)} />
          </div>
          <p className="mt-1 text-mute">MikroTik, <span className="font-mono text-ink">{t.host}</span></p>
        </div>
        <Link href={`/pontos/${t.id}`} className="btn"><Icon name="gauge" size={17} /> Ver equipamento</Link>
      </header>

      {t.kind !== 'mikrotik' ? (
        <p className="card p-6 text-mute">O gráfico de tráfego é só para equipamentos do tipo MikroTik.</p>
      ) : !t.trafficIface ? (
        <p className="card flex items-center gap-3 p-4 text-sm text-mute">
          <span className="text-sky"><Icon name="info" size={20} /></span>
          {me?.admin ? 'Para ver o gráfico, abra o equipamento, clique em Editar e informe a interface WAN.' : 'O administrador ainda não informou a interface WAN deste MikroTik.'}
        </p>
      ) : (
        <TrafficSection target={t} admin={!!me?.admin} onChanged={refresh} />
      )}
    </>
  );
}
