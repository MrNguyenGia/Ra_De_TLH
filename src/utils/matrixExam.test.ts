import assert from 'node:assert/strict';
import test from 'node:test';
import type { CauHoi, ChuDeTaiLieu, DangCauHoi, DongMaTran, PhanCauTrucDe } from '../types/exam.ts';
import {
  chiaKeHoachThanhNhom,
  chuanHoaBangChuDe,
  dongBoMaTranVoiChuDe,
  kiemTraMaTranDeThi,
  taoBangDacTa,
  taoDongMaTranRong,
  taoKeHoachSinhTuMaTran,
  taoPhanMaTranKhopCauTrucHienCo,
  taoTaiLieuWordHoanChinh,
  xuatBangDacTaCSV,
} from './matrixExam.ts';
import { chuanHoaDanhSachCauHoi } from './questionSchema.ts';

const SAMPLE_TOPICS: ChuDeTaiLieu[] = [
  {
    id: 'cd1',
    maChuDe: 'CD1',
    tenChuDe: 'Ứng dụng đạo hàm',
    yeuCauCanDat: 'Xét được tính đơn điệu và cực trị của hàm số',
    congThuc: "$y' = 0$",
    daiLuong: 'Hàm số, cực trị',
    dangBaiThuongGap: 'Tìm khoảng đồng biến, nghịch biến',
    nguonThamChieu: 'PDF trang 1-2',
  },
  {
    id: 'cd2',
    maChuDe: 'CD2',
    tenChuDe: 'Nguyên hàm - Tích phân',
    yeuCauCanDat: 'Tính được tích phân cơ bản và ứng dụng diện tích',
    congThuc: '$\\int_a^b f(x)dx$',
    daiLuong: 'Cận tích phân, diện tích',
    dangBaiThuongGap: 'Tính tích phân hàm đa thức',
    nguonThamChieu: 'Word đoạn 3',
  },
];

const STRUCTURE_10PT: Record<DangCauHoi, PhanCauTrucDe> = {
  nhieu_lua_chon: { dang: 'nhieu_lua_chon', soCau: 4, diemPhan: 4 },
  dung_sai: { dang: 'dung_sai', soCau: 2, diemPhan: 4 },
  tra_loi_ngan: { dang: 'tra_loi_ngan', soCau: 1, diemPhan: 1 },
  tu_luan: { dang: 'tu_luan', soCau: 1, diemPhan: 1 },
};

function makeValidMatrix(): DongMaTran[] {
  const r1 = taoDongMaTranRong(SAMPLE_TOPICS[0]);
  r1.oTheoMucDo['Nhận biết'].nhieu_lua_chon = 2;
  r1.oTheoMucDo['Thông hiểu'].dung_sai = 1;
  r1.oTheoMucDo['Vận dụng'].tra_loi_ngan = 1;

  const r2 = taoDongMaTranRong(SAMPLE_TOPICS[1]);
  r2.oTheoMucDo['Nhận biết'].nhieu_lua_chon = 2;
  r2.oTheoMucDo['Thông hiểu'].dung_sai = 1;
  r2.oTheoMucDo['Vận dụng'].tu_luan = 1;

  return [r1, r2];
}

test('dongBoMaTranVoiChuDe giữ lại số câu đã nhập khi sửa tên chủ đề', () => {
  const initial = makeValidMatrix();
  const updatedTopics: ChuDeTaiLieu[] = [
    { ...SAMPLE_TOPICS[0], tenChuDe: 'Đạo hàm nâng cao' },
    {
      id: 'cd3',
      maChuDe: 'CD3',
      tenChuDe: 'Chủ đề mới',
      yeuCauCanDat: '',
      congThuc: '',
      daiLuong: '',
      dangBaiThuongGap: '',
    },
  ];
  const synced = dongBoMaTranVoiChuDe(updatedTopics, initial);
  assert.equal(synced.length, 2);
  assert.equal(synced[0].tenChuDe, 'Đạo hàm nâng cao');
  assert.equal(synced[0].oTheoMucDo['Nhận biết'].nhieu_lua_chon, 2);
  assert.equal(synced[1].oTheoMucDo['Nhận biết'].nhieu_lua_chon, 0);
});

