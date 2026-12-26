import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { CauHoi } from '../types/exam.ts';
import {
  taoBangDapAn,
  taoCauHinhTronDeMacDinh,
  tronBoDeThi,
} from './examShuffler.ts';
import { chuanHoaDanhSachCauHoi } from './questionSchema.ts';
import { danhGiaChatLuongMotCau } from './qualityGate.ts';
import { formatSo } from './paramVariants.ts';

function buildFreeFallQuestion(): CauHoi {
  return {
    id: 'q-free-fall',
    dang: 'nhieu_lua_chon',
    mucDo: 'Thông hiểu',
    noiDung: 'Một vật rơi tự do từ độ cao $45\\,\\mathrm{m}$ (lấy $g = 10\\,\\mathrm{m/s^2}$). Thời gian rơi của vật là:',
    phuongAn: ['2 s', '3 s', '4,5 s', '9 s'],
    dapAn: 'B',
    loiGiai: 'Từ $h = \\frac{1}{2}gt^2$ suy ra $t = \\sqrt{\\frac{2\\cdot 45}{10}} = 3\\,\\mathrm{s}$.',
    hinh: {
      maMau: 'free_fall',
      thongSo: { h_label: '45 m', v0_label: 'v_0 = 0', show_g: true },
      placement: 'right',
    },
    figure: {
      template_id: 'free_fall',
      params: { h_label: '45 m', v0_label: 'v_0 = 0', show_g: true },
      placement: 'right',
    },
    paramTemplate: {
      dang: 'nhieu_lua_chon',
      stemTemplate:
        'Một vật rơi tự do từ độ cao ${h}\\,\\mathrm{m}$ (lấy $g = 10\\,\\mathrm{m/s^2}$). Thời gian rơi của vật là:',
      params: [{ name: 'h', min: 20, max: 180, step: 5, decimals: 0 }],
      answerExpr: 'sqrt(2*h/10)',
      answerDecimals: 2,
      unit: 's',
      distractors: ['sqrt(h/10)', '2*h/10', 'h/10'],
      solutionTemplate:
        'Từ $h = \\frac{1}{2}gt^2$ suy ra $t = \\sqrt{\\frac{2\\cdot {h}}{10}} = {ketqua}\\,\\mathrm{{unit}}$.',
      figureBinding: { h_label: '{h} m' },
    },
  };
}

