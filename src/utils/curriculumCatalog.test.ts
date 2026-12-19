import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMatrixTopicsFromLessons,
  buildScopePromptBlock,
  detectDocumentOutsideLessons,
  findLessonById,
  getChapterSuggestions,
  lessonId,
  resolveSelectedLessons,
} from './curriculumCatalog.ts';
import {
  allocateMatrix,
  phanCauTrucToStructure,
  validateMatrix,
} from './allocateMatrix.ts';
import {
  taoCauHinhTronDeMacDinh,
  taoCauTrucKhopNganHang,
  taoPhanTuMau,
  tronBoDeThi,
} from './examShuffler.ts';
import {
  taoBoFileLaTeXChoCacMaDe,
  taoBoFileLaTeXChoDanhSach,
} from './latexExporter.ts';
import {
  sinhTikZCapacitor,
  sinhTikZGasGraph,
  sinhTikZGasModel,
  validateCapacitorParams,
  validateGasGraphParams,
  validateGasModelParams,
} from '../data/physicsFigureBank.ts';
import {
  applyQuestionFigurePolicy,
  checkQuestionFigure,
} from './figureCheckAdapter.ts';
import { applyPolicy, checkFigure, TEMPLATES } from '../lib/figureCheck.js';
import type { CauHoi } from '../types/exam.ts';

test('G.2: lessonId, textbook display label, and cross-chapter textbook ordering work for KNTT Vật lí', () => {
  assert.equal(lessonId(10, 9), 'L10-B09');
  assert.equal(lessonId('Lớp 12', 1), 'L12-B01');

  const b09 = findLessonById('L10-B09', 'Vật lí');
  assert.ok(b09);
  assert.equal(
    b09.displayLabel,
    'Bài 9. Chuyển động thẳng biến đổi đều (Chương II. Động học)',
  );

  // Selected out of order across Chương II (B09, B10) and Chương III (B15) -> returns textbook order
  const ordered = resolveSelectedLessons(
    ['L10-B15', 'L10-B09', 'L10-B10'],
    'Vật lí',
    'Lớp 10',
  );
  assert.deepEqual(
    ordered.map((x) => x.id),
    ['L10-B09', 'L10-B10', 'L10-B15'],
  );

  const ch2Suggestions = getChapterSuggestions('Vật lí', 'Lớp 10', 2);
  assert.equal(ch2Suggestions.length, 3);
  assert.ok(ch2Suggestions.every((s) => s.lessonId.startsWith('L10-')));

  const scopeBlock = buildScopePromptBlock(['L10-B09'], 'Vật lí', 'Lớp 10', 'phanh xe');
  assert.match(scopeBlock, /PHẠM VI BẮT BUỘC/);
  assert.match(scopeBlock, /L10-B09/);
  assert.match(scopeBlock, /phanh xe/);
});

test('G.3: Selected KNTT lessons populate matrix rows in textbook order and allocate 21 questions / 10 pts', () => {
  const topics = buildMatrixTopicsFromLessons(
    ['L10-B12', 'L10-B09', 'L10-B10'],
    'Vật lí',
    'Lớp 10',
  );
  assert.deepEqual(
    topics.map((t) => t.maChuDe),
    ['B09', 'B10', 'B12'],
  );
  assert.ok(topics.every((t) => t.isOutOfTextbook === false));

  const structure = phanCauTrucToStructure(taoPhanTuMau('ty_le_3_2_2_3'));
  const allocated = allocateMatrix(
    structure,
    topics.map((t) => ({ id: t.id, weight: t.trongSo })),
    3,
  );
  assert.deepEqual(allocated.totals.byType, { NL: 12, DS: 2, TLN: 4, TL: 3 });
  assert.equal(allocated.totals.points, 10);
  assert.deepEqual(validateMatrix(structure, allocated), []);
});

