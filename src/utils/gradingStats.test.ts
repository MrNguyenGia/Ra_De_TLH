import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bangDiemCsv,
  chamBai,
  chamLop,
  chamMotCau,
  deXuatDeOnBu,
  khoaTuMaDe,
  parseDanhSachLop,
  parseNhapNhanh,
  soKhopTraLoiNgan,
  thongKeLop,
  type BaiLamHocSinh,
  type CauDapAn,
  type KhoaMaDe,
  type TraLoiHocSinh,
} from './gradingStats.ts';
import type { MaDeDaTron } from '../types/exam.ts';

const DS_KEY = 'a-Đúng, b-Sai, c-Đúng, d-Sai';
const dsq = (dapAn = DS_KEY, diemToiDa = 1): CauDapAn => ({ cauHoiGocId: 'ds', dang: 'dung_sai', dapAn, diemToiDa });

test('trắc nghiệm: đúng, sai, bỏ trống và các cách ghi chữ cái', () => {
  const q: CauDapAn = { cauHoiGocId: 'q', dang: 'nhieu_lua_chon', dapAn: 'C', diemToiDa: 0.25 };
  assert.equal(chamMotCau(q, 'C').diem, 0.25);
  assert.equal(chamMotCau(q, 'c').trangThai, 'dung');
  assert.equal(chamMotCau(q, 'Chọn C').trangThai, 'dung');
  assert.deepEqual(chamMotCau(q, 'B'), { cauHoiGocId: 'q', diemToiDa: 0.25, diem: 0, trangThai: 'sai', chon: 'B' });
  assert.equal(chamMotCau(q, null).trangThai, 'bo_trong');
  assert.equal(chamMotCau(q, '  ').trangThai, 'bo_trong');
  assert.equal(chamMotCau(q, 'Z').trangThai, 'sai');
});

test('Đúng/Sai: 1 ý 0,1; 2 ý 0,25; 3 ý 0,5; 4 ý 1 điểm', () => {
  const q = dsq();
  const diem = (a: string) => chamMotCau(q, a).diem;
  assert.equal(diem('ĐSĐS'), 1);
  assert.equal(diem('ĐSĐĐ'), 0.5);
  assert.equal(diem('ĐSSĐ'), 0.25);
  assert.equal(diem('SSĐS'), 0.5);
  assert.equal(diem('ĐĐSĐ'), 0.1);
  assert.equal(diem('SĐSĐ'), 0);
  assert.equal(chamMotCau(q, 'ĐSSĐ').trangThai, 'mot_phan');
  assert.equal(chamMotCau(q, 'SĐSĐ').trangThai, 'sai');
  assert.equal(chamMotCau(q, 'ĐSĐS').trangThai, 'dung');
});

test('Đúng/Sai: nhận nhiều cách viết, ý bỏ trống tính là sai, điểm tối đa khác 1', () => {
  const q = dsq();
  for (const a of ['DSDS', 'dsds', 'TFTF', '1010', 'Đ S Đ S', DS_KEY]) assert.equal(chamMotCau(q, a).diem, 1, a);
  assert.equal(chamMotCau(q, 'ĐS-S').diem, 0.5);
  assert.equal(chamMotCau(dsq(DS_KEY, 2), 'ĐSĐĐ').diem, 1);
  assert.equal(chamMotCau(dsq(DS_KEY, 0.5), 'ĐSĐĐ').diem, 0.25);
});

test('trả lời ngắn: so khớp số với dấu phẩy/chấm và số 0 thừa', () => {
  assert.ok(soKhopTraLoiNgan('12,5', '12.5'));
  assert.ok(soKhopTraLoiNgan('12,5', ' 12,50 '));
  assert.ok(soKhopTraLoiNgan('-3', '-3,0'));
  assert.ok(!soKhopTraLoiNgan('12,5', '12,6'));
  assert.ok(!soKhopTraLoiNgan('12,5', '12'));
  assert.ok(soKhopTraLoiNgan('12,5', '12,6', 0.1 + 1e-9));
  assert.ok(soKhopTraLoiNgan('abc', 'ABC'));
  assert.ok(!soKhopTraLoiNgan('', ''));
  const q: CauDapAn = { cauHoiGocId: 't', dang: 'tra_loi_ngan', dapAn: '0,25', diemToiDa: 0.5 };
  assert.equal(chamMotCau(q, '0.25').diem, 0.5);
  assert.equal(chamMotCau(q, '0,3').diem, 0);
  assert.equal(chamMotCau(q, '0,3', { dungSaiTraLoiNgan: 0.05 }).diem, 0.5);
});

