import type { MonHoc } from '../types/exam.ts';
import { lamSachMaTikZ } from './tikzHelpers.ts';

// Bước 4j: nạp hình của giáo viên vào kho mẫu (từ mã TikZ có sẵn, mô tả hoặc ảnh).
// Mô-đun này KHÔNG gọi AI: kiểm tra an toàn mã TikZ, tạo mẫu có tham số, kết xuất, lưu/nhập kho,
// và đăng ký vào kho 116 mẫu (REG) để forLesson / toCheckTemplates / figureCheck dùng được ngay.

export type KieuThamSo = 'so' | 'nhan' | 'chu';

export interface ThamSoMau {
  ten: string;
  kieu: KieuThamSo;
  macDinh: string | number;
  min?: number;
  max?: number;
  donVi?: string;
  ghiChu?: string;
}

export type NguonMau = 'mo_ta' | 'ma_tikz' | 'hinh_anh';

export interface MauHinhNguoiDung {
  phienBan: 1;
  id: string;
  ten: string;
  moTa?: string;
  mon: MonHoc;
  lessons: string[];
  kw: string[];
  params: ThamSoMau[];
  /** Phần thân (bên trong \begin{tikzpicture}), có thể chứa <<tên_tham_số>>. */
  tikzTemplate: string;
  /** Tùy chọn của \begin{tikzpicture}[...] gốc (nếu có). */
  tuyChonTikZ?: string;
  tikzLibraries?: string[];
  nguon: NguonMau;
  ngayTao: string;
}

export interface KetQuaKiem {
  ok: boolean;
  errors: string[];
  warnings: string[];
  /** Mã đã làm sạch. */
  ma: string;
  tuyChon: string;
  than: string;
  thuVien: string[];
}

const MAX_LEN = 20000;
const BLOCKED = [
  'write', 'openout', 'openin', 'read', 'readline', 'input', 'include', 'includeonly', 'InputIfFileExists',
  'immediate', 'catcode', 'special', 'directlua', 'luaexec', 'csname', 'scantokens', 'endinput',
  'pdfshellescape', 'ShellEscape', 'usepackage', 'RequirePackage', 'documentclass', 'verb', 'lstinline',
  'detokenize', 'url', 'href', 'includegraphics', 'includepdf', 'lstinputlisting', 'makeatletter', 'newwrite', 'newread', 'closeout', 'closein', 'pdfmdfivesum',
  'pdffilesize', 'pdfcreationdate',
];
const BLOCKED_RE = new RegExp(`\\\\(?:${BLOCKED.join('|')})(?![A-Za-z@])`);
const TKZ_RE = /\\tkz[A-Z][A-Za-z]*/;
const KNOWN_LIBS = new Set([
  'arrows.meta', 'arrows', 'calc', 'patterns', 'decorations.pathmorphing', 'decorations.markings',
  'decorations.pathreplacing', 'decorations.text', 'positioning', 'shapes.geometric', 'shapes.misc', 'shapes',
  'angles', 'quotes', 'intersections', 'through', 'backgrounds', 'fit', 'matrix', 'math', 'bending', 'trees',
]);
const DRAW_RE = /\\(?:draw|node|fill|path|coordinate|foreach|filldraw|shade|clip)\b/;

function stripComments(s: string): string {
  return s.replace(/(^|[^\\])%.*$/gm, '$1');
}

function bracesBalanced(s: string): boolean {
  let d = 0;
  const t = stripComments(s).replace(/\\[{}]/g, '');
  for (const c of t) {
    if (c === '{') d++;
    else if (c === '}') {
      d--;
      if (d < 0) return false;
    }
  }
  return d === 0;
}

function envsBalanced(s: string): string | null {
  const stack: string[] = [];
  const re = /\\(begin|end)\{([^}]*)\}/g;
  let m: RegExpExecArray | null;
  const t = stripComments(s);
  while ((m = re.exec(t))) {
    if (m[1] === 'begin') stack.push(m[2]);
    else {
      const top = stack.pop();
      if (top !== m[2]) return `Môi trường \\begin{${top ?? '?'}} và \\end{${m[2]}} không khớp nhau.`;
    }
  }
  return stack.length ? `Thiếu \\end{${stack[stack.length - 1]}}.` : null;
}

