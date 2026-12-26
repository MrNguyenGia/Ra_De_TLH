import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REG as REAL_REG,
  forLesson,
  render as renderReal,
  toCheckTemplates,
} from '../lib/figureLibrary.js';
import {
  dangKyVaoKho,
  dongBoVaoKho,
  docKhoNguoiDung,
  ghiKhoNguoiDung,
  KHO_NGUOI_DUNG_KEY,
  dinhDangNhan,
  goDangKy,
  ketXuatThan,
  ketXuatTikZ,
  kiemTraMaTikZ,
  laLatexAnToan,
  nhapKho,
  taoIdMau,
  taoMau,
  thoatChu,
  timMauTuongTu,
  trichPlaceholder,
  tuongDuongTikZ,
  xuatKho,
  type RegEntry,
  type ThamSoMau,
} from './customFigure.ts';

const FIG = String.raw`\usetikzlibrary{arrows.meta,calc}
\begin{tikzpicture}[scale=0.9]
\draw[thick] (0,0) -- (4,0) -- (4,2) -- cycle;
\node at (1,0.3) {$30^\circ$};
\end{tikzpicture}`;

const TEMPLATE = String.raw`\draw[thick] (0,0) -- (4,0) -- (4,<<h>>) -- cycle;
\node at (1,0.3) {<<goc>>};
\node[above] at (4,<<h>>) {<<ten_vat>>};`;
const PARAMS: ThamSoMau[] = [
  { ten: 'h', kieu: 'so', macDinh: 2, min: 0.5, max: 4, donVi: 'm' },
  { ten: 'goc', kieu: 'nhan', macDinh: '30°' },
  { ten: 'ten_vat', kieu: 'chu', macDinh: 'vat A' },
];
const GOOD = () =>
  taoMau({ ten: 'Tam giác mẫu', mon: 'Vật lí', lessons: ['L10-B15'], kw: ['Mặt Phẳng nghiêng', 'góc  nghiêng'], params: PARAMS, tikz: TEMPLATE, nguon: 'ma_tikz' });

test('kiemTraMaTikZ: nhận hình tốt, tách tùy chọn, thân và thư viện', () => {
  const r = kiemTraMaTikZ(FIG);
  assert.equal(r.ok, true, r.errors.join('|'));
  assert.equal(r.tuyChon, 'scale=0.9');
  assert.deepEqual(r.thuVien, ['arrows.meta', 'calc']);
  assert.match(r.than, /^\\draw\[thick\]/);
  assert.ok(!r.than.includes('\\end{tikzpicture}'));
  assert.deepEqual(r.warnings, []);
});

test('kiemTraMaTikZ: nhận phần thân chỉ có lệnh vẽ và bỏ qua khung markdown', () => {
  const r = kiemTraMaTikZ('```latex\n\\draw (0,0) -- (1,1);\n\\node at (0,0) {$O$};\n```');
  assert.equal(r.ok, true);
  assert.equal(r.tuyChon, '');
  assert.match(r.than, /\\node at/);
});

test('kiemTraMaTikZ: chặn lệnh nguy hiểm', () => {
  const wrap = (x: string) => `\\begin{tikzpicture}\n\\draw (0,0)--(1,1);\n${x}\n\\end{tikzpicture}`;
  for (const bad of [
    '\\immediate\\write18{ls}', '\\input{/etc/passwd}', '\\openout3=x', '\\usepackage{foo}', '\\csname a\\endcsname',
    '\\documentclass{article}', '\\includegraphics{a.png}', '\\catcode`\\@=11', '\\read16 to \\x', '\\directlua{os.execute("x")}',
    '\\scantokens{a}', '\\special{x}', '\\openin1=a', '\\include{x}', '\\verb|a|',
  ]) {
    const r = kiemTraMaTikZ(wrap(bad));
    assert.equal(r.ok, false, bad);
    assert.ok(r.errors.some((e) => e.includes('Lệnh không được phép')), bad);
  }
});

test('kiemTraMaTikZ: không báo nhầm lệnh trong chú thích hoặc chữ thường', () => {
  const r = kiemTraMaTikZ('\\begin{tikzpicture}\n% \\input{x} chu thich\n\\draw (0,0)--(1,0) node[right]{read input write};\n\\end{tikzpicture}');
  assert.equal(r.ok, true, r.errors.join('|'));
  const m = kiemTraMaTikZ('\\begin{tikzpicture}\\draw (0,0)--(1,0) node{\\inputx};\\end{tikzpicture}');
  assert.equal(m.ok, true);
});

