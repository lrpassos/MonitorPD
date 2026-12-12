import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'MonitorPD',
    short_name: 'MonitorPD',
    description: 'Monitor de IPs externos da PRODED Tecnologia.',
    start_url: '/',
    display: 'standalone',
    background_color: '#071022',
    theme_color: '#071022',
    lang: 'pt-BR',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