/** Kiểm tra và tách một đoạn mã TikZ (chỉ nhận 1 hình tikzpicture, hoặc phần thân chỉ có lệnh vẽ). */
export function kiemTraMaTikZ(raw: string): KetQuaKiem {
  const errors: string[] = [];
  const warnings: string[] = [];
  const ma = lamSachMaTikZ(raw);
  const empty: KetQuaKiem = { ok: false, errors, warnings, ma, tuyChon: '', than: '', thuVien: [] };
  if (!ma) {
    errors.push('Mã TikZ đang trống.');
    return empty;
  }
  if (ma.length > MAX_LEN) {
    errors.push(`Mã TikZ quá dài (${ma.length} ký tự, tối đa ${MAX_LEN}).`);
    return empty;
  }
  const blocked = stripComments(ma).match(BLOCKED_RE);
  if (blocked) errors.push(`Lệnh không được phép trong mã hình: ${blocked[0]} (đọc/ghi tệp, nạp gói hoặc lệnh hệ thống).`);
  if (TKZ_RE.test(ma)) errors.push('Mã dùng lệnh tkz-euclide (\\tkz...), không xem trước được. Hãy vẽ bằng \\draw, \\node, \\coordinate.');
  if (/\\begin\{(?:circuitikz|chemfig)\}|\\chemfig\b/.test(ma)) {
    errors.push('Hình mạch điện (circuitikz) và công thức hóa học (chemfig) chưa nạp được vào kho mẫu; hãy dùng nút "Lưu vào kho" ở câu hỏi.');
  }
  if (!bracesBalanced(ma)) errors.push('Dấu ngoặc nhọn { } không cân bằng.');
  const envErr = envsBalanced(ma);
  if (envErr) errors.push(envErr);

  const libs: string[] = [];
  const libRe = /\\usetikzlibrary\{([^}]*)\}/g;
  let lm: RegExpExecArray | null;
  const noComment = stripComments(ma);
  while ((lm = libRe.exec(noComment))) {
    for (const l of lm[1].split(',').map((x) => x.trim()).filter(Boolean)) if (!libs.includes(l)) libs.push(l);
  }
  for (const l of libs) {
    if (!KNOWN_LIBS.has(l)) warnings.push(`Thư viện TikZ "${l}" có thể không xem trước được bằng TikZJax.`);
  }

  const begins = noComment.match(/\\begin\{tikzpicture\}/g) ?? [];
  let tuyChon = '';
  let than = '';
  let canKiemThan = false;
  if (begins.length > 1) {
    errors.push('Chỉ nhận một hình (một \\begin{tikzpicture}) mỗi lần.');
  } else if (begins.length === 1) {
    const m = ma.match(/\\begin\{tikzpicture\}\s*(\[[^\n]*?\])?([\s\S]*?)\\end\{tikzpicture\}/);
    if (!m) {
      errors.push('Thiếu \\end{tikzpicture}.');
    } else {
      canKiemThan = true;
      tuyChon = (m[1] ?? '').replace(/^\[|\]$/g, '').trim();
      than = m[2].trim();
      const before = ma.slice(0, ma.indexOf('\\begin{tikzpicture}'));
      const extra = stripComments(before).replace(/\\usetikzlibrary\{[^}]*\}/g, '').trim();
      if (extra) {
        if (/^(?:\\tikzset\{[\s\S]*\})$/.test(extra)) than = `${extra}\n${than}`;
        else warnings.push('Phần mã nằm trước \\begin{tikzpicture} bị bỏ qua (chỉ giữ \\tikzset và \\usetikzlibrary).');
      }
    }
  } else if (DRAW_RE.test(noComment)) {
    canKiemThan = true;
    than = ma.replace(/\\usetikzlibrary\{[^}]*\}/g, '').trim();
  } else {
    errors.push('Không thấy hình TikZ (cần \\begin{tikzpicture}...\\end{tikzpicture} hoặc các lệnh \\draw, \\node).');
  }
  if (canKiemThan && !DRAW_RE.test(stripComments(than))) errors.push('Thân hình không có lệnh vẽ nào (\\draw, \\node, \\fill...).');
  if (/[^\x00-\x7F]/.test(than)) {
    warnings.push('Hình có chữ hoặc ký tự có dấu: bản xem trước trên trình duyệt sẽ bỏ dấu, bản xuất .tex vẫn giữ nguyên. Nên chỉ dùng ký hiệu và số.');
  }
  return { ok: errors.length === 0, errors, warnings, ma, tuyChon, than, thuVien: libs };
}

