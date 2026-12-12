'use client';

// Som do alarme e preferências deste aparelho.

let ctx: AudioContext | undefined;
let timer: ReturnType<typeof setInterval> | undefined;
let stopAt: ReturnType<typeof setTimeout> | undefined;

/** O navegador só libera som depois do primeiro toque na página. */
export function unlockSound() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state !== 'running') void ctx.resume().catch(() => undefined);
  } catch {
    /* sem som neste navegador */
  }
}

/** O som está liberado? Se não, a tela pede um toque. */
export const soundReady = () => ctx?.state === 'running';

function tone(freq: number, at: number, length: number) {
  if (!ctx) return;
  const t = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'square'; // mais estridente: dá para ouvir em alto-falante de celular
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.6, t + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + length + 0.05);
}

function siren() {
  navigator.vibrate?.([450, 100, 350]);
  if (!soundReady()) return unlockSound(); // senão os toques se acumulam e saem todos de uma vez
  tone(960, 0, 0.45);
  tone(720, 0.5, 0.45);
}

/** Toque curto, para cadastro novo. */
export function chime() {
  unlockSound();
  if (!soundReady()) return;
  tone(880, 0, 0.4);
  tone(1318, 0.16, 0.5);
}

export function startAlarm(seconds: number | null) {
  stopAlarm();
  unlockSound();
  setTimeout(siren, 60); // dá tempo de o som ser liberado
  timer = setInterval(siren, 1000);
  if (seconds) stopAt = setTimeout(stopAlarm, seconds * 1000);
}

export function stopAlarm() {
  clearInterval(timer);
  clearTimeout(stopAt);
  navigator.vibrate?.(0);
}

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* navegação privada */
  }
};

/** Duração do som com o app aberto: 5 segundos ou null (até desligar). */
export const getDuration = (): number | null => (read('np-alarm') === '5' ? 5 : null);
export const setDuration = (v: number | null) => write('np-alarm', v ? String(v) : 'sempre');

/** Alarmes até este horário já foram desligados neste aparelho. */
export const silencedUntil = () => Number(read('np-silenced')) || 0;
export const setSilenced = (t: number) => write('np-silenced', String(t));
