import test from 'node:test';
import assert from 'node:assert/strict';
import {
  apDungBienThe,
  formatSo,
  instantiate,
  makeVariants,
  validateTemplate,
  type ParametricTemplate,
} from './paramVariants.ts';

const ROI_TU_DO: ParametricTemplate = {
  dang: 'nhieu_lua_chon',
  stemTemplate: 'Một vật rơi tự do từ độ cao ${h}$ m, lấy $g = {g}$ m/s$^2$. Thời gian rơi là',
  params: [
    { name: 'h', min: 5, max: 80, step: 5 },
    { name: 'g', min: 10, max: 10 },
  ],
  answerExpr: 'sqrt(2*h/g)',
  answerDecimals: 2,
  unit: 's',
  distractors: ['2*h/g', 'sqrt(h/g)', 'sqrt(2*h*g)', 'h/g'],
  solutionTemplate: 'Từ $h = \\frac{1}{2}gt^2$ suy ra $t = \\sqrt{2h/g} = \\sqrt{2\\cdot {h}/{g}} \\approx {ketqua}$ {unit}.',
  figureBinding: { h_label: '{h} m', h: '{h}', h2: '=2*h' },
};

const hand = (h: number) => Number(Math.sqrt((2 * h) / 10).toFixed(2));

test('formatSo dùng dấu phẩy, bỏ số 0 thừa và -0', () => {
  assert.equal(formatSo(9.8, 1), '9,8');
  assert.equal(formatSo(12.5, 2), '12,5');
  assert.equal(formatSo(3, 2), '3');
  assert.equal(formatSo(-0.001, 2), '0');
  assert.equal(formatSo(-4.25, 2), '-4,25');
});

test('validateTemplate chấp nhận mẫu tốt', () => {
  assert.deepEqual(validateTemplate(ROI_TU_DO), { ok: true, errors: [] });
});

test('validateTemplate chặn biểu thức nguy hiểm hoặc sai', () => {
  const bad = (expr: string) =>
    validateTemplate({ ...ROI_TU_DO, answerExpr: expr }).ok;
  assert.equal(bad('import({a:1})'), false);
  assert.equal(bad('evaluate("1+1")'), false);
  assert.equal(bad('h.constructor'), false);
  assert.equal(bad('h[0]'), false);
  assert.equal(bad('x = 5'), false);
  assert.equal(bad('foo(h)'), false);
  assert.equal(bad('k*2'), false);
  assert.equal(bad('"abc"'), false);
  assert.equal(bad('createUnit("x")'), false);
  assert.equal(bad(''), false);
  assert.equal(bad('1+'.repeat(200) + '1'), false);
  assert.equal(bad('sqrt(2*h/g)'), true);
  assert.equal(bad('sind(30)*h + pi'), true);
});

test('validateTemplate: tham số, nhiễu và tên không hợp lệ', () => {
  assert.equal(validateTemplate({ ...ROI_TU_DO, distractors: ['h', 'g'] }).ok, false);
  assert.equal(validateTemplate({ ...ROI_TU_DO, params: [{ name: 'sqrt', min: 1, max: 2 }] }).ok, false);
  assert.equal(validateTemplate({ ...ROI_TU_DO, params: [{ name: 'h', min: 9, max: 1 }] }).ok, false);
  assert.equal(
    validateTemplate({ ...ROI_TU_DO, params: [{ name: 'h', min: 1, max: 5 }, { name: 'h', min: 1, max: 5 }] }).ok,
    false,
  );
});

test('instantiate: cùng hạt giống ra cùng kết quả, đáp án khớp tính tay', () => {
  const a = instantiate(ROI_TU_DO, 'seed-1')!;
  const b = instantiate(ROI_TU_DO, 'seed-1')!;
  assert.deepEqual(a, b);
  assert.equal(a.answerValue, hand(a.values.h));
  assert.equal(a.values.g, 10);
  assert.match(a.stem, new RegExp(`\\$${a.values.h}\\$ m`));
  assert.ok(!a.stem.includes('{'));
});

test('instantiate: phương án gồm 4 giá trị khác nhau, đáp án đúng ở đúng chữ cái', () => {
  for (let i = 0; i < 60; i++) {
    const r = instantiate(ROI_TU_DO, `s${i}`)!;
    assert.ok(r, `seed s${i}`);
    assert.equal(r.options!.length, 4);
    assert.equal(new Set(r.options).size, 4);
    const letter = r.dapAn;
    assert.match(letter, /^[A-D]$/);
    const idx = letter.charCodeAt(0) - 65;
    assert.equal(idx, r.correctIndex);
    assert.equal(r.options![idx], `${formatSo(hand(r.values.h), 2)} s`);
  }
});

test('vị trí đáp án đúng phân bố đều trên A-D', () => {
  const count: Record<string, number> = { A: 0, B: 0, C: 0, D: 0 };
  for (let i = 0; i < 400; i++) count[instantiate(ROI_TU_DO, `p${i}`)!.dapAn]++;
  for (const k of Object.keys(count)) assert.ok(count[k] > 60, `${k}=${count[k]}`);
});

test('lời giải thay đúng tham số và giữ nguyên ngoặc LaTeX', () => {
  const r = instantiate(ROI_TU_DO, 'x')!;
  assert.ok(r.solution.includes('\\frac{1}{2}'));
  assert.ok(r.solution.includes('\\sqrt{2h/g}'));
  assert.ok(r.solution.includes(`\\sqrt{2\\cdot ${r.values.h}/10}`));
  assert.ok(r.solution.includes(`\\approx ${r.answerText}$ s.`));
});

