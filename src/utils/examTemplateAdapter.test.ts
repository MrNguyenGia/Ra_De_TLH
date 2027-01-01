import test from 'node:test';
import assert from 'node:assert/strict';
import sampleExam from '../lib/sampleExam.js';
import { BO_CAU_HOI_MAU, BO_CAU_HOI_VAT_LI_HINH_TIKZ } from '../data/sampleQuestions.ts';
import { CUSTOM_TIKZ_CODE, type CauHinhTronDe, type CauHoi } from '../types/exam.ts';
import { taoCauHinhTronDeMacDinh, tronBoDeThi } from './examShuffler.ts';
import {
  DEFAULT_EXAM_STYLE_PREFS,
  THEME_ORDER,
  buildExamTexFromTemplate,
  convertQuestionsToExamData,
  convertShuffledExamToExamData,
  formatDecimalCommasInMath,
  normalizeExamStylePrefs,
  parseTrueFalseItems,
  sanitizeLatexBodyText,
  wrapBareLatexMath,
  type ExamMode,
} from './examTemplateAdapter.ts';

function checkBalancedBraces(s: string): number {
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '\\') {
      i++;
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}') depth--;
    assert.ok(depth >= 0, `Negative brace depth at index ${i}`);
  }
  return depth;
}

test('3 modes × 5 themes produce valid XeLaTeX with balanced braces and strict mode separation', () => {
  const modes: ExamMode[] = ['exam', 'solution', 'practice'];
  for (const theme of THEME_ORDER) {
    for (const mode of modes) {
      const tex = buildExamTexFromTemplate(sampleExam, {
        ...DEFAULT_EXAM_STYLE_PREFS,
        theme,
        mode,
        answerKey: true,
      });
      assert.ok(tex.startsWith('% !TEX program = xelatex'), `${theme}/${mode} missing xelatex magic comment`);
      assert.equal(checkBalancedBraces(tex), 0, `${theme}/${mode} unbalanced braces`);
      assert.ok(tex.includes(`\\def\\ExportMode{${mode}}`));
      assert.ok(tex.includes('\\MakeTitle'));
      assert.ok(tex.includes('\\TheEnd'));
      const body = tex.slice(tex.indexOf('\\begin{document}'));
      if (mode === 'solution') {
        assert.ok(body.includes('\\AnswerKeyBegin'), `${theme}/solution missing AnswerKeyBegin`);
      } else {
        assert.ok(!body.includes('\\AnswerKeyBegin'), `${theme}/${mode} must not include AnswerKeyBegin`);
      }
    }
  }
});

test('answerKey=false omits BẢNG ĐÁP ÁN even in solution mode', () => {
  const tex = buildExamTexFromTemplate(sampleExam, {
    ...DEFAULT_EXAM_STYLE_PREFS,
    mode: 'solution',
    answerKey: false,
  });
  const body = tex.slice(tex.indexOf('\\begin{document}'));
  assert.ok(!body.includes('\\AnswerKeyBegin'));
});

test('negative qGap, custom numbering, showPoints=all, and figPos=below pass through cleanly', () => {
  const tex = buildExamTexFromTemplate(sampleExam, {
    ...DEFAULT_EXAM_STYLE_PREFS,
    numbering: 'continue',
    showPoints: 'all',
    qGap: '-0.15',
    qBase: '0.5cm',
    textRatio: '0.6',
    figScale: '1.1',
    lineGap: '0.9',
    figPos: 'below',
  });
  assert.ok(tex.includes('\\newcommand{\\QGap}{-0.15cm}'));
  assert.ok(tex.includes('\\newcommand{\\QBase}{0.5cm}'));
  assert.ok(tex.includes('\\newcommand{\\TextRatio}{0.6}'));
  assert.ok(tex.includes('\\newcommand{\\FigScale}{1.1}'));
  assert.ok(tex.includes('\\newcommand{\\LineGap}{0.9cm}'));
  assert.ok(tex.includes('\\FigBelow{'));
  assert.ok(!tex.includes('\\SideBySide{'));
  assert.ok(tex.includes('từ câu 6 đến câu 7'));
});

test('globalCols override and per-question cols override apply correctly', () => {
  const questions: CauHoi[] = [
    { ...BO_CAU_HOI_MAU[0], id: 'q1', cols: 1 },
    { ...BO_CAU_HOI_MAU[0], id: 'q2' },
  ];
  const examData = convertQuestionsToExamData(questions, { globalCols: 4 });
  const tex = buildExamTexFromTemplate(examData, DEFAULT_EXAM_STYLE_PREFS);
  assert.ok(tex.includes('\\MCQ{1}{'), 'per-question cols=1 should override globalCols=4');
  assert.ok(tex.includes('\\MCQ{4}{'), 'globalCols=4 should apply when question has no override');
});

