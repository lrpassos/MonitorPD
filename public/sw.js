// Service worker do MonitorPD: instala o app, avisa quando não há internet e mostra as notificações.
// Nada é guardado em cache: dado de monitoramento precisa ser sempre atual.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(
    fetch(e.request).catch(
      () =>
        new Response(
          '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MonitorPD</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#071022;color:#eef4ff;font-family:system-ui;text-align:center"><div><h1>Sem internet</h1><p>Este aparelho está sem conexão.</p><button onclick="location.reload()" style="font:inherit;font-weight:700;padding:12px 24px;border:0;border-radius:99px;background:#1ba3f8;color:#04101f">Tentar de novo</button></div></body></html>',
          { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
        ),
    ),
  );
});

async function api(action) {
  const sub = await self.registration.pushManager.getSubscription();
  const res = await fetch('/api/push', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, endpoint: sub && sub.endpoint }),
  });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

async function tellApp(type) {
  const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const w of wins) w.postMessage({ type });
  return wins;
}

// O aviso chega vazio; aqui o servidor diz o que mostrar.
async function onPush() {
  await tellApp('np-refresh');
  let items = [];
  try {
    items = (await api('inbox')).items;
  } catch {
    /* sem internet ou sessão vencida: mostra o texto padrão */
  }
  if (!items.length) {
    items = [{ tag: 'geral', title: 'MonitorPD', body: 'Há novidades no monitoramento. Toque para abrir.', url: '/', alarm: false }];
  }
  // Teste com o app aberto: toca também a sirene do app.
  if (items.some((i) => i.tag === 'teste')) await tellApp('np-test');
  // O problema já acabou: tira o alarme antigo da tela.
  if (!items.some((i) => i.tag === 'alarme') && items.some((i) => i.tag.startsWith('ponto-'))) {
    for (const n of await self.registration.getNotifications({ tag: 'alarme' })) n.close();
  }
  for (const i of items) {
    await self.registration.showNotification(i.title, {
      body: i.body,
      tag: i.tag,
      renotify: true,
      silent: false,
      icon: '/icon-192.png',
      badge: '/icon-badge.png',
      requireInteraction: i.alarm,
      vibrate: i.alarm ? [700, 250, 700, 250, 700, 250, 700, 250, 1000] : [200, 100, 200],
      data: { url: i.url, alarm: i.alarm },
      actions: i.alarm ? [{ action: 'silence', title: 'Desligar alarme' }, { action: 'open', title: 'Ver' }] : [],
    });
  }
}
self.addEventListener('push', (e) => e.waitUntil(onPush()));

const silence = () => Promise.all([api('silence').catch(() => undefined), tellApp('np-silenced')]);

self.addEventListener('notificationclick', (e) => {
  const { url, alarm } = e.notification.data || {};
  e.notification.close();
  e.waitUntil(
    (async () => {
      if (e.action !== 'silence') {
        const target = new URL(url || '/', self.location.origin).href;
        const wins = await self.clients.matchAll({ type: 'window' });
        if (wins[0]) {
          await wins[0].focus();
          await wins[0].navigate(target).catch(() => undefined);
        } else {
          await self.clients.openWindow(target);
        }
      }
      if (alarm) await silence();
    })(),
  );
});

// O navegador trocou (ou perdeu) a inscrição sozinho: refaz e avisa o servidor, para não parar de receber.
async function renew(e) {
  const old = e.oldSubscription;
  let sub = e.newSubscription;
  if (!sub) {
    let key = old && old.options && old.options.applicationServerKey;
    if (!key) {
      const res = await fetch('/api/push');
      if (!res.ok) return;
      const b64 = (await res.json()).publicKey.replace(/-/g, '+').replace(/_/g, '/');
      key = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    }
    sub = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  }
  const post = (action, endpoint) =>
    fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, endpoint }) });
  if (old && old.endpoint !== sub.endpoint) await post('unsubscribe', old.endpoint).catch(() => undefined);
  await post('subscribe', sub.endpoint);
}
self.addEventListener('pushsubscriptionchange', (e) => e.waitUntil(renew(e).catch(() => undefined)));

// Arrastar a notificação para o lado também desliga o alarme.
self.addEventListener('notificationclose', (e) => {
  if (e.notification.data && e.notification.data.alarm) e.waitUntil(silence());
});