// ---------------------------------------------------------------------------
// Tham số
// ---------------------------------------------------------------------------

export const PLACEHOLDER_RE = /<<([A-Za-z][A-Za-z0-9_]{0,23})>>/g;

export function trichPlaceholder(body: string): string[] {
  const out: string[] = [];
  for (const m of body.matchAll(PLACEHOLDER_RE)) if (!out.includes(m[1])) out.push(m[1]);
  return out;
}

const f2 = (x: number) => {
  const s = String(Math.round(x * 1000) / 1000);
  return s === '-0' ? '0' : s;
};

const SAFE_MACROS = new Set([
  'vec', 'mathrm', 'mathbf', 'mathit', 'frac', 'cdot', 'times', 'alpha', 'beta', 'gamma', 'delta', 'Delta', 'theta',
  'Theta', 'lambda', 'mu', 'omega', 'Omega', 'pi', 'phi', 'varphi', 'rho', 'sigma', 'tau', 'epsilon', 'varepsilon',
  'ell', 'circ', 'sqrt', 'sin', 'cos', 'tan', 'cot', 'ln', 'log', 'left', 'right', 'overline', 'hat', 'bar', 'dot',
  'ddot', 'quad', 'partial', 'infty', 'approx', 'leq', 'geq', 'neq', 'pm', 'to', 'rightarrow', 'Rightarrow',
  'propto', 'perp', 'parallel', 'angle', 'degree', 'Omega', 'Phi', 'Lambda', 'Sigma', 'eta', 'nu', 'xi', 'psi',
  'kappa', 'chi', 'sum', 'int', 'rm', 'small', 'scriptsize', 'footnotesize', 'tiny', 'normalsize',
]);

