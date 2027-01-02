import test from 'node:test';
import assert from 'node:assert/strict';
import { cheKhoa, chuanHoaKhoaDan, dinhDangKhoaHopLe } from './khoaGeminiDinhDang.ts';

test('dinhDangKhoaHopLe: chấp nhận khóa dạng AIza..., từ chối chuỗi lạ', () => {
  assert.equal(dinhDangKhoaHopLe('AIzaSyA1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q'), true);
  assert.equal(dinhDangKhoaHopLe('ngan'), false);
  assert.equal(dinhDangKhoaHopLe('co khoang trang AIzaSyA1b2C3d4E5f6G7h8I9j0K1l2M3'), false);
  assert.equal(dinhDangKhoaHopLe('AIza\nSyA1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q'), false);
  assert.equal(dinhDangKhoaHopLe('x'.repeat(129)), false);
  assert.equal(dinhDangKhoaHopLe('Đ'.repeat(30)), false);
});

test('chuanHoaKhoaDan: bỏ khoảng trắng, xuống dòng, dấu ngoặc kép khi dán', () => {
  assert.equal(chuanHoaKhoaDan('  "AIzaABC123"\n'), 'AIzaABC123');
  assert.equal(chuanHoaKhoaDan("'AIza ABC\t123'"), 'AIzaABC123');
  assert.equal(chuanHoaKhoaDan(''), '');
});

test('cheKhoa: không lộ phần giữa của khóa', () => {
  const k = 'AIzaSyA1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q';
  const c = cheKhoa(k);
  assert.equal(c, 'AIza…p6Q'.replace('p6Q', k.slice(-4)));
  assert.ok(!c.includes('A1b2C3'));
  assert.equal(cheKhoa('abc'), '••••');
});
