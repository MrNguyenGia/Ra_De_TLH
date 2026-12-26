import test from 'node:test';
import assert from 'node:assert/strict';
import { kiemLoiDe, tachToanHoc, tuSuaCau, tuSuaPhuongAn, tuSuaVanBan, type CauKiem } from './examLint.ts';

const cau = (id: string, noiDung: string, extra: Partial<CauKiem> = {}): CauKiem => ({ id, noiDung, ...extra });
const maCuaCau = (r: ReturnType<typeof kiemLoiDe>, id: string) => r.loi.filter((l) => l.cauId === id).map((l) => l.ma);
const co = (r: ReturnType<typeof kiemLoiDe>, ma: string) => r.loi.some((l) => l.ma === ma);

test('tachToanHoc tách $..$, $$..$$, \\(..\\), \\[..\\] và bỏ qua \\$', () => {
  const { doan, doLe } = tachToanHoc('Giá \\$5 và $x=1$ rồi $$y$$ cùng \\(z\\) hay \\[w\\] hết.');
  assert.equal(doLe, false);
  assert.deepEqual(
    doan.filter((d) => d.toan).map((d) => d.text),
    ['x=1', 'y', 'z', 'w'],
  );
  assert.ok(doan.filter((d) => !d.toan).some((d) => d.text.includes('\\$5')));
});

test('tachToanHoc báo lẻ khi thiếu dấu đóng', () => {
  assert.equal(tachToanHoc('Cho $x=1 và y').doLe, true);
  assert.equal(tachToanHoc('Cho \\(x=1 và y').doLe, true);
  assert.equal(tachToanHoc('Bình thường $x$').doLe, false);
});

test('đề sạch không có lỗi', () => {
  const r = kiemLoiDe([
    cau('1', 'Một vật có khối lượng $m=2{,}5\\,\\mathrm{kg}$ chịu lực $F=10\\,\\mathrm{N}$. Tính gia tốc.', {
      dang: 'nhieu_lua_chon',
      phuongAn: ['$4\\,\\mathrm{m/s^2}$', '$5\\,\\mathrm{m/s^2}$', '$6\\,\\mathrm{m/s^2}$', '$7\\,\\mathrm{m/s^2}$'],
      dapAn: 'A',
      loiGiai: 'Áp dụng $a=F/m$.',
    }),
  ]);
  assert.deepEqual(r.loi, []);
  assert.deepEqual(r.tomTat, { loi: 0, canhBao: 0, goiY: 0 });
});

test('dấu $ lẻ là lỗi nặng', () => {
  const r = kiemLoiDe([cau('1', 'Cho $v=5 m/s và tính quãng đường.')]);
  assert.ok(co(r, 'dollar_le'));
  assert.equal(r.tomTat.loi >= 1, true);
});

test('dấu ngoặc nhọn và left/right lệch', () => {
  assert.ok(co(kiemLoiDe([cau('1', 'Ta có $\\frac{1}{2$')]), 'ngoac_nhon_lech'));
  assert.ok(co(kiemLoiDe([cau('1', 'Ta có $1}$')]), 'ngoac_nhon_lech'));
  assert.ok(!co(kiemLoiDe([cau('1', 'Tập $\\{1;2\\}$')]), 'ngoac_nhon_lech'));
  assert.ok(co(kiemLoiDe([cau('1', 'Ta có $\\left( x + 1$')]), 'left_right_lech'));
  assert.ok(!co(kiemLoiDe([cau('1', 'Ta có $\\left( x + 1 \\right)$')]), 'left_right_lech'));
});

test('% chưa thoát là lỗi, \\% thì không', () => {
  const sai = kiemLoiDe([cau('1', 'Hiệu suất đạt 80% khi chạy.')]);
  assert.ok(co(sai, 'phan_tram_chua_thoat'));
  assert.equal(sai.loi.find((l) => l.ma === 'phan_tram_chua_thoat')?.coTheTuSua, true);
  assert.ok(!co(kiemLoiDe([cau('1', 'Hiệu suất đạt 80\\% khi chạy.')]), 'phan_tram_chua_thoat'));
  assert.ok(co(kiemLoiDe([cau('1', 'Giá trị % tăng')]), 'ky_tu_dac_biet'));
});

test('_ ^ # & ngoài công thức là lỗi; trong công thức và trong bảng thì không', () => {
  assert.ok(co(kiemLoiDe([cau('1', 'Biến v_0 là vận tốc đầu')]), 'ky_tu_dac_biet'));
  assert.ok(!co(kiemLoiDe([cau('1', 'Biến $v_0$ là vận tốc đầu')]), 'ky_tu_dac_biet'));
  assert.ok(co(kiemLoiDe([cau('1', 'Điện trở R & tụ C')]), 'ky_tu_dac_biet'));
  assert.ok(!co(kiemLoiDe([cau('1', '\\begin{tabular}{cc} a & b \\end{tabular}')]), 'ky_tu_dac_biet'));
  assert.ok(!co(kiemLoiDe([cau('1', 'Điện trở R \\& tụ C')]), 'ky_tu_dac_biet'));
  assert.ok(co(kiemLoiDe([cau('1', 'Mục #3')]), 'ky_tu_dac_biet'));
});

