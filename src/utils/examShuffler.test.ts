import test from 'node:test';
import assert from 'node:assert/strict';
import type { CauHinhTronDe, CauHoi, HinhCauHoi } from '../types/exam.ts';
import {
  MAU_CAU_TRUC_DE,
  kiemTraCauHinhTronDe,
  taoBangDapAn,
  taoCauHinhTronDeMacDinh,
  taoCauTrucKhopNganHang,
  taoPhanTuMau,
  tinhDiemDungSai,
  tinhTongDiemCauTruc,
  tronBoDeThi,
  xuatBangDapAnCSV,
  xuatBangDapAnTSV,
} from './examShuffler.ts';

function makeMcq(id: string, mucDo: CauHoi['mucDo'], hinh: HinhCauHoi | null = null): CauHoi {
  return {
    id,
    dang: 'nhieu_lua_chon',
    mucDo,
    noiDung: `Câu hỏi ${id}`,
    phuongAn: [`A. Giá trị ${id}-1`, `B. Giá trị ${id}-2`, `C. Giá trị ${id}-3`, `D. Giá trị ${id}-4`],
    dapAn: 'B',
    loiGiai: `Đáp án đúng là ${id}-2`,
    hinh,
  };
}

function makeTf(id: string, mucDo: CauHoi['mucDo'] = 'Thông hiểu'): CauHoi {
  return {
    id,
    dang: 'dung_sai',
    mucDo,
    noiDung: `Phát biểu đúng sai ${id}`,
    phuongAn: [
      `a) Ý đúng 1 (${id})`,
      `b) Ý sai 2 (${id})`,
      `c) Ý đúng 3 (${id})`,
      `d) Ý sai 4 (${id})`,
    ],
    dapAn: 'a: Đúng, b: Sai, c: Đúng, d: Sai',
    loiGiai: 'Giải thích từng ý.',
    hinh: null,
  };
}

function makeShort(id: string, mucDo: CauHoi['mucDo'] = 'Vận dụng'): CauHoi {
  return {
    id,
    dang: 'tra_loi_ngan',
    mucDo,
    noiDung: `Trả lời ngắn ${id}`,
    phuongAn: [],
    dapAn: `42`,
    loiGiai: 'Tính ra 42.',
    hinh: null,
  };
}

test('6 mẫu cấu trúc đề tồn tại và các mẫu chuẩn có tổng điểm đúng bằng 10', () => {
  assert.equal(MAU_CAU_TRUC_DE.length, 6);
  const expectedNames = [
    'TN Toán (12/4/6)',
    'TN Lí-Hóa (18/4/6)',
    '3-2-2-3',
    '7-3',
    '100% trắc nghiệm',
    'Tùy chỉnh',
  ];
  assert.deepEqual(
    MAU_CAU_TRUC_DE.map((m) => m.ten),
    expectedNames,
  );
  for (const mau of MAU_CAU_TRUC_DE) {
    assert.equal(tinhTongDiemCauTruc(mau.phan), 10, `Mẫu ${mau.ten} phải có tổng điểm = 10`);
  }
});

test('Chấm điểm Đúng/Sai đúng quy tắc 10% - 25% - 50% - 100%', () => {
  assert.equal(tinhDiemDungSai(0, 1), 0);
  assert.equal(tinhDiemDungSai(1, 1), 0.1);
  assert.equal(tinhDiemDungSai(2, 1), 0.25);
  assert.equal(tinhDiemDungSai(3, 1), 0.5);
  assert.equal(tinhDiemDungSai(4, 1), 1);

  // Thang 2 điểm mỗi câu
  assert.equal(tinhDiemDungSai(1, 2), 0.2);
  assert.equal(tinhDiemDungSai(2, 2), 0.5);
  assert.equal(tinhDiemDungSai(3, 2), 1);
  assert.equal(tinhDiemDungSai(4, 2), 2);
});

test('kiemTraCauHinhTronDe từ chối tổng điểm khác 10 hoặc thiếu câu hỏi trong ngân hàng', () => {
  const bank: CauHoi[] = [makeMcq('q1', 'Nhận biết'), makeMcq('q2', 'Thông hiểu')];
  const cfg = taoCauHinhTronDeMacDinh(bank);
  assert.equal(kiemTraCauHinhTronDe(cfg, bank).hopLe, true);

  const wrongSum: CauHinhTronDe = {
    ...cfg,
    phan: {
      ...cfg.phan,
      nhieu_lua_chon: { dang: 'nhieu_lua_chon', soCau: 2, diemPhan: 9.5 },
    },
  };
  const r1 = kiemTraCauHinhTronDe(wrongSum, bank);
  assert.equal(r1.hopLe, false);
  assert.match(r1.loi || '', /10/);

  const tooManyQuestions: CauHinhTronDe = {
    ...cfg,
    phan: {
      ...cfg.phan,
      nhieu_lua_chon: { dang: 'nhieu_lua_chon', soCau: 5, diemPhan: 10 },
    },
  };
  const r2 = kiemTraCauHinhTronDe(tooManyQuestions, bank);
  assert.equal(r2.hopLe, false);
});

