import test from 'node:test';
import assert from 'node:assert/strict';
import type { CauHinhTronDe, CauHoi } from '../types/exam.ts';
import { BO_CAU_HOI_MAU, BO_CAU_HOI_VAT_LI_HINH_TIKZ } from '../data/sampleQuestions.ts';
import {
  canBangDapAnTracNghiem,
  taoCauTrucKhopNganHang,
  tronBoDeThi,
} from './examShuffler.ts';
import {
  danhGiaChatLuongMotCau,
  danhGiaCongChatLuongDe,
  kiemTraKetQuaMathJSVoiDapAn,
  kiemTraLoiGiaiSach,
  kiemTraPhuongAnTracNghiem,
  kiemTraTinhToanMathJS,
  tinhPhanBoDapAnMC,
} from './qualityGate.ts';

function makeValidMcq(id: string, dapAn: 'A' | 'B' | 'C' | 'D' = 'A'): CauHoi {
  return {
    id,
    dang: 'nhieu_lua_chon',
    mucDo: 'Thông hiểu',
    noiDung: `Một vật chuyển động thẳng đều với vận tốc $10\\text{ m/s}$ trong $2\\text{ s}$ (${id}). Quãng đường vật đi được là:`,
    phuongAn: ['$20\\text{ m}$', '$10\\text{ m}$', '$5\\text{ m}$', '$40\\text{ m}$'],
    dapAn,
    loiGiai: 'Quãng đường là $s = v \\cdot t = 10 \\cdot 2 = 20\\text{ m}$.',
    hinh: null,
    kiemDinh: {
      trangThai: 'khop',
      dapAnKiemDinh: dapAn,
      loiGiaiKiemDinh: 'Quãng đường là $s = 10 \\cdot 2 = 20\\text{ m}$.',
      thoiGian: '2026-12-15T00:00:00.000Z',
    },
  };
}

test('Yêu cầu 3: Quét sạch từ ngữ nháp/xin lỗi trong lời giải (Câu 9 mẫu lỗi)', () => {
  const dirty = kiemTraLoiGiaiSach(
    'Ta tính được $s = 20\\text{ m}$. Chờ đã, kiểm tra lại phép tính trước đó, xin lỗi vì nhầm số.',
  );
  assert.equal(dirty.sach, false);
  assert.ok(dirty.cumViPham.includes('chờ đã'));
  assert.ok(dirty.cumViPham.includes('kiểm tra lại'));
  assert.ok(dirty.cumViPham.includes('xin lỗi'));

  const clean = kiemTraLoiGiaiSach(
    'Áp dụng công thức $s = v_0 t + \\frac{1}{2}at^2 = 0 + 0{,}5 \\cdot 2 \\cdot 4^2 = 16\\text{ m}$.',
  );
  assert.equal(clean.sach, true);
  assert.deepEqual(clean.cumViPham, []);
});

test('Yêu cầu 2: Phát hiện phương án trùng lặp hoặc thiếu đáp án đúng trong 4 phương án A-D', () => {
  const duplicateOptQ: CauHoi = {
    ...makeValidMcq('dup1', 'A'),
    phuongAn: ['$20\\text{ m}$', '$20\\text{ m}$', '$10\\text{ m}$', '$5\\text{ m}$'],
  };
  const resDup = kiemTraPhuongAnTracNghiem(duplicateOptQ);
  assert.equal(resDup.hopLe, false);
  assert.match(resDup.loi.join(' '), /trùng lặp/);

  const differentUnitsOk: CauHoi = {
    ...makeValidMcq('unit1', 'A'),
    phuongAn: ['$20\\text{ m}$', '$20\\text{ km}$', '$10\\text{ m}$', '$5\\text{ m}$'],
  };
  assert.equal(kiemTraPhuongAnTracNghiem(differentUnitsOk).hopLe, true);

  const invalidAnsLetter: CauHoi = {
    ...makeValidMcq('badans', 'A'),
    dapAn: 'E',
  };
  assert.equal(kiemTraPhuongAnTracNghiem(invalidAnsLetter).hopLe, false);
});

