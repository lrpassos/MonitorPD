'use client';

import { Icon } from '@/components/Icon';

const SRC = '/ajuda/index.html';

/** Manual de uso (página estática em public/ajuda), aberto dentro do app. */
export default function ManualPage() {
  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Manual</h1>
          <p className="mt-1 text-mute">Como usar cada tela do MonitorPD, com prints reais.</p>
        </div>
        <a className="btn" href={SRC} target="_blank" rel="noopener"><Icon name="external" size={17} /> Abrir em tela cheia</a>
      </div>
      <iframe src={SRC} title="Manual do MonitorPD"
        className="block h-[calc(100dvh-250px)] min-h-[420px] w-full rounded-2xl border border-line bg-bg lg:h-[calc(100dvh-170px)]" />
    </>
  );
}
