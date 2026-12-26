import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chenCongThucVaoChuoi,
  chuanHoaDanhSachCauHoi,
  kiemTraCauHinhTaoDe,
  tongSoCauHoi,
} from './questionSchema.ts';

test('tongSoCauHoi và kiemTraCauHinhTaoDe kiểm tra hợp lệ đúng', () => {
  assert.equal(
    tongSoCauHoi({
      nhieu_lua_chon: 2,
      dung_sai: 1,
      tra_loi_ngan: 1,
      tu_luan: 1,
    }),
    5,
  );

  assert.equal(
    kiemTraCauHinhTaoDe({
      mon: 'Toán',
      lop: 'Lớp 10',
      chuDe: 'Hàm số bậc hai',
      soCauTheoDang: { nhieu_lua_chon: 2, dung_sai: 0, tra_loi_ngan: 0, tu_luan: 0 },
      mucDoDuocChon: ['Nhận biết'],
      tuDongGanHinh: true,
    }).hopLe,
    true,
  );

  assert.equal(
    kiemTraCauHinhTaoDe({
      mon: 'Toán',
      lop: 'Lớp 10',
      chuDe: '',
      soCauTheoDang: { nhieu_lua_chon: 2, dung_sai: 0, tra_loi_ngan: 0, tu_luan: 0 },
      mucDoDuocChon: ['Nhận biết'],
      tuDongGanHinh: true,
    }).hopLe,
    false,
  );

  assert.equal(
    kiemTraCauHinhTaoDe({
      mon: 'Vật lí',
      lop: 'Lớp 11',
      chuDe: 'Mạch điện',
      soCauTheoDang: { nhieu_lua_chon: 0, dung_sai: 0, tra_loi_ngan: 0, tu_luan: 0 },
      mucDoDuocChon: ['Thông hiểu'],
      tuDongGanHinh: true,
    }).hopLe,
    false,
  );
});

test('chuanHoaDanhSachCauHoi chuyển JSON Gemini kèm hinh thongSoJson thành CauHoi chuẩn', () => {
  const normalized = chuanHoaDanhSachCauHoi([
    {
      dang: 'nhieu_lua_chon',
      mucDo: 'Thông hiểu',
      noiDung: 'Tìm đỉnh của parabol $y = 2x^2 - 4x + 1$.',
      phuongAn: ['$I(1; -1)$', '$I(-1; 7)$', '$I(1; 1)$', '$I(2; 1)$'],
      dapAn: 'A',
      loiGiai: 'Hoành độ đỉnh $x_I = 1$.',
      hinh: {
        maMau: 'TOAN_PARABOL',
        thongSoJson: '{"a": 2, "b": -4, "c": 1, "xMin": -1, "xMax": 3}',
      },
    },
    {
      dang: 'tra_loi_ngan',
      mucDo: 'Vận dụng',
      noiDung: 'Tính $2 + 3$.',
      phuongAn: [],
      dapAn: '5',
      loiGiai: '$2 + 3 = 5$.',
      hinh: {
        maMau: 'NONE',
        thongSoJson: '{}',
      },
    },
  ]);

  assert.equal(normalized.length, 2);
  assert.equal(normalized[0].hinh?.maMau, 'TOAN_PARABOL');
  assert.equal(normalized[0].hinh?.thongSo.a, 2);
  assert.equal(normalized[1].hinh, null);
});

test('chenCongThucVaoChuoi chèn công thức tại vị trí con trỏ với khoảng trắng gọn gàng', () => {
  const res = chenCongThucVaoChuoi('Tính giá trị của biểu thức', '$\\frac{a}{b}$', 13, 13);
  assert.equal(res.text, 'Tính giá trị $\\frac{a}{b}$ của biểu thức');
  assert.ok(res.nextCursor > 13);
});

