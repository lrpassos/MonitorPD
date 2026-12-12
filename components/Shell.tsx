'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { APP_VERSION } from '@/lib/version';
import { Icon } from './Icon';
import { Logo } from './Logo';

const NAV = [
  ['/', 'Painel', 'home'],
  ['/incidentes', 'Incidentes', 'alert'],
  ['/relatorio', 'Relatório', 'report'],
  ['/alertas', 'Alertas', 'bell'],
];

async function logout() {
  await fetch('/api/login', { method: 'DELETE' }).catch(() => undefined);
  window.location.href = '/login';
}

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const active = (href: string) => (href === '/' ? path === '/' || path.startsWith('/pontos') : path.startsWith(href));
  return (
    <div className="lg:pl-64 print:pl-0">
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-line bg-bg/80 p-4 backdrop-blur-lg lg:flex print:hidden">
        <div className="px-1 pt-1 pb-7"><Logo /></div>
        <nav className="flex flex-col gap-1.5">
          {NAV.map(([href, label, icon]) => (
            <Link key={href} href={href} aria-current={active(href) ? 'page' : undefined}
              className={`flex items-center gap-3.5 rounded-xl border px-3.5 py-3 font-semibold transition-colors ${active(href)
                ? 'border-brand/50 bg-linear-to-r from-brand/25 to-royal/15 text-ink'
                : 'border-transparent text-mute hover:bg-panel hover:text-ink'}`}>
              <span className={active(href) ? 'text-sky' : ''}><Icon name={icon} size={21} /></span> {label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto flex items-center justify-between border-t border-line pt-3">
          <button className="flex items-center gap-3 rounded-xl px-3 py-2.5 font-semibold text-mute hover:text-ink" onClick={logout}><Icon name="logout" size={20} /> Sair</button>
          <span className="text-xs text-mute">v{APP_VERSION}</span>
        </div>
      </aside>

      <header className="flex items-center justify-between px-4 pt-[calc(env(safe-area-inset-top)+14px)] lg:hidden print:hidden">
        <Logo />
        <div className="flex items-center gap-1">
          <span className="text-xs text-mute">v{APP_VERSION}</span>
          <button className="grid size-11 place-items-center rounded-full text-mute" onClick={logout} aria-label="Sair"><Icon name="logout" size={21} /></button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pt-5 pb-[calc(env(safe-area-inset-bottom)+96px)] sm:px-6 lg:px-8 lg:pt-8 lg:pb-12 print:max-w-none print:p-0">{children}</main>

      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-line bg-bg/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:hidden print:hidden">
        {NAV.map(([href, label, icon]) => (
          <Link key={href} href={href} aria-current={active(href) ? 'page' : undefined}
            className={`flex flex-col items-center gap-1 py-2.5 text-xs font-semibold ${active(href) ? 'text-sky' : 'text-mute'}`}>
            <Icon name={icon} size={23} /> {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
