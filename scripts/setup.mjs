import { execSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { prismaProcessEnv } from './prisma-env.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function run(command) {
  console.log(`\n> ${command}`);
  execSync(command, { cwd: rootDir, env: commandEnv, stdio: 'inherit' });
}

const majorNode = Number.parseInt(process.versions.node.split('.')[0] ?? '0', 10);
if (majorNode < 22) {
  console.error(`[Setup] Cần Node.js >= 22. Phiên bản hiện tại: ${process.versions.node}`);
  process.exit(1);
}

const envPath = path.join(rootDir, '.env');
const envExamplePath = path.join(rootDir, '.env.example');
if (!fs.existsSync(envPath)) {
  fs.copyFileSync(envExamplePath, envPath);
  console.log('[Setup] Đã tạo tệp .env từ .env.example');
} else {
  console.log('[Setup] Đã có sẵn tệp .env, giữ nguyên cấu hình hiện tại.');
}

const storageDir = path.join(rootDir, 'storage', 'documents');
const envContent = fs.readFileSync(envPath, 'utf8');
if (!process.env.SAMPLE_DOCUMENT_KEY && !/^SAMPLE_DOCUMENT_KEY[ \t]*=[ \t]*[^\s#]/m.test(envContent)) {
  fs.appendFileSync(envPath, `\nSAMPLE_DOCUMENT_KEY=${randomBytes(32).toString('hex')}\n`);
}
fs.mkdirSync(storageDir, { recursive: true });
console.log('[Setup] Đã chuẩn bị thư mục lưu chứng từ cách ly: storage/documents');

const commandEnv = prismaProcessEnv(process.env, rootDir);
if (commandEnv !== process.env) {
  console.log('[Setup] Dùng thư mục tạm cục bộ storage/prisma-tmp cho Prisma.');
}

if (!fs.existsSync(path.join(rootDir, 'node_modules'))) {
  run('npm install');
}

run('npm --workspace=@stellar-p2p/shared run build');
run('npm run db:generate');
run('npm run db:push');

console.log('\n[Setup] Hoàn tất! Bạn có thể chạy các lệnh sau:');
console.log('  - npm run dev        (Chạy Web cổng 3000 & API cổng 3001)');
console.log('  - npm run db:studio  (Mở giao diện xem dữ liệu SQLite)');
console.log('  - npm test           (Chạy unit test)');
