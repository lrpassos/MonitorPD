'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { KIND_LABEL } from '@/lib/format';
import type { Kind, Method, Overview, Target } from '@/lib/types';
import { send, useApi } from '@/lib/useApi';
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
    groupName: target?.groupName ?? '',
  }));
  // Grupos já usados viram sugestão no campo (a lista do painel já costuma estar carregada).
  const { data: all } = useApi<Overview>('/api/overview');
  const groups = [...new Set((all?.targets ?? []).map((t) => t.groupName).filter((g): g is string => !!g))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => dialog.current?.showModal(), []);

  const set = (patch: Partial<typeof f>) =>
    setF((old) => {
      const next = { ...old, ...patch };
      // Troca a porta sugerida junto com o tipo ou método, sem apagar a que a pessoa digitou.
      if ((patch.kind || patch.method) && old.port === defaultPort(old.kind, old.method)) next.port = defaultPort(next.kind, next.method);
      return next;
    });

  async function submit(e: FormEvent) {
    e.preventDefault();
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
    <dialog ref={dialog} onCancel={(e) => { e.preventDefault(); if (!busy) onClose(); }} aria-labelledby="form-title"
      className="m-auto max-h-[92dvh] w-[min(620px,calc(100vw-20px))] overflow-auto rounded-3xl border border-line bg-panel p-0 text-ink backdrop:bg-black/65 backdrop:backdrop-blur-sm">
      <form onSubmit={submit} className="p-5 sm:p-7">
        <div className="mb-5 flex items-center justify-between">
          <h2 id="form-title" className="text-2xl font-extrabold tracking-tight">{target ? 'Editar ponto' : 'Novo ponto'}</h2>
          <button type="button" className="grid size-11 place-items-center rounded-full text-mute hover:text-ink" onClick={onClose} disabled={busy} aria-label="Fechar"><Icon name="close" /></button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome da unidade ou ponto">
            <input className="field" required maxLength={80} placeholder="Ex.: Filial Centro" value={f.name} onChange={(e) => set({ name: e.target.value })} />
          </Field>
          <Field label="Equipamento">
            <select className="field" value={f.kind} onChange={(e) => set({ kind: e.target.value as Kind })}>
              {Object.entries(KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </Field>
          <div className="sm:col-span-2">
            <Field label="Grupo (opcional)" hint="Separa os pontos em botões no painel, por cliente, cidade ou como preferir. Deixe vazio para Sem grupo.">
              <input className="field" list="np-groups" maxLength={40} placeholder="Ex.: COPEL" value={f.groupName} onChange={(e) => set({ groupName: e.target.value })} />
              <datalist id="np-groups">{groups.map((g) => <option key={g} value={g} />)}</datalist>
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="IP real externo" hint="Também aceita nome DDNS. IPs internos (192.168, 10, 172.16 a 172.31) são recusados.">
              <input className="field" required placeholder="Ex.: 200.10.20.30" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={f.host} onChange={(e) => set({ host: e.target.value })} />
            </Field>
          </div>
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
          <label className="flex gap-3 text-sm sm:col-span-2">
            <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-brand" checked={f.refusedIsUp} onChange={(e) => set({ refusedIsUp: e.target.checked })} />
            <span><strong>Conexão recusada conta como online.</strong> <span className="text-mute">Se o equipamento recusa a conexão, ele está ligado e com internet. Permite monitorar sem deixar nenhum serviço aberto (veja o README).</span></span>
          </label>
        </div>
        {error && <p role="alert" className="mt-4 rounded-xl border border-bad/50 p-3 text-sm">{error}</p>}
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>Cancelar</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? (target ? 'Salvando…' : 'Verificando…') : target ? 'Salvar' : 'Cadastrar'}</button>
        </div>
      </form>
    </dialog>
  );
}
