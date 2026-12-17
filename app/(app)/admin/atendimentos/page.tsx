'use client';

import { useState } from 'react';
import { AdminTabs } from '@/components/AdminTabs';
import { Icon } from '@/components/Icon';
import { Logo } from '@/components/Logo';
import { useMe } from '@/components/Me';
import { SERVICE_TONE, ServiceForm } from '@/components/ServiceForm';
import { ErrorBox, Loading } from '@/components/ui';
import { dateTime, dayKey, dayLabel, money, SERVICE_STATUS_LABEL } from '@/lib/format';
import type { Service, ServiceReport, ServiceStatus } from '@/lib/types';
import { send, useApi } from '@/lib/useApi';

const STATUSES = Object.keys(SERVICE_STATUS_LABEL) as ServiceStatus[];

/** Períodos prontos; "Personalizado" libera as duas datas. */
function preset(kind: string): [string, string] {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  if (kind === 'anterior') return [dayKey(new Date(y, m - 1, 1)), dayKey(new Date(y, m, 0))];
  if (kind === '30d') return [dayKey(new Date(y, m, now.getDate() - 29)), dayKey(now)];
  if (kind === 'ano') return [dayKey(new Date(y, 0, 1)), dayKey(new Date(y, 11, 31))];
  return [dayKey(new Date(y, m, 1)), dayKey(new Date(y, m + 1, 0))];
}
const PRESETS = [['mes', 'Este mês'], ['anterior', 'Mês passado'], ['30d', 'Últimos 30 dias'], ['ano', 'Este ano'], ['livre', 'Personalizado']];

