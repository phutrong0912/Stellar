import { PrismaClient } from '@prisma/client';

export const prisma = new PrismaClient();

export async function checkDatabaseReady(client: PrismaClient = prisma): Promise<{
  ok: boolean;
  error?: string;
}> {
  try {
    await client.$queryRaw`SELECT 1`;
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Database connection failed',
    };
  }
}
