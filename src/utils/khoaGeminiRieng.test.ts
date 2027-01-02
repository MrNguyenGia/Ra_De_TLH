import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { GeminiQueue } from './geminiQueue.ts';
import {
  dauVanTayKhoa,
  docCauHinhKhoaRieng,
  KhoNganTheoKhoa,
  nguCanhGemini,
  quyetDinhNguonKhoa,
  taoMiddlewareKhoaRieng,
  trangThaiKhoaChoGiaoDien,
  type CauHinhKhoaRieng,
} from './khoaGeminiRieng.ts';

const KHOA_A = 'AIzaSyAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
const KHOA_B = 'AIzaSyBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB';
const bat: CauHinhKhoaRieng = { yeuCauKhoaRieng: true, chuSoHuu: ['thay@gmail.com'] };
const tat: CauHinhKhoaRieng = { yeuCauKhoaRieng: false, chuSoHuu: [] };

test('docCauHinhKhoaRieng: đọc REQUIRE_USER_KEY và OWNER_EMAILS (chữ thường)', () => {
  assert.deepEqual(docCauHinhKhoaRieng({}), { yeuCauKhoaRieng: false, chuSoHuu: [] });
  const c = docCauHinhKhoaRieng({ REQUIRE_USER_KEY: '1', OWNER_EMAILS: ' Thay@Gmail.com, b@x.vn ' });
  assert.equal(c.yeuCauKhoaRieng, true);
  assert.deepEqual(c.chuSoHuu, ['thay@gmail.com', 'b@x.vn']);
  assert.equal(docCauHinhKhoaRieng({ REQUIRE_USER_KEY: '0' }).yeuCauKhoaRieng, false);
});

test('quyetDinhNguonKhoa: khóa riêng > khóa chung của chủ > thiếu', () => {
  assert.deepEqual(quyetDinhNguonKhoa(bat, 'nguoi@gmail.com', KHOA_A), { nguon: 'rieng', khoa: KHOA_A });
  assert.equal(quyetDinhNguonKhoa(bat, 'nguoi@gmail.com', undefined).nguon, 'thieu');
  assert.equal(quyetDinhNguonKhoa(bat, null, undefined).nguon, 'thieu');
  assert.equal(quyetDinhNguonKhoa(bat, 'THAY@gmail.com', undefined).nguon, 'chung');
  // chủ có nhập khóa riêng thì dùng khóa riêng
  assert.equal(quyetDinhNguonKhoa(bat, 'thay@gmail.com', KHOA_B).nguon, 'rieng');
  // chế độ tắt: như cũ (khóa máy chủ), nhưng khóa riêng hợp lệ vẫn được dùng
  assert.equal(quyetDinhNguonKhoa(tat, null, undefined).nguon, 'chung');
  assert.equal(quyetDinhNguonKhoa(tat, null, KHOA_A).nguon, 'rieng');
  // sai dạng
  assert.equal(quyetDinhNguonKhoa(bat, 'thay@gmail.com', 'ngan').nguon, 'sai_dinh_dang');
  assert.equal(quyetDinhNguonKhoa(bat, null, [KHOA_A, KHOA_B]).khoa, KHOA_A);
});

test('dauVanTayKhoa: ổn định, khác nhau giữa hai khóa, không chứa khóa', () => {
  assert.equal(dauVanTayKhoa(KHOA_A), dauVanTayKhoa(KHOA_A));
  assert.notEqual(dauVanTayKhoa(KHOA_A), dauVanTayKhoa(KHOA_B));
  assert.equal(dauVanTayKhoa(KHOA_A).length, 16);
  assert.ok(!KHOA_A.includes(dauVanTayKhoa(KHOA_A)));
});

test('KhoNganTheoKhoa: mỗi khóa một hàng đợi riêng, đầy thì bỏ khóa lâu không dùng nhất', () => {
  let t = 0;
  const kho = new KhoNganTheoKhoa(() => new GeminiQueue({ maxPerMinute: 4 }), 2, () => ++t);
  const a = kho.lay('a');
  const b = kho.lay('b');
  assert.notEqual(a.queue, b.queue);
  assert.equal(kho.lay('a'), a);
  kho.lay('c'); // đầy (2) -> bỏ 'b' (lâu nhất)
  assert.equal(kho.soLuong, 2);
  assert.equal(kho.lay('a'), a);
  assert.notEqual(kho.lay('b'), b);
  a.daHetModel.add('m');
  assert.equal(kho.lay('a').daHetModel.has('m'), true);
  assert.equal(kho.lay('c').daHetModel.has('m'), false);
});

test('trangThaiKhoaChoGiaoDien', () => {
  assert.deepEqual(trangThaiKhoaChoGiaoDien(tat, null), { yeuCau: false, dungKhoaChung: true });
  assert.deepEqual(trangThaiKhoaChoGiaoDien(bat, 'thay@gmail.com'), { yeuCau: true, dungKhoaChung: true });
  assert.deepEqual(trangThaiKhoaChoGiaoDien(bat, 'nguoi@gmail.com'), { yeuCau: true, dungKhoaChung: false });
  assert.deepEqual(trangThaiKhoaChoGiaoDien(bat, null), { yeuCau: true, dungKhoaChung: false });
});

