'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AdminTabs } from '@/components/AdminTabs';
import { Icon } from '@/components/Icon';
import { useMe } from '@/components/Me';
import { ErrorBox, Loading } from '@/components/ui';
import { dateTime, ROLE_LABEL } from '@/lib/format';
import type { Person, Role } from '@/lib/types';
import { send, useApi } from '@/lib/useApi';

const CONFIRM: Record<string, (n: string) => string> = {
  disable: (n) => `Desativar o acesso de ${n}? A pessoa sai do app na hora.`,
  reset: (n) => `Gerar uma senha provisória para ${n}? A senha atual deixa de funcionar.`,
  delete: (n) => `Excluir o cadastro de ${n}?`,
};

function Row({ p, children }: { p: Person; children: ReactNode }) {
  return (
    <li className="card flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-linear-to-br from-brand to-royal font-extrabold text-white">{p.name[0].toUpperCase()}</span>
      <div className="min-w-0 flex-1 basis-52">
        <strong>{p.name}</strong>
        {p.status === 'disabled' && <span className="ml-2 text-sm font-bold text-warn">Desativado</span>}
        {p.mustChange && <span className="ml-2 text-sm text-mute">Senha provisória</span>}
        <div className="text-sm break-all text-mute">{p.email}</div>
        {p.status !== 'pending' && (
          <div className={`text-sm font-semibold ${p.role === 'admin' ? 'text-sky' : p.role === 'descricao' ? 'text-warn' : 'text-mute'}`}>{ROLE_LABEL[p.role]}</div>
        )}
        <div className="text-xs text-mute">Cadastro {dateTime(p.createdAt)}{p.status !== 'pending' && `, último acesso ${p.lastLogin ? dateTime(p.lastLogin) : 'nunca'}`}</div>
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </li>
  );
}

export default function AdminPage() {
  const { me, refreshMe } = useMe();
  const { data, error, refresh } = useApi<{ people: Person[]; max: number }>('/api/admin');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [temp, setTemp] = useState<{ name: string; password: string }>();

  // Chegou cadastro novo com a tela aberta: recarrega.
  const waiting = me?.pending.length;
  const before = useRef(waiting);
  useEffect(() => {
    if (before.current !== undefined && before.current !== waiting) void refresh();
    before.current = waiting;
  }, [waiting, refresh]);

  if (!data) return error ? <ErrorBox message={error} onRetry={refresh} /> : <Loading />;

  async function act(p: Person, action: string, role?: Role) {
    if (CONFIRM[action] && !window.confirm(CONFIRM[action](p.name))) return;
    if (role === 'admin' && !window.confirm(`Dar acesso ADM total para ${p.name}?\n\nA pessoa poderá cadastrar, editar e excluir pontos, aprovar contas e cuidar dos atendimentos. Você pode retirar quando quiser.`)) return;
    setBusy(true);
    setMsg('');
    try {
      const { password } = await send<{ password?: string }>('POST', '/api/admin', { id: p.id, action, role });
      if (password) setTemp({ name: p.name, password });
    } catch (e) {
      setMsg((e as Error).message);
    }
    await Promise.all([refresh(), refreshMe()]);
    setBusy(false);
  }

  const pending = data.people.filter((p) => p.status === 'pending');
  const others = data.people.filter((p) => p.status !== 'pending');
  const active = others.filter((p) => p.status === 'active').length;
  const button = (p: Person, action: string, label: string, icon: string, tone = '') => (
    <button className={`btn ${tone}`} disabled={busy} onClick={() => void act(p, action)}><Icon name={icon} size={16} /> {label}</button>
  );

  return (
    <>
      <h1 className="mb-4 text-3xl font-extrabold tracking-tight">ADM</h1>
      <AdminTabs />
      <p className="mb-5 text-mute">
        Quem você aprovar vê o painel, os incidentes e os relatórios e recebe alertas. Em "Permissão" dá para liberar a edição do nome e da descrição dos pontos
        (na página de cada ponto) ou o acesso ADM total, e retirar quando quiser.{!me?.owner && ' Permissões e contas com acesso ADM total só o dono do app altera.'}
      </p>
      {error && <ErrorBox message={error} onRetry={refresh} />}
      {msg && <p role="alert" className="card mb-4 border-warn/50! p-3">{msg}</p>}
      {temp && (
        <div role="status" className="card mb-5 flex flex-wrap items-center gap-4 border-brand/60! p-4">
          <div className="min-w-0 flex-1 basis-60">
            <strong>Senha provisória de {temp.name}</strong>
            <p className="text-sm text-mute">Passe para a pessoa. No próximo acesso ela cria uma nova.</p>
          </div>
          <code className="text-xl font-bold select-all">{temp.password}</code>
          <button className="btn" onClick={() => setTemp(undefined)}>Fechar</button>
        </div>
      )}

      <h2 className="mb-3 text-xl font-bold">Aguardando aprovação</h2>
      {pending.length === 0 ? <p className="card p-5 text-mute">Nenhum cadastro novo.</p> : (
        <ul className="space-y-3">
          {pending.map((p) => <Row key={p.id} p={p}>{button(p, 'approve', 'Aprovar', 'check', 'btn-primary')}{button(p, 'delete', 'Recusar', 'close', 'btn-danger')}</Row>)}
        </ul>
      )}

      <h2 className="mt-8 mb-3 text-xl font-bold">Pessoas com acesso <span className="text-base font-semibold text-mute">({active} de {data.max})</span></h2>
      {others.length === 0 ? (
        <p className="card p-5 text-mute">Ninguém ainda. Envie o endereço do app para a pessoa e peça para usar "Criar conta".</p>
      ) : (
        <ul className="space-y-3">
          {others.map((p) => (
            <Row key={p.id} p={p}>
              {me?.owner && (
                <select className="field w-auto! text-sm!" aria-label={`Permissão de ${p.name}`} disabled={busy} value={p.role}
                  onChange={(e) => void act(p, 'role', e.target.value as Role)}>
                  {(Object.keys(ROLE_LABEL) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                </select>
              )}
              {(me?.owner || p.role !== 'admin') && <>
                {p.status === 'active' ? button(p, 'disable', 'Desativar', 'pause') : button(p, 'approve', 'Reativar', 'check', 'btn-primary')}
                {button(p, 'reset', 'Nova senha', 'key')}
                {button(p, 'delete', 'Excluir', 'trash', 'btn-danger')}
              </>}
            </Row>
          ))}
        </ul>
      )}
    </>
  );
}