test('Yêu cầu 1 (mathjs): Bắt được các lỗi tính toán Câu 9, 11, 12, 20, 21 trong đề mẫu thật', () => {
  // Câu 9/12: Lời giải ra 20 m nhưng 4 phương án không có 20 m
  const cau9: CauHoi = {
    id: 'real_c9',
    dang: 'nhieu_lua_chon',
    mucDo: 'Thông hiểu',
    noiDung: 'Tính quãng đường vật đi được sau $2\\text{ s}$.',
    phuongAn: ['$12\\text{ m}$', '$15\\text{ m}$', '$18\\text{ m}$', '$25\\text{ m}$'],
    dapAn: 'B',
    loiGiai: 'Chờ đã, tính lại: $s = 10 \\cdot 2 = 20\\text{ m}$.',
    hinh: null,
  };
  const eval9 = danhGiaChatLuongMotCau(cau9, 8);
  assert.equal(eval9.trangThai, 'do');
  assert.match(eval9.loi.join(' | '), /chờ đã/);
  assert.match(eval9.loi.join(' | '), /không có phương án nào khớp/);

  // Câu 11: Công thức ghi 133,3 nhưng tính ra 116,67
  const cau11: CauHoi = {
    id: 'real_c11',
    dang: 'tra_loi_ngan',
    mucDo: 'Vận dụng',
    noiDung: 'Tính quãng đường.',
    phuongAn: [],
    dapAn: '133,3',
    loiGiai: 'Ta có $s = \\frac{350}{3} = 133{,}3\\text{ m}$.',
    hinh: null,
  };
  const check11 = kiemTraTinhToanMathJS(cau11);
  assert.equal(check11.hopLe, false);
  assert.match(check11.loi.join(' '), /116\.666/);

  // Câu 20: Giá trị đáp án gốc (2) lệch giá trị giải độc lập (1) -> Vàng 'Nghi ngờ' (không gắn lỗi Đỏ sai chữ cái)
  const cau20: CauHoi = {
    id: 'real_c20',
    dang: 'tra_loi_ngan',
    mucDo: 'Vận dụng',
    noiDung: 'Tìm vận tốc ban đầu.',
    phuongAn: [],
    dapAn: '2 m/s',
    finalValue: 2,
    finalUnit: 'm/s',
    loiGiai: 'Giải hệ phương trình thu được $v_0 = 2\\text{ m/s}$.',
    hinh: null,
    kiemDinh: {
      trangThai: 'nghi_ngo',
      dapAnKiemDinh: '1 m/s',
      loiGiaiKiemDinh: 'Giải độc lập ra 1 m/s.',
      finalValue: 1,
      finalUnit: 'm/s',
      thoiGian: '2026-12-16T00:00:00.000Z',
    },
  };
  const eval20 = danhGiaChatLuongMotCau(cau20, 19);
  assert.equal(eval20.trangThai, 'vang');
  assert.equal(eval20.nhanTrangThai, 'nghi_ngo');
  assert.match(eval20.canhBao.join(' '), /Nghi ngờ/);

  // Câu 21: Đáp án t = 5 s không thỏa phương trình cấu trúc 3*t^2 + 10*t - 100 = 0
  const cau21: CauHoi = {
    id: 'real_c21',
    dang: 'tu_luan',
    mucDo: 'Vận dụng cao',
    noiDung: 'Tìm thời điểm hai xe gặp nhau.',
    phuongAn: [],
    dapAn: 't = 5 s',
    loiGiai: 'Phương trình gặp nhau: $3t^2 + 10t - 100 = 0$. Vậy $t = 5\\text{ s}$.',
    equations: ['3*t^2 + 10*t - 100 = 0'],
    roots: { t: 5 },
    hinh: null,
  };
  const check21 = kiemTraTinhToanMathJS(cau21);
  assert.equal(check21.hopLe, false);
  assert.match(check21.loi.join(' '), /không thỏa phương trình/);

  // Kiểm chứng hàm mathjs so khớp biểu thức từ kiểm định độc lập
  const cleanShort: CauHoi = {
    id: 'short_ok',
    dang: 'tra_loi_ngan',
    mucDo: 'Thông hiểu',
    noiDung: 'Tính vận tốc trung bình khi đi $100\\text{ m}$ trong $5\\text{ s}$.',
    phuongAn: [],
    dapAn: '20',
    loiGiai: '$v = \\frac{100}{5} = 20\\text{ m/s}$.',
    hinh: null,
  };
  const mjOk = kiemTraKetQuaMathJSVoiDapAn(cleanShort, ['100 / 5'], '20');
  assert.equal(mjOk.khopMathJS, true);
  assert.deepEqual(mjOk.ketQuaMathJS, [20]);

  const mjBad = kiemTraKetQuaMathJSVoiDapAn(cleanShort, ['100 / 4'], '20');
  assert.equal(mjBad.khopMathJS, false);
});

