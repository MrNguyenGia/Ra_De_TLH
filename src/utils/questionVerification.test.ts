import test from 'node:test';
import assert from 'node:assert/strict';
import type { CauHoi } from '../types/exam.ts';
import {
  chuanHoaDapAnTracNghiem,
  phanTichDungSai,
  soSanhDapAn,
  taoDuLieuGuiKiemDinh,
} from './questionVerification.ts';

test('taoDuLieuGuiKiemDinh chỉ gửi đề, phương án và hình — tuyệt đối không gửi đáp án và lời giải', () => {
  const cauHoi: CauHoi = {
    id: 'q_test_1',
    dang: 'nhieu_lua_chon',
    mucDo: 'Thông hiểu',
    noiDung: 'Tìm đỉnh của parabol $y = x^2 - 2x - 3$.',
    phuongAn: ['$I(1; -4)$', '$I(-1; 0)$', '$I(1; -3)$', '$I(2; -3)$'],
    dapAn: 'A',
    loiGiai: 'Ta có $x_I = 1$, $y_I = -4$.',
    hinh: {
      maMau: 'TOAN_PARABOL',
      thongSo: { a: 1, b: -2, c: -3, xMin: -2, xMax: 4 },
    },
  };

  const payload = taoDuLieuGuiKiemDinh(cauHoi, 'Toán');
  const serialized = JSON.stringify(payload);
  assert.equal('dapAn' in payload, false);
  assert.equal('loiGiai' in payload, false);
  assert.equal(serialized.includes('Ta có $x_I = 1$'), false);
  assert.equal(payload.noiDung, cauHoi.noiDung);
  assert.equal(payload.phuongAn.length, 4);
  assert.equal(payload.hinh?.maMau, 'TOAN_PARABOL');
  assert.ok(payload.hinh?.tikzCode?.includes('\\begin{tikzpicture}'));
});

test('soSanhDapAn kiểm tra khớp/lệch chính xác cho 4 dạng câu hỏi', () => {
  // 1. Nhiều lựa chọn
  assert.equal(chuanHoaDapAnTracNghiem('Đáp án B.'), 'B');
  assert.equal(soSanhDapAn('nhieu_lua_chon', 'A', 'Đáp án A.'), 'khop');
  assert.equal(soSanhDapAn('nhieu_lua_chon', 'A', 'C'), 'lech');

  // 2. Đúng / Sai
  assert.deepEqual(
    phanTichDungSai('a: Đúng, b: Sai, c: Đúng, d: Sai'),
    [true, false, true, false],
  );
  assert.equal(
    soSanhDapAn(
      'dung_sai',
      'a: Đúng, b: Đúng, c: Sai, d: Đúng',
      'a) Đ - b) Đ - c) S - d) Đ',
    ),
    'khop',
  );
  assert.equal(
    soSanhDapAn(
      'dung_sai',
      'a: Đúng, b: Đúng, c: Sai, d: Đúng',
      'a: Đúng, b: Sai, c: Sai, d: Đúng',
    ),
    'lech',
  );

  // 3. Trả lời ngắn (số thập phân, dấu phẩy, phân số, đơn vị)
  assert.equal(soSanhDapAn('tra_loi_ngan', '0,5', '1/2'), 'khop');
  assert.equal(soSanhDapAn('tra_loi_ngan', '25 cm', '25'), 'khop');
  assert.equal(soSanhDapAn('tra_loi_ngan', '12', '15'), 'lech');

  // 4. Tự luận (biểu thức chuẩn hóa)
  assert.equal(
    soSanhDapAn('tu_luan', '$V = \\frac{a^3\\sqrt{3}}{12}$', 'V = (a^3*sqrt(3))/(12)'),
    'khop',
  );
  assert.equal(
    soSanhDapAn('tu_luan', '$V = \\frac{a^3\\sqrt{3}}{12}$', '$V = \\frac{a^3\\sqrt{2}}{4}$'),
    'lech',
  );
});
