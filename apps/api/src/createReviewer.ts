import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { createReviewer } from './accounts.js';
import { prisma } from './db.js';

dotenv.config({ path: resolve(fileURLToPath(new URL('../../../', import.meta.url)), '.env') });

try {
  const username = process.argv[2];
  if (!username) throw new Error('Nhập tên đăng nhập sau lệnh npm run auth:create-reviewer --');
  const password = randomBytes(18).toString('base64url');
  const reviewer = await createReviewer(prisma, username, password);
  console.log('Tên đăng nhập: ' + reviewer.username);
  console.log('Mật khẩu cấp một lần: ' + password);
} catch (error) {
  const code = (error as { code?: string } | null)?.code;
  console.error(code === 'P2002' ? 'Tên đăng nhập đã tồn tại.' : 'Không tạo được tài khoản. Kiểm tra tên và chạy npm run setup nếu chưa cập nhật cơ sở dữ liệu.');
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