test('formatDecimalCommasInMath converts decimals inside math only and keeps prose untouched', () => {
  assert.equal(
    formatDecimalCommasInMath('Vận tốc $4.5\\,\\mathrm{m/s}$ và $3,6\\,\\mathrm{kN}$, câu 1.2.'),
    'Vận tốc $4{,}5\\,\\mathrm{m/s}$ và $3{,}6\\,\\mathrm{kN}$, câu 1.2.',
  );
  assert.equal(
    sanitizeLatexBodyText('Hiệu suất 85% của SỞ GD&ĐT cho $t = 2,5\\,\\mathrm{s}$'),
    'Hiệu suất 85\\% của SỞ GD\\&ĐT cho $t = 2{,}5\\,\\mathrm{s}$',
  );
});

test('sanitizeLatexBodyText wraps bare exponents and escapes stray $ so Vietnamese lines never leak into math mode', () => {
  const stem = [
    'Một vật khối lượng m = 4 kg, hệ số ma sát mu = 0,25. Lấy g = 10 m/s^2.',
    'a) Tính gia tốc chuyển động của vật.',
    'b) Tính quãng đường vật đi được sau thời gian t = 3s.',
  ].join('\n');
  const outStem = sanitizeLatexBodyText(stem);
  assert.equal(
    outStem,
    'Một vật khối lượng m = 4 kg, hệ số ma sát mu = 0,25. Lấy g = 10 m/s$^{2}$.\\\\ a) Tính gia tốc chuyển động của vật.\\\\ b) Tính quãng đường vật đi được sau thời gian t = 3s.',
  );
  // Idempotent when sanitized twice
  assert.equal(sanitizeLatexBodyText(outStem), outStem);

  const sol = [
    'Thay vào (1): a = 2,5 (m/s^2).',
    'b) Quãng đường vật đi được sau t = 3s:',
    's = 0,5 * a * t^2 = 0,5 * 2,5 * 3^2 = 11,25 (m).',
  ].join('\n');
  const outSol = sanitizeLatexBodyText(sol);
  assert.equal(
    outSol,
    'Thay vào (1): a = 2,5 (m/s$^{2}$).\\\\ b) Quãng đường vật đi được sau t = 3s:\\\\ s = 0,5 * a * t$^{2}$ = 0,5 * 2,5 * 3$^{2}$ = 11,25 (m).',
  );

  // Braced, negative, lone ^, prose _, and stray/escaped $
  assert.equal(
    sanitizeLatexBodyText('Đơn vị s^-1, 10^{-3}, x^{a_b}, F_ms, ký tự ^, giá 5\\$ và $x = 1$ và $chưa đóng'),
    'Đơn vị s$^{-1}$, 10$^{-3}$, x$^{a_b}$, F\\_ms, ký tự \\textasciicircum{}, giá 5\\$ và $x = 1$ và \\$chưa đóng',
  );
});

test('parseTrueFalseItems parses Đúng/Sai variants accurately', () => {
  const items = parseTrueFalseItems(
    ['a) Ý 1', 'b) Ý 2', 'c) Ý 3', 'd) Ý 4'],
    'a) Đúng; b) Sai; c) Đúng; d) Sai',
  );
  assert.deepEqual(
    items.map((x) => x.truth),
    [true, false, true, false],
  );
  const compact = parseTrueFalseItems(['1', '2', '3', '4'], 'S - Đ - S - Đ');
  assert.deepEqual(
    compact.map((x) => x.truth),
    [false, true, false, true],
  );
});

test('convertQuestionsToExamData handles FigureLibrary templates and raw custom TikZ', () => {
  const custom: CauHoi = {
    id: 'custom_1',
    dang: 'tu_luan',
    mucDo: 'Vận dụng',
    noiDung: 'Vẽ sơ đồ minh họa.',
    phuongAn: [],
    dapAn: 'Xem lời giải',
    loiGiai: 'Giải chi tiết.',
    hinh: {
      maMau: CUSTOM_TIKZ_CODE,
      thongSo: {},
      placement: 'below',
      maTikZTuViet: '\\begin{tikzpicture}\\draw (0,0) -- (2,1);\\end{tikzpicture}',
    },
  };
  const examData = convertQuestionsToExamData([...BO_CAU_HOI_VAT_LI_HINH_TIKZ, custom], {
    meta: { soGD: 'SỞ GD&ĐT HÀ NỘI', maDe: '205' },
  });
  const tex = buildExamTexFromTemplate(examData, {
    ...DEFAULT_EXAM_STYLE_PREFS,
    theme: 'luc',
    mode: 'exam',
  });
  assert.ok(tex.includes('SỞ GD\\&ĐT HÀ NỘI'));
  assert.ok(tex.includes('\\newcommand{\\MaDe}{205}'));
  assert.ok(tex.includes('\\begin{tikzpicture}\\draw (0,0) -- (2,1);\\end{tikzpicture}'));
  assert.ok(tex.includes('\\QLayout{auto}{'));
  assert.ok(!tex.split('\\begin{document}')[1].includes('\\SideBySide{'));
  assert.equal(checkBalancedBraces(tex), 0);
});

