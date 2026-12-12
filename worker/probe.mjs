// Worker opcional de ping ICMP. Roda FORA da Vercel (uma VPS com Node 20+), sem dependências.
//   PROBE_TOKEN=um-texto-longo PORT=8787 node probe.mjs
// Coloque HTTPS na frente (Caddy, Nginx ou Cloudflare Tunnel) e informe PROBE_URL e PROBE_TOKEN na Vercel.
import { execFile } from 'node:child_process';
import { createHash, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { isIPv4 } from 'node:net';

const TOKEN = process.env.PROBE_TOKEN ?? '';
if (TOKEN.length < 16) throw new Error('Defina PROBE_TOKEN com 16 ou mais caracteres.');
const hash = (s) => createHash('sha256').update(s).digest();
const expected = hash(`Bearer ${TOKEN}`);

function ping(ip, timeoutMs) {
  const sec = Math.max(1, Math.ceil(timeoutMs / 1000));
  const args = process.platform === 'win32' ? ['-n', '1', '-w', String(timeoutMs), ip] : ['-n', '-c', '1', '-W', String(sec), ip];
  return new Promise((resolve, reject) => {
    execFile('ping', args, { timeout: timeoutMs + 1500 }, (err, out) => {
      if (err?.code === 'ENOENT') return reject(new Error('comando ping não instalado'));
      const m = /(?:time|tempo)[=<]([\d.,]+)\s*ms/i.exec(out ?? '');
      resolve(m ? { ok: true, latencyMs: Number(m[1].replace(',', '.')) } : { ok: false, latencyMs: null });
    });
  });
}

createServer((req, res) => {
  const send = (code, body) => res.writeHead(code, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
  if (!timingSafeEqual(hash(req.headers.authorization ?? ''), expected)) return send(401, { error: 'não autorizado' });
  if (req.method !== 'POST') return send(405, { error: 'use POST' });
  let raw = '';
  req.on('data', (c) => {
    raw += c;
    if (raw.length > 2000) req.destroy();
  });
  req.on('end', async () => {
    try {
      const { host, timeoutMs } = JSON.parse(raw);
      if (!isIPv4(host)) return send(400, { error: 'host deve ser IPv4' });
      send(200, await ping(host, Math.min(5000, Math.max(500, Number(timeoutMs) || 4000))));
    } catch (e) {
      send(500, { error: e.message });
    }
  });
}).listen(Number(process.env.PORT) || 8787, () => console.log('Worker de ping no ar'));
