import type { DiagnosisText, DiagnosisType, Kind, Metrics, Reading, Status, Target } from './types';

/** Quantas leituras recentes entram na análise. */
export const WINDOW = 10;

/** Tentativas em cada rodada, todas com conexão nova. Só falha se nenhuma responder. */
export const ATTEMPTS = 5;

const round = (n: number) => Math.round(n * 10) / 10;

/** Média, pico, variação (jitter) e taxa de falha das leituras. */
export function metricsOf(readings: Pick<Reading, 'ok' | 'latencyMs'>[]): Metrics {
  const lat = readings.filter((r) => r.ok && r.latencyMs !== null).map((r) => r.latencyMs as number);
  let diff = 0;
  for (let i = 1; i < lat.length; i++) diff += Math.abs(lat[i] - lat[i - 1]);
  return {
    avg: lat.length ? round(lat.reduce((a, b) => a + b, 0) / lat.length) : null,
    max: lat.length ? round(lat.reduce((a, b) => Math.max(a, b), 0)) : null,
    jitter: lat.length > 1 ? round(diff / (lat.length - 1)) : null,
    failRate: readings.length ? readings.filter((r) => !r.ok).length / readings.length : null,
  };
}

/** Falhas seguidas a partir da leitura mais nova. */
function failStreak(recent: Reading[]): number {
  const firstOk = recent.findIndex((r) => r.ok);
  return firstOk === -1 ? recent.length : firstOk;
}

export interface Verdict {
  status: Status;
  diagnosis: DiagnosisType | null;
  /** Quando começou (na queda, a primeira falha da sequência). */
  since: string;
}

type Limits = Pick<Target, 'status' | 'diagnosis' | 'failureLimit' | 'flapLimit' | 'latencyLimitMs'>;

/** Classifica o ponto. `recent` vem da leitura mais nova para a mais antiga e tem ao menos uma. */
export function diagnose(t: Limits, recent: Reading[]): Verdict {
  const now = recent[0];
  const streak = failStreak(recent);
  if (streak >= t.failureLimit) return { status: 'offline', diagnosis: 'sem_resposta', since: recent[streak - 1].at };

  let changes = 0;
  for (let i = 1; i < recent.length; i++) if (recent[i].ok !== recent[i - 1].ok) changes++;
  if (changes >= t.flapLimit) return { status: 'degraded', diagnosis: 'oscilacao', since: now.at };

  // Falhou, mas ainda não atingiu o limite: espera confirmar antes de mudar o status.
  if (!now.ok) return { status: t.status, diagnosis: t.diagnosis, since: now.at };

  // Acima do limite: avisa na hora (a verificação já mediu duas vezes, veja probe.ts).
  // Para normalizar, exige 3 respostas seguidas dentro do limite, evitando vai e volta.
  const good = recent.filter((r) => r.ok).slice(0, t.diagnosis === 'latencia_alta' ? 3 : 1);
  if (good.some((r) => (r.latencyMs ?? 0) > t.latencyLimitMs)) return { status: 'degraded', diagnosis: 'latencia_alta', since: now.at };
  return { status: 'online', diagnosis: null, since: now.at };
}

/** Frase curta com os números do momento. */
export function summarize(d: DiagnosisType, t: Pick<Target, 'latencyLimitMs'>, recent: Reading[]): string {
  if (d === 'sem_resposta') {
    const n = failStreak(recent);
    const count = n >= WINDOW ? `${WINDOW} ou mais` : n;
    return `${count} ${n === 1 ? 'rodada' : 'rodadas'} de ${ATTEMPTS} tentativas sem resposta. ${recent[0]?.error ?? ''}`.trim();
  }
  if (d === 'oscilacao') {
    const fails = recent.filter((r) => !r.ok).length / Math.max(1, recent.length);
    return `Alternando entre resposta e falha: ${Math.round(fails * 100)}% de falha nas últimas ${recent.length} verificações.`;
  }
  const last = recent.filter((r) => r.ok).slice(0, 3);
  const { max } = metricsOf(last);
  return `Resposta chegou a ${Math.round(max ?? 0)} ms (limite ${t.latencyLimitMs} ms). Última: ${Math.round(last[0]?.latencyMs ?? 0)} ms.`;
}

/** Explicação em português simples, com causas e o que conferir. */
export function explain(d: DiagnosisType, kind: Kind): DiagnosisText {
  const mk = kind === 'mikrotik';
  if (d === 'sem_resposta') {
    return {
      title: 'Equipamento ou borda sem resposta',
      explain: 'O endereço externo parou de responder em verificações seguidas feitas pela internet.',
      causes: [
        'Queda do link de internet ou falta de energia no local',
        'O IP mudou (link com IP dinâmico)',
        'O firewall ou a WAN passou a bloquear a porta verificada',
        'Equipamento travado ou reiniciando',
      ],
      actions: [
        'Ligue para o local: há energia? As luzes do modem e do roteador estão normais?',
        'Confirme no local se o IP externo ainda é o mesmo cadastrado aqui',
        'Abra chamado na operadora se o modem estiver sem sinal',
        mk
          ? 'Com acesso ao MikroTik, confira /interface, /ip address e as regras de /ip firewall filter (chain input)'
          : 'Com acesso ao roteador, confira o status da WAN e as regras de firewall',
      ],
    };
  }
  if (d === 'latencia_alta') {
    return {
      title: 'Latência alta ou degradação externa',
      explain: 'O ponto responde, mas o tempo de resposta passou do limite.',
      causes: [
        'Link do local saturado (backup, atualização, câmeras, downloads)',
        'Congestionamento na rota da operadora',
        'Roteador sobrecarregado (processador alto)',
      ],
      actions: [
        'Verifique se há algum uso pesado da internet no local agora',
        'Compare com outros pontos da mesma operadora: se todos subiram, é a rota',
        mk ? 'No MikroTik, veja /tool torch na WAN e o uso de CPU em /system resource' : 'No roteador, veja o consumo de banda e o uso de CPU',
        'Se continuar por mais de 30 minutos, abra chamado na operadora',
      ],
    };
  }
  return {
    title: 'Oscilação ou intermitência',
    explain: 'O ponto alterna entre responder e falhar em pouco tempo. Costuma ser link instável.',
    causes: [
      'Instabilidade no link ou na rota da operadora',
      'Cabo, fibra, conector ou fonte com mau contato',
      'PPPoE reconectando várias vezes',
      'Proteção do firewall limitando conexões repetidas',
    ],
    actions: [
      'Confira cabos, conectores e a fonte do modem e do roteador',
      mk ? 'No MikroTik, procure quedas de interface e PPPoE em /log print' : 'Procure reconexões da WAN no log do roteador',
      'Informe à operadora os horários registrados em Incidentes',
    ],
  };
}
