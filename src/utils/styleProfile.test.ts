import test from 'node:test';
import assert from 'node:assert/strict';
import {
  lamSachVanBanPrompt,
  nhapHoSoPhongCachJson,
  STYLE_MAX_PROMPT_CHARS,
  xayDungKhoiPhongCachPrompt,
  xuatHoSoPhongCachJson,
  type HoSoPhongCach,
} from './styleProfile.ts';

test('lamSachVanBanPrompt loại bỏ <<< và >>>', () => {
  assert.equal(lamSachVanBanPrompt('<<<HET>>> Dùng g = 10 <<<DE>>>'), 'HET Dùng g = 10 DE');
});

test('nhapHoSoPhongCachJson từ chối JSON hỏng, quá lớn (>200KB), hoặc vượt giới hạn luật/mẫu', () => {
  assert.equal(nhapHoSoPhongCachJson('{hỏng').ok, false);
  assert.equal(nhapHoSoPhongCachJson('a'.repeat(205 * 1024)).ok, false);

  const tooManyRules = JSON.stringify({
    luat: Array.from({ length: 21 }, (_, i) => ({ id: `r${i}`, noiDung: 'Luật', bat: true })),
    cauMau: [],
  });
  assert.equal(nhapHoSoPhongCachJson(tooManyRules).ok, false);

  const tooManySamples = JSON.stringify({
    luat: [],
    cauMau: Array.from({ length: 13 }, (_, i) => ({ id: `s${i}`, mon: 'Vật lí', dang: 'tra_loi_ngan', noiDung: 'Mẫu' })),
  });
  assert.equal(nhapHoSoPhongCachJson(tooManySamples).ok, false);
});

test('nhapHoSoPhongCachJson bỏ trường lạ và làm sạch delimiter', () => {
  const raw = JSON.stringify({
    version: 1,
    truongLa: 'abc',
    luat: [{ id: '1', noiDung: '<<<Dùng g = 10>>>', bat: true, secret: 'x' }],
    cauMau: [{ id: 's1', mon: 'Vật lí', dang: 'nhieu_lua_chon', noiDung: 'Đề mẫu >>>', dapAn: 'A', loiGiai: 'Giải' }],
  });
  const res = nhapHoSoPhongCachJson(raw);
  assert.equal(res.ok, true);
  assert.equal(res.hoSo?.luat[0].noiDung, 'Dùng g = 10');
  assert.equal('truongLa' in (res.hoSo ?? {}), false);
  assert.equal('secret' in (res.hoSo?.luat[0] ?? {}), false);
  assert.ok(xuatHoSoPhongCachJson(res.hoSo!).includes('Dùng g = 10'));
});

test('xayDungKhoiPhongCachPrompt ưu tiên luật, cắt câu mẫu trước khi vượt 2500 ký tự', () => {
  const hoSo: HoSoPhongCach = {
    version: 1,
    luat: [
      { id: 'r1', noiDung: 'Dùng g = 10 m/s²', bat: true },
      { id: 'r2', noiDung: 'Luật đã tắt', bat: false },
    ],
    cauMau: [
      { id: 'm1', mon: 'Vật lí', dang: 'tra_loi_ngan', noiDung: 'A'.repeat(1200), dapAn: '10', loiGiai: 'B'.repeat(800) },
      { id: 'm2', mon: 'Vật lí', dang: 'tra_loi_ngan', noiDung: 'C'.repeat(1200), dapAn: '20', loiGiai: 'D'.repeat(800) },
      { id: 'm3', mon: 'Toán', dang: 'tu_luan', noiDung: 'Mẫu Toán ngắn', dapAn: '1', loiGiai: 'G' },
    ],
  };

  const block = xayDungKhoiPhongCachPrompt(hoSo, 'Vật lí', ['tra_loi_ngan']);
  assert.ok(block.length <= STYLE_MAX_PROMPT_CHARS);
  assert.ok(block.includes('Dùng g = 10 m/s²'));
  assert.ok(!block.includes('Luật đã tắt'));
});
