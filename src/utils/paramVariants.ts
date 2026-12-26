import { parse } from 'mathjs';
import { taoBoSinhSoNgauNhien, tronMangCoHatGiong } from './examShuffler.ts';

// Bước 4f: câu hỏi "tham số hóa". Số liệu do code sinh theo hạt giống, đáp án do code tính.
// Gemini chỉ cung cấp MẪU (đề bài có chỗ trống, công thức đáp án, các lỗi sai thường gặp).
// Biểu thức được kiểm bằng danh sách cho phép trên cây cú pháp, không dùng eval.

export interface ParamSpec {
  name: string;
  min: number;
  max: number;
  step?: number;
  decimals?: number;
}

export interface ParametricTemplate {
  dang: 'nhieu_lua_chon' | 'tra_loi_ngan';
  stemTemplate: string;
  params: ParamSpec[];
  constraints?: string[];
  answerExpr: string;
  answerDecimals?: number;
  unit?: string;
  /** Biểu thức của các phương án nhiễu (cần >= 3 cho trắc nghiệm). */
  distractors?: string[];
  /** Mặc định '{value}' (kèm đơn vị nếu có). */
  optionTemplate?: string;
  solutionTemplate?: string;
  /** Ánh xạ tham số hình: '{h}' -> số, '=2*h' -> số tính, 'chuỗi {h} m' -> chuỗi. */
  figureBinding?: Record<string, string | number>;
  /** Trả lời ngắn: số ô tối đa của phiếu (gồm dấu '-' và ','). Mặc định 4. */
  maxChars?: number;
}

export interface ParamInstance {
  values: Record<string, number>;
  valuesText: Record<string, string>;
  stem: string;
  options: string[] | null;
  /** Trắc nghiệm: chữ cái A-D. Trả lời ngắn: số đã định dạng (dấu phẩy). */
  dapAn: string;
  correctIndex: number | null;
  answerValue: number;
  answerText: string;
  solution: string;
  figureParams: Record<string, string | number>;
  signature: string;
}

export interface TemplateCheck {
  ok: boolean;
  errors: string[];
}

const ALLOWED_FUNCTIONS = new Set([
  'sqrt', 'cbrt', 'abs', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2',
  'sind', 'cosd', 'tand', 'log', 'log10', 'exp', 'pow', 'min', 'max', 'round',
  'floor', 'ceil', 'square',
]);
const ALLOWED_CONSTANTS = new Set(['pi', 'e']);
const ALLOWED_OPERATORS = new Set([
  '+', '-', '*', '/', '^', '%', '<', '>', '<=', '>=', '==', '!=', 'and', 'or', 'not',
]);
const RESERVED_NAMES = new Set([...ALLOWED_FUNCTIONS, ...ALLOWED_CONSTANTS, 'ketqua', 'unit', 'value']);
const MAX_EXPR_LENGTH = 300;
const MAX_ABS_VALUE = 1e9;
const DEG = Math.PI / 180;

const MATH_FUNCTIONS: Record<string, (...args: number[]) => number> = {
  sind: (x) => Math.sin(x * DEG),
  cosd: (x) => Math.cos(x * DEG),
  tand: (x) => Math.tan(x * DEG),
  cbrt: (x) => Math.cbrt(x),
  square: (x) => x * x,
  round: (x, d = 0) => {
    const f = 10 ** d;
    return Math.round(x * f) / f;
  },
};

interface CompiledExpr {
  evaluate: (scope: Record<string, unknown>) => unknown;
}

function checkExpression(expr: string, symbols: Set<string>): { node: CompiledExpr | null; error: string | null } {
  if (typeof expr !== 'string' || !expr.trim()) return { node: null, error: 'Biểu thức rỗng' };
  if (expr.length > MAX_EXPR_LENGTH) return { node: null, error: 'Biểu thức quá dài' };
  let tree;
  try {
    tree = parse(expr);
  } catch {
    return { node: null, error: `Biểu thức không hợp lệ: ${expr}` };
  }
  let error: string | null = null;
  tree.traverse((node, path) => {
    if (error) return;
    switch (node.type) {
      case 'ConstantNode': {
        if (typeof (node as unknown as { value: unknown }).value !== 'number') {
          error = `Chỉ cho phép hằng số: ${expr}`;
        }
        break;
      }
      case 'ParenthesisNode':
        break;
      case 'OperatorNode': {
        const op = (node as unknown as { op: string }).op;
        if (!ALLOWED_OPERATORS.has(op)) error = `Toán tử không được phép "${op}" trong: ${expr}`;
        break;
      }
      case 'FunctionNode':
        break;
      case 'SymbolNode': {
        const name = (node as unknown as { name: string }).name;
        if (path === 'fn') {
          if (!ALLOWED_FUNCTIONS.has(name)) error = `Hàm không được phép "${name}" trong: ${expr}`;
        } else if (!symbols.has(name) && !ALLOWED_CONSTANTS.has(name)) {
          error = `Biến chưa khai báo "${name}" trong: ${expr}`;
        }
        break;
      }
      default:
        error = `Cú pháp không được phép (${node.type}) trong: ${expr}`;
    }
  });
  if (error) return { node: null, error };
  return { node: tree.compile() as CompiledExpr, error: null };
}

