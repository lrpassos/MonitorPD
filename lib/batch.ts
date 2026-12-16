// Cadastro em lote: lê a lista colada pelo administrador (usado na tela e no servidor).
//
// Uma linha por ponto, em qualquer destes formatos:
//   Filial Centro; 200.10.20.30      (ou separado por TAB, colado do Excel)
//   200.10.20.30; Filial Centro
//   Filial Centro 200.10.20.30
//   200.10.20.30                      (o nome fica igual ao IP)
//   Loja; 45.226.10.1-20              (faixa: cria um ponto por IP, de .1 a .20)
// Linhas vazias ou começando com # são ignoradas.

export const BATCH_MAX = 50;

export interface BatchItem {
  /** Número da linha na lista, para mostrar onde está o problema. */
  line: number;
  name: string;
  host: string;
  error?: string;
}

const RANGE = /^(\d{1,3}\.\d{1,3}\.\d{1,3}\.)(\d{1,3})-(\d{1,3})$/;
const looksHost = (s: string) => /^[a-z0-9][a-z0-9.-]*$/i.test(s) && s.includes('.') && !s.endsWith('.');

/** Separa nome e endereço de uma linha. */
function split(text: string): { name: string; host: string } | null {
  let parts = text.split(/\t|;/).map((p) => p.trim()).filter(Boolean);
  if (parts.length === 1 && parts[0].includes(',')) parts = parts[0].split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length === 1) {
    // "Filial Centro 200.10.20.30" ou "200.10.20.30 Filial Centro"
    const words = parts[0].split(/\s+/);
    if (looksHost(words[words.length - 1]) || RANGE.test(words[words.length - 1])) return { host: words.pop()!, name: words.join(' ') };
    if (looksHost(words[0]) || RANGE.test(words[0])) return { host: words.shift()!, name: words.join(' ') };
    return null;
  }
  const i = parts.findIndex((p) => RANGE.test(p) || looksHost(p));
  if (i < 0) return null;
  return { host: parts[i], name: parts.filter((_, j) => j !== i).join(' ') };
}

export function parseBatch(text: string): BatchItem[] {
  const out: BatchItem[] = [];
  text.split(/\r?\n/).forEach((raw, idx) => {
    const t = raw.trim();
    if (!t || t.startsWith('#')) return;
    const line = idx + 1;
    const got = split(t);
    if (!got) return out.push({ line, name: t, host: '', error: 'Não achei o IP nesta linha.' });
    const name = got.name.slice(0, 80);
    const range = RANGE.exec(got.host);
    if (!range) return out.push({ line, name: name || got.host, host: got.host.toLowerCase() });
    const [, prefix, a, b] = range;
    const from = Number(a);
    const to = Number(b);
    if (from > to || to > 255) return out.push({ line, name: name || got.host, host: got.host, error: 'Faixa inválida (use, por exemplo, 45.226.10.1-20).' });
    for (let n = from; n <= to; n++) {
      const host = `${prefix}${n}`;
      out.push({ line, name: name ? `${name} ${host}`.slice(0, 80) : host, host });
    }
  });
  // O mesmo endereço duas vezes na lista: só o primeiro vale.
  const seen = new Set<string>();
  for (const it of out) {
    if (it.error || !it.host) continue;
    if (seen.has(it.host)) it.error = 'Repetido na lista.';
    seen.add(it.host);
  }
  return out;
}