test('Yêu cầu 5: Phân bố đáp án A, B, C, D sau khi trộn/cân bằng nằm trong khoảng 15%-35%', () => {
  // Tạo 12 câu toàn bộ là đáp án A (tái hiện lỗi thực tế 12/12 câu đều là A)
  const twelveAs: CauHoi[] = Array.from({ length: 12 }, (_, i) =>
    makeValidMcq(`mc_${i + 1}`, 'A'),
  );
  const beforeDist = tinhPhanBoDapAnMC(twelveAs);
  assert.equal(beforeDist.canBang, false);
  assert.equal(beforeDist.phanTram.A, 100);

  // Cân bằng trên ngân hàng câu hỏi
  const balancedBank = canBangDapAnTracNghiem(twelveAs, 'TEST-BAL');
  const afterBankDist = tinhPhanBoDapAnMC(balancedBank);
  assert.equal(afterBankDist.canBang, true);
  for (const l of ['A', 'B', 'C', 'D'] as const) {
    assert.ok(
      afterBankDist.phanTram[l] >= 15 && afterBankDist.phanTram[l] <= 35,
      `Kỳ vọng ${l} từ 15-35%, nhận ${afterBankDist.phanTram[l]}%`,
    );
  }

  // Trộn 4 mã đề với 12 câu nhiều lựa chọn -> mọi mã đề đều giữ A/B/C/D 15%-35% và trỏ đúng phương án $20 m$
  const cfg: CauHinhTronDe = {
    maMauCauTruc: 'tuy_chinh',
    phan: taoCauTrucKhopNganHang(twelveAs),
    soMaDe: 4,
    maDeBatDau: 101,
    hatGiong: 'BALANCED-SEED',
    tronCau: true,
    tronPhuongAn: true,
    tronYDungSai: false,
    giuTheoMucDo: false,
    giuNhomChungHinh: false,
    cauGhimIds: [],
  };
  const variants = tronBoDeThi(twelveAs, cfg);
  for (const v of variants) {
    const mapped = v.tatCaCauHoi.map((item) => ({
      ...makeValidMcq(item.cauHoiGocId),
      phuongAn: item.phuongAn,
      dapAn: item.dapAn,
    }));
    const vDist = tinhPhanBoDapAnMC(mapped);
    assert.equal(vDist.canBang, true);
    for (const q of v.tatCaCauHoi) {
      const idx = ['A', 'B', 'C', 'D'].indexOf(q.dapAn);
      assert.ok(idx >= 0);
      assert.match(q.phuongAn[idx], /20/);
    }
  }
});

test('Yêu cầu 7: Đề mẫu sạch đạt chuẩn xuất (datChuanXuat = true); có 1 câu đỏ là khóa xuất', () => {
  const sampleReport = danhGiaCongChatLuongDe(BO_CAU_HOI_MAU);
  assert.equal(sampleReport.soDo, 0);
  assert.equal(sampleReport.datChuanXuat, true);

  const physicsReport = danhGiaCongChatLuongDe(BO_CAU_HOI_VAT_LI_HINH_TIKZ);
  assert.equal(physicsReport.soDo, 0);
  assert.equal(physicsReport.datChuanXuat, true);

  const poisoned: CauHoi[] = [
    ...BO_CAU_HOI_MAU,
    {
      ...makeValidMcq('bad_gate', 'A'),
      loiGiai: 'Khoan đã, hãy giả sử lại số liệu.',
    },
  ];
  const badReport = danhGiaCongChatLuongDe(poisoned);
  assert.equal(badReport.soDo, 1);
  assert.equal(badReport.datChuanXuat, false);
});
