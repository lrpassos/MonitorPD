'use client';

import { useState, type FormEvent } from 'react';
import { send } from '@/lib/useApi';
import { Logo } from './Logo';

/** Tela exibida quando a pessoa entra com senha provisória. */
export function NewPassword() {
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (next !== again) return setError('As senhas não são iguais.');
    setBusy(true);
    setError('');
    try {
      await send('POST', '/api/me', { next });
      window.location.href = '/';
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center p-5">
      <form onSubmit={submit} className="card w-full max-w-sm p-7">
        <Logo />
        <h1 className="mt-6 text-2xl font-extrabold tracking-tight">Crie sua nova senha</h1>
        <p className="mt-1 text-mute">Você entrou com uma senha provisória.</p>
        <label className="mt-5 block"><span className="mb-1.5 block text-sm font-semibold">Nova senha (mínimo 8 caracteres)</span>
          <input type="password" className="field" required minLength={8} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} /></label>
        <label className="mt-4 block"><span className="mb-1.5 block text-sm font-semibold">Repita a senha</span>
          <input type="password" className="field" required autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} /></label>
        {error && <p role="alert" className="mt-3 text-sm text-bad">{error}</p>}
        <button className="btn btn-primary mt-5 w-full" disabled={busy}>{busy ? 'Salvando…' : 'Salvar e entrar'}</button>
      </form>
    </main>
  );
}
