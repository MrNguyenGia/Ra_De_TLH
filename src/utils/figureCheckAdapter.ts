import {
  TEMPLATES,
  REF_RE,
  checkFigure,
  applyPolicy,
  type FigureCheckInput,
  type FigureCheckResult,
  type FigureIssue,
  type FigureTemplateMeta,
} from '../lib/figureCheck.js';
import {
  get as getFigureLibraryTemplate,
  render as renderFigureLibraryTemplate,
  toCheckTemplates as toFigureLibraryCheckTemplates,
} from '../lib/figureLibrary.js';
import { KHO_MAU_HINH } from '../data/diagramBank.ts';
import {
  CUSTOM_TIKZ_CODE,
  type CauHoi,
  type CauHoiFigure,
  type MauHinh,
} from '../types/exam.ts';
import { taoFigureTuHinh } from './questionSchema.ts';

export interface TemplateOverrideEntry {
  keywords?: string[];
  params?: Record<string, string>;
  paramUnits?: Record<string, string>;
}

export type TemplateOverridesMap = Record<string, TemplateOverrideEntry>;

export interface AdaptedFigureCheckResult {
  status: 'ok' | 'warn' | 'error';
  code: string;
  reasons: string[];
  issues: FigureIssue[];
  suggest?: string | null;
}

export type RenderFigureSafeResult =
  | { ok: true; tikz: string }
  | { ok: false; error: string };

export function renderFigureSafe(
  templateId: string,
  params?: Record<string, unknown> | null,
  opts?: { scale?: number },
): RenderFigureSafeResult {
  try {
    const tikz = renderFigureLibraryTemplate(templateId, params || {}, opts);
    return { ok: true, tikz };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : `Không thể kết xuất mẫu hình "${templateId}".`,
    };
  }
}

export function getFigureLibraryCheckTemplates(): Record<string, FigureTemplateMeta> {
  return toFigureLibraryCheckTemplates();
}

const APP_REGISTERED_EXTRA_TEMPLATES: Record<string, FigureTemplateMeta> = {
  incline: {
    keywords: [...(TEMPLATES.incline?.keywords || [])],
    params: { ...(TEMPLATES.incline?.params || {}), angle_deg: 'deg' },
  },
  two_vehicles: {
    keywords: [...(TEMPLATES.two_vehicles?.keywords || [])],
    params: { ...(TEMPLATES.two_vehicles?.params || {}), distance_label: 'm' },
  },
  spring: {
    keywords: [...(TEMPLATES.spring?.keywords || [])],
    params: { ...(TEMPLATES.spring?.params || {}), k_label: 'N/m', m_label: 'kg' },
  },
  capacitor: {
    keywords: ['tụ điện', 'điện dung', 'bản tụ', 'ghép tụ', 'điện tích tụ'],
    params: { U_label: 'V', d_label: 'm' },
  },
  gas_model: {
    keywords: [
      'xi-lanh',
      'xi lanh',
      'pít-tông',
      'pit-tong',
      'piston',
      'phân tử chất khí',
      'động học phân tử',
      'chất khí',
    ],
    params: { p_label: 'Pa', v_label: 'l', t_label: 'K' },
  },
};

export function getBaseTemplatesRegistry(): Record<string, FigureTemplateMeta> {
  const out: Record<string, FigureTemplateMeta> = {};
  for (const [id, meta] of Object.entries(TEMPLATES)) {
    out[id] = {
      keywords: [...(meta.keywords || [])],
      params: { ...(meta.params || {}) },
    };
  }
  const libTemplates = toFigureLibraryCheckTemplates();
  for (const [id, meta] of Object.entries(libTemplates)) {
    out[id] = {
      keywords: [...(meta.keywords || [])],
      params: { ...(meta.params || {}) },
      ...(Array.isArray(meta.lessons) ? { lessons: [...meta.lessons] } : {}),
      ...(meta.name ? { name: meta.name } : {}),
    };
  }
  for (const [id, extra] of Object.entries(APP_REGISTERED_EXTRA_TEMPLATES)) {
    const prev = out[id];
    const mergedKw = Array.from(
      new Set([...(prev?.keywords || []), ...(extra.keywords || [])]),
    );
    out[id] = {
      keywords: mergedKw,
      params: { ...(prev?.params || {}), ...extra.params },
      ...(prev?.lessons ? { lessons: [...prev.lessons] } : {}),
      ...(prev?.name ? { name: prev.name } : {}),
    };
  }
  return out;
}

