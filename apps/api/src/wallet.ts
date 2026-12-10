import { createHash, randomBytes } from 'node:crypto';
import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { Keypair, StrKey } from '@stellar/stellar-sdk';
import { z } from 'zod';
import { requireAccount } from './accounts.js';
import { endpoint, fail } from './sampleRouteSupport.js';

const addressInput = z.object({
  address: z.string().length(56).refine((address) => StrKey.isValidEd25519PublicKey(address)),
}).strict();
const confirmation = z.object({
  nonce: z.string().regex(/^[0-9a-f]{64}$/),
  signature: z.string().regex(/^[A-Za-z0-9+/]{86}==$/),
}).strict();

export function walletRouter(db: PrismaClient, origin: string) {
  const router = Router();

  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.post('/challenge', endpoint(async (req, res) => {
    const account = await requireAccount(db, req, 'BORROWER', 'LENDER');
    const { address } = addressInput.parse(req.body);
    if (account.walletAddress && account.walletAddress !== address) {
      return fail(409, 'Tài khoản đã liên kết một ví khác.');
    }
    const nonce = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
    const message = [
      'Stellar P2P - Xac minh dia chi vi, khong chuyen tien',
      'Ung dung: ' + origin,
      'Mang: Stellar Testnet',
      'Tai khoan: ' + account.id,
      'Dia chi: ' + address,
      'Het han: ' + expiresAt.toISOString(),
      'Ma xac minh: ' + nonce,
    ].join('\n');
    const challenge = { nonce, address, expiresAt, message };
    await db.walletChallenge.upsert({
      where: { accountId: account.id },
      create: { accountId: account.id, ...challenge },
      update: challenge,
    });
    res.json({ nonce, message });
  }));

  router.post('/verify', endpoint(async (req, res) => {
    const account = await requireAccount(db, req, 'BORROWER', 'LENDER');
    const { nonce, signature } = confirmation.parse(req.body);
    const challenge = await db.walletChallenge.findUnique({ where: { accountId: account.id } });
    if (!challenge || challenge.nonce !== nonce || challenge.expiresAt <= new Date()) {
      return fail(409, 'Yêu cầu xác minh đã hết hiệu lực. Hãy kết nối lại.');
    }
    const hash = createHash('sha256').update('Stellar Signed Message:\n').update(challenge.message).digest();
    const publicKey = Keypair.fromPublicKey(challenge.address);
    if (!publicKey.verify(hash, Buffer.from(signature, 'base64'))) {
      return fail(400, 'Chữ ký không khớp địa chỉ ví đã chọn.');
    }
    await db.$transaction(async (tx) => {
      const consumed = await tx.walletChallenge.deleteMany({
        where: { accountId: account.id, nonce, expiresAt: { gt: new Date() } },
      });
      if (consumed.count !== 1) return fail(409, 'Yêu cầu xác minh đã hết hiệu lực. Hãy kết nối lại.');
      const linked = await tx.account.updateMany({
        where: { id: account.id, OR: [{ walletAddress: null }, { walletAddress: challenge.address }] },
        data: { walletAddress: challenge.address },
      });
      if (linked.count !== 1) return fail(409, 'Tài khoản đã liên kết một ví khác.');
    }).catch((error: unknown) => {
      if ((error as { code?: string } | null)?.code === 'P2002') fail(409, 'Ví này đã được liên kết với một tài khoản khác.');
      throw error;
    });
    res.json({ walletAddress: challenge.address });
  }));

  return router;
}
