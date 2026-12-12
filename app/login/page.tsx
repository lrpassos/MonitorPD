'use client';

import { useState, type FormEvent } from 'react';
import { Icon } from '@/components/Icon';
import { Logo } from '@/components/Logo';
import { NetScene } from '@/components/NetScene';

type Mode = 'login' | 'register' | 'admin';

export default function LoginPage() {
  const [mode, setMode] = useState<Mode>('login');
  const [f, setF] = useState({ name: '', email: '', password: '', again: '' });
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<typeof f>) => setF((old) => ({ ...old, ...patch }));

  function go(next: Mode) {
    setMode(next);
    setError('');
    setInfo('');
    set({ password: '', again: '' });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    if (mode === 'register' && f.password !== f.again) return setError('As senhas não são iguais.');
    setBusy(true);
    try {
      const res = await fetch(mode === 'register' ? '/api/register' : '/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mode === 'admin' ? { admin: true, password: f.password } : { name: f.name, email: f.email, password: f.password }),
      });
      if (!res.ok) {
        setError((await res.json().catch(() => null))?.error ?? 'Não foi possível concluir.');
      } else if (mode === 'register') {
        go('login');
        setInfo('Cadastro enviado! Quando o administrador aprovar, entre com seu e-mail e senha.');
      } else {
        window.location.href = '/';
        return;
      }
    } catch {
      setError('Sem conexão com o servidor.');
    }
    setBusy(false);
  }

  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden p-5">
      <NetScene className="absolute inset-x-0 top-0 h-[45vh] w-full opacity-70" />
      <form onSubmit={submit} className="card relative w-full max-w-sm space-y-4 p-7">
        <Logo big />
        {mode === 'admin' ? <h1 className="pt-2 text-xl font-bold">Acesso do administrador</h1> : (
          <div className="mt-6 grid grid-cols-2 rounded-full border border-line bg-bg/60 p-1 text-sm font-bold">
            {([['login', 'Entrar'], ['register', 'Criar conta']] as const).map(([m, label]) => (
              <button key={m} type="button" aria-pressed={mode === m} onClick={() => go(m)} className={`rounded-full py-2 ${mode === m ? 'bg-brand text-[#04101f]' : 'text-mute'}`}>{label}</button>
            ))}
          </div>
        )}
        {mode === 'register' && (
          <label className="block"><span className="mb-1.5 block text-sm font-semibold">Seu nome</span>
            <input className="field" required minLength={2} maxLength={60} autoComplete="name" value={f.name} onChange={(e) => set({ name: e.target.value })} /></label>
        )}
        {mode !== 'admin' && (
          <label className="block"><span className="mb-1.5 block text-sm font-semibold">E-mail</span>
            <input type="email" className="field" required autoComplete="email" value={f.email} onChange={(e) => set({ email: e.target.value })} /></label>
        )}
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold">{mode === 'register' ? 'Crie uma senha (mínimo 8 caracteres)' : mode === 'admin' ? 'Senha do administrador' : 'Senha'}</span>
          <input type="password" className="field" required minLength={mode === 'register' ? 8 : undefined} autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
            value={f.password} onChange={(e) => set({ password: e.target.value })} />
        </label>
        {mode === 'register' && (
          <label className="block"><span className="mb-1.5 block text-sm font-semibold">Repita a senha</span>
            <input type="password" className="field" required autoComplete="new-password" value={f.again} onChange={(e) => set({ again: e.target.value })} /></label>
        )}
        {error && <p role="alert" className="text-sm text-bad">{error}</p>}
        {info && <p role="status" className="rounded-xl border border-ok/40 p-3 text-sm">{info}</p>}
        <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Aguarde…' : mode === 'register' ? 'Enviar cadastro' : 'Entrar'}</button>
        {mode === 'login' && <p className="text-center text-xs text-mute">Esqueceu a senha? Peça ao administrador para redefinir.</p>}
        <button type="button" className="flex w-full items-center justify-center gap-2 pt-1 text-sm font-semibold text-sky" onClick={() => go(mode === 'admin' ? 'login' : 'admin')}>
          {mode === 'admin' ? <><Icon name="back" size={15} /> Voltar</> : 'Sou o administrador'}
        </button>
      </form>
    </main>
  );
}
