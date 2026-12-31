import test from 'node:test';
import assert from 'node:assert/strict';
import { chuanHoaEmail, emailHopLe, kiemTraFormEmail, matKhauManhDu } from './authForm.ts';

test('emailHopLe / chuanHoaEmail', () => {
  assert.equal(chuanHoaEmail('  Thay.Nguyen@Gmail.COM '), 'thay.nguyen@gmail.com');
  for (const ok of ['a@b.vn', 'thay.nguyen+rade@gmail.com', ' A@B.CO ']) assert.equal(emailHopLe(ok), true, ok);
  for (const xau of ['', 'abc', 'a@b', 'a@b.', '@b.com', 'a b@c.com', 'a@@b.com']) assert.equal(emailHopLe(xau), false, xau);
});

test('matKhauManhDu: ≥ 8 ký tự, có chữ và số', () => {
  assert.equal(matKhauManhDu('abcd1234'), true);
  assert.equal(matKhauManhDu('MậtKhẩu2026'), true);
  assert.equal(matKhauManhDu('abcdefgh'), false);
  assert.equal(matKhauManhDu('12345678'), false);
  assert.equal(matKhauManhDu('ab12'), false);
});

test('kiemTraFormEmail: đăng nhập chỉ cần email + mật khẩu; đăng ký kiểm thêm độ mạnh và nhập lại', () => {
  assert.equal(kiemTraFormEmail('dang-nhap', 'a@b.vn', 'x'), null);
  assert.match(kiemTraFormEmail('dang-nhap', '', 'x')!, /nhập email/);
  assert.match(kiemTraFormEmail('dang-nhap', 'a@b', 'x')!, /email chưa đúng/);
  assert.match(kiemTraFormEmail('dang-nhap', 'a@b.vn', '')!, /nhập mật khẩu/);
  assert.match(kiemTraFormEmail('dang-ky', 'a@b.vn', 'yeu')!, /ít nhất 8/);
  assert.match(kiemTraFormEmail('dang-ky', 'a@b.vn', 'abcd1234', 'abcd12345')!, /chưa giống/);
  assert.equal(kiemTraFormEmail('dang-ky', 'a@b.vn', 'abcd1234', 'abcd1234'), null);
});
