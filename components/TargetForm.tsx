'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { BATCH_MAX, parseBatch } from '@/lib/batch';
import { KIND_LABEL } from '@/lib/format';
import type { Kind, Method, Target } from '@/lib/types';
import { send } from '@/lib/useApi';
import { Icon } from './Icon';

const METHODS: [Method, string][] = [
  ['tcp', 'TCP em uma porta (recomendado)'],
  ['http', 'Página HTTP'],
  ['https', 'Página HTTPS'],
  ['icmp', 'Ping (precisa do worker)'],
];

function defaultPort(kind: Kind, method: Method): string {
  if (method === 'tcp') return kind === 'mikrotik' ? '8291' : '443';
  return method === 'http' ? '80' : method === 'https' ? '443' : '';
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-mute">{hint}</span>}
    </label>
  );
}

export function TargetForm({ target, onClose, onSaved }: { target?: Target; onClose: () => void; onSaved: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [f, setF] = useState(() => ({
    name: target?.name ?? '',
    kind: target?.kind ?? ('mikrotik' as Kind),
    host: target?.host ?? '',
    method: target?.method ?? ('tcp' as Method),
    port: target ? String(target.port ?? '') : '8291',
    intervalMin: String(target?.intervalMin ?? 2),
    latencyLimitMs: String(target?.latencyLimitMs ?? 200),
    failureLimit: String(target?.failureLimit ?? 2),
    flapLimit: String(target?.flapLimit ?? 4),
    refusedIsUp: target?.refusedIsUp ?? true,
    trafficIface: target?.trafficIface ?? '',
  }));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // Cadastro em lote (só ao criar): uma lista colada, com os mesmos ajustes para todos.
  const [batch, setBatch] = useState(false);
  const [list, setList] = useState('');
  const [created, setCreated] = useState(0);
  const [report, setReport] = useState('');
  const items = useMemo(() => parseBatch(list), [list]);
  const ready = items.filter((i) => !i.error);
  const bad = items.length - ready.length;
  const close = () => (created ? onSaved() : onClose());

  useEffect(() => dialog.current?.showModal(), []);

  const set = (patch: Partial<typeof f>) =>
    setF((old) => {
      const next = { ...old, ...patch };
      // Troca a porta sugerida junto com o tipo ou método, sem apagar a que a pessoa digitou.
      if ((patch.kind || patch.method) && old.port === defaultPort(old.kind, old.method)) next.port = defaultPort(next.kind, next.method);
      return next;
    });

  async function submitBatch() {
    setBusy(true);
    setError('');
    setReport('');
    try {
      const { name: _n, host: _h, trafficIface: _t, ...common } = f;
      void _n; void _h; void _t;
      const { results } = await send<{ results: { line: number; name: string; host: string; ok: boolean; error?: string }[] }>(
        'POST', '/api/targets/batch', { ...common, items: ready.map(({ line, name, host }) => ({ line, name, host })) });
      const ok = results.filter((r) => r.ok).length;
      const failed = results.filter((r) => !r.ok);
      const total = created + ok;
      setCreated(total);
      if (!failed.length && !bad) return onSaved();
      // Fica na lista só o que não entrou, para corrigir e tentar de novo.
      setList([
        ...items.filter((i) => i.error).map((i) => (i.host ? `${i.name}; ${i.host}` : i.name)),
        ...failed.map((r) => `${r.name}; ${r.host}`),
      ].join('\n'));
      setReport(`${ok} cadastrado${ok === 1 ? '' : 's'}. ${failed.length + bad} com problema, mantido${failed.length + bad === 1 ? '' : 's'} na lista abaixo:\n`
        + [...items.filter((i) => i.error).map((i) => `• ${i.host || i.name}: ${i.error}`), ...failed.map((r) => `• ${r.host}: ${r.error}`)].join('\n'));
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (batch) return void submitBatch();
    setBusy(true);
    setError('');
    try {
      await send(target ? 'PUT' : 'POST', target ? `/api/targets/${target.id}` : '/api/targets', f);
      onSaved();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} onCancel={(e) => { e.preventDefault(); if (!busy) close(); }} aria-labelledby="form-title"
      className="m-auto max-h-[92dvh] w-[min(620px,calc(100vw-20px))] overflow-auto rounded-3xl border border-line bg-panel p-0 text-ink backdrop:bg-black/65 backdrop:backdrop-blur-sm">
      <form onSubmit={submit} className="p-5 sm:p-7">
        <div className="mb-5 flex items-center justify-between">
          <h2 id="form-title" className="text-2xl font-extrabold tracking-tight">{target ? 'Editar ponto' : batch ? 'Novos pontos' : 'Novo ponto'}</h2>
          <button type="button" className="grid size-11 place-items-center rounded-full text-mute hover:text-ink" onClick={close} disabled={busy} aria-label="Fechar"><Icon name="close" /></button>
        </div>
        {!target && (
          <div role="tablist" aria-label="Forma de cadastro" className="mb-5 grid grid-cols-2 gap-1 rounded-full border border-line p-1">
            {[[false, 'Um ponto'], [true, 'Vários de uma vez']].map(([v, l]) => (
              <button key={String(v)} type="button" role="tab" aria-selected={batch === v} disabled={busy}
                className={`rounded-full py-2 text-sm font-bold ${batch === v ? 'bg-brand/25 text-sky' : 'text-mute hover:text-ink'}`}
                onClick={() => { setBatch(v as boolean); setError(''); }}>{l as string}</button>
            ))}
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          {batch ? (
            <div className="sm:col-span-2">
              <Field label="Lista de pontos (um por linha)"
                hint={`Formatos: "Nome; IP", só o IP (o nome fica igual ao IP) ou faixa "Nome; 45.226.10.1-20". Pode colar do Excel (nome e IP em colunas). Até ${BATCH_MAX} por vez. Os ajustes abaixo valem para todos.`}>
                <textarea className="field min-h-36 font-mono text-sm" autoCapitalize="none" autoCorrect="off" spellCheck={false}
                  placeholder={'Filial Centro; 200.10.20.30\nFilial Norte; 200.10.20.31\n45.226.10.1-5'} value={list} onChange={(e) => { setList(e.target.value); setReport(''); }} />
              </Field>
              {report && <p role="status" className="mt-3 rounded-xl border border-warn/50 p-3 text-sm whitespace-pre-line">{report}</p>}
              {items.length > 0 && (
                <div className="mt-3 rounded-xl border border-line">
                  <p className="border-b border-line px-3 py-2 text-sm font-semibold">
                    {ready.length} pronto{ready.length === 1 ? '' : 's'} para cadastrar{bad ? <span className="text-bad">, {bad} com problema</span> : ''}
                    {ready.length > BATCH_MAX && <span className="text-bad"> (máximo de {BATCH_MAX} por vez)</span>}
                  </p>
                  <ul className="max-h-48 overflow-auto px-3 py-1 text-sm">
                    {items.map((i, k) => (
                      <li key={k} className="flex flex-wrap gap-x-2 border-b border-line/50 py-1.5 last:border-0">
                        <span className={i.error ? 'text-bad' : 'text-ok'}>{i.error ? '✕' : '✓'}</span>
                        <span className="font-semibold">{i.name}</span>
                        {i.host && i.host !== i.name && <span className="font-mono text-mute">{i.host}</span>}
                        {i.error && <span className="text-bad">— linha {i.line}: {i.error}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <Field label="Nome da unidade ou ponto">
              <input className="field" required maxLength={80} placeholder="Ex.: Filial Centro" value={f.name} onChange={(e) => set({ name: e.target.value })} />
            </Field>
          )}
          <Field label="Equipamento">
            <select className="field" value={f.kind} onChange={(e) => set({ kind: e.target.value as Kind })}>
              {Object.entries(KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </Field>
          {!batch && <div className="sm:col-span-2">
            <Field label="IP real externo" hint="Também aceita nome DDNS. IPs internos (192.168, 10, 172.16 a 172.31) são recusados.">
              <input className="field" required placeholder="Ex.: 200.10.20.30" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={f.host} onChange={(e) => set({ host: e.target.value })} />
            </Field>
          </div>}
          <Field label="Como verificar">
            <select className="field" value={f.method} onChange={(e) => set({ method: e.target.value as Method })}>
              {METHODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </Field>
          <Field label={f.method === 'icmp' ? 'Porta reserva (opcional)' : 'Porta'} hint={f.method === 'icmp' ? 'Usada se o worker de ping estiver fora.' : undefined}>
            <input className="field" inputMode="numeric" required={f.method === 'tcp'} value={f.port} onChange={(e) => set({ port: e.target.value.trim() })} />
          </Field>
          <Field label="Verificar a cada">
            <select className="field" value={f.intervalMin} onChange={(e) => set({ intervalMin: e.target.value })}>
              {['1', '2', '5', '10', '15', '30', '60'].map((m) => <option key={m} value={m}>{m} min</option>)}
            </select>
          </Field>
          <Field label="Limite de latência (ms)">
            <input className="field" inputMode="numeric" required value={f.latencyLimitMs} onChange={(e) => set({ latencyLimitMs: e.target.value.trim() })} />
          </Field>
          <Field label="Falhas seguidas para Offline" hint="De 1 a 10. Cada falha é uma rodada de 5 tentativas.">
            <input className="field" inputMode="numeric" required value={f.failureLimit} onChange={(e) => set({ failureLimit: e.target.value.trim() })} />
          </Field>
          <Field label="Trocas para Oscilação" hint="De 2 a 9 trocas entre resposta e falha, nas últimas 10 verificações.">
            <input className="field" inputMode="numeric" required value={f.flapLimit} onChange={(e) => set({ flapLimit: e.target.value.trim() })} />
          </Field>
          {f.kind === 'mikrotik' && !batch && (
            <div className="sm:col-span-2">
              <Field label="Interface WAN (gráfico de download e upload, opcional)"
                hint="Nome exato da interface de internet no MikroTik, como aparece no Winbox. Depois de salvar, gere o script na página do ponto.">
                <input className="field font-mono" maxLength={64} placeholder="Ex.: ether1-PRODED-LINK" autoCapitalize="none" autoCorrect="off" spellCheck={false}
                  value={f.trafficIface} onChange={(e) => set({ trafficIface: e.target.value })} />
              </Field>
              {target?.trafficOn && f.trafficIface.trim() !== (target.trafficIface ?? '') && (
                <p className="mt-1.5 text-xs text-warn">Trocar a interface desliga o script atual. Gere e cole um script novo no MikroTik.</p>
              )}
            </div>
          )}
          <label className="flex gap-3 text-sm sm:col-span-2">
            <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-brand" checked={f.refusedIsUp} onChange={(e) => set({ refusedIsUp: e.target.checked })} />
            <span><strong>Conexão recusada conta como online.</strong> <span className="text-mute">Se o equipamento recusa a conexão, ele está ligado e com internet. Permite monitorar sem deixar nenhum serviço aberto (veja o README).</span></span>
          </label>
        </div>
        {error && <p role="alert" className="mt-4 rounded-xl border border-bad/50 p-3 text-sm">{error}</p>}
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className="btn" onClick={close} disabled={busy}>{created ? 'Fechar' : 'Cancelar'}</button>
          {batch ? (
            <button className="btn btn-primary" disabled={busy || !ready.length || ready.length > BATCH_MAX}>
              {busy ? 'Cadastrando…' : `Cadastrar ${ready.length || ''} ponto${ready.length === 1 ? '' : 's'}`}
            </button>
          ) : (
            <button className="btn btn-primary" disabled={busy}>{busy ? (target ? 'Salvando…' : 'Verificando…') : target ? 'Salvar' : 'Cadastrar'}</button>
          )}
        </div>
      </form>
    </dialog>
  );
}
