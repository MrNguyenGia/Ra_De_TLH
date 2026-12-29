// Cổng vào của Vercel Function. Toàn bộ /api/* (xem vercel.json) đi qua tệp này.
// server-dist/app.mjs do "npm run build:vercel" tạo ra từ server.ts (không commit lên GitHub).
import { buildApp } from '../server-dist/app.mjs';

let appPromise = null;

export default async function handler(req, res) {
  appPromise ??= buildApp();
  const app = await appPromise;
  return app(req, res);
}
