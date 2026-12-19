import { hopNhatVaKiemTraThongSo } from '../data/diagramBank.ts';
import {
  CUSTOM_TIKZ_CODE,
  type CauHoi,
  type DangCauHoi,
  type MauHinh,
  type MonHoc,
  type ThongSoGiaTri,
  type TrangThaiKiemDinh,
} from '../types/exam.ts';

export interface VerificationRequestPayload {
  dang: DangCauHoi;
  mon?: MonHoc;
  noiDung: string;
  phuongAn: string[];
  hinh?: {
    maMau: string;
    tenMau?: string;
    moTaHinh?: string;
    thongSo?: ThongSoGiaTri;
    tikzCode?: string;
  } | null;
}

/**
 * Builds the payload sent to /api/verify-question.
 * Strictly includes ONLY the question prompt, options, and diagram data—NEVER dapAn or loiGiai.
 */
export function taoDuLieuGuiKiemDinh(
  cauHoi: CauHoi,
  mon?: MonHoc,
  extraTemplates: MauHinh[] = [],
): VerificationRequestPayload {
  let hinhPayload: VerificationRequestPayload['hinh'] = null;

  if (cauHoi.hinh) {
    if (cauHoi.hinh.maMau === CUSTOM_TIKZ_CODE) {
      hinhPayload = {
        maMau: CUSTOM_TIKZ_CODE,
        moTaHinh: cauHoi.hinh.moTaHinh,
        tikzCode: cauHoi.hinh.maTikZTuViet || '',
      };
    } else {
      const check = hopNhatVaKiemTraThongSo(
        cauHoi.hinh.maMau,
        cauHoi.hinh.thongSo,
        extraTemplates,
      );
      hinhPayload = {
        maMau: cauHoi.hinh.maMau,
        tenMau: check.mau?.ten,
        moTaHinh: check.mau?.moTa,
        thongSo: check.thongSo,
        tikzCode:
          check.mau && check.ketQua.hopLe
            ? check.mau.sinhMaTikZ(check.thongSo)
            : undefined,
      };
    }
  }

  return {
    dang: cauHoi.dang,
    mon,
    noiDung: cauHoi.noiDung,
    phuongAn: [...cauHoi.phuongAn],
    hinh: hinhPayload,
  };
}

export function chuanHoaDapAnTracNghiem(raw: string): string {
  const cleaned = raw
    .replace(/^(?:đáp\s*án|chon|chọn)\s*[:\-]?\s*/i, '')
    .trim()
    .toUpperCase();
  const match = cleaned.match(/\b([ABCD])\b/);
  if (match) return match[1];
  if (/^[ABCD][\.\):]?/.test(cleaned)) return cleaned[0];
  return cleaned;
}

export function phanTichDungSai(raw: string): Array<boolean | null> {
  const result: Array<boolean | null> = [null, null, null, null];
  const labels = ['a', 'b', 'c', 'd'];
  const lower = raw.toLowerCase();

  let matchedAny = false;
  labels.forEach((lbl, idx) => {
    const regex = new RegExp(
      `(?:^|[\\s,;\\-])${lbl}\\s*[:\\-\\)]\\s*(đúng|sai|true|false|đ|s)(?=\\b|[\\s,;]|$)`,
      'i',
    );
    const match = lower.match(regex);
    if (match) {
      matchedAny = true;
      const token = match[1];
      result[idx] = token.startsWith('đ') || token === 'true';
    }
  });

  if (matchedAny) return result;

  // Fallback: ordered list like "Đúng, Sai, Đúng, Sai"
  const tokens = lower.match(/\b(đúng|sai|true|false|đ|s)\b/gi);
  if (tokens && tokens.length >= 4) {
    return tokens.slice(0, 4).map((t) => t.startsWith('đ') || t === 'true');
  }
  return result;
}