test('tự luận: điểm nhập tay, giới hạn trong [0, tối đa]', () => {
  const q: CauDapAn = { cauHoiGocId: 'tl', dang: 'tu_luan', dapAn: '', diemToiDa: 2 };
  assert.equal(chamMotCau(q, 1.5).diem, 1.5);
  assert.equal(chamMotCau(q, '1,25').diem, 1.25);
  assert.equal(chamMotCau(q, 5).diem, 2);
  assert.equal(chamMotCau(q, -1).diem, 0);
  assert.equal(chamMotCau(q, 'abc').diem, 0);
  assert.equal(chamMotCau(q, null).trangThai, 'bo_trong');
  assert.equal(chamMotCau(q, 2).trangThai, 'dung');
  assert.equal(chamMotCau(q, 0.5).trangThai, 'mot_phan');
});

// ---------- Kịch bản lớp 8 học sinh, 2 mã đề ----------
const letters = 'ABCD';
function khoaMc(dapAns: string[], q1Options: string[]): CauDapAn[] {
  return dapAns.map((d, i) => ({
    cauHoiGocId: `q${i + 1}`,
    dang: 'nhieu_lua_chon' as const,
    dapAn: d,
    diemToiDa: 1,
    lessonId: i < 2 ? 'b1' : 'b2',
    lessonTitle: i < 2 ? 'Bài 1' : 'Bài 2',
    phuongAn: i === 0 ? q1Options : ['p', 'q', 'r', 's'],
  }));
}
function tail(): CauDapAn[] {
  return [
    { cauHoiGocId: 'ds1', dang: 'dung_sai', dapAn: DS_KEY, diemToiDa: 1, lessonId: 'b3', lessonTitle: 'Bài 3' },
    { cauHoiGocId: 'ds2', dang: 'dung_sai', dapAn: 'a-Sai, b-Sai, c-Đúng, d-Đúng', diemToiDa: 1, lessonId: 'b3', lessonTitle: 'Bài 3' },
    { cauHoiGocId: 'tln1', dang: 'tra_loi_ngan', dapAn: '12,5', diemToiDa: 1, lessonId: 'b3', lessonTitle: 'Bài 3' },
    { cauHoiGocId: 'tln2', dang: 'tra_loi_ngan', dapAn: '-3', diemToiDa: 1, lessonId: 'b3', lessonTitle: 'Bài 3' },
    { cauHoiGocId: 'tl', dang: 'tu_luan', dapAn: '', diemToiDa: 2, lessonId: 'b3', lessonTitle: 'Bài 3' },
  ];
}
const K101: KhoaMaDe = { maDe: '101', cauHoi: [...khoaMc(['A', 'B', 'C', 'D'], ['2 s', '4 s', '6 s', '8 s']), ...tail()] };
const K102: KhoaMaDe = { maDe: '102', cauHoi: [...khoaMc(['B', 'C', 'D', 'A'], ['4 s', '2 s', '8 s', '6 s']), ...tail()] };

function lam(khoa: KhoaMaDe, hoTen: string, wrong: number, tl: number): BaiLamHocSinh {
  const mc: TraLoiHocSinh[] = khoa.cauHoi.slice(0, 4).map((q, i) => {
    if (i >= wrong) return q.dapAn;
    if (i === 0) return String.fromCharCode(65 + (q.phuongAn ?? []).indexOf('4 s'));
    return letters[(letters.indexOf(q.dapAn) + 1) % 4];
  });
  return { hoTen, maDe: khoa.maDe, traLoi: [...mc, 'ĐSĐS', 'SSĐĐ', '12,5', '-3', tl] };
}
const LOP: BaiLamHocSinh[] = [
  lam(K101, 'HS1', 0, 2), lam(K102, 'HS2', 0, 2), lam(K101, 'HS3', 1, 2), lam(K102, 'HS4', 1, 1),
  lam(K101, 'HS5', 2, 1), lam(K102, 'HS6', 2, 0), lam(K101, 'HS7', 3, 0), lam(K102, 'HS8', 4, 0),
];

