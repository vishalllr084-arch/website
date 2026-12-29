import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { ai } from './ai.js';
import { onlyThisComputer } from './aiOnly.ts';
import { authRoutes } from './authRoutes.ts';
import type { Db } from './db.ts';
import { HttpError, toHttpError } from './errors.ts';
import { emptyData, prepare } from './importData.ts';
import { isCollection, type Op, type Row } from './schema.ts';
import { findSession, isSetUp, requireAppHeader, requireSession, sessionOf } from './sessions.ts';
import { commit, currentChange, listRecords, loadAccess, readAll, replaceAll, requirePermission, snapshot } from './store.ts';
import { readOps } from './validate.ts';

export interface AppOptions { secureCookie?: boolean; setupCode: string }

export function createApp(db: Db, { secureCookie = false, setupCode }: AppOptions) {
  const app = express();
  const api = express.Router();
  app.use(helmet());
  app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); }, requireAppHeader, api);

  api.get('/health', async (_req, res) => { await db.query('SELECT 1'); res.json({ ok: true }); });
  api.use(authRoutes(db, { secureCookie, setupCode }));

  // People who keep their data in the browser use the AI features without an account. That ends once the server is set up.
  api.use('/ai', async (req, res, next) => {
    if (!await isSetUp(db)) {
      onlyThisComputer(req, res, next);
      return;
    }
    const session = await findSession(db, req, true);
    if (!session || session.must_change) throw new HttpError(401, 'Sign in to use the AI features.', 'signed-out');
    requirePermission(await loadAccess(db, session.user_id), 'cases.edit');
    next();
  }, express.json({ limit: '5mb' }), ai);

  // Asked every few seconds by open pages, so it does not keep a session alive.
  api.get('/change', requireSession(db, { touch: false }), async (_req, res) => { res.json({ change: await currentChange(db) }); });

  api.use(requireSession(db));
  const me = (res: Response) => sessionOf(res).user_id;
  const adminOnly = async (_req: Request, res: Response, next: NextFunction) => {
    if ((await loadAccess(db, me(res))).user.role !== 'Admin') throw new HttpError(403, 'Only an admin can do this.');
    next();
  };

  api.get('/data', async (_req, res) => { res.json(await snapshot(db, me(res))); });
  const body = express.json({ limit: '100mb' }); // attachments travel inside the JSON
  api.post('/batch', body, async (req, res) => { res.json(await commit(db, me(res), readOps(req.body))); });

  /* ---------- Everything at once ---------- */

  const replaceWith = async (res: Response, data: ReturnType<typeof emptyData>, detail: string) => {
    await db.tx(async (sql) => {
      const { user } = await loadAccess(sql, me(res));
      const userId = await replaceAll(sql, data, { name: String(user.name), email: String(user.email) });
      await sql.query("INSERT INTO security_events (type, user_id, by_user_id, email) VALUES ($1, $2, $2, $3)", [detail, userId, String(user.email)]);
    });
  };
  api.get('/backup', adminOnly, async (_req, res) => { res.json(await readAll(db)); });
  api.put('/backup', adminOnly, express.json({ limit: '400mb' }), async (req, res) => {
    const { data, notes } = prepare(req.body);
    await replaceWith(res, data, 'data-restored');
    res.json({ notes });
  });
  api.post('/reset', adminOnly, async (_req, res) => { await replaceWith(res, emptyData(), 'data-deleted'); res.json({ ok: true }); });

  /* ---------- One record at a time, for other programs ---------- */

  const collectionOf = (req: Request) => {
    if (!isCollection(req.params.collection)) throw new HttpError(404, 'Not found.');
    return req.params.collection;
  };
  const save = (res: Response, op: Op) => commit(db, me(res), readOps({ ops: [op] }));
  api.get('/:collection', async (req, res) => {
    const collection = collectionOf(req);
    res.json((await listRecords(db, await loadAccess(db, me(res)), collection)).map((r) => r.data));
  });
  api.get('/:collection/:id', async (req, res) => {
    const collection = collectionOf(req);
    const found = (await listRecords(db, await loadAccess(db, me(res)), collection)).find((r) => r.data.id === req.params.id);
    if (!found) throw new HttpError(404, 'Not found.');
    res.set('ETag', `"${found.rev}"`).json(found.data);
  });
  api.post('/:collection', body, async (req, res) => {
    const record = req.body as Row;
    await save(res, { type: 'create', collection: collectionOf(req), id: record?.id, record });
    res.status(201).json(record);
  });
  api.put('/:collection/:id', body, async (req, res) => {
    const id = String(req.params.id);
    const record = { ...(req.body as Row), id };
    const rev = Number(String(req.headers['if-match'] ?? '').replaceAll('"', '')) || undefined;
    await save(res, { type: 'update', collection: collectionOf(req), id, record, rev });
    res.json(record);
  });
  api.delete('/:collection/:id', async (req, res) => {
    await save(res, { type: 'remove', collection: collectionOf(req), id: String(req.params.id) });
    res.status(204).end();
  });

  app.use(() => { throw new HttpError(404, 'Not found.'); });
  app.use((e: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) { next(e); return; }
    const known = toHttpError(e);
    if (!known) console.error(e);
    res.status(known?.status ?? 500).json({ error: known?.message ?? 'The server could not complete the request.', code: known?.code || undefined });
  });
  return app;
}
