import test from 'node:test';
import assert from 'node:assert/strict';
import type { CauHoi } from '../types/exam.ts';
import { CUSTOM_TIKZ_CODE } from '../types/exam.ts';
import { kiemTraIn } from './printPreflight.ts';

function makeQ(id: string, tikz?: string): CauHoi {
  return {
    id,
    dang: 'nhieu_lua_chon',
    mucDo: 'Nhận biết',
    noiDung: 'Câu hỏi kiểm tra in ấn',
    phuongAn: ['1', '2', '3', '4'],
    dapAn: 'A',
    loiGiai: '',
    hinh: tikz
      ? {
          maMau: CUSTOM_TIKZ_CODE,
          thongSo: {},
          maTikZTuViet: tikz,
        }
      : null,
  };
}

test('kiemTraIn cảnh báo khi hình có đường đỏ và xanh cùng nét liền', () => {
  const res = kiemTraIn([
    makeQ('q1', '\\begin{tikzpicture}\\draw[red] (0,0)--(2,1);\\draw[blue] (0,1)--(2,0);\\end{tikzpicture}'),
  ]);
  assert.ok(res.canhBao.some((c) => c.loai === 'mau_den_trang'));
  assert.match(res.canhBao[0].thongDiep, /photocopy đen trắng/);
});

test('kiemTraIn hết cảnh báo màu khi thêm dashed cho một đường', () => {
  const res = kiemTraIn([
    makeQ('q1', '\\begin{tikzpicture}\\draw[red] (0,0)--(2,1);\\draw[blue, dashed] (0,1)--(2,0);\\end{tikzpicture}'),
  ]);
  assert.equal(res.canhBao.filter((c) => c.loai === 'mau_den_trang').length, 0);
});

test('kiemTraIn phát hiện nét mảnh < 0.4pt và nhãn \\tiny', () => {
  const res = kiemTraIn([
    makeQ('q1', '\\begin{tikzpicture}\\draw[line width=0.2pt] (0,0)--(1,1);\\node[font=\\tiny] at (0,0) {A};\\end{tikzpicture}'),
  ]);
  assert.ok(res.canhBao.some((c) => c.loai === 'net_manh'));
  assert.ok(res.canhBao.some((c) => c.loai === 'nhan_nho'));
});

test('kiemTraIn với đề không có hình trả 0 cảnh báo và ước lượng số trang', () => {
  const res = kiemTraIn([makeQ('q1'), makeQ('q2')]);
  assert.equal(res.canhBao.length, 0);
  assert.ok(res.soTrangUocTinh >= 1);
  assert.match(res.nhanSoTrang, /~1 trang A4/);
});
