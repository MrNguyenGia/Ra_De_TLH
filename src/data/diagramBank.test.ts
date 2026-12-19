import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KHO_MAU_HINH,
  hopNhatVaKiemTraThongSo,
  layDanhSachMauTheoMon,
  taoThongSoMacDinh,
  timMauHinhTheoMa,
} from './diagramBank.ts';

const VIETNAMESE_DIACRITICS_RE =
  /[ÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚĂĐĨŨƠàáâãèéêìíòóôõùúăđĩũơƯĂẠẢẤẦẨẪẬẮẰẲẴẶẸẺẼẾỀỂỄỆỈỊỌỎỐỒỔỖỘỚỜỞỠỢỤỦỨỪỬỮỰỲỴÝỶỸưăạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵýỷỹ]/;

test('Kho mẫu hình có đủ 135 mẫu thuộc 3 môn Toán, Vật lí, Hóa học (gồm 116 mẫu FigureLibrary)', () => {
  assert.equal(KHO_MAU_HINH.length, 135);
  assert.equal(layDanhSachMauTheoMon('Toán').length, 5);
  assert.equal(layDanhSachMauTheoMon('Vật lí').length, 124);
  assert.equal(layDanhSachMauTheoMon('Hóa học').length, 6);

  const codes = new Set(KHO_MAU_HINH.map((m) => m.ma));
  assert.equal(codes.size, KHO_MAU_HINH.length);

  for (const mau of KHO_MAU_HINH) {
    assert.ok(mau.ma.length > 0);
    assert.ok(mau.ten.length > 0);
    assert.ok(mau.linhVuc.length > 0);
    assert.ok(Array.isArray(mau.thongSo));
    assert.equal(typeof mau.dieuKienHopLe, 'function');
    assert.equal(typeof mau.sinhMaTikZ, 'function');

    const defaults = taoThongSoMacDinh(mau);
    const check = mau.dieuKienHopLe(defaults);
    assert.equal(
      check.hopLe,
      true,
      `Thông số mặc định của ${mau.ma} phải hợp lệ: ${check.loi}`,
    );

    const tikz = mau.sinhMaTikZ(defaults);
    const hasValidEnv =
      (tikz.includes('\\begin{tikzpicture}') && tikz.includes('\\end{tikzpicture}')) ||
      (tikz.includes('\\begin{circuitikz}') && tikz.includes('\\end{circuitikz}')) ||
      tikz.includes('\\chemfig{');
    assert.ok(hasValidEnv, `Mã TikZ của ${mau.ma} không hợp lệ`);
  }
});

test('5 mẫu mới hỗ trợ TikZJax không chứa chữ tiếng Việt có dấu trong hình', () => {
  const newCodes = [
    'TOAN_BANG_BIEN_THIEN_BAC_3',
    'LI_MACH_RLC_NOI_TIEP',
    'LI_DO_THI_DAO_DONG',
    'HOA_CAU_TAO_ESTER',
    'HOA_GIAN_DO_NANG_LUONG',
  ];
  for (const code of newCodes) {
    const mau = timMauHinhTheoMa(code)!;
    assert.ok(mau, `Phải tồn tại mẫu ${code}`);
    assert.equal(mau.suDungTikZJax, true);
    const tikz = mau.sinhMaTikZ(taoThongSoMacDinh(mau));
    assert.equal(
      VIETNAMESE_DIACRITICS_RE.test(tikz),
      false,
      `Hình ${code} không được chứa tiếng Việt có dấu`,
    );
  }
});