test('chuanHoaDanhSachCauHoi hỗ trợ CUSTOM_TIKZ gắn nhãn Cần duyệt và nhận diện mẫu tự lưu', () => {
  const customMau = {
    ma: 'TU_TAO_HINH_CHOP',
    ten: 'Hình chóp tự lưu',
    mon: 'Toán' as const,
    linhVuc: 'Hình học không gian',
    moTa: 'Mẫu tự lưu',
    thongSo: [
      {
        key: 'tyLe',
        ten: 'Tỉ lệ',
        kieu: 'number' as const,
        macDinh: 1,
        moTa: 'Tỉ lệ',
      },
    ],
    moTaDieuKien: 'tyLe > 0',
    dieuKienHopLe: (p: Record<string, unknown>) =>
      Number(p.tyLe) > 0 ? { hopLe: true } : { hopLe: false, loi: 'tyLe <= 0' },
    sinhMaTikZ: () => '\\begin{tikzpicture}\\draw (0,0)--(1,1);\\end{tikzpicture}',
  };

  const normalized = chuanHoaDanhSachCauHoi(
    [
      {
        dang: 'tu_luan',
        mucDo: 'Vận dụng',
        noiDung: 'Cho hình chóp tam giác đều $S.ABC$.',
        phuongAn: [],
        dapAn: '$V = \\frac{a^3\\sqrt{2}}{12}$',
        loiGiai: 'Áp dụng công thức thể tích.',
        hinh: {
          maMau: 'CUSTOM_TIKZ',
          thongSoJson: '{}',
          maTikZTuViet:
            '```latex\n\\begin{tikzpicture}\n\\draw (0,0)--(2,0)--(1,2)--cycle;\n\\end{tikzpicture}\n```',
          texPackages: '',
          moTaHinh: 'Hình chóp S.ABC',
        },
      },
      {
        dang: 'nhieu_lua_chon',
        mucDo: 'Thông hiểu',
        noiDung: 'Câu hỏi dùng mẫu tự lưu.',
        phuongAn: ['A', 'B', 'C', 'D'],
        dapAn: 'A',
        loiGiai: 'Giải thích.',
        hinh: {
          maMau: 'TU_TAO_HINH_CHOP',
          thongSoJson: '{"tyLe": 1.2}',
        },
      },
    ],
    [customMau],
  );

  assert.equal(normalized[0].hinh?.maMau, 'CUSTOM_TIKZ');
  assert.equal(normalized[0].hinh?.canDuyet, true);
  assert.equal(
    normalized[0].hinh?.maTikZTuViet,
    '\\begin{tikzpicture}\n\\draw (0,0)--(2,0)--(1,2)--cycle;\n\\end{tikzpicture}',
  );
  assert.equal(normalized[1].hinh?.maMau, 'TU_TAO_HINH_CHOP');
  assert.equal(normalized[1].hinh?.thongSo.tyLe, 1.2);
});

test('chuanHoaDanhSachCauHoi chuẩn hóa saiLam dạng object/mảng, cắt 80 ký tự và bỏ qua câu cũ', () => {
  const longDesc = 'Lỗi tính toán rất dài '.repeat(6).trim();
  const normalized = chuanHoaDanhSachCauHoi([
    {
      dang: 'nhieu_lua_chon',
      mucDo: 'Thông hiểu',
      noiDung: 'Câu hỏi có saiLam dạng object.',
      phuongAn: ['A', 'B', 'C', 'D'],
      dapAn: 'A',
      loiGiai: 'Giải.',
      saiLam: { '1': 'Quên đổi đơn vị', '2': longDesc, '9': 'Khóa ngoài phạm vi' },
      hinh: { maMau: 'NONE', thongSoJson: '{}' },
    },
    {
      dang: 'nhieu_lua_chon',
      mucDo: 'Thông hiểu',
      noiDung: 'Câu hỏi có saiLam dạng mảng.',
      phuongAn: ['A', 'B', 'C', 'D'],
      dapAn: 'B',
      loiGiai: 'Giải.',
      saiLam: [
        { chiSo: 0, moTa: 'Nhầm dấu' },
        { chiSo: 3, moTa: 'Thiếu hệ số 1/2' },
      ],
      hinh: { maMau: 'NONE', thongSoJson: '{}' },
    },
    {
      dang: 'tra_loi_ngan',
      mucDo: 'Nhận biết',
      noiDung: 'Câu cũ không có saiLam.',
      phuongAn: [],
      dapAn: '4',
      loiGiai: 'Giải.',
      hinh: { maMau: 'NONE', thongSoJson: '{}' },
    },
  ]);

  assert.equal(normalized[0].saiLam?.['1'], 'Quên đổi đơn vị');
  assert.equal(normalized[0].saiLam?.['2']?.length, 80);
  assert.equal(normalized[0].saiLam?.['9'], undefined);
  assert.deepEqual(normalized[1].saiLam, { '0': 'Nhầm dấu', '3': 'Thiếu hệ số 1/2' });
  assert.equal(normalized[2].saiLam, undefined);
});