test('G.4: L11 capacitor and L12 gas_graph / gas_model generate valid TikZ and pass checkQuestionFigure', () => {
  const capParams = {
    mode: 'single',
    C_label: '10\\ \\mu\\mathrm{F}',
    U_label: '12\\ \\mathrm{V}',
    d_label: '2\\ \\mathrm{mm}',
  };
  assert.equal(validateCapacitorParams(capParams).hopLe, true);
  const capTikz = sinhTikZCapacitor(capParams);
  assert.match(capTikz, /\\begin\{tikzpicture\}/);
  assert.match(capTikz, /\\end\{tikzpicture\}/);
  assert.equal(
    checkQuestionFigure(
      {
        noiDung: 'Cho tụ điện có điện dung C = 10 uF nối vào hiệu điện thế 12 V như sơ đồ hình bên.',
        figure: { template_id: 'capacitor', params: capParams, placement: 'below' },
      },
      ['capacitor'],
    ).status,
    'ok',
  );

  const gasGraphParams = {
    axes: 'pV',
    process: 'isothermal',
    p1_label: '2\\ \\mathrm{atm}',
    p2_label: '1\\ \\mathrm{atm}',
    v1_label: '3\\ \\mathrm{l}',
    v2_label: '6\\ \\mathrm{l}',
  };
  assert.equal(validateGasGraphParams(gasGraphParams).hopLe, true);
  const gasGraphTikz = sinhTikZGasGraph(gasGraphParams);
  assert.match(gasGraphTikz, /\\begin\{tikzpicture\}/);
  assert.equal(
    checkQuestionFigure(
      {
        noiDung: 'Cho đồ thị p - V quá trình đẳng nhiệt của một lượng khí lí tưởng như hình vẽ.',
        figure: { template_id: 'gas_graph', params: gasGraphParams, placement: 'below' },
      },
      ['gas_graph', 'gas_model'],
    ).status,
    'ok',
  );

  const gasModelParams = {
    p_label: 'p_1=10^5\\ \\mathrm{Pa}',
    v_label: 'V_1=2\\ \\mathrm{l}',
    t_label: 'T_1=300\\ \\mathrm{K}',
  };
  assert.equal(validateGasModelParams(gasModelParams).hopLe, true);
  const gasModelTikz = sinhTikZGasModel(gasModelParams);
  assert.match(gasModelTikz, /\\begin\{tikzpicture\}/);
  assert.equal(
    checkQuestionFigure(
      {
        noiDung: 'Một lượng khí lí tưởng chứa trong xi-lanh có pít-tông như hình vẽ.',
        figure: { template_id: 'gas_model', params: gasModelParams, placement: 'right' },
      },
      ['gas_graph', 'gas_model'],
    ).status,
    'ok',
  );
});

test('G.5 & G.6 & G.7: official figureCheck + adapter catch PARAM_MISMATCH, wrong template -> spring, and theory no figure', () => {
  assert.ok(TEMPLATES.free_fall);
  assert.ok(TEMPLATES.spring);

  // G.5: Prompt says 30° while incline figure has angle 20° (works with both angle and angle_deg)
  const directMismatch = checkFigure({
    stem: 'Một vật trượt trên mặt phẳng nghiêng góc 30° như hình vẽ.',
    lessonTags: ['incline'],
    figure: { template_id: 'incline', params: { angle: '20°' } },
  });
  assert.equal(directMismatch.status, 'error');
  assert.ok(directMismatch.issues.some((i) => i.code === 'PARAM_MISMATCH'));

  const adapterMismatch = checkQuestionFigure(
    {
      noiDung: 'Một vật trượt trên mặt phẳng nghiêng góc 30° như hình vẽ.',
      figure: { template_id: 'incline', params: { angle_deg: 20 }, placement: 'right' },
    },
    ['incline'],
  );
  assert.equal(adapterMismatch.status, 'error');
  assert.equal(adapterMismatch.code, 'PARAM_MISMATCH');

  // G.6: Spring stem assigned free_fall -> suggest spring
  const wrongTpl = checkQuestionFigure(
    {
      noiDung: 'Một con lắc lò xo treo thẳng đứng có độ cứng k = 100 N/m như hình bên.',
      figure: { template_id: 'free_fall', params: { h_label: '10 m' }, placement: 'right' },
    },
    ['spring'],
  );
  assert.equal(wrongTpl.status, 'error');
  assert.equal(wrongTpl.suggest, 'spring');

  // Direct official applyPolicy check
  const directApplied = applyPolicy({
    stem: 'Lò xo có độ cứng 100 N/m.',
    figure: { template_id: 'free_fall', params: {} },
  });
  assert.equal(directApplied.figure, null);
  assert.equal(directApplied.needsReview, true);

  // G.7: L10 B01 (method_flow only) & pure-theory tags=[] with unrelated figure -> stripped by applyQuestionFigurePolicy
  const b01 = findLessonById('L10-B01', 'Vật lí');
  assert.ok(b01);
  assert.deepEqual(b01.lesson.tags, ['method_flow']);
  const theoryQuestion = {
    id: 'q_b01',
    noiDung: 'Đối tượng nghiên cứu chủ yếu của Vật lí học là gì?',
    lessonId: 'L10-B01',
    figure: { template_id: 'free_fall', params: { h_label: 'h' }, placement: 'right' as const },
    hinh: { maMau: 'free_fall', thongSo: { h_label: 'h' }, placement: 'right' as const },
  };
  const patched = applyQuestionFigurePolicy(theoryQuestion, b01.lesson.tags);
  assert.equal(patched.figureCheck.status, 'error');
  assert.equal(patched.figure, null);
  assert.equal(patched.hinh, null);
  assert.equal(patched.needsReview, true);
  assert.equal(patched.figureRejected?.template_id, 'free_fall');

  const emptyTagsPatched = applyQuestionFigurePolicy(theoryQuestion, []);
  assert.equal(emptyTagsPatched.figureCheck.status, 'error');
  assert.equal(emptyTagsPatched.figure, null);
  assert.equal(emptyTagsPatched.hinh, null);
  assert.equal(emptyTagsPatched.needsReview, true);
});

