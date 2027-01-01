import ExamTemplate from '../lib/examTemplate.js';
import type {
  ExamData,
  ExamEssayQuestion,
  ExamFigureRef,
  ExamMCQQuestion,
  ExamMeta,
  ExamMode,
  ExamPart,
  ExamPartType,
  ExamShortQuestion,
  ExamTFQuestion,
  ExamTFSubItem,
  ExamThemeId,
} from '../lib/examTemplate.d.ts';

const { THEMES, buildDocument, buildPreamble, esc, autoCols, plainLen } = ExamTemplate;
import FigureLibrary, {
  PRELUDE as FIGURE_LIBRARY_PRELUDE,
  get as getFigureLibraryTemplate,
  render as renderFigureLibraryTemplate,
} from '../lib/figureLibrary.js';
import { hopNhatVaKiemTraThongSo } from '../data/diagramBank.ts';
import {
  CUSTOM_TIKZ_CODE,
  type CauHoi,
  type CauHoiTrongMaDe,
  type DangCauHoi,
  type HinhCauHoi,
  type MaDeDaTron,
  type MauHinh,
  type PhanCauTrucDe,
} from '../types/exam.ts';
import { taoCauTrucKhopNganHang } from './examShuffler.ts';
import { findLessonById } from './curriculumCatalog.ts';
import { DANH_SACH_DANG_CAU_HO, chuanHoaHinh } from './questionSchema.ts';
import { lamSachMaTikZ } from './tikzHelpers.ts';

export type { ExamThemeId, ExamMode, ExamMeta, ExamData };
export { THEMES, autoCols, esc, plainLen, buildPreamble };

export type GlobalMcqCols = 'auto' | 1 | 2 | 4;

export interface ExamExportStylePrefs {
  theme: ExamThemeId;
  mode: ExamMode;
  numbering: 'restart' | 'continue';
  showPoints: 'essay' | 'all';
  answerKey: boolean;
  /** 'auto' (mặc định): TeX tự đo và chọn cách xếp hình gọn nhất; 'side'/'below': xếp cố định như bản cũ. */
  figPos: 'auto' | 'side' | 'below';
  /** Cờ nội bộ: cài đặt đã qua bản có chế độ Tự động (để chuyển 'side' mặc định cũ sang 'auto' đúng một lần). */
  figPosV2?: boolean;
  globalCols: GlobalMcqCols;
  qBase: string;
  qGap: string;
  textRatio: string;
  figScale: string;
  lineGap: string;
  includeLessonLabels: boolean;
  meta: ExamMeta;
}

export const EXAM_STYLE_PREFS_STORAGE_KEY = 'exam_template_style_prefs_v1';

export const THEME_ORDER: ExamThemeId[] = ['xanh', 'tim', 'luc', 'cam', 'muc'];

export const DEFAULT_EXAM_META: ExamMeta = {
  soGD: 'SỞ GD&ĐT',
  truong: 'TRƯỜNG THPT',
  tenDe: 'Kiểm tra cuối học kì I',
  namHoc: 'Năm học 2026 – 2027',
  monLop: 'Môn: Vật lí – Lớp 10',
  thoiGian: 'Thời gian làm bài: 45 phút, không kể thời gian phát đề',
  loaiDe: 'ĐỀ CHÍNH THỨC',
  maDe: '101',
};

export const DEFAULT_EXAM_STYLE_PREFS: ExamExportStylePrefs = {
  theme: 'xanh',
  mode: 'exam',
  numbering: 'restart',
  showPoints: 'essay',
  answerKey: true,
  figPos: 'auto',
  figPosV2: true,
  globalCols: 'auto',
  qBase: '0.42cm',
  qGap: '0cm',
  textRatio: '0.56',
  figScale: '0.85',
  lineGap: '0.75cm',
  includeLessonLabels: false,
  meta: { ...DEFAULT_EXAM_META },
};

// Expose FigureLibrary and ExamTemplate on window for browser compatibility
export function ensureTemplateGlobals(): void {
  if (typeof window === 'undefined') return;
  const w = window as unknown as Record<string, unknown>;
  if (!w.FigureLibrary) {
    w.FigureLibrary = FigureLibrary;
  }
  if (!w.ExamTemplate) {
    w.ExamTemplate = ExamTemplate;
  }
}

ensureTemplateGlobals();

function isValidThemeId(val: unknown): val is ExamThemeId {
  return typeof val === 'string' && val in THEMES;
}

function isValidMode(val: unknown): val is ExamMode {
  return val === 'exam' || val === 'solution' || val === 'practice';
}

function isValidGlobalCols(val: unknown): val is GlobalMcqCols {
  return val === 'auto' || val === 1 || val === 2 || val === 4;
}

export function normalizeExamStylePrefs(
  raw: Partial<ExamExportStylePrefs> | null | undefined,
): ExamExportStylePrefs {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_EXAM_STYLE_PREFS,
      meta: { ...DEFAULT_EXAM_META },
    };
  }
  const metaRaw = raw.meta && typeof raw.meta === 'object' ? raw.meta : {};
  return {
    theme: isValidThemeId(raw.theme) ? raw.theme : DEFAULT_EXAM_STYLE_PREFS.theme,
    mode: isValidMode(raw.mode) ? raw.mode : DEFAULT_EXAM_STYLE_PREFS.mode,
    numbering: raw.numbering === 'continue' ? 'continue' : 'restart',
    showPoints: raw.showPoints === 'all' ? 'all' : 'essay',
    answerKey: raw.answerKey !== false,
    figPos:
      raw.figPos === 'below'
        ? 'below'
        : raw.figPos === 'side' && raw.figPosV2 === true
          ? 'side'
          : 'auto',
    figPosV2: true,
    globalCols: isValidGlobalCols(raw.globalCols) ? raw.globalCols : 'auto',
    qBase: typeof raw.qBase === 'string' && raw.qBase.trim() ? raw.qBase.trim() : DEFAULT_EXAM_STYLE_PREFS.qBase,
    qGap: typeof raw.qGap === 'string' && raw.qGap.trim() ? raw.qGap.trim() : DEFAULT_EXAM_STYLE_PREFS.qGap,
    textRatio:
      typeof raw.textRatio === 'string' && raw.textRatio.trim()
        ? raw.textRatio.trim()
        : DEFAULT_EXAM_STYLE_PREFS.textRatio,
    figScale:
      typeof raw.figScale === 'string' && raw.figScale.trim()
        ? raw.figScale.trim()
        : DEFAULT_EXAM_STYLE_PREFS.figScale,
    lineGap:
      typeof raw.lineGap === 'string' && raw.lineGap.trim()
        ? raw.lineGap.trim()
        : DEFAULT_EXAM_STYLE_PREFS.lineGap,
    includeLessonLabels: Boolean(raw.includeLessonLabels),
    meta: {
      soGD: typeof metaRaw.soGD === 'string' ? metaRaw.soGD : DEFAULT_EXAM_META.soGD,
      truong: typeof metaRaw.truong === 'string' ? metaRaw.truong : DEFAULT_EXAM_META.truong,
      tenDe: typeof metaRaw.tenDe === 'string' ? metaRaw.tenDe : DEFAULT_EXAM_META.tenDe,
      namHoc: typeof metaRaw.namHoc === 'string' ? metaRaw.namHoc : DEFAULT_EXAM_META.namHoc,
      monLop: typeof metaRaw.monLop === 'string' ? metaRaw.monLop : DEFAULT_EXAM_META.monLop,
      thoiGian:
        typeof metaRaw.thoiGian === 'string' ? metaRaw.thoiGian : DEFAULT_EXAM_META.thoiGian,
      loaiDe: typeof metaRaw.loaiDe === 'string' ? metaRaw.loaiDe : DEFAULT_EXAM_META.loaiDe,
      maDe: typeof metaRaw.maDe === 'string' ? metaRaw.maDe : DEFAULT_EXAM_META.maDe,
    },
  };
}

