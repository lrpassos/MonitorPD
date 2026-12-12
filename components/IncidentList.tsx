import Link from 'next/link';
import { dateTime, DIAGNOSIS_LABEL, duration, KIND_LABEL } from '@/lib/format';
import type { Incident } from '@/lib/types';
import { Icon } from './Icon';

export function IncidentList({ items, showName }: { items: Incident[]; showName: boolean }) {
  if (!items.length) return <p className="card p-6 text-mute">Nenhum incidente por aqui.</p>;
  return (
    <ul className="space-y-3">
      {items.map((i) => {
        const secs = ((i.endedAt ? new Date(i.endedAt).getTime() : Date.now()) - new Date(i.startedAt).getTime()) / 1000;
        return (
          <li key={i.id} className="card flex gap-3.5 p-4">
            <span className={i.status === 'offline' ? 'text-bad' : 'text-warn'}><Icon name={i.status === 'offline' ? 'off' : 'alert'} size={22} /></span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <strong>
                  {showName && <><Link className="hover:underline" href={`/pontos/${i.targetId}`}>{i.targetName}</Link>: </>}
                  {DIAGNOSIS_LABEL[i.diagnosis]}
                </strong>
                <span className={`text-sm font-bold ${i.endedAt ? 'text-mute' : 'text-bad'}`}>
                  {i.endedAt ? `Durou ${duration(secs)}` : `Em aberto há ${duration(secs)}`}
                </span>
              </div>
              <p className="text-sm">{i.summary}</p>
              <p className="mt-1 text-sm text-mute">
                {showName && `${KIND_LABEL[i.kind]} ${i.host}. `}
                {dateTime(i.startedAt)}{i.endedAt && ` até ${dateTime(i.endedAt)}`}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
