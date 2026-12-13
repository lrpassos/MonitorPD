'use client';

import { useMemo, useState } from 'react';
import { Icon } from '@/components/Icon';
import { Logo } from '@/components/Logo';
import { ErrorBox, Loading } from '@/components/ui';
import { dateTime, DIAGNOSIS_LABEL, duration, KIND_LABEL, monthKey, monthLabel, ms, percent } from '@/lib/format';
import type { Report, ReportRow } from '@/lib/types';
import { useApi } from '@/lib/useApi';

function lastMonths(n: number): string[] {
  const now = new Date();
  return Array.from({ length: n }, (_, i) => monthKey(new Date(now.getFullYear(), now.getMonth() - i, 1)));
}

function summaryText(r: Report): string {
  const measured = r.rows.filter((x) => x.uptime !== null);
  if (!measured.length) return 'Ainda não há medições neste mês.';
  const worst = measured.reduce((a, b) => (b.uptime! < a.uptime! ? b : a));
  const head = `${measured.length === 1 ? 'O ponto monitorado ficou' : `Os ${measured.length} pontos monitorados ficaram`} disponíve${measured.length === 1 ? 'l' : 'is'} em ${percent(r.totals.uptime)} do tempo medido.`;
  if (worst.uptime === 1) return `${head} Não houve tempo offline.`;
  return measured.length === 1
    ? `${head} Tempo offline: ${duration(worst.offlineS)}.`
    : `${head} O menor resultado foi de ${worst.name}, com ${percent(worst.uptime)} e ${duration(worst.offlineS)} offline.`;
}