test('Section F: Lesson labels appear ONLY in dapan.tex when enabled and NEVER in de-thi.tex or de-<maDe>.tex', () => {
  const q: CauHoi = {
    id: 'q_f1',
    dang: 'nhieu_lua_chon',
    mucDo: 'Thông hiểu',
    noiDung: 'Một ô tô tăng tốc đều từ nghỉ sau 4 s đạt tốc độ 12 m/s. Tính gia tốc của ô tô.',
    phuongAn: ['A. 3 m/s²', 'B. 4 m/s²', 'C. 2 m/s²', 'D. 6 m/s²'],
    dapAn: 'A',
    loiGiai: 'Áp dụng công thức $a = (v - v_0)/t = 12/4 = 3\\text{ m/s}^2$.',
    lessonId: 'L10-B09',
    lessonTitle: 'Bài 9. Chuyển động thẳng biến đổi đều (Chương II. Động học)',
    source: 'SGK Kết nối tri thức Vật lí 10, Bài 9',
    hinh: null,
  };

  const draftFiles = taoBoFileLaTeXChoDanhSach(
    [q],
    'ĐỀ KIỂM TRA VẬT LÍ 10',
    [],
    undefined,
    true,
  );
  const deThi = draftFiles.find((f) => f.name === 'de-thi.tex')!;
  const dapAn = draftFiles.find((f) => f.name === 'dapan.tex')!;
  assert.ok(!deThi.content.includes('Bài 9. Chuyển động thẳng biến đổi đều'));
  assert.ok(!deThi.content.includes('L10-B09'));
  assert.ok(dapAn.content.includes('Bài 9. Chuyển động thẳng biến đổi đều (Chương II. Động học)'));

  const cfg = {
    ...taoCauHinhTronDeMacDinh([q]),
    soMaDe: 1,
    maDeBatDau: 101,
    hatGiong: 'test-seed',
    phan: taoCauTrucKhopNganHang([q]),
  };
  const variants = tronBoDeThi([q], cfg);
  const variantFiles = taoBoFileLaTeXChoCacMaDe(variants, cfg, 'Vật lí', [], true);
  const de101 = variantFiles.find((f) => f.name === 'de-101.tex')!;
  const varDapAn = variantFiles.find((f) => f.name === 'dapan.tex')!;
  assert.ok(!de101.content.includes('Bài 9. Chuyển động thẳng biến đổi đều'));
  assert.ok(varDapAn.content.includes('Bài 9. Chuyển động thẳng biến đổi đều (Chương II. Động học)'));
});

test('Document lesson mismatch warning detects unselected textbook lessons in uploaded docs', () => {
  const warn = detectDocumentOutsideLessons(
    ['Tài liệu ôn tập Bài 10. Sự rơi tự do và công thức tính quãng đường'],
    'Vật lí',
    'Lớp 10',
    ['L10-B09'],
  );
  assert.ok(warn);
  assert.equal(warn.lessonId, 'L10-B10');
  assert.match(warn.warning, /Bài 10/);

  const ok = detectDocumentOutsideLessons(
    ['Tài liệu ôn tập Bài 10. Sự rơi tự do'],
    'Vật lí',
    'Lớp 10',
    ['L10-B09', 'L10-B10'],
  );
  assert.equal(ok, null);
});
