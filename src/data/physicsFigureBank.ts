import type {
  KetQuaHopLe,
  MauHinh,
  ThongSoGiaTri,
} from '../types/exam.ts';

export const VIETNAMESE_DIACRITICS_RE =
  /[ÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚĂĐĨŨƠàáâãèéêìíòóôõùúăđĩũơƯĂẠẢẤẦẨẪẬẮẰẲẴẶẸẺẼẾỀỂỄỆỈỊỌỎỐỒỔỖỘỚỜỞỠỢỤỦỨỪỬỮỰỲỴÝỶỸưăạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵýỷỹ]/;

export const CHUOI_NHAC_DEN_HINH_RE =
  /(hình\s*vẽ|hình\s*bên|như\s*hình|đồ\s*thị|sơ\s*đồ|bảng\s*biến\s*thiên|mạch\s*điện)/i;

export function coChuoiNhacDenHinh(noiDung: string): boolean {
  return CHUOI_NHAC_DEN_HINH_RE.test(String(noiDung || ''));
}

export function coTiengVietCoDau(text: string): boolean {
  return VIETNAMESE_DIACRITICS_RE.test(String(text || ''));
}

function fmtTrim(n: number, digits = 3): string {
  const rounded = Number(n.toFixed(digits));
  return Object.is(rounded, -0) ? '0' : String(rounded);
}

function fmtCoord(n: number, preserveOneDecimal = false): string {
  const rounded = Number(n.toFixed(2));
  const clean = Object.is(rounded, -0) ? 0 : rounded;
  if (preserveOneDecimal && Number.isInteger(clean)) {
    return clean.toFixed(1);
  }
  return String(clean);
}

function parseJsonValue<T>(val: unknown, fallback: T): T {
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return fallback;
    try {
      return JSON.parse(trimmed) as T;
    } catch {
      return fallback;
    }
  }
  if (val === undefined) return fallback;
  return val as T;
}

// ==================== 1. VT_GRAPH ====================

export interface VtGraphParams {
  points: [number, number][];
  shade: [number, number] | null;
  t_unit: string;
  v_unit: string;
}

export function normalizeVtGraphParams(raw: ThongSoGiaTri): VtGraphParams {
  const defaultPts: [number, number][] = [
    [0, 4],
    [4, 12],
    [8, 12],
    [14, 0],
  ];
  const parsedPoints = parseJsonValue<unknown>(raw.points, defaultPts);
  const points: [number, number][] = Array.isArray(parsedPoints)
    ? parsedPoints
        .filter((pt): pt is [unknown, unknown] => Array.isArray(pt) && pt.length >= 2)
        .map(([t, v]) => [Number(t), Number(v)] as [number, number])
    : [];

  let shade: [number, number] | null = null;
  const parsedShade = parseJsonValue<unknown>(raw.shade, [0, 8]);
  if (Array.isArray(parsedShade) && parsedShade.length >= 2) {
    shade = [Number(parsedShade[0]), Number(parsedShade[1])];
  } else if (parsedShade === null) {
    shade = null;
  }

  const t_unit =
    typeof raw.t_unit === 'string' ? raw.t_unit.trim() : 's';
  const v_unit =
    typeof raw.v_unit === 'string' ? raw.v_unit.trim() : 'm/s';

  return { points, shade, t_unit, v_unit };
}

export function validateVtGraphParams(raw: ThongSoGiaTri): KetQuaHopLe {
  const { points, shade, t_unit, v_unit } = normalizeVtGraphParams(raw);
  if (!t_unit || !v_unit) {
    return { hopLe: false, loi: 'Đơn vị t_unit và v_unit không được để trống.' };
  }
  if (coTiengVietCoDau(t_unit) || coTiengVietCoDau(v_unit)) {
    return {
      hopLe: false,
      loi: 'Trong hình đồ thị v-t chỉ dùng ký hiệu và số (không tiếng Việt có dấu).',
    };
  }
  if (!Array.isArray(points) || points.length < 2) {
    return {
      hopLe: false,
      loi: 'Đồ thị v-t cần ít nhất 2 điểm [t, v].',
    };
  }
  for (let i = 0; i < points.length; i++) {
    const [t, v] = points[i];
    if (!Number.isFinite(t) || !Number.isFinite(v)) {
      return { hopLe: false, loi: 'Tọa độ các điểm đồ thị v-t phải là số hữu hạn.' };
    }
    if (t < 0) {
      return { hopLe: false, loi: 'Thời gian t trên đồ thị v-t phải không âm (>= 0).' };
    }
    if (i > 0 && t <= points[i - 1][0]) {
      return {
        hopLe: false,
        loi: 'Các điểm đồ thị v-t phải có thời gian t tăng dần chặt (t_{i} > t_{i-1}).',
      };
    }
  }
  const tMin = points[0][0];
  const tMax = points[points.length - 1][0];
  const vAbsMax = Math.max(...points.map(([, v]) => Math.abs(v)));
  if (tMax <= 0 || vAbsMax <= 0) {
    return { hopLe: false, loi: 'Khoảng thời gian và vận tốc đồ thị phải dương.' };
  }
  if (shade !== null) {
    const [s0, s1] = shade;
    if (!Number.isFinite(s0) || !Number.isFinite(s1) || s0 >= s1) {
      return { hopLe: false, loi: 'Vùng tô bóng shade [t1, t2] cần thỏa mãn t1 < t2.' };
    }
    if (s0 < tMin || s1 > tMax) {
      return {
        hopLe: false,
        loi: `Vùng tô bóng [${s0}, ${s1}] phải nằm trong khoảng thời gian [${tMin}, ${tMax}].`,
      };
    }
  }
  return { hopLe: true };
}

function interpolateYAt(points: [number, number][], targetT: number): number {
  for (let i = 0; i < points.length; i++) {
    if (Math.abs(points[i][0] - targetT) < 1e-9) return points[i][1];
    if (i > 0 && points[i][0] > targetT && points[i - 1][0] < targetT) {
      const [t0, v0] = points[i - 1];
      const [t1, v1] = points[i];
      return v0 + ((v1 - v0) * (targetT - t0)) / (t1 - t0);
    }
  }
  return points[points.length - 1][1];
}

