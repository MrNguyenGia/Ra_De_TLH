import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DANH_SACH_KHOA,
  KICH_THUOC_MANH,
  chiaManh,
  docThongTinSaoLuu,
  khoiPhucTuMay,
  saoLuuLenMay,
  xoaSaoLuuTrenMay,
  _tenTaiLieu,
  type KhoCucBo,
  type KhoDamMay,
} from './cloudStore.ts';

function khoGia(): KhoDamMay & { db: Map<string, Record<string, unknown>>; ghiLoi?: string } {
  const db = new Map<string, Record<string, unknown>>();
  const o: KhoDamMay & { db: typeof db; ghiLoi?: string } = {
    db,
    async ghi(uid, ten, dl) {
      if (o.ghiLoi && ten.includes(o.ghiLoi)) throw new Error('mất mạng');
      // mô phỏng giới hạn 1 MiB/tài liệu của Firestore
      assert.ok(Buffer.byteLength(JSON.stringify(dl), 'utf8') < 1_048_576, 'tài liệu vượt 1 MiB');
      db.set(`${uid}/${ten}`, JSON.parse(JSON.stringify(dl)));
    },
    async doc(uid, ten) {
      return db.get(`${uid}/${ten}`) ?? null;
    },
    async xoa(uid, ten) {
      db.delete(`${uid}/${ten}`);
    },
  };
  return o;
}
function cucBoGia(init: Record<string, string> = {}): KhoCucBo & { m: Map<string, string> } {
  const m = new Map(Object.entries(init));
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}

test('chiaManh: ghép lại đúng, không cắt đôi cặp thay thế', () => {
  const s = 'ab😀cd😀😀' + 'x'.repeat(10);
  for (const n of [1, 2, 3, 4, 5, 7]) {
    const manh = chiaManh(s, n);
    assert.equal(manh.join(''), s, `n=${n}`);
    for (const m of manh) {
      if (m.length > 0) assert.ok(!/[\ud800-\udbff]$/.test(m) || n === 1, `n=${n} cắt đôi: ${JSON.stringify(m)}`);
    }
  }
  assert.deepEqual(chiaManh(''), ['']);
});

test('sao lưu rồi khôi phục: giống hệt, kể cả dữ liệu lớn chia nhiều mảnh và chữ Việt', async () => {
  const kho = khoGia();
  const lon = JSON.stringify(Array.from({ length: 8000 }, (_, i) => ({ id: i, noiDung: `Câu ${i}: Một vật chuyển động thẳng đều, tính vận tốc $v=\\frac{s}{t}$ ✓ ặ ữ` })));
  assert.ok(lon.length > KICH_THUOC_MANH * 2);
  const nguon = cucBoGia({
    rade_toan_li_hoa_questions_v1: lon,
    rade_toan_li_hoa_config_v1: '{"mon":"Vật lí"}',
    rade_toan_li_hoa_header_v1: '',
    rade_grading_local_v1: 'KHÔNG ĐƯỢC LƯU',
    khoa_la: 'KHÔNG ĐƯỢC LƯU',
  });
  const kq = await saoLuuLenMay(kho, 'u1', nguon, () => '2026-12-28T10:00:00.000Z');
  assert.equal(kq.soKhoa, 3);
  assert.ok(kq.soManh >= 5);
  assert.deepEqual(kq.boQua, []);
  // không có khóa lạ / dữ liệu chấm điểm trên mây
  for (const k of kho.db.keys()) assert.ok(!/grading|khoa_la/.test(k), k);
  const dich = cucBoGia({ rade_toan_li_hoa_questions_v1: 'cũ' });
  const kp = await khoiPhucTuMay(kho, 'u1', dich);
  assert.equal(kp.soKhoa, 3);
  assert.equal(dich.m.get('rade_toan_li_hoa_questions_v1'), lon);
  assert.equal(dich.m.get('rade_toan_li_hoa_config_v1'), '{"mon":"Vật lí"}');
  assert.equal(dich.m.get('rade_toan_li_hoa_header_v1'), '');
  assert.equal(dich.m.has('rade_grading_local_v1'), false);
  assert.equal(dich.m.has('khoa_la'), false);
  const tt = await docThongTinSaoLuu(kho, 'u1');
  assert.deepEqual(tt, { capNhat: '2026-12-28T10:00:00.000Z', soKhoa: 3 });
});

test('mỗi người dùng một ngăn riêng; người khác không thấy bản của u1', async () => {
  const kho = khoGia();
  await saoLuuLenMay(kho, 'u1', cucBoGia({ rade_toan_li_hoa_config_v1: 'A' }));
  const dich = cucBoGia();
  const kp = await khoiPhucTuMay(kho, 'u2', dich);
  assert.equal(kp.khongCoBan, true);
  assert.equal(dich.m.size, 0);
  assert.equal(await docThongTinSaoLuu(kho, 'u2'), null);
});

