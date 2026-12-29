import { homedir } from 'node:os';
import path from 'node:path';

try { process.loadEnvFile(); } catch { /* there is no .env file */ }

const appData = process.platform === 'win32' && process.env.LOCALAPPDATA
  ? path.join(process.env.LOCALAPPDATA, 'TestDeck')
  : path.join(homedir(), '.testdeck');

export interface Config { port: number; host: string; databaseUrl: string; dataDir: string; secureCookie: boolean }

export const config: Config = {
  port: Number(process.env.PORT) || 4000,
  host: process.env.HOST || '127.0.0.1',
  /** Empty: the built-in PostgreSQL. */
  databaseUrl: process.env.DATABASE_URL || '',
  /** Outside the project, because folders synced by OneDrive or Dropbox can damage a live database. */
  dataDir: process.env.TESTDECK_DATA_DIR || path.join(appData, 'database'),
  secureCookie: process.env.COOKIE_SECURE === 'on',
};
