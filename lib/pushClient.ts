'use client';

import { send } from './useApi';

// As notificações só são desligadas pelo botão "Desativar" (tela Alertas).
// Sair da conta não desliga. Se o navegador perder a inscrição sozinho, o app refaz ao abrir.
const WANTED = 'np-push';

function remember(on: boolean) {
  try {
    if (on) localStorage.setItem(WANTED, '1');
    else localStorage.removeItem(WANTED);
  } catch { /* navegador sem armazenamento */ }
}

function wanted(): boolean {
  try {
    return localStorage.getItem(WANTED) === '1';
  } catch {
    return false;
  }
}

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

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

/** Inscreve este aparelho (a permissão já precisa estar dada) e avisa o servidor. */
async function subscribeDevice() {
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

export async function enablePush() {
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('A permissão de notificação não foi dada.');
  await subscribeDevice();
  remember(true);
}

export async function disablePush() {
  remember(false);
  const sub = await currentSubscription();
  if (!sub) return;
  await pushAction('unsubscribe', sub.endpoint).catch(() => undefined);
  await sub.unsubscribe();
}

/**
 * Ao abrir o app: mantém as notificações ligadas neste aparelho.
 * Confirma a inscrição no servidor (que a apaga se o serviço de push a recusar) e,
 * se o navegador a perdeu, inscreve de novo sem perguntar nada.
 */
export async function keepPushAlive() {
  if (!supported() || Notification.permission !== 'granted') return;
  const sub = await currentSubscription();
  if (sub) {
    remember(true);
    await pushAction('subscribe', sub.endpoint, deviceName());
  } else if (wanted()) {
    await subscribeDevice();
  }
}

export async function silenceDevice() {
  const sub = await currentSubscription();
  if (sub) await pushAction('silence', sub.endpoint);
}
