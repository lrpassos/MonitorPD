'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { DayStrip, LatencyChart } from '@/components/Charts';
import { Icon } from '@/components/Icon';
import { IncidentList } from '@/components/IncidentList';
import { MaintenanceDialog, maintenanceText } from '@/components/Maintenance';
import { useMe } from '@/components/Me';
import { PingDialog } from '@/components/PingDialog';
import { TargetDescription } from '@/components/TargetDescription';
import { TargetForm } from '@/components/TargetForm';
import { ErrorBox, Loading, StatusPill } from '@/components/ui';
import { ago, dateTime, inMaintenance, KIND_LABEL, METHOD_LABEL, ms, percent } from '@/lib/format';
import type { TargetDetail } from '@/lib/types';
import { send, useApi } from '@/lib/useApi';

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="card p-4">
      <div className="text-sm text-mute">{label}</div>
      <div className="mt-1 text-2xl font-extrabold tracking-tight">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-mute">{hint}</div>}
    </div>
  );
}

export default function TargetPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data, error, refresh } = useApi<TargetDetail>(`/api/targets/${id}`, 30_000);
  const { me } = useMe();
  const [editing, setEditing] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [pinging, setPinging] = useState(false);
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');

  if (!data) return error ? <ErrorBox message={error} onRetry={refresh} /> : <Loading />;
  const { target: t, metrics: m, diagnosis: d } = data;
  const maintenance = t.active && inMaintenance(t);

  async function act(name: string, fn: () => Promise<void>) {
    setBusy(name);
    setProblem('');
    try {
      await fn();
    } catch (e) {
      setProblem((e as Error).message);
    }
    setBusy('');
  }

  const check = () => act('check', async () => {
    const r = await send<{ problem?: string }>('POST', `/api/targets/${id}/check`);
    if (r.problem) setProblem(r.problem);
    refresh();
  });
  const toggle = () => act('toggle', async () => {
    await send('PATCH', `/api/targets/${id}`, { active: !t.active });
    refresh();
  });
  const remove = () => {
    if (!window.confirm(`Excluir "${t.name}" e todo o histórico dele, inclusive dos relatórios? Isso não pode ser desfeito. Para só parar de monitorar, use Pausar.`)) return;
    void act('delete', async () => {
      await send('DELETE', `/api/targets/${id}`);
      router.push('/');
    });
  };

  return (
    <>
      <Link href="/" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-sky"><Icon name="back" size={16} /> Painel</Link>
      <header className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-extrabold tracking-tight break-words">{t.name}</h1>
            <StatusPill status={t.status} active={t.active} maintenance={maintenance} />
          </div>
          <p className="mt-1 text-mute">
            {KIND_LABEL[t.kind]}, <span className="font-mono text-ink">{t.host}</span>, {METHOD_LABEL[t.method]}{t.port ? ` na porta ${t.port}` : ''}. Verificado {ago(t.lastCheckAt)}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {me?.admin && <button className="btn btn-primary" onClick={check} disabled={!!busy || !t.active}>
            <span className={busy === 'check' ? 'spin' : ''}><Icon name="refresh" size={17} /></span> {busy === 'check' ? 'Verificando…' : 'Verificar agora'}
          </button>}
          <button className="btn" onClick={() => setPinging(true)}><Icon name="ping" size={17} /> Ping</button>
          {me?.admin && <>
            <button className="btn" onClick={() => setPlanning(true)} disabled={!!busy || !t.active}><Icon name="wrench" size={17} /> Manutenção</button>
            <button className="btn" onClick={() => setEditing(true)} disabled={!!busy}><Icon name="edit" size={17} /> Editar</button>
            <button className="btn" onClick={toggle} disabled={!!busy}><Icon name={t.active ? 'pause' : 'play'} size={17} /> {t.active ? 'Pausar' : 'Ativar'}</button>
          </>}
        </div>
      </header>

      {error && <ErrorBox message={error} onRetry={refresh} />}
      <TargetDescription id={t.id} name={t.name} value={t.description} canEdit={!!me?.admin || me?.role === 'descricao'} onSaved={refresh} />
      {maintenance && (
        <p className="card mb-4 flex items-center gap-3 border-brand/60! p-4"><span className="text-sky"><Icon name="wrench" size={22} /></span> {maintenanceText(t)} Os alarmes deste ponto estão desligados.</p>
      )}
      {(problem || (t.active && !maintenance && t.lastError)) && (
        <p role="alert" className="card mb-4 p-3 text-sm"><strong className="text-warn">Última verificação:</strong> {problem || t.lastError}</p>
      )}

      {d && (
        <section className={`card mb-5 p-5 ${t.status === 'offline' ? 'border-bad/50!' : 'border-warn/50!'}`}>
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <span className={t.status === 'offline' ? 'text-bad' : 'text-warn'}><Icon name="alert" size={22} /></span> {d.title}
          </h2>
          <p className="mt-1">{d.explain} {data.summary}</p>
          <div className="mt-4 grid gap-5 md:grid-cols-2">
            <div>
              <h3 className="mb-1.5 font-bold">Causas prováveis</h3>
              <ul className="list-disc space-y-1 pl-5 text-mute">{d.causes.map((c) => <li key={c}>{c}</li>)}</ul>
            </div>
            <div>
              <h3 className="mb-1.5 font-bold">O que conferir</h3>
              <ol className="list-decimal space-y-1 pl-5 text-mute">{d.actions.map((c) => <li key={c}>{c}</li>)}</ol>
            </div>
          </div>
        </section>
      )}

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Latência agora" value={ms(t.lastLatencyMs)} hint={`limite ${t.latencyLimitMs} ms`} />
        <Stat label="Média em 24 h" value={ms(m.avg)} hint={`pico ${ms(m.max)}`} />
        <Stat label="Variação em 24 h" value={ms(m.jitter)} hint="jitter entre leituras" />
        <Stat label="Falhas em 24 h" value={percent(m.failRate, 1)} hint={`${data.readings.length} verificações`} />
      </div>

      <section className="card mb-5 p-5">
        <h2 className="mb-3 text-lg font-bold">Latência nas últimas 24 horas</h2>
        <LatencyChart readings={data.readings} limit={t.latencyLimitMs} intervalMin={t.intervalMin} />
      </section>
      {t.kind === 'mikrotik' && (t.trafficIface
        ? (
          <Link href={`/trafego/${t.id}`} className="card mb-5 flex items-center gap-3 p-4 transition-colors hover:border-brand/60">
            <span className="text-sky"><Icon name="traffic" size={22} /></span>
            <span className="min-w-0 flex-1">
              <strong className="block">Tráfego da internet</strong>
              <span className="text-sm text-mute">Download e upload da interface <span className="font-mono">{t.trafficIface}</span>{me?.admin ? ' e script do MikroTik' : ''}</span>
            </span>
            <span className="flex items-center gap-1 text-sm font-semibold text-sky">Ver gráfico <Icon name="next" size={15} /></span>
          </Link>
        )
        : me?.admin && (
          <p className="card mb-5 flex items-center gap-3 p-4 text-sm text-mute">
            <span className="text-sky"><Icon name="info" size={20} /></span>
            Para ver o gráfico de download e upload deste MikroTik, clique em Editar e informe a interface WAN.
          </p>
        ))}
      <section className="card mb-5 p-5">
        <h2 className="mb-3 text-lg font-bold">Disponibilidade nos últimos 30 dias</h2>
        <DayStrip days={data.days} />
      </section>
      <section className="mb-6">
        <h2 className="mb-3 text-lg font-bold">Incidentes deste ponto</h2>
        <IncidentList items={data.incidents} showName={false} />
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-mute">
        <span>Cadastrado em {dateTime(t.createdAt)}</span>
        {me?.admin && <button className="btn btn-danger" onClick={remove} disabled={!!busy}><Icon name="trash" size={16} /> Excluir ponto</button>}
      </div>

      {pinging && <PingDialog target={t} onClose={() => setPinging(false)} />}
      {planning &&<MaintenanceDialog target={t} onClose={() => setPlanning(false)} onSaved={() => { setPlanning(false); refresh(); }} />}
      {editing && <TargetForm target={t} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); refresh(); }} />}
    </>
  );
}