test('kiemTraMaTikZ: các lỗi cấu trúc', () => {
  const err = (code: string) => kiemTraMaTikZ(code).errors.join('|');
  assert.match(err(''), /trống/);
  assert.match(err('hello world'), /Không thấy hình TikZ/);
  assert.match(err('\\begin{tikzpicture}\\draw (0,0)--(1,0) node{a;\\end{tikzpicture}'), /ngoặc/);
  assert.match(err('\\begin{tikzpicture}\\draw (0,0)--(1,0);'), /Thiếu|không khớp/);
  assert.match(err('\\begin{tikzpicture}\\draw (0,0)--(1,0);\\end{tikzpicture}\\begin{tikzpicture}\\draw (0,0)--(1,0);\\end{tikzpicture}'), /một hình/);
  assert.match(err('\\begin{tikzpicture}\\draw (0,0)--(1,0);\\tkzDefPoint(0,0){A}\\end{tikzpicture}'), /tkz/);
  assert.match(err('\\begin{circuitikz}\\draw (0,0) to[R] (2,0);\\end{circuitikz}'), /circuitikz/);
  assert.match(err('\\begin{tikzpicture}\\end{tikzpicture}'), /lệnh vẽ/);
  assert.match(err('\\draw (0,0)--(1,1);'.repeat(2000)), /quá dài/);
  assert.equal(kiemTraMaTikZ('\\begin{tikzpicture}\\node{\\{a\\}};\\end{tikzpicture}').ok, true);
});

test('kiemTraMaTikZ: cảnh báo chữ có dấu và thư viện lạ', () => {
  const r = kiemTraMaTikZ('\\usetikzlibrary{fancyfoo}\n\\begin{tikzpicture}\\node{Mặt phẳng};\\end{tikzpicture}');
  assert.equal(r.ok, true);
  assert.equal(r.warnings.length, 2);
});

test('trichPlaceholder không nhầm với mũi tên TikZ', () => {
  assert.deepEqual(trichPlaceholder('\\draw[<<->>] (0,0)--(<<a>>,<<b>>) node{<<a>>}; \\draw[->>] (0,0)--(1,1);'), ['a', 'b']);
});

test('dinhDangNhan: số kèm đơn vị, ký hiệu, chuỗi có $', () => {
  assert.equal(dinhDangNhan('2,5 kg'), '$2{,}5\\,\\mathrm{kg}$');
  assert.equal(dinhDangNhan('20'), '$20$');
  assert.equal(dinhDangNhan('F'), '$F$');
  assert.equal(dinhDangNhan('30°'), '$30^\\circ$');
  assert.equal(dinhDangNhan('100 Ω'), '$100\\,\\Omega$');
  assert.equal(dinhDangNhan('5 m/s²'), '$5\\,\\mathrm{m/s^2}$');
  assert.equal(dinhDangNhan('$\\vec F_1 = 20\\,\\mathrm{N}$'), '$\\vec F_1 = 20\\,\\mathrm{N}$');
  assert.equal(dinhDangNhan(''), '');
  assert.throws(() => dinhDangNhan('$\\write18{ls}$'));
  assert.throws(() => dinhDangNhan('\\input{x}'));
  assert.throws(() => dinhDangNhan('5 ; rm'));
  assert.throws(() => dinhDangNhan('$a}\\catcode$'));
  assert.throws(() => dinhDangNhan('$a%b$'));
});

test('laLatexAnToan và thoatChu', () => {
  assert.equal(laLatexAnToan('\\frac{1}{2} g t^2'), true);
  assert.equal(laLatexAnToan('\\def\\x{1}'), false);
  assert.equal(laLatexAnToan('{a'), false);
  assert.equal(thoatChu('a_b#c$d\\e~f^g'), 'a\\_b\\#c\\$defg');
});