export function sinhTikZVtGraph(raw: ThongSoGiaTri): string {
  const { points, shade, t_unit, v_unit } = normalizeVtGraphParams(raw);
  const safePoints: [number, number][] =
    points.length >= 2
      ? points
      : [
          [0, 4],
          [4, 12],
          [8, 12],
          [14, 0],
        ];

  const tMax = Math.max(...safePoints.map(([t]) => t), 1);
  const vMax = Math.max(...safePoints.map(([, v]) => v), 1);
  const vMin = Math.min(...safePoints.map(([, v]) => v), 0);

  // Axis extent & scale capped at max width 8.5 cm, max height 4.5 cm
  const tMargin = tMax >= 8 ? Math.max(1.2, Math.round(tMax * 0.0857 * 10) / 10) : tMax * 0.15;
  const axisTMax = Number((tMax + tMargin).toFixed(2));
  let tu = Math.min(2.2, 8.36 / axisTMax);
  if (axisTMax * tu > 8.4) tu = 8.36 / axisTMax;
  tu = Number(tu.toFixed(2));
  if (axisTMax * tu > 8.5) {
    tu = Math.floor((8.45 / axisTMax) * 100) / 100;
  }

  const vMargin = vMax >= 10 ? Math.max(2, Math.round(vMax / 6)) : Math.max(0.8, vMax * 0.18);
  const axisVMax = Number((vMax + vMargin).toFixed(2));
  const vNegSpan = vMin < 0 ? Math.abs(vMin) + vMargin * 0.5 : 0;
  const totalVSpan = axisVMax + vNegSpan;
  let vu = Math.min(1.5, 3.64 / totalVSpan);
  if (totalVSpan * vu > 4.2) vu = 3.64 / totalVSpan;
  vu = Number(vu.toFixed(2));
  if (totalVSpan * vu > 4.4) {
    vu = Math.floor((4.35 / totalVSpan) * 100) / 100;
  }

  const ptCoord = (t: number, v: number) => {
    const xExpr = t === 0 ? '0' : `{${fmtTrim(t)}*\\tu}`;
    const yExpr = v === 0 ? '0' : `{${fmtTrim(v)}*\\vu}`;
    return `(${xExpr},${yExpr})`;
  };

  const lines: string[] = [
    '\\begin{tikzpicture}[>=Stealth, font=\\small]',
    `  \\def\\tu{${fmtTrim(tu, 4)}} \\def\\vu{${fmtTrim(vu, 4)}}`,
  ];

  if (shade) {
    const [s0, s1] = shade;
    const vStart = interpolateYAt(safePoints, s0);
    const vEnd = interpolateYAt(safePoints, s1);
    const innerPts = safePoints.filter(([t]) => t > s0 + 1e-9 && t < s1 - 1e-9);
    const polyPts: [number, number][] = [
      [s0, 0],
      [s0, vStart],
      ...innerPts,
      [s1, vEnd],
      [s1, 0],
    ];
    lines.push(
      `  \\fill[blue!10] ${polyPts.map(([t, v]) => ptCoord(t, v)).join(' -- ')} -- cycle;`,
    );
  }

  const vAxisBottomExpr = vMin < 0 ? `{${fmtTrim(-vNegSpan)}*\\vu}` : '-0.2';
  lines.push(
    `  \\draw[->] (-0.2,0) -- ({${fmtTrim(axisTMax)}*\\tu},0) node[right] {$t\\ (\\mathrm{${t_unit}})$};`,
    `  \\draw[->] (0,${vAxisBottomExpr}) -- (0,{${fmtTrim(axisVMax)}*\\vu}) node[above] {$v\\ (\\mathrm{${v_unit}})$};`,
    '  \\node[below left] at (0,0) {$O$};',
  );

  // Dashed guide lines from non-axis vertices to axes
  for (let i = 0; i < safePoints.length; i++) {
    const [t, v] = safePoints[i];
    if (Math.abs(t) < 1e-9 || Math.abs(v) < 1e-9) continue;
    const prevSameY = i > 0 && Math.abs(safePoints[i - 1][1] - v) < 1e-9;
    const hasYOnAxis = safePoints.some(([ptT, ptV]) => Math.abs(ptT) < 1e-9 && Math.abs(ptV - v) < 1e-9);
    if (!prevSameY && !hasYOnAxis) {
      lines.push(`  \\draw[dashed, gray] ${ptCoord(0, v)} -- ${ptCoord(t, v)};`);
    }
    lines.push(`  \\draw[dashed, gray] ${ptCoord(t, 0)} -- ${ptCoord(t, v)};`);
  }

  lines.push(
    `  \\draw[very thick, blue!70!black] ${safePoints.map(([t, v]) => ptCoord(t, v)).join(' -- ')};`,
  );

  const uniqueX: string[] = [];
  const uniqueY: string[] = [];
  for (const [t, v] of safePoints) {
    if (Math.abs(t) > 1e-9) {
      const s = fmtTrim(t);
      if (!uniqueX.includes(s)) uniqueX.push(s);
    }
    if (Math.abs(v) > 1e-9) {
      const s = fmtTrim(v);
      if (!uniqueY.includes(s)) uniqueY.push(s);
    }
  }

  if (uniqueX.length > 0) {
    lines.push(
      `  \\foreach \\x in {${uniqueX.join(',')}} { \\draw ({\\x*\\tu},0.07) -- ({\\x*\\tu},-0.07) node[below] {$\\x$}; }`,
    );
  }
  if (uniqueY.length > 0) {
    lines.push(
      `  \\foreach \\y in {${uniqueY.join(',')}} { \\draw (0.07,{\\y*\\vu}) -- (-0.07,{\\y*\\vu}) node[left] {$\\y$}; }`,
    );
  }

  lines.push('\\end{tikzpicture}');
  return lines.join('\n');
}

// ==================== 2. FREE_FALL ====================

export interface FreeFallParams {
  h_label: string;
  v0_label: string | null;
  show_g: boolean;
}

export function normalizeFreeFallParams(raw: ThongSoGiaTri): FreeFallParams {
  const h_label =
    typeof raw.h_label === 'string' && raw.h_label.trim()
      ? raw.h_label.trim()
      : 'h';
  let v0_label: string | null = 'v_0=0';
  if (raw.v0_label === null) {
    v0_label = null;
  } else if (typeof raw.v0_label === 'string') {
    const t = raw.v0_label.trim();
    v0_label = t && t.toLowerCase() !== 'null' ? t : null;
  }
  const show_g =
    typeof raw.show_g === 'boolean'
      ? raw.show_g
      : raw.show_g === 'false'
        ? false
        : true;
  return { h_label, v0_label, show_g };
}

export function validateFreeFallParams(raw: ThongSoGiaTri): KetQuaHopLe {
  const { h_label, v0_label } = normalizeFreeFallParams(raw);
  if (!h_label) {
    return { hopLe: false, loi: 'Nhãn độ cao h_label không được để trống.' };
  }
  if (coTiengVietCoDau(h_label) || (v0_label && coTiengVietCoDau(v0_label))) {
    return {
      hopLe: false,
      loi: 'Trong hình rơi tự do chỉ dùng ký hiệu và số (không tiếng Việt có dấu).',
    };
  }
  return { hopLe: true };
}

export function sinhTikZFreeFall(raw: ThongSoGiaTri): string {
  const { h_label, v0_label, show_g } = normalizeFreeFallParams(raw);
  const lines = [
    '\\begin{tikzpicture}[>=Stealth, font=\\small]',
    '  \\def\\H{3.4}',
    '  \\fill[pattern=north east lines, pattern color=gray] (-1.2,-0.25) rectangle (1.2,0);',
    '  \\draw[thick] (-1.2,0) -- (1.2,0);',
    '  \\draw[fill=orange!60] (0,{\\H+0.2}) circle (0.2);',
  ];
  if (v0_label) {
    lines.push(`  \\node[right] at (0.35,{\\H+0.2}) {$${v0_label}$};`);
  }
  lines.push(
    `  \\draw[<->] (-0.9,0) -- (-0.9,{\\H+0.2}) node[midway, left] {$${h_label}$};`,
    '  \\draw[dashed, gray] (-0.9,{\\H+0.2}) -- (-0.25,{\\H+0.2});',
  );
  if (show_g) {
    lines.push(
      '  \\draw[->, thick, red!70!black] (0.7,{\\H-0.3}) -- (0.7,{\\H-1.5}) node[midway, right] {$\\vec g$};',
    );
  }
  lines.push('\\end{tikzpicture}');
  return lines.join('\n');
}

// ==================== 3. INCLINE ====================

export interface InclineBall {
  dist: number;
  label: string;
  solid: boolean;
}

export interface InclineDimension {
  from: number;
  to: number;
  label: string;
}

export interface InclineParams {
  angle_deg: number;
  angle_label: string;
  balls: InclineBall[];
  dimension: InclineDimension | null;
  acceleration: 'down' | 'up' | null;
}

export function normalizeInclineParams(raw: ThongSoGiaTri): InclineParams {
  const angle_deg =
    raw.angle_deg !== undefined && raw.angle_deg !== null
      ? Number(raw.angle_deg)
      : 25;
  const angle_label =
    typeof raw.angle_label === 'string' && raw.angle_label.trim()
      ? raw.angle_label.trim()
      : '\\alpha';

  const defaultBalls: InclineBall[] = [
    { dist: 5.0, label: 't=0', solid: true },
    { dist: 3.2, label: 't=2\\ \\mathrm{s}', solid: false },
  ];
  const rawBalls = parseJsonValue<unknown>(raw.balls, defaultBalls);
  const balls: InclineBall[] = Array.isArray(rawBalls)
    ? rawBalls
        .filter((b): b is Record<string, unknown> => Boolean(b) && typeof b === 'object')
        .map((b) => ({
          dist: Number(b.dist),
          label: typeof b.label === 'string' ? b.label.trim() : '',
          solid: b.solid !== false,
        }))
    : [];

  let dimension: InclineDimension | null = {
    from: 5.0,
    to: 3.2,
    label: '1\\ \\mathrm{m}',
  };
  const rawDim = parseJsonValue<unknown>(raw.dimension, dimension);
  if (rawDim === null) {
    dimension = null;
  } else if (rawDim && typeof rawDim === 'object') {
    const d = rawDim as Record<string, unknown>;
    dimension = {
      from: Number(d.from),
      to: Number(d.to),
      label: typeof d.label === 'string' ? d.label.trim() : '',
    };
  } else {
    dimension = null;
  }

  let acceleration: 'down' | 'up' | null = 'down';
  if (raw.acceleration === null || raw.acceleration === 'null' || raw.acceleration === '') {
    acceleration = null;
  } else if (raw.acceleration === 'up') {
    acceleration = 'up';
  } else if (raw.acceleration === 'down' || raw.acceleration === undefined) {
    acceleration = 'down';
  } else {
    acceleration = null;
  }

  return { angle_deg, angle_label, balls, dimension, acceleration };
}

