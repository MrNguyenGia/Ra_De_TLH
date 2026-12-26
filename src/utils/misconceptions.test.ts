import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chuanHoaSaiLam,
  tongHopSaiLamLop,
  xuatSaiLamCsv,
} from './misconceptions.ts';
import type { HocSinhDaCham, KhoaMaDe } from './gradingStats.ts';
import type { CauHoi } from '../types/exam.ts';

test('chuanHoaSaiLam chấp nhận cả object lẫn array và giới hạn 80 ký tự', () => {
  const fromObj = chuanHoaSaiLam({
    '1': '  Quên đổi cm sang m  ',
    '2': 'a'.repeat(120),
    '9': 'không hợp lệ',
  });
  assert.equal(fromObj?.['1'], 'Quên đổi cm sang m');
  assert.equal(fromObj?.['2']?.length, 80);
  assert.equal(fromObj?.['9'], undefined);

  const fromArr = chuanHoaSaiLam([
    { chiSo: 1, moTa: 'Sai dấu' },
    { chiSo: 3, moTa: 'Nhầm công thức' },
  ]);
  assert.deepEqual(fromArr, { '1': 'Sai dấu', '3': 'Nhầm công thức' });
  assert.equal(chuanHoaSaiLam({}), undefined);
});

test('tongHopSaiLamLop gộp cùng nhãn sai lầm qua nhiều câu (3 câu, 30 học sinh)', () => {
  const khoa: KhoaMaDe = {
    maDe: '101',
    cauHoi: [
      { cauHoiGocId: 'c1', dang: 'nhieu_lua_chon', dapAn: 'A', diemToiDa: 1 },
      { cauHoiGocId: 'c2', dang: 'nhieu_lua_chon', dapAn: 'A', diemToiDa: 1 },
      { cauHoiGocId: 'c3', dang: 'nhieu_lua_chon', dapAn: 'C', diemToiDa: 1 },
    ],
  };

  const cauHoiGoc: CauHoi[] = [
    {
      id: 'c1',
      dang: 'nhieu_lua_chon',
      mucDo: 'Nhận biết',
      noiDung: 'Câu 1',
      phuongAn: ['a', 'b', 'c', 'd'],
      dapAn: 'A',
      loiGiai: '',
      hinh: null,
      saiLam: { '1': 'Quên đổi đơn vị!', '2': 'Sai dấu trừ' },
    },
    {
      id: 'c2',
      dang: 'nhieu_lua_chon',
      mucDo: 'Thông hiểu',
      noiDung: 'Câu 2',
      phuongAn: ['a', 'b', 'c', 'd'],
      dapAn: 'A',
      loiGiai: '',
      hinh: null,
      saiLam: { '1': 'quên đổi đơn vị', '3': 'Nhầm vận tốc trung bình' },
    },
    {
      id: 'c3',
      dang: 'nhieu_lua_chon',
      mucDo: 'Vận dụng',
      noiDung: 'Câu 3',
      phuongAn: ['a', 'b', 'c', 'd'],
      dapAn: 'C',
      loiGiai: '',
      hinh: null,
      // Câu cũ không có saiLam vẫn xử lý bình thường
    },
  ];

  const daCham: HocSinhDaCham[] = Array.from({ length: 30 }, (_, i) => {
    const chon1 = i < 10 ? 'B' : i < 15 ? 'C' : 'A';
    const chon2 = i < 8 ? 'B' : 'A';
    const chon3 = i < 20 ? 'C' : 'D';
    return {
      hoTen: `HS ${i + 1}`,
      maDe: '101',
      tong: 0,
      diemToiDa: 3,
      theoDang: { nhieu_lua_chon: 0, dung_sai: 0, tra_loi_ngan: 0, tu_luan: 0 },
      chiTiet: [
        { cauHoiGocId: 'c1', dang: 'nhieu_lua_chon', diem: chon1 === 'A' ? 1 : 0, diemToiDa: 1, trangThai: chon1 === 'A' ? 'dung' : 'sai', chon: chon1 },
        { cauHoiGocId: 'c2', dang: 'nhieu_lua_chon', diem: chon2 === 'A' ? 1 : 0, diemToiDa: 1, trangThai: chon2 === 'A' ? 'dung' : 'sai', chon: chon2 },
        { cauHoiGocId: 'c3', dang: 'nhieu_lua_chon', diem: chon3 === 'C' ? 1 : 0, diemToiDa: 1, trangThai: chon3 === 'C' ? 'dung' : 'sai', chon: chon3 },
      ],
    };
  });

  const res = tongHopSaiLamLop(daCham, [khoa], cauHoiGoc);
  assert.equal(res.phoBienNhat[0].khoa, 'quên đổi đơn vị');
  assert.equal(res.phoBienNhat[0].soLuotMac, 18); // 10 ở c1 + 8 ở c2
  assert.equal(res.phoBienNhat[0].soCauLienQuan, 2);
  assert.equal(res.theoCau['c1'][1].tyLe, 33.3);
  assert.equal(res.theoCau['c1'][1].saiLam, 'Quên đổi đơn vị!');
  assert.equal(res.theoCau['c3'][2].laDapAnDung, true);
});

test('xuatSaiLamCsv chống chèn công thức CSV (=, +, -, @)', () => {
  const csv = xuatSaiLamCsv([
    {
      khoa: 'sum',
      nhanHienThi: '=SUM(A1:A2)',
      soLuotMac: 5,
      soCauLienQuan: 1,
      cauGocIds: ['c1'],
    },
  ]);
  assert.ok(csv.includes("'=SUM(A1:A2)"));
});
