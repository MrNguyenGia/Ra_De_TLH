import test from 'node:test';
import assert from 'node:assert/strict';
import type { CauHoi } from '../types/exam.ts';
import {
  compareFinal,
  isCheckableEquation,
  isTrivialAssignment,
  kiemTraPhuongTrinhCauTruc,
  toBase,
} from './verifyRules.ts';
import {
  danhGiaChatLuongMotCau,
  danhGiaCongChatLuongDe,
  kiemTraTinhToanMathJS,
  soSanhKiemDinhDocLap,
} from './qualityGate.ts';

test('verifyRules: nhận diện phép gán đơn giản và phương trình kiểm tra được', () => {
  assert.equal(isTrivialAssignment('t = 0'), true);
  assert.equal(isTrivialAssignment('n = 10'), true);
  assert.equal(isTrivialAssignment('v_0 = 2.5'), true);
  assert.equal(isTrivialAssignment('3*t^2 + 10*t - 100 = 0'), false);

  assert.equal(isCheckableEquation('t = 0'), false);
  assert.equal(isCheckableEquation('n = 10'), false);
  assert.equal(isCheckableEquation('3*t^2 + 10*t - 100 = 0'), true);
  assert.equal(isCheckableEquation('v = 10 + 2*t'), true);
});

test('verifyRules: quy đổi đơn vị SI và compareFinal (1e-6 vs 1e-2, đơn vị khác chiều)', () => {
  assert.equal(toBase(100, 'cm').value, 1);
  assert.equal(compareFinal(100, 'cm', 1, 'm').ok, true);
  assert.equal(compareFinal(72, 'km/h', 20, 'm/s').ok, true);
  assert.equal(compareFinal(10, 'm', 100, 'm').ok, false);

  const wrongDim = compareFinal(10, 'm', 10, 's');
  assert.equal(wrongDim.ok, false);
  assert.equal(wrongDim.reason, 'Khác loại đơn vị');

  assert.equal(compareFinal(4.34, '', 4.3405, '', false).ok, false);
  assert.equal(compareFinal(4.34, '', 4.3405, '', true).ok, true);
});

test('verifyRules: KHÔNG báo nhầm t = 0 + t = 8 và n = 10 vs 0.2', () => {
  const qTimeZero: CauHoi = {
    id: 'no_false_t0',
    dang: 'tra_loi_ngan',
    mucDo: 'Thông hiểu',
    noiDung: 'Một xe khởi hành lúc $t = 0$. Sau $t = 8\\text{ s}$ xe dừng lại. Tính thời gian chuyển động.',
    phuongAn: [],
    dapAn: '8 s',
    loiGiai: 'Tại thời điểm ban đầu $t = 0$, xe bắt đầu tăng tốc. Thời điểm dừng là $t = 8\\text{ s}$.',
    equations: ['t = 0'],
    roots: { t: 8 },
    hinh: null,
  };
  const checkT0 = kiemTraTinhToanMathJS(qTimeZero);
  assert.equal(checkT0.hopLe, true);
  assert.deepEqual(checkT0.loi, []);

  const qMolMismatchFalse: CauHoi = {
    id: 'no_false_n10',
    dang: 'tra_loi_ngan',
    mucDo: 'Vận dụng',
    noiDung: 'Tính số mol khí khi biết hiệu suất và hệ số.',
    phuongAn: [],
    dapAn: 'n = 10',
    loiGiai: 'Số mol ban đầu là $n = 0{,}2\\text{ mol}$, hệ số nhân $n = 10$.',
    hinh: null,
  };
  const checkN = kiemTraTinhToanMathJS(qMolMismatchFalse);
  assert.equal(checkN.hopLe, true);
  assert.deepEqual(checkN.loi, []);
});

test('verifyRules: bắt đúng lỗi phương trình có cấu trúc (equations & roots)', () => {
  const bad = kiemTraPhuongTrinhCauTruc(['3*t^2 + 10*t - 100 = 0'], { t: 5 }, false);
  assert.equal(bad.hopLe, false);
  assert.equal(bad.daKiemTra, true);
  assert.match(bad.loi[0], /không thỏa phương trình/);

  const goodRounded = kiemTraPhuongTrinhCauTruc(
    ['3*t^2 + 10*t - 100 = 0'],
    { t: 4.34 },
    true,
  );
  assert.equal(goodRounded.hopLe, true);
  assert.equal(goodRounded.daKiemTra, true);
});

test('soSanhKiemDinhDocLap & danhGiaChatLuongMotCau: lệch số cho Vàng Nghi ngờ, Giữ nguyên chuyển Xanh', () => {
  const q: CauHoi = {
    id: 'suspect_1',
    dang: 'tra_loi_ngan',
    mucDo: 'Vận dụng',
    noiDung: 'Tính công suất tiêu thụ.',
    phuongAn: [],
    dapAn: '10',
    finalValue: 10,
    finalUnit: 'W',
    loiGiai: 'Công suất $P = 10\\text{ W}$.',
    hinh: null,
  };

  const cmp = soSanhKiemDinhDocLap(q, {
    dapAn: '100 W',
    finalValue: 100,
    finalUnit: 'W',
    conclusion: 'Kết quả là 100 W.',
    duKienHopLe: true,
  });
  assert.equal(cmp.trangThai, 'nghi_ngo');
  assert.equal(cmp.giaTriGoc, '10 W');
  assert.equal(cmp.giaTriDocLap, '100 W');

  const withSuspect: CauHoi = {
    ...q,
    kiemDinh: {
      trangThai: cmp.trangThai,
      dapAnKiemDinh: '100 W',
      loiGiaiKiemDinh: 'Kết quả là 100 W.',
      finalValue: 100,
      finalUnit: 'W',
      thoiGian: '2026-12-16T00:00:00.000Z',
    },
  };

  const evalSuspect = danhGiaChatLuongMotCau(withSuspect, 0);
  assert.equal(evalSuspect.trangThai, 'vang');
  assert.equal(evalSuspect.nhanTrangThai, 'nghi_ngo');
  assert.match(evalSuspect.canhBao.join(' '), /10 W.*100 W/);

  const report = danhGiaCongChatLuongDe([withSuspect]);
  assert.equal(report.soDo, 0);
  assert.equal(report.soVang, 1);
  assert.equal(report.soNghiNgo, 1);
  assert.equal(report.datChuanXuat, true);

  // Teacher clicks "Giữ nguyên"
  const kept: CauHoi = {
    ...withSuspect,
    kiemDinh: {
      ...withSuspect.kiemDinh!,
      trangThai: 'khop',
      giuNguyenBoiGiaoVien: true,
    },
  };
  const evalKept = danhGiaChatLuongMotCau(kept, 0);
  assert.equal(evalKept.trangThai, 'xanh');
});