export function validateInclineParams(raw: ThongSoGiaTri): KetQuaHopLe {
  const { angle_deg, angle_label, balls, dimension } = normalizeInclineParams(raw);
  if (!Number.isFinite(angle_deg) || angle_deg < 5 || angle_deg > 60) {
    return {
      hopLe: false,
      loi: 'Góc nghiêng angle_deg của mặt phẳng nghiêng phải nằm trong [5°, 60°].',
    };
  }
  if (coTiengVietCoDau(angle_label)) {
    return { hopLe: false, loi: 'Nhãn góc không được chứa chữ tiếng Việt có dấu.' };
  }
  if (!Array.isArray(balls) || balls.length === 0) {
    return { hopLe: false, loi: 'Mặt phẳng nghiêng cần ít nhất 1 vị trí vật trên dốc.' };
  }
  for (const ball of balls) {
    if (!Number.isFinite(ball.dist) || ball.dist < 0.3 || ball.dist > 6.0) {
      return {
        hopLe: false,
        loi: 'Khoảng cách vị trí vật trên dốc (dist) phải nằm trong đoạn [0.3, 6.0].',
      };
    }
    if (coTiengVietCoDau(ball.label)) {
      return {
        hopLe: false,
        loi: 'Nhãn vị trí vật trên mặt phẳng nghiêng không được dùng chữ tiếng Việt có dấu.',
      };
    }
  }
  if (dimension !== null) {
    if (
      !Number.isFinite(dimension.from) ||
      !Number.isFinite(dimension.to) ||
      dimension.from <= 0 ||
      dimension.to <= 0 ||
      Math.abs(dimension.from - dimension.to) < 1e-6
    ) {
      return {
        hopLe: false,
        loi: 'Kích thước đoạn đường dimension phải có from > 0, to > 0 và from ≠ to.',
      };
    }
    if (!dimension.label || coTiengVietCoDau(dimension.label)) {
      return {
        hopLe: false,
        loi: 'Nhãn kích thước dimension phải khác rỗng và không dùng tiếng Việt có dấu.',
      };
    }
  }
  if (
    raw.acceleration !== undefined &&
    raw.acceleration !== null &&
    raw.acceleration !== 'null' &&
    raw.acceleration !== '' &&
    raw.acceleration !== 'down' &&
    raw.acceleration !== 'up'
  ) {
    return {
      hopLe: false,
      loi: 'Hướng gia tốc acceleration chỉ nhận "down", "up" hoặc null.',
    };
  }
  return { hopLe: true };
}

export function sinhTikZIncline(raw: ThongSoGiaTri): string {
  const { angle_deg, angle_label, balls, dimension, acceleration } =
    normalizeInclineParams(raw);
  const rad = (angle_deg * Math.PI) / 180;
  // Default length L=6 keeps height <= 4.5cm up to ~38 deg; scale L when steeper
  const rawMaxH = 6 * Math.sin(rad);
  const L = rawMaxH > 3.7 ? Number((3.7 / Math.sin(rad)).toFixed(2)) : 6;
  const ratio = L / 6;
  const preserve1 = L === 6;

  const lines: string[] = [
    '\\begin{tikzpicture}[>=Stealth, font=\\small]',
    `  \\def\\ang{${fmtTrim(angle_deg)}} \\def\\L{${fmtTrim(L, 2)}}`,
    '  \\coordinate (O) at (0,0);',
    '  \\coordinate (C) at ({\\L*cos(\\ang)},0);',
    '  \\coordinate (T) at ({\\L*cos(\\ang)},{\\L*sin(\\ang)});',
    '  \\draw[fill=gray!10] (O) -- (C) -- (T) -- cycle;',
    '  \\draw (1.3,0) arc[start angle=0, end angle=\\ang, radius=1.3];',
    `  \\node at ({1.75*cos(\\ang/2)},{1.75*sin(\\ang/2)}) {$${angle_label}$};`,
    '  \\begin{scope}[rotate=\\ang]',
    '    \\draw[thick] (O) -- (T);',
  ];

  for (const ball of balls) {
    const d = fmtCoord(ball.dist * ratio, preserve1);
    if (ball.solid) {
      lines.push(`    \\draw[fill=orange!60] (${d},0.22) circle (0.22);`);
    } else {
      lines.push(`    \\draw[dashed, fill=orange!20] (${d},0.22) circle (0.22);`);
    }
  }

  for (const ball of balls) {
    if (!ball.label) continue;
    const d = fmtCoord(ball.dist * ratio, preserve1);
    lines.push(`    \\node[above] at (${d},0.5) {$${ball.label}$};`);
  }

  if (dimension) {
    const dFrom = fmtCoord(dimension.from * ratio, preserve1);
    const dTo = fmtCoord(dimension.to * ratio, preserve1);
    lines.push(
      `    \\draw[<->] (${dFrom},-0.3) -- (${dTo},-0.3) node[midway, below] {$${dimension.label}$};`,
    );
  }

  if (acceleration === 'down') {
    const aStart = fmtCoord(4.6 * ratio, preserve1);
    const aEnd = fmtCoord(3.6 * ratio, preserve1);
    lines.push(
      `    \\draw[->, thick, red!70!black] (${aStart},1.35) -- (${aEnd},1.35) node[left] {$\\vec a$};`,
    );
  } else if (acceleration === 'up') {
    const aStart = fmtCoord(3.6 * ratio, preserve1);
    const aEnd = fmtCoord(4.6 * ratio, preserve1);
    lines.push(
      `    \\draw[->, thick, red!70!black] (${aStart},1.35) -- (${aEnd},1.35) node[right] {$\\vec a$};`,
    );
  }

  lines.push('  \\end{scope}', '\\end{tikzpicture}');
  return lines.join('\n');
}

// ==================== 4. TWO_VEHICLES ====================

export interface VehicleConfig {
  at: string;
  dir: 'right' | 'left';
  v_label?: string | null;
  a_label?: string | null;
}

export interface TwoVehiclesParams {
  distance_label: string;
  vehicles: VehicleConfig[];
}

export function normalizeTwoVehiclesParams(raw: ThongSoGiaTri): TwoVehiclesParams {
  const distance_label =
    typeof raw.distance_label === 'string' && raw.distance_label.trim()
      ? raw.distance_label.trim()
      : '100\\ \\mathrm{m}';

  const defaultVehicles: VehicleConfig[] = [
    { at: 'A', dir: 'right', v_label: '\\vec v_{01}', a_label: '\\vec a_1' },
    { at: 'B', dir: 'left', v_label: 'v_{02}=0', a_label: '\\vec a_2' },
  ];
  const rawVehicles = parseJsonValue<unknown>(raw.vehicles, defaultVehicles);
  const vehicles: VehicleConfig[] = Array.isArray(rawVehicles)
    ? rawVehicles
        .filter((v): v is Record<string, unknown> => Boolean(v) && typeof v === 'object')
        .map((v, idx) => ({
          at: typeof v.at === 'string' && v.at.trim() ? v.at.trim() : idx === 0 ? 'A' : 'B',
          dir: v.dir === 'left' ? 'left' : 'right',
          v_label:
            v.v_label === null
              ? null
              : typeof v.v_label === 'string'
                ? v.v_label.trim()
                : undefined,
          a_label:
            v.a_label === null
              ? null
              : typeof v.a_label === 'string'
                ? v.a_label.trim()
                : undefined,
        }))
    : defaultVehicles;

  return { distance_label, vehicles };
}