export function loadExamStylePrefs(): ExamExportStylePrefs {
  try {
    if (typeof localStorage === 'undefined') {
      return normalizeExamStylePrefs(null);
    }
    const raw = localStorage.getItem(EXAM_STYLE_PREFS_STORAGE_KEY);
    if (!raw) return normalizeExamStylePrefs(null);
    return normalizeExamStylePrefs(JSON.parse(raw) as Partial<ExamExportStylePrefs>);
  } catch {
    return normalizeExamStylePrefs(null);
  }
}

export function saveExamStylePrefs(prefs: ExamExportStylePrefs): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(EXAM_STYLE_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export const MATH_SEGMENT_RE =
  /(\$\$[\s\S]*?\$\$|(?<!\\)\$(?:\\.|[^$\\])+\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\))/g;

const VIETNAMESE_DIACRITIC_RE =
  /[ÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚĂĐĨŨƠàáâãèéêìíòóôõùúăđĩũơƯĂẠẢẤẦẨẪẬẮẰẲẴẶẸẺẼẾỀỂỄỆỈỊỌỎỐỒỔỖỘỚỜỞỠỢỤỦỨỪỬỮỰỲỴÝỶỸưăạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵýỷỹ]/;

const LATEX_ENV_GUARD_RE =
  /\\begin\{(?:tikzpicture|circuitikz|axis|tabular|array|align\*?|aligned|equation\*?|gather\*?|cases|matrix|pmatrix|bmatrix|vmatrix|verbatim)\}/;

const PROSE_LATEX_CMD_RE =
  /\\(?:textbf|textit|textnormal|textrm|textsf|texttt|emph|newline|linebreak|par|noindent|centering|vspace|hspace|textbackslash|textasciicircum|textasciitilde|textdegree|textunderscore|begin|end|item|section|subsection|caption|label|ref|pageref|url|href|verb|input|includegraphics|color|textcolor|fbox|rule|quad|qquad|smallskip|medskip|bigskip|Qlab|MCQ|Sol|Part|Opt|TFi|ShortBox|Lines)\b/;

const MATH_ONLY_CMD_SET = new Set([
  // Accents / vectors
  'vec', 'overrightarrow', 'overleftarrow', 'hat', 'widehat', 'bar', 'overline',
  'tilde', 'widetilde', 'dot', 'ddot', 'acute', 'grave', 'breve', 'check',
  // Fractions / roots / big ops
  'frac', 'dfrac', 'tfrac', 'cfrac', 'sqrt', 'sum', 'prod', 'coprod',
  'int', 'iint', 'iiint', 'oint', 'lim', 'infty', 'binom', 'dbinom',
  // Greek letters & physics symbols
  'alpha', 'beta', 'gamma', 'delta', 'epsilon', 'varepsilon', 'zeta', 'eta',
  'theta', 'vartheta', 'iota', 'kappa', 'lambda', 'mu', 'nu', 'xi', 'pi',
  'varpi', 'rho', 'varrho', 'sigma', 'varsigma', 'tau', 'upsilon', 'phi',
  'varphi', 'chi', 'psi', 'omega', 'Gamma', 'Delta', 'Theta', 'Lambda', 'Xi',
  'Pi', 'Sigma', 'Upsilon', 'Phi', 'Psi', 'Omega', 'ell', 'hbar', 'nabla',
  'partial', 'circ', 'degree', 'angle', 'triangle',
  // Operators / relations / arrows
  'cdot', 'times', 'div', 'pm', 'mp', 'approx', 'equiv', 'propto', 'neq', 'ne',
  'le', 'ge', 'leq', 'geq', 'll', 'gg', 'sim', 'simeq', 'cong', 'perp',
  'parallel', 'in', 'notin', 'subset', 'supset', 'subseteq', 'supseteq',
  'cup', 'cap', 'emptyset', 'forall', 'exists', 'rightarrow', 'leftarrow',
  'leftrightarrow', 'Rightarrow', 'Leftarrow', 'Leftrightarrow', 'to',
  'mapsto', 'iff', 'implies', 'longrightarrow', 'xrightarrow', 'xleftarrow',
  // Functions
  'sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'arcsin', 'arccos', 'arctan',
  'sinh', 'cosh', 'tanh', 'log', 'ln', 'lg', 'exp', 'max', 'min', 'sup', 'inf',
  'det', 'dim', 'ker', 'deg',
  // Math styling / delimiters / chemistry
  'mathrm', 'mathbf', 'mathit', 'mathsf', 'mathtt', 'mathcal', 'mathbb',
  'boldsymbol', 'left', 'right', 'big', 'Big', 'bigg', 'Bigg', 'ce', 'pu',
  'stackrel', 'overset', 'underset', 'boxed',
]);

const UNICODE_GREEK_TO_LATEX: Record<string, string> = {
  μ: '\\mu',
  µ: '\\mu',
  α: '\\alpha',
  β: '\\beta',
  γ: '\\gamma',
  δ: '\\delta',
  Δ: '\\Delta',
  ε: '\\varepsilon',
  θ: '\\theta',
  λ: '\\lambda',
  ω: '\\omega',
  Ω: '\\Omega',
  π: '\\pi',
  ρ: '\\rho',
  σ: '\\sigma',
  φ: '\\varphi',
  τ: '\\tau',
  Σ: '\\Sigma',
};

const UNICODE_MATH_OP_TO_LATEX: Record<string, string> = {
  '·': '\\cdot',
  '×': '\\times',
  '÷': '\\div',
  '±': '\\pm',
  '≤': '\\le',
  '≥': '\\ge',
  '≠': '\\neq',
  '≈': '\\approx',
  '→': '\\rightarrow',
  '⇒': '\\Rightarrow',
  '⇔': '\\Leftrightarrow',
};

