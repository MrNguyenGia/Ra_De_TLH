import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { docHanChotMs, taoMiddlewareHanChot, MA_HET_GIO } from './hanChotVercel.ts';

test('docHanChotMs: Vercel mặc định 280 giây, nơi khác tắt, biến RA_DE_HAN_CHOT_MS ưu tiên', () => {
  assert.equal(docHanChotMs({}), 0);
  assert.equal(docHanChotMs({ VERCEL: '1' }), 280_000);
  assert.equal(docHanChotMs({ VERCEL: '1', RA_DE_HAN_CHOT_MS: '1500' }), 1500);
  assert.equal(docHanChotMs({ RA_DE_HAN_CHOT_MS: '2000' }), 2000);
  assert.equal(docHanChotMs({ VERCEL: '1', RA_DE_HAN_CHOT_MS: 'abc' }), 280_000);
});

function chayMayChu(hanMs: number, xuLy: (res: http.ServerResponse & { status?: unknown }) => void) {
  const mw = taoMiddlewareHanChot(hanMs);
  const server = http.createServer((req, res) => mw(req, res as never, () => xuLy(res as never)));
  return new Promise<{ port: number; dong: () => Promise<void> }>((ok) => {
    server.listen(0, '127.0.0.1', () => ok({ port: (server.address() as AddressInfo).port, dong: () => new Promise((r) => server.close(() => r())) }));
  });
}

test('quá hạn chót -> trả JSON 504 có mã het_gio_may_chu; lệnh trả lời muộn không ném lỗi', async () => {
  let loiMuon: unknown = null;
  const s = await chayMayChu(200, (res) => {
    setTimeout(() => {
      try {
        (res as unknown as { status: (n: number) => { json: (b: unknown) => void } }).status(200).json({ ok: 1 });
      } catch (e) { loiMuon = e; }
    }, 500);
  });
  const r = await fetch(`http://127.0.0.1:${s.port}/x`);
  assert.equal(r.status, 504);
  assert.match(r.headers.get('content-type') || '', /json/);
  const j = await r.json() as { code: string; error: string };
  assert.equal(j.code, MA_HET_GIO);
  assert.match(j.error, /300 giây/);
  await new Promise((r2) => setTimeout(r2, 700));
  assert.equal(loiMuon, null);
  await s.dong();
});

test('trả lời kịp hạn chót -> không bị cắt; hanMs=0 -> không làm gì', async () => {
  const s = await chayMayChu(300, (res) => { res.statusCode = 200; res.setHeader('Content-Type', 'application/json'); res.end('{"ok":true}'); });
  const r = await fetch(`http://127.0.0.1:${s.port}/x`);
  assert.equal(r.status, 200);
  await new Promise((r2) => setTimeout(r2, 400));
  await s.dong();
  const s2 = await chayMayChu(0, (res) => { setTimeout(() => { res.statusCode = 200; res.end('xong'); }, 300); });
  const r2 = await fetch(`http://127.0.0.1:${s2.port}/x`);
  assert.equal(r2.status, 200);
  assert.equal(await r2.text(), 'xong');
  await s2.dong();
});