test('shuffled exam codes emit distinct maDe and updated MCQ answer numbers', () => {
  const mcqBank: CauHoi[] = [
    {
      id: 'm1',
      dang: 'nhieu_lua_chon',
      mucDo: 'Nhận biết',
      noiDung: 'Câu hỏi kiểm tra tráo đáp án',
      phuongAn: ['Giá trị đúng', 'Sai 1', 'Sai 2', 'Sai 3'],
      dapAn: 'A',
      loiGiai: 'Đáp án đúng là Giá trị đúng.',
      hinh: null,
    },
  ];
  const cfg: CauHinhTronDe = {
    ...taoCauHinhTronDeMacDinh(mcqBank),
    soMaDe: 3,
    maDeBatDau: 101,
    hatGiong: 'TEMPLATE-SHUFFLE-TEST',
    tronPhuongAn: true,
    phan: {
      nhieu_lua_chon: { dang: 'nhieu_lua_chon', soCau: 1, diemPhan: 10 },
      dung_sai: { dang: 'dung_sai', soCau: 0, diemPhan: 0 },
      tra_loi_ngan: { dang: 'tra_loi_ngan', soCau: 0, diemPhan: 0 },
      tu_luan: { dang: 'tu_luan', soCau: 0, diemPhan: 0 },
    },
  };
  const variants = tronBoDeThi(mcqBank, cfg);
  const letIdx: Record<string, number> = { A: 0, B: 1, C: 2, D: 3 };

  for (const v of variants) {
    const examData = convertShuffledExamToExamData(v, { mode: 'solution' });
    const q = v.tatCaCauHoi[0];
    const correctIndex = letIdx[q.dapAn];
    assert.ok(q.phuongAn[correctIndex].includes('Giá trị đúng'));

    const tex = buildExamTexFromTemplate(examData, DEFAULT_EXAM_STYLE_PREFS, {
      mode: 'solution',
    });
    assert.ok(tex.includes(`\\newcommand{\\MaDe}{${v.maDe}}`));
    assert.ok(tex.includes(`}{${correctIndex + 1}}`));
    assert.equal(checkBalancedBraces(tex), 0);
  }
});

test('figPos: mặc định Tự động; cài đặt cũ "side" chuyển sang auto một lần; lựa chọn "side" sau nâng cấp được giữ', () => {
  assert.equal(normalizeExamStylePrefs(null).figPos, 'auto');
  assert.equal(normalizeExamStylePrefs({ figPos: 'side' }).figPos, 'auto');
  assert.equal(normalizeExamStylePrefs({ figPos: 'side', figPosV2: true }).figPos, 'side');
  assert.equal(normalizeExamStylePrefs({ figPos: 'below' }).figPos, 'below');
  assert.equal(normalizeExamStylePrefs({ figPos: 'auto' }).figPos, 'auto');
  assert.equal(normalizeExamStylePrefs({ figPos: 'side' }).figPosV2, true);
});

test('normalizeExamStylePrefs guards invalid localStorage data', () => {
  const normalized = normalizeExamStylePrefs({
    theme: 'invalid' as never,
    mode: 'bogus' as never,
    globalCols: 99 as never,
    meta: { soGD: 'SỞ GD&ĐT A & B' },
  });
  assert.equal(normalized.theme, 'xanh');
  assert.equal(normalized.mode, 'exam');
  assert.equal(normalized.globalCols, 'auto');
  assert.equal(normalized.meta.soGD, 'SỞ GD&ĐT A & B');
});