const UNICODE_MATH_CHAR_RE = /[μµαβγδΔεθλωΩπρσφτΣ·×÷±≤≥≠≈→⇒⇔]/;

const ASCII_VI_STOPWORDS = new Set([
  'la', 'va', 'co', 'de', 'do', 'di', 'ra', 'ta', 'ca', 'ba', 'bi', 'se', 'so',
  'tu', 'vi', 'xa', 'an', 'in', 'om', 'em', 'oi', 'ay', 'cho', 'voi', 'khi',
  'sau', 'hay', 'thi', 'nhu', 'den', 'roi', 'cua', 'mot', 'hai', 'cac', 'nay',
  'kia', 'nao', 'day', 'sao', 'nen', 'con', 'hon', 'nhat', 'truc', 'phuong',
  'trong', 'ngoai', 'tren', 'duoi', 'giua', 'theo', 'bang', 'duoc', 'luon',
  'khong', 'nhung', 'nhieu', 'cung', 'chi', 'lai', 'vao', 'len', 'xuong',
]);

/** Consumes a balanced `{...}` group starting at `start`, returning index after `}` or -1. */
function skipBalancedBraceGroup(s: string, start: number): number {
  if (s[start] !== '{') return -1;
  let depth = 0;
  for (let i = start; i < s.length; i++) {
    if (s[i] === '\\') {
      i++;
      continue;
    }
    if (s[i] === '{') depth++;
    else if (s[i] === '}') {
      depth--;
      if (depth === 0) return i + 1;
    }
  }
  return -1;
}

/** Consumes one LaTeX command and its immediate braced/simple arguments (e.g. `\frac{\vec{F}}{m}`). */
function consumeMathCommand(s: string, start: number): { end: number; name: string } | null {
  if (s[start] !== '\\' || start + 1 >= s.length) return null;
  let j = start + 1;
  while (j < s.length && /[A-Za-z]/.test(s[j])) j++;
  if (j === start + 1) return null;
  const name = s.slice(start + 1, j);
  if (!MATH_ONLY_CMD_SET.has(name) && name !== 'text') return null;

  // How many mandatory arguments to consume
  let requiredArgs = 0;
  if (name === 'frac' || name === 'dfrac' || name === 'tfrac' || name === 'cfrac' || name === 'binom' || name === 'dbinom' || name === 'stackrel' || name === 'overset' || name === 'underset') {
    requiredArgs = 2;
  } else if (
    name === 'vec' || name === 'overrightarrow' || name === 'overleftarrow' ||
    name === 'hat' || name === 'widehat' || name === 'bar' || name === 'overline' ||
    name === 'tilde' || name === 'widetilde' || name === 'dot' || name === 'ddot' ||
    name === 'sqrt' || name === 'mathrm' || name === 'mathbf' || name === 'mathit' ||
    name === 'mathsf' || name === 'mathtt' || name === 'mathcal' || name === 'mathbb' ||
    name === 'boldsymbol' || name === 'ce' || name === 'pu' || name === 'text' ||
    name === 'boxed'
  ) {
    requiredArgs = 1;
  }

  let cur = j;
  // Optional [...] for \sqrt[n]{x} or \xrightarrow[below]{above}
  if (name === 'sqrt' || name === 'xrightarrow' || name === 'xleftarrow') {
    let k = cur;
    while (k < s.length && s[k] === ' ') k++;
    if (s[k] === '[') {
      const close = s.indexOf(']', k + 1);
      if (close !== -1) cur = close + 1;
    }
  }

  for (let a = 0; a < requiredArgs; a++) {
    let k = cur;
    while (k < s.length && s[k] === ' ') k++;
    if (s[k] === '{') {
      const endBrace = skipBalancedBraceGroup(s, k);
      if (endBrace !== -1) {
        cur = endBrace;
        continue;
      }
      break;
    }
    if (a === 0 && (name === 'vec' || name === 'hat' || name === 'bar' || name === 'tilde' || name === 'dot' || name === 'ddot')) {
      // Unbraced single token like \vec a
      if (k < s.length && /[A-Za-z0-9]/.test(s[k])) {
        cur = k + 1;
        continue;
      }
    }
    if ((name === 'frac' || name === 'dfrac' || name === 'tfrac') && k < s.length) {
      // Support unbraced \frac12 or \frac{\vec F}m
      if (s[k] === '\\') {
        const nested = consumeMathCommand(s, k);
        if (nested) {
          cur = nested.end;
          continue;
        }
      } else if (/[A-Za-z0-9]/.test(s[k])) {
        cur = k + 1;
        continue;
      }
    }
    break;
  }

  return { end: cur, name };
}

function hasMathOnlyCommand(s: string): boolean {
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\' && i + 1 < s.length && /[A-Za-z]/.test(s[i + 1])) {
      let j = i + 1;
      while (j < s.length && /[A-Za-z]/.test(s[j])) j++;
      if (MATH_ONLY_CMD_SET.has(s.slice(i + 1, j))) return true;
      i = j - 1;
    }
  }
  return false;
}

function normalizeBareMathContent(expr: string): string {
  // 1. Convert Unicode Greek & math operators to LaTeX commands (preserve spacing before letters)
  let out = '';
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    const greek = UNICODE_GREEK_TO_LATEX[ch];
    if (greek) {
      const next = expr[i + 1] || '';
      out += /[A-Za-z]/.test(next) ? `${greek} ` : greek;
      continue;
    }
    const op = UNICODE_MATH_OP_TO_LATEX[ch];
    if (op) {
      const next = expr[i + 1] || '';
      out += /[A-Za-z]/.test(next) ? `${op} ` : op;
      continue;
    }
    out += ch;
  }

  // 2. Wrap bare multi-letter subscripts (e.g. F_ms -> F_{\mathrm{ms}}, v_tb -> v_{\mathrm{tb}})
  // while leaving single-char subscripts (\mu_t, v_0, F_1), braced subscripts (F_{ms}),
  // and escaped underscores (\_) untouched.
  out = out.replace(
    /(?<![\\])([A-Za-z0-9}])_([A-Za-z]{2,})(?![A-Za-z0-9{])/g,
    (_m, base: string, sub: string) => `${base}_{\\mathrm{${sub}}}`,
  );

  return out.trim();
}

function splitTrailingSentencePunct(s: string): { core: string; suffix: string } {
  const trail = s.match(/([ \t]*[.,;:!?]+[ \t]*|[ \t]+)$/);
  if (!trail) return { core: s, suffix: '' };
  return {
    core: s.slice(0, s.length - trail[0].length),
    suffix: trail[0],
  };
}

function isPureBareFormulaLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (LATEX_ENV_GUARD_RE.test(trimmed)) return false;
  if (PROSE_LATEX_CMD_RE.test(trimmed)) return false;
  if (trimmed.includes('$') || trimmed.includes('\\%') || trimmed.includes('\\&') || trimmed.includes('\\#') || trimmed.includes('\\_')) {
    return false;
  }
  // Remove \text{...} / \mathrm{...} content when checking for Vietnamese prose
  const withoutTextArgs = trimmed.replace(/\\(?:text|mathrm|mathbf|mathit)\{[^{}]*\}/g, '');
  if (VIETNAMESE_DIACRITIC_RE.test(withoutTextArgs)) return false;

  const hasMathCmd = hasMathOnlyCommand(trimmed);
  const hasGreekFormula = UNICODE_MATH_CHAR_RE.test(trimmed) && (/[=_^/]/.test(trimmed) || hasMathCmd);
  const hasAsciiSubEq =
    /[A-Za-z]_[A-Za-z0-9]+/.test(trimmed) && /[=+\-*/]/.test(trimmed);

  if (!hasMathCmd && !hasGreekFormula && !hasAsciiSubEq) return false;

  // Reject lines that contain plain ASCII prose words (4+ letters outside commands/subscripts)
  const stripped = withoutTextArgs
    .replace(/\\[A-Za-z]+/g, ' ')
    .replace(/[A-Za-z0-9]+_[A-Za-z0-9{}]+/g, ' ')
    .replace(/[{}()[\]=+\-*/^.,;:!?<>|0-9μµαβγδΔεθλωΩπρσφτΣ·×÷±≤≥≠≈→⇒⇔]/g, ' ');
  const leftoverWords = stripped.trim().split(/\s+/).filter(Boolean);
  for (const w of leftoverWords) {
    if (w.length >= 4 || ASCII_VI_STOPWORDS.has(w.toLowerCase())) {
      return false;
    }
  }
  return true;
}

function balanceParensInSpan(s: string): { text: string; trimmedLeft: string; trimmedRight: string } {
  let open = 0;
  let close = 0;
  for (const ch of s) {
    if (ch === '(') open++;
    else if (ch === ')') close++;
  }
  let text = s;
  let trimmedLeft = '';
  let trimmedRight = '';
  while (open > close && text.startsWith('(')) {
    trimmedLeft += '(';
    text = text.slice(1);
    open--;
  }
  while (close > open && text.endsWith(')')) {
    trimmedRight = ')' + trimmedRight;
    text = text.slice(0, -1);
    close--;
  }
  return { text, trimmedLeft, trimmedRight };
}

