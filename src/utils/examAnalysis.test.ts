import test from 'node:test';
import assert from 'node:assert/strict';
import { doTuongTu, phanTichDe, type CauPhanTich } from './examAnalysis.ts';
import type { CauHoi } from '../types/exam.ts';

const CHU_DE = [
  'chuyển động thẳng đều của xe trên đường', 'lực ma sát giữa vật và mặt phẳng nghiêng', 'dao động điều hòa của con lắc lò xo',
  'công suất của động cơ cần cẩu', 'định luật Ôm cho đoạn mạch điện', 'sóng cơ truyền trên sợi dây đàn hồi',
  'nhiệt lượng cần để đun sôi nước', 'từ trường của dòng điện thẳng dài', 'hiện tượng quang điện ngoài của kim loại',
  'phản ứng phân hạch của hạt nhân urani', 'áp suất chất lỏng tại đáy bình', 'chuyển động ném ngang của quả bóng',
];
const topic = (id: string) => CHU_DE[(parseInt(id.replace(/\D/g, '') || '0', 10) + id.length) % CHU_DE.length];

function mc(id: string, dapAn: string, extra: Partial<CauPhanTich> = {}): CauPhanTich {
  return {
    id,
    dang: 'nhieu_lua_chon',
    mucDo: 'Nhận biết',
    noiDung: `Hãy xét ${topic(id)} trong tình huống ${id}.`,
    phuongAn: [`pa ${id} một`, `pa ${id} hai`, `pa ${id} ba`, `pa ${id} bốn`],
    dapAn,
    loiGiai: 'Lời giải.',
    lessonId: 'b1',
    lessonTitle: 'Bài 1',
    ...extra,
  };
}

const codes = (r: ReturnType<typeof phanTichDe>) => r.canhBao.map((c) => c.ma);

test('đề sạch: không cảnh báo, tóm tắt "tốt"', () => {
  const qs = ['A', 'B', 'C', 'D', 'A', 'B', 'C', 'D'].map((l, i) => mc(String(i + 1), l));
  const r = phanTichDe(qs);
  assert.deepEqual(r.canhBao, []);
  assert.equal(r.tomTat, 'tot');
  assert.equal(r.tongCau, 8);
  assert.deepEqual(r.phanBoDapAnTN.dem, { A: 2, B: 2, C: 2, D: 2 });
});

test('cảnh báo đáp án lệch khi một chữ chiếm hơn 40%', () => {
  const ans = ['B', 'B', 'B', 'B', 'B', 'B', 'A', 'C', 'D', 'A'];
  const r = phanTichDe(ans.map((l, i) => mc(String(i + 1), l)));
  const w = r.canhBao.find((c) => c.ma === 'dap_an_lech')!;
  assert.ok(w);
  assert.match(w.thongDiep, /B chiếm 60%/);
  assert.equal(r.tomTat, 'can_xem');
});

test('ít hơn 5 câu trắc nghiệm thì không báo lệch', () => {
  const r = phanTichDe(['B', 'B', 'B', 'B'].map((l, i) => mc(String(i + 1), l)));
  assert.ok(!codes(r).includes('dap_an_lech'));
});

test('đáp án trắc nghiệm không hợp lệ hoặc thiếu phương án là lỗi', () => {
  const r = phanTichDe([mc('1', 'E'), mc('2', 'A', { phuongAn: ['x', 'y'] })]);
  assert.equal(r.canhBao.filter((c) => c.ma === 'dap_an_khong_hop_le').length, 2);
  assert.equal(r.tomTat, 'can_sua');
});

test('phát hiện phương án trùng nhau', () => {
  const r = phanTichDe([mc('1', 'A', { phuongAn: ['2 m/s', 'B. 2 m/s', '4 m/s', '5 m/s'] })]);
  assert.ok(codes(r).includes('phuong_an_trung'));
});

test('phương án đúng dài bất thường', () => {
  const r = phanTichDe([
    mc('1', 'C', {
      phuongAn: ['nhanh dần', 'chậm dần', 'chuyển động thẳng đều với vận tốc không đổi theo thời gian', 'đứng yên'],
    }),
  ]);
  assert.ok(codes(r).includes('dap_an_dai_bat_thuong'));
  const ok = phanTichDe([mc('1', 'C', { phuongAn: ['nhanh dần đều', 'chậm dần đều', 'thẳng đều nhé', 'đứng yên hẳn'] })]);
  assert.ok(!codes(ok).includes('dap_an_dai_bat_thuong'));
});

