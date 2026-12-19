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
  figPos: 'side' | 'below';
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
  figPos: 'side',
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
    figPos: raw.figPos === 'below' ? 'below' : 'side',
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

const MATH_SEGMENT_RE = /(\$\$[\s\S]*?\$\$|\$[^$]*\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\))/g;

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
 * - Escapes unescaped %, &, #, _ in prose text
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
      return part
        .replace(/(?<!\\)%/g, '\\%')
        .replace(/(?<!\\)&/g, '\\&')
        .replace(/(?<!\\)#/g, '\\#')
        .replace(/(?<!\\)_/g, '\\_')
        .replace(/\r?\n+/g, '\\\\ ');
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
