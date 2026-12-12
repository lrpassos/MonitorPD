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

// O que já foi buscado fica na memória: ao voltar a uma tela, ela aparece na hora
// e se atualiza em seguida. Sair do app ou recarregar a página limpa tudo.
const cache = new Map<string, unknown>();
const loading = new Map<string, Promise<unknown>>();

function load<T>(url: string): Promise<T> {
  const p = fetch(url, { cache: 'no-store' }).catch(offline).then((res) => read<T>(res)).then((data) => {
    cache.set(url, data);
    return data;
  }).finally(() => {
    if (loading.get(url) === p) loading.delete(url);
  });
  loading.set(url, p);
  return p;
}

/** Busca antes de a pessoa abrir a tela. */
export function preload(url: string) {
  if (!cache.has(url) && !loading.has(url)) load(url).catch(() => undefined);
}

/** Busca dados e, se `everyMs` for informado, atualiza sozinho (com a tela escondida, só se `background`). */
export function useApi<T>(url: string, everyMs?: number, background = false) {
  const [state, setState] = useState<{ url: string; data?: T; error: string }>({ url, data: cache.get(url) as T | undefined, error: '' });
  const latest = useRef(0);

  const pull = useCallback(async (reuse: boolean) => {
    const ticket = ++latest.current;
    try {
      // na abertura da tela, aproveita a busca antecipada que estiver em andamento
      const data = await ((reuse && (loading.get(url) as Promise<T> | undefined)) || load<T>(url));
      if (ticket === latest.current) setState({ url, data, error: '' });
    } catch (e) {
      if (ticket === latest.current) setState((s) => ({ url, data: s.url === url ? s.data : (cache.get(url) as T | undefined), error: (e as Error).message }));
    }
  }, [url]);
  const refresh = useCallback(() => pull(false), [pull]);

  useEffect(() => {
    void pull(true);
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
  }, [pull, refresh, everyMs, background]);

  // Ao trocar de endereço, não mostra os dados do anterior.
  const current = state.url === url;
  return { data: current ? state.data : (cache.get(url) as T | undefined), error: current ? state.error : '', refresh };
}
