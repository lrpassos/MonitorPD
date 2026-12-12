'use client';

import { createContext, useContext, type ReactNode } from 'react';
import type { Me } from '@/lib/types';
import { useApi } from '@/lib/useApi';

const Ctx = createContext<{ me?: Me; refreshMe: () => Promise<void> }>({ refreshMe: async () => undefined });

/** Quem está logado e o que está em alarme. Atualiza sozinho, inclusive em segundo plano. */
export function MeProvider({ children }: { children: ReactNode }) {
  const { data, refresh } = useApi<Me>('/api/me', 20_000, true);
  return <Ctx.Provider value={{ me: data, refreshMe: refresh }}>{children}</Ctx.Provider>;
}

export const useMe = () => useContext(Ctx);
