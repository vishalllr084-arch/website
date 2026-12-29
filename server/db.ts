import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/**
 * The database is PostgreSQL either way: a PostgreSQL server when there is a DATABASE_URL, otherwise
 * PGlite, which is PostgreSQL built into this process. Both run the same SQL. Values are always
 * passed as parameters, never written into the SQL text.
 */
export interface Sql { query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]> }
export interface Db extends Sql {
  kind: string;
  /** Saves everything `work` does, or nothing. */
  tx<T>(work: (sql: Sql) => Promise<T>): Promise<T>;
  /** Several statements at once, without parameters. */
  run(text: string): Promise<void>;
  close(): Promise<void>;
}

async function connectServer(url: string): Promise<Db> {
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({ connectionString: url, max: 10 });
  pool.on('error', (e) => console.error('Database connection lost:', e.message)); // the pool opens a new one
  return {
    kind: 'PostgreSQL server',
    query: async <T>(text: string, params?: unknown[]) => (await pool.query(text, params)).rows as T[],
    run: async (text) => { await pool.query(text); },
    async tx(work) {
      const client = await pool.connect();
      let broken: Error | undefined;
      try {
        await client.query('BEGIN');
        const result = await work({ query: async <T>(text: string, params?: unknown[]) => (await client.query(text, params)).rows as T[] });
        await client.query('COMMIT');
        return result;
      } catch (e) {
        await client.query('ROLLBACK').catch((x: Error) => { broken = x; });
        throw e;
      } finally {
        client.release(broken);
      }
    },
    close: () => pool.end(),
  };
}

/** Two processes writing to the same folder would damage it. */
function lock(dir: string): () => void {
  const file = `${dir}.lock`;
  if (existsSync(file)) {
    const pid = Number(readFileSync(file, 'utf8'));
    let running = false;
    try { process.kill(pid, 0); running = pid !== process.pid; } catch (e) { running = (e as { code?: string }).code === 'EPERM'; }
    if (running) throw new Error(`The database is already open in another TestDeck window (process ${pid}). Close that one first.\nIf there is none, delete ${file}`);
  }
  writeFileSync(file, String(process.pid));
  return () => rmSync(file, { force: true });
}

async function openBuiltIn(dir?: string): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite');
  let unlock = () => {};
  if (dir) {
    mkdirSync(path.dirname(dir), { recursive: true });
    unlock = lock(dir);
  }
  const db = await PGlite.create(dir ? { dataDir: dir } : {});
  return {
    kind: dir ? `built-in PostgreSQL in ${dir}` : 'built-in PostgreSQL in memory',
    query: async <T>(text: string, params?: unknown[]) => (await db.query<T>(text, params)).rows,
    run: async (text) => { await db.exec(text); },
    tx: (work) => db.transaction((t) => work({ query: async <T>(text: string, params?: unknown[]) => (await t.query<T>(text, params)).rows })),
    async close() { await db.close(); unlock(); },
  };
}

/** Runs the files in migrations/ that this database has not had yet, in order, each in one transaction. */
export async function migrate(db: Db) {
  await db.run('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
  const done = new Set((await db.query<{ name: string }>('SELECT name FROM schema_migrations')).map((r) => r.name));
  const dir = path.join(import.meta.dirname, 'migrations');
  for (const name of readdirSync(dir).filter((f) => f.endsWith('.sql') && !done.has(f)).sort()) {
    // The names are our own file names, so nothing from outside reaches this text.
    await db.run(`BEGIN;\n${readFileSync(path.join(dir, name), 'utf8')}\nINSERT INTO schema_migrations (name) VALUES ('${name}');\nCOMMIT;`);
  }
}

/** Without a url and a folder the database is in memory, for tests. */
export async function openDb({ url = '', dir }: { url?: string; dir?: string }): Promise<Db> {
  const db = url ? await connectServer(url) : await openBuiltIn(dir);
  try {
    await migrate(db);
  } catch (e) {
    await db.close();
    throw e;
  }
  return db;
}
