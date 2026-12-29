import type { Server } from 'node:http';
import { createApp } from './app.ts';
import { newSetupCode } from './authRoutes.ts';
import { config } from './config.ts';
import { openDb } from './db.ts';
import { isSetUp } from './sessions.ts';

/** Opens the database and starts the API. Returns the code for the first start, or '' when TestDeck is set up already. */
export async function startServer() {
  const db = await openDb({ url: config.databaseUrl, dir: config.dataDir });
  const code = newSetupCode();
  const app = createApp(db, { secureCookie: config.secureCookie, setupCode: code });
  const server = await new Promise<Server>((resolve, reject) => {
    const s = app.listen(config.port, config.host, (e?: Error) => (e ? reject(e) : resolve(s)));
  }).catch(async (e: Error & { code?: string }) => {
    await db.close();
    throw e.code === 'EADDRINUSE' ? new Error(`Port ${config.port} is in use. Is the TestDeck server already running in another window?`) : e;
  });
  const stop = () => {
    server.close();
    server.closeAllConnections();
    void db.close().finally(() => process.exit(0));
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  console.log(`TestDeck server: http://${config.host}:${config.port}/api\nDatabase: ${db.kind}`);
  const local = ['127.0.0.1', 'localhost', '::1'].includes(config.host);
  if (!local && !config.secureCookie) console.warn('WARNING: other computers can reach this server without HTTPS, so passwords can be read on the network. Put it behind HTTPS and set COOKIE_SECURE=on.');
  return { setupCode: await isSetUp(db) ? '' : code };
}

if (import.meta.main) {
  try {
    const { setupCode } = await startServer();
    if (setupCode) console.log(`\nFirst start. Setup code: ${setupCode}`);
  } catch (e) {
    console.error(`\n${(e as Error).message}\n`);
    process.exit(1);
  }
}