test('chấm một bài: tổng, điểm theo phần và điểm tối đa', () => {
  const r = chamBai(K101, LOP[3 - 1]);
  assert.equal(r.tong, 9);
  assert.equal(r.diemToiDa, 10);
  assert.deepEqual(r.theoDang, { nhieu_lua_chon: 3, dung_sai: 2, tra_loi_ngan: 2, tu_luan: 2 });
});

test('chấm lớp: báo lỗi mã đề không tồn tại thay vì bỏ qua âm thầm', () => {
  const { daCham, loi } = chamLop([K101], [LOP[0], LOP[1]]);
  assert.equal(daCham.length, 1);
  assert.deepEqual(loi, ['HS2: không có mã đề "102".']);
});

test('thống kê lớp khớp tính tay', () => {
  const { daCham, loi } = chamLop([K101, K102], LOP);
  assert.deepEqual(loi, []);
  assert.deepEqual(daCham.map((h) => h.tong), [10, 10, 9, 8, 7, 6, 5, 4]);
  const t = thongKeLop(daCham, [K101, K102]);
  assert.equal(t.soHS, 8);
  assert.equal(t.trungBinh, 7.38);
  assert.equal(t.trungVi, 7.5);
  const mean = 59 / 8;
  const sd = Math.sqrt([10, 10, 9, 8, 7, 6, 5, 4].reduce((s, x) => s + (x - mean) ** 2, 0) / 8);
  assert.equal(t.doLechChuan, Math.round(sd * 100) / 100);
  assert.equal(t.cao, 10);
  assert.equal(t.thap, 4);
  assert.deepEqual(t.phoDiem.map((b) => b.soHS), [0, 0, 0, 0, 1, 1, 1, 1, 1, 3]);
  assert.equal(t.phoDiem.reduce((s, b) => s + b.soHS, 0), 8);
  assert.deepEqual(
    [t.xepLoai.gioi.soHS, t.xepLoai.kha.soHS, t.xepLoai.trungBinh.soHS, t.xepLoai.yeu.soHS],
    [4, 1, 2, 1],
  );
  assert.equal(t.xepLoai.gioi.phanTram, 50);
});

test('thống kê theo câu: tỉ lệ đúng, độ phân biệt, nhầm chung gộp qua các mã đề đã trộn', () => {
  const { daCham } = chamLop([K101, K102], LOP);
  const t = thongKeLop(daCham, [K101, K102]);
  const q = (id: string) => t.theoCau.find((c) => c.cauHoiGocId === id)!;
  assert.equal(q('q1').tiLeDung, 0.25);
  assert.equal(q('q1').doPhanBiet, 1);
  assert.deepEqual(q('q1').phoBienSai, { nhan: '4 s', soHS: 6, tyLe: 0.75 });
  assert.equal(q('q1').nghiNhamChung, true);
  assert.equal(q('q4').tiLeDung, 0.875);
  assert.equal(q('ds1').tiLeDung, 1);
  assert.equal(q('tl').tiLeDung, 0.5);
  assert.equal(q('ds1').phoBienSai, null);
  assert.equal(q('q4').nghiNhamChung, false);
});

test('thống kê theo bài và sắp xếp từ yếu đến mạnh', () => {
  const { daCham } = chamLop([K101, K102], LOP);
  const t = thongKeLop(daCham, [K101, K102]);
  assert.deepEqual(
    t.theoBai.map((b) => [b.lessonId, b.tiLeDung, b.soCau]),
    [['b1', 0.375, 2], ['b2', 0.8125, 2], ['b3', 0.8333, 5]],
  );
});

test('độ phân biệt là null khi lớp quá nhỏ; lớp rỗng không lỗi', () => {
  const { daCham } = chamLop([K101, K102], LOP.slice(0, 4));
  assert.equal(thongKeLop(daCham, [K101, K102]).theoCau[0].doPhanBiet, null);
  const empty = thongKeLop([], []);
  assert.equal(empty.soHS, 0);
  assert.equal(empty.trungBinh, 0);
  assert.deepEqual(empty.theoCau, []);
});

test('ngưỡng xếp loại chỉnh được và quy về thang 10', () => {
  const { daCham } = chamLop([K101, K102], LOP);
  const t = thongKeLop(daCham, [K101, K102], { nguong: { gioi: 9, kha: 7, trungBinh: 5 } });
  assert.deepEqual(
    [t.xepLoai.gioi.soHS, t.xepLoai.kha.soHS, t.xepLoai.trungBinh.soHS, t.xepLoai.yeu.soHS],
    [3, 2, 2, 1],
  );
});

