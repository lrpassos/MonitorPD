import { handle, HttpError, readBody } from '@/lib/api';
import { BATCH_MAX } from '@/lib/batch';
import { db } from '@/lib/db';
import { createTarget, parseInput } from '@/lib/targets';
import { requireAdmin } from '@/lib/users';

export const maxDuration = 60;

interface Result { line: number; name: string; host: string; ok: boolean; error?: string }

/**
 * Cadastro em lote (só o administrador): { items: [{ line, name, host }], ...ajustes comuns }.
 * Cadastra os que estão certos e devolve, linha a linha, o que deu problema.
 * A primeira verificação de cada um sai na próxima rodada automática (até 1 minuto).
 */
export const POST = (req: Request) =>
  handle(async () => {
    await requireAdmin();
    const { items, ...common } = await readBody(req);
    if (!Array.isArray(items) || !items.length) throw new HttpError(400, 'A lista está vazia.');
    if (items.length > BATCH_MAX) throw new HttpError(400, `No máximo ${BATCH_MAX} pontos por vez.`);

    const sql = await db();
    const taken = new Set((await sql<{ host: string }[]>`select lower(host) as host from np_targets`).map((r) => r.host));
    const results: Result[] = [];
    for (const raw of items as Record<string, unknown>[]) {
      const line = Number(raw.line) || 0;
      const name = String(raw.name ?? '');
      const host = String(raw.host ?? '');
      try {
        const input = await parseInput({ ...common, name, host, trafficIface: '' });
        if (taken.has(input.host.toLowerCase())) throw new HttpError(409, 'Este IP já está cadastrado.');
        await createTarget(input);
        taken.add(input.host.toLowerCase());
        results.push({ line, name: input.name, host: input.host, ok: true });
      } catch (e) {
        if (!(e instanceof HttpError)) throw e;
        results.push({ line, name, host, ok: false, error: e.message });
      }
    }
    return { results };
  });