test('dữ liệu co lại: mảnh thừa của lần lưu trước bị dọn, và không tự xóa khóa chỉ còn trên mây', async () => {
  const kho = khoGia();
  const lon = 'x'.repeat(KICH_THUOC_MANH * 2 + 10);
  await saoLuuLenMay(kho, 'u1', cucBoGia({ rade_toan_li_hoa_questions_v1: lon, rade_toan_li_hoa_config_v1: 'cfg' }));
  assert.ok(kho.db.has('u1/' + _tenTaiLieu.manh('rade_toan_li_hoa_questions_v1', 2)));
  // lần 2: questions nhỏ lại, config không còn trong máy
  await saoLuuLenMay(kho, 'u1', cucBoGia({ rade_toan_li_hoa_questions_v1: 'nho' }));
  assert.equal(kho.db.has('u1/' + _tenTaiLieu.manh('rade_toan_li_hoa_questions_v1', 1)), false);
  assert.equal(kho.db.has('u1/' + _tenTaiLieu.manh('rade_toan_li_hoa_questions_v1', 2)), false);
  const dich = cucBoGia();
  await khoiPhucTuMay(kho, 'u1', dich);
  assert.equal(dich.m.get('rade_toan_li_hoa_questions_v1'), 'nho');
  assert.equal(dich.m.get('rade_toan_li_hoa_config_v1'), 'cfg'); // vẫn còn trên mây
});

test('đứt mạng giữa chừng khi sao lưu: bản cũ trên mây vẫn khôi phục được (meta ghi cuối)', async () => {
  const kho = khoGia();
  await saoLuuLenMay(kho, 'u1', cucBoGia({ rade_toan_li_hoa_config_v1: 'BAN_CU' }), () => 'T1');
  kho.ghiLoi = 'meta';
  await assert.rejects(saoLuuLenMay(kho, 'u1', cucBoGia({ rade_toan_li_hoa_config_v1: 'BAN_MOI' }), () => 'T2'));
  kho.ghiLoi = undefined;
  const info = await docThongTinSaoLuu(kho, 'u1');
  assert.equal(info?.capNhat, 'T1');
});

test('khôi phục: thiếu mảnh hoặc sai độ dài thì KHÔNG ghi gì vào máy', async () => {
  const kho = khoGia();
  const lon = 'y'.repeat(KICH_THUOC_MANH + 5);
  await saoLuuLenMay(kho, 'u1', cucBoGia({ rade_toan_li_hoa_config_v1: 'ok', rade_toan_li_hoa_questions_v1: lon }));
  kho.db.delete('u1/' + _tenTaiLieu.manh('rade_toan_li_hoa_questions_v1', 1));
  const dich = cucBoGia({ rade_toan_li_hoa_config_v1: 'GIU_NGUYEN' });
  await assert.rejects(khoiPhucTuMay(kho, 'u1', dich), /Thiếu dữ liệu/);
  assert.equal(dich.m.get('rade_toan_li_hoa_config_v1'), 'GIU_NGUYEN');
  // sai độ dài
  kho.db.set('u1/' + _tenTaiLieu.manh('rade_toan_li_hoa_questions_v1', 1), { noiDung: 'z' });
  kho.db.set('u1/' + _tenTaiLieu.manh('rade_toan_li_hoa_config_v1', 0), { noiDung: 'oK-sai' });
  await assert.rejects(khoiPhucTuMay(kho, 'u1', dich), /không đủ/);
  assert.equal(dich.m.get('rade_toan_li_hoa_config_v1'), 'GIU_NGUYEN');
});

test('bản meta hỏng / khóa lạ trong meta bị bỏ qua; chưa đăng nhập thì từ chối', async () => {
  const kho = khoGia();
  kho.db.set('u1/meta', { phienBan: 2, capNhat: 'x', khoa: {} });
  await assert.rejects(khoiPhucTuMay(kho, 'u1', cucBoGia()), /hỏng/);
  kho.db.set('u1/meta', { phienBan: 1, capNhat: 'x', khoa: { khoa_doc_hai: { soManh: 1, doDai: 1, capNhat: 'x' }, rade_toan_li_hoa_config_v1: { soManh: 1, doDai: 2, capNhat: 'x' } } });
  kho.db.set('u1/k_khoa_doc_hai__0', { noiDung: 'x' });
  kho.db.set('u1/' + _tenTaiLieu.manh('rade_toan_li_hoa_config_v1', 0), { noiDung: 'ok' });
  const dich = cucBoGia();
  const kp = await khoiPhucTuMay(kho, 'u1', dich);
  assert.equal(kp.soKhoa, 1);
  assert.equal(dich.m.has('khoa_doc_hai'), false);
  await assert.rejects(saoLuuLenMay(kho, '', cucBoGia()), /đăng nhập/);
  await assert.rejects(khoiPhucTuMay(kho, '', cucBoGia()), /đăng nhập/);
});

test('xóa bản trên mạng: sạch mọi mảnh và meta', async () => {
  const kho = khoGia();
  await saoLuuLenMay(kho, 'u1', cucBoGia({ rade_toan_li_hoa_questions_v1: 'x'.repeat(KICH_THUOC_MANH + 1), rade_toan_li_hoa_config_v1: 'c' }));
  await saoLuuLenMay(kho, 'u2', cucBoGia({ rade_toan_li_hoa_config_v1: 'của người khác' }));
  const n = await xoaSaoLuuTrenMay(kho, 'u1');
  assert.equal(n, 3);
  assert.deepEqual([...kho.db.keys()].filter((k) => k.startsWith('u1/')), []);
  assert.ok([...kho.db.keys()].some((k) => k.startsWith('u2/')));
});

test('danh sách khóa không chứa dữ liệu chấm điểm và không trùng lặp', () => {
  const ks = DANH_SACH_KHOA.map((k) => k.khoa);
  assert.equal(new Set(ks).size, ks.length);
  assert.ok(ks.every((k) => !/grading|hocsinh|student/i.test(k)));
});