test('Đúng/Sai cần đủ 4 ý, trả lời ngắn không được rỗng', () => {
  const ds = (id: string, dapAn: string): CauPhanTich => ({
    id, dang: 'dung_sai', mucDo: 'Thông hiểu', noiDung: `ds ${id}`, dapAn, loiGiai: 'x',
  });
  const r = phanTichDe([
    ds('1', 'a-Đúng, b-Sai, c-Đúng, d-Sai'),
    ds('2', 'a-Đúng, b-Sai'),
    { id: '3', dang: 'tra_loi_ngan', mucDo: 'Vận dụng', noiDung: 'tln', dapAn: '  ', loiGiai: 'x' },
  ]);
  const bad = r.canhBao.filter((c) => c.ma === 'dap_an_khong_hop_le').flatMap((c) => c.cauIds);
  assert.deepEqual(bad.sort(), ['2', '3']);
});

test('độ tương tự bỏ qua số liệu và công thức; phát hiện câu trùng', () => {
  const a = 'Một vật rơi tự do từ độ cao $20$ m, lấy $g=10$ m/s². Tính thời gian rơi của vật.';
  const b = 'Một vật rơi tự do từ độ cao $45$ m, lấy $g=10$ m/s². Tính thời gian rơi của vật.';
  const c = 'Một xe chuyển động thẳng đều với vận tốc 36 km/h. Tính quãng đường đi được sau 10 s.';
  assert.ok(doTuongTu(a, b) > 0.9);
  assert.ok(doTuongTu(a, c) < 0.2);
  const r = phanTichDe([mc('1', 'A', { noiDung: a }), mc('2', 'B', { noiDung: b }), mc('3', 'C', { noiDung: c })]);
  const w = r.canhBao.find((x) => x.ma === 'cau_trung_lap')!;
  assert.deepEqual(w.cauIds, ['1', '2']);
});

test('câu khác dạng không bị coi là trùng', () => {
  const t = 'Một vật rơi tự do từ độ cao rất lớn, lấy g bằng mười. Tính thời gian rơi của vật.';
  const r = phanTichDe([mc('1', 'A', { noiDung: t }), { ...mc('2', 'A', { noiDung: t }), dang: 'tra_loi_ngan', dapAn: '2' }]);
  assert.ok(!codes(r).includes('cau_trung_lap'));
});

test('thiếu lời giải, cần duyệt và hình chưa khớp', () => {
  const r = phanTichDe([
    mc('1', 'A', { loiGiai: '' }),
    mc('2', 'B', { needsReview: true }),
    mc('3', 'C', { figureCheck: { status: 'error' } }),
    mc('4', 'D', { figureCheck: { status: 'warn' } }),
  ]);
  assert.deepEqual(r.canhBao.find((c) => c.ma === 'thieu_loi_giai')!.cauIds, ['1']);
  assert.deepEqual(r.canhBao.find((c) => c.ma === 'can_duyet')!.cauIds, ['2', '4']);
  assert.deepEqual(r.canhBao.find((c) => c.ma === 'hinh_chua_khop')!.cauIds, ['3']);
  assert.equal(r.tomTat, 'can_sua');
});

test('thời gian: mặc định NB 1, TH 1,5, VD 2,5, VDC 3, Đ/S 3, TLN 3, tự luận theo điểm', () => {
  const qs: CauPhanTich[] = [
    mc('1', 'A', { mucDo: 'Nhận biết' }),
    mc('2', 'B', { mucDo: 'Thông hiểu' }),
    mc('3', 'C', { mucDo: 'Vận dụng' }),
    mc('4', 'D', { mucDo: 'Vận dụng cao' }),
    { id: '5', dang: 'dung_sai', mucDo: 'Thông hiểu', noiDung: 'ds', dapAn: 'a-Đ, b-S, c-Đ, d-S', loiGiai: 'x' },
    { id: '6', dang: 'tra_loi_ngan', mucDo: 'Vận dụng', noiDung: 'tln', dapAn: '5', loiGiai: 'x' },
    { id: '7', dang: 'tu_luan', mucDo: 'Vận dụng', noiDung: 'tl', dapAn: '', loiGiai: 'x', diem: 2 },
  ];
  const r = phanTichDe(qs);
  assert.equal(r.thoiGian.uocTinhPhut, 1 + 1.5 + 2.5 + 3 + 3 + 3 + 10);
  assert.equal(r.thoiGian.theoDang.tu_luan, 10);
});