function runNumber(compiled: CompiledExpr, scope: Record<string, unknown>): number | null {
  try {
    const out = compiled.evaluate({ ...MATH_FUNCTIONS, ...scope });
    if (typeof out !== 'number' || !Number.isFinite(out) || Math.abs(out) > MAX_ABS_VALUE) return null;
    return out;
  } catch {
    return null;
  }
}

function runBoolean(compiled: CompiledExpr, scope: Record<string, unknown>): boolean | null {
  try {
    const out = compiled.evaluate({ ...MATH_FUNCTIONS, ...scope });
    if (typeof out === 'boolean') return out;
    if (typeof out === 'number') return out !== 0;
    return null;
  } catch {
    return null;
  }
}

function decimalsOf(x: number): number {
  const s = String(x);
  if (s.includes('e-')) return Number(s.split('e-')[1]);
  const i = s.indexOf('.');
  return i < 0 ? 0 : s.length - i - 1;
}

/** Định dạng số kiểu Việt Nam: dấu phẩy thập phân, bỏ số 0 thừa, không có "-0". */
export function formatSo(x: number, decimals: number): string {
  let r = Number(x.toFixed(Math.max(0, decimals)));
  if (Object.is(r, -0)) r = 0;
  return String(r).replace('.', ',');
}

function substitute(template: string, map: Record<string, string>): string {
  return template.replace(/\{([A-Za-z][A-Za-z0-9_]*)\}/g, (m, key: string) =>
    Object.prototype.hasOwnProperty.call(map, key) ? map[key] : m,
  );
}

function paramDecimals(p: ParamSpec): number {
  return p.decimals ?? decimalsOf(p.step ?? 1);
}

export function validateTemplate(t: ParametricTemplate): TemplateCheck {
  const errors: string[] = [];
  if (t.dang !== 'nhieu_lua_chon' && t.dang !== 'tra_loi_ngan') errors.push('Dạng câu phải là nhieu_lua_chon hoặc tra_loi_ngan');
  if (typeof t.stemTemplate !== 'string' || !t.stemTemplate.trim()) errors.push('Thiếu đề bài mẫu');
  if (!Array.isArray(t.params) || t.params.length === 0) errors.push('Cần ít nhất 1 tham số');
  const names = new Set<string>();
  for (const p of t.params ?? []) {
    if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(p.name ?? '')) {
      errors.push(`Tên tham số không hợp lệ: ${p.name}`);
      continue;
    }
    if (RESERVED_NAMES.has(p.name)) errors.push(`Tên tham số trùng tên hàm/hằng: ${p.name}`);
    if (names.has(p.name)) errors.push(`Trùng tên tham số: ${p.name}`);
    names.add(p.name);
    if (![p.min, p.max].every(Number.isFinite) || p.min > p.max) errors.push(`Khoảng giá trị sai ở ${p.name}`);
    if (p.step !== undefined && !(p.step > 0)) errors.push(`Bước nhảy phải dương ở ${p.name}`);
  }
  const check = (expr: string | undefined, label: string) => {
    const r = checkExpression(expr ?? '', names);
    if (r.error) errors.push(`${label}: ${r.error}`);
  };
  check(t.answerExpr, 'Công thức đáp án');
  (t.constraints ?? []).forEach((c, i) => check(c, `Ràng buộc ${i + 1}`));
  if (t.dang === 'nhieu_lua_chon') {
    if (!t.distractors || t.distractors.length < 3) errors.push('Trắc nghiệm cần ít nhất 3 phương án nhiễu');
    (t.distractors ?? []).forEach((d, i) => check(d, `Phương án nhiễu ${i + 1}`));
  }
  for (const [k, v] of Object.entries(t.figureBinding ?? {})) {
    if (typeof v === 'string' && v.startsWith('=')) check(v.slice(1), `Hình ${k}`);
  }
  return { ok: errors.length === 0, errors };
}

function sampleValue(p: ParamSpec, rng: () => number): number {
  const step = p.step ?? 1;
  const n = Math.floor((p.max - p.min) / step + 1e-9);
  const k = Math.floor(rng() * (n + 1));
  return Number((p.min + k * step).toFixed(paramDecimals(p)));
}

export interface InstantiateOptions {
  /** Các chữ ký (signature) đã dùng, cố gắng tránh trùng. */
  avoid?: ReadonlySet<string>;
  maxAttempts?: number;
}