test('Trộn mã đề có tính tất định theo mã hạt giống (cùng seed ra kết quả giống hệt)', () => {
  const bank: CauHoi[] = [
    makeMcq('m1', 'Nhận biết'),
    makeMcq('m2', 'Thông hiểu'),
    makeMcq('m3', 'Vận dụng'),
    makeMcq('m4', 'Vận dụng cao'),
    makeTf('tf1', 'Thông hiểu'),
    makeShort('sh1', 'Vận dụng'),
  ];
  const cfg: CauHinhTronDe = {
    maMauCauTruc: 'tuy_chinh',
    phan: taoCauTrucKhopNganHang(bank),
    soMaDe: 4,
    maDeBatDau: 101,
    hatGiong: 'SEED-42',
    tronCau: true,
    tronPhuongAn: true,
    tronYDungSai: true,
    giuTheoMucDo: false,
    giuNhomChungHinh: false,
    cauGhimIds: [],
  };

  const run1 = tronBoDeThi(bank, cfg);
  const run2 = tronBoDeThi(bank, cfg);
  assert.deepEqual(run1, run2);

  const runDiffSeed = tronBoDeThi(bank, { ...cfg, hatGiong: 'SEED-99' });
  assert.notDeepEqual(run1, runDiffSeed);
});

test('Trộn phương án A-D và ý a-d ánh xạ lại đáp án chính xác và không lặp tiền tố', () => {
  const mcq = makeMcq('m1', 'Nhận biết'); // DapAn Goc: B => "Giá trị m1-2"
  const tf = makeTf('tf1', 'Thông hiểu'); // a: Đúng, b: Sai, c: Đúng, d: Sai
  const bank = [mcq, tf];

  const cfg: CauHinhTronDe = {
    maMauCauTruc: 'tuy_chinh',
    phan: taoCauTrucKhopNganHang(bank),
    soMaDe: 6,
    maDeBatDau: 201,
    hatGiong: 'OPT-SHUFFLE',
    tronCau: false,
    tronPhuongAn: true,
    tronYDungSai: true,
    giuTheoMucDo: false,
    giuNhomChungHinh: false,
    cauGhimIds: [],
  };

  const variants = tronBoDeThi(bank, cfg);
  for (const v of variants) {
    const qMcq = v.tatCaCauHoi[0];
    const ansIdx = ['A', 'B', 'C', 'D'].indexOf(qMcq.dapAn);
    assert.ok(ansIdx >= 0, `Đáp án phải thuộc A-D, nhận ${qMcq.dapAn}`);
    assert.equal(qMcq.phuongAn[ansIdx], 'Giá trị m1-2');
    assert.equal(qMcq.phuongAn.some((opt) => /^[A-D]\.\s/.test(opt)), false);

    const qTf = v.tatCaCauHoi[1];
    assert.match(qTf.phuongAn[0], /^a\) Ý /);
    assert.match(qTf.phuongAn[1], /^b\) Ý /);
    // Check that each statement labeled true in dapAn is indeed an "Ý đúng" statement
    const parts = qTf.dapAn.split(',').map((s) => s.trim());
    assert.equal(parts.length, 4);
    parts.forEach((p, idx) => {
      const isTrue = p.endsWith('Đúng');
      if (isTrue) {
        assert.match(qTf.phuongAn[idx], /Ý đúng/);
      } else {
        assert.match(qTf.phuongAn[idx], /Ý sai/);
      }
    });
  }
});