test('kiemTraMaTranDeThi báo đạt và tính đúng tỉ lệ % cho ma trận khớp 10 điểm', () => {
  const res = kiemTraMaTranDeThi(makeValidMatrix(), 3, STRUCTURE_10PT);
  assert.equal(res.hopLe, true);
  assert.equal(res.loi.length, 0);
  assert.equal(res.tongCauMaTran, 8);
  assert.equal(res.tongDiemCauTruc, 10);

  // Nhận biết: 4/8 câu = 50%, 4/10đ = 40%
  const nb = res.theoMucDo.find((m) => m.mucDo === 'Nhận biết');
  assert.ok(nb);
  assert.equal(nb.soCau, 4);
  assert.equal(nb.phanTramCau, 50);
  assert.equal(nb.phanTramDiem, 40);
});

test('kiemTraMaTranDeThi phát hiện lệch số câu hoặc lệch tổng điểm 10', () => {
  const rows = makeValidMatrix();
  rows[0].oTheoMucDo['Nhận biết'].nhieu_lua_chon = 3; // lệch +1
  const badStructure = {
    ...STRUCTURE_10PT,
    tu_luan: { dang: 'tu_luan' as const, soCau: 1, diemPhan: 2 }, // tổng = 11đ
  };
  const res = kiemTraMaTranDeThi(rows, 3, badStructure);
  assert.equal(res.hopLe, false);
  assert.ok(res.loi.some((msg) => msg.includes('10 điểm')));
  assert.ok(res.loi.some((msg) => msg.includes('thừa 1 câu')));
});

test('taoKeHoachSinhTuMaTran và taoPhanMaTranKhopCauTrucHienCo hoạt động chính xác', () => {
  const rows = makeValidMatrix();
  const plan = taoKeHoachSinhTuMaTran(rows, SAMPLE_TOPICS, 3);
  assert.equal(plan.length, 6);
  assert.equal(plan[0].maOMaTran, 'CD1-NB-NL');

  const fitted = taoPhanMaTranKhopCauTrucHienCo(rows, 3, STRUCTURE_10PT);
  assert.equal(fitted.nhieu_lua_chon.soCau, 4);
  assert.equal(
    fitted.nhieu_lua_chon.diemPhan +
      fitted.dung_sai.diemPhan +
      fitted.tra_loi_ngan.diemPhan +
      fitted.tu_luan.diemPhan,
    10,
  );
});

test('chuanHoaDanhSachCauHoi giữ nguyên maOMaTran, nguonTaiLieu và cờ vàng ngoaiTaiLieu', () => {
  const normalized = chuanHoaDanhSachCauHoi([
    {
      dang: 'nhieu_lua_chon',
      mucDo: 'Nhận biết',
      noiDung: 'Câu hỏi mới theo tài liệu $f(x) = x^3$.',
      phuongAn: ['1', '2', '3', '4'],
      dapAn: 'A',
      loiGiai: 'Giải thích.',
      maOMaTran: 'CD1-NB-NL',
      nguonTaiLieu: 'PDF trang 2, mục 1',
      ngoaiTaiLieu: true,
      ghiChuPhamVi: 'Có dùng thêm bất đẳng thức Cô-si',
      hinh: { maMau: 'NONE', thongSoJson: '{}' },
    },
  ]);

  assert.equal(normalized.length, 1);
  assert.equal(normalized[0].maOMaTran, 'CD1-NB-NL');
  assert.equal(normalized[0].nguonTaiLieu, 'PDF trang 2, mục 1');
  assert.equal(normalized[0].ngoaiTaiLieu, true);
  assert.equal(normalized[0].ghiChuPhamVi, 'Có dùng thêm bất đẳng thức Cô-si');
});