export function instantiate(t: ParametricTemplate, seed: string, opts: InstantiateOptions = {}): ParamInstance | null {
  const check = validateTemplate(t);
  if (!check.ok) return null;
  const names = new Set(t.params.map((p) => p.name));
  const answerC = checkExpression(t.answerExpr, names).node!;
  const constraintsC = (t.constraints ?? []).map((c) => checkExpression(c, names).node!);
  const distractorsC = (t.distractors ?? []).map((d) => checkExpression(d, names).node!);
  const answerDecimals = t.answerDecimals ?? 2;
  const maxChars = t.maxChars ?? 4;
  const rng = taoBoSinhSoNgauNhien(seed);
  const maxAttempts = opts.maxAttempts ?? 400;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const values: Record<string, number> = {};
    for (const p of t.params) values[p.name] = sampleValue(p, rng);
    if (constraintsC.some((c) => runBoolean(c, values) !== true)) continue;

    const signature = t.params.map((p) => `${p.name}=${values[p.name]}`).join(';');
    if (opts.avoid?.has(signature) && attempt < maxAttempts * 0.6) continue;

    const raw = runNumber(answerC, values);
    if (raw === null) continue;
    const answerText = formatSo(raw, answerDecimals);
    const answerValue = Number(raw.toFixed(answerDecimals));

    let options: string[] | null = null;
    let correctIndex: number | null = null;
    let dapAn = answerText;

    if (t.dang === 'tra_loi_ngan') {
      if (answerText.length > maxChars) continue;
    } else {
      const seen = new Set([answerText]);
      const wrong: string[] = [];
      for (const dc of distractorsC) {
        const v = runNumber(dc, values);
        if (v === null) continue;
        const txt = formatSo(v, answerDecimals);
        if (seen.has(txt)) continue;
        seen.add(txt);
        wrong.push(txt);
      }
      if (wrong.length < 3) continue;
      const chosen = tronMangCoHatGiong(wrong, rng).slice(0, 3);
      const unitTail = t.unit ? ` ${t.unit}` : '';
      const fmt = (txt: string) =>
        substitute(t.optionTemplate ?? `{value}${unitTail}`, { value: txt, unit: t.unit ?? '' });
      const pool = tronMangCoHatGiong([{ txt: answerText, ok: true }, ...chosen.map((txt) => ({ txt, ok: false }))], rng);
      options = pool.map((o) => fmt(o.txt));
      correctIndex = pool.findIndex((o) => o.ok);
      dapAn = String.fromCharCode(65 + correctIndex);
    }

    const valuesText: Record<string, string> = {};
    for (const p of t.params) valuesText[p.name] = formatSo(values[p.name], paramDecimals(p));
    const stem = substitute(t.stemTemplate, valuesText);
    const solution = substitute(t.solutionTemplate ?? '', {
      ...valuesText,
      ketqua: answerText,
      unit: t.unit ?? '',
    });

    const figureParams: Record<string, string | number> = {};
    for (const [key, spec] of Object.entries(t.figureBinding ?? {})) {
      if (typeof spec === 'number') {
        figureParams[key] = spec;
      } else if (spec.startsWith('=')) {
        const c = checkExpression(spec.slice(1), names).node!;
        const v = runNumber(c, values);
        if (v !== null) figureParams[key] = Number(v.toFixed(6));
      } else {
        const whole = spec.match(/^\{([A-Za-z][A-Za-z0-9_]*)\}$/);
        if (whole && whole[1] in values) figureParams[key] = values[whole[1]];
        else figureParams[key] = substitute(spec, valuesText);
      }
    }

    return {
      values, valuesText, stem, options, dapAn, correctIndex,
      answerValue, answerText, solution, figureParams, signature,
    };
  }
  return null;
}

export interface MakeVariantsInput {
  seedBase: string;
  questionId: string;
  maDeList: string[];
}

/** Mỗi mã đề một bộ số liệu riêng (cố gắng không trùng nhau); null nếu mẫu không sinh được. */
export function makeVariants(t: ParametricTemplate, input: MakeVariantsInput): Record<string, ParamInstance> | null {
  const out: Record<string, ParamInstance> = {};
  const used = new Set<string>();
  for (const maDe of input.maDeList) {
    const inst = instantiate(t, `${input.seedBase}::${maDe}::${input.questionId}`, { avoid: used });
    if (!inst) return null;
    used.add(inst.signature);
    out[maDe] = inst;
  }
  return out;
}

export interface VariantTarget {
  noiDung: string;
  phuongAn: string[];
  dapAn: string;
  loiGiai: string;
  figure?: { template_id: string; params: Record<string, unknown>; placement: 'right' | 'below' } | null;
  hinh?: { maMau: string; thongSo: Record<string, unknown> } | null;
}

/** Trả về bản sao của câu hỏi với số liệu, phương án, đáp án, lời giải và tham số hình của biến thể. */
export function apDungBienThe<T extends VariantTarget>(q: T, inst: ParamInstance): T {
  const copy: T = { ...q, noiDung: inst.stem, dapAn: inst.dapAn };
  if (inst.options) copy.phuongAn = inst.options;
  if (inst.solution) copy.loiGiai = inst.solution;
  if (q.figure && Object.keys(inst.figureParams).length) {
    copy.figure = { ...q.figure, params: { ...q.figure.params, ...inst.figureParams } };
  }
  if (q.hinh && Object.keys(inst.figureParams).length) {
    copy.hinh = { ...q.hinh, thongSo: { ...q.hinh.thongSo, ...inst.figureParams } };
  }
  return copy;
}