test('dấu thập phân lẫn lộn chấm và phẩy trong cùng đề', () => {
  const r = kiemLoiDe([
    cau('1', 'Cho $m=2{,}5\\,\\mathrm{kg}$.'),
    cau('2', 'Cho vận tốc 3.5 m/s.'),
    cau('3', 'Cho lực 4,5 N.'),
  ]);
  const l = r.loi.find((x) => x.ma === 'thap_phan_lan_lon');
  assert.ok(l);
  assert.equal(l!.cauId, null);
  assert.match(l!.thongDiep, /câu: 2/); // chuẩn là dấu phẩy nên câu 2 (dấu chấm) bị nêu
  const r2 = kiemLoiDe([cau('1', 'a 2,5'), cau('2', 'b 3.5')], { dauThapPhanChuan: 'cham' });
  assert.match(r2.loi.find((x) => x.ma === 'thap_phan_lan_lon')!.thongDiep, /câu: 1/);
});

test('chỉ dùng một kiểu thập phân thì không báo; danh sách 1,2,3 không phải thập phân', () => {
  assert.ok(!co(kiemLoiDe([cau('1', 'Có 2,5 kg'), cau('2', 'Có 3,5 kg')]), 'thap_phan_lan_lon'));
  assert.ok(!co(kiemLoiDe([cau('1', 'Chọn số 1,2,3 trong bảng'), cau('2', 'Có 3.5 kg')]), 'thap_phan_lan_lon'));
});

test('dấu phẩy thập phân trong công thức nên là {,}', () => {
  const r = kiemLoiDe([cau('1', 'Cho $g=9,8\\,\\mathrm{m/s^2}$.')]);
  assert.ok(co(r, 'thap_phan_phay_trong_cong_thuc'));
  assert.ok(!co(kiemLoiDe([cau('1', 'Cho $g=9{,}8\\,\\mathrm{m/s^2}$.')]), 'thap_phan_phay_trong_cong_thuc'));
  // nhóm nghìn và danh sách không bị báo nhầm
  assert.ok(!co(kiemLoiDe([cau('1', 'Cho $x\\in\\{1,2,3\\}$.')]), 'thap_phan_phay_trong_cong_thuc'));
  assert.ok(!co(kiemLoiDe([cau('1', 'Cho $n=1,000$.')]), 'thap_phan_phay_trong_cong_thuc'));
});

test('giá trị g khác nhau giữa các câu', () => {
  const r = kiemLoiDe([
    cau('1', 'Lấy $g=10\\,\\mathrm{m/s^2}$. Một vật rơi...'),
    cau('2', 'Lấy g = 9,8 m/s2. Vật ném lên...'),
    cau('3', 'Lấy $g=10\\,\\mathrm{m/s^2}$.'),
  ]);
  const l = r.loi.find((x) => x.ma === 'g_khong_nhat_quan');
  assert.ok(l);
  assert.match(l!.thongDiep, /10 \(câu 1, 3\)/);
  assert.match(l!.thongDiep, /9,8 \(câu 2\)/);
  // cùng giá trị viết khác kiểu vẫn là một giá trị
  const r2 = kiemLoiDe([cau('1', 'Lấy $g=9{,}8$'), cau('2', 'Lấy g = 9,8')]);
  assert.ok(!co(r2, 'g_khong_nhat_quan'));
  // "5 g = ..." (gam) và \g không bị nhầm
  assert.ok(!co(kiemLoiDe([cau('1', 'Khối lượng 5 g'), cau('2', 'Lấy g = 10')]), 'g_khong_nhat_quan'));
});

test('đơn vị viết sai ký hiệu: chỉ khi đứng sau số', () => {
  const r = kiemLoiDe([cau('1', 'Xe chạy 60 Km trong 2 h, công suất 5 KW, tần số 50 hz.')]);
  const sai = r.loi.filter((l) => l.ma === 'don_vi_viet_sai');
  assert.equal(sai.length >= 3, true);
  assert.ok(!co(kiemLoiDe([cau('1', 'Hz là đơn vị tần số; Km là gì')]), 'don_vi_viet_sai'));
  assert.ok(!co(kiemLoiDe([cau('1', 'Xe chạy 60 km, công suất 5 kW, tần số 50 Hz.')]), 'don_vi_viet_sai'));
});

