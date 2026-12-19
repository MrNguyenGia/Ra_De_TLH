import { evaluate } from 'mathjs';
import type { CauHoi } from '../types/exam.ts';

const TRIVIAL_ASSIGN_RE = /^\s*[a-zA-Z_][a-zA-Z0-9_]*\s*=\s*-?\d+(?:[.,]\d+)?\s*$/;

export function isTrivialAssignment(eq: string): boolean {
  return TRIVIAL_ASSIGN_RE.test(eq || '');
}

export function isCheckableEquation(eq: string): boolean {
  if (!eq || isTrivialAssignment(eq)) return false;
  const sides = eq.split('=');
  if (sides.length !== 2) return false;
  const s = eq.replace(/\s+/g, '');
  if (!/[+\-*/^]/.test(s)) return false;
  return true;
}

export const UNITS: Record<string, { dim: string; factor: number }> = {
  m: { dim: 'L', factor: 1 },
  cm: { dim: 'L', factor: 0.01 },
  mm: { dim: 'L', factor: 0.001 },
  km: { dim: 'L', factor: 1000 },
  s: { dim: 'T', factor: 1 },
  ms: { dim: 'T', factor: 0.001 },
  min: { dim: 'T', factor: 60 },
  h: { dim: 'T', factor: 3600 },
  'm/s': { dim: 'V', factor: 1 },
  'km/h': { dim: 'V', factor: 1 / 3.6 },
  'cm/s': { dim: 'V', factor: 0.01 },
  'm/s2': { dim: 'A', factor: 1 },
  'm/s^2': { dim: 'A', factor: 1 },
  g: { dim: 'M', factor: 0.001 },
  kg: { dim: 'M', factor: 1 },
  j: { dim: 'E', factor: 1 },
  kj: { dim: 'E', factor: 1000 },
  n: { dim: 'F', factor: 1 },
  kn: { dim: 'F', factor: 1000 },
  w: { dim: 'P', factor: 1 },
  kw: { dim: 'P', factor: 1000 },
  hz: { dim: 'F_HZ', factor: 1 },
  khz: { dim: 'F_HZ', factor: 1000 },
  mhz: { dim: 'F_HZ', factor: 1e6 },
  mol: { dim: 'N', factor: 1 },
  mmol: { dim: 'N', factor: 0.001 },
  l: { dim: 'VOL', factor: 1 },
  ml: { dim: 'VOL', factor: 0.001 },
  dm3: { dim: 'VOL', factor: 1 },
  cm3: { dim: 'VOL', factor: 0.001 },
};

export function toBase(
  value: number,
  unit?: string,
): { value: number; dim: string | null } {
  const u = (unit || '')
    .trim()
    .toLowerCase()
    .replace(/²/g, '2')
    .replace(/³/g, '3')
    .replace(/\s+/g, '');
  const info = UNITS[u];
  return info ? { value: value * info.factor, dim: info.dim } : { value, dim: null };
}

export function compareFinal(
  valA: number | null | undefined,
  unitA: string | undefined,
  valB: number | null | undefined,
  unitB: string | undefined,
  isRounded = false,
): { ok: boolean; reason?: string } {
  if (
    valA == null ||
    valB == null ||
    !Number.isFinite(valA) ||
    !Number.isFinite(valB)
  ) {
    return { ok: true };
  }
  const a = toBase(valA, unitA);
  const b = toBase(valB, unitB);
  if (a.dim && b.dim && a.dim !== b.dim) {
    return { ok: false, reason: 'Khác loại đơn vị' };
  }
  const tol = isRounded ? 1e-2 : 1e-6;
  const scale = Math.max(1, Math.abs(a.value), Math.abs(b.value));
  const ok = Math.abs(a.value - b.value) <= tol * scale;
  return { ok };
}

const RESERVED_IDENTIFIERS = new Set([
  'pi',
  'e',
  'sqrt',
  'sin',
  'cos',
  'tan',
  'abs',
  'log',
  'ln',
  'exp',
]);

export function chuanHoaBieuThucSangMathJS(raw: string): string {
  let s = String(raw || '')
    .replace(/(\d)\s*\{,\}\s*(\d)/g, '$1.$2')
    .replace(/\$/g, '')
    .replace(/\\left|\\right/g, '')
    .replace(/\\,|\\;|\\:|\\!/g, '')
    .replace(/\\(?:text|mathrm|textbf|mathit)\{[^}]*\}/g, ' ')
    .replace(/\\(?:cdot|times)/g, '*')
    .replace(/\\div/g, '/')
    .replace(/\\pi\b/g, 'pi')
    .replace(/(\d),(\d)/g, '$1.$2');

  for (let i = 0; i < 6; i++) {
    const next = s
      .replace(/\\dfrac\{([^{}]+)\}\{([^{}]+)\}/g, '(($1)/($2))')
      .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '(($1)/($2))')
      .replace(/\\sqrt\{([^{}]+)\}/g, 'sqrt($1)');
    if (next === s) break;
    s = next;
  }

  return s
    .replace(/\{([^{}]+)\}/g, '($1)')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/(\d)\s*\(/g, '$1*(')
    .replace(/\)\s*(\d)/g, ')*$1')
    .replace(/\)\s*\(/g, ')*(')
    .replace(/(\d)([a-zA-Z])/g, '$1*$2')
    .replace(/\s+/g, ' ')
    .trim();
}