/** Biểu thức LaTeX chỉ chứa ký tự và lệnh toán học an toàn. */
export function laLatexAnToan(s: string): boolean {
  if (s.length > 80) return false;
  if (/[%#&~]/.test(s) || /\\[A-Za-z@]*(?:write|input|csname|def|catcode)/.test(s)) return false;
  let depth = 0;
  for (const c of s.replace(/\\[{}]/g, '')) {
    if (c === '{') depth++;
    if (c === '}' && --depth < 0) return false;
  }
  if (depth !== 0) return false;
  for (const m of s.matchAll(/\\([A-Za-z@]+)/g)) if (!SAFE_MACROS.has(m[1])) return false;
  const rest = s.replace(/\\[A-Za-z@]+/g, '').replace(/\\[ ,;!:]/g, '');
  return /^[\p{L}0-9\s.,+\-*/^_{}()=<>'|:;°$]*$/u.test(rest);
}

const UNIT_MAP: Array<[string, string]> = [['Ω', '\\Omega '], ['μ', '\\mu '], ['µ', '\\mu '], ['°C', '^\\circ\\mathrm{C}'], ['°', '^\\circ ']];

/** Nhãn: "2,5 kg" -> $2{,}5\,\mathrm{kg}$ ; "F" -> $F$ ; chuỗi đã có $ giữ nguyên (sau khi kiểm an toàn). */
export function dinhDangNhan(raw: string): string {
  const s = String(raw ?? '').trim();
  if (s === '') return '';
  if (s.includes('$')) {
    if (!laLatexAnToan(s)) throw new Error(`Nhãn "${s}" chứa lệnh không an toàn.`);
    return s;
  }
  const m = s.match(/^(-?\d+(?:[.,]\d+)?)\s*(.*)$/);
  if (m) {
    const n = m[1].replace(',', '{,}');
    let u = m[2];
    if (!u) return `$${n}$`;
    if (u === '°') return `$${n}^\\circ$`;
    if (u.includes('Ω')) {
      const [a, b] = u.split('Ω');
      return `$${n}\\,${a ? `\\mathrm{${a}}` : ''}\\Omega${b ? `\\mathrm{${b}}` : ''}$`;
    }
    if (!/^[A-Za-z/^0-9²³.\-\s°µμ]+$/.test(u)) throw new Error(`Đơn vị "${u}" không hợp lệ.`);
    u = u.replace('²', '^2').replace('³', '^3');
    for (const [k, v] of UNIT_MAP) u = u.split(k).join(v);
    return `$${n}\\,\\mathrm{${u}}$`;
  }
  if (!laLatexAnToan(s)) throw new Error(`Nhãn "${s}" chứa lệnh không an toàn.`);
  return `$${s}$`;
}

/** Chữ thường trong hình: thoát ký tự đặc biệt của TeX. */
export function thoatChu(raw: string): string {
  const s = String(raw ?? '').slice(0, 60);
  return s
    .replace(/[\\^~]/g, '')
    .replace(/([#$%&_{}])/g, '\\$1');
}

function giaTriSo(p: ThamSoMau, v: unknown): number {
  const n = typeof v === 'number' ? v : Number(String(v ?? '').trim().replace(',', '.'));
  if (!Number.isFinite(n)) throw new Error(`Tham số "${p.ten}" phải là số (nhận "${String(v)}").`);
  if (p.min !== undefined && n < p.min) throw new Error(`Tham số "${p.ten}" = ${n} nhỏ hơn ${p.min}.`);
  if (p.max !== undefined && n > p.max) throw new Error(`Tham số "${p.ten}" = ${n} lớn hơn ${p.max}.`);
  return n;
}

export function dinhDangGiaTri(p: ThamSoMau, v: unknown): string {
  if (p.kieu === 'so') return f2(giaTriSo(p, v));
  if (p.kieu === 'nhan') return dinhDangNhan(String(v ?? ''));
  return thoatChu(String(v ?? ''));
}

/** Kết xuất phần thân TikZ (đã thay tham số). Ném lỗi nếu tham số sai. */
export function ketXuatThan(mau: Pick<MauHinhNguoiDung, 'tikzTemplate' | 'params'>, params: Record<string, unknown> = {}): string {
  const defs = new Map(mau.params.map((p) => [p.ten, p]));
  for (const k of Object.keys(params)) if (!defs.has(k)) throw new Error(`Mẫu không có tham số "${k}".`);
  return mau.tikzTemplate.replace(PLACEHOLDER_RE, (_m, name: string) => {
    const p = defs.get(name);
    if (!p) throw new Error(`Thiếu khai báo tham số "${name}".`);
    return dinhDangGiaTri(p, name in params ? params[name] : p.macDinh);
  });
}

// ---------------------------------------------------------------------------
// Tạo mẫu
// ---------------------------------------------------------------------------

export function taoIdMau(ten: string, existing: Iterable<string> = []): string {
  const ascii = ten
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd')
    .toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 28);
  const base = `U_${ascii || 'HINH'}`;
  const set = new Set(existing);
  if (!set.has(base)) return base;
  for (let i = 2; ; i++) if (!set.has(`${base}_${i}`)) return `${base}_${i}`;
}

export interface DauVaoTaoMau {
  id?: string;
  ten: string;
  moTa?: string;
  mon: MonHoc;
  lessons?: string[];
  kw?: string[];
  params?: ThamSoMau[];
  /** Mã TikZ (có thể chứa <<tham_so>>), cả môi trường tikzpicture hoặc chỉ phần thân. */
  tikz: string;
  nguon: NguonMau;
  existingIds?: Iterable<string>;
  /** Danh sách bài hợp lệ (nếu có): bài ngoài danh sách bị loại kèm cảnh báo. */
  baiHopLe?: ReadonlySet<string>;
}

export interface KetQuaTaoMau {
  ok: boolean;
  mau?: MauHinhNguoiDung;
  errors: string[];
  warnings: string[];
}

const ID_RE = /^U_[A-Z0-9_]{1,40}$/;
const NAME_RE = /^[A-Za-z][A-Za-z0-9_]{0,23}$/;
const LESSON_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{1,23}$/;

function chuanHoaKw(kw: unknown): string[] {
  const out: string[] = [];
  for (const k of Array.isArray(kw) ? kw : []) {
    const t = String(k).toLowerCase().replace(/\s+/g, ' ').trim();
    if (t.length >= 2 && t.length <= 60 && !out.includes(t)) out.push(t);
  }
  return out.slice(0, 30);
}

export function taoMau(input: DauVaoTaoMau): KetQuaTaoMau {
  const errors: string[] = [];
  const warnings: string[] = [];
  const ten = String(input.ten ?? '').trim();
  if (!ten) errors.push('Thiếu tên mẫu hình.');
  if (ten.length > 80) errors.push('Tên mẫu tối đa 80 ký tự.');

  const kt = kiemTraMaTikZ(input.tikz);
  errors.push(...kt.errors);
  warnings.push(...kt.warnings);

  const id = input.id ?? taoIdMau(ten, input.existingIds);
  if (!ID_RE.test(id)) errors.push(`Mã mẫu "${id}" không hợp lệ (dạng U_TEN_MAU).`);

  const params: ThamSoMau[] = [];
  const names = new Set<string>();
  for (const p of Array.isArray(input.params) ? input.params : []) {
    if (!p || typeof p !== 'object') {
      errors.push('Có tham số không phải đối tượng hợp lệ.');
      continue;
    }
    if (typeof p.ten !== 'string' || !NAME_RE.test(p.ten)) {
      errors.push(`Tên tham số không hợp lệ: "${p.ten}".`);
      continue;
    }
    if (names.has(p.ten)) {
      errors.push(`Trùng tên tham số: ${p.ten}.`);
      continue;
    }
    names.add(p.ten);
    if (!['so', 'nhan', 'chu'].includes(p.kieu)) {
      errors.push(`Kiểu tham số "${p.ten}" phải là so, nhan hoặc chu.`);
      continue;
    }
    const clean: ThamSoMau = { ten: p.ten, kieu: p.kieu, macDinh: p.macDinh };
    if (p.kieu === 'so') {
      clean.macDinh = typeof p.macDinh === 'number' ? p.macDinh : Number(String(p.macDinh).replace(',', '.'));
      if (!Number.isFinite(clean.macDinh)) {
        errors.push(`Giá trị mặc định của "${p.ten}" phải là số.`);
        continue;
      }
      if (p.min !== undefined && Number.isFinite(p.min)) clean.min = p.min;
      if (p.max !== undefined && Number.isFinite(p.max)) clean.max = p.max;
      if (clean.min !== undefined && clean.max !== undefined && clean.min > clean.max) {
        errors.push(`Khoảng giá trị của "${p.ten}" bị ngược (min > max).`);
        continue;
      }
    } else {
      clean.macDinh = String(p.macDinh ?? '');
    }
    if (p.donVi) clean.donVi = String(p.donVi).slice(0, 12);
    if (p.ghiChu) clean.ghiChu = String(p.ghiChu).slice(0, 120);
    params.push(clean);
  }

  const used = trichPlaceholder(kt.than);
  for (const u of used) if (!names.has(u)) errors.push(`Mã hình dùng <<${u}>> nhưng chưa khai báo tham số "${u}".`);
  for (const n of names) if (!used.includes(n)) warnings.push(`Tham số "${n}" không xuất hiện trong mã hình.`);

  let lessons = [...new Set((Array.isArray(input.lessons) ? input.lessons : []).map((l) => String(l).trim()).filter(Boolean))];
  const badFmt = lessons.filter((l) => !LESSON_RE.test(l));
  if (badFmt.length) {
    warnings.push(`Bỏ mã bài không hợp lệ: ${badFmt.join(', ')}.`);
    lessons = lessons.filter((l) => LESSON_RE.test(l));
  }
  if (input.baiHopLe) {
    const out = lessons.filter((l) => !input.baiHopLe!.has(l));
    if (out.length) warnings.push(`Bỏ bài không có trong danh mục: ${out.join(', ')}.`);
    lessons = lessons.filter((l) => input.baiHopLe!.has(l));
  }
  if (lessons.length === 0) warnings.push('Chưa gắn bài SGK nào: mẫu chỉ dùng được khi chọn tay, chưa được gợi ý theo bài.');

  const mau: MauHinhNguoiDung = {
    phienBan: 1,
    id,
    ten,
    moTa: input.moTa?.trim() || undefined,
    mon: input.mon,
    lessons,
    kw: chuanHoaKw(input.kw),
    params,
    tikzTemplate: kt.than,
    tuyChonTikZ: kt.tuyChon || undefined,
    tikzLibraries: kt.thuVien.length ? kt.thuVien : undefined,
    nguon: input.nguon,
    ngayTao: new Date().toISOString(),
  };

  if (errors.length === 0) {
    try {
      const body = ketXuatThan(mau);
      const k2 = kiemTraMaTikZ(`\\begin{tikzpicture}\n${body}\n\\end{tikzpicture}`);
      if (!k2.ok) errors.push(`Hình kết xuất bằng giá trị mặc định không hợp lệ: ${k2.errors.join(' ')}`);
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e));
    }
  }
  return errors.length ? { ok: false, errors, warnings } : { ok: true, mau, errors, warnings };
}

/** Phần tikzpicture hoàn chỉnh của mẫu (không có PRELUDE), cùng định dạng với figureLibrary.render. */
export function ketXuatTikZ(mau: MauHinhNguoiDung, params: Record<string, unknown> = {}, opts: { scale?: number } = {}): string {
  const body = ketXuatThan(mau, params);
  const inner = mau.tuyChonTikZ ? `\\begin{scope}[${mau.tuyChonTikZ}]\n${body}\n\\end{scope}\n` : `${body}\n`;
  return `\\begin{tikzpicture}[scale=${opts.scale || 1},line cap=round,line join=round,>=Stealth]\n${inner}\\end{tikzpicture}`;
}

// ---------------------------------------------------------------------------
// Đăng ký vào kho (REG của figureLibrary)
// ---------------------------------------------------------------------------

export interface RegEntry {
  id: string;
  name: string;
  lessons: string[];
  kw: string[];
  params: Record<string, { def: unknown; u?: string; note?: string }>;
  tikz: (p: Record<string, unknown>) => string;
  user?: boolean;
}

export function mauThanhRegEntry(mau: MauHinhNguoiDung): RegEntry {
  const params: RegEntry['params'] = {};
  for (const p of mau.params) {
    params[p.ten] = { def: p.macDinh, ...(p.donVi ? { u: p.donVi } : {}), ...(p.ghiChu ? { note: p.ghiChu } : {}) };
  }
  return {
    id: mau.id,
    name: mau.ten,
    lessons: [...mau.lessons],
    kw: [...mau.kw],
    params,
    user: true,
    tikz: (p) => {
      const body = ketXuatThan(mau, p);
      return mau.tuyChonTikZ ? `\\begin{scope}[${mau.tuyChonTikZ}]\n${body}\n\\end{scope}\n` : `${body}\n`;
    },
  };
}

export interface KetQuaDangKy {
  daDangKy: string[];
  boQua: Array<{ id: string; lyDo: string }>;
}

/** Thêm mẫu của người dùng vào REG. Không bao giờ ghi đè mẫu gốc của kho. */
export function dangKyVaoKho(reg: Record<string, RegEntry>, danhSach: readonly MauHinhNguoiDung[]): KetQuaDangKy {
  const out: KetQuaDangKy = { daDangKy: [], boQua: [] };
  for (const mau of danhSach) {
    if (!mau || typeof mau !== 'object' || typeof mau.id !== 'string') {
      out.boQua.push({ id: '?', lyDo: 'không phải mẫu hợp lệ' });
      continue;
    }
    const cur = reg[mau.id];
    if (cur && !cur.user) {
      out.boQua.push({ id: mau.id, lyDo: 'trùng mã với mẫu gốc của kho' });
      continue;
    }
    const kiem = taoMau({ ...mau, tikz: String(mau.tikzTemplate ?? ''), id: mau.id, existingIds: [] });
    if (!kiem.ok) {
      out.boQua.push({ id: mau.id, lyDo: kiem.errors.join(' ') });
      continue;
    }
    reg[mau.id] = mauThanhRegEntry(mau);
    out.daDangKy.push(mau.id);
  }
  return out;
}

export function goDangKy(reg: Record<string, RegEntry>, ids?: readonly string[]): string[] {
  const removed: string[] = [];
  for (const [id, t] of Object.entries(reg)) {
    if (t.user && (!ids || ids.includes(id))) {
      delete reg[id];
      removed.push(id);
    }
  }
  return removed;
}

// ---------------------------------------------------------------------------
// Lưu, xuất, nhập (có kiểm tra lại toàn bộ, không tin dữ liệu bên ngoài)
// ---------------------------------------------------------------------------

export const KHO_NGUOI_DUNG_KEY = 'rade_toan_li_hoa_user_figures_v1';
const MAX_IMPORT_BYTES = 2_000_000;
const MAX_TEMPLATES = 300;

export function xuatKho(danhSach: readonly MauHinhNguoiDung[]): string {
  return JSON.stringify({ loai: 'kho-mau-hinh-nguoi-dung', phienBan: 1, mau: danhSach }, null, 1);
}

export function nhapKho(text: string, opts: { baiHopLe?: ReadonlySet<string> } = {}): { mau: MauHinhNguoiDung[]; loi: string[]; canhBao: string[] } {
  const loi: string[] = [];
  const canhBao: string[] = [];
  const mau: MauHinhNguoiDung[] = [];
  if (typeof text !== 'string' || text.length > MAX_IMPORT_BYTES) return { mau, loi: ['Tệp quá lớn hoặc không hợp lệ.'], canhBao };
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { mau, loi: ['Tệp không phải JSON hợp lệ.'], canhBao };
  }
  const arr = Array.isArray(data) ? data : (data as { mau?: unknown })?.mau;
  if (!Array.isArray(arr)) return { mau, loi: ['Không thấy danh sách mẫu hình trong tệp.'], canhBao };
  const seen = new Set<string>();
  for (const [i, raw] of arr.slice(0, MAX_TEMPLATES).entries()) {
    const r = raw as Partial<MauHinhNguoiDung> | null;
    if (!r || typeof r !== 'object' || typeof r.tikzTemplate !== 'string' || typeof r.ten !== 'string') {
      loi.push(`Mẫu thứ ${i + 1}: thiếu tên hoặc mã hình.`);
      continue;
    }
    const mon = r.mon === 'Toán' || r.mon === 'Vật lí' || r.mon === 'Hóa học' ? r.mon : 'Vật lí';
    const tikz = r.tuyChonTikZ ? `\\begin{tikzpicture}[${r.tuyChonTikZ}]\n${r.tikzTemplate}\n\\end{tikzpicture}` : r.tikzTemplate;
    const id = typeof r.id === 'string' && ID_RE.test(r.id) ? r.id : undefined;
    const res = taoMau({
      id: id && !seen.has(id) ? id : undefined,
      ten: r.ten, moTa: r.moTa, mon,
      lessons: Array.isArray(r.lessons) ? r.lessons.map(String) : [],
      kw: Array.isArray(r.kw) ? r.kw.map(String) : [],
      params: Array.isArray(r.params) ? (r.params as ThamSoMau[]) : [],
      tikz, nguon: r.nguon === 'mo_ta' || r.nguon === 'hinh_anh' ? r.nguon : 'ma_tikz',
      existingIds: seen, baiHopLe: opts.baiHopLe,
    });
    if (!res.ok || !res.mau) {
      loi.push(`Mẫu "${r.ten}": ${res.errors.join(' ')}`);
      continue;
    }
    res.warnings.forEach((w) => canhBao.push(`Mẫu "${r.ten}": ${w}`));
    seen.add(res.mau.id);
    mau.push({ ...res.mau, ngayTao: typeof r.ngayTao === 'string' ? r.ngayTao : res.mau.ngayTao });
  }
  if (arr.length > MAX_TEMPLATES) canhBao.push(`Chỉ nhập ${MAX_TEMPLATES} mẫu đầu tiên.`);
  return { mau, loi, canhBao };
}

export interface BoNhoGiongLocalStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Đồng bộ kho với đúng danh sách này: gỡ mọi mẫu người dùng cũ rồi đăng ký lại (dùng ở máy chủ cho mỗi yêu cầu). */
export function dongBoVaoKho(reg: Record<string, RegEntry>, danhSach: readonly MauHinhNguoiDung[] | undefined): KetQuaDangKy {
  goDangKy(reg);
  return dangKyVaoKho(reg, Array.isArray(danhSach) ? danhSach.slice(0, MAX_TEMPLATES) : []);
}

/** Đọc kho từ bộ nhớ trình duyệt; dữ liệu hỏng hoặc bị sửa tay được kiểm tra lại, mẫu lỗi bị bỏ. */
export function docKhoNguoiDung(storage: BoNhoGiongLocalStorage | undefined, opts: { baiHopLe?: ReadonlySet<string> } = {}): MauHinhNguoiDung[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(KHO_NGUOI_DUNG_KEY);
    return raw ? nhapKho(raw, opts).mau : [];
  } catch {
    return [];
  }
}

/** Ghi kho. Trả false khi bộ nhớ đầy hoặc bị chặn (app nên báo cho giáo viên và gợi ý xuất tệp sao lưu). */
export function ghiKhoNguoiDung(storage: BoNhoGiongLocalStorage | undefined, danhSach: readonly MauHinhNguoiDung[]): boolean {
  if (!storage) return false;
  try {
    storage.setItem(KHO_NGUOI_DUNG_KEY, xuatKho(danhSach));
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Phát hiện mẫu trùng / giống mẫu đã có
// ---------------------------------------------------------------------------

function tokens(s: string): Set<string> {
  return new Set(
    s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase()
      .split(/[^a-z0-9]+/).filter((w) => w.length >= 3),
  );
}

export function timMauTuongTu(
  mau: Pick<MauHinhNguoiDung, 'ten' | 'kw' | 'lessons'>,
  reg: Record<string, Pick<RegEntry, 'name' | 'kw' | 'lessons'>>,
  nguong = 0.5,
): Array<{ id: string; ten: string; diem: number }> {
  const a = tokens(`${mau.ten} ${mau.kw.join(' ')}`);
  const out: Array<{ id: string; ten: string; diem: number }> = [];
  for (const [id, t] of Object.entries(reg)) {
    const b = tokens(`${t.name} ${t.kw.join(' ')}`);
    if (!a.size || !b.size) continue;
    let inter = 0;
    for (const x of a) if (b.has(x)) inter++;
    let d = inter / (a.size + b.size - inter);
    if (mau.lessons.some((l) => t.lessons.includes(l))) d += 0.1;
    if (d >= nguong) out.push({ id, ten: t.name, diem: Math.round(Math.min(1, d) * 100) / 100 });
  }
  return out.sort((x, y) => y.diem - x.diem).slice(0, 5);
}

/** So hai đoạn TikZ có cùng nội dung không (bỏ chú thích, khoảng trắng; chuẩn hóa dạng số 2.0 = 2). */
export function tuongDuongTikZ(a: string, b: string): boolean {
  const norm = (s: string) =>
    stripComments(s)
      .replace(/-?\d*\.?\d+(?:[eE][+-]?\d+)?/g, (n) => f2(Number(n)))
      .replace(/\s+/g, '')
      .replace(/;$/g, '');
  return norm(a) === norm(b);
}
