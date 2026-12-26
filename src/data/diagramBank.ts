import type {
  DinhNghiaThongSo,
  KetQuaHopLe,
  MauHinh,
  MonHoc,
  ThongSoGiaTri,
} from '../types/exam.ts';
import {
  PRELUDE as FIGURE_LIBRARY_PRELUDE,
  REG as FIGURE_LIBRARY_REG,
  forLesson as figureLibraryForLesson,
  get as getFigureLibraryTemplate,
  ids as getFigureLibraryIds,
  render as renderFigureLibrary,
  type FigureLibraryTemplate,
} from '../lib/figureLibrary.js';
import { findLessonById } from '../utils/curriculumCatalog.ts';
import { PHYSICS_MECHANICS_TEMPLATES } from './physicsFigureBank.ts';

function num(val: unknown, fallback = 0): number {
  const n = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function str(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val.trim() : fallback;
}

function bool(val: unknown, fallback = false): boolean {
  if (typeof val === 'boolean') return val;
  if (val === 'true') return true;
  if (val === 'false') return false;
  return fallback;
}

function isFiniteNumber(val: unknown): boolean {
  return typeof val === 'number' && Number.isFinite(val);
}

function fmt(n: number, digits = 2): string {
  const rounded = Number(n.toFixed(digits));
  return Object.is(rounded, -0) ? '0' : String(rounded);
}

function electronShells(z: number): number[] {
  const caps = [2, 8, 8, 2];
  const shells: number[] = [];
  let rem = z;
  for (const cap of caps) {
    if (rem <= 0) break;
    const take = Math.min(rem, cap);
    shells.push(take);
    rem -= take;
  }
  return shells;
}

const VIETNAMESE_DIACRITICS_RE =
  /[ÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚĂĐĨŨƠàáâãèéêìíòóôõùúăđĩũơƯĂẠẢẤẦẨẪẬẮẰẲẴẶẸẺẼẾỀỂỄỆỈỊỌỎỐỒỔỖỘỚỜỞỠỢỤỦỨỪỬỮỰỲỴÝỶỸưăạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵýỷỹ]/;

function isValidChemGroup(value: string): boolean {
  if (!value || VIETNAMESE_DIACRITICS_RE.test(value)) return false;
  return /^[A-Za-z0-9_=\-()[\]]+$/.test(value);
}

const LEGACY_PHYSICS_BY_ID = new Map<string, MauHinh>(
  PHYSICS_MECHANICS_TEMPLATES.map((m) => [m.ma, m]),
);

function looksLikeLegacyPhysicsParams(
  id: string,
  raw: Record<string, unknown> | undefined | null,
): boolean {
  if (!raw || typeof raw !== 'object') return false;
  if (id === 'vt_graph') {
    return (
      Array.isArray(raw.points) ||
      typeof raw.t_unit === 'string' ||
      typeof raw.v_unit === 'string' ||
      Array.isArray(raw.shade)
    );
  }
  if (id === 'free_fall') {
    return (
      raw.v0_label === null ||
      (typeof raw.v0_label === 'string' && raw.v0_label.includes('v_0'))
    );
  }
  if (id === 'incline') {
    return (
      raw.angle_deg !== undefined ||
      Array.isArray(raw.balls) ||
      raw.dimension !== undefined ||
      raw.acceleration !== undefined
    );
  }
  if (id === 'two_vehicles') {
    return (
      Array.isArray(raw.vehicles) || typeof raw.distance_label === 'string'
    );
  }
  if (id === 'capacitor') {
    return (
      raw.mode !== undefined ||
      typeof raw.C_label === 'string' ||
      typeof raw.U_label === 'string' ||
      typeof raw.d_label === 'string'
    );
  }
  if (id === 'gas_graph') {
    return (
      raw.axes !== undefined ||
      raw.process !== undefined ||
      typeof raw.p1_label === 'string'
    );
  }
  return false;
}

function buildFigureLibraryParamDefs(tpl: FigureLibraryTemplate): DinhNghiaThongSo[] {
  return Object.entries(tpl.params || {}).map(([key, spec]) => {
    const isBool = typeof spec.def === 'boolean';
    const isNum = typeof spec.def === 'number';
    return {
      key,
      ten: spec.u ? `${key} (${spec.u})` : key,
      kieu: isBool ? 'boolean' : isNum ? 'number' : 'string',
      macDinh: spec.def as string | number | boolean,
      ...(spec.u ? { donVi: spec.u } : {}),
      moTa:
        spec.note ||
        `Mặc định: ${JSON.stringify(spec.def)}${spec.u ? ` (đơn vị: ${spec.u})` : ''}`,
    };
  });
}

function pickLibraryParamsOnly(
  tpl: FigureLibraryTemplate,
  raw: Record<string, unknown> | undefined | null,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const allowed = tpl.params || {};
  for (const [key, spec] of Object.entries(allowed)) {
    const val = raw?.[key];
    if (val === undefined) {
      out[key] = spec.def;
    } else if (typeof spec.def === 'boolean') {
      out[key] = bool(val, spec.def);
    } else if (typeof spec.def === 'number') {
      out[key] = num(val, spec.def);
    } else {
      out[key] = val === null ? '' : String(val);
    }
  }
  return out;
}

function buildFigureLibraryMauHinh(tpl: FigureLibraryTemplate): MauHinh {
  const isUserEntry = Boolean((tpl as unknown as { user?: boolean }).user);
  const firstLesson = tpl.lessons?.[0];
  const resolved = firstLesson ? findLessonById(firstLesson, 'Vật lí') : null;
  const linhVuc = isUserEntry
    ? resolved
      ? `${resolved.chapter.title} (Lớp ${resolved.gradeKey})`
      : 'Mẫu của tôi'
    : resolved
      ? `${resolved.chapter.title} (Lớp ${resolved.gradeKey})`
      : 'Vật lí KNTT';
  const paramDefs = buildFigureLibraryParamDefs(tpl);
  const legacyFallback = LEGACY_PHYSICS_BY_ID.get(tpl.id);

  return {
    ma: tpl.id,
    ten: tpl.name,
    mon: 'Vật lí',
    linhVuc,
    moTa: `Mẫu kho hình ${tpl.id} (${tpl.lessons.join(', ') || 'Vật lí 10-12'}).`,
    suDungTikZJax: true,
    tikzLibraries: 'arrows.meta,calc,patterns,decorations.pathmorphing,decorations.markings',
    thongSo: paramDefs,
    moTaDieuKien:
      paramDefs.length > 0
        ? `Chỉ dùng đúng các tham số hợp lệ: ${paramDefs.map((p) => p.key).join(', ')}.`
        : 'Mẫu không cần tham số bổ sung.',
    dieuKienHopLe: (raw): KetQuaHopLe => {
      if (legacyFallback && looksLikeLegacyPhysicsParams(tpl.id, raw)) {
        return legacyFallback.dieuKienHopLe(raw);
      }
      const allowedKeys = Object.keys(tpl.params || {});
      for (const k of Object.keys(raw || {})) {
        if (!allowedKeys.includes(k)) {
          return {
            hopLe: false,
            loi: `Mẫu "${tpl.id}" không có tham số "${k}".`,
          };
        }
      }
      try {
        renderFigureLibrary(tpl.id, pickLibraryParamsOnly(tpl, raw));
        return { hopLe: true };
      } catch (err) {
        return {
          hopLe: false,
          loi: err instanceof Error ? err.message : `Thông số mẫu "${tpl.id}" chưa hợp lệ.`,
        };
      }
    },
    sinhMaTikZ: (raw) => {
      if (legacyFallback && looksLikeLegacyPhysicsParams(tpl.id, raw)) {
        return legacyFallback.sinhMaTikZ(raw);
      }
      return renderFigureLibrary(tpl.id, pickLibraryParamsOnly(tpl, raw));
    },
  };
}

const FIGURE_LIBRARY_MAU_HINH: MauHinh[] = getFigureLibraryIds()
  .map((id) => getFigureLibraryTemplate(id))
  .filter((tpl): tpl is FigureLibraryTemplate => Boolean(tpl))
  .map(buildFigureLibraryMauHinh);

const LEGACY_ONLY_PHYSICS_TEMPLATES = PHYSICS_MECHANICS_TEMPLATES.filter(
  (m) => !FIGURE_LIBRARY_REG[m.ma],
);

export const KHO_MAU_HINH: MauHinh[] = [
  ...FIGURE_LIBRARY_MAU_HINH,
  ...LEGACY_ONLY_PHYSICS_TEMPLATES,
  // ==================== TOÁN HỌC ====================
  {
    ma: 'TOAN_PARABOL',
    ten: 'Đồ thị hàm số bậc hai (Parabol)',
    mon: 'Toán',
    linhVuc: 'Giải tích & Hàm số',
    moTa: 'Vẽ đồ thị parabol y = ax^2 + bx + c trên hệ trục tọa độ Oxy kèm đỉnh I.',
    thongSo: [
      { key: 'a', ten: 'Hệ số a', kieu: 'number', macDinh: 1, moTa: 'Hệ số bậc hai (khác 0)', min: -5, max: 5, step: 0.5 },
      { key: 'b', ten: 'Hệ số b', kieu: 'number', macDinh: -2, moTa: 'Hệ số bậc nhất', min: -10, max: 10, step: 0.5 },
      { key: 'c', ten: 'Hệ số c', kieu: 'number', macDinh: -3, moTa: 'Hệ số tự do', min: -10, max: 10, step: 0.5 },
      { key: 'xMin', ten: 'Cận trái xMin', kieu: 'number', macDinh: -2, moTa: 'Giới hạn trái của trục hoành', min: -10, max: 0, step: 1 },
      { key: 'xMax', ten: 'Cận phải xMax', kieu: 'number', macDinh: 4, moTa: 'Giới hạn phải của trục hoành', min: 1, max: 10, step: 1 },
      { key: 'tenHam', ten: 'Nhãn hàm số', kieu: 'string', macDinh: 'y = x^2 - 2x - 3', moTa: 'Biểu thức hiển thị cạnh đồ thị' },
    ],
    moTaDieuKien: 'Hệ số a phải khác 0; xMin < xMax và nằm trong khoảng [-10, 10].',
    dieuKienHopLe: (p): KetQuaHopLe => {
      const a = num(p.a, NaN);
      const b = num(p.b, NaN);
      const c = num(p.c, NaN);
      const xMin = num(p.xMin, NaN);
      const xMax = num(p.xMax, NaN);
      if (![a, b, c, xMin, xMax].every(isFiniteNumber)) {
        return { hopLe: false, loi: 'Các hệ số và cận đồ thị phải là số hợp lệ.' };
      }
      if (a === 0) {
        return { hopLe: false, loi: 'Hệ số a phải khác 0 để tạo thành Parabol.' };
      }
      if (xMin >= xMax) {
        return { hopLe: false, loi: 'Giá trị xMin phải nhỏ hơn xMax.' };
      }
      if (xMin < -10 || xMax > 10) {
        return { hopLe: false, loi: 'Khoảng vẽ [xMin, xMax] phải nằm trong [-10, 10].' };
      }
      return { hopLe: true };
    },
    sinhMaTikZ: (p) => {
      const a = num(p.a, 1);
      const b = num(p.b, -2);
      const c = num(p.c, -3);
      const xMin = num(p.xMin, -2);
      const xMax = num(p.xMax, 4);
      const tenHam = str(p.tenHam, `y = ${fmt(a)}x^2 + ${fmt(b)}x + ${fmt(c)}`);
      const xV = -b / (2 * a);
      const yV = a * xV * xV + b * xV + c;
      const yVals = [yV, a * xMin * xMin + b * xMin + c, a * xMax * xMax + b * xMax + c];
      const yLow = Math.floor(Math.min(...yVals, -1)) - 1;
      const yHigh = Math.ceil(Math.max(...yVals, 1)) + 1;

      return [
        '\\begin{tikzpicture}[scale=0.75]',
        `  \\draw[step=1,gray!20,thin] (${fmt(xMin - 0.5)},${yLow}) grid (${fmt(xMax + 0.5)},${yHigh});`,
        `  \\draw[->,thick] (${fmt(xMin - 0.8)},0) -- (${fmt(xMax + 0.8)},0) node[right] {$x$};`,
        `  \\draw[->,thick] (0,${yLow - 0.3}) -- (0,${yHigh + 0.5}) node[above] {$y$};`,
        '  \\node[below left] at (0,0) {$O$};',
        `  \\draw[blue!75!black,very thick,domain=${fmt(xMin)}:${fmt(xMax)},samples=80] plot (\\x, {${fmt(a)}*(\\x)^2 + (${fmt(b)})*(\\x) + (${fmt(c)})});`,
        `  \\fill[red!80!black] (${fmt(xV)},${fmt(yV)}) circle (2.2pt) node[below right] {$I(${fmt(xV)};${fmt(yV)})$};`,
        `  \\node[blue!75!black,above right] at (${fmt(xMax)},${fmt(a * xMax * xMax + b * xMax + c)}) {$${tenHam}$};`,
        '\\end{tikzpicture}',
      ].join('\n');
    },
  },
  {
    ma: 'TOAN_TAM_GIAC',
    ten: 'Tam giác với độ dài ba cạnh',
    mon: 'Toán',
    linhVuc: 'Hình học phẳng',
    moTa: 'Dựng tam giác theo 3 độ dài cạnh cho trước, tùy chọn hiển thị đường cao.',
    thongSo: [
      { key: 'tenDinh', ten: 'Tên 3 đỉnh', kieu: 'string', macDinh: 'ABC', moTa: 'Chuỗi 3 chữ cái viết hoa (vd: ABC)' },
      { key: 'ab', ten: 'Độ dài cạnh thứ nhất', kieu: 'number', macDinh: 5, donVi: 'cm', moTa: 'Cạnh AB (hoặc 1-2)', min: 1, max: 20, step: 0.5 },
      { key: 'ac', ten: 'Độ dài cạnh thứ hai', kieu: 'number', macDinh: 6, donVi: 'cm', moTa: 'Cạnh AC (hoặc 1-3)', min: 1, max: 20, step: 0.5 },
      { key: 'bc', ten: 'Độ dài cạnh đáy', kieu: 'number', macDinh: 7, donVi: 'cm', moTa: 'Cạnh BC (hoặc 2-3)', min: 1, max: 20, step: 0.5 },
      { key: 'hienDuongCao', ten: 'Hiển thị đường cao', kieu: 'boolean', macDinh: true, moTa: 'Kẻ đường cao hạ từ đỉnh thứ nhất xuống cạnh đáy' },
    ],
    moTaDieuKien: 'Ba cạnh phải dương và thỏa mãn bất đẳng thức tam giác (tổng hai cạnh lớn hơn cạnh còn lại); tên đỉnh gồm đúng 3 ký tự.',
    dieuKienHopLe: (p): KetQuaHopLe => {
      const ab = num(p.ab, NaN);
      const ac = num(p.ac, NaN);
      const bc = num(p.bc, NaN);
      const tenDinh = str(p.tenDinh, '');
      if (tenDinh.length !== 3) {
        return { hopLe: false, loi: 'Tên đỉnh phải gồm đúng 3 chữ cái (ví dụ: ABC).' };
      }
      if (![ab, ac, bc].every(isFiniteNumber) || ab <= 0 || ac <= 0 || bc <= 0) {
        return { hopLe: false, loi: 'Độ dài ba cạnh tam giác phải là số dương.' };
      }
      if (ab + ac <= bc || ab + bc <= ac || ac + bc <= ab) {
        return { hopLe: false, loi: 'Ba cạnh không thỏa mãn bất đẳng thức tam giác.' };
      }
      return { hopLe: true };
    },
    sinhMaTikZ: (p) => {
      const d = str(p.tenDinh, 'ABC');
      const v1 = d[0] ?? 'A';
      const v2 = d[1] ?? 'B';
      const v3 = d[2] ?? 'C';
      const ab = num(p.ab, 5);
      const ac = num(p.ac, 6);
      const bc = num(p.bc, 7);
      const hienDuongCao = bool(p.hienDuongCao, true);

      // Place v2 at (0,0), v3 at (bc, 0)
      const x1 = (ab * ab + bc * bc - ac * ac) / (2 * bc);
      const y1 = Math.sqrt(Math.max(0.01, ab * ab - x1 * x1));
      const scale = 5 / Math.max(bc, y1);

      const lines = [
        `\\begin{tikzpicture}[scale=${fmt(scale, 2)}]`,
        `  \\coordinate (${v2}) at (0,0);`,
        `  \\coordinate (${v3}) at (${fmt(bc)},0);`,
        `  \\coordinate (${v1}) at (${fmt(x1)},${fmt(y1)});`,
        `  \\draw[thick] (${v1}) -- (${v2}) -- (${v3}) -- cycle;`,
        `  \\node[above] at (${v1}) {$${v1}$};`,
        `  \\node[below left] at (${v2}) {$${v2}$};`,
        `  \\node[below right] at (${v3}) {$${v3}$};`,
        `  \\path (${v1}) -- node[left] {$${fmt(ab)}$} (${v2});`,
        `  \\path (${v1}) -- node[right] {$${fmt(ac)}$} (${v3});`,
        `  \\path (${v2}) -- node[below] {$${fmt(bc)}$} (${v3});`,
      ];
      if (hienDuongCao) {
        lines.push(`  \\coordinate (H) at (${fmt(x1)},0);`);
        lines.push(`  \\draw[dashed,blue!70!black] (${v1}) -- (H) node[below] {$H$};`);
        lines.push(`  \\draw (${fmt(x1)},0.25) -- (${fmt(x1 + 0.25)},0.25) -- (${fmt(x1 + 0.25)},0);`);
      }
      lines.push('\\end{tikzpicture}');
      return lines.join('\n');
    },
  },
  {
    ma: 'TOAN_DUONG_TRON_TIEP_TUYEN',
    ten: 'Đường tròn và hai tiếp tuyến',
    mon: 'Toán',
    linhVuc: 'Hình học phẳng',
    moTa: 'Vẽ đường tròn tâm O bán kính R và hai tiếp tuyến MA, MB kẻ từ điểm M ngoài đường tròn.',
    thongSo: [
      { key: 'tam', ten: 'Tên tâm đường tròn', kieu: 'string', macDinh: 'O', moTa: 'Tên điểm tâm (vd: O, I)' },
      { key: 'banKinh', ten: 'Bán kính R', kieu: 'number', macDinh: 2.5, donVi: 'cm', moTa: 'Bán kính đường tròn', min: 1, max: 8, step: 0.5 },
      { key: 'khoangCach', ten: 'Khoảng cách OM', kieu: 'number', macDinh: 5, donVi: 'cm', moTa: 'Khoảng cách từ tâm tới điểm M', min: 1.5, max: 16, step: 0.5 },
      { key: 'hienBanKinhTiepDiem', ten: 'Vẽ bán kính tiếp điểm', kieu: 'boolean', macDinh: true, moTa: 'Hiển thị OA, OB và ký hiệu góc vuông' },
    ],
    moTaDieuKien: 'Bán kính R > 0 và khoảng cách OM phải lớn hơn bán kính R.',
    dieuKienHopLe: (p): KetQuaHopLe => {
      const r = num(p.banKinh, NaN);
      const om = num(p.khoangCach, NaN);
      const tam = str(p.tam, '');
      if (!tam) {
        return { hopLe: false, loi: 'Tên tâm đường tròn không được để trống.' };
      }
      if (!isFiniteNumber(r) || !isFiniteNumber(om) || r <= 0) {
        return { hopLe: false, loi: 'Bán kính R và khoảng cách OM phải là số dương.' };
      }
      if (om <= r) {
        return { hopLe: false, loi: 'Khoảng cách OM phải lớn hơn bán kính R để điểm M nằm ngoài đường tròn.' };
      }
      return { hopLe: true };
    },
    sinhMaTikZ: (p) => {
      const tam = str(p.tam, 'O');
      const r = num(p.banKinh, 2.5);
      const om = num(p.khoangCach, 5);
      const showR = bool(p.hienBanKinhTiepDiem, true);
      const cosA = r / om;
      const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
      const ax = r * cosA;
      const ay = r * sinA;

      const lines = [
        '\\begin{tikzpicture}[scale=0.9]',
        `  \\coordinate (${tam}) at (0,0);`,
        `  \\coordinate (M) at (${fmt(om)},0);`,
        `  \\coordinate (A) at (${fmt(ax)},${fmt(ay)});`,
        `  \\coordinate (B) at (${fmt(ax)},${fmt(-ay)});`,
        `  \\draw[thick] (${tam}) circle (${fmt(r)});`,
        `  \\draw[thick,blue!75!black] (M) -- (A) (M) -- (B);`,
        `  \\draw[dashed] (${tam}) -- (M);`,
      ];
      if (showR) {
        lines.push(`  \\draw (${tam}) -- (A) (${tam}) -- (B);`);
      }
      lines.push(
        `  \\fill (${tam}) circle (1.8pt) node[left] {$${tam}$};`,
        '  \\fill (M) circle (1.8pt) node[right] {$M$};',
        '  \\fill (A) circle (1.8pt) node[above] {$A$};',
        '  \\fill (B) circle (1.8pt) node[below] {$B$};',
        '\\end{tikzpicture}',
      );
      return lines.join('\n');
    },
  },
  {
    ma: 'TOAN_HINH_CHOP_TU_GIAC',
    ten: 'Hình chóp tứ giác đều S.ABCD',
    mon: 'Toán',
    linhVuc: 'Hình học không gian',
    moTa: 'Biểu diễn hình chóp tứ giác đều đáy ABCD tâm O với nét đứt cho cạnh khuất.',
    thongSo: [
      { key: 'tenDinh', ten: 'Tên đỉnh chóp', kieu: 'string', macDinh: 'S', moTa: 'Tên đỉnh trên cùng' },
      { key: 'canhDay', ten: 'Cạnh đáy a', kieu: 'number', macDinh: 4, donVi: 'cm', moTa: 'Độ dài cạnh đáy hình vuông', min: 1, max: 15, step: 0.5 },
      { key: 'chieuCao', ten: 'Chiều cao h', kieu: 'number', macDinh: 4.5, donVi: 'cm', moTa: 'Độ dài đường cao SO', min: 1, max: 15, step: 0.5 },
      { key: 'hienDuongCao', ten: 'Vẽ đường cao SO', kieu: 'boolean', macDinh: true, moTa: 'Hiển thị đoạn nối đỉnh S xuống tâm đáy O' },
    ],
    moTaDieuKien: 'Cạnh đáy a > 0 và chiều cao h > 0.',
    dieuKienHopLe: (p): KetQuaHopLe => {
      const a = num(p.canhDay, NaN);
      const h = num(p.chieuCao, NaN);
      if (!str(p.tenDinh, '')) {
        return { hopLe: false, loi: 'Tên đỉnh chóp không được để trống.' };
      }
      if (!isFiniteNumber(a) || !isFiniteNumber(h) || a <= 0 || h <= 0) {
        return { hopLe: false, loi: 'Cạnh đáy và chiều cao phải là số dương.' };
      }
      return { hopLe: true };
    },
    sinhMaTikZ: (p) => {
      const s = str(p.tenDinh, 'S');
      const a = num(p.canhDay, 4);
      const h = num(p.chieuCao, 4.5);
      const showH = bool(p.hienDuongCao, true);
      const dx = a * 0.42;
      const dy = a * 0.3;
      const ox = (a + dx) / 2;
      const oy = dy / 2;

      const lines = [
        '\\begin{tikzpicture}[scale=0.85]',
        '  \\coordinate (A) at (0,0);',
        `  \\coordinate (B) at (${fmt(a)},0);`,
        `  \\coordinate (C) at (${fmt(a + dx)},${fmt(dy)});`,
        `  \\coordinate (D) at (${fmt(dx)},${fmt(dy)});`,
        `  \\coordinate (O) at (${fmt(ox)},${fmt(oy)});`,
        `  \\coordinate (${s}) at (${fmt(ox)},${fmt(oy + h)});`,
        '  \\draw[dashed] (A) -- (D) -- (C) (A) -- (C) (B) -- (D);',
        `  \\draw[dashed] (${s}) -- (D);`,
        `  \\draw[thick] (A) -- (B) -- (C) (${s}) -- (A) (${s}) -- (B) (${s}) -- (C);`,
      ];
      if (showH) {
        lines.push(`  \\draw[dashed,blue!75!black] (${s}) -- (O) node[below] {$O$};`);
      }
      lines.push(
        `  \\node[above] at (${s}) {$${s}$};`,
        '  \\node[below left] at (A) {$A$};',
        '  \\node[below right] at (B) {$B$};',
        '  \\node[right] at (C) {$C$};',
        '  \\node[above left] at (D) {$D$};',
        '\\end{tikzpicture}',
      );
      return lines.join('\n');
    },
  },

  // ==================== VẬT LÍ ====================
  {
    ma: 'LI_MACH_DIEN_NOI_TIEP',
    ten: 'Mạch điện kín một chiều nối tiếp',
    mon: 'Vật lí',
    linhVuc: 'Điện học',
    moTa: 'Sơ đồ mạch kín gồm nguồn điện (E, r) và hai điện trở R1, R2 mắc nối tiếp, tùy chọn Ampe kế.',
    thongSo: [
      { key: 'suatDienDong', ten: 'Suất điện động E', kieu: 'number', macDinh: 12, donVi: 'V', moTa: 'Suất điện động nguồn', min: 1, max: 240, step: 0.5 },
      { key: 'dienTroTrong', ten: 'Điện trở trong r', kieu: 'number', macDinh: 1, donVi: 'Ω', moTa: 'Điện trở trong của nguồn (>= 0)', min: 0, max: 20, step: 0.5 },
      { key: 'r1', ten: 'Điện trở R₁', kieu: 'number', macDinh: 3, donVi: 'Ω', moTa: 'Giá trị điện trở R1', min: 0.5, max: 100, step: 0.5 },
      { key: 'r2', ten: 'Điện trở R₂', kieu: 'number', macDinh: 2, donVi: 'Ω', moTa: 'Giá trị điện trở R2', min: 0.5, max: 100, step: 0.5 },
      { key: 'coAmpeKe', ten: 'Mắc thêm Ampe kế', kieu: 'boolean', macDinh: true, moTa: 'Thêm Ampe kế đo cường độ dòng điện mạch chính' },
    ],
    moTaDieuKien: 'Suất điện động E > 0; điện trở R₁, R₂ > 0 và điện trở trong r ≥ 0.',
    dieuKienHopLe: (p): KetQuaHopLe => {
      const e = num(p.suatDienDong, NaN);
      const r = num(p.dienTroTrong, NaN);
      const r1 = num(p.r1, NaN);
      const r2 = num(p.r2, NaN);
      if (![e, r, r1, r2].every(isFiniteNumber)) {
        return { hopLe: false, loi: 'Các thông số mạch điện phải là số hợp lệ.' };
      }
      if (e <= 0 || r1 <= 0 || r2 <= 0 || r < 0) {
        return { hopLe: false, loi: 'Cần E > 0, R₁ > 0, R₂ > 0 và r ≥ 0.' };
      }
      return { hopLe: true };
    },
    sinhMaTikZ: (p) => {
      const e = num(p.suatDienDong, 12);
      const r = num(p.dienTroTrong, 1);
      const r1 = num(p.r1, 3);
      const r2 = num(p.r2, 2);
      const hasA = bool(p.coAmpeKe, true);

      return [
        '\\begin{tikzpicture}[thick]',
        '  % Nguồn điện (E, r)',
        '  \\draw (0,0) -- (0,1.2) (-0.35,1.2) -- (0.35,1.2) (-0.18,1.5) -- (0.18,1.5) (0,1.5) -- (0,2.8);',
        `  \\node[left] at (-0.4,1.35) {$E=${fmt(e)}\\text{ V},\\, r=${fmt(r)}\\,\\Omega$};`,
        '  % Nhánh trên chứa R1 và R2',
        '  \\draw (0,2.8) -- (1.2,2.8);',
        `  \\draw (1.2,2.6) rectangle (2.6,3.0) node[midway] {$R_1=${fmt(r1)}\\,\\Omega$};`,
        '  \\draw (2.6,2.8) -- (3.6,2.8);',
        `  \\draw (3.6,2.6) rectangle (5.0,3.0) node[midway] {$R_2=${fmt(r2)}\\,\\Omega$};`,
        '  \\draw (5.0,2.8) -- (6.0,2.8) -- (6.0,0);',
        hasA
          ? '  \\draw (6.0,0) -- (3.4,0) circle (0.32) node {$A$} (2.7,0) -- (0,0);'
          : '  \\draw (6.0,0) -- (0,0);',
        '  \\draw[->,red!75!black] (0.4,3.15) -- (1.0,3.15) node[above] {$I$};',
        '\\end{tikzpicture}',
      ].join('\n');
    },
  },
  {
    ma: 'LI_CON_LAC_LO_XO',
    ten: 'Con lắc lò xo dao động điều hòa',
    mon: 'Vật lí',
    linhVuc: 'Dao động cơ',
    moTa: 'Minh họa con lắc lò xo độ cứng k gắn vật nặng khối lượng m, vị trí cân bằng O và biên độ ±A.',
    thongSo: [
      { key: 'k', ten: 'Độ cứng k', kieu: 'number', macDinh: 100, donVi: 'N/m', moTa: 'Độ cứng của lò xo', min: 1, max: 1000, step: 5 },
      { key: 'm', ten: 'Khối lượng m', kieu: 'number', macDinh: 0.4, donVi: 'kg', moTa: 'Khối lượng vật nặng', min: 0.05, max: 20, step: 0.05 },
      { key: 'bienDo', ten: 'Biên độ A', kieu: 'number', macDinh: 8, donVi: 'cm', moTa: 'Biên độ dao động', min: 1, max: 50, step: 1 },
      { key: 'treoThangDung', ten: 'Treo thẳng đứng', kieu: 'boolean', macDinh: false, moTa: 'Bật để vẽ lò xo treo thẳng đứng, tắt để vẽ nằm ngang' },
    ],
    moTaDieuKien: 'Độ cứng k > 0, khối lượng m > 0 và biên độ 0 < A ≤ 50 cm.',
    dieuKienHopLe: (p): KetQuaHopLe => {
      const k = num(p.k, NaN);
      const m = num(p.m, NaN);
      const a = num(p.bienDo, NaN);
      if (![k, m, a].every(isFiniteNumber) || k <= 0 || m <= 0 || a <= 0 || a > 50) {
        return { hopLe: false, loi: 'Cần k > 0, m > 0 và 0 < A ≤ 50 cm.' };
      }
      return { hopLe: true };
    },
    sinhMaTikZ: (p) => {
      const k = num(p.k, 100);
      const m = num(p.m, 0.4);
      const a = num(p.bienDo, 8);
      const vertical = bool(p.treoThangDung, false);

      if (vertical) {
        return [
          '\\begin{tikzpicture}',
          '  \\draw[very thick] (-1,3.2) -- (1,3.2);',
          '  \\draw[thick,decorate,decoration={coil,amplitude=4pt,segment length=5pt}] (0,3.2) -- (0,1.4);',
          `  \\node[right] at (0.3,2.3) {$k=${fmt(k)}\\text{ N/m}$};`,
          `  \\draw[fill=blue!15,thick] (-0.45,0.6) rectangle (0.45,1.4) node[midway] {$m=${fmt(m)}\\text{ kg}$};`,
          '  \\draw[->,dashed] (1.3,2.0) -- (1.3,0) node[right] {$x$};',
          `  \\node[left] at (-0.8,1.0) {$O$};`,
          `  \\node[right] at (1.3,1.8) {$-A$};`,
          `  \\node[right] at (1.3,0.2) {$+A\\,(A=${fmt(a)}\\text{ cm})$};`,
          '\\end{tikzpicture}',
        ].join('\n');
      }
      return [
        '\\begin{tikzpicture}',
        '  \\draw[very thick] (0,0) -- (0,1.6);',
        '  \\draw[thick] (0,0) -- (5.8,0);',
        '  \\draw[thick,decorate,decoration={coil,amplitude=4pt,segment length=5pt}] (0,0.65) -- (2.6,0.65);',
        `  \\node[above] at (1.3,0.95) {$k=${fmt(k)}\\text{ N/m}$};`,
        `  \\draw[fill=blue!15,thick] (2.6,0.15) rectangle (3.6,1.15) node[midway] {$m$};`,
        `  \\node[above] at (3.1,1.2) {$m=${fmt(m)}\\text{ kg}$};`,
        '  \\draw[->,dashed] (1.6,-0.5) -- (4.8,-0.5) node[right] {$x$};',
        '  \\node[below] at (3.1,-0.5) {$O$};',
        `  \\node[below] at (2.0,-0.5) {$-${fmt(a)}$};`,
        `  \\node[below] at (4.2,-0.5) {$+${fmt(a)}\\text{ cm}$};`,
        '\\end{tikzpicture}',
      ].join('\n');
    },
  },
  {
    ma: 'LI_MAT_PHANG_NGHIENG',
    ten: 'Vật trên mặt phẳng nghiêng',
    mon: 'Vật lí',
    linhVuc: 'Động lực học',
    moTa: 'Vẽ mặt phẳng nghiêng góc α, vật khối lượng m và các vectơ trọng lực P, phản lực N, ma sát Fms.',
    thongSo: [
      { key: 'gocNghieng', ten: 'Góc nghiêng α', kieu: 'number', macDinh: 30, donVi: 'độ', moTa: 'Góc nghiêng so với phương ngang', min: 5, max: 80, step: 1 },
      { key: 'khoiLuong', ten: 'Khối lượng m', kieu: 'number', macDinh: 2, donVi: 'kg', moTa: 'Khối lượng vật đặt trên dốc', min: 0.1, max: 100, step: 0.5 },
      { key: 'heSoMaSat', ten: 'Hệ số ma sát μ', kieu: 'number', macDinh: 0.2, moTa: 'Hệ số ma sát trượt (>= 0)', min: 0, max: 2, step: 0.05 },
      { key: 'hienPhanLuc', ten: 'Hiển thị vectơ lực', kieu: 'boolean', macDinh: true, moTa: 'Vẽ trọng lực P, phản lực N và ma sát Fms' },
    ],
    moTaDieuKien: 'Góc nghiêng 0° < α < 85°, khối lượng m > 0 và hệ số ma sát 0 ≤ μ ≤ 2.',
    dieuKienHopLe: (p): KetQuaHopLe => {
      const alpha = num(p.gocNghieng, NaN);
      const m = num(p.khoiLuong, NaN);
      const mu = num(p.heSoMaSat, NaN);
      if (![alpha, m, mu].every(isFiniteNumber)) {
        return { hopLe: false, loi: 'Thông số mặt phẳng nghiêng phải là số hợp lệ.' };
      }
      if (alpha <= 0 || alpha >= 85) {
        return { hopLe: false, loi: 'Góc nghiêng α phải nằm trong khoảng (0°, 85°).' };
      }
      if (m <= 0 || mu < 0 || mu > 2) {
        return { hopLe: false, loi: 'Cần khối lượng m > 0 và hệ số ma sát 0 ≤ μ ≤ 2.' };
      }
      return { hopLe: true };
    },
    sinhMaTikZ: (p) => {
      const alpha = num(p.gocNghieng, 30);
      const m = num(p.khoiLuong, 2);
      const mu = num(p.heSoMaSat, 0.2);
      const showF = bool(p.hienPhanLuc, true);
      const rad = (alpha * Math.PI) / 180;
      const base = 5;
      const h = base * Math.tan(rad);

      const lines = [
        '\\begin{tikzpicture}',
        `  \\draw[thick] (0,0) -- (${fmt(base)},0) -- (0,${fmt(h)}) -- cycle;`,
        `  \\draw (${fmt(base - 1)},0) arc (180:${fmt(180 - alpha)}:1);`,
        `  \\node at (${fmt(base - 1.35)},0.3) {$${fmt(alpha)}^\\circ$};`,
        `  \\begin{scope}[shift={(${fmt(base * 0.5)},${fmt(h * 0.5)})},rotate=${fmt(-alpha)}]`,
        `    \\draw[fill=slate!10,thick] (-0.5,0) rectangle (0.5,0.7) node[midway] {$m=${fmt(m)}$};`,
      ];
      if (showF) {
        lines.push('    \\draw[->,blue!75!black,thick] (0,0.35) -- (0,1.5) node[above] {$\\vec{N}$};');
        if (mu > 0) {
          lines.push(`    \\draw[->,orange!80!black,thick] (-0.5,0.2) -- (-1.4,0.2) node[above] {$\\vec{F}_{ms}\\,(\\mu=${fmt(mu)})$};`);
        }
      }
      lines.push('  \\end{scope}');
      if (showF) {
        lines.push(`  \\draw[->,red!75!black,thick] (${fmt(base * 0.5)},${fmt(h * 0.5 + 0.35)}) -- (${fmt(base * 0.5)},${fmt(h * 0.5 - 1.1)}) node[below] {$\\vec{P}$};`);
      }
      lines.push('\\end{tikzpicture}');
      return lines.join('\n');
    },
  },
  {
    ma: 'LI_THAU_KINH_HOI_TU',
    ten: 'Thấu kính hội tụ tạo ảnh vật AB',
    mon: 'Vật lí',
    linhVuc: 'Quang học',
    moTa: 'Dựng đường truyền 2 tia sáng đặc biệt qua thấu kính hội tụ tiêu cự f từ vật sáng AB.',
    thongSo: [
      { key: 'tieuCu', ten: 'Tiêu cự f', kieu: 'number', macDinh: 20, donVi: 'cm', moTa: 'Tiêu cự thấu kính hội tụ (f > 0)', min: 5, max: 100, step: 5 },
      { key: 'khoangCachVat', ten: 'Khoảng cách vật d', kieu: 'number', macDinh: 30, donVi: 'cm', moTa: 'Khoảng cách từ vật AB đến quang tâm O', min: 5, max: 150, step: 5 },
      { key: 'chieuCaoVat', ten: 'Chiều cao vật AB', kieu: 'number', macDinh: 4, donVi: 'cm', moTa: 'Độ cao vật sáng AB', min: 1, max: 20, step: 0.5 },
    ],
    moTaDieuKien: 'f > 0, d > 0, AB > 0 và khoảng cách vật d phải khác tiêu cự f.',
    dieuKienHopLe: (p): KetQuaHopLe => {
      const f = num(p.tieuCu, NaN);
      const d = num(p.khoangCachVat, NaN);
      const h = num(p.chieuCaoVat, NaN);
      if (![f, d, h].every(isFiniteNumber) || f <= 0 || d <= 0 || h <= 0) {
        return { hopLe: false, loi: 'Tiêu cự f, khoảng cách d và chiều cao AB phải là số dương.' };
      }
      if (d === f) {
        return { hopLe: false, loi: 'Khoảng cách d phải khác tiêu cự f để tạo ảnh xác định.' };
      }
      return { hopLe: true };
    },
    sinhMaTikZ: (p) => {
      const f = num(p.tieuCu, 20);
      const d = num(p.khoangCachVat, 30);
      const h = num(p.chieuCaoVat, 4);
      const dPrime = (d * f) / (d - f);
      const hPrime = -h * (dPrime / d);
      const sX = 2.2 / Math.max(f, d, Math.abs(dPrime));
      const sY = 1.4 / Math.max(h, Math.abs(hPrime));

      const xO = 0;
      const xF = -f * sX;
      const xFp = f * sX;
      const xA = -d * sX;
      const yB = h * sY;
      const xAp = dPrime * sX;
      const yBp = hPrime * sY;

      return [
        '\\begin{tikzpicture}',
        `  \\draw[thin] (${fmt(Math.min(xA, xAp) - 0.8)},0) -- (${fmt(Math.max(xFp, xAp) + 0.8)},0);`,
        '  \\draw[<->,very thick,blue!75!black] (0,-2.0) -- (0,2.0);',
        `  \\node[below right] at (${fmt(xO)},0) {$O$};`,
        `  \\fill (${fmt(xF)},0) circle (1.5pt) node[below] {$F$};`,
        `  \\fill (${fmt(xFp)},0) circle (1.5pt) node[below] {$F'$};`,
        `  \\draw[->,thick] (${fmt(xA)},0) -- (${fmt(xA)},${fmt(yB)}) node[above] {$B$};`,
        `  \\node[below] at (${fmt(xA)},0) {$A$};`,
        `  \\draw[red!75!black] (${fmt(xA)},${fmt(yB)}) -- (0,${fmt(yB)}) -- (${fmt(xAp)},${fmt(yBp)});`,
        `  \\draw[red!75!black] (${fmt(xA)},${fmt(yB)}) -- (${fmt(xAp)},${fmt(yBp)});`,
        `  \\draw[->,thick,${d > f ? 'solid' : 'dashed'},emerald!70!black] (${fmt(xAp)},0) -- (${fmt(xAp)},${fmt(yBp)}) node[${yBp < 0 ? 'below' : 'above'}] {$B'$};`,
        `  \\node[${yBp < 0 ? 'above' : 'below'}] at (${fmt(xAp)},0) {$A'$};`,
        '\\end{tikzpicture}',
      ].join('\n');
    },
  },

  // ==================== HÓA HỌC ====================
  {
    ma: 'HOA_DO_THI_CHUAN_DO',
    ten: 'Đồ thị chuẩn độ Acid - Base',
    mon: 'Hóa học',
    linhVuc: 'Hóa phân tích & Cân bằng',
    moTa: 'Đường cong pH biến thiên theo thể tích dung dịch chuẩn thêm vào, đánh dấu điểm tương đương.',
    thongSo: [
      { key: 'vTuongDuong', ten: 'Thể tích tương đương', kieu: 'number', macDinh: 25, donVi: 'mL', moTa: 'Thể tích tại bước nhảy pH', min: 5, max: 100, step: 1 },
      { key: 'pHBanDau', ten: 'pH ban đầu', kieu: 'number', macDinh: 1.5, moTa: 'pH dung dịch trước khi chuẩn độ', min: 0, max: 6.5, step: 0.5 },
      { key: 'pHTuongDuong', ten: 'pH tương đương', kieu: 'number', macDinh: 7, moTa: 'pH tại điểm tương đương', min: 3, max: 11, step: 0.5 },
      { key: 'pHCucDai', ten: 'pH khi dư bazơ', kieu: 'number', macDinh: 12.5, moTa: 'pH tiệm cận khi thêm dư chất chuẩn', min: 7.5, max: 14, step: 0.5 },
      { key: 'nhanTrucX', ten: 'Chất chuẩn độ', kieu: 'string', macDinh: 'NaOH', moTa: 'Tên dung dịch trên burette (vd: NaOH)' },
    ],
    moTaDieuKien: '0 ≤ pH ban đầu < pH tương đương < pH cực đại ≤ 14 và thể tích tương đương trong (0, 100] mL.',
    dieuKienHopLe: (p): KetQuaHopLe => {
      const v = num(p.vTuongDuong, NaN);
      const p0 = num(p.pHBanDau, NaN);
      const pEq = num(p.pHTuongDuong, NaN);
      const pMax = num(p.pHCucDai, NaN);
      if (![v, p0, pEq, pMax].every(isFiniteNumber)) {
        return { hopLe: false, loi: 'Các thông số pH và thể tích phải là số hợp lệ.' };
      }
      if (v <= 0 || v > 100) {
        return { hopLe: false, loi: 'Thể tích tương đương phải thuộc khoảng (0, 100] mL.' };
      }
      if (p0 < 0 || pMax > 14 || !(p0 < pEq && pEq < pMax)) {
        return { hopLe: false, loi: 'Cần thỏa mãn 0 ≤ pH ban đầu < pH tương đương < pH cực đại ≤ 14.' };
      }
      return { hopLe: true };
    },
    sinhMaTikZ: (p) => {
      const v = num(p.vTuongDuong, 25);
      const p0 = num(p.pHBanDau, 1.5);
      const pEq = num(p.pHTuongDuong, 7);
      const pMax = num(p.pHCucDai, 12.5);
      const chat = str(p.nhanTrucX, 'NaOH');
      const vMax = v * 2;
      const sx = 5.5 / vMax;
      const sy = 4.2 / 14;

      return [
        '\\begin{tikzpicture}',
        `  \\draw[->,thick] (0,0) -- (6.0,0) node[right] {$V_{\\text{${chat}}}\\text{ (mL)}$};`,
        '  \\draw[->,thick] (0,0) -- (0,4.6) node[above] {$\\text{pH}$};',
        `  \\draw[blue!75!black,very thick] plot[smooth] coordinates {(0,${fmt(p0 * sy)}) (${fmt(v * 0.75 * sx)},${fmt((p0 + 1.2) * sy)}) (${fmt(v * sx)},${fmt(pEq * sy)}) (${fmt(v * 1.25 * sx)},${fmt((pMax - 1.1) * sy)}) (${fmt(vMax * sx)},${fmt(pMax * sy)})};`,
        `  \\draw[dashed,red!75!black] (${fmt(v * sx)},0) node[below] {$${fmt(v)}$} -- (${fmt(v * sx)},${fmt(pEq * sy)}) -- (0,${fmt(pEq * sy)}) node[left] {$${fmt(pEq)}$};`,
        `  \\fill[red!75!black] (${fmt(v * sx)},${fmt(pEq * sy)}) circle (2pt);`,
        '\\end{tikzpicture}',
      ].join('\n');
    },
  },
  {
    ma: 'HOA_CHUOI_PHAN_UNG',
    ten: 'Sơ đồ chuỗi phản ứng hóa học (4 chất)',
    mon: 'Hóa học',
    linhVuc: 'Chuyển hóa chất',
    moTa: 'Sơ đồ chuyển hóa 4 chất liên tiếp qua các mũi tên (1), (2), (3) kèm điều kiện phản ứng.',
    thongSo: [
      { key: 'chat1', ten: 'Chất (1)', kieu: 'string', macDinh: 'Fe', moTa: 'Công thức chất đầu' },
      { key: 'chat2', ten: 'Chất (2)', kieu: 'string', macDinh: 'FeCl2', moTa: 'Công thức chất thứ hai' },
      { key: 'chat3', ten: 'Chất (3)', kieu: 'string', macDinh: 'Fe(OH)2', moTa: 'Công thức chất thứ ba' },
      { key: 'chat4', ten: 'Chất (4)', kieu: 'string', macDinh: 'Fe2O3', moTa: 'Công thức chất cuối' },
      { key: 'dieuKien1', ten: 'Điều kiện (1)', kieu: 'string', macDinh: '+ HCl', moTa: 'Tác nhân / nhiệt độ mũi tên (1)' },
      { key: 'dieuKien2', ten: 'Điều kiện (2)', kieu: 'string', macDinh: '+ NaOH', moTa: 'Tác nhân / nhiệt độ mũi tên (2)' },
      { key: 'dieuKien3', ten: 'Điều kiện (3)', kieu: 'string', macDinh: 't°, O₂', moTa: 'Tác nhân / nhiệt độ mũi tên (3)' },
    ],
    moTaDieuKien: 'Cả 4 chất trong chuỗi phản ứng không được để trống.',
    dieuKienHopLe: (p): KetQuaHopLe => {
      const c1 = str(p.chat1, '');
      const c2 = str(p.chat2, '');
      const c3 = str(p.chat3, '');
      const c4 = str(p.chat4, '');
      if (!c1 || !c2 || !c3 || !c4) {
        return { hopLe: false, loi: 'Cả 4 công thức chất trong sơ đồ chuỗi phải khác rỗng.' };
      }
      return { hopLe: true };
    },
    sinhMaTikZ: (p) => {
      const c1 = str(p.chat1, 'Fe');
      const c2 = str(p.chat2, 'FeCl2');
      const c3 = str(p.chat3, 'Fe(OH)2');
      const c4 = str(p.chat4, 'Fe2O3');
      const k1 = str(p.dieuKien1, '');
      const k2 = str(p.dieuKien2, '');
      const k3 = str(p.dieuKien3, '');

      return [
        '\\begin{tikzpicture}[node distance=2.6cm]',
        `  \\node (A) {\\ce{${c1}}};`,
        `  \\node (B) [right of=A] {\\ce{${c2}}};`,
        `  \\node (C) [right of=B] {\\ce{${c3}}};`,
        `  \\node (D) [right of=C] {\\ce{${c4}}};`,
        `  \\draw[->,thick] (A) -- node[above] {\\scriptsize (1) ${k1}} (B);`,
        `  \\draw[->,thick] (B) -- node[above] {\\scriptsize (2) ${k2}} (C);`,
        `  \\draw[->,thick] (C) -- node[above] {\\scriptsize (3) ${k3}} (D);`,
        '\\end{tikzpicture}',
      ].join('\n');
    },
  },
  {
    ma: 'HOA_MO_HINH_NGUYEN_TU',
    ten: 'Mô hình lớp vỏ electron nguyên tử',
    mon: 'Hóa học',
    linhVuc: 'Cấu tạo nguyên tử',
    moTa: 'Vẽ mô hình Bohr biểu diễn hạt nhân (+Z) và các lớp electron phân bố từ Z = 1 đến Z = 20.',
    thongSo: [
      { key: 'kyHieu', ten: 'Ký hiệu nguyên tố', kieu: 'string', macDinh: 'Na', moTa: 'Ký hiệu hóa học (vd: H, C, O, Na, Cl)' },
      { key: 'soHieuZ', ten: 'Số hiệu nguyên tử Z', kieu: 'number', macDinh: 11, moTa: 'Số nguyên từ 1 đến 20', min: 1, max: 20, step: 1 },
    ],
    moTaDieuKien: 'Số hiệu nguyên tử Z phải là số nguyên từ 1 đến 20; ký hiệu nguyên tố không để trống.',
    dieuKienHopLe: (p): KetQuaHopLe => {
      const z = num(p.soHieuZ, NaN);
      const sym = str(p.kyHieu, '');
      if (!sym) {
        return { hopLe: false, loi: 'Ký hiệu nguyên tố không được để trống.' };
      }
      if (!Number.isInteger(z) || z < 1 || z > 20) {
        return { hopLe: false, loi: 'Số hiệu nguyên tử Z phải là số nguyên trong đoạn [1, 20].' };
      }
      return { hopLe: true };
    },
    sinhMaTikZ: (p) => {
      const z = Math.round(num(p.soHieuZ, 11));
      const sym = str(p.kyHieu, 'Na');
      const shells = electronShells(z);
      const lines = [
        '\\begin{tikzpicture}',
        `  \\fill[blue!15] (0,0) circle (0.45);`,
        `  \\draw[thick] (0,0) circle (0.45) node {\\small $+${z}$};`,
      ];
      shells.forEach((count, idx) => {
        const radius = 0.9 + idx * 0.55;
        lines.push(`  \\draw[thin,gray!70!black] (0,0) circle (${fmt(radius)});`);
        for (let i = 0; i < count; i++) {
          const angle = Math.round((360 / count) * i);
          lines.push(`  \\fill[red!80!black] (${angle}:${fmt(radius)}) circle (2pt);`);
        }
      });
      lines.push(`  \\node[below] at (0,${fmt(-(0.9 + shells.length * 0.55))}) {\\textbf{${sym}} (${shells.join(' / ')})};`);
      lines.push('\\end{tikzpicture}');
      return lines.join('\n');
    },
  },
  {
    ma: 'HOA_PIN_DIEN_HOA',
    ten: 'Sơ đồ pin điện hóa (Galvani)',
    mon: 'Hóa học',
    linhVuc: 'Điện hóa học',
    moTa: 'Minh họa hai bán pin gắn cầu muối, vôn kế đo suất điện động chuẩn và chiều dòng electron.',
    thongSo: [
      { key: 'cucAm', ten: 'Cực âm (Anode)', kieu: 'string', macDinh: 'Zn', moTa: 'Kim loại làm cực âm' },
      { key: 'cucDuong', ten: 'Cực dương (Cathode)', kieu: 'string', macDinh: 'Cu', moTa: 'Kim loại làm cực dương' },
      { key: 'dungDichAm', ten: 'Dung dịch cực âm', kieu: 'string', macDinh: 'ZnSO4', moTa: 'Dung dịch điện li bên cực âm' },
      { key: 'dungDichDuong', ten: 'Dung dịch cực dương', kieu: 'string', macDinh: 'CuSO4', moTa: 'Dung dịch điện li bên cực dương' },
      { key: 'sucDienDong', ten: 'Suất điện động chuẩn', kieu: 'number', macDinh: 1.1, donVi: 'V', moTa: 'Giá trị E°pin (V)', min: 0.1, max: 5, step: 0.01 },
    ],
    moTaDieuKien: 'Hai kim loại cực âm và cực dương phải khác nhau, không để trống, và E°pin > 0.',
    dieuKienHopLe: (p): KetQuaHopLe => {
      const a = str(p.cucAm, '');
      const c = str(p.cucDuong, '');
      const e = num(p.sucDienDong, NaN);
      if (!a || !c) {
        return { hopLe: false, loi: 'Tên điện cực âm và cực dương không được để trống.' };
      }
      if (a.toLowerCase() === c.toLowerCase()) {
        return { hopLe: false, loi: 'Hai điện cực của pin điện hóa phải khác nhau.' };
      }
      if (!isFiniteNumber(e) || e <= 0) {
        return { hopLe: false, loi: 'Suất điện động chuẩn của pin phải là số dương.' };
      }
      return { hopLe: true };
    },
    sinhMaTikZ: (p) => {
      const a = str(p.cucAm, 'Zn');
      const c = str(p.cucDuong, 'Cu');
      const dA = str(p.dungDichAm, 'ZnSO4');
      const dC = str(p.dungDichDuong, 'CuSO4');
      const e = num(p.sucDienDong, 1.1);

      return [
        '\\begin{tikzpicture}',
        '  % Hai cốc điện li',
        '  \\draw[thick] (0,0) rectangle (2,2.2);',
        '  \\draw[thick] (3.6,0) rectangle (5.6,2.2);',
        `  \\node[below] at (1,0) {\\ce{${dA}}};`,
        `  \\node[below] at (4.6,0) {\\ce{${dC}}};`,
        '  % Hai thanh điện cực',
        `  \\draw[fill=gray!30,thick] (0.5,0.6) rectangle (0.9,2.6) node[left] {$${a}\\,(-)$};`,
        `  \\draw[fill=orange!35,thick] (4.7,0.6) rectangle (5.1,2.6) node[right] {$${c}\\,(+)$};`,
        '  % Cầu muối',
        '  \\draw[thick,rounded corners=4pt] (1.3,1.0) -- (1.3,2.5) -- (4.3,2.5) -- (4.3,1.0);',
        '  \\node[below] at (2.8,2.45) {\\scriptsize Cầu muối};',
        '  % Vôn kế và dòng electron',
        `  \\draw[thick] (0.7,2.6) -- (0.7,3.3) -- (2.4,3.3) circle (0.35) node {$V$} (3.2,3.3) -- (4.9,3.3) -- (4.9,2.6);`,
        `  \\node[above] at (2.8,3.7) {$E^\\circ_{\\text{pin}} = ${fmt(e)}\\text{ V}$};`,
        '  \\draw[->,blue!75!black,thick] (1.0,3.5) -- (1.9,3.5) node[midway,above] {$e^-$};',
        '\\end{tikzpicture}',
      ].join('\n');
    },
  },

  // ==================== 5 MẪU MỚI (HỖ TRỢ TIKZJAX) ====================
  {
    ma: 'TOAN_BANG_BIEN_THIEN_BAC_3',
    ten: 'Bảng biến thiên hàm số bậc ba (tkz-tab)',
    mon: 'Toán',
    linhVuc: 'Giải tích & Khảo sát hàm số',
    moTa: 'Bảng biến thiên (x, y\', y) của hàm bậc ba theo hệ số a và hai điểm cực trị x₁ < x₂.',
    texPackages: 'tkz-tab',
    tkzTabOptions: {
      autoApply: true,
      lineWidth: '1.1pt',
      firstColumnWidth: 3.2,
      espcl: 2.5,
    },
    suDungTikZJax: true,
    thongSo: [
      { key: 'heSoA', ten: 'Hệ số a', kieu: 'number', macDinh: 1, moTa: 'Hệ số bậc ba (a ≠ 0)', min: -5, max: 5, step: 0.5 },
      { key: 'x1', ten: 'Điểm cực trị x₁', kieu: 'number', macDinh: -1, moTa: 'Hoành độ cực trị trái (x₁ < x₂)', min: -10, max: 9, step: 1 },
      { key: 'x2', ten: 'Điểm cực trị x₂', kieu: 'number', macDinh: 2, moTa: 'Hoành độ cực trị phải (x₂ > x₁)', min: -9, max: 10, step: 1 },
      { key: 'y1', ten: 'Giá trị y₁ tại x₁', kieu: 'number', macDinh: 3, moTa: 'Tung độ cực trị tại x₁', min: -50, max: 50, step: 1 },
      { key: 'y2', ten: 'Giá trị y₂ tại x₂', kieu: 'number', macDinh: -15, moTa: 'Tung độ cực trị tại x₂', min: -50, max: 50, step: 1 },
    ],
    moTaDieuKien: 'Hệ số a ≠ 0, x₁ < x₂; với a > 0 cần y₁ > y₂, với a < 0 cần y₁ < y₂.',
    dieuKienHopLe: (p): KetQuaHopLe => {
      const a = num(p.heSoA, NaN);
      const x1 = num(p.x1, NaN);
      const x2 = num(p.x2, NaN);
      const y1 = num(p.y1, NaN);
      const y2 = num(p.y2, NaN);
      if (![a, x1, x2, y1, y2].every(isFiniteNumber)) {
        return { hopLe: false, loi: 'Các hệ số và giá trị cực trị phải là số hợp lệ.' };
      }
      if (a === 0) {
        return { hopLe: false, loi: 'Hệ số a phải khác 0 để là hàm số bậc ba.' };
      }
      if (x1 >= x2) {
        return { hopLe: false, loi: 'Điểm cực trị x₁ phải nhỏ hơn x₂.' };
      }
      if (a > 0 && y1 <= y2) {
        return { hopLe: false, loi: 'Với a > 0, cực đại y₁ phải lớn hơn cực tiểu y₂.' };
      }
      if (a < 0 && y1 >= y2) {
        return { hopLe: false, loi: 'Với a < 0, cực tiểu y₁ phải nhỏ hơn cực đại y₂.' };
      }
      return { hopLe: true };
    },
    sinhMaTikZ: (p) => {
      const a = num(p.heSoA, 1);
      const x1 = num(p.x1, -1);
      const x2 = num(p.x2, 2);
      const y1 = num(p.y1, 3);
      const y2 = num(p.y2, -15);
      const signLine =
        a > 0
          ? '  \\tkzTabLine{ , + , z , - , z , + , }'
          : '  \\tkzTabLine{ , - , z , + , z , - , }';
      const varLine =
        a > 0
          ? `  \\tkzTabVar{ -/$-\\infty$, +/$${fmt(y1)}$, -/$${fmt(y2)}$, +/$+\\infty$ }`
          : `  \\tkzTabVar{ +/$+\\infty$, -/$${fmt(y1)}$, +/$${fmt(y2)}$, -/$-\\infty$ }`;

      return [
        '\\begin{tikzpicture}',
        '  \\tkzTabInit',
        "    {$x$/1.2, $y'$/1.2, $y$/2.2}",
        `    {$-\\infty$, $${fmt(x1)}$, $${fmt(x2)}$, $+\\infty$}`,
        signLine,
        varLine,
        '\\end{tikzpicture}',
      ].join('\n');
    },
  },
  {
    ma: 'LI_MACH_RLC_NOI_TIEP',
    ten: 'Mạch điện xoay chiều RLC nối tiếp (circuitikz)',
    mon: 'Vật lí',
    linhVuc: 'Điện xoay chiều',
    moTa: 'Sơ đồ mạch RLC nối tiếp gồm nguồn xoay chiều U, điện trở R, cuộn cảm L, tụ điện C bằng gói circuitikz.',
    texPackages: 'circuitikz',
    suDungTikZJax: true,
    thongSo: [
      { key: 'u', ten: 'Điện áp hiệu dụng U', kieu: 'number', macDinh: 220, donVi: 'V', moTa: 'Điện áp hiệu dụng nguồn xoay chiều (U > 0)', min: 1, max: 1000, step: 10 },
      { key: 'r', ten: 'Điện trở R', kieu: 'number', macDinh: 100, donVi: 'Ω', moTa: 'Giá trị điện trở thuần (R > 0)', min: 1, max: 2000, step: 10 },
      { key: 'l', ten: 'Độ tự cảm L', kieu: 'number', macDinh: 0.318, donVi: 'H', moTa: 'Hệ số tự cảm của cuộn dây (L > 0)', min: 0.01, max: 10, step: 0.01 },
      { key: 'c', ten: 'Điện dung C', kieu: 'number', macDinh: 31.8, donVi: 'μF', moTa: 'Điện dung của tụ điện (C > 0)', min: 0.1, max: 1000, step: 0.5 },
      { key: 'coKhoaK', ten: 'Mắc thêm khóa K', kieu: 'boolean', macDinh: true, moTa: 'Hiển thị khóa K ở nhánh dưới mạch chính' },
    ],
    moTaDieuKien: 'Các giá trị U, R, L, C đều phải lớn hơn 0.',
    dieuKienHopLe: (p): KetQuaHopLe => {
      const u = num(p.u, NaN);
      const r = num(p.r, NaN);
      const l = num(p.l, NaN);
      const c = num(p.c, NaN);
      if (![u, r, l, c].every(isFiniteNumber)) {
        return { hopLe: false, loi: 'Các thông số U, R, L, C phải là số hợp lệ.' };
      }
      if (u <= 0 || r <= 0 || l <= 0 || c <= 0) {
        return { hopLe: false, loi: 'Cần U > 0, R > 0, L > 0 và C > 0.' };
      }
      return { hopLe: true };
    },
    sinhMaTikZ: (p) => {
      const u = num(p.u, 220);
      const r = num(p.r, 100);
      const l = num(p.l, 0.318);
      const c = num(p.c, 31.8);
      const hasK = bool(p.coKhoaK, true);

      return [
        '\\begin{circuitikz}[american]',
        `  \\draw (0,0) to[sV, l={$U=${fmt(u, 1)}\\,\\mathrm{V}$}] (0,2.8)`,
        `    to[R, l={$R=${fmt(r, 1)}\\,\\Omega$}] (2.5,2.8)`,
        `    to[L, l={$L=${fmt(l, 3)}\\,\\mathrm{H}$}] (5.0,2.8)`,
        `    to[C, l={$C=${fmt(c, 1)}\\,\\mu\\mathrm{F}$}] (7.5,2.8)`,
        '    -- (7.5,0)',
        hasK ? '    to[nos, l={$K$}] (0,0);' : '    -- (0,0);',
        '\\end{circuitikz}',
      ].join('\n');
    },
  },
  {
    ma: 'LI_DO_THI_DAO_DONG',
    ten: 'Đồ thị li độ dao động điều hòa x(t)',
    mon: 'Vật lí',
    linhVuc: 'Dao động cơ',
    moTa: 'Đồ thị hình sin x = A cos(2πt/T + φ) trên trục (t, x) với các mốc biên độ ±A và chu kì T.',
    suDungTikZJax: true,
    thongSo: [
      { key: 'bienDo', ten: 'Biên độ A', kieu: 'number', macDinh: 4, donVi: 'cm', moTa: 'Biên độ dao động (0 < A ≤ 20)', min: 1, max: 20, step: 1 },
      { key: 'chuKi', ten: 'Chu kì T', kieu: 'number', macDinh: 2, donVi: 's', moTa: 'Chu kì dao động (0 < T ≤ 10)', min: 0.5, max: 10, step: 0.5 },
      { key: 'phaBanDau', ten: 'Pha ban đầu φ', kieu: 'number', macDinh: 0, donVi: 'rad', moTa: 'Pha ban đầu trong [-3.14, 3.14]', min: -3.14, max: 3.14, step: 0.25 },
      { key: 'soChuKi', ten: 'Số chu kì hiển thị', kieu: 'number', macDinh: 2, moTa: 'Số chu kì vẽ trên đồ thị (1 đến 3)', min: 1, max: 3, step: 0.5 },
    ],
    moTaDieuKien: '0 < A ≤ 20 cm, 0 < T ≤ 10 s, -3.15 ≤ φ ≤ 3.15 rad và số chu kì trong [1, 3].',
    dieuKienHopLe: (p): KetQuaHopLe => {
      const a = num(p.bienDo, NaN);
      const t = num(p.chuKi, NaN);
      const phi = num(p.phaBanDau, NaN);
      const nCycles = num(p.soChuKi, NaN);
      if (![a, t, phi, nCycles].every(isFiniteNumber)) {
        return { hopLe: false, loi: 'Các thông số dao động phải là số hợp lệ.' };
      }
      if (a <= 0 || a > 20 || t <= 0 || t > 10) {
        return { hopLe: false, loi: 'Cần 0 < A ≤ 20 cm và 0 < T ≤ 10 s.' };
      }
      if (Math.abs(phi) > 3.15) {
        return { hopLe: false, loi: 'Pha ban đầu φ phải nằm trong [-3.15, 3.15] rad.' };
      }
      if (nCycles < 1 || nCycles > 3) {
        return { hopLe: false, loi: 'Số chu kì hiển thị phải thuộc đoạn [1, 3].' };
      }
      return { hopLe: true };
    },
    sinhMaTikZ: (p) => {
      const a = num(p.bienDo, 4);
      const t = num(p.chuKi, 2);
      const phi = num(p.phaBanDau, 0);
      const nCycles = num(p.soChuKi, 2);
      const plotW = 6.0;
      const yAmp = 1.5;
      const phiDeg = (phi * 180) / Math.PI;
      const xHalfT = (0.5 / nCycles) * plotW;
      const xOneT = (1 / nCycles) * plotW;

      return [
        '\\begin{tikzpicture}',
        `  \\draw[->,thick] (0,0) -- (${fmt(plotW + 0.6)},0) node[right] {$t\\,\\mathrm{(s)}$};`,
        `  \\draw[->,thick] (0,${fmt(-yAmp - 0.5)}) -- (0,${fmt(yAmp + 0.65)}) node[above] {$x\\,\\mathrm{(cm)}$};`,
        '  \\node[below left] at (0,0) {$O$};',
        `  \\draw[dashed,gray] (0,${fmt(yAmp)}) -- (${fmt(plotW)},${fmt(yAmp)});`,
        `  \\draw[dashed,gray] (0,${fmt(-yAmp)}) -- (${fmt(plotW)},${fmt(-yAmp)});`,
        `  \\node[left] at (0,${fmt(yAmp)}) {$+${fmt(a)}$};`,
        `  \\node[left] at (0,${fmt(-yAmp)}) {$-${fmt(a)}$};`,
        `  \\draw (${fmt(xHalfT)},0.08) -- (${fmt(xHalfT)},-0.08) node[below] {$${fmt(t / 2)}$};`,
        `  \\draw (${fmt(xOneT)},0.08) -- (${fmt(xOneT)},-0.08) node[below] {$${fmt(t)}$};`,
        `  \\draw[blue!75!black,very thick,domain=0:${fmt(plotW)},samples=90] plot (\\x, {${fmt(yAmp)}*cos(${fmt((360 * nCycles) / plotW)}*\\x + ${fmt(phiDeg)})});`,
        `  \\node[below,blue!75!black] at (${fmt(plotW * 0.5)},${fmt(-yAmp - 0.35)}) {$A=${fmt(a)}\\,\\mathrm{cm},\\;T=${fmt(t)}\\,\\mathrm{s}$};`,
        '\\end{tikzpicture}',
      ].join('\n');
    },
  },
  {
    ma: 'HOA_CAU_TAO_ESTER',
    ten: 'Công thức cấu tạo Ester (chemfig)',
    mon: 'Hóa học',
    linhVuc: 'Hóa học hữu cơ',
    moTa: 'Biểu diễn công thức cấu tạo phân tử ester R-COO-R\' bằng gói chemfig (chỉ dùng ký hiệu và số).',
    texPackages: 'chemfig',
    suDungTikZJax: true,
    thongSo: [
      { key: 'gocR', ten: 'Gốc R (acid)', kieu: 'string', macDinh: 'CH_3', moTa: 'Gốc trước nhóm -COO- (vd: H, CH_3, C_2H_5)' },
      { key: 'gocRp', ten: 'Gốc R\' (alcohol)', kieu: 'string', macDinh: 'C_2H_5', moTa: 'Gốc sau nhóm -O- (vd: CH_3, C_2H_5, CH=CH_2)' },
      { key: 'gocLienKet', ten: 'Góc liên kết (°)', kieu: 'number', macDinh: 30, donVi: '°', moTa: 'Góc nghiêng liên kết mạch (15° đến 60°)', min: 15, max: 60, step: 5 },
      { key: 'gianKhoangCach', ten: 'Giãn rộng liên kết', kieu: 'boolean', macDinh: false, moTa: 'Tăng khoảng cách giữa các nguyên tử và nhóm thế' },
    ],
    moTaDieuKien: 'Gốc R và R\' chỉ chứa ký hiệu hóa học, số, gạch dưới (_) hoặc dấu (=, -, ngoặc), không dấu tiếng Việt; góc liên kết trong [15°, 60°].',
    dieuKienHopLe: (p): KetQuaHopLe => {
      const r = str(p.gocR, '');
      const rp = str(p.gocRp, '');
      const angle = num(p.gocLienKet, NaN);
      if (!isValidChemGroup(r) || !isValidChemGroup(rp)) {
        return {
          hopLe: false,
          loi: 'Gốc R và R\' không được để trống, không dùng dấu tiếng Việt hay ký tự đặc biệt LaTeX.',
        };
      }
      if (!isFiniteNumber(angle) || angle < 15 || angle > 60) {
        return { hopLe: false, loi: 'Góc liên kết phải nằm trong khoảng [15°, 60°].' };
      }
      return { hopLe: true };
    },
    sinhMaTikZ: (p) => {
      const r = str(p.gocR, 'CH_3');
      const rp = str(p.gocRp, 'C_2H_5');
      const angle = num(p.gocLienKet, 30);
      const wide = bool(p.gianKhoangCach, false);
      const atomSep = wide ? '2.8em' : '2.0em';

      return [
        `\\setchemfig{atom sep=${atomSep}}`,
        `\\chemfig{${r}-[:${fmt(angle)}]C(=[2]O)-[:-${fmt(angle)}]O-[:${fmt(angle)}]${rp}}`,
      ].join('\n');
    },
  },
  {
    ma: 'HOA_GIAN_DO_NANG_LUONG',
    ten: 'Giản đồ năng lượng phản ứng (Ea & ΔH)',
    mon: 'Hóa học',
    linhVuc: 'Nhiệt hóa học & Tốc độ phản ứng',
    moTa: 'Đồ thị biến thiên năng lượng theo tiến trình phản ứng, đánh dấu năng lượng hoạt hóa Ea và ΔrH°.',
    suDungTikZJax: true,
    thongSo: [
      { key: 'eChatDau', ten: 'Năng lượng chất đầu R', kieu: 'number', macDinh: 100, donVi: 'kJ/mol', moTa: 'Mức năng lượng chất tham gia (0–1000)', min: 0, max: 1000, step: 10 },
      { key: 'eSanPham', ten: 'Năng lượng sản phẩm P', kieu: 'number', macDinh: 40, donVi: 'kJ/mol', moTa: 'Mức năng lượng sản phẩm (0–1000)', min: 0, max: 1000, step: 10 },
      { key: 'eHoatHoa', ten: 'Đỉnh chuyển tiếp E‡', kieu: 'number', macDinh: 160, donVi: 'kJ/mol', moTa: 'Mức năng lượng đỉnh hoạt hóa (> R và P)', min: 10, max: 1200, step: 10 },
      { key: 'hienXucTac', ten: 'Đường có xúc tác', kieu: 'boolean', macDinh: true, moTa: 'Hiển thị thêm đường cong nét đứt khi có chất xúc tác' },
    ],
    moTaDieuKien: 'Các mức năng lượng thuộc [0, 1200], đỉnh chuyển tiếp E‡ > max(R, P) và R ≠ P.',
    dieuKienHopLe: (p): KetQuaHopLe => {
      const er = num(p.eChatDau, NaN);
      const ep = num(p.eSanPham, NaN);
      const ets = num(p.eHoatHoa, NaN);
      if (![er, ep, ets].every(isFiniteNumber)) {
        return { hopLe: false, loi: 'Các mức năng lượng phải là số hợp lệ.' };
      }
      if (er < 0 || ep < 0 || er > 1000 || ep > 1000 || ets > 1200) {
        return { hopLe: false, loi: 'Giá trị năng lượng phải nằm trong giới hạn hợp lệ [0, 1200].' };
      }
      if (ets <= Math.max(er, ep)) {
        return { hopLe: false, loi: 'Đỉnh năng lượng chuyển tiếp E‡ phải lớn hơn cả chất đầu R và sản phẩm P.' };
      }
      if (er === ep) {
        return { hopLe: false, loi: 'Năng lượng chất đầu R và sản phẩm P phải khác nhau.' };
      }
      return { hopLe: true };
    },
    sinhMaTikZ: (p) => {
      const er = num(p.eChatDau, 100);
      const ep = num(p.eSanPham, 40);
      const ets = num(p.eHoatHoa, 160);
      const hasCat = bool(p.hienXucTac, true);

      const minE = Math.min(er, ep);
      const maxE = ets;
      const span = Math.max(10, maxE - minE);
      const mapY = (e: number) => 0.7 + ((e - minE) / span) * 2.6;

      const yr = mapY(er);
      const yp = mapY(ep);
      const yts = mapY(ets);
      const eCat = Math.max(er, ep) + (ets - Math.max(er, ep)) * 0.55;
      const yCat = mapY(eCat);
      const ea = ets - er;
      const deltaH = ep - er;

      const lines = [
        '\\begin{tikzpicture}',
        '  \\draw[->,thick] (0,0) -- (6.2,0) node[right] {$\\xi$};',
        '  \\draw[->,thick] (0,0) -- (0,3.9) node[above] {$E\\,\\mathrm{(kJ/mol)}$};',
        `  \\draw[very thick] (0.5,${fmt(yr)}) -- (1.4,${fmt(yr)});`,
        `  \\node[above] at (0.95,${fmt(yr)}) {$R\\,(${fmt(er)})$};`,
        `  \\draw[very thick] (4.3,${fmt(yp)}) -- (5.4,${fmt(yp)});`,
        `  \\node[above] at (4.85,${fmt(yp)}) {$P\\,(${fmt(ep)})$};`,
        `  \\draw[blue!75!black,very thick] (1.4,${fmt(yr)}) .. controls (2.2,${fmt(yr)}) and (2.3,${fmt(yts)}) .. (2.9,${fmt(yts)}) .. controls (3.5,${fmt(yts)}) and (3.6,${fmt(yp)}) .. (4.3,${fmt(yp)});`,
      ];

      if (hasCat) {
        lines.push(
          `  \\draw[green!55!black,thick,dashed] (1.4,${fmt(yr)}) .. controls (2.2,${fmt(yr)}) and (2.4,${fmt(yCat)}) .. (2.9,${fmt(yCat)}) .. controls (3.4,${fmt(yCat)}) and (3.6,${fmt(yp)}) .. (4.3,${fmt(yp)});`,
          `  \\node[green!55!black,below] at (2.9,${fmt(yCat - 0.05)}) {$E_a'$};`,
        );
      }

      lines.push(
        `  \\draw[dashed,gray] (1.4,${fmt(yr)}) -- (4.3,${fmt(yr)});`,
        `  \\draw[dashed,gray] (2.9,${fmt(yts)}) -- (2.1,${fmt(yts)});`,
        `  \\draw[<->,red!75!black,thick] (2.2,${fmt(yr)}) -- (2.2,${fmt(yts)}) node[midway,left] {$E_a=${fmt(ea)}$};`,
        `  \\draw[<->,orange!80!black,thick] (4.1,${fmt(yr)}) -- (4.1,${fmt(yp)}) node[midway,right] {$\\Delta_r H^\\circ=${deltaH > 0 ? '+' : ''}${fmt(deltaH)}$};`,
        '\\end{tikzpicture}',
      );
      return lines.join('\n');
    },
  },
];

export function layTatCaMauHinh(extraTemplates: MauHinh[] = []): MauHinh[] {
  const seen = new Set<string>(KHO_MAU_HINH.map((m) => m.ma));
  const out: MauHinh[] = [...KHO_MAU_HINH];
  for (const m of extraTemplates) {
    if (!seen.has(m.ma)) {
      seen.add(m.ma);
      out.push(m);
    }
  }
  for (const [id, tpl] of Object.entries(FIGURE_LIBRARY_REG)) {
    if (!seen.has(id) && (tpl as unknown as { user?: boolean }).user) {
      seen.add(id);
      out.push(buildFigureLibraryMauHinh(tpl));
    }
  }
  return out;
}

export function timMauHinhTheoMa(
  maMau: string | null | undefined,
  extraTemplates: MauHinh[] = [],
): MauHinh | undefined {
  if (!maMau) return undefined;
  return layTatCaMauHinh(extraTemplates).find((m) => m.ma === maMau);
}

export function layDanhSachMauTheoMon(
  mon?: MonHoc,
  extraTemplates: MauHinh[] = [],
): MauHinh[] {
  const all = layTatCaMauHinh(extraTemplates);
  if (!mon) return all;
  return all.filter((m) => m.mon === mon);
}

function cloneParamValue(val: unknown): unknown {
  if (val === null || val === undefined || typeof val !== 'object') return val;
  try {
    return JSON.parse(JSON.stringify(val));
  } catch {
    return val;
  }
}

export function taoThongSoMacDinh(mau: MauHinh): ThongSoGiaTri {
  const result: ThongSoGiaTri = {};
  for (const def of mau.thongSo) {
    result[def.key] = cloneParamValue(def.macDinh);
  }
  return result;
}

export function epKieuThongSo(
  defs: DinhNghiaThongSo[],
  raw: Record<string, unknown> | undefined | null,
): ThongSoGiaTri {
  const out: ThongSoGiaTri = {};
  for (const def of defs) {
    const val = raw?.[def.key];
    if (val === undefined) {
      out[def.key] = cloneParamValue(def.macDinh);
      continue;
    }
    if (def.kieu === 'json') {
      if (val === null) {
        out[def.key] = null;
      } else if (typeof val === 'string') {
        const trimmed = val.trim();
        if (!trimmed) {
          out[def.key] = null;
        } else {
          try {
            out[def.key] = JSON.parse(trimmed);
          } catch {
            out[def.key] = val;
          }
        }
      } else {
        out[def.key] = cloneParamValue(val);
      }
      continue;
    }
    if (val === null) {
      out[def.key] = cloneParamValue(def.macDinh);
      continue;
    }
    if (def.kieu === 'number') {
      const n = typeof val === 'number' ? val : Number(val);
      out[def.key] = Number.isFinite(n) ? n : NaN;
    } else if (def.kieu === 'boolean') {
      if (typeof val === 'boolean') out[def.key] = val;
      else if (val === 'true') out[def.key] = true;
      else if (val === 'false') out[def.key] = false;
      else out[def.key] = def.macDinh;
    } else {
      out[def.key] = String(val);
    }
  }
  return out;
}

export function hopNhatVaKiemTraThongSo(
  maMau: string,
  rawThongSo?: Record<string, unknown> | null,
  extraTemplates: MauHinh[] = [],
): {
  mau?: MauHinh;
  thongSo: ThongSoGiaTri;
  ketQua: KetQuaHopLe;
} {
  const mau = timMauHinhTheoMa(maMau, extraTemplates);
  if (!mau) {
    return {
      thongSo: {},
      ketQua: { hopLe: false, loi: `Không tìm thấy mẫu hình "${maMau}" trong kho mẫu hình.` },
    };
  }
  const legacyFallback = LEGACY_PHYSICS_BY_ID.get(maMau);
  if (legacyFallback && looksLikeLegacyPhysicsParams(maMau, rawThongSo)) {
    const thongSo = epKieuThongSo(legacyFallback.thongSo, rawThongSo);
    const ketQua = legacyFallback.dieuKienHopLe(thongSo);
    return { mau, thongSo, ketQua };
  }

  const libTpl = getFigureLibraryTemplate(maMau);
  if (libTpl) {
    const allowed = libTpl.params || {};
    const rawKeys = Object.keys(rawThongSo || {});
    const unknownKey = rawKeys.find((k) => !(k in allowed));
    if (unknownKey) {
      return {
        mau,
        thongSo: { ...rawThongSo },
        ketQua: {
          hopLe: false,
          loi: `Mẫu "${maMau}" không có tham số "${unknownKey}".`,
        },
      };
    }
    const thongSo = epKieuThongSo(mau.thongSo, rawThongSo);
    const ketQua = mau.dieuKienHopLe(thongSo);
    return { mau, thongSo, ketQua };
  }

  const thongSo = epKieuThongSo(mau.thongSo, rawThongSo);
  const ketQua = mau.dieuKienHopLe(thongSo);
  return { mau, thongSo, ketQua };
}

export function taoMoTaDanhSachMauTheoBaiHoc(lessonId: string): string {
  const ids = figureLibraryForLesson(lessonId);
  if (ids.length === 0) {
    return `- Bài ${lessonId}: KHÔNG có mẫu hình trong kho (bài lý thuyết hoặc không cần hình; nếu thực sự cần hãy để figure = null hoặc chỉ dùng CUSTOM_TIKZ khi bất khả kháng).`;
  }
  const lines = [`- Bài ${lessonId} (các template_id hợp lệ):`];
  for (const id of ids) {
    const tpl = getFigureLibraryTemplate(id);
    if (!tpl) continue;
    const pEntries = Object.entries(tpl.params || {});
    const paramsText =
      pEntries.length === 0
        ? '(không tham số)'
        : pEntries
            .map(([k, spec]) => {
              const parts = [`${k}: mặc định ${JSON.stringify(spec.def)}`];
              if (spec.u) parts.push(`đơn vị: ${spec.u}`);
              if (spec.note) parts.push(spec.note);
              return `${parts.join(', ')}`;
            })
            .join('; ');
    lines.push(`  * ${tpl.id} ("${tpl.name}") -> params: { ${paramsText} }`);
  }
  return lines.join('\n');
}

export function taoMoTaKhoMauChoAI(
  mon: MonHoc,
  extraTemplates: MauHinh[] = [],
  lessonIds?: string[],
): string {
  if (mon === 'Vật lí' && Array.isArray(lessonIds) && lessonIds.length > 0) {
    const cleanLessons = Array.from(
      new Set(lessonIds.map((id) => String(id || '').trim()).filter(Boolean)),
    );
    const blocks = cleanLessons.map((lid) => taoMoTaDanhSachMauTheoBaiHoc(lid));
    const physicsExtra = extraTemplates.filter((m) => m.mon === 'Vật lí');
    if (physicsExtra.length > 0) {
      blocks.push(
        'Mẫu Vật lí tự lưu bổ sung:\n' +
          physicsExtra
            .map(
              (m) =>
                `- Mã mẫu "${m.ma}" | Tên: ${m.ten} | Lĩnh vực: ${m.linhVuc}`,
            )
            .join('\n'),
      );
    }
    return blocks.join('\n');
  }

  const list = layDanhSachMauTheoMon(mon, extraTemplates);
  if (mon === 'Vật lí' && list.length > 35) {
    return list
      .map((m) => {
        const paramsDesc =
          m.thongSo.length === 0
            ? '(không tham số)'
            : m.thongSo
                .map(
                  (t) =>
                    `${t.key} (mặc định ${JSON.stringify(t.macDinh)}${t.donVi ? `, đv ${t.donVi}` : ''})`,
                )
                .join('; ');
        return `- ${m.ma} | ${m.ten} | ${m.linhVuc} | params: ${paramsDesc}`;
      })
      .join('\n');
  }

  return list
    .map((m) => {
      const paramsDesc = m.thongSo
        .map(
          (t) =>
            `${t.key} (${t.kieu}, mặc định: ${JSON.stringify(t.macDinh)}${t.donVi ? `, đơn vị: ${t.donVi}` : ''}): ${t.moTa}`,
        )
        .join('; ');
      return `- Mã mẫu "${m.ma}" | Tên: ${m.ten} | Lĩnh vực: ${m.linhVuc}\n  Thông số: ${paramsDesc}\n  Điều kiện hợp lệ: ${m.moTaDieuKien}`;
    })
    .join('\n');
}

export { FIGURE_LIBRARY_PRELUDE };