test('đơn vị trần trong công thức được gợi ý, \\mathrm thì không', () => {
  assert.ok(co(kiemLoiDe([cau('1', 'Cho $v=5\\ m$')]), 'don_vi_chua_mathrm'));
  assert.ok(co(kiemLoiDe([cau('1', 'Cho $m=5\\,kg$')]), 'don_vi_chua_mathrm'));
  assert.ok(co(kiemLoiDe([cau('1', 'Cho $F=20 N$')]), 'don_vi_chua_mathrm'));
  assert.ok(!co(kiemLoiDe([cau('1', 'Cho $m=5\\,\\mathrm{kg}$')]), 'don_vi_chua_mathrm'));
  assert.ok(!co(kiemLoiDe([cau('1', 'Cho $x=2 m$')], { kiemDonVi: false }), 'don_vi_chua_mathrm'));
  // 2m (không cách) có thể là 2·m: không báo
  assert.ok(!co(kiemLoiDe([cau('1', 'Cho $y=2m$')]), 'don_vi_chua_mathrm'));
});

test('khoảng trắng thừa', () => {
  assert.ok(co(kiemLoiDe([cau('1', 'Một  vật rơi')]), 'khoang_trang'));
  assert.ok(co(kiemLoiDe([cau('1', 'Một vật rơi , rồi dừng')]), 'khoang_trang'));
  assert.ok(!co(kiemLoiDe([cau('1', 'Một vật rơi, rồi dừng.')]), 'khoang_trang'));
});

test('phương án đã có nhãn A. B. bị báo', () => {
  const r = kiemLoiDe([cau('1', 'Chọn đáp án', { dang: 'nhieu_lua_chon', phuongAn: ['A. một', 'B. hai', 'C. ba', 'D. bốn'], dapAn: 'A' })]);
  assert.ok(co(r, 'phuong_an_co_nhan'));
  assert.ok(!co(kiemLoiDe([cau('1', 'Chọn', { phuongAn: ['một', 'hai', 'ba', 'bốn'] })]), 'phuong_an_co_nhan'));
  // phương án bắt đầu bằng chữ A thường (từ "A xít") không bị báo nhầm
  assert.ok(!co(kiemLoiDe([cau('1', 'Chọn', { phuongAn: ['Axit mạnh', 'Bazơ yếu', 'Muối', 'Nước'] })]), 'phuong_an_co_nhan'));
});

test('đáp án đúng dài nhất bị gợi ý', () => {
  const pa = [
    'Vật chuyển động thẳng đều vì hợp lực tác dụng lên vật bằng không',
    'Vật đứng yên',
    'Vật rơi tự do',
    'Vật dao động',
  ];
  assert.ok(co(kiemLoiDe([cau('1', 'Chọn', { dang: 'nhieu_lua_chon', phuongAn: pa, dapAn: 'A' })]), 'dap_an_dai_nhat'));
  assert.ok(!co(kiemLoiDe([cau('1', 'Chọn', { dang: 'nhieu_lua_chon', phuongAn: pa, dapAn: 'B' })]), 'dap_an_dai_nhat'));
  assert.ok(!co(kiemLoiDe([cau('1', 'Chọn', { dang: 'nhieu_lua_chon', phuongAn: ['a', 'b', 'c', 'd'], dapAn: 'A' })]), 'dap_an_dai_nhat'));
});

test('ký tự Unicode toán học gõ trực tiếp ngoài công thức', () => {
  assert.ok(co(kiemLoiDe([cau('1', 'Điện trở 5 Ω và góc 30°')]), 'ky_tu_unicode_ngoai_cong_thuc'));
  assert.ok(!co(kiemLoiDe([cau('1', 'Điện trở $5\\,\\Omega$ và góc $30^\\circ$')]), 'ky_tu_unicode_ngoai_cong_thuc'));
});

test('lỗi được gắn đúng câu, đúng trường', () => {
  const r = kiemLoiDe([
    cau('c1', 'Bình thường $x$.'),
    cau('c2', 'Hiệu suất 90% rất cao', { phuongAn: ['$a$', '$b$'], loiGiai: 'Cho $x=1' }),
  ]);
  assert.deepEqual(maCuaCau(r, 'c1'), []);
  const ma2 = r.loi.filter((l) => l.cauId === 'c2');
  assert.ok(ma2.some((l) => l.ma === 'phan_tram_chua_thoat' && l.truong === 'noiDung'));
  assert.ok(ma2.some((l) => l.ma === 'dollar_le' && l.truong === 'loiGiai'));
});