export function validateTwoVehiclesParams(raw: ThongSoGiaTri): KetQuaHopLe {
  const { distance_label, vehicles } = normalizeTwoVehiclesParams(raw);
  if (!distance_label) {
    return { hopLe: false, loi: 'Nhãn khoảng cách distance_label không được để trống.' };
  }
  if (coTiengVietCoDau(distance_label)) {
    return {
      hopLe: false,
      loi: 'Trong hình hai xe chỉ dùng ký hiệu và số (không tiếng Việt có dấu).',
    };
  }
  const numericDist = distance_label.match(/^-?\d+(?:[.,]\d+)?/);
  if (numericDist && Number(numericDist[0].replace(',', '.')) <= 0) {
    return { hopLe: false, loi: 'Khoảng cách giữa hai vị trí phải là số dương.' };
  }
  if (!Array.isArray(vehicles) || vehicles.length !== 2) {
    return { hopLe: false, loi: 'Mẫu two_vehicles cần đúng 2 xe trong mảng vehicles.' };
  }
  for (const v of vehicles) {
    if (!v.at || coTiengVietCoDau(v.at)) {
      return { hopLe: false, loi: 'Tên vị trí (at) phải khác rỗng và không có dấu tiếng Việt.' };
    }
    if (v.v_label && coTiengVietCoDau(v.v_label)) {
      return { hopLe: false, loi: 'Nhãn vận tốc v_label không được chứa tiếng Việt có dấu.' };
    }
    if (v.a_label && coTiengVietCoDau(v.a_label)) {
      return { hopLe: false, loi: 'Nhãn gia tốc a_label không được chứa tiếng Việt có dấu.' };
    }
  }
  return { hopLe: true };
}

export function sinhTikZTwoVehicles(raw: ThongSoGiaTri): string {
  const { distance_label, vehicles } = normalizeTwoVehiclesParams(raw);
  const v0 = vehicles[0] ?? { at: 'A', dir: 'right', v_label: '\\vec v_{01}', a_label: '\\vec a_1' };
  const v1 = vehicles[1] ?? { at: 'B', dir: 'left', v_label: 'v_{02}=0', a_label: '\\vec a_2' };

  const formatForeachLabel = (lbl: string) =>
    lbl.length === 1 && /^[A-Za-z0-9]$/.test(lbl) ? lbl : `{${lbl}}`;

  const lines: string[] = [
    '\\begin{tikzpicture}[>=Stealth, font=\\small]',
    '  \\def\\d{10}',
    '  \\draw[thick] (-1.3,0) -- ({\\d+1.3},0);',
  ];

  // Vehicle 1 at x = 0
  lines.push(
    '  \\draw[fill=blue!15] (-0.8,0.15) rectangle (0.8,0.65);',
    v0.dir === 'right'
      ? '  \\draw[fill=blue!15] (-0.35,0.65) rectangle (0.45,0.95);'
      : '  \\draw[fill=blue!15] (-0.45,0.65) rectangle (0.35,0.95);',
    '  \\draw[fill=white] (-0.45,0.15) circle (0.15) (0.45,0.15) circle (0.15);',
  );
  if (v0.v_label) {
    if (v0.v_label.includes('\\vec')) {
      lines.push(
        v0.dir === 'right'
          ? `  \\draw[->, thick, red!70!black] (0.9,1.25) -- (2.5,1.25) node[midway, above] {$${v0.v_label}$};`
          : `  \\draw[->, thick, red!70!black] (-0.9,1.25) -- (-2.5,1.25) node[midway, above] {$${v0.v_label}$};`,
      );
    } else {
      lines.push(`  \\node[above] at (0,1.0) {$${v0.v_label}$};`);
    }
  }
  if (v0.a_label) {
    lines.push(
      v0.dir === 'right'
        ? `  \\draw[->, thick, green!50!black] (0.9,0.55) -- (2.1,0.55) node[right] {$${v0.a_label}$};`
        : `  \\draw[->, thick, green!50!black] (-0.9,0.55) -- (-2.1,0.55) node[left] {$${v0.a_label}$};`,
    );
  }

  // Vehicle 2 at x = \d
  lines.push(
    '  \\draw[fill=orange!20] ({\\d-0.8},0.15) rectangle ({\\d+0.8},0.65);',
    v1.dir === 'left'
      ? '  \\draw[fill=orange!20] ({\\d-0.45},0.65) rectangle ({\\d+0.35},0.95);'
      : '  \\draw[fill=orange!20] ({\\d-0.35},0.65) rectangle ({\\d+0.45},0.95);',
    '  \\draw[fill=white] ({\\d-0.45},0.15) circle (0.15) ({\\d+0.45},0.15) circle (0.15);',
  );
  if (v1.v_label) {
    if (v1.v_label.includes('\\vec')) {
      lines.push(
        v1.dir === 'left'
          ? `  \\draw[->, thick, red!70!black] ({\\d-0.9},1.25) -- ({\\d-2.5},1.25) node[midway, above] {$${v1.v_label}$};`
          : `  \\draw[->, thick, red!70!black] ({\\d+0.9},1.25) -- ({\\d+2.5},1.25) node[midway, above] {$${v1.v_label}$};`,
      );
    } else {
      lines.push(`  \\node[above] at (\\d,1.0) {$${v1.v_label}$};`);
    }
  }
  if (v1.a_label) {
    lines.push(
      v1.dir === 'left'
        ? `  \\draw[->, thick, green!50!black] ({\\d-0.9},0.55) -- ({\\d-2.1},0.55) node[left] {$${v1.a_label}$};`
        : `  \\draw[->, thick, green!50!black] ({\\d+0.9},0.55) -- ({\\d+2.1},0.55) node[right] {$${v1.a_label}$};`,
    );
  }

  lines.push(
    '  \\draw[->] (-1.3,-1.0) -- ({\\d+1.6},-1.0) node[right] {$x$};',
    `  \\foreach \\x/\\n in {0/{O\\equiv ${v0.at}}, \\d/${formatForeachLabel(v1.at)}} {`,
    '    \\draw[dashed, gray] (\\x,0) -- (\\x,-1.0);',
    '    \\draw (\\x,-0.93) -- (\\x,-1.07) node[below] {$\\n$};',
    '  }',
    `  \\draw[<->] (0,-1.75) -- (\\d,-1.75) node[midway, fill=white, inner sep=2pt] {$${distance_label}$};`,
    '\\end{tikzpicture}',
  );

  return lines.join('\n');
}

// ==================== DATA CONSISTENCY CHECKER (PART A) ====================

function parseVietnameseNumber(raw: string): number {
  return Number(raw.replace(',', '.'));
}