export function chuanHoaRootsObject(
  roots: CauHoi['roots'] | unknown,
): Record<string, number> {
  const scope: Record<string, number> = {};
  if (!roots) return scope;
  if (Array.isArray(roots)) {
    for (const item of roots) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      if (
        typeof obj.variable === 'string' &&
        obj.variable.trim() &&
        typeof obj.value === 'number' &&
        Number.isFinite(obj.value)
      ) {
        scope[obj.variable.trim()] = obj.value;
      } else {
        for (const [k, v] of Object.entries(obj)) {
          if (k.trim() && typeof v === 'number' && Number.isFinite(v)) {
            scope[k.trim()] = v;
          }
        }
      }
    }
    return scope;
  }
  if (typeof roots === 'object') {
    for (const [k, v] of Object.entries(roots as Record<string, unknown>)) {
      if (k.trim() && typeof v === 'number' && Number.isFinite(v)) {
        scope[k.trim()] = v;
      }
    }
  }
  return scope;
}

function splitTopLevelAdditiveTerms(expr: string): string[] {
  const terms: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (depth === 0 && (ch === '+' || ch === '-') && i > start) {
      terms.push(expr.slice(start, i).trim());
      start = i + 1;
    }
  }
  const tail = expr.slice(start).trim();
  if (tail) terms.push(tail);
  return terms;
}

/**
 * Tier 2 (mathjs): Checks ONLY structured `equations` against structured `roots`.
 * Trivial assignments like "t = 0" or "n = 10" are ALWAYS skipped via isCheckableEquation().
 */
export function kiemTraPhuongTrinhCauTruc(
  equations?: string[],
  roots?: CauHoi['roots'],
  lamTron = false,
): { hopLe: boolean; daKiemTra: boolean; loi: string[] } {
  const loi: string[] = [];
  let daKiemTra = false;

  if (!Array.isArray(equations) || equations.length === 0) {
    return { hopLe: true, daKiemTra: false, loi };
  }

  const scope = chuanHoaRootsObject(roots);
  if (Object.keys(scope).length === 0) {
    return { hopLe: true, daKiemTra: false, loi };
  }

  const tol = lamTron ? 1e-2 : 1e-6;

  for (const rawEq of equations) {
    if (!isCheckableEquation(rawEq)) continue;
    const sides = rawEq.split('=');
    const leftExpr = chuanHoaBieuThucSangMathJS(sides[0]);
    const rightExpr = chuanHoaBieuThucSangMathJS(sides[1]);
    if (!leftExpr || !rightExpr) continue;

    const ids = new Set(
      (`${leftExpr} ${rightExpr}`.match(/\b[a-zA-Z_][a-zA-Z0-9_]*\b/g) || []).filter(
        (id) => !RESERVED_IDENTIFIERS.has(id.toLowerCase()),
      ),
    );
    if (ids.size === 0) continue;
    const allBound = Array.from(ids).every((id) =>
      Object.prototype.hasOwnProperty.call(scope, id),
    );
    if (!allBound) continue;

    try {
      const lVal = evaluate(leftExpr, scope);
      const rVal = evaluate(rightExpr, scope);
      if (
        typeof lVal !== 'number' ||
        typeof rVal !== 'number' ||
        !Number.isFinite(lVal) ||
        !Number.isFinite(rVal)
      ) {
        continue;
      }
      daKiemTra = true;
      let scale = Math.max(1, Math.abs(lVal), Math.abs(rVal));
      for (const term of [
        ...splitTopLevelAdditiveTerms(leftExpr),
        ...splitTopLevelAdditiveTerms(rightExpr),
      ]) {
        try {
          const tv = evaluate(term, scope);
          if (typeof tv === 'number' && Number.isFinite(tv)) {
            scale = Math.max(scale, Math.abs(tv));
          }
        } catch {
          // ignore un-evaluable sub-slice
        }
      }
      if (Math.abs(lVal - rVal) > tol * scale) {
        const usedRoots = Array.from(ids)
          .map((id) => `${id} = ${scope[id]}`)
          .join(', ');
        loi.push(
          `Nghiệm ${usedRoots} không thỏa phương trình "${rawEq.trim()}" theo mathjs.`,
        );
      }
    } catch {
      // Skip non-algebraic or unparseable expressions gracefully
    }
  }

  return { hopLe: loi.length === 0, daKiemTra, loi };
}

export function dinhDangGiaTriVaDonVi(
  value: number | null | undefined,
  unit?: string,
  fallbackText?: string,
): string {
  if (value != null && Number.isFinite(value)) {
    const numStr = Number.isInteger(value)
      ? String(value)
      : String(Number(value.toPrecision(6)));
    return unit && unit.trim() ? `${numStr} ${unit.trim()}` : numStr;
  }
  return (fallbackText || '').trim();
}
