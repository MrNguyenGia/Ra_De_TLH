import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_TIKZ_AUTO_FIX_ATTEMPTS,
  apDungTyLeVaoTikZ,
  chuanHoaTexPackages,
  coTheTuSuaLoiTikZ,
  lamSachMaTikZ,
  trichXuatLoiTeX,
} from './tikzHelpers.ts';
import {
  chuyenMauLuuTruThanhMauHinh,
  taoBanGhiLuuKho,
  taoMaMauTuyChinh,
} from './customDiagramBank.ts';

test('lamSachMaTikZ loại bỏ markdown fences và \\documentclass wrapper', () => {
  const raw =
    '```latex\n\\documentclass{standalone}\n\\begin{document}\n\\begin{tikzpicture}\n\\draw (0,0) -- (2,0);\n\\end{tikzpicture}\n\\end{document}\n```';
  assert.equal(
    lamSachMaTikZ(raw),
    '\\begin{tikzpicture}\n\\draw (0,0) -- (2,0);\n\\end{tikzpicture}',
  );
});

test('chuanHoaTexPackages chỉ giữ lại các gói TeX hợp lệ cho TikZJax', () => {
  assert.equal(chuanHoaTexPackages('circuitikz'), 'circuitikz');
  assert.equal(chuanHoaTexPackages('unknownpkg'), undefined);
  assert.equal(
    chuanHoaTexPackages('chemfig, mhchem, evilpkg'),
    '{"chemfig":"","mhchem":""}',
  );
});

test('trichXuatLoiTeX trích xuất đúng dòng lỗi TeX quan trọng', () => {
  const log = [
    'This is e-TeX, Version 3.141592653',
    '(./input.tex',
    '! Undefined control sequence.',
    'l.7 \\draw (0,0) -- \\foo;',
    'Here is how much of TeX memory you used:',
  ].join('\n');
  const extracted = trichXuatLoiTeX(log);
  assert.match(extracted, /Undefined control sequence/);
  assert.match(extracted, /l\.7/);
});

test('apDungTyLeVaoTikZ chèn scale cho tikzpicture và atom sep cho chemfig', () => {
  const scaledTikz = apDungTyLeVaoTikZ('\\begin{tikzpicture}\n\\draw (0,0)--(1,1);\n\\end{tikzpicture}', 1.5);
  assert.match(scaledTikz, /scale=1\.5, transform shape/);

  const scaledChem = apDungTyLeVaoTikZ('\\chemfig{C-C}', 1.2);
  assert.match(scaledChem, /\\setchemfig\{atom sep=2\.40em\}/);
});

test('coTheTuSuaLoiTikZ giới hạn tự sửa tối đa 2 lần', () => {
  assert.equal(MAX_TIKZ_AUTO_FIX_ATTEMPTS, 2);
  assert.equal(coTheTuSuaLoiTikZ(0, false, true), true);
  assert.equal(coTheTuSuaLoiTikZ(1, false, true), true);
  assert.equal(coTheTuSuaLoiTikZ(2, false, true), false);
  assert.equal(coTheTuSuaLoiTikZ(0, true, true), false);
  assert.equal(coTheTuSuaLoiTikZ(0, false, false), false);
});

test('customDiagramBank tạo mã không trùng và chuyển thành MauHinh hợp lệ', () => {
  const code1 = taoMaMauTuyChinh('Hình chóp tam giác đều', []);
  assert.equal(code1, 'TU_TAO_HINH_CHOP_TAM_GIAC_DEU');
  const code2 = taoMaMauTuyChinh('Hình chóp tam giác đều', [code1]);
  assert.equal(code2, 'TU_TAO_HINH_CHOP_TAM_GIAC_DEU_2');

  const record = taoBanGhiLuuKho({
    ten: 'Lăng trụ đứng tam giác',
    mon: 'Toán',
    linhVuc: 'Hình học không gian',
    maTikZ: '\\begin{tikzpicture}\n\\draw (0,0) -- (2,0);\n\\end{tikzpicture}',
  });
  const mau = chuyenMauLuuTruThanhMauHinh(record);
  assert.equal(mau.laMauTuyChinh, true);
  assert.equal(mau.suDungTikZJax, true);
  assert.equal(mau.dieuKienHopLe({ tyLe: 1.2 }).hopLe, true);
  assert.equal(mau.dieuKienHopLe({ tyLe: 5 }).hopLe, false);
  assert.match(mau.sinhMaTikZ({ tyLe: 1.5 }), /scale=1\.5/);
});