test('ketXuatThan: giá trị mặc định, ghi đè, khoảng cho phép, tham số lạ', () => {
  const m = GOOD().mau!;
  const def = ketXuatThan(m);
  assert.match(def, /\(4,2\)/);
  assert.match(def, /\{\$30\^\\circ\$\}/);
  assert.match(def, /\{vat A\}/);
  const over = ketXuatThan(m, { h: '3,5', goc: '45°', ten_vat: 'x_1' });
  assert.match(over, /\(4,3\.5\)/);
  assert.match(over, /\$45\^\\circ\$/);
  assert.match(over, /x\\_1/);
  assert.throws(() => ketXuatThan(m, { h: 9 }), /lớn hơn 4/);
  assert.throws(() => ketXuatThan(m, { h: 'abc' }), /phải là số/);
  assert.throws(() => ketXuatThan(m, { nope: 1 }), /không có tham số/);
  assert.throws(() => ketXuatThan(m, { goc: '$\\input{x}$' }));
});

test('taoMau: tạo thành công, chuẩn hóa từ khóa, sinh mã U_', () => {
  const r = GOOD();
  assert.equal(r.ok, true, r.errors.join('|'));
  assert.equal(r.mau!.id, 'U_TAM_GIAC_MAU');
  assert.deepEqual(r.mau!.kw, ['mặt phẳng nghiêng', 'góc nghiêng']);
  assert.equal(r.mau!.params.length, 3);
  assert.equal(r.mau!.phienBan, 1);
});

test('taoMau: các lỗi về tham số', () => {
  const base = { ten: 'T', mon: 'Vật lí' as const, tikz: TEMPLATE, nguon: 'ma_tikz' as const };
  const e = (params: ThamSoMau[], tikz = TEMPLATE) => taoMau({ ...base, params, tikz }).errors.join('|');
  assert.match(e([PARAMS[0], PARAMS[1]]), /chưa khai báo tham số "ten_vat"/);
  assert.match(e([...PARAMS, { ten: 'h', kieu: 'so', macDinh: 1 }]), /Trùng tên/);
  assert.match(e([{ ten: '1x', kieu: 'so', macDinh: 1 }]), /không hợp lệ/);
  assert.match(e([{ ten: 'h', kieu: 'so' as never, macDinh: 1 }, ...PARAMS.slice(1)].map((p, i) => (i === 0 ? { ...p, kieu: 'xx' as never } : p))), /so, nhan hoặc chu/);
  assert.match(e([{ ten: 'h', kieu: 'so', macDinh: 'abc' }, ...PARAMS.slice(1)]), /phải là số/);
  assert.match(e([{ ten: 'h', kieu: 'so', macDinh: 1, min: 5, max: 2 }, ...PARAMS.slice(1)]), /ngược/);
  assert.match(e([{ ten: 'h', kieu: 'so', macDinh: 9, min: 1, max: 5 }, ...PARAMS.slice(1)]), /lớn hơn/);
  assert.match(e([PARAMS[0], { ten: 'goc', kieu: 'nhan', macDinh: '$\\write18$' }, PARAMS[2]]), /không an toàn/);
  assert.match(taoMau({ ...base, ten: '', params: PARAMS }).errors.join('|'), /Thiếu tên/);
});

test('taoMau: cảnh báo tham số thừa, thiếu bài; lọc bài theo danh mục', () => {
  const r = taoMau({
    ten: 'X', mon: 'Vật lí', tikz: '\\draw (0,0)--(<<a>>,0);', nguon: 'mo_ta',
    params: [{ ten: 'a', kieu: 'so', macDinh: 2 }, { ten: 'thua', kieu: 'so', macDinh: 1 }],
  });
  assert.equal(r.ok, true);
  assert.ok(r.warnings.some((w) => w.includes('"thua" không xuất hiện')));
  assert.ok(r.warnings.some((w) => w.includes('Chưa gắn bài')));
  const f = taoMau({ ten: 'X', mon: 'Vật lí', tikz: '\\draw (0,0)--(1,0);', nguon: 'mo_ta', lessons: ['L10-B01', 'L99-B99', 'bad id!'], baiHopLe: new Set(['L10-B01']) });
  assert.deepEqual(f.mau!.lessons, ['L10-B01']);
  assert.equal(f.warnings.length, 2);
});

test('taoIdMau tránh trùng', () => {
  assert.equal(taoIdMau('Đồ thị v–t'), 'U_DO_THI_V_T');
  assert.equal(taoIdMau('Đồ thị v–t', ['U_DO_THI_V_T']), 'U_DO_THI_V_T_2');
  assert.equal(taoIdMau('???'), 'U_HINH');
});