export function kiemTraTinhDongNhatSoLieu(
  noiDung: string,
  maMau: string,
  thongSo: Record<string, unknown>,
): KetQuaHopLe {
  const stem = String(noiDung || '');
  if (!stem.trim()) return { hopLe: true };

  if (maMau === 'incline') {
    const p = normalizeInclineParams(thongSo);
    const angleMatch = stem.match(
      /(?:góc(?:\s+nghiêng)?|nghiêng(?:\s+một\s+góc)?|hợp\s+với\s+phương\s+ngang(?:\s+góc)?)\s*[^.\d]{0,18}(\d+(?:[.,]\d+)?)\s*(?:\^\\circ|\^\{\\circ\}|°|độ)/i,
    );
    if (angleMatch) {
      const promptAngle = parseVietnameseNumber(angleMatch[1]);
      if (Number.isFinite(promptAngle) && Math.abs(promptAngle - p.angle_deg) > 0.05) {
        return {
          hopLe: false,
          loi: `Góc nghiêng trong hình (angle_deg=${p.angle_deg}) chưa khớp góc ${promptAngle}° nêu trong đề bài.`,
        };
      }
    }
  }

  if (maMau === 'two_vehicles') {
    const p = normalizeTwoVehiclesParams(thongSo);
    const distMatch = stem.match(
      /cách\s+nhau\s*\$?\s*(\d+(?:[.,]\d+)?)\s*(?:\\?,\s*|\\\s+)?(?:\\(?:text|mathrm)\{)?(m|km)\b/i,
    );
    if (distMatch) {
      const promptVal = parseVietnameseNumber(distMatch[1]);
      const labelNumMatch = p.distance_label.match(/(\d+(?:[.,]\d+)?)/);
      if (labelNumMatch) {
        const labelVal = parseVietnameseNumber(labelNumMatch[1]);
        if (
          Number.isFinite(promptVal) &&
          Number.isFinite(labelVal) &&
          Math.abs(promptVal - labelVal) > 1e-4
        ) {
          return {
            hopLe: false,
            loi: `Khoảng cách trên hình (${p.distance_label}) chưa khớp số liệu ${distMatch[1]} ${distMatch[2]} trong đề bài.`,
          };
        }
      }
    }
  }

  if (maMau === 'free_fall') {
    const p = normalizeFreeFallParams(thongSo);
    const hPromptMatch = stem.match(
      /độ\s+cao\s*\$?\s*(?:h\s*=\s*)?(\d+(?:[.,]\d+)?)\s*(?:\\?,\s*|\\\s+)?(?:\\(?:text|mathrm)\{)?(m|km)\b/i,
    );
    const hLabelNum = p.h_label.match(/(\d+(?:[.,]\d+)?)/);
    if (hPromptMatch && hLabelNum) {
      const promptH = parseVietnameseNumber(hPromptMatch[1]);
      const labelH = parseVietnameseNumber(hLabelNum[1]);
      if (Number.isFinite(promptH) && Number.isFinite(labelH) && Math.abs(promptH - labelH) > 1e-4) {
        return {
          hopLe: false,
          loi: `Độ cao trên hình (${p.h_label}) chưa khớp độ cao ${hPromptMatch[1]} ${hPromptMatch[2]} trong đề bài.`,
        };
      }
    }
  }

  return { hopLe: true };
}

// ==================== 5. SPRING ====================

export interface SpringParams {
  orientation: 'vertical' | 'horizontal';
  k_label: string;
  m_label: string;
  dl_label: string | null;
  show_Fdh: boolean;
}

export function normalizeSpringParams(raw: ThongSoGiaTri): SpringParams {
  const orientation =
    raw.orientation === 'horizontal' ? 'horizontal' : 'vertical';
  const k_label =
    typeof raw.k_label === 'string' && raw.k_label.trim()
      ? raw.k_label.trim()
      : 'k';
  const m_label =
    typeof raw.m_label === 'string' && raw.m_label.trim()
      ? raw.m_label.trim()
      : 'm';
  let dl_label: string | null = null;
  if (typeof raw.dl_label === 'string' && raw.dl_label.trim() && raw.dl_label.trim().toLowerCase() !== 'null') {
    dl_label = raw.dl_label.trim();
  }
  const show_Fdh =
    typeof raw.show_Fdh === 'boolean' ? raw.show_Fdh : raw.show_Fdh !== 'false';
  return { orientation, k_label, m_label, dl_label, show_Fdh };
}

export function validateSpringParams(raw: ThongSoGiaTri): KetQuaHopLe {
  const p = normalizeSpringParams(raw);
  if (
    coTiengVietCoDau(p.k_label) ||
    coTiengVietCoDau(p.m_label) ||
    (p.dl_label && coTiengVietCoDau(p.dl_label))
  ) {
    return {
      hopLe: false,
      loi: 'Nhãn trên hình lò xo chỉ dùng ký hiệu và số (không tiếng Việt có dấu).',
    };
  }
  return { hopLe: true };
}

export function sinhTikZSpring(raw: ThongSoGiaTri): string {
  const { orientation, k_label, m_label, dl_label, show_Fdh } =
    normalizeSpringParams(raw);
  if (orientation === 'horizontal') {
    const lines = [
      '\\begin{tikzpicture}[>=Stealth, font=\\small]',
      '  \\fill[pattern=north east lines] (-0.25,0) rectangle (0,1.6);',
      '  \\draw[thick] (0,0) -- (0,1.6);',
      '  \\draw[thick] (-0.2,0) -- (5.5,0);',
      '  \\draw[thick] (0,0.65) -- (0.45,0.65) -- (0.65,0.95) -- (0.95,0.35) -- (1.25,0.95) -- (1.55,0.35) -- (1.85,0.95) -- (2.15,0.35) -- (2.35,0.65) -- (2.8,0.65);',
      `  \\node[above] at (1.4,1.0) {$${k_label}$};`,
      `  \\draw[fill=blue!18, thick] (2.8,0.05) rectangle (3.9,1.2);`,
      `  \\node at (3.35,0.62) {$${m_label}$};`,
    ];
    if (show_Fdh) {
      lines.push(
        '  \\draw[->, very thick, red!70!black] (2.8,0.65) -- (1.9,0.65) node[above] {$\\vec{F}_{dh}$};',
      );
    }
    if (dl_label) {
      lines.push(
        `  \\draw[<->, dashed, blue!70!black] (2.3,-0.4) -- (3.35,-0.4) node[midway, below] {$${dl_label}$};`,
      );
    }
    lines.push('\\end{tikzpicture}');
    return lines.join('\n');
  }

  const lines = [
    '\\begin{tikzpicture}[>=Stealth, font=\\small]',
    '  \\fill[pattern=north east lines] (-1.0,4.0) rectangle (1.0,4.25);',
    '  \\draw[thick] (-1.0,4.0) -- (1.0,4.0);',
    '  \\draw[thick] (0,4.0) -- (0,3.6) -- (0.28,3.4) -- (-0.28,3.1) -- (0.28,2.8) -- (-0.28,2.5) -- (0.28,2.2) -- (-0.28,1.9) -- (0,1.75) -- (0,1.35);',
    `  \\node[right] at (0.35,2.75) {$${k_label}$};`,
    '  \\draw[fill=blue!18, thick] (-0.55,0.45) rectangle (0.55,1.35);',
    `  \\node at (0,0.9) {$${m_label}$};`,
  ];
  if (show_Fdh) {
    lines.push(
      '  \\draw[->, very thick, red!70!black] (0,1.35) -- (0,2.25) node[left] {$\\vec{F}_{dh}$};',
      '  \\draw[->, very thick, green!50!black] (0,0.45) -- (0,-0.35) node[right] {$\\vec{P}$};',
    );
  }
  if (dl_label) {
    lines.push(
      `  \\draw[<->, dashed, blue!70!black] (-1.1,2.0) -- (-1.1,0.9) node[midway, left] {$${dl_label}$};`,
    );
  }
  lines.push('\\end{tikzpicture}');
  return lines.join('\n');
}

// ==================== 6. CAPACITOR ====================

export interface CapacitorParams {
  mode: 'single' | 'series' | 'parallel';
  C_label: string;
  U_label: string;
  d_label: string | null;
}

export function normalizeCapacitorParams(raw: ThongSoGiaTri): CapacitorParams {
  const mode =
    raw.mode === 'series' || raw.mode === 'parallel' ? raw.mode : 'single';
  const C_label =
    typeof raw.C_label === 'string' && raw.C_label.trim()
      ? raw.C_label.trim()
      : 'C';
  const U_label =
    typeof raw.U_label === 'string' && raw.U_label.trim()
      ? raw.U_label.trim()
      : 'U';
  let d_label: string | null = null;
  if (typeof raw.d_label === 'string' && raw.d_label.trim() && raw.d_label.trim().toLowerCase() !== 'null') {
    d_label = raw.d_label.trim();
  }
  return { mode, C_label, U_label, d_label };
}

export function validateCapacitorParams(raw: ThongSoGiaTri): KetQuaHopLe {
  const p = normalizeCapacitorParams(raw);
  if (
    coTiengVietCoDau(p.C_label) ||
    coTiengVietCoDau(p.U_label) ||
    (p.d_label && coTiengVietCoDau(p.d_label))
  ) {
    return {
      hopLe: false,
      loi: 'Nhãn trên sơ đồ tụ điện chỉ dùng ký hiệu và số (không tiếng Việt có dấu).',
    };
  }
  return { hopLe: true };
}

export function sinhTikZCapacitor(raw: ThongSoGiaTri): string {
  const { mode, C_label, U_label, d_label } = normalizeCapacitorParams(raw);
  if (mode === 'series') {
    return [
      '\\begin{tikzpicture}[>=Stealth, font=\\small]',
      '  \\draw[thick] (0,0.8) -- (1.2,0.8);',
      '  \\draw[very thick] (1.2,0.35) -- (1.2,1.25);',
      '  \\draw[very thick] (1.45,0.35) -- (1.45,1.25);',
      '  \\node[above] at (1.32,1.3) {$C_1$};',
      '  \\draw[thick] (1.45,0.8) -- (2.9,0.8);',
      '  \\draw[very thick] (2.9,0.35) -- (2.9,1.25);',
      '  \\draw[very thick] (3.15,0.35) -- (3.15,1.25);',
      '  \\node[above] at (3.02,1.3) {$C_2$};',
      '  \\draw[thick] (3.15,0.8) -- (4.4,0.8);',
      '  \\fill (0,0.8) circle (1.6pt) node[left] {$A$};',
      '  \\fill (4.4,0.8) circle (1.6pt) node[right] {$B$};',
      `  \\draw[<->, blue!70!black] (0,0) -- (4.4,0) node[midway, below] {$${U_label}$};`,
      '\\end{tikzpicture}',
    ].join('\n');
  }
  if (mode === 'parallel') {
    return [
      '\\begin{tikzpicture}[>=Stealth, font=\\small]',
      '  \\draw[thick] (0,1.0) -- (1.0,1.0) -- (1.0,1.7) -- (1.9,1.7);',
      '  \\draw[very thick] (1.9,1.35) -- (1.9,2.05) (2.15,1.35) -- (2.15,2.05);',
      '  \\node[above] at (2.02,2.05) {$C_1$};',
      '  \\draw[thick] (2.15,1.7) -- (3.1,1.7) -- (3.1,1.0) -- (4.1,1.0);',
      '  \\draw[thick] (1.0,1.0) -- (1.0,0.3) -- (1.9,0.3);',
      '  \\draw[very thick] (1.9,-0.05) -- (1.9,0.65) (2.15,-0.05) -- (2.15,0.65);',
      '  \\node[below] at (2.02,-0.1) {$C_2$};',
      '  \\draw[thick] (2.15,0.3) -- (3.1,0.3) -- (3.1,1.0);',
      '  \\fill (0,1.0) circle (1.6pt) node[left] {$A$};',
      '  \\fill (4.1,1.0) circle (1.6pt) node[right] {$B$};',
      `  \\node[above] at (3.65,1.05) {$${U_label}$};`,
      '\\end{tikzpicture}',
    ].join('\n');
  }

  const lines = [
    '\\begin{tikzpicture}[>=Stealth, font=\\small]',
    '  \\draw[thick] (0,1.1) -- (1.5,1.1);',
    '  \\draw[very thick, blue!70!black] (1.5,0.35) -- (1.5,1.85);',
    '  \\draw[very thick, red!70!black] (2.4,0.35) -- (2.4,1.85);',
    '  \\draw[thick] (2.4,1.1) -- (3.9,1.1);',
    '  \\node[above] at (1.5,1.9) {$+$};',
    '  \\node[above] at (2.4,1.9) {$-$};',
    `  \\node[above] at (1.95,2.0) {$${C_label}$};`,
    '  \\fill (0,1.1) circle (1.6pt) node[left] {$A$};',
    '  \\fill (3.9,1.1) circle (1.6pt) node[right] {$B$};',
    `  \\draw[<->, gray!80!black] (0,-0.25) -- (3.9,-0.25) node[midway, below] {$${U_label}$};`,
  ];
  if (d_label) {
    lines.push(
      `  \\draw[<->, dashed] (1.5,0.15) -- (2.4,0.15) node[midway, below] {$${d_label}$};`,
    );
  }
  lines.push('\\end{tikzpicture}');
  return lines.join('\n');
}

// ==================== 7. GAS_GRAPH ====================

export interface GasGraphParams {
  axes: 'pV' | 'VT' | 'pT';
  process: 'isothermal' | 'isobaric' | 'isochoric' | 'cycle';
  p1_label: string;
  p2_label: string;
  v1_label: string;
  v2_label: string;
}

export function normalizeGasGraphParams(raw: ThongSoGiaTri): GasGraphParams {
  const axes =
    raw.axes === 'VT' || raw.axes === 'pT' ? raw.axes : 'pV';
  const process =
    raw.process === 'isobaric' ||
    raw.process === 'isochoric' ||
    raw.process === 'cycle'
      ? raw.process
      : 'isothermal';
  const p1_label =
    typeof raw.p1_label === 'string' && raw.p1_label.trim()
      ? raw.p1_label.trim()
      : 'p_1';
  const p2_label =
    typeof raw.p2_label === 'string' && raw.p2_label.trim()
      ? raw.p2_label.trim()
      : 'p_2';
  const v1_label =
    typeof raw.v1_label === 'string' && raw.v1_label.trim()
      ? raw.v1_label.trim()
      : 'V_1';
  const v2_label =
    typeof raw.v2_label === 'string' && raw.v2_label.trim()
      ? raw.v2_label.trim()
      : 'V_2';
  return { axes, process, p1_label, p2_label, v1_label, v2_label };
}

export function validateGasGraphParams(raw: ThongSoGiaTri): KetQuaHopLe {
  const p = normalizeGasGraphParams(raw);
  if (
    coTiengVietCoDau(p.p1_label) ||
    coTiengVietCoDau(p.p2_label) ||
    coTiengVietCoDau(p.v1_label) ||
    coTiengVietCoDau(p.v2_label)
  ) {
    return {
      hopLe: false,
      loi: 'Nhãn trên đồ thị khí lí tưởng chỉ dùng ký hiệu và số (không tiếng Việt có dấu).',
    };
  }
  return { hopLe: true };
}

export function sinhTikZGasGraph(raw: ThongSoGiaTri): string {
  const { axes, process, p1_label, p2_label, v1_label, v2_label } =
    normalizeGasGraphParams(raw);
  const xAxis = axes === 'pV' ? 'V' : 'T';
  const yAxis = axes === 'VT' ? 'V' : 'p';

  const lines = [
    '\\begin{tikzpicture}[>=Stealth, font=\\small]',
    `  \\draw[->] (-0.2,0) -- (4.8,0) node[right] {$${xAxis}$};`,
    `  \\draw[->] (0,-0.2) -- (0,3.6) node[above] {$${yAxis}$};`,
    '  \\node[below left] at (0,0) {$O$};',
  ];

  if (process === 'isothermal' && axes === 'pV') {
    lines.push(
      '  \\draw[very thick, blue!70!black, domain=0.9:3.8, samples=50] plot (\\x, {3.0/\\x});',
      '  \\draw[dashed, gray] (1.0,0) -- (1.0,3.0) -- (0,3.0);',
      '  \\draw[dashed, gray] (3.0,0) -- (3.0,1.0) -- (0,1.0);',
      '  \\fill[blue!70!black] (1.0,3.0) circle (2pt) node[above right] {$(1)$};',
      '  \\fill[blue!70!black] (3.0,1.0) circle (2pt) node[above right] {$(2)$};',
      `  \\node[below] at (1.0,0) {$${v1_label}$}; \\node[below] at (3.0,0) {$${v2_label}$};`,
      `  \\node[left] at (0,3.0) {$${p1_label}$}; \\node[left] at (0,1.0) {$${p2_label}$};`,
    );
  } else if (process === 'isobaric') {
    lines.push(
      '  \\draw[very thick, red!70!black, ->] (1.2,2.2) -- (3.6,2.2);',
      '  \\draw[dashed, gray] (1.2,0) -- (1.2,2.2) -- (0,2.2);',
      '  \\draw[dashed, gray] (3.6,0) -- (3.6,2.2);',
      '  \\fill[red!70!black] (1.2,2.2) circle (2pt) node[above] {$(1)$};',
      '  \\fill[red!70!black] (3.6,2.2) circle (2pt) node[above] {$(2)$};',
      `  \\node[below] at (1.2,0) {$${v1_label}$}; \\node[below] at (3.6,0) {$${v2_label}$};`,
      `  \\node[left] at (0,2.2) {$${p1_label}$};`,
    );
  } else if (process === 'isochoric') {
    lines.push(
      '  \\draw[very thick, green!50!black, ->] (2.2,1.1) -- (2.2,2.8);',
      '  \\draw[dashed, gray] (2.2,0) -- (2.2,1.1) -- (0,1.1);',
      '  \\draw[dashed, gray] (2.2,2.8) -- (0,2.8);',
      '  \\fill[green!50!black] (2.2,1.1) circle (2pt) node[right] {$(1)$};',
      '  \\fill[green!50!black] (2.2,2.8) circle (2pt) node[right] {$(2)$};',
      `  \\node[below] at (2.2,0) {$${v1_label}$};`,
      `  \\node[left] at (0,1.1) {$${p1_label}$}; \\node[left] at (0,2.8) {$${p2_label}$};`,
    );
  } else {
    lines.push(
      '  \\draw[very thick, blue!70!black, ->] (1.1,2.7) -- (3.4,2.7);',
      '  \\draw[very thick, blue!70!black, ->] (3.4,2.7) -- (3.4,1.1);',
      '  \\draw[very thick, blue!70!black, ->] (3.4,1.1) -- (1.1,1.1);',
      '  \\draw[very thick, blue!70!black, ->] (1.1,1.1) -- (1.1,2.7);',
      '  \\node[above left] at (1.1,2.7) {$(1)$};',
      '  \\node[above right] at (3.4,2.7) {$(2)$};',
      '  \\node[below right] at (3.4,1.1) {$(3)$};',
      '  \\node[below left] at (1.1,1.1) {$(4)$};',
      `  \\node[below] at (1.1,0) {$${v1_label}$}; \\node[below] at (3.4,0) {$${v2_label}$};`,
      `  \\node[left] at (0,2.7) {$${p1_label}$}; \\node[left] at (0,1.1) {$${p2_label}$};`,
    );
  }
  lines.push('\\end{tikzpicture}');
  return lines.join('\n');
}

// ==================== 8. GAS_MODEL ====================

export interface GasModelParams {
  p_label: string;
  v_label: string;
  t_label: string;
}

export function normalizeGasModelParams(raw: ThongSoGiaTri): GasModelParams {
  const p_label =
    typeof raw.p_label === 'string' && raw.p_label.trim()
      ? raw.p_label.trim()
      : 'p';
  const v_label =
    typeof raw.v_label === 'string' && raw.v_label.trim()
      ? raw.v_label.trim()
      : 'V';
  const t_label =
    typeof raw.t_label === 'string' && raw.t_label.trim()
      ? raw.t_label.trim()
      : 'T';
  return { p_label, v_label, t_label };
}

export function validateGasModelParams(raw: ThongSoGiaTri): KetQuaHopLe {
  const p = normalizeGasModelParams(raw);
  if (
    coTiengVietCoDau(p.p_label) ||
    coTiengVietCoDau(p.v_label) ||
    coTiengVietCoDau(p.t_label)
  ) {
    return {
      hopLe: false,
      loi: 'Nhãn mô hình chất khí chỉ dùng ký hiệu và số (không tiếng Việt có dấu).',
    };
  }
  return { hopLe: true };
}

export function sinhTikZGasModel(raw: ThongSoGiaTri): string {
  const { p_label, v_label, t_label } = normalizeGasModelParams(raw);
  return [
    '\\begin{tikzpicture}[>=Stealth, font=\\small]',
    '  \\draw[very thick] (0,3.2) -- (0,0) -- (3.0,0) -- (3.0,3.2);',
    '  \\fill[gray!35] (0.06,2.15) rectangle (2.94,2.45);',
    '  \\draw[thick] (0.06,2.15) rectangle (2.94,2.45);',
    '  \\draw[very thick] (1.5,2.45) -- (1.5,3.4);',
    '  \\fill[blue!70!black] (0.6,0.5) circle (2pt) (1.2,1.1) circle (2pt) (2.1,0.7) circle (2pt) (2.3,1.6) circle (2pt) (0.8,1.7) circle (2pt);',
    '  \\draw[->, blue!70!black] (0.6,0.5) -- (1.0,0.8);',
    '  \\draw[->, blue!70!black] (2.1,0.7) -- (1.7,1.0);',
    '  \\draw[->, blue!70!black] (1.2,1.1) -- (1.5,1.5);',
    '  \\draw[->, blue!70!black] (2.3,1.6) -- (2.6,1.3);',
    `  \\node[right] at (3.2,2.3) {$${p_label}$};`,
    `  \\node[right] at (3.2,1.4) {$${v_label}$};`,
    `  \\node[right] at (3.2,0.6) {$${t_label}$};`,
    '\\end{tikzpicture}',
  ].join('\n');
}

// ==================== TEMPLATE DEFINITIONS ====================

export const PHYSICS_MECHANICS_TEMPLATES: MauHinh[] = [
  {
    ma: 'vt_graph',
    ten: 'Đồ thị vận tốc - thời gian (v-t)',
    mon: 'Vật lí',
    linhVuc: 'Động học',
    moTa: 'Vẽ đồ thị vận tốc v(t) gấp khúc qua mảng điểm, tùy chọn tô vùng diện tích (quãng đường) và tự co giãn tỉ lệ.',
    suDungTikZJax: true,
    tikzLibraries: 'arrows.meta,calc,patterns',
    thongSo: [
      {
        key: 'points',
        ten: 'Các đỉnh đồ thị [[t,v], ...]',
        kieu: 'json',
        macDinh: [
          [0, 4],
          [4, 12],
          [8, 12],
          [14, 0],
        ],
        moTa: 'Mảng JSON các điểm [t, v] với t tăng dần chặt (t >= 0)',
      },
      {
        key: 'shade',
        ten: 'Vùng tô màu diện tích [t1, t2] hoặc null',
        kieu: 'json',
        macDinh: [0, 8],
        moTa: 'Khoảng thời gian tô diện tích dưới đồ thị, đặt null nếu không tô',
      },
      {
        key: 't_unit',
        ten: 'Đơn vị thời gian t_unit',
        kieu: 'string',
        macDinh: 's',
        moTa: 'Đơn vị trục hoành (vd: s, h)',
      },
      {
        key: 'v_unit',
        ten: 'Đơn vị vận tốc v_unit',
        kieu: 'string',
        macDinh: 'm/s',
        moTa: 'Đơn vị trục tung (vd: m/s, km/h)',
      },
    ],
    moTaDieuKien:
      'Ít nhất 2 điểm [t, v], t không âm và tăng dần chặt; shade là [t1, t2] nằm trong [tMin, tMax] hoặc null; không dùng tiếng Việt có dấu.',
    dieuKienHopLe: validateVtGraphParams,
    sinhMaTikZ: sinhTikZVtGraph,
  },
  {
    ma: 'free_fall',
    ten: 'Sự rơi tự do từ độ cao h',
    mon: 'Vật lí',
    linhVuc: 'Động học',
    moTa: 'Minh họa vật rơi tự do từ độ cao h xuống mặt đất gạch chéo, kèm vận tốc đầu và vectơ gia tốc trọng trường g.',
    suDungTikZJax: true,
    tikzLibraries: 'arrows.meta,calc,patterns',
    thongSo: [
      {
        key: 'h_label',
        ten: 'Nhãn độ cao (h_label)',
        kieu: 'string',
        macDinh: 'h',
        moTa: 'Biểu thức hoặc giá trị độ cao (vd: h, 45\\ \\mathrm{m})',
      },
      {
        key: 'v0_label',
        ten: 'Nhãn vận tốc đầu (v0_label)',
        kieu: 'json',
        macDinh: 'v_0=0',
        moTa: 'Chuỗi LaTeX (vd: "v_0=0") hoặc null nếu ẩn nhãn',
      },
      {
        key: 'show_g',
        ten: 'Hiển thị vectơ gia tốc trọng trường g',
        kieu: 'boolean',
        macDinh: true,
        moTa: 'Bật để vẽ mũi tên đỏ hướng xuống ghi chữ g',
      },
    ],
    moTaDieuKien: 'Nhãn độ cao h_label khác rỗng và không dùng chữ tiếng Việt có dấu.',
    dieuKienHopLe: validateFreeFallParams,
    sinhMaTikZ: sinhTikZFreeFall,
  },
  {
    ma: 'incline',
    ten: 'Vật chuyển động trên mặt phẳng nghiêng',
    mon: 'Vật lí',
    linhVuc: 'Động học & Động lực học',
    moTa: 'Mặt phẳng nghiêng góc 5–60°, biểu diễn vị trí vật tại các thời điểm, đoạn đường đo và vectơ gia tốc.',
    suDungTikZJax: true,
    tikzLibraries: 'arrows.meta,calc,patterns',
    thongSo: [
      {
        key: 'angle_deg',
        ten: 'Góc nghiêng (angle_deg)',
        kieu: 'number',
        macDinh: 25,
        donVi: '°',
        moTa: 'Góc nghiêng mặt phẳng (5 đến 60 độ)',
        min: 5,
        max: 60,
        step: 1,
      },
      {
        key: 'balls',
        ten: 'Các vị trí vật trên dốc (balls)',
        kieu: 'json',
        macDinh: [
          { dist: 5.0, label: 't=0', solid: true },
          { dist: 3.2, label: 't=2\\ \\mathrm{s}', solid: false },
        ],
        moTa: 'Mảng JSON [{dist, label, solid}] với dist trong [0.3, 6.0]',
      },
      {
        key: 'dimension',
        ten: 'Đoạn đo khoảng cách (dimension)',
        kieu: 'json',
        macDinh: { from: 5.0, to: 3.2, label: '1\\ \\mathrm{m}' },
        moTa: 'Đối tượng {from, to, label} hoặc null',
      },
      {
        key: 'acceleration',
        ten: 'Chiều vectơ gia tốc (acceleration)',
        kieu: 'json',
        macDinh: 'down',
        moTa: '"down", "up", hoặc null',
      },
    ],
    moTaDieuKien:
      'Góc nghiêng 5° <= angle_deg <= 60°; vị trí dist thuộc [0.3, 6.0]; không chứa tiếng Việt có dấu.',
    dieuKienHopLe: validateInclineParams,
    sinhMaTikZ: sinhTikZIncline,
  },
  {
    ma: 'two_vehicles',
    ten: 'Hai xe chuyển động trên đường thẳng',
    mon: 'Vật lí',
    linhVuc: 'Động học',
    moTa: 'Sơ đồ hai xe tại hai vị trí A, B trên trục tọa độ Ox, kèm hướng vận tốc, gia tốc và khoảng cách ban đầu.',
    suDungTikZJax: true,
    tikzLibraries: 'arrows.meta,calc,patterns',
    thongSo: [
      {
        key: 'distance_label',
        ten: 'Khoảng cách AB (distance_label)',
        kieu: 'string',
        macDinh: '100\\ \\mathrm{m}',
        moTa: 'Khoảng cách giữa hai xe (vd: 100\\ \\mathrm{m})',
      },
      {
        key: 'vehicles',
        ten: 'Thông tin 2 xe (vehicles)',
        kieu: 'json',
        macDinh: [
          { at: 'A', dir: 'right', v_label: '\\vec v_{01}', a_label: '\\vec a_1' },
          { at: 'B', dir: 'left', v_label: 'v_{02}=0', a_label: '\\vec a_2' },
        ],
        moTa: 'Mảng JSON đúng 2 phần tử {at, dir ("right"|"left"), v_label, a_label}',
      },
    ],
    moTaDieuKien:
      'Cần đúng 2 xe với tên vị trí khác rỗng, distance_label dương/khác rỗng và không dùng tiếng Việt có dấu.',
    dieuKienHopLe: validateTwoVehiclesParams,
    sinhMaTikZ: sinhTikZTwoVehicles,
  },
  {
    ma: 'spring',
    ten: 'Con lắc lò xo / Biến dạng lò xo',
    mon: 'Vật lí',
    linhVuc: 'Cơ học & Dao động',
    moTa: 'Minh họa lò xo treo thẳng đứng hoặc nằm ngang gắn vật nặng m, lực đàn hồi và độ biến dạng.',
    suDungTikZJax: true,
    tikzLibraries: 'arrows.meta,patterns',
    thongSo: [
      { key: 'orientation', ten: 'Phương bố trí', kieu: 'string', macDinh: 'vertical', moTa: '"vertical" hoặc "horizontal"' },
      { key: 'k_label', ten: 'Nhãn độ cứng k', kieu: 'string', macDinh: 'k', moTa: 'Ví dụ: k=100\\ \\mathrm{N/m}' },
      { key: 'm_label', ten: 'Nhãn khối lượng m', kieu: 'string', macDinh: 'm', moTa: 'Ví dụ: m=0{,}2\\ \\mathrm{kg}' },
      { key: 'dl_label', ten: 'Độ biến dạng Δl', kieu: 'string', macDinh: '', moTa: 'Ví dụ: \\Delta l=2\\ \\mathrm{cm} (để trống nếu không cần)' },
      { key: 'show_Fdh', ten: 'Hiển thị vectơ lực đàn hồi', kieu: 'boolean', macDinh: true, moTa: 'Hiện mũi tên lực đàn hồi' },
    ],
    moTaDieuKien: 'Nhãn không chứa tiếng Việt có dấu.',
    dieuKienHopLe: validateSpringParams,
    sinhMaTikZ: sinhTikZSpring,
  },
  {
    ma: 'capacitor',
    ten: 'Tụ điện / Mạch ghép tụ điện',
    mon: 'Vật lí',
    linhVuc: 'Điện trường',
    moTa: 'Minh họa tụ điện phẳng hoặc mạch ghép hai tụ nối tiếp / song song.',
    suDungTikZJax: true,
    tikzLibraries: 'arrows.meta',
    thongSo: [
      { key: 'mode', ten: 'Kiểu tụ điện', kieu: 'string', macDinh: 'single', moTa: '"single", "series", hoặc "parallel"' },
      { key: 'C_label', ten: 'Nhãn điện dung C', kieu: 'string', macDinh: 'C', moTa: 'Ví dụ: C=10\\ \\mu\\mathrm{F}' },
      { key: 'U_label', ten: 'Nhãn hiệu điện thế U', kieu: 'string', macDinh: 'U', moTa: 'Ví dụ: U=12\\ \\mathrm{V}' },
      { key: 'd_label', ten: 'Khoảng cách hai bản d', kieu: 'string', macDinh: '', moTa: 'Ví dụ: d=2\\ \\mathrm{mm}' },
    ],
    moTaDieuKien: 'Nhãn không chứa tiếng Việt có dấu.',
    dieuKienHopLe: validateCapacitorParams,
    sinhMaTikZ: sinhTikZCapacitor,
  },
  {
    ma: 'gas_graph',
    ten: 'Đồ thị đẳng quá trình / chu trình khí lí tưởng',
    mon: 'Vật lí',
    linhVuc: 'Khí lí tưởng',
    moTa: 'Đồ thị biến đổi trạng thái khí lí tưởng trên hệ trục (p,V), (V,T) hoặc (p,T).',
    suDungTikZJax: true,
    tikzLibraries: 'arrows.meta',
    thongSo: [
      { key: 'axes', ten: 'Hệ trục tọa độ', kieu: 'string', macDinh: 'pV', moTa: '"pV", "VT", hoặc "pT"' },
      { key: 'process', ten: 'Quá trình', kieu: 'string', macDinh: 'isothermal', moTa: '"isothermal", "isobaric", "isochoric", hoặc "cycle"' },
      { key: 'p1_label', ten: 'Nhãn trạng thái 1 (trục tung)', kieu: 'string', macDinh: 'p_1', moTa: 'Ví dụ: 2\\ \\mathrm{atm}' },
      { key: 'p2_label', ten: 'Nhãn trạng thái 2 (trục tung)', kieu: 'string', macDinh: 'p_2', moTa: 'Ví dụ: 1\\ \\mathrm{atm}' },
      { key: 'v1_label', ten: 'Nhãn trạng thái 1 (trục hoành)', kieu: 'string', macDinh: 'V_1', moTa: 'Ví dụ: 3\\ \\mathrm{l}' },
      { key: 'v2_label', ten: 'Nhãn trạng thái 2 (trục hoành)', kieu: 'string', macDinh: 'V_2', moTa: 'Ví dụ: 6\\ \\mathrm{l}' },
    ],
    moTaDieuKien: 'Nhãn không chứa tiếng Việt có dấu.',
    dieuKienHopLe: validateGasGraphParams,
    sinhMaTikZ: sinhTikZGasGraph,
  },
  {
    ma: 'gas_model',
    ten: 'Mô hình xi-lanh pít-tông & phân tử chất khí',
    mon: 'Vật lí',
    linhVuc: 'Vật lí nhiệt & Khí lí tưởng',
    moTa: 'Xi-lanh chứa chất khí có pít-tông và các phân tử chuyển động hỗn loạn đặc trưng bởi p, V, T.',
    suDungTikZJax: true,
    tikzLibraries: 'arrows.meta',
    thongSo: [
      { key: 'p_label', ten: 'Nhãn áp suất p', kieu: 'string', macDinh: 'p', moTa: 'Ví dụ: p_1=10^5\\ \\mathrm{Pa}' },
      { key: 'v_label', ten: 'Nhãn thể tích V', kieu: 'string', macDinh: 'V', moTa: 'Ví dụ: V_1=2\\ \\mathrm{l}' },
      { key: 't_label', ten: 'Nhãn nhiệt độ T', kieu: 'string', macDinh: 'T', moTa: 'Ví dụ: T_1=300\\ \\mathrm{K}' },
    ],
    moTaDieuKien: 'Nhãn không chứa tiếng Việt có dấu.',
    dieuKienHopLe: validateGasModelParams,
    sinhMaTikZ: sinhTikZGasModel,
  },
];

