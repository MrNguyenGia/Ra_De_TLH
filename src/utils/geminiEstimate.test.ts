import test from 'node:test';
import assert from 'node:assert/strict';
import { GeminiQueue } from './geminiQueue.ts';
import { chiaCauHinhThanhLo, uocLuongLuotVaCho } from './geminiEstimate.ts';

test('chiaCauHinhThanhLo chia đúng theo giới hạn 7 câu mỗi lô', () => {
  const batches = chiaCauHinhThanhLo({
    nhieu_lua_chon: 10,
    dung_sai: 2,
    tra_loi_ngan: 3,
    tu_luan: 1,
  });
  assert.equal(batches.length, 3);
  assert.equal(batches[0].tongCau, 7);
  assert.equal(batches[1].tongCau, 7);
  assert.equal(batches[2].tongCau, 2);
  const sum = batches.reduce((s, b) => s + b.tongCau, 0);
  assert.equal(sum, 16);
});

test('chiaCauHinhThanhLo trả mảng rỗng khi tổng câu bằng 0', () => {
  const batches = chiaCauHinhThanhLo({
    nhieu_lua_chon: 0,
    dung_sai: 0,
    tra_loi_ngan: 0,
    tu_luan: 0,
  });
  assert.deepEqual(batches, []);
});

test('uocLuongLuotVaCho tính số lượt và thời gian chờ chính xác khi hết hạn mức phút', () => {
  const ok = uocLuongLuotVaCho(5, {
    maxPerMinute: 4,
    dungTrongPhutNay: 1,
    choDuKienMs: 0,
    dangChay: 0,
    dangCho: 0,
    dayExhausted: false,
  });
  assert.equal(ok.soLuot, 1);
  assert.equal(ok.choDuKienGiay, 0);
  assert.equal(ok.moTaNgan, '~1 lượt Gemini');

  const wait = uocLuongLuotVaCho(15, {
    maxPerMinute: 4,
    dungTrongPhutNay: 4,
    choDuKienMs: 25_000,
    dangChay: 1,
    dangCho: 0,
    dayExhausted: false,
  });
  assert.equal(wait.soLuot, 3);
  assert.equal(wait.choDuKienGiay, 25);
  assert.equal(wait.coTheCho, true);
  assert.match(wait.moTaNgan, /~3 lượt Gemini, dự kiến chờ 25 giây/);
});

test('uocLuongLuotVaCho tính thêm cửa sổ phút nếu số lượt vượt maxPerMinute', () => {
  const multi = uocLuongLuotVaCho(35, {
    maxPerMinute: 4,
    dungTrongPhutNay: 4,
    choDuKienMs: 10_000,
  });
  // 35 câu -> 5 lô; 1 lô chạy sau 10s, 4 lô tiếp theo cần thêm 1 cửa sổ 60s
  assert.equal(multi.soLuot, 5);
  assert.equal(multi.choDuKienGiay, 70);
});

test('GeminiQueue.getStatus trả số lượt dùng trong phút và đếm ngược chính xác', async () => {
  let now = 100_000;
  const q = new GeminiQueue({
    maxPerMinute: 2,
    now: () => now,
    sleep: async (ms) => {
      now += ms;
    },
  });

  assert.deepEqual(q.getStatus(), {
    maxPerMinute: 2,
    dungTrongPhutNay: 0,
    choDuKienMs: 0,
    dangChay: 0,
    dangCho: 0,
    dayExhausted: false,
  });

  await q.run(async () => 'a');
  now += 5_000;
  await q.run(async () => 'b');

  const full = q.getStatus();
  assert.equal(full.dungTrongPhutNay, 2);
  assert.equal(full.dangChay, 0);
  assert.equal(full.dangCho, 0);
  assert.ok(full.choDuKienMs > 50_000 && full.choDuKienMs <= 56_000);

  now += 61_000;
  assert.equal(q.getStatus().dungTrongPhutNay, 0);
  assert.equal(q.getStatus().choDuKienMs, 0);
});

import { chiaDoiLoTaoDe } from './geminiEstimate.ts';

test('chiaDoiLoTaoDe: chia đôi giữ tổng và thứ tự; 1 câu thì null', () => {
  const r = chiaDoiLoTaoDe({ soCauTheoDang: { nhieu_lua_chon: 4, dung_sai: 2, tra_loi_ngan: 1, tu_luan: 0 }, tongCau: 7 });
  assert.ok(r);
  const [a, b] = r!;
  assert.equal(a.tongCau, 4);
  assert.equal(b.tongCau, 3);
  assert.deepEqual(a.soCauTheoDang, { nhieu_lua_chon: 4, dung_sai: 0, tra_loi_ngan: 0, tu_luan: 0 });
  assert.deepEqual(b.soCauTheoDang, { nhieu_lua_chon: 0, dung_sai: 2, tra_loi_ngan: 1, tu_luan: 0 });
  assert.equal(chiaDoiLoTaoDe({ soCauTheoDang: { nhieu_lua_chon: 0, dung_sai: 0, tra_loi_ngan: 1, tu_luan: 0 }, tongCau: 1 }), null);
  const hai = chiaDoiLoTaoDe({ soCauTheoDang: { nhieu_lua_chon: 1, dung_sai: 1, tra_loi_ngan: 0, tu_luan: 0 }, tongCau: 2 })!;
  assert.equal(hai[0].tongCau + hai[1].tongCau, 2);
});
