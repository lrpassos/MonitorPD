'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { monthKey } from '@/lib/format';
import { keepPushAlive } from '@/lib/pushClient';
import { clearStored, preload } from '@/lib/useApi';
import { APP_VERSION } from '@/lib/version';
import { AlarmCenter } from './AlarmCenter';
import { Icon } from './Icon';
import { Logo } from './Logo';
import { MeProvider, useMe } from './Me';
import { NewPassword } from './NewPassword';

const NAV = [
  ['/', 'Painel', 'home'],
  ['/incidentes', 'Incidentes', 'alert'],
  ['/trafego', 'Tráfego', 'traffic'],
  ['/relatorio', 'Relatório', 'report'],
  ['/alertas', 'Alertas', 'bell'],
];

// Ajuda: na lateral (computador) e como ícones no topo (celular), para não lotar a barra de baixo.
const HELP = [
  ['/manual', 'Manual', 'book'],
  ['/sobre', 'Sobre', 'info'],
];

async function logout() {
  // Sair NÃO desliga as notificações: só o botão "Desativar" na tela Alertas faz isso.
  await fetch('/api/login', { method: 'DELETE' }).catch(() => undefined);
  clearStored(); // os dados guardados no aparelho saem junto com a conta
  window.location.href = '/login';
}

function Badge({ n }: { n: number }) {
  return n ? <span className="rounded-full bg-bad px-1.5 text-xs font-bold text-[#2a0509]" aria-label={`${n} aguardando aprovação`}>{n}</span> : null;
}

function Layout({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { me } = useMe();
  // ADM completo para quem administra; quem só edita descrição vê apenas os Atendimentos.
  const nav = me?.admin ? [...NAV, ['/admin', 'ADM', 'users']]
    : me?.role === 'descricao' ? [...NAV, ['/admin/atendimentos', 'Atendimentos', 'wrench']] : NAV;
  const active = (href: string) => (href === '/' ? path === '/' || path.startsWith('/pontos') : path.startsWith(href));
  const badge = (href: string) => href === '/admin' && <Badge n={me?.pending.length ?? 0} />;

  // Deixa as outras telas prontas, para abrirem na hora.
  const ready = !!me && !me.mustChange;
  const admin = !!me?.admin;
  useEffect(() => {
    if (!ready) return;
    const urls = ['/api/overview', '/api/incidents', '/api/traffic/overview',`/api/report?month=${monthKey()}`, '/api/alerts', ...(admin ? ['/api/admin'] : [])];
    const timer = setTimeout(() => urls.forEach(preload), 300);
    return () => clearTimeout(timer);
  }, [ready, admin]);

  // Notificações ligadas continuam ligadas: confirma (e refaz, se preciso) ao abrir o app.
  useEffect(() => {
    if (ready && process.env.NODE_ENV === 'production') void keepPushAlive().catch(() => undefined);
  }, [ready]);

  if (me?.mustChange) return <NewPassword />;
  return (
    <div className="lg:pl-64 print:pl-0">
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-line bg-bg/80 p-4 backdrop-blur-lg lg:flex print:hidden">
        <div className="px-1 pt-1 pb-7"><Logo /></div>
        <nav className="flex flex-col gap-1.5">
          {nav.map(([href, label, icon]) => (
            <Link key={href} href={href} aria-current={active(href) ? 'page' : undefined}
              className={`flex items-center gap-3.5 rounded-xl border px-3.5 py-3 font-semibold transition-colors ${active(href)
                ? 'border-brand/50 bg-linear-to-r from-brand/25 to-royal/15 text-ink'
                : 'border-transparent text-mute hover:bg-panel hover:text-ink'}`}>
              <span className={active(href) ? 'text-sky' : ''}><Icon name={icon} size={21} /></span> {label} {badge(href)}
            </Link>
          ))}
        </nav>
        <nav aria-label="Ajuda" className="mt-auto flex flex-col gap-1 pb-3">
          {HELP.map(([href, label, icon]) => (
            <Link key={href} href={href} aria-current={active(href) ? 'page' : undefined}
              className={`flex items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${active(href) ? 'bg-panel text-sky' : 'text-mute hover:bg-panel hover:text-ink'}`}>
              <Icon name={icon} size={19} /> {label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-line pt-3">
          <p className="truncate px-3 text-sm text-mute">{me?.name}</p>
          <div className="flex items-center justify-between">
            <button className="flex items-center gap-3 rounded-xl px-3 py-2.5 font-semibold text-mute hover:text-ink" onClick={logout}><Icon name="logout" size={20} /> Sair</button>
            <span className="text-xs text-mute">v{APP_VERSION}</span>
          </div>
        </div>
      </aside>

      <header className="flex items-center justify-between px-4 pt-[calc(env(safe-area-inset-top)+14px)] lg:hidden print:hidden">
        <Logo />
        <div className="flex items-center gap-1">
          <span className="mr-1 text-xs text-mute">v{APP_VERSION}</span>
          {HELP.map(([href, label, icon]) => (
            <Link key={href} href={href} aria-label={label} aria-current={active(href) ? 'page' : undefined}
              className={`grid size-11 place-items-center rounded-full ${active(href) ? 'text-sky' : 'text-mute'}`}><Icon name={icon} size={21} /></Link>
          ))}
          <button className="grid size-11 place-items-center rounded-full text-mute" onClick={logout} aria-label="Sair"><Icon name="logout" size={21} /></button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pt-5 pb-[calc(env(safe-area-inset-bottom)+96px)] sm:px-6 lg:px-8 lg:pt-8 lg:pb-12 print:max-w-none print:p-0">{children}</main>

      <nav className="fixed inset-x-0 bottom-0 z-20 grid auto-cols-fr grid-flow-col border-t border-line bg-bg/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:hidden print:hidden">
        {nav.map(([href, label, icon]) => (
          <Link key={href} href={href} aria-current={active(href) ? 'page' : undefined}
            className={`relative flex flex-col items-center gap-1 py-2.5 text-xs font-semibold ${active(href) ? 'text-sky' : 'text-mute'}`}>
            <Icon name={icon} size={23} /> {label}
            <span className="absolute top-1 left-1/2 ml-2">{badge(href)}</span>
          </Link>
        ))}
      </nav>
      <AlarmCenter />
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  return <MeProvider><Layout>{children}</Layout></MeProvider>;
}
