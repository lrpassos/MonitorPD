'use client';

import { send } from './useApi';

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

export const pushAction = (action: string, endpoint: string, device?: string) => send('POST', '/api/push', { action, endpoint, device });

function deviceName(): string {
  const ua = navigator.userAgent;
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iPhone' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : 'Aparelho';
  return `${os}, ${/Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : 'Safari'}`;
}

export async function enablePush() {
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('A permissão de notificação não foi dada.');
  const { publicKey } = await send<{ publicKey: string }>('GET', '/api/push');
  await navigator.serviceWorker.register('/sw.js');
  const reg = await navigator.serviceWorker.ready;
  const key = Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const options = { userVisibleOnly: true, applicationServerKey: key };
  const sub = await reg.pushManager.subscribe(options).catch(async () => {
    // inscrição antiga, feita com outra chave: refaz
    await (await reg.pushManager.getSubscription())?.unsubscribe();
    return reg.pushManager.subscribe(options);
  });
  await pushAction('subscribe', sub.endpoint, deviceName());
}

export async function disablePush() {
  const sub = await currentSubscription();
  if (!sub) return;
  await pushAction('unsubscribe', sub.endpoint).catch(() => undefined);
  await sub.unsubscribe();
}

export async function silenceDevice() {
  const sub = await currentSubscription();
  if (sub) await pushAction('silence', sub.endpoint);
}
