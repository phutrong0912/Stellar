import { createHash, randomBytes, scrypt as deriveKey, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { Router, type Request, type Response } from 'express';
import type { PrismaClient } from '@prisma/client';
import { publicAccountRoles, type Account, type AccountRole } from '@stellar-p2p/shared';
import { z } from 'zod';
import { endpoint, fail } from './sampleRouteSupport.js';

const scrypt = promisify(deriveKey);
const cookieName = 'stellar_session';
const sessionLifetimeMs = 12 * 60 * 60 * 1000;
const cookieOptions = { httpOnly: true, sameSite: 'strict' as const, path: '/' };
const rateWindowMs = 15 * 60 * 1000;
const username = z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9._-]{2,31}$/);
const password = z.string().min(10).max(128);
const registration = z.object({ username, password, role: z.enum(publicAccountRoles) }).strict();
const login = z.object({ username, password: z.string().min(1).max(128) }).strict();
const unknownPasswordHash = '0'.repeat(32) + ':' + '0'.repeat(128);

function digest(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

async function hashPassword(value: string, salt = randomBytes(16).toString('hex')) {
  const key = await scrypt(value, salt, 64) as Buffer;
  return salt + ':' + key.toString('hex');
}

async function passwordMatches(value: string, stored: string) {
  const salt = stored.split(':')[0];
  const computed = await hashPassword(value, salt);
  return timingSafeEqual(Buffer.from(stored), Buffer.from(computed));
}

function sessionHash(req: Request) {
  const cookies = req.get('Cookie')?.split(';') ?? [];
  const token = cookies.map((cookie) => cookie.trim()).find((cookie) => cookie.startsWith(cookieName + '='))
    ?.slice(cookieName.length + 1);
  return token && /^[0-9a-f]{64}$/.test(token) ? digest(token) : null;
}

function publicAccount(record: { id: string; username: string; role: string; riskManager: boolean; walletAddress: string | null }): Account {
  const role = record.role === 'REVIEWER' && record.riskManager ? 'RISK_MANAGER' : record.role as AccountRole;
  return { id: record.id, username: record.username, role, walletAddress: record.walletAddress };
}

export async function requireAccount(db: PrismaClient, req: Request, ...roles: AccountRole[]) {
  const tokenHash = sessionHash(req);
  if (!tokenHash) return fail(401, 'Hãy đăng nhập để tiếp tục.');
  const session = await db.accountSession.findFirst({
    where: { tokenHash, expiresAt: { gt: new Date() } },
    include: { account: true },
  });
  if (!session) return fail(401, 'Phiên đã hết hạn. Hãy đăng nhập lại.');
  const account = publicAccount(session.account);
  if (roles.length > 0 && !roles.includes(account.role)) return fail(403, 'Tài khoản này không có quyền thực hiện thao tác.');
  return account;
}

export async function createReviewer(db: PrismaClient, name: string, secret: string, role: 'REVIEWER' | 'RISK_MANAGER' = 'REVIEWER') {
  return db.account.create({
    data: {
      username: username.parse(name),
      passwordHash: await hashPassword(password.parse(secret)),
      role: 'REVIEWER',
      riskManager: role === 'RISK_MANAGER',
    },
    select: { id: true, username: true },
  }).then((account) => ({ ...account, role }));
}

export function accountRouter(db: PrismaClient) {
  const router = Router();
  let windowEndsAt = 0;
  const attempts = new Map<string, number>();

  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  function limitAttempts(req: Request) {
    if (Date.now() >= windowEndsAt) {
      attempts.clear();
      windowEndsAt = Date.now() + rateWindowMs;
    }
    const key = req.ip ?? 'loopback';
    const count = attempts.get(key) ?? 0;
    if (count >= 30) fail(429, 'Có quá nhiều lần thử. Hãy thử lại sau.');
    attempts.set(key, count + 1);
  }

  async function establishSession(req: Request, res: Response, account: Account, status = 200) {
    const token = randomBytes(32).toString('hex');
    const prior = sessionHash(req);
    const now = new Date();
    await db.$transaction([
      db.accountSession.deleteMany({ where: { OR: [
        { expiresAt: { lte: now } }, ...(prior ? [{ tokenHash: prior }] : []),
      ] } }),
      db.accountSession.create({
        data: { accountId: account.id, tokenHash: digest(token), expiresAt: new Date(now.getTime() + sessionLifetimeMs) },
      }),
    ]);
    res.cookie(cookieName, token, { ...cookieOptions, secure: req.secure, maxAge: sessionLifetimeMs });
    res.status(status).json(account);
  }

  router.post('/register', endpoint(async (req, res) => {
    limitAttempts(req);
    const input = registration.parse(req.body);
    const passwordHash = await hashPassword(input.password);
    const record = await db.account.create({
      data: { username: input.username, role: input.role, passwordHash },
    }).catch((error: unknown) => {
      if ((error as { code?: string } | null)?.code === 'P2002') fail(409, 'Tên đăng nhập này đã được sử dụng.');
      throw error;
    });
    await establishSession(req, res, publicAccount(record), 201);
  }));

  router.post('/login', endpoint(async (req, res) => {
    limitAttempts(req);
    const input = login.parse(req.body);
    const record = await db.account.findUnique({ where: { username: input.username } });
    const valid = await passwordMatches(input.password, record?.passwordHash ?? unknownPasswordHash);
    if (!record || !valid) return fail(401, 'Tên đăng nhập hoặc mật khẩu chưa đúng.');
    await establishSession(req, res, publicAccount(record));
  }));

  router.get('/me', endpoint(async (req, res) => {
    res.json(await requireAccount(db, req));
  }));

  router.post('/logout', endpoint(async (req, res) => {
    const tokenHash = sessionHash(req);
    if (tokenHash) await db.accountSession.deleteMany({ where: { tokenHash } });
    res.clearCookie(cookieName, { ...cookieOptions, secure: req.secure });
    res.json({ ok: true });
  }));

  return router;
}
