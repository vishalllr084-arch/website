import express, { type NextFunction, type Request, type Response } from 'express';
import { ai } from './ai.js';
import { HttpError, toHttpError } from './errors.ts';
import { requireAppHeader } from './sessions.ts';

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

/** Without accounts, the AI features are for the person at this computer only. */
export function onlyThisComputer(req: Request, _res: Response, next: NextFunction) {
  if (!LOCAL.test(req.headers.host ?? '')) throw new HttpError(403, 'AI features are available on this computer only.');
  next();
}

/** The AI features alone, for "npm run dev", where data is kept in the browser and no server runs. */
export function createAiApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(requireAppHeader, onlyThisComputer, express.json({ limit: '5mb' }), ai);
  app.use(() => { throw new HttpError(404, 'Not found.'); });
  app.use((e: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) { next(e); return; }
    const known = toHttpError(e);
    res.status(known?.status ?? 500).json({ error: known?.message ?? 'The request could not be completed.' });
  });
  return app;
}
