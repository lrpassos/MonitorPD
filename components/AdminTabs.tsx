'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon } from './Icon';
import { useMe } from './Me';

const TABS = [
  ['/admin', 'Contas', 'users'],
  ['/admin/atendimentos', 'Atendimentos', 'wrench'],
];

/** Abas do ADM: contas de acesso e registro de atendimentos. Só para quem administra. */
export function AdminTabs() {
  const path = usePathname();
  const { me } = useMe();
  if (!me?.admin) return null;
  return (
    <nav aria-label="ADM" className="mb-5 flex gap-2 print:hidden">
      {TABS.map(([href, label, icon]) => (
        <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}
          className={`btn ${path === href ? 'border-brand! text-sky' : ''}`}>
          <Icon name={icon} size={16} /> {label}
        </Link>
      ))}
    </nav>
  );
}
