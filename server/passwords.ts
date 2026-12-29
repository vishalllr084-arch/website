import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { HttpError } from './errors.ts';

/** scrypt with the settings OWASP recommends. Each check needs 128 MB, so only a few run at once. */
const COST = { N: 2 ** 17, r: 8, p: 1 };
const MAX_RUNNING = 2;
const MAX_WAITING = 30;
let running = 0;
const waiting: (() => void)[] = [];

async function derive(password: string, salt: Buffer, { N, r, p } = COST): Promise<Buffer> {
  if (running >= MAX_RUNNING) {
    if (waiting.length >= MAX_WAITING) throw new HttpError(503, 'Too many people are signing in. Try again in a moment.');
    await new Promise<void>((resolve) => { waiting.push(resolve); });
  } else running += 1;
  try {
    return await new Promise((resolve, reject) => {
      scrypt(password.normalize('NFKC'), salt, 32, { N, r, p, maxmem: 256 * N * r }, (e, key) => (e ? reject(e) : resolve(key)));
    });
  } finally {
    const next = waiting.shift(); // hands its place to the next one
    if (next) next(); else running -= 1;
  }
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return ['scrypt', COST.N, COST.r, COST.p, salt.toString('base64'), key.toString('base64')].join('$');
}

// Compared when nobody has the email address, so the time taken does not tell which addresses exist.
const NOBODY = ['scrypt', COST.N, COST.r, COST.p, randomBytes(16).toString('base64'), randomBytes(32).toString('base64')].join('$');

export async function verifyPassword(password: string, stored = NOBODY) {
  const [, N, r, p, salt = '', key = ''] = stored.split('$');
  const expected = Buffer.from(key, 'base64');
  return timingSafeEqual(await derive(password, Buffer.from(salt, 'base64'), { N: Number(N), r: Number(r), p: Number(p) }), expected);
}

const COMMON = ['password', 'qwerty', 'testdeck', 'welcome', 'letmein', '12345678', 'admin'];

/** Length is what makes a password strong, so there are no rules about symbols. */
export function checkNewPassword(password: string, { name, email }: { name: string; email: string }) {
  if (password.length < 10) throw new HttpError(400, 'Use at least 10 characters.');
  if (password.length > 200) throw new HttpError(400, 'Use at most 200 characters.');
  const lower = password.toLowerCase();
  const own = [...name.toLowerCase().split(/\s+/), email.toLowerCase().split('@')[0] ?? ''].filter((w) => w.length > 3);
  // What is left after taking out easy words must still be hard to guess.
  const rest = [...COMMON, ...own].reduce((text, word) => text.replaceAll(word, ''), lower);
  if (rest.length < 6 || new Set(lower).size < 5) throw new HttpError(400, 'This password is too easy to guess. Avoid your name, common words and repeated characters.');
}

const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789'; // without letters that look alike
export const temporaryPassword = () => Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('')).join('-');

export const newToken = () => randomBytes(32).toString('base64url');
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
