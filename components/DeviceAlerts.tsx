'use client';

import { useCallback, useEffect, useState } from 'react';
import { getDuration, setDuration, startAlarm } from '@/lib/alarm';
import { currentSubscription, disablePush, enablePush, keepPushAlive, pushAction } from '@/lib/pushClient';
import { Icon } from './Icon';

type State = 'loading' | 'unsupported' | 'ios' | 'denied' | 'off' | 'on';

const TEXT: Record<State, string> = {
  loading: 'Verificando este aparelho…',
  unsupported: 'Este navegador não recebe notificações. Use o Chrome ou o Edge.',
  ios: 'No iPhone, primeiro instale o app: toque em Compartilhar, depois em "Adicionar à Tela de Início", e abra o MonitorPD por lá.',
  denied: 'As notificações estão bloqueadas para o MonitorPD. Libere nas configurações do navegador ou do celular e volte aqui.',
  off: 'Receba um aviso quando um ponto cair, passar do limite de latência ou voltar, mesmo com a tela bloqueada e o app fechado.',
  on: 'Ativadas neste aparelho. Ficam ligadas, mesmo se você sair da conta, até tocar em "Desativar notificações". Em queda ou latência alta, o aviso toca de novo a cada minuto, por até 5 minutos, até você desligar o alarme.',
};

/** Liga as notificações e escolhe o som neste aparelho. */
export function DeviceAlerts() {
  const [state, setState] = useState<State>('loading');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [length, setLength] = useState<number | null>(null);

  const check = useCallback(async () => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      setState(/iPhone|iPad/.test(navigator.userAgent) ? 'ios' : 'unsupported');
      return;
    }
    if (Notification.permission === 'denied') return setState('denied');
    await keepPushAlive().catch(() => undefined);
    setState(Notification.permission === 'granted' && (await currentSubscription()) ? 'on' : 'off');
  }, []);

  useEffect(() => {
    setLength(getDuration());
    void check();
  }, [check]);

  async function run(fn: () => Promise<unknown>, done: string) {
    setBusy(true);
    setMsg('');
    try {
      await fn();
      setMsg(done);
    } catch (e) {
      setMsg((e as Error).message);
    }
    await check();
    setBusy(false);
  }

  const test = async () => {
    const sub = await currentSubscription();
    if (sub) await pushAction('test', sub.endpoint);
  };

  return (
    <section className="card mb-6 p-5">
      <h2 className="flex items-center gap-2 text-lg font-bold"><span className={state === 'on' ? 'text-ok' : 'text-sky'}><Icon name="bell" size={22} /></span> Notificações neste aparelho</h2>
      <p className="mt-1 max-w-2xl text-mute">{TEXT[state]}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {state === 'off' && <button className="btn btn-primary" disabled={busy} onClick={() => void run(enablePush, 'Notificações ativadas.')}>{busy ? 'Ativando…' : 'Ativar notificações'}</button>}
        {state === 'on' && (
          <>
            <button className="btn btn-primary" disabled={busy} onClick={() => void run(test, 'Teste enviado. Com o app aberto, a sirene toca por 5 segundos. Com ele fechado, o som é o de notificação do aparelho.')}>Enviar teste</button>
            <button className="btn" disabled={busy} onClick={() => {
              if (confirm('Desativar as notificações neste aparelho?\n\nEle deixa de receber avisos de queda e de volta até você ativar de novo.')) void run(disablePush, 'Notificações desativadas neste aparelho.');
            }}>Desativar notificações</button>
          </>
        )}
      </div>
      {msg && <p role="status" className="mt-3 text-sm">{msg}</p>}
      <div className="mt-5 flex flex-wrap items-end gap-3 border-t border-line pt-4">
        <label>
          <span className="mb-1.5 block text-sm font-semibold">Som do alarme com o app aberto</span>
          <select className="field w-auto!" value={length ?? 'sempre'}
            onChange={(e) => { const v = e.target.value === '5' ? 5 : null; setLength(v); setDuration(v); }}>
            <option value="sempre">Tocar até eu desligar</option>
            <option value="5">Tocar 5 segundos</option>
          </select>
        </label>
        <button className="btn" onClick={() => startAlarm(3)}>Ouvir o som</button>
      </div>
    </section>
  );
}
