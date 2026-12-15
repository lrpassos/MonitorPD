import { TZ } from './db';
import { dateTime, KIND_LABEL } from './format';
import type { AlertEvent, Target } from './types';

// Cada canal devolve "enviado", "não configurado" ou "falhou: motivo".
// Para criar um canal novo, basta escrever outra função com esse formato.

const list = (v?: string) => (v ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const OFF = 'não configurado';

async function post(url: string, body: unknown, token?: string) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(6000),
    cache: 'no-store',
  }).catch((e) => {
    // Sem repassar o erro original: ele pode trazer a URL, que contém o token.
    throw new Error(e?.name === 'TimeoutError' ? 'tempo esgotado' : 'sem conexão com o serviço');
  });
  if (res.ok) return;
  const data = await res.json().catch(() => null);
  const reason = data?.description ?? data?.error?.message ?? '';
  throw new Error(`HTTP ${res.status} ${String(reason).slice(0, 160)}`.trim());
}

/** Envia para todos os destinos e resume o resultado. */
async function toAll(targets: string[], send: (to: string) => Promise<void>): Promise<string> {
  const results = await Promise.allSettled(targets.map(send));
  const errors = results.flatMap((r) => (r.status === 'rejected' ? [String(r.reason?.message ?? 'erro')] : []));
  if (!errors.length) return 'enviado';
  return `${errors.length < targets.length ? 'enviado em parte' : 'falhou'}: ${errors[0]}`;
}

export function channels() {
  const e = process.env;
  const to = list(e.WHATSAPP_TO).length > 0;
  return {
    telegram: !!e.TELEGRAM_BOT_TOKEN && list(e.TELEGRAM_CHAT_ID).length > 0,
    whatsapp:
      (e.WHATSAPP_PROVIDER === 'cloud' && to && !!e.WHATSAPP_CLOUD_TOKEN && !!e.WHATSAPP_PHONE_NUMBER_ID) ||
      (e.WHATSAPP_PROVIDER === 'webhook' && !!e.WHATSAPP_WEBHOOK_URL),
    probe: !!e.PROBE_URL,
  };
}

async function sendTelegram(text: string): Promise<string> {
  if (!channels().telegram) return OFF;
  const url = `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`;
  return toAll(list(process.env.TELEGRAM_CHAT_ID), (chat_id) => post(url, { chat_id, text }));
}

/** Legenda de arquivo no Telegram aceita até 1024 caracteres. */
const CAPTION_MAX = 1024;

async function postFile(url: string, form: FormData) {
  const res = await fetch(url, { method: 'POST', body: form, signal: AbortSignal.timeout(15000), cache: 'no-store' }).catch((e) => {
    throw new Error(e?.name === 'TimeoutError' ? 'tempo esgotado' : 'sem conexão com o serviço');
  });
  if (res.ok) return;
  const data = await res.json().catch(() => null);
  throw new Error(`HTTP ${res.status} ${String(data?.description ?? '').slice(0, 160)}`.trim());
}

/** Manda um texto e um arquivo (o texto vai como legenda quando cabe; senão, numa mensagem antes). */
export async function sendTelegramFile(text: string, fileName: string, content: string, mime = 'text/html'): Promise<string> {
  if (!channels().telegram) return OFF;
  const base = `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}`;
  const fits = text.length <= CAPTION_MAX;
  return toAll(list(process.env.TELEGRAM_CHAT_ID), async (chat_id) => {
    if (!fits) await post(`${base}/sendMessage`, { chat_id, text });
    const form = new FormData();
    form.append('chat_id', chat_id);
    form.append('document', new Blob([content], { type: `${mime}; charset=utf-8` }), fileName);
    if (fits) form.append('caption', text);
    await postFile(`${base}/sendDocument`, form);
  });
}

export async function sendWhatsapp(text: string): Promise<string> {
  if (!channels().whatsapp) return OFF;
  const e = process.env;
  const to = list(e.WHATSAPP_TO);
  if (e.WHATSAPP_PROVIDER === 'webhook') {
    return toAll(to.length ? to : [''], (n) => post(e.WHATSAPP_WEBHOOK_URL!, { to: n, text }, e.WHATSAPP_WEBHOOK_TOKEN));
  }
  const url = `https://graph.facebook.com/v23.0/${e.WHATSAPP_PHONE_NUMBER_ID}/messages`;
  const content = e.WHATSAPP_TEMPLATE
    ? {
        type: 'template',
        template: {
          name: e.WHATSAPP_TEMPLATE,
          language: { code: e.WHATSAPP_TEMPLATE_LANG || 'pt_BR' },
          // Variável de modelo não aceita quebra de linha.
          components: [{ type: 'body', parameters: [{ type: 'text', text: text.replace(/\s*\n+\s*/g, ' | ') }] }],
        },
      }
    : { type: 'text', text: { body: text } };
  return toAll(to, (n) => post(url, { messaging_product: 'whatsapp', to: n, ...content }, e.WHATSAPP_CLOUD_TOKEN));
}

export async function notify(text: string) {
  const [telegram, whatsapp] = await Promise.all([sendTelegram(text), sendWhatsapp(text)]);
  const both = [telegram, whatsapp];
  return { telegram, whatsapp, undelivered: both.some((s) => s.startsWith('falhou')) && !both.some((s) => s.startsWith('enviado')) };
}

type DeviceEvent = Exclude<AlertEvent, 'teste' | 'semanal'>;

const HEAD: Record<DeviceEvent, string> = {
  queda: '🔴 QUEDA',
  degradacao: '🟠 DEGRADAÇÃO',
  recuperacao: '🟢 RECUPERAÇÃO',
};

export function alertText(
  event: DeviceEvent,
  t: Pick<Target, 'name' | 'kind' | 'host'>,
  at: Date,
  diagnosis: string,
  summary: string,
): string {
  return [
    `${HEAD[event]}: ${t.name}`,
    `Equipamento: ${KIND_LABEL[t.kind]}`,
    `IP externo: ${t.host}`,
    `Horário: ${dateTime(at, TZ)}`,
    `Diagnóstico: ${diagnosis}`,
    `Resumo: ${summary}`,
  ].join('\n');
}