test('ketXuatTikZ: bọc scope khi mã gốc có tùy chọn, hỗ trợ scale', () => {
  const m = taoMau({ ten: 'Có tùy chọn', mon: 'Vật lí', tikz: FIG, nguon: 'ma_tikz' }).mau!;
  const t = ketXuatTikZ(m, {}, { scale: 0.7 });
  assert.match(t, /^\\begin\{tikzpicture\}\[scale=0\.7,line cap=round/);
  assert.match(t, /\\begin\{scope\}\[scale=0\.9\]/);
  assert.match(t, /\\end\{scope\}\n\\end\{tikzpicture\}$/);
  const p = taoMau({ ten: 'Không', mon: 'Vật lí', tikz: '\\draw (0,0)--(1,1);', nguon: 'ma_tikz' }).mau!;
  assert.ok(!ketXuatTikZ(p).includes('scope'));
});

test('đăng ký vào kho thật: forLesson, toCheckTemplates, render dùng được; không ghi đè mẫu gốc', () => {
  const m = GOOD().mau!;
  const builtIn = Object.keys(REAL_REG).filter((k) => !(REAL_REG as Record<string, RegEntry>)[k].user).length;
  const res = dangKyVaoKho(REAL_REG as unknown as Record<string, RegEntry>, [m, { ...m, id: 'incline' }]);
  try {
    assert.deepEqual(res.daDangKy, [m.id]);
    assert.equal(res.boQua[0].id, 'incline');
    assert.ok(forLesson('L10-B15').includes(m.id));
    const chk = toCheckTemplates()[m.id];
    assert.deepEqual(chk.lessons, ['L10-B15']);
    assert.equal(chk.params.h, 'm');
    assert.ok(chk.keywords.includes('mặt phẳng nghiêng'));
    const tikz = renderReal(m.id, { h: 3 });
    assert.match(tikz, /\(4,3\)/);
    assert.throws(() => renderReal(m.id, { h: 99 }), /lớn hơn/);
    assert.throws(() => renderReal(m.id, { khong_co: 1 }), /không có tham số/);
    assert.ok(REAL_REG.incline.tikz);
  } finally {
    assert.deepEqual(goDangKy(REAL_REG as unknown as Record<string, RegEntry>, [m.id]), [m.id]);
  }
  assert.equal(REAL_REG[m.id], undefined);
  assert.equal(Object.keys(REAL_REG).filter((k) => !(REAL_REG as Record<string, RegEntry>)[k].user).length, builtIn);
});

test('xuất rồi nhập lại cho kết quả như cũ; nhập tệp xấu bị chặn', () => {
  const m = GOOD().mau!;
  const back = nhapKho(xuatKho([m]));
  assert.deepEqual(back.loi, []);
  assert.equal(back.mau.length, 1);
  assert.equal(back.mau[0].id, m.id);
  assert.equal(ketXuatThan(back.mau[0]), ketXuatThan(m));
  assert.deepEqual(back.mau[0].params, m.params);

  const evil = JSON.parse(xuatKho([m]));
  evil.mau.push({ ...m, id: 'U_EVIL', ten: 'Xấu', tikzTemplate: '\\draw (0,0)--(1,1); \\immediate\\write18{ls}' });
  evil.mau.push({ ...m, id: 'bad id', ten: 'Trùng id mẫu 1' });
  evil.mau.push({ ten: 'thiếu' });
  const r = nhapKho(JSON.stringify(evil));
  assert.equal(r.mau.length, 2);
  assert.equal(r.loi.length, 2);
  assert.ok(r.loi.some((l) => l.includes('Xấu')));
  assert.notEqual(r.mau[0].id, r.mau[1].id);

  assert.match(nhapKho('không phải json').loi[0], /JSON/);
  assert.match(nhapKho('{"a":1}').loi[0], /danh sách/);
  assert.match(nhapKho('x'.repeat(2_100_000)).loi[0], /quá lớn/);
});

test('timMauTuongTu tìm mẫu gần giống trong kho thật', () => {
  const r = timMauTuongTu({ ten: 'Vật trượt trên mặt phẳng nghiêng', kw: ['mặt phẳng nghiêng', 'góc nghiêng'], lessons: ['L10-B18'] }, REAL_REG as never, 0.2);
  assert.ok(r.some((x) => x.id === 'incline'), JSON.stringify(r));
  assert.deepEqual(timMauTuongTu({ ten: 'zzz qqq', kw: [], lessons: [] }, REAL_REG as never), []);
});

test('tuongDuongTikZ bỏ qua khoảng trắng, chú thích và dạng viết số', () => {
  assert.equal(tuongDuongTikZ('\\draw (0, 0) -- (2.0,1.50); % x', '\\draw (0,0)--(2,1.5);'), true);
  assert.equal(tuongDuongTikZ('\\draw (0,0)--(2,1);', '\\draw (0,0)--(2,2);'), false);
  assert.equal(tuongDuongTikZ('\\node at (0,0) {A1};', '\\node at (0,0) {A1};'), true);
});

test('dongBoVaoKho thay toàn bộ mẫu người dùng, không đụng mẫu gốc, bỏ qua dữ liệu rác', () => {
  const reg = REAL_REG as unknown as Record<string, RegEntry>;
  const a = GOOD().mau!;
  const b = taoMau({ ten: 'Hình B', mon: 'Vật lí', tikz: '\\draw (0,0)--(1,1);', nguon: 'mo_ta' }).mau!;
  const builtIn = Object.keys(reg).filter((k) => !reg[k].user).length;
  try {
    assert.deepEqual(dongBoVaoKho(reg, [a]).daDangKy, [a.id]);
    assert.deepEqual(dongBoVaoKho(reg, [b]).daDangKy, [b.id]);
    assert.equal(reg[a.id], undefined);
    assert.ok(reg[b.id]);
    assert.deepEqual(dongBoVaoKho(reg, undefined).daDangKy, []);
    assert.equal(reg[b.id], undefined);
    const evil = { ...a, id: 'U_EVIL', tikzTemplate: '\\draw (0,0)--(1,1);\\input{x}' };
    const r = dongBoVaoKho(reg, [evil, 'rác' as never, a]);
    assert.deepEqual(r.daDangKy, [a.id]);
    assert.equal(r.boQua[0].id, 'U_EVIL');
  } finally {
    goDangKy(reg);
  }
  assert.equal(Object.keys(reg).filter((k) => !reg[k].user).length, builtIn);
  assert.equal(Object.keys(reg).filter((k) => reg[k].user).length, 0);
});

test('lưu và đọc kho trên bộ nhớ trình duyệt: khứ hồi, dữ liệu hỏng, bộ nhớ đầy', () => {
  const store = new Map<string, string>();
  const ls = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  const m = GOOD().mau!;
  assert.deepEqual(docKhoNguoiDung(ls), []);
  assert.equal(ghiKhoNguoiDung(ls, [m]), true);
  const back = docKhoNguoiDung(ls);
  assert.equal(back.length, 1);
  assert.equal(ketXuatThan(back[0]), ketXuatThan(m));
  store.set(KHO_NGUOI_DUNG_KEY, '{hỏng');
  assert.deepEqual(docKhoNguoiDung(ls), []);
  const tampered = JSON.parse(xuatKho([m]));
  tampered.mau[0].tikzTemplate += '\\write18{x}';
  store.set(KHO_NGUOI_DUNG_KEY, JSON.stringify(tampered));
  assert.deepEqual(docKhoNguoiDung(ls), []);
  const full = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } };
  assert.equal(ghiKhoNguoiDung(full, [m]), false);
  assert.equal(ghiKhoNguoiDung(undefined, [m]), false);
  assert.deepEqual(docKhoNguoiDung(undefined), []);
  assert.deepEqual(docKhoNguoiDung({ getItem: () => { throw new Error('blocked'); }, setItem: () => {} }), []);
});

test('dữ liệu rác từ trình duyệt không làm hỏng việc đồng bộ', () => {
  const reg = REAL_REG as unknown as Record<string, RegEntry>;
  const a = GOOD().mau!;
  const junk = [null, 42, 'x', [], {}, { id: 'U_X1', ten: 5, tikzTemplate: 7 }, { ...a, id: 'U_X2', params: 'nope', lessons: 'L10-B01', kw: 5 }, { ...a, id: 'U_X3', params: [null, 3] }, a] as never[];
  try {
    const r = dongBoVaoKho(reg, junk);
    assert.deepEqual(r.daDangKy, [a.id]);
    assert.equal(r.boQua.length, junk.length - 1);
    assert.doesNotThrow(() => nhapKho(JSON.stringify({ mau: junk })));
    assert.equal(nhapKho(JSON.stringify({ mau: junk })).mau.length, 1);
  } finally {
    goDangKy(reg);
  }
});
