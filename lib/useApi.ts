'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

async function read<T>(res: Response): Promise<T> {
  if (res.status === 401) window.location.href = '/login';
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? `Erro ${res.status}`);
  return body as T;
}

const offline = () => {
  throw new Error('Sem conexão com o servidor.');
};

export async function send<T = unknown>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  }).catch(offline);
  return read<T>(res);
}

/** Busca dados e, se `everyMs` for informado, atualiza sozinho (com a tela escondida, só se `background`). */
export function useApi<T>(url: string, everyMs?: number, background = false) {
  const [state, setState] = useState<{ url: string; data?: T; error: string }>({ url, error: '' });
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    const ticket = ++latest.current;
    try {
      const data = await read<T>(await fetch(url, { cache: 'no-store' }).catch(offline));
      if (ticket === latest.current) setState({ url, data, error: '' });
    } catch (e) {
      if (ticket === latest.current) setState((s) => ({ url, data: s.url === url ? s.data : undefined, error: (e as Error).message }));
    }
  }, [url]);

  useEffect(() => {
    void refresh();
    if (!everyMs) return;
    const tick = () => {
      if (background || !document.hidden) void refresh();
    };
    const timer = setInterval(tick, everyMs);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [refresh, everyMs, background]);

  // Ao trocar de endereço, não mostra os dados do anterior.
  const current = state.url === url;
  return { data: current ? state.data : undefined, error: current ? state.error : '', refresh };
}
