// Build cho Vercel: chạy bằng "npm run build:vercel" (vercel.json gọi lệnh này).
// Gồm 3 việc:
//  1) Chép TikZJax (bộ vẽ hình TikZ chạy trong trình duyệt) vào public/tikzjax để CDN của Vercel phục vụ.
//  2) vite build  -> thư mục dist (giao diện).
//  3) Đóng gói server.ts thành server-dist/app.mjs.
import { cpSync, rmSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const goc = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(goc);

// 1) TikZJax
const nguon = path.join(goc, 'node_modules/@rod2ik/tikzjax/dist');
if (!existsSync(nguon)) throw new Error('Không thấy node_modules/@rod2ik/tikzjax/dist - hãy chạy npm install trước.');
const dich = path.join(goc, 'public/tikzjax');
rmSync(dich, { recursive: true, force: true });
cpSync(nguon, dich, { recursive: true });
console.log('[build:vercel] đã chép TikZJax vào public/tikzjax');

// 2) Giao diện
execSync('npx vite build', { stdio: 'inherit' });

// 3) Máy chủ -> server-dist/app.mjs (api/index.js là tệp nhỏ có sẵn trong repo, chỉ nạp tệp này)
rmSync(path.join(goc, 'server-dist'), { recursive: true, force: true });
await build({
  entryPoints: [path.join(goc, 'server.ts')],
  outfile: path.join(goc, 'server-dist/app.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  packages: 'external', // thư viện npm để nguyên, Vercel cài từ package.json
  sourcemap: false,
  logLevel: 'info',
  external: ['vite'], // vite chỉ dùng khi chạy dev, trên Vercel không bao giờ gọi tới
});
console.log('[build:vercel] đã tạo server-dist/app.mjs');