test('ràng buộc được tôn trọng', () => {
  const t: ParametricTemplate = {
    dang: 'tra_loi_ngan',
    stemTemplate: 'Xe tăng tốc từ {v0} m/s đến {v} m/s trong {t} s. Gia tốc (m/s^2)?',
    params: [
      { name: 'v0', min: 0, max: 20, step: 2 },
      { name: 'v', min: 10, max: 40, step: 2 },
      { name: 't', min: 2, max: 10, step: 2 },
    ],
    constraints: ['v0 < v', '(v - v0) % t == 0 or t > 0'],
    answerExpr: '(v - v0)/t',
    answerDecimals: 1,
  };
  for (let i = 0; i < 80; i++) {
    const r = instantiate(t, `c${i}`)!;
    assert.ok(r.values.v0 < r.values.v);
    assert.equal(r.answerValue, Number(((r.values.v - r.values.v0) / r.values.t).toFixed(1)));
    assert.equal(r.options, null);
    assert.equal(r.dapAn, r.answerText);
  }
});

test('trả lời ngắn: đáp án luôn vừa 4 ô của phiếu (gồm dấu - và ,)', () => {
  const t: ParametricTemplate = {
    dang: 'tra_loi_ngan',
    stemTemplate: 'Tính {a} / {b}.',
    params: [
      { name: 'a', min: 1, max: 200, step: 1 },
      { name: 'b', min: 1, max: 12, step: 1 },
    ],
    answerExpr: 'a/b',
    answerDecimals: 2,
  };
  for (let i = 0; i < 100; i++) {
    const r = instantiate(t, `l${i}`)!;
    assert.ok(r.dapAn.length <= 4, r.dapAn);
  }
});

test('mẫu không thể thỏa ràng buộc thì trả null', () => {
  const t: ParametricTemplate = { ...ROI_TU_DO, constraints: ['h > 1000'] };
  assert.equal(instantiate(t, 'z'), null);
  assert.equal(instantiate({ ...ROI_TU_DO, answerExpr: 'foo(h)' }, 'z'), null);
});

test('phương án nhiễu trùng đáp án hoặc nhau bị loại; thiếu 3 thì thử bộ số khác', () => {
  const t: ParametricTemplate = {
    ...ROI_TU_DO,
    params: [{ name: 'h', min: 5, max: 80, step: 5 }, { name: 'g', min: 10, max: 10 }],
    distractors: ['sqrt(2*h/g)', 'h/g', 'h/g', '1000*h'],
  };
  for (let i = 0; i < 30; i++) {
    const r = instantiate(t, `d${i}`);
    if (!r) continue;
    assert.equal(new Set(r.options).size, 4);
  }
});

test('makeVariants: mỗi mã đề số liệu riêng, đáp án từng mã đúng', () => {
  const maDeList = ['101', '102', '103', '104'];
  const v = makeVariants(ROI_TU_DO, { seedBase: 'HK1', questionId: 'q7', maDeList })!;
  const sigs = new Set(maDeList.map((m) => v[m].signature));
  assert.equal(sigs.size, 4);
  for (const m of maDeList) assert.equal(v[m].answerValue, hand(v[m].values.h));
  const again = makeVariants(ROI_TU_DO, { seedBase: 'HK1', questionId: 'q7', maDeList })!;
  assert.deepEqual(again, v);
  const other = makeVariants(ROI_TU_DO, { seedBase: 'HK2', questionId: 'q7', maDeList })!;
  assert.notDeepEqual(other, v);
});

test('figureBinding: số, chuỗi và biểu thức', () => {
  const r = instantiate(ROI_TU_DO, 'f')!;
  assert.equal(r.figureParams.h, r.values.h);
  assert.equal(r.figureParams.h_label, `${r.valuesText.h} m`);
  assert.equal(r.figureParams.h2, 2 * r.values.h);
});

test('apDungBienThe thay nội dung, phương án, đáp án, lời giải và tham số hình', () => {
  const r = instantiate(ROI_TU_DO, 'ap')!;
  const base = {
    noiDung: 'mẫu', phuongAn: ['1', '2', '3', '4'], dapAn: 'A', loiGiai: 'cũ', other: 7,
    figure: { template_id: 'free_fall', params: { h: 1, keep: 'x' }, placement: 'right' as const },
  };
  const q = apDungBienThe(base, r);
  assert.equal(q.noiDung, r.stem);
  assert.deepEqual(q.phuongAn, r.options);
  assert.equal(q.dapAn, r.dapAn);
  assert.equal(q.loiGiai, r.solution);
  assert.equal(q.other, 7);
  assert.equal(q.figure!.params.h, r.values.h);
  assert.equal(q.figure!.params.keep, 'x');
  assert.equal(base.dapAn, 'A');
  assert.equal(base.figure.params.h, 1);
});

test('lượng giác theo độ: sind, cosd', () => {
  const t: ParametricTemplate = {
    dang: 'tra_loi_ngan',
    stemTemplate: 'Mặt phẳng nghiêng {a} độ, g = 10. Gia tốc trượt (m/s^2)?',
    params: [{ name: 'a', min: 30, max: 30 }],
    answerExpr: '10*sind(a)',
    answerDecimals: 1,
  };
  assert.equal(instantiate(t, 's')!.answerText, '5');
});
