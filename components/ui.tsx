import { STATUS_LABEL } from '@/lib/format';
import type { Status } from '@/lib/types';
import { Icon } from './Icon';

const STATUS: Record<Status | 'paused', [string, string]> = {
  online: ['text-ok bg-ok/12 border-ok/35', 'check'],
  degraded: ['text-warn bg-warn/12 border-warn/35', 'alert'],
  offline: ['text-bad bg-bad/12 border-bad/35', 'off'],
  unknown: ['text-mute bg-mute/10 border-line', 'clock'],
  paused: ['text-mute bg-mute/10 border-line', 'pause'],
};

export function StatusPill({ status, active }: { status: Status; active: boolean }) {
  const [tone, icon] = STATUS[active ? status : 'paused'];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-bold whitespace-nowrap ${tone}`}>
      <Icon name={icon} size={15} /> {active ? STATUS_LABEL[status] : 'Pausado'}
    </span>
  );
}

export function Loading() {
  return (
    <div role="status" className="grid min-h-60 place-items-center text-mute">
      <span className="flex items-center gap-3"><span className="spin text-brand"><Icon name="refresh" size={22} /></span> Carregando…</span>
    </div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="card mb-5 flex flex-wrap items-center justify-between gap-3 border-bad/50! p-4">
      <span className="flex min-w-0 items-center gap-3"><span className="text-bad"><Icon name="alert" size={20} /></span> {message}</span>
      <button className="btn" onClick={onRetry}>Tentar de novo</button>
    </div>
  );
}