test('cảnh báo vượt thời gian quá 10% và cho phép chỉnh hệ số', () => {
  const qs = Array.from({ length: 10 }, (_, i) => mc(String(i + 1), 'ABCD'[i % 4], { mucDo: 'Vận dụng' }));
  const r = phanTichDe(qs, { thoiGianPhut: 20 });
  assert.equal(r.thoiGian.uocTinhPhut, 25);
  assert.equal(r.thoiGian.chenhLechPhanTram, 25);
  assert.ok(codes(r).includes('vuot_thoi_gian'));
  const ok = phanTichDe(qs, { thoiGianPhut: 20, phutMoiCau: { tn_van_dung: 2 } });
  assert.equal(ok.thoiGian.uocTinhPhut, 20);
  assert.ok(!codes(ok).includes('vuot_thoi_gian'));
  const edge = phanTichDe(qs, { thoiGianPhut: 23 });
  assert.ok(!codes(edge).includes('vuot_thoi_gian'));
});

test('tổng điểm phải bằng 10 khi mọi câu có điểm', () => {
  const qs = ['A', 'B', 'C', 'D'].map((l, i) => mc(String(i + 1), l, { diem: 2.5 }));
  assert.equal(phanTichDe(qs).tongDiem, 10);
  assert.ok(!codes(phanTichDe(qs)).includes('tong_diem_lech'));
  qs[0].diem = 2;
  assert.ok(codes(phanTichDe(qs)).includes('tong_diem_lech'));
  assert.equal(phanTichDe([mc('1', 'A')]).tongDiem, null);
});

test('độ phủ bài: liệt kê bài chưa có câu nào', () => {
  const qs = [mc('1', 'A', { lessonId: 'b1', lessonTitle: 'Bài 1' }), mc('2', 'B', { lessonId: 'b2', lessonTitle: 'Bài 2' }), mc('3', 'C', { lessonId: 'b2' })];
  const r = phanTichDe(qs, {
    baiCanPhu: [{ id: 'b1', title: 'Bài 1' }, { id: 'b2', title: 'Bài 2' }, { id: 'b3', title: 'Bài 3' }],
  });
  assert.deepEqual(r.baiChuaPhu, [{ id: 'b3', title: 'Bài 3' }]);
  assert.deepEqual(r.theoBai.map((b) => [b.lessonId, b.soCau]), [['b2', 2], ['b1', 1]]);
  assert.match(r.canhBao.find((c) => c.ma === 'chua_phu_bai')!.thongDiep, /Bài 3/);
});

test('phân bố mức độ so với mục tiêu', () => {
  const qs = [
    ...Array.from({ length: 6 }, (_, i) => mc(`n${i}`, 'ABCD'[i % 4], { mucDo: 'Nhận biết' })),
    ...Array.from({ length: 2 }, (_, i) => mc(`t${i}`, 'ABCD'[i % 4], { mucDo: 'Thông hiểu' })),
    ...Array.from({ length: 2 }, (_, i) => mc(`v${i}`, 'ABCD'[i % 4], { mucDo: 'Vận dụng' })),
  ];
  const r = phanTichDe(qs, { mucTieuMucDo: { 'Nhận biết': 0.4, 'Thông hiểu': 0.3, 'Vận dụng': 0.3 } });
  assert.equal(r.theoMucDo[0].phanTram, 60);
  assert.deepEqual(
    r.canhBao.filter((c) => c.ma === 'lech_muc_do').map((c) => c.thongDiep.split(':')[0]),
    ['Nhận biết'],
  );
});

test('đề rỗng không lỗi', () => {
  const r = phanTichDe([]);
  assert.equal(r.tongCau, 0);
  assert.equal(r.tomTat, 'tot');
  assert.equal(r.thoiGian.uocTinhPhut, 0);
});

test('CauHoi của app dùng thẳng được (kiểm tra kiểu khi chạy tsc)', () => {
  const q: CauHoi = {
    id: 'g1', dang: 'nhieu_lua_chon', mucDo: 'Nhận biết', noiDung: 'Câu mẫu về lực ma sát nghỉ', phuongAn: ['a', 'b', 'c', 'd'],
    dapAn: 'A', loiGiai: 'x', hinh: null,
    kiemDinh: { trangThai: 'lech', dapAnKiemDinh: 'B', loiGiaiKiemDinh: '', thoiGian: '' },
    figureCheck: { status: 'warn' },
  };
  const asInput: readonly CauPhanTich[] = [q];
  const r = phanTichDe(asInput);
  assert.deepEqual(r.canhBao.find((c) => c.ma === 'can_duyet')!.cauIds, ['g1']);
});
