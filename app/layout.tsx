import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { SWRegister } from '@/components/SWRegister';
import './globals.css';

export const metadata: Metadata = {
  title: 'MonitorPD | PRODED Tecnologia',
  description: 'Monitor de IPs externos, com diagnóstico, alertas e relatório mensal.',
  applicationName: 'MonitorPD',
  appleWebApp: { capable: true, title: 'MonitorPD', statusBarStyle: 'black-translucent' },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: '/apple-icon.png',
  },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: '#071022',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        {children}
        <SWRegister />
      </body>
    </html>
  );
}
