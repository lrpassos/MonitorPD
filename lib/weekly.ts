import { HttpError } from './api';
import { db, TZ } from './db';
import { dateTime, DIAGNOSIS_LABEL, duration, inMaintenance, KIND_LABEL, ms, percent, STATUS_LABEL } from './format';
import { channels, sendTelegramFile, sendWhatsapp } from './notify';
import { periodReport } from './report';
import type { Kind, Report, Status } from './types';
import { APP_VERSION } from './version';

// Relatório da semana anterior (segunda a domingo), enviado toda segunda pelo agendador externo.

const DAY = 86_400_000;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const br = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** Semana fechada mais recente: d0 = segunda (inclusa), d1 = segunda seguinte (exclusa), no fuso do app. */
export function lastWeek(now = new Date()) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const [y, m, d] = today.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  const end = new Date(t.getTime() - ((t.getUTCDay() + 6) % 7) * DAY);
  const start = new Date(end.getTime() - 7 * DAY);
  const last = iso(new Date(end.getTime() - DAY));
  return { d0: iso(start), d1: iso(end), label: `${br(iso(start))} a ${br(last)}/${last.slice(0, 4)}` };
}

interface Now {
  name: string;
  kind: Kind;
  host: string;
  active: boolean;
  status: Status;
  maintUntil: string | null;
}

type State = 'ok' | 'warn' | 'bad' | 'off';

function stateOf(t: Now): { label: string; tone: State } {
  if (!t.active) return { label: 'Pausado', tone: 'off' };
  if (inMaintenance(t)) return { label: 'Em manutenção', tone: 'off' };
  const tone: Record<Status, State> = { online: 'ok', degraded: 'warn', offline: 'bad', unknown: 'off' };
  return { label: STATUS_LABEL[t.status], tone: tone[t.status] };
}

function summaryText(label: string, r: Omit<Report, 'month'>, now: Now[]): string {
  const active = now.filter((t) => t.active && !inMaintenance(t));
  const count = (s: Status) => active.filter((t) => t.status === s).length;
  const sum = (f: (x: Report['rows'][number]) => number) => r.rows.reduce((a, x) => a + f(x), 0);
  const worst = [...r.rows].filter((x) => x.offlineS > 0).sort((a, b) => b.offlineS - a.offlineS)[0];
  const problems = active.filter((t) => t.status === 'offline' || t.status === 'degraded');
  const parked = now.length - active.length;

  return [
    '📊 MonitorPD – Resumo semanal',
    `Período: ${label}`,
    '',
    `Equipamentos: ${now.length} (${count('online')} online, ${count('degraded')} degradado, ${count('offline')} offline${parked ? `, ${parked} pausado/manutenção` : ''})`,
    `Disponibilidade geral: ${percent(r.totals.uptime)}`,
    `Ocorrências: ${r.totals.incidents} (${sum((x) => x.semResposta)} sem resposta, ${sum((x) => x.latenciaAlta)} latência alta, ${sum((x) => x.oscilacao)} oscilação)`,
    `Tempo fora do ar: ${r.totals.offlineS > 0 ? duration(r.totals.offlineS) : 'nenhum'}`,
    ...(worst ? [`Mais tempo fora: ${worst.name} – ${duration(worst.offlineS)}`] : []),
    '',
    problems.length
      ? `Agora: ⚠️ ${problems.map((t) => `${t.name} (${STATUS_LABEL[t.status].toLowerCase()})`).join(', ')}`
      : 'Agora: ✅ todos os equipamentos ativos estão no ar',
  ].join('\n');
}

const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function uptimeTone(v: number | null): State {
  if (v === null) return 'off';
  return v >= 0.999 ? 'ok' : v >= 0.99 ? 'warn' : 'bad';
}