/** Quanto tempo cada equipamento ficou fora do ar no mês, com cada queda listada. */
function OutageList({ rows }: { rows: ReportRow[] }) {
  const down = rows.filter((x) => x.outages.length > 0 || x.offlineS > 0)
    .sort((a, b) => b.offlineS - a.offlineS);
  return (
    <section className="mt-6 break-inside-avoid">
      <h2 className="mb-3 flex items-center gap-2 text-lg font-bold"><span className="text-bad"><Icon name="off" size={20} /></span> Tempo fora do ar no mês</h2>
      {!down.length ? (
        <p className="card p-4 text-mute">Nenhum equipamento ficou fora do ar neste mês. 🎉</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {down.map((x) => (
            <div key={x.id} className="card break-inside-avoid p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="min-w-0">
                  <strong className="break-words">{x.name}</strong>
                  <div className="text-xs text-mute">{KIND_LABEL[x.kind]}, {x.host}</div>
                </div>
                <div className="text-right">
                  <div className="text-xl font-extrabold text-bad">{duration(x.offlineS)}</div>
                  <div className="text-xs text-mute">fora no mês, em {x.outages.length} {x.outages.length === 1 ? 'queda' : 'quedas'}</div>
                </div>
              </div>
              {x.outages.length > 0 && (
                <table className="mt-3 w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-mute"><th className="py-1 font-semibold">Caiu</th><th className="py-1 font-semibold">Voltou</th><th className="num py-1 font-semibold">Durou</th></tr>
                  </thead>
                  <tbody>
                    {x.outages.map((o) => (
                      <tr key={o.startedAt} className="border-t border-line">
                        <td className="py-1.5">{dateTime(o.startedAt)}</td>
                        <td className="py-1.5">{o.endedAt ? dateTime(o.endedAt) : <span className="font-bold text-bad">ainda fora</span>}</td>
                        <td className="num py-1.5 font-semibold">{duration(o.seconds)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default function ReportPage() {
  const months = useMemo(() => lastMonths(13), []);
  const [month, setMonth] = useState(months[0]);
  const { data: r, error, refresh } = useApi<Report>(`/api/report?month=${month}`);

  return (
    <>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3 print:hidden">
        <h1 className="text-3xl font-extrabold tracking-tight">Relatório mensal</h1>
        <div className="flex flex-wrap gap-2">
          <select className="field w-auto!" aria-label="Mês" value={month} onChange={(e) => setMonth(e.target.value)}>
            {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
          </select>
          <a className="btn" href={`/api/report?month=${month}&format=csv`} download><Icon name="download" size={17} /> CSV</a>
          <button className="btn btn-primary" onClick={() => window.print()} disabled={!r}><Icon name="print" size={17} /> Imprimir ou PDF</button>
        </div>
      </div>
      {error && <ErrorBox message={error} onRetry={refresh} />}
      {!r ? !error && <Loading /> : (
        <article>
          <div className="mb-4 hidden items-center justify-between print:flex">
            <Logo />
            <div className="text-right text-sm">
              <strong className="block text-lg">Relatório de disponibilidade, {monthLabel(r.month)}</strong>
              Gerado em {dateTime(r.generatedAt)}
            </div>
          </div>
          <section className="card mb-4 flex flex-wrap items-center gap-x-10 gap-y-4 p-6">
            <div>
              <div className="text-sm text-mute">Disponibilidade em {monthLabel(r.month).toLowerCase()}</div>
              <div className="text-5xl font-extrabold tracking-tight text-sky">{percent(r.totals.uptime)}</div>
            </div>
            <p className="max-w-xl flex-1 basis-64 text-lg">{summaryText(r)}</p>
            <dl className="grid basis-full grid-cols-2 gap-4 border-t border-line pt-4 sm:grid-cols-5">
              {[
                ['Tempo offline somado', duration(r.totals.offlineS)],
                ['Em manutenção', duration(r.totals.maintS)],
                ['Latência média', ms(r.totals.avgLatency)],
                ['Pico de latência', ms(r.totals.maxLatency)],
                ['Incidentes', String(r.totals.incidents)],
              ].map(([k, v]) => (
                <div key={k}><dt className="text-sm text-mute">{k}</dt><dd className="text-xl font-bold">{v}</dd></div>
              ))}
            </dl>
          </section>

          {r.rows.length > 0 && (
            <div className="card overflow-x-auto">
              <table className="data w-full text-sm">
                <thead>
                  <tr>
                    <th>Ponto</th><th className="num">Disponibilidade</th><th className="num">Offline</th><th className="num">Manutenção</th><th className="num">Latência média</th><th className="num">Pico</th>
                    <th className="num">Incidentes</th>
                    {Object.values(DIAGNOSIS_LABEL).map((l) => <th key={l} className="num">{l}</th>)}
                    <th className="num">Cobertura</th>
                  </tr>
                </thead>
                <tbody>
                  {r.rows.map((x) => (
                    <tr key={x.id}>
                      <td className="min-w-44"><strong>{x.name}</strong><div className="text-xs text-mute">{KIND_LABEL[x.kind]}, {x.host}</div></td>
                      <td className="num font-bold">{percent(x.uptime)}</td>
                      <td className="num">{duration(x.offlineS)}</td>
                      <td className="num">{x.maintS ? duration(x.maintS) : '–'}</td>
                      <td className="num">{ms(x.avgLatency)}</td>
                      <td className="num">{ms(x.maxLatency)}</td>
                      <td className="num">{x.incidents}</td>
                      <td className="num">{x.semResposta}</td>
                      <td className="num">{x.latenciaAlta}</td>
                      <td className="num">{x.oscilacao}</td>
                      <td className="num">{percent(x.coverage, 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {r.rows.length > 0 && <OutageList rows={r.rows} />}
          <p className="mt-4 max-w-3xl text-xs text-mute">
            Disponibilidade é o tempo com resposta dividido pelo tempo medido, a partir de verificações externas pela internet. Latência alta conta
            como disponível. Manutenção programada não conta como queda: por isso o total fora do mês pode ser um pouco menor que a soma das quedas listadas. Cobertura é a parte do mês, desde o cadastro, em que o ponto foi de fato monitorado: quanto mais perto de 100%, mais representativo o resultado.
          </p>
        </article>
      )}
    </>
  );
}
