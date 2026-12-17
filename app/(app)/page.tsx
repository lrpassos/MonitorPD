'use client';

import { useEffect, useState } from 'react';
import { Icon } from '@/components/Icon';
import { useMe } from '@/components/Me';
import { NetScene } from '@/components/NetScene';
import { TargetList } from '@/components/TargetList';
import { TargetForm } from '@/components/TargetForm';
import { ErrorBox, Loading } from '@/components/ui';
import { ago, inMaintenance, percent } from '@/lib/format';
import type { Overview, OverviewTarget } from '@/lib/types';
import { useApi } from '@/lib/useApi';

const NAME_KEY = 'np-name';
const ORDER = { offline: 0, degraded: 1, unknown: 2, online: 3 };
const rank = (t: OverviewTarget) => (t.active ? ORDER[t.status] : 4);

/** "Bom dia, Fulano!" pelo horário do aparelho; usa só o primeiro nome (o administrador aparece como "Administrador"). */
function greeting(name?: string) {
  const h = new Date().getHours();
  const hello = h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  const first = name?.trim().split(' ')[0];
  return first ? `${hello}, ${first}!` : `${hello}!`;
}

function headline(o: Overview): string {
  const active = o.targets.filter((t) => t.active && !inMaintenance(t));
  const maint = o.targets.filter((t) => t.active && inMaintenance(t)).length;
  const off = active.filter((t) => t.status === 'offline').length;
  const deg = active.filter((t) => t.status === 'degraded').length;
  if (!o.targets.length) return 'Vamos cadastrar o primeiro ponto?';
  if (!active.length && maint) return `${maint} em manutenção.`;
  if (!active.length) return 'Todos os pontos estão pausados.';
  const extra = maint ? ` Em manutenção: ${maint}.` : '';
  if (!off && !deg) return (active.every((t) => t.status === 'online') ? 'Tudo no ar. Rede tranquila.' : 'Aguardando as primeiras leituras.') + extra;
  return [off && `${off} fora do ar`, deg && `${deg} com degradação`].filter(Boolean).join(' e ') + '.' + extra;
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
  // Abre na hora com a última cópia do aparelho e atualiza em seguida.
  const { data, error, refresh, storedAt } = useApi<Overview>('/api/overview', 30_000, false, true);
  const { me } = useMe();
  const [creating, setCreating] = useState(false);
  // Nome da saudação também guardado, para não piscar "Bom dia!" antes de "Bom dia, Fulano!".
  const [savedName, setSavedName] = useState<string>();
  useEffect(() => {
    try {
      if (me?.name) localStorage.setItem(NAME_KEY, me.name);
      else setSavedName(localStorage.getItem(NAME_KEY) ?? undefined);
    } catch {
      // ignora
    }
  }, [me?.name]);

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
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{greeting(me?.name ?? savedName)}</h1>
            <p className="mt-1 text-lg text-ink">{headline(data)}</p>
            {storedAt ? (
              <p role="status" className="mt-2 flex items-center gap-2 text-sm text-sky">
                {error ? <Icon name="alert" size={15} /> : <span className="spin"><Icon name="refresh" size={15} /></span>}
                {error ? `Sem conexão: mostrando os dados de ${ago(new Date(storedAt).toISOString())}` : `Atualizando… (dados de ${ago(new Date(storedAt).toISOString())})`}
              </p>
            ) : (
              <p className="mt-2 flex items-center gap-2 text-sm text-mute">
                <span className={`size-2 rounded-full ${stopped ? 'bg-warn' : 'live bg-ok'}`} />
                Última rodada automática: {ago(data.lastCronAt)}
              </p>
            )}
          </div>
          {me?.admin && <button className="btn btn-primary" onClick={() => setCreating(true)}><Icon name="plus" size={18} /> Novo ponto</button>}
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
          <TargetList targets={sorted} onChange={refresh} />
        </>
      ) : (
        <div className="card p-8 text-center">
          <p className="text-lg font-bold">Nenhum ponto cadastrado</p>
          {me?.admin && <><p className="mx-auto mt-1 max-w-md text-mute">Cadastre o IP externo de um MikroTik ou roteador. A primeira verificação é feita na hora.</p>
          <button className="btn btn-primary mt-5" onClick={() => setCreating(true)}><Icon name="plus" size={18} /> Cadastrar ponto</button></>}
        </div>
      )}

      {creating && <TargetForm onClose={() => setCreating(false)} onSaved={() => { setCreating(false); refresh(); }} />}
    </>
  );
}
