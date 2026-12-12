import { useId } from 'react';

const LINES = [
  ['M-20 150C120 150 160 60 300 60S480 130 620 110 780 40 920 50', ''],
  ['M-20 90C140 40 220 130 360 130S560 40 700 60 820 130 920 120', 'b'],
  ['M-20 190C160 200 260 170 400 180S640 190 760 150 860 170 920 170', 'c'],
];
const NODES = [[300, 60], [360, 130], [515, 115], [620, 110], [700, 60], [760, 150], [830, 46]];

/** Decoração: uma rede com pulsos viajando pelos links. */
export function NetScene({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg className={className} viewBox="0 0 900 220" preserveAspectRatio="xMidYMid slice" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" x2="1"><stop stopColor="#2747d8" /><stop offset=".6" stopColor="#1ba3f8" /><stop offset="1" stopColor="#e6edf7" /></linearGradient>
      </defs>
      {LINES.map(([d, c]) => (
        <g key={d} strokeLinecap="round">
          <path d={d} stroke={`url(#${id})`} strokeOpacity={0.35} strokeWidth={2} />
          <path d={d} stroke="#8fe2ff" strokeWidth={3.5} className={`pulse-line ${c}`} />
        </g>
      ))}
      {NODES.map(([x, y], i) => (
        <g key={x}>
          <circle cx={x} cy={y} r={9} stroke="#5fd0ff" strokeWidth={1.5} className="ping" style={{ animationDelay: `${-i * 0.7}s` }} />
          <circle cx={x} cy={y} r={5.5} fill={i % 3 === 1 ? '#2fe08f' : '#5fd0ff'} />
        </g>
      ))}
    </svg>
  );
}