function wrapMixedLineBareMath(line: string): string {
  const hasSubEq =
    /[A-Za-z]_[A-Za-z0-9]+/.test(line) && /[=+\-*/]/.test(line);
  if (!hasMathOnlyCommand(line) && !UNICODE_MATH_CHAR_RE.test(line) && !hasSubEq) {
    return line;
  }

  // Find seed spans: math-only commands (with args), Unicode Greek paired with math syntax,
  // or ASCII subscript tokens paired with an equation operator (e.g. "v = v_0 + at", "F_ms = 2 N")
  const seeds: Array<{ start: number; end: number }> = [];
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '\\') {
      const cmd = consumeMathCommand(line, i);
      if (cmd && cmd.name !== 'text') {
        let end = cmd.end;
        // Include immediate _sub / ^sup attached to command
        while (end < line.length && (line[end] === '_' || line[end] === '^')) {
          end++;
          if (line[end] === '{') {
            const b = skipBalancedBraceGroup(line, end);
            if (b !== -1) end = b;
            else break;
          } else {
            while (end < line.length && /[A-Za-z0-9]/.test(line[end])) end++;
          }
        }
        seeds.push({ start: i, end });
        i = end - 1;
        continue;
      }
      // Skip unknown command name so we don't rescan inside it
      let j = i + 1;
      while (j < line.length && /[A-Za-z]/.test(line[j])) j++;
      if (j > i + 1) i = j - 1;
      continue;
    }
    if (UNICODE_GREEK_TO_LATEX[line[i]]) {
      const prev = line[i - 1] || '';
      const next = line[i + 1] || '';
      const nearMath =
        next === '_' ||
        next === '^' ||
        /[=+\-*/]/.test(prev) ||
        /[=+\-*/]/.test(next) ||
        /\s[=+\-*/]/.test(line.slice(i + 1, i + 4)) ||
        /[=+\-*/]\s$/.test(line.slice(Math.max(0, i - 3), i));
      if (nearMath) {
        let end = i + 1;
        while (end < line.length && (line[end] === '_' || line[end] === '^')) {
          end++;
          if (line[end] === '{') {
            const b = skipBalancedBraceGroup(line, end);
            if (b !== -1) end = b;
            else break;
          } else {
            while (end < line.length && /[A-Za-z0-9]/.test(line[end])) end++;
          }
        }
        seeds.push({ start: i, end });
        i = end - 1;
      }
      continue;
    }
    if (hasSubEq && /[A-Za-z]/.test(line[i]) && (i === 0 || !/[A-Za-zÀ-ỹ0-9_\\]/.test(line[i - 1]))) {
      const subMatch = line.slice(i).match(/^[A-Za-z][A-Za-z0-9]*_(?:\{[^{}]+\}|[A-Za-z0-9]+)/);
      if (subMatch) {
        const end = i + subMatch[0].length;
        const leftCtx = line.slice(Math.max(0, i - 4), i);
        const rightCtx = line.slice(end, end + 4);
        if (/[=+\-*/]/.test(leftCtx) || /[=+\-*/]/.test(rightCtx)) {
          seeds.push({ start: i, end });
          i = end - 1;
        }
      }
    }
  }

  if (seeds.length === 0) return line;

  // Expand each seed left and right over connected formula tokens
  const isOpChar = (ch: string) =>
    /[=+\-*/<>·×÷±≤≥≠≈→⇒⇔]/.test(ch);
  const isAsciiVarToken = (tok: string): boolean => {
    if (!tok || VIETNAMESE_DIACRITIC_RE.test(tok)) return false;
    if (/^\\/.test(tok)) return true;
    if (/^[0-9]+(?:[.,][0-9]+)?$/.test(tok)) return true;
    if (/^[A-Za-z][A-Za-z0-9]*_[A-Za-z0-9{}]+$/.test(tok)) return true;
    if (/^[A-Za-z0-9]+\^[A-Za-z0-9{}+\-]+$/.test(tok)) return true;
    if (ASCII_VI_STOPWORDS.has(tok.toLowerCase())) return false;
    return /^[A-Za-z]{1,2}$/.test(tok);
  };

  const expanded: Array<{ start: number; end: number }> = [];
  for (const seed of seeds) {
    let s = seed.start;
    let e = seed.end;

    // Expand LEFT over directly attached tokens / operators / variables
    while (s > 0) {
      let p = s;
      // Directly attached factor (e.g. m\vec{a}, 2\pi, 30^\circ, F_\mathrm{ms}, or (\vec{F})
      if (/[A-Za-zÀ-ỹ0-9({^_]/.test(line[p - 1])) {
        const ch = line[p - 1];
        if (ch === '(') {
          s = p - 1;
          continue;
        }
        let q = p;
        while (q > 0 && /[A-Za-zÀ-ỹ0-9_^}{]/.test(line[q - 1])) q--;
        const tok = line.slice(q, p);
        const coreTok = tok.replace(/[_^]+$/, '');
        if (coreTok && isAsciiVarToken(coreTok) && !VIETNAMESE_DIACRITIC_RE.test(coreTok)) {
          s = q;
          continue;
        }
        break;
      }
      // Skip whitespace only if an operator or directly linked formula token precedes it
      while (p > 0 && (line[p - 1] === ' ' || line[p - 1] === '\t')) p--;
      if (p === 0) break;
      if (isOpChar(line[p - 1])) {
        let opStart = p - 1;
        while (opStart > 0 && isOpChar(line[opStart - 1])) opStart--;
        // Also absorb LHS token before operator (e.g. "F_ms = " -> absorb "F_ms")
        let lhsEnd = opStart;
        while (lhsEnd > 0 && (line[lhsEnd - 1] === ' ' || line[lhsEnd - 1] === '\t')) lhsEnd--;
        let lhsStart = lhsEnd;
        while (lhsStart > 0 && /[A-Za-zÀ-ỹ0-9_^}{]/.test(line[lhsStart - 1])) lhsStart--;
        const lhsTok = line.slice(lhsStart, lhsEnd);
        if (lhsTok && isAsciiVarToken(lhsTok) && (lhsStart === 0 || !/[A-Za-zÀ-ỹ]/.test(line[lhsStart - 1]))) {
          s = lhsStart;
        } else {
          s = opStart;
        }
        continue;
      }
      break;
    }

    // Expand RIGHT over attached subscripts/superscripts, operators, commands, and short variables
    let prevWasMathFactor = true;
    while (e < line.length) {
      // Immediate _sub or ^sup (including braced _{...}, ^{...}, or ^\circ)
      if (line[e] === '_' || line[e] === '^') {
        e++;
        if (line[e] === '{') {
          const b = skipBalancedBraceGroup(line, e);
          if (b !== -1) {
            e = b;
            prevWasMathFactor = true;
            continue;
          }
          break;
        }
        if (line[e] === '\\') {
          const cmd = consumeMathCommand(line, e);
          if (cmd) {
            e = cmd.end;
            prevWasMathFactor = true;
            continue;
          }
          break;
        }
        while (e < line.length && /[A-Za-z0-9+\-]/.test(line[e])) e++;
        prevWasMathFactor = true;
        continue;
      }
      // Immediate command (e.g. m\vec{a} or \vec{F}\vec{a})
      if (line[e] === '\\') {
        const cmd = consumeMathCommand(line, e);
        if (cmd) {
          e = cmd.end;
          prevWasMathFactor = true;
          continue;
        }
        break;
      }
      // Immediate operator or closing paren belonging to this span
      if (isOpChar(line[e]) || line[e] === ')') {
        e++;
        prevWasMathFactor = line[e - 1] !== ')';
        continue;
      }
      // Immediate factor (e.g. \vec{F}m or 2a) — scan full Unicode word so "với" is never split
      if (/[A-Za-zÀ-ỹ0-9]/.test(line[e])) {
        let q = e;
        while (q < line.length && /[A-Za-zÀ-ỹ0-9]/.test(line[q])) q++;
        // Include attached decimal like 0,25 or 0.5
        if ((line[q] === ',' || line[q] === '.') && /\d/.test(line[q - 1]) && /\d/.test(line[q + 1] || '')) {
          q++;
          while (q < line.length && /\d/.test(line[q])) q++;
        }
        const tok = line.slice(e, q);
        if (!VIETNAMESE_DIACRITIC_RE.test(tok) && (isAsciiVarToken(tok) || line[q] === '_' || line[q] === '^')) {
          e = q;
          prevWasMathFactor = true;
          continue;
        }
        break;
      }
      // Whitespace lookahead
      if (line[e] === ' ' || line[e] === '\t') {
        let p = e;
        while (p < line.length && (line[p] === ' ' || line[p] === '\t')) p++;
        if (p >= line.length) break;
        if (isOpChar(line[p])) {
          e = p + 1;
          prevWasMathFactor = true;
          continue;
        }
        if (line[p] === '\\') {
          const cmd = consumeMathCommand(line, p);
          if (cmd) {
            e = cmd.end;
            prevWasMathFactor = true;
            continue;
          }
          break;
        }
        if (UNICODE_GREEK_TO_LATEX[line[p]]) {
          e = p + 1;
          prevWasMathFactor = true;
          continue;
        }
        if (prevWasMathFactor && /[A-Za-zÀ-ỹ0-9(]/.test(line[p])) {
          if (line[p] === '(') {
            // Only pull '(' if it contains no Vietnamese prose
            const closeIdx = line.indexOf(')', p + 1);
            if (closeIdx !== -1 && !VIETNAMESE_DIACRITIC_RE.test(line.slice(p, closeIdx + 1))) {
              e = closeIdx + 1;
              prevWasMathFactor = false;
              continue;
            }
            break;
          }
          let q = p;
          while (q < line.length && /[A-Za-zÀ-ỹ0-9_^}{]/.test(line[q])) q++;
          if ((line[q] === ',' || line[q] === '.') && /\d/.test(line[q - 1]) && /\d/.test(line[q + 1] || '')) {
            q++;
            while (q < line.length && /\d/.test(line[q])) q++;
          }
          const tok = line.slice(p, q);
          // Only absorb single-letter variables, subscripted/superscripted vars, numbers,
          // or "ma" right after a formula factor containing '=' (e.g. "F_ms = \mu_t ma")
          const afterHasEq = line.slice(s, e).includes('=');
          const isNumeric = /^\d+(?:[.,]\d+)?$/.test(tok);
          const isSingleVar = /^[A-Za-z]$/.test(tok) && !ASCII_VI_STOPWORDS.has(tok.toLowerCase());
          const isSubSupVar = /[A-Za-z0-9][_^][A-Za-z0-9{]/.test(tok);
          const isKnownFactor = afterHasEq && /^[A-Za-z]{1,2}$/.test(tok) && !ASCII_VI_STOPWORDS.has(tok.toLowerCase());
          if (!VIETNAMESE_DIACRITIC_RE.test(tok) && (isNumeric || isSingleVar || isSubSupVar || isKnownFactor)) {
            e = q;
            prevWasMathFactor = false;
            continue;
          }
        }
        break;
      }
      break;
    }

    // Merge overlapping/adjacent expanded spans
    const last = expanded[expanded.length - 1];
    if (last && s <= last.end) {
      last.end = Math.max(last.end, e);
    } else {
      expanded.push({ start: s, end: e });
    }
  }

  let out = '';
  let cursor = 0;
  for (const span of expanded) {
    out += line.slice(cursor, span.start);
    const rawSpan = line.slice(span.start, span.end);
    const leadWs = (rawSpan.match(/^[ \t]*/) || [''])[0];
    const { core: noTrail, suffix } = splitTrailingSentencePunct(rawSpan.slice(leadWs.length));
    const balanced = balanceParensInSpan(noTrail);
    const normalized = normalizeBareMathContent(balanced.text);
    if (normalized) {
      out += `${leadWs}${balanced.trimmedLeft}$${normalized}$${balanced.trimmedRight}${suffix}`;
    } else {
      out += rawSpan;
    }
    cursor = span.end;
  }
  out += line.slice(cursor);
  return out;
}

/**
 * Wraps bare LaTeX math expressions that were emitted without `$...$` delimiters
 * (e.g. `\vec{a} = \frac{\vec{F}}{m}.`, `F_ms = \mu_t N.`, `F_ms = \frac{N}{\mu_t}.`)
 * so XeLaTeX/pdfLaTeX never drops vectors, splits fractions, or renders escaped `\_`.
 * Pure prose segments without math-only commands are left completely untouched.
 */
export function wrapBareLatexMath(prose: string): string {
  if (!prose) return '';
  if (LATEX_ENV_GUARD_RE.test(prose)) return prose;
  if (!hasMathOnlyCommand(prose) && !UNICODE_MATH_CHAR_RE.test(prose) && !/[A-Za-z]_[A-Za-z0-9]+/.test(prose)) {
    return prose;
  }

  return prose
    .split(/\r?\n/)
    .map((line) => {
      if (isPureBareFormulaLine(line)) {
        const leadWs = (line.match(/^[ \t]*/) || [''])[0];
        const { core, suffix } = splitTrailingSentencePunct(line.slice(leadWs.length));
        const normalized = normalizeBareMathContent(core);
        return normalized ? `${leadWs}$${normalized}$${suffix}` : line;
      }
      return wrapMixedLineBareMath(line);
    })
    .join('\n');
}

/**
 * Escapes prose-only LaTeX special characters (%, &, #, _, stray $) and safely
 * wraps bare superscripts (e.g. m/s^2, t^2, s^-1, 10^{-3}) and bare LaTeX math
 * formulas (e.g. \vec{a} = \frac{\vec{F}}{m}, F_ms = \mu_t N) in closed $...$
 * so XeLaTeX never triggers "! Missing $ inserted." or drops math tokens.
 */
export function escapeLatexProseSegment(part: string): string {
  const withMath = wrapBareLatexMath(part);
  return withMath
    .split(MATH_SEGMENT_RE)
    .map((sub, idx) => {
      if (idx % 2 === 1) return sub;
      return sub
        .replace(/(?<!\\)%/g, '\\%')
        .replace(/(?<!\\)&/g, '\\&')
        .replace(/(?<!\\)#/g, '\\#')
        .replace(/(?<!\\)\$/g, '\\$')
        .replace(
          /(?<!\\)\^(?:\{([^{}]+)\}|([+-]?\d+|[a-zA-Z])|)/g,
          (_match, braced: string | undefined, simple: string | undefined) => {
            if (braced !== undefined) return `$^{${braced}}$`;
            if (simple !== undefined) return `$^{${simple}}$`;
            return '\\textasciicircum{}';
          },
        )
        .split(MATH_SEGMENT_RE)
        .map((inner, innerIdx) =>
          innerIdx % 2 === 1 ? inner : inner.replace(/(?<!\\)_/g, '\\_'),
        )
        .join('');
    })
    .join('');
}

/**
 * Formats decimal numbers inside math delimiters ($...$, $$...$$, \(...\), \[...\])
 * using Vietnamese LaTeX decimal comma `{,}`, e.g. $4.5\,\mathrm{s}$ -> $4{,}5\,\mathrm{s}$,
 * $4,5\,\mathrm{s}$ -> $4{,}5\,\mathrm{s}$.
 * Prose text and TikZ coordinates are never modified.
 */
export function formatDecimalCommasInMath(text: string): string {
  const input = String(text || '');
  if (!input) return '';
  return input
    .split(MATH_SEGMENT_RE)
    .map((part, idx) => {
      if (idx % 2 === 0) {
        return part;
      }
      return part.replace(/(?<=\d),(?=\d)/g, '{,}').replace(/(?<=\d)\.(?=\d)/g, '{,}');
    })
    .join('');
}

/**
 * Prepares prose + inline math content for examTemplate.js:
 * - Keeps math blocks verbatim (only normalizes decimal comma `{,}` inside math)
 * - Auto-wraps bare LaTeX formulas (missing `$...$`) and formats decimal commas inside them
 * - Escapes unescaped %, &, #, _, stray $ and wraps bare ^ exponents in prose
 * - Converts newlines in prose into LaTeX linebreaks (`\\ `) for clean sub-item formatting
 */
export function sanitizeLatexBodyText(raw: string): string {
  const text = String(raw || '').trim();
  if (!text) return '';

  return text
    .split(MATH_SEGMENT_RE)
    .map((part, idx) => {
      if (idx % 2 === 1) {
        return part.replace(/(?<=\d),(?=\d)/g, '{,}').replace(/(?<=\d)\.(?=\d)/g, '{,}');
      }
      return escapeLatexProseSegment(part)
        .split(MATH_SEGMENT_RE)
        .map((sub, subIdx) =>
          subIdx % 2 === 1
            ? sub.replace(/(?<=\d),(?=\d)/g, '{,}').replace(/(?<=\d)\.(?=\d)/g, '{,}')
            : sub.replace(/\r?\n+/g, '\\\\ '),
        )
        .join('');
    })
    .join('');
}

function stripOptionPrefix(text: string): string {
  return String(text || '').replace(/^[A-Da-d]\s*[\.\)\:\-]\s*/, '').trim();
}

export function parseMcqAnswerLetter(dapAn: string): 'A' | 'B' | 'C' | 'D' {
  const raw = String(dapAn || '').trim().toUpperCase();
  const direct = raw.match(/\b([ABCD])\b/);
  if (direct) return direct[1] as 'A' | 'B' | 'C' | 'D';
  const first = raw.charAt(0);
  if (first === 'A' || first === 'B' || first === 'C' || first === 'D') {
    return first;
  }
  return 'A';
}

export function parseTrueFalseItems(
  phuongAn: string[],
  dapAn: string,
): ExamTFSubItem[] {
  const rawAnswer = String(dapAn || '').trim();
  const truths: boolean[] = [false, false, false, false];
  const labels = ['a', 'b', 'c', 'd'];

  // Pattern 1: explicit label mapping "a) Đúng; b) Sai; c) Đ; d) S"
  let matchedExplicit = false;
  for (let i = 0; i < 4; i++) {
    const ch = labels[i];
    const re = new RegExp(
      `(?<![A-Za-zÀ-ỹ])${ch}\\s*[\\)\\.\\:\\-]?\\s*(đúng|sai|true|false|đ|s)(?![A-Za-zÀ-ỹ])`,
      'i',
    );
    const m = rawAnswer.match(re);
    if (m) {
      matchedExplicit = true;
      const token = m[1].toLowerCase();
      truths[i] = token === 'đúng' || token === 'đ' || token === 'true';
    }
  }

  // Pattern 2: sequence like "Đ - S - Đ - S" or "Đúng; Sai; Đúng; Sai"
  if (!matchedExplicit) {
    const tokens =
      rawAnswer.match(/(?<![A-Za-zÀ-ỹ])(?:đúng|sai|true|false|đ|s)(?![A-Za-zÀ-ỹ])/gi) || [];
    if (tokens.length > 0) {
      for (let i = 0; i < Math.min(4, tokens.length); i++) {
        const token = tokens[i].toLowerCase();
        truths[i] = token === 'đúng' || token === 'đ' || token === 'true';
      }
    }
  }

  return Array.from({ length: 4 }, (_, idx) => ({
    text: sanitizeLatexBodyText(stripOptionPrefix(phuongAn[idx] || '')),
    truth: truths[idx],
  }));
}

function cleanParams(params: Record<string, unknown> | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!params || typeof params !== 'object') return out;
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    out[k] = v;
  }
  return out;
}

export function safeRenderFigureLibrary(
  id: string,
  params?: Record<string, unknown>,
): string {
  try {
    if (!id || !getFigureLibraryTemplate(id)) return '';
    return renderFigureLibraryTemplate(id, cleanParams(params));
  } catch {
    return '';
  }
}

export function resolveQuestionFigureForTemplate(
  q: Pick<CauHoi | CauHoiTrongMaDe, 'hinh' | 'figure'>,
  extraTemplates: MauHinh[] = [],
): { figure: ExamFigureRef | null; figPos?: 'side' | 'below' } {
  const mapPlacement = (p: string | undefined): 'side' | 'below' | undefined => {
    if (p === 'right' || p === 'side') return 'side';
    if (p === 'below') return 'below';
    return undefined;
  };

  // 1. Direct FigureLibrary reference on q.figure
  if (q.figure && q.figure.template_id && q.figure.template_id !== 'NONE') {
    const tid = q.figure.template_id;
    if (getFigureLibraryTemplate(tid)) {
      const rendered = safeRenderFigureLibrary(tid, q.figure.params);
      if (rendered) {
        return {
          figure: {
            template_id: tid,
            params: cleanParams(q.figure.params),
          },
          figPos: mapPlacement(q.figure.placement),
        };
      }
    }
  }

  // 2. Normalized HinhCauHoi on q.hinh
  const hinh: HinhCauHoi | null =
    q.hinh ?? (q.figure ? chuanHoaHinh(null, extraTemplates, q.figure) : null);
  if (!hinh) return { figure: null };

  const figPos = mapPlacement(q.figure?.placement ?? hinh.placement);

  // 2a. Custom raw TikZ
  if (hinh.maMau === CUSTOM_TIKZ_CODE) {
    const tikz = lamSachMaTikZ(hinh.maTikZTuViet || '');
    if (!tikz) return { figure: null };
    return { figure: { tikz }, figPos };
  }

  // 2b. FigureLibrary template ID
  if (getFigureLibraryTemplate(hinh.maMau)) {
    const rendered = safeRenderFigureLibrary(hinh.maMau, hinh.thongSo);
    if (rendered) {
      return {
        figure: {
          template_id: hinh.maMau,
          params: cleanParams(hinh.thongSo),
        },
        figPos,
      };
    }
  }

  // 2c. Legacy diagramBank template fallback -> render to raw tikz
  const checked = hopNhatVaKiemTraThongSo(hinh.maMau, hinh.thongSo, extraTemplates);
  if (checked.mau) {
    const tikz = lamSachMaTikZ(checked.mau.sinhMaTikZ(checked.thongSo));
    if (tikz) {
      return { figure: { tikz }, figPos };
    }
  }

  return { figure: null };
}

function buildLessonSuffix(
  q: { lessonId?: string; lessonTitle?: string; source?: string },
  includeLessonLabels: boolean,
): string {
  if (!includeLessonLabels) return '';
  const fromCatalog = q.lessonId ? findLessonById(q.lessonId, 'Vật lí') : null;
  const label = (q.lessonTitle || fromCatalog?.displayLabel || q.source || '').trim();
  if (!label) return '';
  return ` \\textit{[${sanitizeLatexBodyText(label)}]}`;
}

export const DANG_TO_PART_TYPE: Record<DangCauHoi, ExamPartType> = {
  nhieu_lua_chon: 'mcq',
  dung_sai: 'tf',
  tra_loi_ngan: 'short',
  tu_luan: 'essay',
};

function mapQuestionToTemplateItem(
  q: Pick<
    CauHoi,
    | 'dang'
    | 'noiDung'
    | 'phuongAn'
    | 'dapAn'
    | 'loiGiai'
    | 'hinh'
    | 'figure'
    | 'lessonId'
    | 'lessonTitle'
    | 'source'
    | 'cols'
  >,
  extraTemplates: MauHinh[],
  globalCols: GlobalMcqCols,
  includeLessonLabels: boolean,
  points?: number,
) {
  const { figure, figPos } = resolveQuestionFigureForTemplate(q, extraTemplates);
  const stem = sanitizeLatexBodyText(q.noiDung);
  const lessonNote = buildLessonSuffix(q, includeLessonLabels);
  const solutionBase = sanitizeLatexBodyText(q.loiGiai || '');
  const solution = `${solutionBase}${lessonNote}`.trim() || undefined;

  if (q.dang === 'nhieu_lua_chon') {
    const options = Array.from({ length: 4 }, (_, idx) =>
      sanitizeLatexBodyText(stripOptionPrefix(q.phuongAn[idx] || '')),
    );
    const effectiveCols =
      q.cols || (globalCols !== 'auto' ? globalCols : undefined);
    const item: ExamMCQQuestion = {
      stem,
      options,
      answer: parseMcqAnswerLetter(q.dapAn),
      solution,
      figure,
      figPos,
      cols: effectiveCols,
      points,
    };
    return item;
  }

  if (q.dang === 'dung_sai') {
    const item: ExamTFQuestion = {
      stem,
      items: parseTrueFalseItems(q.phuongAn, q.dapAn),
      solution,
      figure,
      figPos,
      points,
    };
    return item;
  }

  if (q.dang === 'tra_loi_ngan') {
    const item: ExamShortQuestion = {
      stem,
      answer: sanitizeLatexBodyText(String(q.dapAn || '').trim()),
      solution,
      figure,
      figPos,
      points,
    };
    return item;
  }

  const item: ExamEssayQuestion = {
    stem,
    points,
    lines: 5,
    solution,
    figure,
    figPos,
  };
  return item;
}

export interface ConvertToExamOptions {
  meta?: Partial<ExamMeta>;
  phanCauTruc?: Record<DangCauHoi, PhanCauTrucDe>;
  extraTemplates?: MauHinh[];
  globalCols?: GlobalMcqCols;
  includeLessonLabels?: boolean;
  mode?: ExamMode;
  tieuDeFallback?: string;
  monFallback?: string;
}

export function convertQuestionsToExamData(
  questions: CauHoi[],
  options: ConvertToExamOptions = {},
): ExamData {
  const extraTemplates = options.extraTemplates || [];
  const globalCols = options.globalCols || 'auto';
  // Never leak SGK lesson labels into student exam or practice sheets
  const allowLessonLabel =
    Boolean(options.includeLessonLabels) && options.mode === 'solution';
  const effectivePhan =
    options.phanCauTruc ?? taoCauTrucKhopNganHang(questions);

  const meta: ExamMeta = {
    ...DEFAULT_EXAM_META,
    ...(options.tieuDeFallback ? { tenDe: options.tieuDeFallback } : {}),
    ...(options.monFallback ? { monLop: `Môn: ${options.monFallback}` } : {}),
    ...(options.meta || {}),
  };

  const parts: ExamPart[] = [];
  for (const dang of DANH_SACH_DANG_CAU_HO) {
    const group = questions.filter((q) => q.dang === dang);
    if (group.length === 0) continue;
    const partPoints = effectivePhan[dang]?.diemPhan;
    const perQ =
      typeof partPoints === 'number' && partPoints > 0
        ? Math.round((partPoints / group.length) * 100) / 100
        : undefined;
    parts.push({
      type: DANG_TO_PART_TYPE[dang],
      points: typeof partPoints === 'number' && partPoints > 0 ? partPoints : null,
      questions: group.map((q) =>
        mapQuestionToTemplateItem(
          q,
          extraTemplates,
          globalCols,
          allowLessonLabel,
          dang === 'tu_luan' ? perQ : undefined,
        ),
      ),
    });
  }

  return { meta, parts };
}

export function convertShuffledExamToExamData(
  variant: MaDeDaTron,
  options: ConvertToExamOptions = {},
): ExamData {
  const extraTemplates = options.extraTemplates || [];
  const globalCols = options.globalCols || 'auto';
  const allowLessonLabel =
    Boolean(options.includeLessonLabels) && options.mode === 'solution';

  const meta: ExamMeta = {
    ...DEFAULT_EXAM_META,
    ...(options.tieuDeFallback ? { tenDe: options.tieuDeFallback } : {}),
    ...(options.monFallback ? { monLop: `Môn: ${options.monFallback}` } : {}),
    ...(options.meta || {}),
    maDe: variant.maDe,
  };

  const parts: ExamPart[] = variant.phan
    .filter((p) => p.cauHoi.length > 0)
    .map((p) => ({
      type: DANG_TO_PART_TYPE[p.dang],
      points: p.tongDiem > 0 ? p.tongDiem : null,
      questions: p.cauHoi.map((q) =>
        mapQuestionToTemplateItem(
          q,
          extraTemplates,
          globalCols,
          allowLessonLabel,
          p.dang === 'tu_luan' && q.diemToiDa > 0 ? q.diemToiDa : undefined,
        ),
      ),
    }));

  return { meta, parts };
}

export function formatCmValue(raw: string | number, allowNegative = false): string {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const val = allowNegative ? raw : Math.max(0, raw);
    return `${Math.round(val * 100) / 100}cm`;
  }
  const s = String(raw || '').trim().replace(',', '.');
  if (!s) return '0cm';
  if (/^-?\d+(\.\d+)?cm$/i.test(s)) return s;
  const num = parseFloat(s);
  if (!Number.isFinite(num)) return '0cm';
  const safe = allowNegative ? num : Math.max(0, num);
  return `${Math.round(safe * 100) / 100}cm`;
}

