import postgres from 'postgres';
import { SCHEMA } from './schema';

export const TZ = process.env.APP_TIMEZONE || 'America/Sao_Paulo';

type Sql = postgres.Sql;

// Reaproveita a conexão entre chamadas da mesma instância (e no "next dev").
const store = globalThis as unknown as { npSql?: Sql; npReady?: Promise<void> };

function connect(): Sql {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) throw new Error('DATABASE_URL não configurada.');
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
  return postgres(url, {
    prepare: false, // exigido pelo "transaction pooler" do Supabase/Neon
    max: local ? 1 : 5,
    idle_timeout: 90, // reabrir a conexão custa caro quando o banco está longe
    connect_timeout: 10,
    ssl: local ? false : 'require',
    transform: { column: { from: postgres.toCamel } },
    onnotice: () => undefined,
  });
}

/** Aumente quando mudar lib/schema.ts ou precisar ajustar dados uma única vez. */
const SCHEMA_VERSION = 12; // 12: descrição dos pontos | 11: permissão das contas (np_users.role) | 10: tabela de atendimentos | 9: tipos Roteador/Câmera e ONT/Câmera | 8: refaz a 7 (colunas de tráfego), que foi marcada sem rodar num deploy parcial

/** Uma consulta só (o banco fica longe). Banco novo, sem np_meta ou sem a coluna value, dá erro e conta como versão 0. */
async function currentVersion(sql: Sql): Promise<number> {
  try {
    const [row] = await sql`select value from np_meta where key = 'schema'`;
    return Number(row?.value) || 0;
  } catch (e) {
    // 42P01 = tabela não existe, 42703 = coluna não existe
    if (['42P01', '42703'].includes((e as { code?: string }).code ?? '')) return 0;
    throw e;
  }
}

/** Cria ou atualiza as tabelas sozinho, no primeiro acesso depois de cada versão. */
async function ensureSchema(sql: Sql) {
  if ((await currentVersion(sql)) >= SCHEMA_VERSION) return;
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(728401)`;
    await tx.unsafe(SCHEMA);
    const [row] = await tx`select value from np_meta where key = 'schema'`;
    const from = Number(row?.value) || 0;
    // Padrões que mudaram (v4: limite de 150 para 200 ms; v5: de 3 para 2 falhas). Quem usava outro valor fica como está.
    if (from < 5) await tx`update np_targets set failure_limit = 2 where failure_limit = 3`;
    if (from < 4) await tx`update np_targets set latency_limit_ms = 200 where latency_limit_ms = 150`;
    await tx`insert into np_meta (key, value) values ('schema', ${String(SCHEMA_VERSION)})
      on conflict (key) do update set value = excluded.value, at = now()`;
  });
}

export async function db(): Promise<Sql> {
  const sql = (store.npSql ??= connect());
  store.npReady ??= ensureSchema(sql).catch((e) => {
    store.npReady = undefined;
    throw e;
  });
  await store.npReady;
  return sql;
}
