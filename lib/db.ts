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
    idle_timeout: 20,
    connect_timeout: 10,
    ssl: local ? false : 'require',
    transform: { column: { from: postgres.toCamel } },
    onnotice: () => undefined,
  });
}

/** Cria ou atualiza as tabelas sozinho. Confere pela tabela mais nova do esquema. */
async function ensureSchema(sql: Sql) {
  const [row] = await sql`select to_regclass('public.np_push') is not null as ok`;
  if (row.ok) return;
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(728401)`;
    await tx.unsafe(SCHEMA);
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