let activeOverrides: TemplateOverridesMap = {};

export function setActiveTemplateOverrides(overrides: TemplateOverridesMap): void {
  activeOverrides = overrides && typeof overrides === 'object' ? { ...overrides } : {};
}

export function getActiveTemplatesMap(
  overrides: TemplateOverridesMap = activeOverrides,
): Record<string, FigureTemplateMeta> {
  const registry = getBaseTemplatesRegistry();
  for (const [id, ov] of Object.entries(overrides || {})) {
    if (!ov || typeof ov !== 'object') continue;
    const prev = registry[id] || { keywords: [], params: {} };
    const nextParams =
      ov.params && typeof ov.params === 'object'
        ? { ...ov.params }
        : ov.paramUnits && typeof ov.paramUnits === 'object'
          ? { ...ov.paramUnits }
          : { ...prev.params };
    registry[id] = {
      keywords: Array.isArray(ov.keywords)
        ? ov.keywords.map((s) => String(s).trim()).filter(Boolean)
        : [...prev.keywords],
      params: nextParams,
      ...(prev.lessons ? { lessons: [...prev.lessons] } : {}),
      ...(prev.name ? { name: prev.name } : {}),
    };
  }
  return registry;
}

export function buildFigureCheckInput(
  cauHoi: {
    noiDung?: string;
    stem?: string;
    phuongAn?: string[];
    statements?: string[];
    loiGiai?: string;
    solution?: string;
    lessonId?: string;
    lessonTags?: string[];
    figure?: CauHoiFigure | null;
    hinh?: CauHoi['hinh'];
  },
  lessonTags?: string[],
): FigureCheckInput {
  const resolvedFigure =
    cauHoi.figure !== undefined
      ? cauHoi.figure
      : cauHoi.hinh
        ? taoFigureTuHinh(cauHoi.hinh)
        : undefined;

  return {
    stem: cauHoi.stem ?? cauHoi.noiDung ?? '',
    statements: cauHoi.statements ?? cauHoi.phuongAn ?? [],
    solution: cauHoi.solution ?? cauHoi.loiGiai ?? '',
    ...(cauHoi.lessonId ? { lessonId: cauHoi.lessonId } : {}),
    lessonTags: lessonTags ?? cauHoi.lessonTags,
    figure: resolvedFigure,
  };
}

function mapFigureIssueCode(code: string): string {
  if (code === 'TEMPLATE_NOT_IN_STEM') return 'KEYWORD_MISMATCH';
  return code;
}

export function adaptFigureCheckResult(
  raw: FigureCheckResult,
): AdaptedFigureCheckResult {
  const issues = (Array.isArray(raw.issues) ? raw.issues : []).map((i) => ({
    ...i,
    code: mapFigureIssueCode(i.code),
  }));
  const primary = issues.find((i) => i.level === 'error') || issues[0];
  return {
    status: raw.status,
    code: primary?.code || 'OK',
    reasons: issues.map((i) => i.msg),
    issues,
    ...(raw.suggest ? { suggest: raw.suggest } : {}),
  };
}

function isLegacyOrCustomTemplateId(
  templateId: string | undefined,
  extraTemplates: MauHinh[] = [],
): boolean {
  if (!templateId) return false;
  if (templateId === CUSTOM_TIKZ_CODE) return true;
  if (/^(TOAN|HOA|LI)_/.test(templateId)) return true;
  return extraTemplates.some((m) => m.ma === templateId);
}

function resolveTemplatesForCheck(
  templates: Record<string, FigureTemplateMeta>,
  input: FigureCheckInput,
): Record<string, FigureTemplateMeta> {
  if (
    Array.isArray(input.lessonTags) &&
    input.lessonTags.includes('spring') &&
    !input.lessonTags.includes('spring_oscillator') &&
    !input.lessonTags.includes('spring_hooke')
  ) {
    const filtered: Record<string, FigureTemplateMeta> = { ...templates };
    delete filtered.spring_oscillator;
    delete filtered.spring_hooke;
    return filtered;
  }
  return templates;
}

