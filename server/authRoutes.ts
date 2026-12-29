import express, { type Request, type Response } from 'express';
import { randomInt, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { mayGiveRole } from '../src/utils/access.js';
import type { Db, Sql } from './db.ts';
import { HttpError } from './errors.ts';
import { emptyData, prepare } from './importData.ts';
import { checkNewPassword, hashPassword, temporaryPassword, verifyPassword } from './passwords.ts';
import { clearCookie, findSession, isSetUp, requireSession, sessionOf, startSession } from './sessions.ts';
import { loadAccess, replaceAll, requirePermission } from './store.ts';
import { readBody } from './validate.ts';

/** First start, sign-in, passwords and sessions. */

const DAY = 24 * 60 * 60 * 1000;
const TEMPORARY_DAYS = 7;
const FREE_TRIES = 5;

const email = z.string().trim().pipe(z.email('Enter a valid email address.').max(254));
const text = (message: string) => z.string(message).trim().min(1, message).max(200);
const password = z.string('Enter a password.').min(1, 'Enter a password.').max(500);
const SignIn = z.object({ email: z.string().trim().max(254), password });
const Setup = z.object({ name: text('Enter your name.'), email, password, userId: z.string().max(100).nullish(), data: z.unknown() });
const NewPassword = z.object({ current: password, next: password });

const describe = (req: Request) => String(req.headers['user-agent'] ?? '').slice(0, 300);
const record = (sql: Sql, req: Request, type: string, { userId = null, by = null, address = '' }: { userId?: string | null; by?: string | null; address?: string }) =>
  sql.query('INSERT INTO security_events (type, user_id, by_user_id, email, user_agent) VALUES ($1, $2, $3, $4, $5)', [type, userId, by, address.slice(0, 254), describe(req)]);

/** Shown in the terminal at the first start, so only someone at this computer can create the first admin. */
export const newSetupCode = () => String(randomInt(100_000_000)).padStart(8, '0').replace(/(....)/, '$1-');

interface Options { secureCookie: boolean; setupCode: string }

export function authRoutes(db: Db, { secureCookie, setupCode }: Options) {
  const router = express.Router();
  const small = express.json({ limit: '10kb' });
  let wrongCodes = 0;

  router.get('/session', async (req, res) => {
    if (!await isSetUp(db)) { res.json({ state: 'setup' }); return; }
    const session = await findSession(db, req, true);
    res.json(session ? { state: session.must_change ? 'change-password' : 'ready', userId: session.user_id } : { state: 'signed-out' });
  });

  // The code is checked before the body is read, because the body can be a complete backup.
  router.post('/setup', async (req: Request, _res: Response, next) => {
    if (await isSetUp(db)) throw new HttpError(409, 'TestDeck is already set up. Sign in instead.', 'set-up');
    const given = Buffer.from(String(req.headers['x-setup-code'] ?? '').replace(/\D/g, ''));
    const right = Buffer.from(setupCode.replace(/\D/g, ''));
    if (wrongCodes >= 20) throw new HttpError(429, 'Too many wrong setup codes. Restart the TestDeck server to get a new one.');
    if (given.length !== right.length || !timingSafeEqual(given, right)) {
      wrongCodes += 1;
      throw new HttpError(403, 'This setup code is not right. It is shown in the window where the TestDeck server runs.', 'setup-code');
    }
    next();
  }, express.json({ limit: '400mb' }), async (req, res) => {
    const input = readBody(Setup, req.body);
    checkNewPassword(input.password, input);
    const { data, notes } = input.data ? prepare(input.data) : { data: emptyData(), notes: [] };
    const hash = await hashPassword(input.password);
    await db.tx(async (sql) => {
      const [state] = await sql.query<{ set_up_at: Date | null }>('SELECT set_up_at FROM app_state FOR UPDATE');
      if (state?.set_up_at) throw new HttpError(409, 'TestDeck is already set up. Sign in instead.', 'set-up');
      const userId = await replaceAll(sql, data, { id: input.userId ?? undefined, name: input.name, email: input.email });
      await sql.query('INSERT INTO credentials (user_id, password_hash) VALUES ($1, $2)', [userId, hash]);
      await sql.query('UPDATE app_state SET set_up_at = now()');
      await record(sql, req, 'set-up', { userId, by: userId, address: input.email });
      await startSession(sql, req, res, userId, secureCookie);
    });
    res.status(201).json({ notes });
  });

  router.post('/session', small, async (req, res) => {
    const input = readBody(SignIn, req.body);
    const [account] = await db.query<{ id: string; status: string; password_hash: string; failed_count: number; locked_until: Date | null; expires_at: Date | null }>(
      'SELECT u.id, u.status, c.password_hash, c.failed_count, c.locked_until, c.expires_at FROM users u JOIN credentials c ON c.user_id = u.id WHERE u.email = lower($1)', [input.email]);
    if (account?.locked_until && account.locked_until.getTime() > Date.now()) {
      const minutes = Math.ceil((account.locked_until.getTime() - Date.now()) / 60_000);
      throw new HttpError(429, `Too many wrong passwords. Try again in ${minutes === 1 ? 'a minute' : `${minutes} minutes`}, or ask an admin for a new password.`);
    }
    const right = await verifyPassword(input.password, account?.password_hash);
    if (!account || !right || account.status !== 'Active') {
      if (account && !right) {
        // From the fifth wrong password on, each one doubles the wait, up to 15 minutes.
        await db.query(`UPDATE credentials SET failed_count = failed_count + 1,
          locked_until = CASE WHEN failed_count + 1 >= $2 THEN now() + LEAST(30 * power(2, LEAST(failed_count + 1 - $2, 10)), 900) * interval '1 second' END WHERE user_id = $1`, [account.id, FREE_TRIES]);
      }
      await record(db, req, 'sign-in-failed', { userId: account?.id ?? null, address: input.email });
      throw new HttpError(401, 'The email address or the password is not right.', 'wrong-password');
    }
    if (account.expires_at && account.expires_at.getTime() < Date.now()) throw new HttpError(401, 'This temporary password has expired. Ask an admin for a new one.', 'wrong-password');
    await db.tx(async (sql) => {
      await sql.query('UPDATE credentials SET failed_count = 0, locked_until = NULL WHERE user_id = $1', [account.id]);
      await record(sql, req, 'signed-in', { userId: account.id, address: input.email });
      await startSession(sql, req, res, account.id, secureCookie);
    });
    res.json({ ok: true });
  });

  router.delete('/session', async (req, res) => {
    const session = await findSession(db, req, false);
    if (session) {
      await db.query('DELETE FROM sessions WHERE id = $1', [session.id]);
      await record(db, req, 'signed-out', { userId: session.user_id });
    }
    clearCookie(res, secureCookie);
    res.status(204).end();
  });

  router.post('/password', requireSession(db, { allowTemporary: true }), small, async (req, res) => {
    const input = readBody(NewPassword, req.body);
    const session = sessionOf(res);
    const { user } = await loadAccess(db, session.user_id);
    const [stored] = await db.query<{ password_hash: string }>('SELECT password_hash FROM credentials WHERE user_id = $1', [session.user_id]);
    if (!await verifyPassword(input.current, stored?.password_hash)) throw new HttpError(400, 'Your current password is not right.', 'wrong-password');
    if (input.current === input.next) throw new HttpError(400, 'Choose a password you have not used here before.');
    checkNewPassword(input.next, { name: String(user.name), email: String(user.email) });
    const hash = await hashPassword(input.next);
    await db.tx(async (sql) => {
      await sql.query('UPDATE credentials SET password_hash = $2, must_change = false, expires_at = NULL, failed_count = 0, locked_until = NULL, updated_at = now() WHERE user_id = $1', [session.user_id, hash]);
      await sql.query('DELETE FROM sessions WHERE user_id = $1 AND id <> $2', [session.user_id, session.id]);
      await record(sql, req, 'password-changed', { userId: session.user_id, by: session.user_id });
    });
    res.json({ ok: true });
  });

  router.get('/sessions', requireSession(db), async (_req, res) => {
    const session = sessionOf(res);
    const rows = await db.query<{ id: string }>('SELECT id, user_agent AS "userAgent", created_at AS "createdAt", last_seen_at AS "lastSeenAt" FROM sessions WHERE user_id = $1 AND expires_at > now() AND last_seen_at > $2 ORDER BY last_seen_at DESC', [session.user_id, new Date(Date.now() - DAY)]);
    res.json(rows.map((r) => ({ ...r, current: r.id === session.id })));
  });

  router.delete('/sessions', requireSession(db), async (req, res) => {
    const session = sessionOf(res);
    await db.query('DELETE FROM sessions WHERE user_id = $1 AND id <> $2', [session.user_id, session.id]);
    await record(db, req, 'signed-out-elsewhere', { userId: session.user_id, by: session.user_id });
    res.status(204).end();
  });

  /** Who can sign in. For the people who manage users. */
  router.get('/accounts', requireSession(db), async (_req, res) => {
    requirePermission(await loadAccess(db, sessionOf(res).user_id), 'users.manage');
    res.json(await db.query(`SELECT c.user_id AS "userId", c.must_change AS "temporary", (c.expires_at < now()) IS TRUE AS "expired",
      (SELECT max(at) FROM security_events e WHERE e.user_id = c.user_id AND e.type IN ('signed-in', 'set-up')) AS "lastSignIn" FROM credentials c`));
  });

  /** A new temporary password. It is shown once and never stored in a readable form. */
  router.post('/accounts/:id/password', requireSession(db), async (req, res) => {
    const session = sessionOf(res);
    const access = await loadAccess(db, session.user_id);
    requirePermission(access, 'users.manage');
    const [found] = await db.query<{ email: string; role: string; status: string }>('SELECT email, role, status FROM users WHERE id = $1', [String(req.params.id)]);
    if (!found) throw new HttpError(404, 'This person no longer exists.');
    if (!mayGiveRole(access.roles, access.user, found.role)) throw new HttpError(403, 'This person may do more than you, so only an admin can give them a password.');
    if (req.params.id === session.user_id) throw new HttpError(400, 'Change your own password under Settings.');
    if (found.status !== 'Active') throw new HttpError(400, 'This account is not active. Activate it first.');
    const temporary = temporaryPassword();
    const hash = await hashPassword(temporary);
    await db.tx(async (sql) => {
      await sql.query(`INSERT INTO credentials (user_id, password_hash, must_change, expires_at) VALUES ($1, $2, true, $3)
        ON CONFLICT (user_id) DO UPDATE SET password_hash = $2, must_change = true, expires_at = $3, failed_count = 0, locked_until = NULL, updated_at = now()`, [req.params.id, hash, new Date(Date.now() + TEMPORARY_DAYS * DAY)]);
      await sql.query('DELETE FROM sessions WHERE user_id = $1', [req.params.id]);
      await record(sql, req, 'password-reset', { userId: String(req.params.id), by: session.user_id });
    });
    res.set('Cache-Control', 'no-store').json({ password: temporary, days: TEMPORARY_DAYS });
  });

  router.get('/security-events', requireSession(db), async (_req, res) => {
    requirePermission(await loadAccess(db, sessionOf(res).user_id), 'users.manage');
    res.json(await db.query('SELECT id::text, at, type, user_id AS "userId", by_user_id AS "byUserId", email, user_agent AS "userAgent" FROM security_events ORDER BY at DESC, id DESC LIMIT 1000'));
  });

  return router;
}