describe('Bước 4f integration – parameterized variants', () => {
  it('generates 4 distinct free-fall variants with recalculated answers and synced figure params', () => {
    const q = buildFreeFallQuestion();
    const cfg = taoCauHinhTronDeMacDinh([q]);
    cfg.soMaDe = 4;
    cfg.maDeBatDau = 101;
    cfg.hatGiong = 'FREEFALL2026';
    cfg.dungBienTheSoLieu = true;
    cfg.tronPhuongAn = true;

    const variants = tronBoDeThi([q], cfg);
    assert.equal(variants.length, 4);

    const heights = new Set<number>();
    const letters = ['A', 'B', 'C', 'D'];

    for (const v of variants) {
      const item = v.tatCaCauHoi[0];
      assert.equal(item.daThamSoHoa, true);
      assert.equal(item.chuaThamSoHoa, undefined);

      // Extract height from stem "$<h>\,\mathrm{m}$"
      const m = item.noiDung.match(/\$(\d+)\\,\\mathrm\{m\}\$/);
      assert.ok(m, `Expected height in stem, got: ${item.noiDung}`);
      const h = Number(m[1]);
      heights.add(h);

      // Independent recalculation of sqrt(2*h/10)
      const expectedText = `${formatSo(Math.sqrt((2 * h) / 10), 2)} s`;
      const ansIdx = letters.indexOf(item.dapAn);
      assert.ok(ansIdx >= 0 && ansIdx < 4, `Invalid answer letter: ${item.dapAn}`);
      assert.equal(
        item.phuongAn[ansIdx],
        expectedText,
        `Variant ${v.maDe}: answer letter ${item.dapAn} should point to "${expectedText}", got "${item.phuongAn[ansIdx]}"`,
      );

      // Figure params must match variant height h
      assert.equal(item.hinh?.thongSo.h_label, `${h} m`);
      assert.equal(item.figure?.params.h_label, `${h} m`);
      // Solution must reference the variant height
      assert.ok(item.loiGiai.includes(String(h)));
    }

    assert.equal(heights.size, 4, `Expected 4 distinct heights, got: ${Array.from(heights)}`);

    // Answer key table reflects each variant's computed letter
    const rows = taoBangDapAn(variants);
    assert.equal(rows.length, 1);
    for (const v of variants) {
      assert.equal(rows[0].dapAnTheoMaDe[v.maDe], v.tatCaCauHoi[0].dapAn);
    }
  });

  it('keeps original numbers across all variants when dungBienTheSoLieu is false', () => {
    const q = buildFreeFallQuestion();
    const cfg = taoCauHinhTronDeMacDinh([q]);
    cfg.soMaDe = 4;
    cfg.dungBienTheSoLieu = false;

    const variants = tronBoDeThi([q], cfg);
    for (const v of variants) {
      const item = v.tatCaCauHoi[0];
      assert.equal(item.daThamSoHoa, undefined);
      assert.ok(item.noiDung.includes('45\\,\\mathrm{m}'));
      assert.equal(item.hinh?.thongSo.h_label, '45 m');
    }
  });

  it('normalizes valid figureBindingJson and never overwrites Gemini dapAn', () => {
    const list = chuanHoaDanhSachCauHoi([
      {
        id: 'ai-1',
        dang: 'nhieu_lua_chon',
        mucDo: 'Thông hiểu',
        noiDung: 'Vật rơi từ độ cao 45 m.',
        phuongAn: ['2 s', '3 s', '4 s', '5 s'],
        dapAn: 'D', // deliberately keep Gemini's answer untouched during normalization
        loiGiai: 't = 3 s',
        hinh: { maMau: 'free_fall', thongSoJson: '{"h_label":"45 m"}' },
        paramTemplate: {
          dang: 'nhieu_lua_chon',
          stemTemplate: 'Vật rơi từ độ cao {h} m.',
          params: [{ name: 'h', min: 20, max: 100, step: 5 }],
          answerExpr: 'sqrt(2*h/10)',
          answerDecimals: 2,
          unit: 's',
          distractors: ['sqrt(h/10)', '2*h/10', 'h/10'],
          figureBindingJson: '{"h_label":"{h} m"}',
        },
      },
    ]);

    assert.ok(list[0].paramTemplate);
    assert.deepEqual(list[0].paramTemplate?.figureBinding, { h_label: '{h} m' });
    assert.equal(list[0].dapAn, 'D');
    assert.equal(list[0].chuaThamSoHoa, undefined);
  });

  it('drops invalid paramTemplate, flags chuaThamSoHoa, and emits yellow warning (not red)', () => {
    const list = chuanHoaDanhSachCauHoi([
      {
        id: 'ai-bad',
        dang: 'nhieu_lua_chon',
        mucDo: 'Thông hiểu',
        noiDung: 'Một vật chuyển động thẳng đều với vận tốc $5\\,\\mathrm{m/s}$ trong $2\\,\\mathrm{s}$.',
        phuongAn: ['5 m', '10 m', '15 m', '20 m'],
        dapAn: 'B',
        loiGiai: '$s = vt = 5 \\cdot 2 = 10\\,\\mathrm{m}$.',
        hinh: null,
        paramTemplate: {
          dang: 'nhieu_lua_chon',
          stemTemplate: 'Vật đi với vận tốc {v} trong {t}.',
          params: [{ name: 'v', min: 1, max: 10 }],
          answerExpr: 'v.value + t', // invalid: dot access + undeclared t
          distractors: ['v'], // invalid: < 3 distractors
        },
      },
    ]);

    assert.equal(list[0].paramTemplate, undefined);
    assert.equal(list[0].chuaThamSoHoa, true);
    assert.ok((list[0].paramTemplateErrors?.length ?? 0) >= 2);

    const report = danhGiaChatLuongMotCau(list[0], 0);
    assert.notEqual(report.trangThai, 'do');
    assert.ok(report.canhBao.some((w) => w.includes('Chưa tham số hóa')));
  });

  it('falls back to original question and flags chuaThamSoHoa when makeVariants returns null', () => {
    const q = buildFreeFallQuestion();
    q.paramTemplate = {
      ...q.paramTemplate!,
      constraints: ['h > 9999'], // impossible constraint
    };
    const cfg = taoCauHinhTronDeMacDinh([q]);
    cfg.soMaDe = 2;
    cfg.dungBienTheSoLieu = true;

    const variants = tronBoDeThi([q], cfg);
    for (const v of variants) {
      const item = v.tatCaCauHoi[0];
      assert.equal(item.chuaThamSoHoa, true);
      assert.equal(item.daThamSoHoa, undefined);
      assert.ok(item.noiDung.includes('45\\,\\mathrm{m}'));
    }
  });
});