export function trichXuatGiaTriSo(raw: string): number | null {
  const s = raw
    .replace(/\$/g, '')
    .replace(/\\text\{[^}]*\}/g, '')
    .replace(/\\mathrm\{[^}]*\}/g, '')
    .replace(/,/g, '.')
    .trim();

  // Check simple LaTeX fraction \frac{num}{den}
  const fracMatch = s.match(/^(-?\d+(?:\.\d+)?)\s*$|^\\frac\{(-?\d+(?:\.\d+)?)\}\{(-?\d+(?:\.\d+)?)\}$/);
  if (fracMatch) {
    if (fracMatch[1] !== undefined) {
      const val = Number(fracMatch[1]);
      return Number.isFinite(val) ? val : null;
    }
    const num = Number(fracMatch[2]);
    const den = Number(fracMatch[3]);
    if (Number.isFinite(num) && Number.isFinite(den) && den !== 0) {
      return num / den;
    }
  }

  // Plain fraction like "3/4" or "-1/2"
  const slashMatch = s.match(/^(-?\d+(?:\.\d+)?)\s*\/\s*(-?\d+(?:\.\d+)?)$/);
  if (slashMatch) {
    const num = Number(slashMatch[1]);
    const den = Number(slashMatch[2]);
    if (Number.isFinite(num) && Number.isFinite(den) && den !== 0) {
      return num / den;
    }
  }

  // Single number followed by unit like "12 cm", "2,5 mol/L"
  const unitNumMatch = s.match(/^(-?\d+(?:\.\d+)?)\s*(?:[a-zA-Z%°Ω/]+)?$/);
  if (unitNumMatch) {
    const val = Number(unitNumMatch[1]);
    return Number.isFinite(val) ? val : null;
  }

  return null;
}

export function chuanHoaChuoiSoSanh(raw: string): string {
  let out = raw
    .toLowerCase()
    .replace(/^(?:đáp\s*án|đáp\s*số|kết\s*quả|vậy)\s*[:\-]?\s*/i, '')
    .replace(/\$/g, '')
    .replace(/\\left|\\right/g, '')
    .replace(/\\cdot|\\times/g, '*')
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\mathrm\{([^}]*)\}/g, '$1')
    .replace(/\\ce\{([^}]*)\}/g, '$1');

  // Run \sqrt then \frac iteratively so nested expressions like \frac{a^3\sqrt{3}}{12} resolve cleanly
  for (let i = 0; i < 4; i++) {
    out = out
      .replace(/\\sqrt\{([^{}]+)\}/g, 'sqrt($1)')
      .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)');
  }

  return out
    .replace(/([0-9a-z\)])sqrt\(/g, '$1*sqrt(')
    .replace(/,/g, '.')
    .replace(/\s+/g, '')
    .replace(/[.;]+$/g, '')
    .trim();
}

export function soSanhDapAn(
  dang: DangCauHoi,
  dapAnGoc: string,
  dapAnKiemDinh: string,
): TrangThaiKiemDinh {
  const goc = (dapAnGoc || '').trim();
  const kd = (dapAnKiemDinh || '').trim();
  if (!goc || !kd) return 'lech';

  if (dang === 'nhieu_lua_chon') {
    const a = chuanHoaDapAnTracNghiem(goc);
    const b = chuanHoaDapAnTracNghiem(kd);
    return a && b && a === b ? 'khop' : 'lech';
  }

  if (dang === 'dung_sai') {
    const f1 = phanTichDungSai(goc);
    const f2 = phanTichDungSai(kd);
    const allPresent = f1.every((v) => v !== null) && f2.every((v) => v !== null);
    if (allPresent) {
      const equal = f1.every((v, idx) => v === f2[idx]);
      return equal ? 'khop' : 'lech';
    }
    return chuanHoaChuoiSoSanh(goc) === chuanHoaChuoiSoSanh(kd) ? 'khop' : 'lech';
  }

  // For tra_loi_ngan and tu_luan: check numeric equivalence first, then normalized expression equality
  const n1 = trichXuatGiaTriSo(goc);
  const n2 = trichXuatGiaTriSo(kd);
  if (n1 !== null && n2 !== null) {
    return Math.abs(n1 - n2) <= 1e-4 ? 'khop' : 'lech';
  }

  const s1 = chuanHoaChuoiSoSanh(goc);
  const s2 = chuanHoaChuoiSoSanh(kd);
  if (s1 && s2 && s1 === s2) {
    return 'khop';
  }

  // Handle "v = 5" vs "5" when right-hand side matches
  const rhs1 = s1.includes('=') ? s1.split('=').pop() || '' : s1;
  const rhs2 = s2.includes('=') ? s2.split('=').pop() || '' : s2;
  if (rhs1 && rhs2 && rhs1 === rhs2) {
    return 'khop';
  }

  return 'lech';
}