test('tuSuaVanBan: % & đơn vị, khoảng trắng, {,} và giữ nguyên phần còn lại', () => {
  const goc = 'Hiệu suất 80% , xe chạy 60 Km,  tìm $v=5\\,kg$ và $g=9,8$.';
  const { text, doiGi } = tuSuaVanBan(goc);
  assert.equal(text, 'Hiệu suất 80\\%, xe chạy 60 km, tìm $v=5\\,\\mathrm{kg}$ và $g=9{,}8$.');
  assert.ok(doiGi.length >= 4);
  // sau khi tự sửa, các lỗi tự sửa được không còn
  const r = kiemLoiDe([cau('1', text)]);
  assert.equal(r.loi.filter((l) => l.coTheTuSua).length, 0);
});

test('tuSuaVanBan idempotent và không đụng văn bản đã đúng', () => {
  const dung = 'Cho $m=2{,}5\\,\\mathrm{kg}$, hiệu suất 80\\% và $F=3\\,\\mathrm{N}$.';
  const a = tuSuaVanBan(dung);
  assert.equal(a.text, dung);
  assert.deepEqual(a.doiGi, []);
  const sai = 'Hiệu suất 80%, $a=2,5$';
  const m1 = tuSuaVanBan(sai).text;
  assert.equal(tuSuaVanBan(m1).text, m1);
});

test('tuSuaVanBan không tự đoán khi công thức bị lẻ $', () => {
  const hong = 'Cho $v=5 m/s và 80%';
  assert.equal(tuSuaVanBan(hong).text, hong);
});

test('tuSuaVanBan giữ & trong bảng, không thoát nhầm', () => {
  const bang = '\\begin{tabular}{cc} a & b \\end{tabular}';
  assert.equal(tuSuaVanBan(bang).text, bang);
});

test('tuSuaVanBan bỏ qua tùy chọn đã tắt', () => {
  const s = 'Cho $g=9,8$ và $m=5 kg$';
  assert.equal(tuSuaVanBan(s, { phayThapPhan: false, donVi: false }).text, s);
  assert.equal(tuSuaVanBan(s, { donVi: false }).text, 'Cho $g=9{,}8$ và $m=5 kg$');
});

test('tuSuaPhuongAn bỏ nhãn lặp', () => {
  assert.equal(tuSuaPhuongAn('A. $5\\,\\mathrm{m}$').text, '$5\\,\\mathrm{m}$');
  assert.equal(tuSuaPhuongAn('(B) hai').text, 'hai');
  assert.equal(tuSuaPhuongAn('Axit mạnh').text, 'Axit mạnh');
});

test('tuSuaCau sửa nội dung, phương án, lời giải, không đổi đáp án và id', () => {
  const c: CauKiem = {
    id: 'x1',
    dang: 'nhieu_lua_chon',
    noiDung: 'Hiệu suất 80% .',
    phuongAn: ['A. một', 'B. hai', 'C. ba', 'D. bốn'],
    dapAn: 'B',
    loiGiai: 'Vì $g=9,8$.',
  };
  const { cau: moi, doiGi } = tuSuaCau(c);
  assert.equal(moi.id, 'x1');
  assert.equal(moi.dapAn, 'B');
  assert.equal(moi.noiDung, 'Hiệu suất 80\\%.');
  assert.deepEqual(moi.phuongAn, ['một', 'hai', 'ba', 'bốn']);
  assert.equal(moi.loiGiai, 'Vì $g=9{,}8$.');
  assert.ok(doiGi.length >= 3);
  assert.equal(c.noiDung, 'Hiệu suất 80% .'); // không sửa đối tượng gốc
});

test('chịu được dữ liệu rác', () => {
  assert.doesNotThrow(() => kiemLoiDe(null as never));
  assert.doesNotThrow(() => kiemLoiDe([null, undefined, 5, {}, { id: 'a' }, { id: 'b', noiDung: 7 }] as never));
  assert.doesNotThrow(() => kiemLoiDe([{ id: 'a', noiDung: 'x', phuongAn: 'không phải mảng' as never }]));
  assert.doesNotThrow(() => kiemLoiDe([{ id: 'a', noiDung: 'x', phuongAn: [null, 3] as never, dapAn: 5 as never }]));
  assert.equal(tuSuaVanBan(undefined as never).text, '');
  assert.doesNotThrow(() => tuSuaPhuongAn(null as never));
});

test('hiệu năng: đề 200 câu chạy dưới 1 giây', () => {
  const ds = Array.from({ length: 200 }, (_, i) =>
    cau(`q${i}`, `Một vật có khối lượng $m=${i + 1}{,}5\\,\\mathrm{kg}$ chịu lực $F=${i}\\,\\mathrm{N}$, hiệu suất 80\\%. Tính gia tốc.`, {
      dang: 'nhieu_lua_chon',
      phuongAn: ['$1$', '$2$', '$3$', '$4$'],
      dapAn: 'A',
      loiGiai: 'Dùng $a=F/m$.',
    }),
  );
  const t = Date.now();
  kiemLoiDe(ds);
  assert.ok(Date.now() - t < 1000);
});
