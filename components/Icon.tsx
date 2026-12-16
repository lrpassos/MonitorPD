const PATHS: Record<string, string> = {
  home: 'M3 11l9-8 9 8M5 9.500V20h5v-6h4v6h5V9.500',
  alert: 'M12 3.500L2.500 20h19zM12 10v4.500M12 17.200v.1',
  report: 'M5 3h10l4 4v14H5zM9 17v-4M12 17V9M15 17v-6',
  bell: 'M6 16V10a6 6 0 0112 0v6l1.500 2h-15zM10 21h4',
  plus: 'M12 5v14M5 12h14',
  check: 'M4 12.500l5 5L20 6.500',
  off: 'M12 3v8M6.500 6.500a8 8 0 1011 0',
  gauge: 'M4 18a9 9 0 1116 0M12 15l4-5',
  refresh: 'M20 11a8 8 0 10-2.300 6.300M20 5v6h-6',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  pause: 'M8 5v14M16 5v14',
  play: 'M7 4.500v15l12-7.500z',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  search: 'M11 4a7 7 0 100 14 7 7 0 000-14M16.500 16.500L21 21',
  download: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  print: 'M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z',
  send: 'M21 3L10 14M21 3l-7 18-4-7-7-4z',
  logout: 'M14 4h5v16h-5M10 8l-4 4 4 4M6 12h9',
  users: 'M9 11a3.500 3.500 0 100-7 3.500 3.500 0 000 7M2.500 20a6.500 6.500 0 0113 0M16 4.500a3.500 3.500 0 010 6.500M18 14a6.500 6.500 0 013.500 6',
  key: 'M8 11a4 4 0 100 8 4 4 0 000-8M11 12.500L20 4M16.500 7.500l3 3',
  wrench: 'M14.500 6.500a4 4 0 015-3.900l-2.600 2.600 1.900 1.900 2.600-2.600a4 4 0 01-5.300 4.900L8 17.500a2.100 2.100 0 01-3-3l8.100-8.100',
  close: 'M6 6l12 12M18 6L6 18',
  ping: 'M3 12h4l2.500-6 5 12 2.500-6h4',
  traffic: 'M7 20V5M3 9l4-4 4 4M17 4v15M13 15l4 4 4-4',
  info: 'M12 3a9 9 0 100 18 9 9 0 000-18M12 11v5M12 7.800v.1',
  book: 'M4 5.500A2.500 2.500 0 016.500 3H20v15H6.500A2.500 2.500 0 004 20.500zM4 20.500A2.500 2.500 0 006.500 21H20M8 7h8M8 11h6',
  external: 'M14 4h6v6M20 4l-9 9M18 14v5H5V6h5',
  clock: 'M12 7v5l3 2M12 3a9 9 0 100 18 9 9 0 000-18',
  mikrotik: 'M3 13h18v6H3zM7 16h.1M11 16h.1M6 13V6M18 13V6M9 8a4 4 0 016 0',
  roteador: 'M3 13h18v6H3zM7 16h.1M11 16h.1M17 13V5M13.500 13V8',
  outro: 'M4 4h16v7H4zM4 13h16v7H4zM8 7.500h.1M8 16.500h.1',
  // roteador com antena + câmera pequena em cima
  roteador_camera: 'M3 15h18v5H3zM7 17.500h.1M11 17.500h.1M17 15v-3M4 5h9v6H4zM13 7l4-2v6l-4-2',
  // ONT (caixa com luzes) + câmera pequena em cima
  ont_camera: 'M4 15h16v5H4zM7.500 17.500h.1M10.500 17.500h.1M13.500 17.500h.1M4 5h9v6H4zM13 7l4-2v6l-4-2',
};

export function Icon({ name, size = 20 }: { name: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" className="shrink-0">
      <path d={PATHS[name]} />
    </svg>
  );
}