export function parseCmNumber(raw: string | undefined, fallback: number): number {
  const s = String(raw || '').trim().replace(',', '.').replace(/cm$/i, '');
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : fallback;
}

export function buildExamTexFromTemplate(
  exam: ExamData,
  prefs: ExamExportStylePrefs = DEFAULT_EXAM_STYLE_PREFS,
  overrides: {
    mode?: ExamMode;
    theme?: ExamThemeId;
    maDe?: string;
    answerKey?: boolean;
  } = {},
): string {
  ensureTemplateGlobals();
  const effectiveMeta: ExamMeta = {
    ...exam.meta,
    ...(overrides.maDe !== undefined ? { maDe: overrides.maDe } : {}),
  };
  const examWithMeta: ExamData = {
    meta: effectiveMeta,
    parts: exam.parts,
  };
  return buildDocument(examWithMeta, {
    theme: overrides.theme ?? prefs.theme,
    mode: overrides.mode ?? prefs.mode,
    numbering: prefs.numbering,
    showPoints: prefs.showPoints,
    answerKey: overrides.answerKey ?? prefs.answerKey,
    figPos: prefs.figPos,
    qBase: formatCmValue(prefs.qBase, false),
    qGap: formatCmValue(prefs.qGap, true),
    textRatio: prefs.textRatio,
    figScale: prefs.figScale,
    lineGap: formatCmValue(prefs.lineGap, false),
    renderFigure: safeRenderFigureLibrary,
    figurePrelude: FIGURE_LIBRARY_PRELUDE,
  });
}

/**
 * Generates raw body macros matching examTemplate.js for a single part/variant
 * (used by multi-variant Overleaf/ZIP bundles so every file shares the new theme).
 */
export function buildExamPreambleFromPrefs(
  prefs: ExamExportStylePrefs,
  meta: ExamMeta,
  mode: ExamMode = prefs.mode,
): string {
  ensureTemplateGlobals();
  return buildPreamble({
    theme: prefs.theme,
    mode,
    meta,
    figurePrelude: FIGURE_LIBRARY_PRELUDE,
    qBase: formatCmValue(prefs.qBase, false),
    qGap: formatCmValue(prefs.qGap, true),
    textRatio: prefs.textRatio,
    figScale: prefs.figScale,
    lineGap: formatCmValue(prefs.lineGap, false),
  });
}