test('wrapBareLatexMath and sanitizeLatexBodyText wrap bare physics/math formulas without splitting Vietnamese prose', () => {
  // Câu 9 options: \vec + \frac without $...$
  assert.equal(sanitizeLatexBodyText('\\vec{a} = \\frac{\\vec{F}}{m}.'), '$\\vec{a} = \\frac{\\vec{F}}{m}$.');
  assert.equal(sanitizeLatexBodyText('\\vec{a} = m\\vec{F}.'), '$\\vec{a} = m\\vec{F}$.');
  assert.equal(sanitizeLatexBodyText('\\vec{F} = m\\vec{a}.'), '$\\vec{F} = m\\vec{a}$.');
  assert.equal(sanitizeLatexBodyText('\\vec{a} = 0,5\\vec{F}.'), '$\\vec{a} = 0{,}5\\vec{F}$.');
  assert.equal(sanitizeLatexBodyText('\\vec a = \\frac{\\vec F}m.'), '$\\vec a = \\frac{\\vec F}m$.');

  // Câu 10 options: F_ms + \mu_t / μ_t / \frac without $...$
  assert.equal(sanitizeLatexBodyText('F_ms = \\mu_t N.'), '$F_{\\mathrm{ms}} = \\mu_t N$.');
  assert.equal(sanitizeLatexBodyText('F_ms = \\mu_t P.'), '$F_{\\mathrm{ms}} = \\mu_t P$.');
  assert.equal(sanitizeLatexBodyText('F_ms = \\frac{N}{\\mu_t}.'), '$F_{\\mathrm{ms}} = \\frac{N}{\\mu_t}$.');
  assert.equal(sanitizeLatexBodyText('F_ms = \\mu_t ma.'), '$F_{\\mathrm{ms}} = \\mu_t ma$.');
  assert.equal(sanitizeLatexBodyText('F_ms = μ_t N.'), '$F_{\\mathrm{ms}} = \\mu_t N$.');
  assert.equal(sanitizeLatexBodyText('F_ms = N/μ_t.'), '$F_{\\mathrm{ms}} = N/\\mu_t$.');
  assert.equal(sanitizeLatexBodyText('F_ms = N/\\mu_t.'), '$F_{\\mathrm{ms}} = N/\\mu_t$.');
  assert.equal(sanitizeLatexBodyText('F_ms = k N.'), '$F_{\\mathrm{ms}} = k N$.');

  // Mixed Vietnamese prose + bare formulas (must not split "với", must keep trailing punct & parens outside)
  assert.equal(
    sanitizeLatexBodyText('Một vật có s = \\frac{1}{2}at^2 với a = 0,5 m/s^2.'),
    'Một vật có $s = \\frac{1}{2}at^2$ với a = 0,5 m/s$^{2}$.',
  );
  assert.equal(
    sanitizeLatexBodyText('Độ lớn lực ma sát trượt là F_ms = \\mu_t N (với N là áp lực).'),
    'Độ lớn lực ma sát trượt là $F_{\\mathrm{ms}} = \\mu_t N$ (với N là áp lực).',
  );
  assert.equal(
    sanitizeLatexBodyText('Với \\alpha = 30^\\circ và \\mu = 0,2.'),
    'Với $\\alpha = 30^\\circ$ và $\\mu = 0{,}2$.',
  );
  assert.equal(
    sanitizeLatexBodyText('Với \\vec{F} = 0 thì \\vec{a} = 0.'),
    'Với $\\vec{F} = 0$ thì $\\vec{a} = 0$.',
  );
  assert.equal(
    sanitizeLatexBodyText('\\textbf{Lưu ý:} \\vec{a} = \\frac{\\vec{F}}{m}.'),
    '\\textbf{Lưu ý:} $\\vec{a} = \\frac{\\vec{F}}{m}$.',
  );
  assert.equal(
    sanitizeLatexBodyText('a) Vận tốc bằng v = v_0 + at.'),
    'a) Vận tốc bằng $v = v_0 + at$.',
  );
  assert.equal(
    sanitizeLatexBodyText('Cho lực $\\vec{F}$ thì \\vec{a} = \\frac{\\vec{F}}{m}.'),
    'Cho lực $\\vec{F}$ thì $\\vec{a} = \\frac{\\vec{F}}{m}$.',
  );

  // TikZ environment must remain untouched
  const tikz = '\\begin{tikzpicture}\\draw (0,0) -- (1,1) node {$\\vec{F}$};\\end{tikzpicture}';
  assert.equal(wrapBareLatexMath(tikz), tikz);

  // Idempotency
  const sample = 'Công thức F_ms = \\mu_t N và \\vec{a} = \\frac{\\vec{F}}{m}.';
  const once = sanitizeLatexBodyText(sample);
  assert.equal(sanitizeLatexBodyText(once), once);
  assert.equal(once, 'Công thức $F_{\\mathrm{ms}} = \\mu_t N$ và $\\vec{a} = \\frac{\\vec{F}}{m}$.');
});

