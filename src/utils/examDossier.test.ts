import test from 'node:test';
import assert from 'node:assert/strict';
import type { CauHoi, DangCauHoi, PhanCauTrucDe } from '../types/exam.ts';
import {
  kiemTraTruocKhiXuatHoSo,
  taoHoSoDe,
  xuatHoSoDocxBlob,
} from './examDossier.ts';

function makeCau(over: Partial<CauHoi>): CauHoi {
  return {
    id: over.id ?? 'q1',
    dang: over.dang ?? 'nhieu_lua_chon',
    mucDo: over.mucDo ?? 'Nhận biết',
    noiDung: over.noiDung ?? 'Nội dung câu hỏi',
    phuongAn: over.phuongAn ?? ['1', '2', '3', '4'],
    dapAn: over.dapAn ?? 'A',
    loiGiai: over.loiGiai ?? 'Lời giải mẫu',
    hinh: null,
    lessonTitle: over.lessonTitle ?? 'Bài 1. Chuyển động',
  };
}

const PHAN_10_DIEM: Record<DangCauHoi, PhanCauTrucDe> = {
  nhieu_lua_chon: { dang: 'nhieu_lua_chon', soCau: 2, diemPhan: 3 },
  dung_sai: { dang: 'dung_sai', soCau: 1, diemPhan: 2 },
  tra_loi_ngan: { dang: 'tra_loi_ngan', soCau: 1, diemPhan: 2 },
  tu_luan: { dang: 'tu_luan', soCau: 1, diemPhan: 3 },
};

test('kiemTraTruocKhiXuatHoSo hợp lệ khi đủ điểm 10, khớp số câu và đủ đáp án', () => {
  const ds = [
    makeCau({ id: '1', dang: 'nhieu_lua_chon', dapAn: 'A' }),
    makeCau({ id: '2', dang: 'nhieu_lua_chon', dapAn: 'B' }),
    makeCau({ id: '3', dang: 'dung_sai', dapAn: 'Đ-S-Đ-S', phuongAn: ['a) 1', 'b) 2', 'c) 3', 'd) 4'] }),
    makeCau({ id: '4', dang: 'tra_loi_ngan', dapAn: '5', phuongAn: [] }),
    makeCau({ id: '5', dang: 'tu_luan', dapAn: '5 m/s', phuongAn: [] }),
  ];
  const res = kiemTraTruocKhiXuatHoSo(ds, PHAN_10_DIEM);
  assert.equal(res.hopLe, true);
  assert.equal(res.chanXuat, false);
  assert.equal(res.tongDiem, 10);
});

test('kiemTraTruocKhiXuatHoSo chặn xuất khi thiếu đáp án hoặc tổng điểm khác 10', () => {
  const ds = [
    makeCau({ id: '1', dang: 'nhieu_lua_chon', dapAn: '' }),
    makeCau({ id: '2', dang: 'nhieu_lua_chon', dapAn: 'B' }),
  ];
  const res = kiemTraTruocKhiXuatHoSo(ds, {
    ...PHAN_10_DIEM,
    tu_luan: { dang: 'tu_luan', soCau: 0, diemPhan: 1 },
  });
  assert.equal(res.hopLe, false);
  assert.equal(res.chanXuat, true);
  assert.deepEqual(res.cauThieuDapAn, [1]);
  assert.ok(res.loi.some((l) => l.includes('Câu 1')));
  assert.ok(res.loi.some((l) => l.includes('10 điểm')));
});

test('taoHoSoDe tạo đủ 5 phần, bậc điểm Đúng/Sai đúng CV 7991 và tổng điểm bản đặc tả khớp ma trận', () => {
  const ds = [
    makeCau({ id: '1', dang: 'nhieu_lua_chon', dapAn: 'A' }),
    makeCau({ id: '2', dang: 'nhieu_lua_chon', dapAn: 'B' }),
    makeCau({ id: '3', dang: 'dung_sai', dapAn: 'Đ-Đ-S-S', phuongAn: ['a) 1', 'b) 2', 'c) 3', 'd) 4'] }),
    makeCau({ id: '4', dang: 'tra_loi_ngan', dapAn: '10', phuongAn: [] }),
    makeCau({ id: '5', dang: 'tu_luan', dapAn: 'a = 2 m/s^2', phuongAn: [] }),
  ];
  const hoSo = taoHoSoDe(ds, {
    mon: 'Vật lí',
    lop: 'Lớp 10',
    phanCauTruc: PHAN_10_DIEM,
  });

  assert.equal(hoSo.tongDiem, 10);
  assert.deepEqual(hoSo.bangDiemDungSai, [
    { soYDung: 1, diem: 0.1 },
    { soYDung: 2, diem: 0.25 },
    { soYDung: 3, diem: 0.5 },
    { soYDung: 4, diem: 1 },
  ]);
  const tongDiemDacTa = Math.round(hoSo.banDacTa.reduce((s, d) => s + d.diemToiDa, 0) * 100) / 100;
  assert.equal(tongDiemDacTa, hoSo.tongDiem);
  assert.equal(hoSo.huongDanCham.length, 5);
});

test('xuatHoSoDocxBlob sinh Blob .docx hợp lệ (khởi đầu bằng chữ ký ZIP PK)', async () => {
  const ds = [
    makeCau({ id: '1', dang: 'nhieu_lua_chon', dapAn: 'A' }),
    makeCau({ id: '2', dang: 'nhieu_lua_chon', dapAn: 'B' }),
    makeCau({ id: '3', dang: 'dung_sai', dapAn: 'Đ-S-Đ-S', phuongAn: ['a) 1', 'b) 2', 'c) 3', 'd) 4'] }),
    makeCau({ id: '4', dang: 'tra_loi_ngan', dapAn: '5', phuongAn: [] }),
    makeCau({ id: '5', dang: 'tu_luan', dapAn: '5 m/s', phuongAn: [] }),
  ];
  const hoSo = taoHoSoDe(ds, {
    mon: 'Toán',
    lop: 'Lớp 10',
    phanCauTruc: PHAN_10_DIEM,
  });
  const blob = await xuatHoSoDocxBlob(hoSo);
  assert.ok(blob.size > 1000);
  const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  assert.equal(head[0], 0x50); // 'P'
  assert.equal(head[1], 0x4b); // 'K'
});