export function checkQuestionFigure(
  cauHoi: Parameters<typeof buildFigureCheckInput>[0],
  lessonTags?: string[],
  extraTemplates: MauHinh[] = [],
  templatesOverride?: Record<string, FigureTemplateMeta>,
): AdaptedFigureCheckResult {
  const input = buildFigureCheckInput(cauHoi, lessonTags);
  const templates = resolveTemplatesForCheck(
    templatesOverride ?? getActiveTemplatesMap(),
    input,
  );

  if (
    input.figure &&
    !templates[input.figure.template_id] &&
    isLegacyOrCustomTemplateId(input.figure.template_id, extraTemplates)
  ) {
    // Allow Toán / Hóa / custom TikZ templates outside the KNTT Vật lí registry
    const knownInBank =
      input.figure.template_id === CUSTOM_TIKZ_CODE ||
      KHO_MAU_HINH.some((m) => m.ma === input.figure?.template_id) ||
      extraTemplates.some((m) => m.ma === input.figure?.template_id);
    if (knownInBank) {
      return {
        status: 'ok',
        code: 'OK',
        reasons: [],
        issues: [],
      };
    }
  }

  const rawRes = checkFigure(input, templates);
  const issues: FigureIssue[] = [...(rawRes.issues || [])];
  let status = rawRes.status;

  // Enforce C.3 strictly for pure-theory lessons where lessonTags is explicitly []
  if (
    Array.isArray(input.lessonTags) &&
    input.lessonTags.length === 0 &&
    input.figure &&
    status !== 'error'
  ) {
    issues.push({
      level: 'error',
      code: 'OUT_OF_LESSON',
      msg: 'Bài học lý thuyết thuần túy không sử dụng mẫu hình minh họa.',
    });
    status = 'error';
  }

  // Verify FigureLibrary params render without unknown parameter errors when no legacy schema keys are used
  if (input.figure && getFigureLibraryTemplate(input.figure.template_id)) {
    const p = input.figure.params || {};
    const looksLegacy =
      (input.figure.template_id === 'vt_graph' && (Array.isArray(p.points) || 't_unit' in p)) ||
      (input.figure.template_id === 'incline' && (Array.isArray(p.balls) || 'angle_deg' in p)) ||
      (input.figure.template_id === 'two_vehicles' && (Array.isArray(p.vehicles) || 'distance_label' in p)) ||
      (input.figure.template_id === 'capacitor' && ('mode' in p || 'C_label' in p || 'U_label' in p)) ||
      (input.figure.template_id === 'gas_graph' && ('axes' in p || 'process' in p));
    if (!looksLegacy) {
      const rendered = renderFigureSafe(input.figure.template_id, p);
      if (!rendered.ok) {
        issues.push({
          level: 'error',
          code: 'PARAM_MISMATCH',
          msg: rendered.error,
        });
        status = 'error';
      }
    }
  }

  return adaptFigureCheckResult({
    status,
    issues,
    ...(rawRes.suggest ? { suggest: rawRes.suggest } : {}),
  });
}

export function applyQuestionFigurePolicy<
  T extends Partial<CauHoi> & {
    stem?: string;
    statements?: string[];
    solution?: string;
    lessonTags?: string[];
  },
>(
  cauHoi: T,
  lessonTags?: string[],
  extraTemplates: MauHinh[] = [],
  templatesOverride?: Record<string, FigureTemplateMeta>,
): T & {
  figure?: CauHoiFigure | null;
  figureRejected?: CauHoiFigure | null;
  figureCheck: AdaptedFigureCheckResult;
  needsReview: boolean;
} {
  const input = buildFigureCheckInput(cauHoi, lessonTags);
  const templates = resolveTemplatesForCheck(
    templatesOverride ?? getActiveTemplatesMap(),
    input,
  );
  const checked = checkQuestionFigure(cauHoi, lessonTags, extraTemplates, templates);

  if (
    input.figure &&
    !templates[input.figure.template_id] &&
    isLegacyOrCustomTemplateId(input.figure.template_id, extraTemplates)
  ) {
    return {
      ...cauHoi,
      figure: input.figure as CauHoiFigure,
      figureCheck: checked,
      needsReview: false,
    };
  }

  const applied = applyPolicy(input, templates);
  const shouldStrip =
    checked.status === 'error' && Boolean(input.figure);

  if (shouldStrip) {
    return {
      ...cauHoi,
      ...(applied.figure === null || shouldStrip ? { hinh: null } : {}),
      figure: null,
      figureRejected: (applied.figureRejected ?? input.figure) as CauHoiFigure,
      figureCheck: checked,
      needsReview: true,
    };
  }

  return {
    ...cauHoi,
    figure: (applied.figure ?? input.figure ?? null) as CauHoiFigure | null,
    figureCheck: checked,
    needsReview: checked.status !== 'ok',
  };
}

export { REF_RE, TEMPLATES };
