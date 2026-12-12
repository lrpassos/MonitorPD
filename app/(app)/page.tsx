'use client';

import { useState } from 'react';
import { Icon } from '@/components/Icon';
import { NetScene } from '@/components/NetScene';
import { TargetCard } from '@/components/TargetCard';
import { TargetForm } from '@/components/TargetForm';
import { ErrorBox, Loading } from '@/components/ui';
import { ago, percent } from '@/lib/format';
import type { Overview, OverviewTarget } from '@/lib/types';
import { useApi } from '@/lib/useApi';

const ORDER = { offline: 0, degraded: 1, unknown: 2, online: 3 };
const rank = (t: OverviewTarget) => (t.active ? ORDER[t.status] : 4);

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Boa noite!' : h < 12 ? 'Bom dia!' : h < 18 ? 'Boa tarde!' : 'Boa noite!';
}

function headline(o: Overview): string {
  const active = o.targets.filter((t) => t.active);
  const off = active.filter((t) => t.status === 'offline').length;
  const deg = active.filter((t) => t.status === 'degraded').length;
  if (!o.targets.length) return 'Vamos cadastrar o primeiro ponto?';
  if (!active.length) return 'Todos os pontos estão pausados.';
  if (!off && !deg) return active.every((t) => t.status === 'online') ? 'Tudo no ar. Rede tranquila.' : 'Aguardando as primeiras leituras.';
  return [off && `${off} fora do ar`, deg && `${deg} com degradação`].filter(Boolean).join(' e ') + '.';
}

function Kpi({ label, value, tone, icon }: { label: string; value: string | number; tone: string; icon: string }) {
  return (
    <div className="card p-4">
      <div className={`flex items-center gap-2 text-sm font-semibold ${tone}`}>
        <Icon name={icon} size={18} /> <span className="text-ink">{label}</span>
      </div>
      <div className="mt-2 text-3xl font-extrabold tracking-tight">{value}</div>
    </div>
  );
}

export default function HomePage() {
  const { data, error, refresh } = useApi<Overview>('/api/overview', 30_000);
  const [creating, setCreating] = useState(false);

  if (!data) return error ? <ErrorBox message={error} onRetry={refresh} /> : <Loading />;

  const active = data.targets.filter((t) => t.active);
  const count = (s: string) => active.filter((t) => t.status === s).length;
  const stopped = active.length > 0 && (!data.lastCronAt || Date.now() - new Date(data.lastCronAt).getTime() > 10 * 60_000);
  const sorted = [...data.targets].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'pt-BR'));

  return (
    <>
      <section className="card relative mb-5 overflow-hidden">
        <NetScene className="absolute inset-0 h-full w-full" />
        <div className="relative flex min-h-44 flex-wrap items-end justify-between gap-4 bg-linear-to-r from-bg/85 via-bg/40 to-transparent p-5 sm:p-7">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{greeting()}</h1>
            <p className="mt-1 text-lg text-ink">{headline(data)}</p>
            <p className="mt-2 flex items-center gap-2 text-sm text-mute">
              <span className={`size-2 rounded-full ${stopped ? 'bg-warn' : 'live bg-ok'}`} />
              Última rodada automática: {ago(data.lastCronAt)}
            </p>
          </div>
          <button className="btn btn-primary" onClick={() => setCreating(true)}><Icon name="plus" size={18} /> Novo ponto</button>
        </div>
      </section>

      {error && <ErrorBox message={`Mostrando os últimos dados recebidos. ${error}`} onRetry={refresh} />}
      {stopped && (
        <div role="alert" className="card mb-5 flex gap-3 border-warn/50! p-4 text-sm">
          <span className="text-warn"><Icon name="alert" size={22} /></span>
          <div>
            <strong>A verificação automática não está rodando.</strong>
            <p className="text-mute">Sem ela não há alertas nem relatório. Configure o agendador no cron-job.org, como explica o passo 4 do README.</p>
          </div>
        </div>
      )}

      {data.targets.length > 0 ? (
        <>
          <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label="Online" value={count('online')} tone="text-ok" icon="check" />
            <Kpi label="Degradados" value={count('degraded')} tone="text-warn" icon="alert" />
            <Kpi label="Offline" value={count('offline')} tone="text-bad" icon="off" />
            <Kpi label="Disponível no mês" value={percent(data.uptimeMonth)} tone="text-sky" icon="gauge" />
          </div>
          <h2 className="mb-3 text-xl font-bold">Pontos monitorados</h2>
          <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {sorted.map((t) => <TargetCard key={t.id} t={t} onChange={refresh} />)}
          </div>
        </>
      ) : (
        <div className="card p-8 text-center">
          <p className="text-lg font-bold">Nenhum ponto cadastrado</p>
          <p className="mx-auto mt-1 max-w-md text-mute">Cadastre o IP externo de um MikroTik ou roteador. A primeira verificação é feita na hora.</p>
          <button className="btn btn-primary mt-5" onClick={() => setCreating(true)}><Icon name="plus" size={18} /> Cadastrar ponto</button>
        </div>
      )}

      {creating && <TargetForm onClose={() => setCreating(false)} onSaved={() => { setCreating(false); refresh(); }} />}
    </>
  );
}
