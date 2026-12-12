// Só o necessário para instalar o app e avisar quando não há internet.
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
