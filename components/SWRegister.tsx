'use client';

import { useEffect } from 'react';

/** Registra o service worker para o app poder ser instalado no celular e no PC. */
export function SWRegister() {
  useEffect(() => {
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }
  }, []);
  return null;
}