test('taoBangDacTa, xuất Word (.doc) và CSV bảng đặc tả điền sẵn đầy đủ', () => {
  const rows = makeValidMatrix();
  const questions: CauHoi[] = [
    {
      id: 'q1',
      dang: 'nhieu_lua_chon',
      mucDo: 'Nhận biết',
      noiDung: 'Câu hỏi 1',
      phuongAn: ['1', '2', '3', '4'],
      dapAn: 'A',
      loiGiai: 'LG 1',
      hinh: null,
      maOMaTran: 'CD1-NB-NL',
      nguonTaiLieu: 'PDF trang 1',
      ngoaiTaiLieu: false,
    },
    {
      id: 'q2',
      dang: 'tu_luan',
      mucDo: 'Vận dụng',
      noiDung: 'Câu tự luận ngoài tài liệu',
      phuongAn: [],
      dapAn: '5',
      loiGiai: 'LG 2',
      hinh: null,
      maOMaTran: 'CD2-VD-TL',
      nguonTaiLieu: 'Mở rộng chuyên đề tích phân',
      ngoaiTaiLieu: true,
    },
  ];

  const spec = taoBangDacTa(SAMPLE_TOPICS, rows, 3, STRUCTURE_10PT, questions);
  assert.ok(spec.length >= 6);
  const first = spec.find((s) => s.maOMaTran === 'CD1-NB-NL');
  assert.ok(first);
  assert.equal(first.viTriCauHoi, 'Câu 1');
  assert.equal(first.nguonTaiLieu, 'PDF trang 1');

  const last = spec.find((s) => s.maOMaTran === 'CD2-VD-TL');
  assert.ok(last);
  assert.equal(last.ngoaiTaiLieu, true);

  const check = kiemTraMaTranDeThi(rows, 3, STRUCTURE_10PT);
  const docHtml = taoTaiLieuWordHoanChinh({
    tieuDe: 'ĐỀ KIỂM TRA TOÁN 12',
    mon: 'Toán',
    lop: 'Lớp 12',
    chuDeList: chuanHoaBangChuDe(SAMPLE_TOPICS),
    rows,
    soMucDo: 3,
    phanCauTruc: STRUCTURE_10PT,
    kiemTra: check,
    bangDacTa: spec,
    questions,
  });
  assert.ok(docHtml.includes('IV. BẢNG ĐẶC TẢ ĐỀ KIỂM TRA'));
  assert.ok(docHtml.includes('CD1-NB-NL'));

  const csv = xuatBangDacTaCSV(spec);
  assert.ok(csv.includes('Mã ô ma trận'));
  assert.ok(csv.includes('Ngoài tài liệu'));
});

test('chiaKeHoachThanhNhom chia đề 21 câu thành các lượt <= 7 câu và bảo toàn tổng từng ô', () => {
  const plan21 = [
    {
      maOMaTran: 'CD1-NB-NL',
      maChuDe: 'CD1',
      tenChuDe: 'Chủ đề 1',
      yeuCauCanDat: '',
      congThuc: '',
      mucDo: 'Nhận biết' as const,
      dang: 'nhieu_lua_chon' as const,
      soCau: 10,
    },
    {
      maOMaTran: 'CD2-TH-NL',
      maChuDe: 'CD2',
      tenChuDe: 'Chủ đề 2',
      yeuCauCanDat: '',
      congThuc: '',
      mucDo: 'Thông hiểu' as const,
      dang: 'nhieu_lua_chon' as const,
      soCau: 5,
    },
    {
      maOMaTran: 'CD3-VD-TL',
      maChuDe: 'CD3',
      tenChuDe: 'Chủ đề 3',
      yeuCauCanDat: '',
      congThuc: '',
      mucDo: 'Vận dụng' as const,
      dang: 'tu_luan' as const,
      soCau: 6,
    },
  ];

  const batches = chiaKeHoachThanhNhom(plan21, 7);
  assert.equal(batches.length, 3);
  const batchSums = batches.map((b) => b.reduce((s, item) => s + item.soCau, 0));
  assert.deepEqual(batchSums, [7, 7, 7]);

  const byCell = new Map<string, number>();
  for (const b of batches) {
    for (const item of b) {
      byCell.set(item.maOMaTran, (byCell.get(item.maOMaTran) || 0) + item.soCau);
    }
  }
  assert.equal(byCell.get('CD1-NB-NL'), 10);
  assert.equal(byCell.get('CD2-TH-NL'), 5);
  assert.equal(byCell.get('CD3-VD-TL'), 6);
});
