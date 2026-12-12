'use client';

import { useState, type FormEvent } from 'react';
import { Logo } from '@/components/Logo';
import { NetScene } from '@/components/NetScene';

export default function LoginPage() {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (res.ok) {
        window.location.href = '/';
        return;
      }
      setError((await res.json().catch(() => null))?.error ?? 'Não foi possível entrar.');
    } catch {
      setError('Sem conexão com o servidor.');
    }
    setBusy(false);
  }

  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden p-5">
      <NetScene className="absolute inset-x-0 top-0 h-[45vh] w-full opacity-70" />
      <form onSubmit={submit} className="card relative w-full max-w-sm p-7">
        <Logo big />
        <label htmlFor="senha" className="mt-7 mb-1.5 block text-sm font-semibold">Senha</label>
        <input id="senha" type="password" className="field" autoComplete="current-password" autoFocus required
          value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <p role="alert" className="mt-3 text-sm text-bad">{error}</p>}
        <button className="btn btn-primary mt-5 w-full" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
      </form>
    </main>
  );
}