async function chayApp(cfg: CauHinhKhoaRieng) {
  const app = express();
  const kho = new KhoNganTheoKhoa(() => new GeminiQueue({ maxPerMinute: 4 }));
  // giả lập middleware đăng nhập: email lấy từ header thử nghiệm
  app.use('/api', (req, _res, next) => {
    const e = req.headers['x-test-email'];
    (req as unknown as { emailDaXacThuc?: string | null }).emailDaXacThuc = typeof e === 'string' ? e : null;
    next();
  });
  app.use(express.json({ limit: '1mb' }));
  app.use('/api', taoMiddlewareKhoaRieng(cfg, kho) as unknown as express.RequestHandler);
  app.post('/api/x', async (req, res) => {
    // đọc ngữ cảnh SAU nhiều lần chờ bất đồng bộ, như các route gọi Gemini thật
    await new Promise((r) => setTimeout(r, 30 + Math.floor(Math.random() * 30)));
    await Promise.resolve();
    const nc = nguCanhGemini.getStore();
    res.json({ nguon: nc?.nguon, khoa: nc?.khoa, coQueue: Boolean(nc?.queue), body: req.body });
  });
  app.get('/api/auth-check', (_req, res) => res.json({ nguon: nguCanhGemini.getStore()?.nguon }));
  const server = await new Promise<import('node:http').Server>((ok) => { const s = app.listen(0, '127.0.0.1', () => ok(s)); });
  return { port: (server.address() as AddressInfo).port, dong: () => new Promise<void>((r) => server.close(() => r())), kho };
}

const goi = (port: number, path: string, h: Record<string, string> = {}, method = 'POST') =>
  fetch(`http://127.0.0.1:${port}${path}`, { method, headers: { 'Content-Type': 'application/json', ...h }, body: method === 'POST' ? JSON.stringify({ a: 1 }) : undefined });

test('middleware: thiếu khóa -> 403 can_khoa_gemini; sai dạng -> 400; đường dẫn không cần khóa vẫn qua', async () => {
  const s = await chayApp(bat);
  const r1 = await goi(s.port, '/api/x', { 'x-test-email': 'nguoi@gmail.com' });
  assert.equal(r1.status, 403);
  const j1 = (await r1.json()) as { code: string; error: string };
  assert.equal(j1.code, 'can_khoa_gemini');
  assert.match(j1.error, /khóa Gemini/);
  const r2 = await goi(s.port, '/api/x', { 'x-gemini-key': 'ngan' });
  assert.equal(r2.status, 400);
  assert.equal(((await r2.json()) as { code: string }).code, 'khoa_gemini_sai_dinh_dang');
  const r3 = await goi(s.port, '/api/auth-check', {}, 'GET');
  assert.equal(r3.status, 200);
  await s.dong();
});

test('middleware: chủ (OWNER_EMAILS) không cần khóa; khóa riêng đi vào ngữ cảnh kể cả sau nhiều lần await', async () => {
  const s = await chayApp(bat);
  const rc = await goi(s.port, '/api/x', { 'x-test-email': 'thay@gmail.com' });
  assert.equal(rc.status, 200);
  const jc = (await rc.json()) as { nguon: string; khoa: string | null; coQueue: boolean; body: { a: number } };
  assert.equal(jc.nguon, 'chung');
  assert.equal(jc.khoa, null);
  assert.equal(jc.coQueue, false);
  assert.equal(jc.body.a, 1); // express.json vẫn đọc được dữ liệu

  // 12 lượt chạy song song với hai khóa khác nhau: mỗi lượt chỉ thấy khóa của mình
  const kq = await Promise.all(
    Array.from({ length: 12 }, (_, i) => goi(s.port, '/api/x', { 'x-test-email': 'nguoi@gmail.com', 'x-gemini-key': i % 2 ? KHOA_A : KHOA_B }).then(async (r) => ({ i, j: (await r.json()) as { nguon: string; khoa: string; coQueue: boolean } }))),
  );
  for (const { i, j } of kq) {
    assert.equal(j.nguon, 'rieng');
    assert.equal(j.khoa, i % 2 ? KHOA_A : KHOA_B);
    assert.equal(j.coQueue, true);
  }
  assert.equal(s.kho.soLuong, 2);
  await s.dong();
});

test('chế độ tắt: không chặn ai, không đổi ngữ cảnh khi không có khóa riêng', async () => {
  const s = await chayApp(tat);
  const r = await goi(s.port, '/api/x');
  assert.equal(r.status, 200);
  assert.equal(((await r.json()) as { nguon: string }).nguon, 'chung');
  await s.dong();
});