test('đề ôn bù: tổng đúng bằng số câu, bài yếu hơn nhiều câu hơn, mỗi bài yếu có ít nhất 1', () => {
  const theoBai = [
    { lessonId: 'a', lessonTitle: 'A', tiLeDung: 0.2, soCau: 4 },
    { lessonId: 'b', lessonTitle: 'B', tiLeDung: 0.4, soCau: 4 },
    { lessonId: 'c', lessonTitle: 'C', tiLeDung: 0.45, soCau: 4 },
    { lessonId: 'd', lessonTitle: 'D', tiLeDung: 0.9, soCau: 4 },
  ];
  const r = deXuatDeOnBu(theoBai, { soCau: 10 });
  assert.equal(r.khongCoBaiYeu, false);
  assert.deepEqual(r.baiYeu.map((b) => b.lessonId), ['a', 'b', 'c']);
  assert.equal(r.baiYeu.reduce((s, b) => s + b.soCau, 0), 10);
  assert.ok(r.baiYeu.every((b) => b.soCau >= 1));
  assert.ok(r.baiYeu[0].soCau >= r.baiYeu[1].soCau && r.baiYeu[1].soCau >= r.baiYeu[2].soCau);
  for (const k of [1, 2, 3, 7, 25]) assert.equal(deXuatDeOnBu(theoBai, { soCau: k }).baiYeu.reduce((s, b) => s + b.soCau, 0), k);
  const few = deXuatDeOnBu(theoBai, { soCau: 2 });
  assert.deepEqual(few.baiYeu.map((b) => b.lessonId), ['a', 'b']);
  assert.deepEqual(deXuatDeOnBu(theoBai.map((b) => ({ ...b, tiLeDung: 0.8 })), { soCau: 5 }), { baiYeu: [], khongCoBaiYeu: true });
});

test('nhập nhanh: ba phần trắc nghiệm, Đúng/Sai, trả lời ngắn', () => {
  const cau = { nhieu_lua_chon: 4, dung_sai: 2, tra_loi_ngan: 2, tu_luan: 0 };
  const r = parseNhapNhanh('ABCD | ĐSĐS SSĐĐ | 12,5 -3', cau);
  assert.deepEqual(r.canhBao, []);
  assert.deepEqual(r.traLoi, ['A', 'B', 'C', 'D', 'ĐSĐS', 'SSĐĐ', '12,5', '-3']);
  const lien = parseNhapNhanh('abcd/đsđsssđđ/12.5;-3', cau);
  assert.deepEqual(lien.traLoi, ['A', 'B', 'C', 'D', 'ĐSĐS', 'SSĐĐ', '12.5', '-3']);
  const dong = parseNhapNhanh('ABCD\nĐSĐS SSĐĐ\n12,5 -3\n', cau);
  assert.deepEqual(dong.traLoi, r.traLoi);
});

test('nhập nhanh: bỏ trống, thiếu, dư và ký tự lạ có cảnh báo, độ dài luôn đúng', () => {
  const cau = { nhieu_lua_chon: 4, dung_sai: 1, tra_loi_ngan: 2, tu_luan: 1 };
  const r = parseNhapNhanh('A-C | ĐS | 5 ? | 1,5', cau);
  assert.deepEqual(r.traLoi, ['A', null, 'C', null, null, '5', null, '1,5']);
  assert.ok(r.canhBao.some((w) => w.includes('Đúng/Sai')));
  const du = parseNhapNhanh('ABCDE | ĐSĐS | 1 2 3 | 2', cau);
  assert.equal(du.traLoi.length, 8);
  assert.ok(du.canhBao.length >= 2);
  const la = parseNhapNhanh('AXCD | ĐSĐS | 1 2 | 2', cau);
  assert.equal(la.traLoi[1], null);
  assert.ok(la.canhBao.some((w) => w.includes('"X"')));
  const thieuPhan = parseNhapNhanh('ABCD', cau);
  assert.equal(thieuPhan.traLoi.length, 8);
  assert.ok(thieuPhan.canhBao.some((w) => w.includes('phần')));
});