test('Ghim câu giữ nguyên vị trí câu được ghim và giữ theo mức độ bảo toàn thứ tự độ khó', () => {
  const bank: CauHoi[] = [
    makeMcq('nb1', 'Nhận biết'),
    makeMcq('nb2', 'Nhận biết'),
    makeMcq('th1', 'Thông hiểu'),
    makeMcq('vd1', 'Vận dụng'),
    makeMcq('vdc1', 'Vận dụng cao'),
  ];
  const cfg: CauHinhTronDe = {
    maMauCauTruc: 'tuy_chinh',
    phan: {
      nhieu_lua_chon: { dang: 'nhieu_lua_chon', soCau: 5, diemPhan: 10 },
      dung_sai: { dang: 'dung_sai', soCau: 0, diemPhan: 0 },
      tra_loi_ngan: { dang: 'tra_loi_ngan', soCau: 0, diemPhan: 0 },
      tu_luan: { dang: 'tu_luan', soCau: 0, diemPhan: 0 },
    },
    soMaDe: 5,
    maDeBatDau: 101,
    hatGiong: 'DIFF-PIN',
    tronCau: true,
    tronPhuongAn: false,
    tronYDungSai: false,
    giuTheoMucDo: true,
    giuNhomChungHinh: false,
    cauGhimIds: ['th1'], // index 2 in bank
  };

  const variants = tronBoDeThi(bank, cfg);
  const rankMap: Record<CauHoi['mucDo'], number> = {
    'Nhận biết': 0,
    'Thông hiểu': 1,
    'Vận dụng': 2,
    'Vận dụng cao': 3,
  };

  for (const v of variants) {
    // Pinned question th1 stays at index 2 (Câu 3)
    assert.equal(v.tatCaCauHoi[2].cauHoiGocId, 'th1');
    assert.equal(v.tatCaCauHoi[2].duocGhim, true);
    // Difficulty order remains non-decreasing across the part
    const ranks = v.tatCaCauHoi.map((q) => rankMap[q.mucDo]);
    for (let i = 1; i < ranks.length; i++) {
      assert.ok(ranks[i] >= ranks[i - 1], `Expected non-decreasing difficulty ranks: ${ranks}`);
    }
  }
});

test('Giữ nhóm câu chung hình luôn xếp các câu cùng hình liền kề nhau', () => {
  const sharedDiagram: HinhCauHoi = {
    maMau: 'TOAN_PARABOL',
    thongSo: { a: 1, b: -2, c: -3 },
  };
  const bank: CauHoi[] = [
    makeMcq('h1', 'Nhận biết', sharedDiagram),
    makeMcq('rieng1', 'Thông hiểu', null),
    makeMcq('h2', 'Vận dụng', { maMau: 'TOAN_PARABOL', thongSo: { c: -3, a: 1, b: -2 } }),
    makeMcq('rieng2', 'Thông hiểu', null),
    makeMcq('rieng3', 'Vận dụng', null),
  ];

  const cfg: CauHinhTronDe = {
    maMauCauTruc: 'tuy_chinh',
    phan: {
      nhieu_lua_chon: { dang: 'nhieu_lua_chon', soCau: 5, diemPhan: 10 },
      dung_sai: { dang: 'dung_sai', soCau: 0, diemPhan: 0 },
      tra_loi_ngan: { dang: 'tra_loi_ngan', soCau: 0, diemPhan: 0 },
      tu_luan: { dang: 'tu_luan', soCau: 0, diemPhan: 0 },
    },
    soMaDe: 8,
    maDeBatDau: 301,
    hatGiong: 'GROUP-FIG',
    tronCau: true,
    tronPhuongAn: false,
    tronYDungSai: false,
    giuTheoMucDo: false,
    giuNhomChungHinh: true,
    cauGhimIds: [],
  };

  const variants = tronBoDeThi(bank, cfg);
  for (const v of variants) {
    const ids = v.tatCaCauHoi.map((q) => q.cauHoiGocId);
    const idx1 = ids.indexOf('h1');
    const idx2 = ids.indexOf('h2');
    assert.equal(Math.abs(idx1 - idx2), 1, `h1 và h2 phải nằm liền kề, nhận thứ tự ${ids.join(',')}`);
  }
});

test('Xuất bảng đáp án tất cả mã đề dạng bảng, CSV (UTF-8 BOM) và TSV', () => {
  const bank = [makeMcq('m1', 'Nhận biết'), makeTf('tf1'), makeShort('sh1')];
  const cfg: CauHinhTronDe = {
    ...taoCauHinhTronDeMacDinh(bank),
    soMaDe: 3,
    maDeBatDau: 101,
    hatGiong: 'EXPORT-1',
  };
  const variants = tronBoDeThi(bank, cfg);
  const rows = taoBangDapAn(variants);
  assert.equal(rows.length, 3);
  assert.deepEqual(Object.keys(rows[0].dapAnTheoMaDe), ['101', '102', '103']);

  const csv = xuatBangDapAnCSV(variants);
  assert.equal(csv.startsWith('\uFEFF'), true);
  assert.match(csv, /Mã đề 101,Mã đề 102,Mã đề 103/);

  const tsv = xuatBangDapAnTSV(variants);
  assert.match(tsv, /Mã 101\tMã 102\tMã 103/);
  void taoPhanTuMau;
});