test('Điều kiện hợp lệ từ chối các trường hợp sai toán/lí/hóa (cũ và mới)', () => {
  const parabol = timMauHinhTheoMa('TOAN_PARABOL')!;
  assert.equal(parabol.dieuKienHopLe({ ...taoThongSoMacDinh(parabol), a: 0 }).hopLe, false);

  const tamGiac = timMauHinhTheoMa('TOAN_TAM_GIAC')!;
  assert.equal(
    tamGiac.dieuKienHopLe({ ...taoThongSoMacDinh(tamGiac), ab: 1, ac: 2, bc: 10 }).hopLe,
    false,
  );

  const duongTron = timMauHinhTheoMa('TOAN_DUONG_TRON_TIEP_TUYEN')!;
  assert.equal(
    duongTron.dieuKienHopLe({ ...taoThongSoMacDinh(duongTron), banKinh: 5, khoangCach: 4 }).hopLe,
    false,
  );

  const thauKinh = timMauHinhTheoMa('LI_THAU_KINH_HOI_TU')!;
  assert.equal(
    thauKinh.dieuKienHopLe({ ...taoThongSoMacDinh(thauKinh), tieuCu: 20, khoangCachVat: 20 }).hopLe,
    false,
  );

  const chuanDo = timMauHinhTheoMa('HOA_DO_THI_CHUAN_DO')!;
  assert.equal(
    chuanDo.dieuKienHopLe({ ...taoThongSoMacDinh(chuanDo), pHBanDau: 8, pHTuongDuong: 7 }).hopLe,
    false,
  );

  const nguyenTu = timMauHinhTheoMa('HOA_MO_HINH_NGUYEN_TU')!;
  assert.equal(
    nguyenTu.dieuKienHopLe({ ...taoThongSoMacDinh(nguyenTu), soHieuZ: 25 }).hopLe,
    false,
  );

  const pin = timMauHinhTheoMa('HOA_PIN_DIEN_HOA')!;
  assert.equal(
    pin.dieuKienHopLe({ ...taoThongSoMacDinh(pin), cucAm: 'Cu', cucDuong: 'Cu' }).hopLe,
    false,
  );

  const bbt = timMauHinhTheoMa('TOAN_BANG_BIEN_THIEN_BAC_3')!;
  assert.equal(bbt.dieuKienHopLe({ ...taoThongSoMacDinh(bbt), heSoA: 0 }).hopLe, false);
  assert.equal(bbt.dieuKienHopLe({ ...taoThongSoMacDinh(bbt), x1: 3, x2: 1 }).hopLe, false);
  assert.equal(
    bbt.dieuKienHopLe({ ...taoThongSoMacDinh(bbt), heSoA: 1, y1: -5, y2: 4 }).hopLe,
    false,
  );

  const rlc = timMauHinhTheoMa('LI_MACH_RLC_NOI_TIEP')!;
  assert.equal(rlc.dieuKienHopLe({ ...taoThongSoMacDinh(rlc), r: 0 }).hopLe, false);

  const daoDong = timMauHinhTheoMa('LI_DO_THI_DAO_DONG')!;
  assert.equal(daoDong.dieuKienHopLe({ ...taoThongSoMacDinh(daoDong), chuKi: -1 }).hopLe, false);

  const ester = timMauHinhTheoMa('HOA_CAU_TAO_ESTER')!;
  assert.equal(
    ester.dieuKienHopLe({ ...taoThongSoMacDinh(ester), gocR: 'Metyl có dấu' }).hopLe,
    false,
  );

  const nangLuong = timMauHinhTheoMa('HOA_GIAN_DO_NANG_LUONG')!;
  assert.equal(
    nangLuong.dieuKienHopLe({ ...taoThongSoMacDinh(nangLuong), eHoatHoa: 90 }).hopLe,
    false,
  );
});

test('hopNhatVaKiemTraThongSo ép kiểu đúng và sinh mã TikZ chứa giá trị mới', () => {
  const res = hopNhatVaKiemTraThongSo('TOAN_PARABOL', {
    a: '-2',
    b: '4',
    c: '1',
    xMin: '-1',
    xMax: '3',
  });
  assert.equal(res.ketQua.hopLe, true);
  assert.equal(res.thongSo.a, -2);
  const tikz = res.mau!.sinhMaTikZ(res.thongSo);
  assert.ok(tikz.includes('-2*(\\x)^2'));
});