function StatusTag({ s }: { s: ServiceStatus }) {
  return <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-bold whitespace-nowrap ${SERVICE_TONE[s]}`}>{SERVICE_STATUS_LABEL[s]}</span>;
}

function Summary({ r }: { r: ServiceReport }) {
  const { count, value, byStatus } = r.totals;
  return (
    <section className="card mb-4 p-6">
      <div className="flex flex-wrap items-end gap-x-12 gap-y-4">
        <div>
          <div className="text-sm text-mute">Atendimentos no período</div>
          <div className="text-5xl font-extrabold tracking-tight text-sky">{count}</div>
        </div>
        <div>
          <div className="text-sm text-mute">Valor total</div>
          <div className="text-5xl font-extrabold tracking-tight">{money(value)}</div>
        </div>
        {count > 0 && (
          <div>
            <div className="text-sm text-mute">Valor médio</div>
            <div className="text-2xl font-bold">{money(value / count)}</div>
          </div>
        )}
      </div>
      <dl className="mt-5 grid gap-3 border-t border-line pt-4 sm:grid-cols-3">
        {STATUSES.map((s) => (
          <div key={s} className="flex items-center justify-between gap-3 rounded-2xl border border-line px-4 py-3">
            <dt><StatusTag s={s} /></dt>
            <dd className="text-right">
              <strong className="block text-xl">{byStatus[s].count}</strong>
              <span className="text-sm text-mute">{money(byStatus[s].value)}</span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export default function ServicesPage() {
  const [kind, setKind] = useState('mes');
  const [[from, to], setPeriod] = useState(() => preset('mes'));
  const [status, setStatus] = useState<ServiceStatus | ''>('');
  const [form, setForm] = useState<{ service?: Service } | null>(null);
  const [msg, setMsg] = useState('');
  const query = `from=${from}&to=${to}${status ? `&status=${status}` : ''}`;
  const { data: r, error, refresh } = useApi<ServiceReport>(`/api/services?${query}`);
  // Acesso ADM: tudo. Permissão "descrição": só edita o texto.
  const { me } = useMe();
  const full = !!me?.admin;

  function choose(k: string) {
    setKind(k);
    if (k !== 'livre') setPeriod(preset(k));
  }

  async function remove(s: Service) {
    if (!confirm(`Excluir o atendimento de ${dayLabel(s.day)} em ${s.place}?`)) return;
    setMsg('');
    try {
      await send('DELETE', `/api/services/${s.id}`);
    } catch (e) {
      setMsg((e as Error).message);
    }
    void refresh();
  }

  const actions = (s: Service) => (
    <div className="flex gap-1 print:hidden">
      <button className="grid size-9 place-items-center rounded-full text-mute hover:bg-panel-2 hover:text-ink" aria-label={full ? 'Editar' : 'Editar descrição'} onClick={() => setForm({ service: s })}><Icon name="edit" size={17} /></button>
      {full && <button className="grid size-9 place-items-center rounded-full text-mute hover:bg-panel-2 hover:text-bad" aria-label="Excluir" onClick={() => void remove(s)}><Icon name="trash" size={17} /></button>}
    </div>
  );

  return (
    <>
      <div className="print:hidden">
        <h1 className="mb-4 text-3xl font-extrabold tracking-tight">{full ? 'ADM' : 'Atendimentos'}</h1>
        <AdminTabs />
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-mute">{full ? 'Registre cada atendimento e acompanhe quantidade e valores por período.' : 'Você pode editar a descrição dos atendimentos. Os outros dados são alterados pelo administrador.'}</p>
          {full && <button className="btn btn-primary" onClick={() => setForm({})}><Icon name="plus" size={17} /> Novo atendimento</button>}
        </div>

        <div className="card mb-4 flex flex-wrap items-end gap-3 p-4">
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">Período</span>
            <select className="field w-auto!" value={kind} onChange={(e) => choose(e.target.value)}>
              {PRESETS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">De</span>
            <input className="field w-auto!" type="date" value={from} max={to} onChange={(e) => { setKind('livre'); if (e.target.value) setPeriod([e.target.value, to]); }} />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">Até</span>
            <input className="field w-auto!" type="date" value={to} min={from} onChange={(e) => { setKind('livre'); if (e.target.value) setPeriod([from, e.target.value]); }} />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">Situação</span>
            <select className="field w-auto!" value={status} onChange={(e) => setStatus(e.target.value as ServiceStatus | '')}>
              <option value="">Todas</option>
              {STATUSES.map((s) => <option key={s} value={s}>{SERVICE_STATUS_LABEL[s]}</option>)}
            </select>
          </label>
          <div className="ml-auto flex flex-wrap gap-2">
            <a className="btn" href={`/api/services?${query}&format=csv`} download><Icon name="download" size={17} /> CSV</a>
            <button className="btn" onClick={() => window.print()} disabled={!r}><Icon name="print" size={17} /> Imprimir ou PDF</button>
          </div>
        </div>
      </div>

      {msg && <p role="alert" className="card mb-4 border-warn/50! p-3">{msg}</p>}
      {error && <ErrorBox message={error} onRetry={refresh} />}
      {!r ? !error && <Loading /> : (
        <article>
          <div className="mb-4 hidden items-center justify-between print:flex">
            <Logo />
            <div className="text-right text-sm">
              <strong className="block text-lg">Relatório de atendimentos</strong>
              {dayLabel(r.from)} a {dayLabel(r.to)}{status && `, só "${SERVICE_STATUS_LABEL[status]}"`}<br />
              Gerado em {dateTime(r.generatedAt)}
            </div>
          </div>

          <Summary r={r} />

          {!r.items.length ? (
            <p className="card p-6 text-mute">Nenhum atendimento neste período.{full && ' Use "Novo atendimento" para registrar o primeiro.'}</p>
          ) : (
            <>
              {/* computador e impressão: tabela */}
              <div className="card hidden overflow-x-auto md:block print:block">
                <table className="data w-full text-sm">
                  <thead>
                    <tr><th>Data</th><th>Local</th><th>Descrição</th><th>Situação</th><th className="num">Valor</th><th className="print:hidden" /></tr>
                  </thead>
                  <tbody>
                    {r.items.map((s) => (
                      <tr key={s.id}>
                        <td className="whitespace-nowrap">{dayLabel(s.day)}</td>
                        <td className="min-w-32 font-semibold">{s.place}</td>
                        <td className="min-w-64 whitespace-pre-line">{s.description}</td>
                        <td><StatusTag s={s.status} /></td>
                        <td className="num font-semibold">{money(s.value)}</td>
                        <td className="w-0 py-1! print:hidden">{actions(s)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={4} className="font-bold">Total: {r.totals.count} {r.totals.count === 1 ? 'atendimento' : 'atendimentos'}</td>
                      <td className="num text-base font-extrabold">{money(r.totals.value)}</td>
                      <td className="print:hidden" />
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* celular: cartões */}
              <ul className="space-y-3 md:hidden print:hidden">
                {r.items.map((s) => (
                  <li key={s.id} className="card p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <strong className="break-words">{s.place}</strong>
                        <div className="text-sm text-mute">{dayLabel(s.day)}</div>
                      </div>
                      {actions(s)}
                    </div>
                    <p className="mt-2 text-sm whitespace-pre-line">{s.description}</p>
                    <div className="mt-3 flex items-center justify-between">
                      <StatusTag s={s.status} />
                      <strong>{money(s.value)}</strong>
                    </div>
                  </li>
                ))}
              </ul>
              {r.items.length >= 2000 && <p className="mt-3 text-sm text-mute">Mostrando os 2000 mais recentes do período.</p>}
            </>
          )}
        </article>
      )}

      {form && (
        <ServiceForm service={form.service} places={r?.places ?? []} onlyDescription={!full} onClose={() => setForm(null)}
          onSaved={() => { setForm(null); void refresh(); }} />
      )}
    </>
  );
}
