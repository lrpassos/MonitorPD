'use client';

import { useState } from 'react';
import { DeviceAlerts } from '@/components/DeviceAlerts';
import { Icon } from '@/components/Icon';
import { useMe } from '@/components/Me';
import { ErrorBox, Loading } from '@/components/ui';
import { dateTime, EVENT_LABEL } from '@/lib/format';
import type { AlertsInfo } from '@/lib/types';
import { send, useApi } from '@/lib/useApi';

function Channel({ name, on, hint }: { name: string; on: boolean; hint: string }) {
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between gap-2">
        <strong className="text-lg">{name}</strong>
        <span className={`flex items-center gap-1.5 text-sm font-bold ${on ? 'text-ok' : 'text-mute'}`}>
          <Icon name={on ? 'check' : 'off'} size={17} /> {on ? 'Configurado' : 'Não configurado'}
        </span>
      </div>
      <p className="mt-1 text-sm break-words text-mute">{hint}</p>
    </div>
  );
}

function Channels({ data, refresh }: { data: AlertsInfo; refresh: () => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const c = data.channels;

  async function test() {
    setBusy(true);
    setMsg('');
    try {
      const r = await send<{ telegram: string; whatsapp: string }>('POST', '/api/alerts');
      setMsg(`Telegram: ${r.telegram}. WhatsApp: ${r.whatsapp}.`);
      refresh();
    } catch (e) {
      setMsg((e as Error).message);
    }
    setBusy(false);
  }

  async function weekly() {
    setBusy(true);
    setMsg('');
    try {
      const r = await send<{ period: string; telegram: string; whatsapp: string }>('POST', '/api/alerts/weekly');
      setMsg(`Relatório semanal (${r.period}). Telegram: ${r.telegram}. WhatsApp: ${r.whatsapp}.`);
      refresh();
    } catch (e) {
      setMsg((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <section className="mb-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">Outros canais</h2>
        <div className="flex flex-wrap gap-2">
          <button className="btn" onClick={weekly} disabled={busy || !c.telegram} title="Envia agora o relatório da semana passada, o mesmo que sai toda segunda às 07:59">
            <Icon name="send" size={17} /> Enviar relatório semanal
          </button>
          <button className="btn" onClick={test} disabled={busy || (!c.telegram && !c.whatsapp)}><Icon name="send" size={17} /> {busy ? 'Enviando…' : 'Testar canais'}</button>
        </div>
      </div>
      {msg && <p role="status" className="card mb-3 p-3 text-sm">{msg}</p>}
      <div className="grid gap-3 md:grid-cols-3">
        <Channel name="Telegram" on={c.telegram} hint="Variáveis TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID na Vercel." />
        <Channel name="WhatsApp" on={c.whatsapp} hint="Variável WHATSAPP_PROVIDER (cloud ou webhook) e as do provedor escolhido." />
        <Channel name="Worker de ping" on={c.probe} hint="Opcional. Variáveis PROBE_URL e PROBE_TOKEN." />
      </div>
    </section>
  );
}

const TONE: Record<string, string> = { queda: 'text-bad', degradacao: 'text-warn', recuperacao: 'text-ok', teste: 'text-sky', semanal: 'text-sky' };

export default function AlertsPage() {
  const { me } = useMe();
  const { data, error, refresh } = useApi<AlertsInfo>('/api/alerts', 60_000);
  return (
    <>
      <h1 className="mb-4 text-3xl font-extrabold tracking-tight">Alertas</h1>
      <DeviceAlerts />
      {error && <ErrorBox message={error} onRetry={refresh} />}
      {!data ? !error && <Loading /> : (
        <>
          {me?.admin && <Channels data={data} refresh={refresh} />}
          <h2 className="text-xl font-bold">Histórico</h2>
          <p className="mt-1 mb-3 text-sm text-mute">
            Contra repetição, cada ponto gera no máximo 2 alertas a cada {data.debounceMin} minutos. Se o problema continuar, o aviso pendente sai depois desse tempo.
          </p>
          {data.rows.length === 0 ? <p className="card p-6 text-mute">Nenhum alerta enviado até agora.</p> : (
            <ul className="space-y-3">
              {data.rows.map((a) => (
                <li key={a.id} className="card p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <strong><span className={TONE[a.event]}>{EVENT_LABEL[a.event]}</span>{a.targetName ? `: ${a.targetName}` : ''}</strong>
                    <span className="text-sm text-mute">{dateTime(a.at)}</span>
                  </div>
                  <div className="mt-1 text-sm text-mute">
                    {a.push !== null && `Aparelhos avisados: ${a.push}. `}Telegram: {a.telegram}. WhatsApp: {a.whatsapp}.
                  </div>
                  <details className="mt-2 text-sm">
                    <summary className="font-semibold text-sky">Ver mensagem</summary>
                    <pre className="mt-2 font-sans whitespace-pre-wrap">{a.message}</pre>
                  </details>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}
