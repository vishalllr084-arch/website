import type { CookieOptions, NextFunction, Request, Response } from 'express';
import type { Db, Sql } from './db.ts';
import { HttpError } from './errors.ts';
import { hashToken, newToken } from './passwords.ts';

const COOKIE = 'testdeck_session';
const HOUR = 60 * 60 * 1000;
const LONGEST = 14 * 24 * HOUR; // sign in again after two weeks
const IDLE = 24 * HOUR; // or after a day without use

export interface Session { id: string; user_id: string; must_change: boolean }

export const isSetUp = async (sql: Sql) => !!(await sql.query<{ set_up_at: Date | null }>('SELECT set_up_at FROM app_state'))[0]?.set_up_at;

function readCookie(req: Request) {
  const pair = (req.headers.cookie ?? '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`));
  return pair?.slice(COOKIE.length + 1) ?? '';
}
const cookieOptions = (secure: boolean): CookieOptions => ({ httpOnly: true, sameSite: 'strict', secure, path: '/' });

export async function startSession(sql: Sql, req: Request, res: Response, userId: string, secure: boolean) {
  const token = newToken();
  await sql.query('DELETE FROM sessions WHERE expires_at < now() OR last_seen_at < $1', [new Date(Date.now() - IDLE)]);
  await sql.query('INSERT INTO sessions (token_hash, id, user_id, user_agent, expires_at) VALUES ($1, $2, $3, $4, $5)', [hashToken(token), newToken().slice(0, 16), userId, String(req.headers['user-agent'] ?? '').slice(0, 300), new Date(Date.now() + LONGEST)]);
  res.cookie(COOKIE, token, { ...cookieOptions(secure), maxAge: LONGEST });
}

export function clearCookie(res: Response, secure: boolean) { res.clearCookie(COOKIE, cookieOptions(secure)); }

/** Who is asking, or null. touch: this is something a person did, so the session is in use. */
export async function findSession(sql: Sql, req: Request, touch: boolean): Promise<Session | null> {
  const token = readCookie(req);
  if (!token) return null;
  const [session] = await sql.query<Session & { last_seen_at: Date }>(
    `SELECT s.id, s.user_id, s.last_seen_at, c.must_change FROM sessions s JOIN users u ON u.id = s.user_id JOIN credentials c ON c.user_id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now() AND s.last_seen_at > $2 AND u.status = 'Active'`,
    [hashToken(token), new Date(Date.now() - IDLE)],
  );
  if (!session) return null;
  if (touch && Date.now() - session.last_seen_at.getTime() > 60_000) await sql.query('UPDATE sessions SET last_seen_at = now() WHERE id = $1', [session.id]);
  return session;
}

export const sessionOf = (res: Response) => res.locals.session as Session;

/** Lets only signed-in people through. A temporary password has to be changed first. */
export const requireSession = (db: Db, { touch = true, allowTemporary = false } = {}) => async (req: Request, res: Response, next: NextFunction) => {
  const session = await findSession(db, req, touch);
  if (!session) throw new HttpError(401, 'Your session has ended. Sign in again.', 'signed-out');
  if (session.must_change && !allowTemporary) throw new HttpError(403, 'Choose your own password first.', 'change-password');
  res.locals.session = session;
  next();
};

/** Another website can make a browser send requests here, but it cannot add this header to them. */
export function requireAppHeader(req: Request, _res: Response, next: NextFunction) {
  if (!['GET', 'HEAD'].includes(req.method) && req.headers['x-testdeck'] !== '1') throw new HttpError(403, 'The request did not come from TestDeck.');
  next();
}