test('nhập nhanh chỉ có trắc nghiệm: dấu cách và xuống dòng được bỏ qua', () => {
  const r = parseNhapNhanh('ABCD\nDCBA', { nhieu_lua_chon: 8, dung_sai: 0, tra_loi_ngan: 0, tu_luan: 0 });
  assert.deepEqual(r.traLoi, [...'ABCDDCBA']);
  assert.deepEqual(r.canhBao, []);
});

test('nhập nhanh rồi chấm: kết quả khớp bài làm dựng sẵn', () => {
  const cau = { nhieu_lua_chon: 4, dung_sai: 2, tra_loi_ngan: 2, tu_luan: 1 };
  const { traLoi } = parseNhapNhanh('ABCD | ĐSĐS SSĐĐ | 12,5 -3 | 2', cau);
  assert.equal(chamBai(K101, { hoTen: 'x', maDe: '101', traLoi }).tong, 10);
});

test('danh sách lớp dán từ Excel: có STT, không STT, tiêu đề và trùng tên', () => {
  const r = parseDanhSachLop('STT\tHọ và tên\n1\tNguyễn Văn An\n2\t  Trần   Thị Bình \n\n3\tNguyễn Văn An\n');
  assert.deepEqual(r.hocSinh, [
    { stt: 1, hoTen: 'Nguyễn Văn An' },
    { stt: 2, hoTen: 'Trần Thị Bình' },
    { stt: 3, hoTen: 'Nguyễn Văn An' },
  ]);
  assert.deepEqual(r.canhBao, ['Trùng tên: Nguyễn Văn An']);
  const b = parseDanhSachLop('Lê Văn C\nPhạm Thị D');
  assert.deepEqual(b.hocSinh, [{ stt: 1, hoTen: 'Lê Văn C' }, { stt: 2, hoTen: 'Phạm Thị D' }]);
  const c = parseDanhSachLop('1. Hoàng E\n2) Vũ F');
  assert.deepEqual(c.hocSinh.map((h) => h.hoTen), ['Hoàng E', 'Vũ F']);
  const nfd = parseDanhSachLop('Nguye\u0302\u0303n A');
  assert.equal(nfd.hocSinh[0].hoTen, 'Nguy\u1ec5n A');
});

test('CSV: BOM, dấu chấm phẩy, số thập phân dấu phẩy, trích dẫn và chống chèn công thức', () => {
  const { daCham } = chamLop([K101, K102], [lam(K101, 'Lê "Bé", An', 1, 1.5), lam(K102, '=HYPERLINK("x")', 0, 2)]);
  const csv = bangDiemCsv(daCham);
  assert.ok(csv.startsWith('\uFEFF'));
  const lines = csv.trim().split('\r\n');
  assert.equal(lines[0].replace('\uFEFF', ''), 'STT;Họ và tên;Mã đề;Tổng điểm;Phần I;Phần II;Phần III;Phần IV');
  assert.equal(lines[1], '1;"Lê ""Bé"", An";101;8,5;3;2;2;1,5');
  assert.equal(lines[2], `2;"'=HYPERLINK(""x"")";102;10;4;2;2;2`);
  const dot = bangDiemCsv(daCham, { delimiter: ',', bom: false, chiTietTungCau: true });
  assert.ok(!dot.startsWith('\uFEFF'));
  const d = dot.trim().split('\r\n');
  assert.ok(d[0].endsWith('Câu 9'));
  assert.ok(d[1].includes(',8.5,'));
});

test('khoaTuMaDe chuyển đúng từ cấu trúc mã đề của app', () => {
  const m = {
    maDe: '103', tongCau: 1, tongDiem: 1, phan: [],
    tatCaCauHoi: [{ thuTu: 1, thuTuTrongPhan: 1, cauHoiGocId: 'g1', dang: 'nhieu_lua_chon', mucDo: 'Nhận biết', noiDung: 'x', phuongAn: ['a', 'b', 'c', 'd'], dapAn: 'B', loiGiai: '', hinh: null, diemToiDa: 0.25, duocGhim: false, lessonId: 'L1', lessonTitle: 'Bài 1' }],
  } as unknown as MaDeDaTron;
  assert.deepEqual(khoaTuMaDe(m), {
    maDe: '103',
    cauHoi: [{ cauHoiGocId: 'g1', dang: 'nhieu_lua_chon', dapAn: 'B', diemToiDa: 0.25, lessonId: 'L1', lessonTitle: 'Bài 1', phuongAn: ['a', 'b', 'c', 'd'] }],
  });
});