function reportHtml(label: string, r: Omit<Report, 'month'>, now: Now[]): string {
  const appUrl = process.env.APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '');
  const active = now.filter((t) => t.active && !inMaintenance(t));
  const online = active.filter((t) => t.status === 'online').length;
  const tile = (title: string, value: string, tone: State, hint = '') =>
    `<div class="tile"><div class="t">${esc(title)}</div><div class="v ${tone}">${esc(value)}</div>${hint ? `<div class="h">${esc(hint)}</div>` : ''}</div>`;

  const statusRows = now
    .map((t) => {
      const s = stateOf(t);
      return `<tr><td><b>${esc(t.name)}</b></td><td>${esc(KIND_LABEL[t.kind])}</td><td class="mono">${esc(t.host)}</td><td><span class="pill ${s.tone}">${esc(s.label)}</span></td></tr>`;
    })
    .join('');

  const weekRows = r.rows
    .map(
      (x) => `<tr>
        <td><b>${esc(x.name)}</b><div class="sub">${esc(KIND_LABEL[x.kind])}</div></td>
        <td class="num ${uptimeTone(x.uptime)}"><b>${esc(percent(x.uptime))}</b></td>
        <td class="num">${x.offlineS > 0 ? esc(duration(x.offlineS)) : '–'}</td>
        <td class="num">${x.maintS > 0 ? esc(duration(x.maintS)) : '–'}</td>
        <td class="num">${esc(ms(x.avgLatency))}</td>
        <td class="num">${esc(ms(x.maxLatency))}</td>
        <td class="num">${x.incidents || '–'}</td>
      </tr>`,
    )
    .join('');

  const kinds = (x: Report['rows'][number]) =>
    ([['semResposta', 'sem_resposta'], ['latenciaAlta', 'latencia_alta'], ['oscilacao', 'oscilacao']] as const)
      .filter(([k]) => x[k] > 0)
      .map(([k, d]) => `${x[k]} ${DIAGNOSIS_LABEL[d].toLowerCase()}`)
      .join(', ');

  const incidentRows = r.rows.filter((x) => x.incidents > 0);
  const incidentList = incidentRows.length
    ? `<ul class="list">${incidentRows.map((x) => `<li><b>${esc(x.name)}</b>: ${x.incidents} (${esc(kinds(x))})</li>`).join('')}</ul>`
    : '<p class="empty">✅ Nenhuma ocorrência na semana.</p>';

  const outageRows = r.rows.flatMap((x) =>
    x.outages.map(
      (o) =>
        `<tr><td><b>${esc(x.name)}</b></td><td>${esc(dateTime(o.startedAt, TZ))}</td><td>${o.endedAt ? esc(dateTime(o.endedAt, TZ)) : '<span class="pill bad">ainda fora</span>'}</td><td class="num">${esc(duration(o.seconds))}</td></tr>`,
    ),
  );
  const outages = outageRows.length
    ? `<div class="scroll"><table><thead><tr><th>Equipamento</th><th>Caiu</th><th>Voltou</th><th class="num">Durou</th></tr></thead><tbody>${outageRows.join('')}</tbody></table></div>`
    : '<p class="empty">✅ Nenhuma queda na semana.</p>';

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>MonitorPD – Relatório semanal ${esc(label)}</title>
<style>
  :root { --royal:#2747d8; --brand:#1ba3f8; --ink:#10192b; --mute:#56637a; --line:#dbe2ee; --bg:#f3f6fb;
          --ok:#0b7a48; --okb:#e3f7ed; --warn:#8a5a00; --warnb:#fff3d6; --bad:#c0202f; --badb:#fde6e8; --off:#56637a; --offb:#eceff4; }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--ink); font:15px/1.5 "Segoe UI", system-ui, -apple-system, Roboto, Arial, sans-serif; }
  .wrap { max-width:980px; margin:0 auto; padding:16px; }
  header { background:linear-gradient(135deg, var(--royal), var(--brand)); color:#fff; border-radius:16px; padding:22px 24px; }
  header .brand { font-size:13px; letter-spacing:.12em; text-transform:uppercase; opacity:.85; font-weight:700; }
  header h1 { margin:4px 0 2px; font-size:26px; }
  header p { margin:0; opacity:.92; }
  .tiles { display:grid; grid-template-columns:repeat(auto-fit, minmax(170px, 1fr)); gap:12px; margin:16px 0; }
  .tile { background:#fff; border:1px solid var(--line); border-radius:14px; padding:14px 16px; }
  .tile .t { color:var(--mute); font-size:13px; font-weight:600; }
  .tile .v { font-size:26px; font-weight:800; margin-top:2px; }
  .tile .h { color:var(--mute); font-size:12px; }
  section { background:#fff; border:1px solid var(--line); border-radius:14px; padding:16px 18px; margin-bottom:14px; }
  h2 { margin:0 0 10px; font-size:18px; }
  .scroll { overflow-x:auto; }
  table { width:100%; border-collapse:collapse; font-size:14px; }
  th { text-align:left; color:var(--mute); font-size:12px; text-transform:uppercase; letter-spacing:.04em; border-bottom:2px solid var(--line); padding:8px 10px; white-space:nowrap; }
  td { border-bottom:1px solid var(--line); padding:9px 10px; vertical-align:top; }
  tr:last-child td { border-bottom:0; }
  .num { text-align:right; white-space:nowrap; }
  .mono { font-family:Consolas, "Courier New", monospace; font-size:13px; }
  .sub { color:var(--mute); font-size:12px; }
  .ok { color:var(--ok); } .warn { color:var(--warn); } .bad { color:var(--bad); } .off { color:var(--off); }
  .pill { display:inline-block; padding:2px 10px; border-radius:999px; font-size:12px; font-weight:700; white-space:nowrap; }
  .pill.ok { background:var(--okb); } .pill.warn { background:var(--warnb); } .pill.bad { background:var(--badb); } .pill.off { background:var(--offb); }
  .list { margin:0; padding-left:20px; } .list li { margin:4px 0; }
  .empty { margin:0; color:var(--ok); font-weight:600; }
  footer { color:var(--mute); font-size:12px; text-align:center; padding:8px 0 20px; }
  footer a { color:var(--royal); }
  @media print { body { background:#fff; } .wrap { padding:0; } section, .tile { break-inside:avoid; } }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div class="brand">MonitorPD · PRODED Tecnologia</div>
    <h1>Relatório semanal</h1>
    <p>Período: ${esc(label)} · Gerado em ${esc(dateTime(r.generatedAt, TZ))}</p>
  </header>

  <div class="tiles">
    ${tile('Equipamentos no ar agora', `${online} de ${now.length}`, online === active.length ? 'ok' : 'bad', active.length < now.length ? `${now.length - active.length} pausado(s) ou em manutenção` : '')}
    ${tile('Disponibilidade da semana', percent(r.totals.uptime), uptimeTone(r.totals.uptime))}
    ${tile('Ocorrências', String(r.totals.incidents), r.totals.incidents ? 'warn' : 'ok')}
    ${tile('Tempo fora do ar', r.totals.offlineS > 0 ? duration(r.totals.offlineS) : 'nenhum', r.totals.offlineS > 0 ? 'bad' : 'ok')}
  </div>

  <section>
    <h2>Status atual dos equipamentos</h2>
    <div class="scroll"><table><thead><tr><th>Equipamento</th><th>Tipo</th><th>IP externo</th><th>Status</th></tr></thead><tbody>${statusRows || '<tr><td colspan="4">Nenhum equipamento cadastrado.</td></tr>'}</tbody></table></div>
  </section>

  <section>
    <h2>Desempenho na semana</h2>
    <div class="scroll"><table><thead><tr><th>Equipamento</th><th class="num">Disponib.</th><th class="num">Fora do ar</th><th class="num">Manutenção</th><th class="num">Latência média</th><th class="num">Pico</th><th class="num">Ocorrências</th></tr></thead><tbody>${weekRows || '<tr><td colspan="7">Sem dados no período.</td></tr>'}</tbody></table></div>
  </section>

  <section>
    <h2>Ocorrências por equipamento</h2>
    ${incidentList}
  </section>

  <section>
    <h2>Quedas (sem resposta)</h2>
    ${outages}
  </section>

  <footer>MonitorPD v${esc(APP_VERSION)}${appUrl ? ` · <a href="${esc(appUrl)}">Abrir o MonitorPD</a>` : ''}</footer>
</div>
</body>
</html>`;
}

/** Monta e envia o relatório. Sem "force", não repete a mesma semana (o agendador pode chamar de novo). */
export async function sendWeekly(force: boolean) {
  const c = channels();
  if (!c.telegram && !c.whatsapp) throw new HttpError(400, 'Nenhum canal configurado na Vercel (TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID).');
  const w = lastWeek();
  const sql = await db();
  if (!force) {
    const [m] = await sql<{ value: string | null }[]>`select value from np_meta where key = 'weekly'`;
    if (m?.value === w.d0) return { skipped: true, period: w.label, reason: 'Relatório desta semana já foi enviado.' };
  }
  const [report, now] = await Promise.all([
    periodReport(w.d0, w.d1),
    sql<Now[]>`select name, kind, host, active, status, maint_until from np_targets order by name`,
  ]);
  const text = summaryText(w.label, report, now);
  const html = reportHtml(w.label, report, now);
  const [telegram, whatsapp] = await Promise.all([sendTelegramFile(text, `MonitorPD-semana-${w.d0}.html`, html), sendWhatsapp(text)]);
  await sql`insert into np_alerts (event, message, telegram, whatsapp) values ('semanal', ${text}, ${telegram}, ${whatsapp})`;
  if ([telegram, whatsapp].some((s) => s.startsWith('enviado'))) {
    await sql`insert into np_meta (key, value) values ('weekly', ${w.d0}) on conflict (key) do update set value = excluded.value, at = now()`;
  }
  return { period: w.label, telegram, whatsapp };
}
