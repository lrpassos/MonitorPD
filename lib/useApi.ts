'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

// Cópia no aparelho (só das telas que pedem), para abrir na hora com os últimos dados
// e atualizar em seguida. Some ao sair da conta e vale no máximo 12 horas.
const STORE = 'np-cache:';
const STORE_MAX_MS = 12 * 3600_000;

function readStored<T>(url: string): { data: T; at: number } | undefined {
  try {
    const v = JSON.parse(localStorage.getItem(STORE + url) ?? 'null');
    return v && Date.now() - v.at < STORE_MAX_MS ? v : undefined;
  } catch {
    return undefined;
  }
}

function writeStored(url: string, data: unknown) {
  try {
    localStorage.setItem(STORE + url, JSON.stringify({ at: Date.now(), data }));
  } catch {
    // sem espaço ou navegação privada: segue sem a cópia
  }
}

/** Apaga as cópias guardadas no aparelho (ao sair da conta). */
export function clearStored() {
  try {
    Object.keys(localStorage).filter((k) => k.startsWith(STORE) || k === 'np-name').forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignora
  }
}

async function read<T>(res: Response): Promise<T> {
  if (res.status === 401) {
    clearStored();
    window.location.href = '/login';
  }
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

type State<T> = { url: string; data?: T; error: string; storedAt?: number };

/**
 * Busca dados e, se `everyMs` for informado, atualiza sozinho (com a tela escondida, só se `background`).
 * Com `persist`, a tela abre com a cópia guardada no aparelho (storedAt diz de quando é) enquanto busca a atual.
 */
export function useApi<T>(url: string, everyMs?: number, background = false, persist = false) {
  const [state, setState] = useState<State<T>>(() => ({ url, data: cache.get(url) as T | undefined, error: '' }));
  const latest = useRef(0);

  // A cópia do aparelho só é lida depois de montar (no servidor não existe localStorage).
  useEffect(() => {
    if (!persist || cache.has(url)) return;
    const saved = readStored<T>(url);
    if (saved) setState((s) => (s.url === url && !s.data ? { url, data: saved.data, error: s.error, storedAt: saved.at } : s));
  }, [url, persist]);

  const pull = useCallback(async (reuse: boolean) => {
    const ticket = ++latest.current;
    try {
      // na abertura da tela, aproveita a busca antecipada que estiver em andamento
      const data = await ((reuse && (loading.get(url) as Promise<T> | undefined)) || load<T>(url));
      if (persist) writeStored(url, data);
      if (ticket === latest.current) setState({ url, data, error: '' });
    } catch (e) {
      if (ticket === latest.current) setState((s) => ({ ...s, url, data: s.url === url ? s.data : (cache.get(url) as T | undefined), error: (e as Error).message }));
    }
  }, [url, persist]);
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
  return {
    data: current ? state.data : (cache.get(url) as T | undefined),
    error: current ? state.error : '',
    /** Preenchido enquanto a tela mostra a cópia do aparelho (antes de chegar a resposta atual). */
    storedAt: current ? state.storedAt : undefined,
    refresh,
  };
}
