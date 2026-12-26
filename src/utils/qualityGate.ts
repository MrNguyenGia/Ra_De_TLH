import { evaluate } from 'mathjs';
import type {
  BaoCaoChatLuongCau,
  CauHoi,
  KetQuaCongChatLuong,
  MauHinh,
  MucChatLuong,
  NhanTrangThaiChatLuong,
  TrangThaiKiemDinh,
} from '../types/exam.ts';
import {
  chuanHoaDapAnTracNghiem,
  phanTichDungSai,
  soSanhDapAn,
  trichXuatGiaTriSo,
} from './questionVerification.ts';
import { kiemTraDanhSachCauHoiSauSinh } from './questionSchema.ts';
import {
  chuanHoaBieuThucSangMathJS,
  compareFinal,
  dinhDangGiaTriVaDonVi,
  kiemTraPhuongTrinhCauTruc,
} from './verifyRules.ts';
import { checkQuestionFigure } from './figureCheckAdapter.ts';
import { findLessonById } from './curriculumCatalog.ts';

export const CUM_TU_CAM_TRONG_LOI_GIAI = [
  'chờ đã',
  'khoan',
  'đợi chút',
  'xin lỗi',
  'kiểm tra lại',
  'hãy giả sử',
  'sửa lại đề',
] as const;

export const NGUONG_PHAN_BO_MC_MIN = 15;
export const NGUONG_PHAN_BO_MC_MAX = 35;

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Requirement 3: Scan solution text for draft hesitation / self-correction / apology phrases.
 */
export function kiemTraLoiGiaiSach(loiGiai: string): {
  sach: boolean;
  cumViPham: string[];
} {
  const normalized = String(loiGiai || '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) {
    return { sach: true, cumViPham: [] };
  }

  const found: string[] = [];
  for (const phrase of CUM_TU_CAM_TRONG_LOI_GIAI) {
    // Allow boundary matching so "chờ đã", "khoan", "đợi chút", etc. match reliably
    const re = new RegExp(
      `(?:^|[\\s,.;:!?(\\[\\-"'“‘])${escapeRegex(phrase)}(?=$|[\\s,.;:!?)"\\]”’])`,
      'i',
    );
    if (re.test(normalized)) {
      found.push(phrase);
    }
  }

  return { sach: found.length === 0, cumViPham: found };
}

function xoaTienToPhuongAn(text: string): string {
  return String(text || '')
    .replace(/^[A-Da-d]\s*[\.\)\:\-]\s*/, '')
    .trim();
}

/**
 * Normalizes a LaTeX math/quantity string to an arithmetic expression string
 * suitable for mathjs evaluation.
 */
export function chuanHoaBieuThucLatexSangMathJS(raw: string): string {
  return chuanHoaBieuThucSangMathJS(raw);
}

export function danhGiaBieuThucMathJS(
  rawExpr: string,
  scope: Record<string, number> = {},
): number | null {
  try {
    const prepared = chuanHoaBieuThucLatexSangMathJS(rawExpr);
    if (!prepared || /[=<>]/.test(prepared)) return null;
    // Do not evaluate bare identifiers without scope unless known constants
    const result = evaluate(prepared, scope);
    if (typeof result === 'number' && Number.isFinite(result)) {
      return result;
    }
    if (
      result &&
      typeof result === 'object' &&
      're' in result &&
      'im' in result &&
      typeof (result as { re: unknown }).re === 'number' &&
      Math.abs(Number((result as { im: unknown }).im)) < 1e-9
    ) {
      return Number((result as { re: number }).re);
    }
    return null;
  } catch {
    return null;
  }
}

export function soSanhSoHoc(a: number, b: number): boolean {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  const diff = Math.abs(a - b);
  const scale = Math.max(1, Math.abs(a), Math.abs(b));
  // Allow modest rounding tolerance (1.5% or 0.05) for 1-decimal physics answers
  return diff <= Math.max(0.05, 0.015 * scale);
}

/**
 * Extracts normalized value + unit signature from an option or short answer
 * for duplicate option detection & numeric/unit comparison.
 */
export function tachGiaTriVaDonVi(raw: string): {
  chuoiChuan: string;
  giaTriSo: number | null;
  donVi: string;
  chuKyDayDu: string;
} {
  const cleaned = xoaTienToPhuongAn(raw)
    .replace(/(\d)\s*\{,\}\s*(\d)/g, '$1.$2')
    .replace(/\$/g, '')
    .replace(/\\,/g, ' ')
    .replace(/\\;/g, ' ')
    .replace(/\\ /g, ' ')
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\mathrm\{([^}]*)\}/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

  const unitMatch = cleaned.match(
    /^(-?\d+(?:[.,]\d+)?(?:\s*\/\s*-?\d+(?:[.,]\d+)?)?|\\d?frac\{[^}]+\}\{[^}]+\})\s*(.*)$/,
  );

  let giaTriSo: number | null = null;
  let donVi = '';

  if (unitMatch) {
    giaTriSo = danhGiaBieuThucMathJS(unitMatch[1]);
    donVi = unitMatch[2]
      .replace(/[{}]/g, '')
      .replace(/\s+/g, '')
      .toLowerCase();
  } else {
    giaTriSo = trichXuatGiaTriSo(cleaned);
  }

  const chuoiChuan = cleaned
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/\s+/g, '')
    .toLowerCase();

  const chuKyDayDu =
    giaTriSo !== null
      ? `NUM:${Number(giaTriSo.toPrecision(6))}|UNIT:${donVi}`
      : `TXT:${chuoiChuan}`;

  return { chuoiChuan, giaTriSo, donVi, chuKyDayDu };
}

function trichXuatTatCaSo(raw: string): number[] {
  const cleaned = xoaTienToPhuongAn(raw)
    .replace(/(\d)\s*\{,\}\s*(\d)/g, '$1.$2')
    .replace(/\$/g, ' ')
    .replace(/\\text\{([^}]*)\}/g, ' $1 ')
    .replace(/\\mathrm\{([^}]*)\}/g, ' $1 ')
    .replace(/(\d),(\d)/g, '$1.$2');
  const matches = cleaned.match(/-?\d+(?:\.\d+)?/g) || [];
  return matches.map((m) => Number(m)).filter((n) => Number.isFinite(n));
}

/**
 * Requirement 2: Validates multiple choice options & answer presence.
 */
export function kiemTraPhuongAnTracNghiem(cauHoi: CauHoi): {
  hopLe: boolean;
  loi: string[];
} {
  if (cauHoi.dang !== 'nhieu_lua_chon') {
    return { hopLe: true, loi: [] };
  }

  const loi: string[] = [];
  if (!Array.isArray(cauHoi.phuongAn) || cauHoi.phuongAn.length !== 4) {
    loi.push(
      `Câu nhiều lựa chọn phải có đúng 4 phương án (hiện có ${cauHoi.phuongAn?.length || 0}).`,
    );
    return { hopLe: false, loi };
  }

  const cleaned = cauHoi.phuongAn.map(xoaTienToPhuongAn);
  if (cleaned.some((c) => !c)) {
    loi.push('Có phương án bị bỏ trống trong 4 lựa chọn A–D.');
  }

  const letters = ['A', 'B', 'C', 'D'];
  const ansLetter = chuanHoaDapAnTracNghiem(cauHoi.dapAn);
  const ansIdx = letters.indexOf(ansLetter);
  if (ansIdx < 0 || !cleaned[ansIdx]) {
    loi.push(
      `Đáp án "${cauHoi.dapAn}" không trỏ tới một trong 4 phương án A, B, C, D hợp lệ.`,
    );
  }

  // Check all 4 options are distinct in value & unit
  const seen = new Map<string, number>();
  for (let i = 0; i < cleaned.length; i++) {
    if (!cleaned[i]) continue;
    const sig = tachGiaTriVaDonVi(cleaned[i]).chuKyDayDu;
    const prevIdx = seen.get(sig);
    if (prevIdx !== undefined) {
      loi.push(
        `Phương án ${letters[prevIdx]} và ${letters[i]} bị trùng lặp giá trị/đơn vị ("${cleaned[i]}").`,
      );
      break;
    }
    seen.set(sig, i);
  }

  return { hopLe: loi.length === 0, loi };
}

/**
 * Tier 2 (mathjs): Verifies pure numeric equalities inside $...$, structured `equations` & `roots`,
 * and MC conclusion consistency (with SI unit conversion). Never runs error-prone prose variable regexes.
 */
export function kiemTraTinhToanMathJS(cauHoi: CauHoi): {
  hopLe: boolean;
  daKiemTra: boolean;
  loi: string[];
} {
  const loi: string[] = [];
  let daKiemTra = false;
  const sol = String(cauHoi.loiGiai || '');
  const ans = String(cauHoi.dapAn || '');

  // 1. Check variable-free numeric equality chains inside $...$ or $$...$$ (e.g. \frac{350}{3} = 133,3)
  const mathSegments = Array.from(sol.matchAll(/\$\$?([\s\S]+?)\$\$?/g)).map(
    (m) => m[1],
  );

  for (const seg of mathSegments) {
    const parts = seg.split('=').map((p) => p.trim()).filter(Boolean);
    if (parts.length < 2) continue;

    for (let i = 0; i < parts.length - 1; i++) {
      const leftExpr = chuanHoaBieuThucLatexSangMathJS(parts[i]);
      if (!/[+\-*/^]/.test(leftExpr)) continue;
      const strippedLeft = leftExpr.replace(/\b(sqrt|sin|cos|tan|abs|log|ln|exp|pi|e)\b/gi, '');
      if (/[a-zA-Z]/.test(strippedLeft)) continue;

      const evaluated = danhGiaBieuThucMathJS(leftExpr);
      if (evaluated === null) continue;

      const rightRawNorm = parts[i + 1]
        .replace(/(\d)\s*\{,\}\s*(\d)/g, '$1.$2')
        .replace(/\\(?:text|mathrm)\{[^}]*\}(?:\^[0-9]+)?/g, '')
        .replace(/\\[,;!]/g, '')
        .replace(/(\d),(\d)/g, '$1.$2')
        .trim();

      const pureNumMatch = rightRawNorm.match(
        /^(-?\d+(?:\.\d+)?)\s*(?:[a-zA-Z%°Ω]+(?:\/[a-zA-Z0-9^²³]+)*)?$/,
      );
      let claimed: number | null = pureNumMatch ? Number(pureNumMatch[1]) : null;

      if (claimed === null) {
        const rightExpr = chuanHoaBieuThucLatexSangMathJS(parts[i + 1]);
        const strippedRight = rightExpr.replace(/\b(sqrt|sin|cos|tan|abs|log|ln|exp|pi|e)\b/gi, '');
        if (rightExpr && !/[a-zA-Z]/.test(strippedRight)) {
          claimed = danhGiaBieuThucMathJS(rightExpr);
        }
      }

      if (claimed !== null && Number.isFinite(claimed)) {
        daKiemTra = true;
        if (!soSanhSoHoc(evaluated, claimed)) {
          loi.push(
            `Phép tính trong lời giải không khớp theo mathjs: biểu thức "${parts[i].trim()}" tính ra ${Number(evaluated.toFixed(4))} nhưng lời giải ghi ${claimed}.`,
          );
        }
      }
    }
  }

  // 2. Check structured `equations` against structured `roots` (skips trivial assignments like "t = 0")
  const structuredCheck = kiemTraPhuongTrinhCauTruc(
    cauHoi.equations,
    cauHoi.roots,
    Boolean(cauHoi.lamTron),
  );
  if (structuredCheck.daKiemTra) daKiemTra = true;
  if (!structuredCheck.hopLe) {
    loi.push(...structuredCheck.loi);
  }

  // 3. For MC questions, check final concluded numeric answer in loiGiai exists in chosen option
  if (cauHoi.dang === 'nhieu_lua_chon' && cauHoi.phuongAn.length === 4) {
    const letters = ['A', 'B', 'C', 'D'];
    const ansIdx = letters.indexOf(chuanHoaDapAnTracNghiem(ans));
    if (ansIdx >= 0) {
      const chosenOpt = cauHoi.phuongAn[ansIdx];
      const chosenParsed = tachGiaTriVaDonVi(chosenOpt);

      const solTail = sol
        .slice(Math.max(0, sol.length - 260))
        .replace(/(\d)\s*\{,\}\s*(\d)/g, '$1.$2');
      const finalMatches = Array.from(
        solTail.matchAll(
          /(?:=|là|bằng|đáp\s*(?:án|số)\s*(?:là|:)?)\s*\$?\s*(-?\d+(?:[.,]\d+)?)\s*(?:\\[,;! ]\s*|\s+)?(?:\\(?:text|mathrm)\{\s*)?([a-zA-Z/%°Ω]+(?:\/[a-zA-Z0-9^²³]+)?)/gi,
        ),
      );

      if (finalMatches.length > 0 && chosenParsed.giaTriSo !== null) {
        const lastMatch = finalMatches[finalMatches.length - 1];
        const solNum = Number(lastMatch[1].replace(',', '.'));
        const solUnit = lastMatch[2].replace(/[{}]/g, '').toLowerCase();
        const chosenNums = trichXuatTatCaSo(chosenOpt);
        const isCompoundOption = chosenNums.length > 1;
        const unitCmp = compareFinal(solNum, solUnit, chosenParsed.giaTriSo, chosenParsed.donVi, true);
        const unitsCompatible =
          isCompoundOption ||
          !chosenParsed.donVi ||
          !solUnit ||
          chosenParsed.donVi.startsWith(solUnit[0]) ||
          solUnit.startsWith(chosenParsed.donVi[0]) ||
          unitCmp.ok;
        if (Number.isFinite(solNum) && unitsCompatible) {
          daKiemTra = true;
          const matchesChosen = isCompoundOption
            ? chosenNums.some((n) => soSanhSoHoc(solNum, n))
            : unitCmp.ok || soSanhSoHoc(solNum, chosenParsed.giaTriSo);
          if (!matchesChosen) {
            const existsInAnyOpt = cauHoi.phuongAn.some((opt) => {
              const p = tachGiaTriVaDonVi(opt);
              if (p.giaTriSo !== null && compareFinal(solNum, solUnit, p.giaTriSo, p.donVi, true).ok) {
                return true;
              }
              return trichXuatTatCaSo(opt).some((n) => soSanhSoHoc(solNum, n));
            });
            loi.push(
              existsInAnyOpt
                ? `Lời giải tính ra ${solNum} ${lastMatch[2]} nhưng đáp án đánh dấu là ${letters[ansIdx]} (${xoaTienToPhuongAn(chosenOpt)}).`
                : `Lời giải tính ra ${solNum} ${lastMatch[2]} nhưng không có phương án nào khớp trong 4 lựa chọn A–D.`,
            );
          }
        }
      }
    }
  }

  return { hopLe: loi.length === 0, daKiemTra, loi };
}

/**
 * Validates independent Gemini numeric calculation (bieuThucMathJS) against mathjs & original answer.
 */
export function kiemTraKetQuaMathJSVoiDapAn(
  cauHoi: CauHoi,
  bieuThucMathJS: string[],
  independentDapAn: string,
): {
  khopMathJS: boolean;
  daKiemTra: boolean;
  ketQuaMathJS: number[];
  loi?: string;
} {
  if (!Array.isArray(bieuThucMathJS) || bieuThucMathJS.length === 0) {
    return { khopMathJS: true, daKiemTra: false, ketQuaMathJS: [] };
  }

  const computed: number[] = [];
  for (const expr of bieuThucMathJS) {
    const val = danhGiaBieuThucMathJS(expr);
    if (val !== null) computed.push(val);
  }
  if (computed.length === 0) {
    return { khopMathJS: true, daKiemTra: false, ketQuaMathJS: [] };
  }

  // Compare last computed value with drafted question answer
  const lastVal = computed[computed.length - 1];
  if (cauHoi.dang === 'nhieu_lua_chon') {
    const letters = ['A', 'B', 'C', 'D'];
    const ansIdx = letters.indexOf(chuanHoaDapAnTracNghiem(cauHoi.dapAn));
    const chosenOpt = ansIdx >= 0 ? cauHoi.phuongAn[ansIdx] || '' : '';
    const optNum = tachGiaTriVaDonVi(chosenOpt).giaTriSo;
    if (optNum !== null && !soSanhSoHoc(lastVal, optNum)) {
      return {
        khopMathJS: false,
        daKiemTra: true,
        ketQuaMathJS: computed,
        loi: `Tính lại bằng mathjs cho kết quả ${Number(lastVal.toFixed(4))}, lệch với phương án đáp án ${letters[ansIdx]} (${xoaTienToPhuongAn(chosenOpt)}).`,
      };
    }
  } else if (cauHoi.dang === 'tra_loi_ngan' || cauHoi.dang === 'tu_luan') {
    const ansNum = trichXuatGiaTriSo(cauHoi.dapAn);
    if (ansNum !== null && !soSanhSoHoc(lastVal, ansNum)) {
      return {
        khopMathJS: false,
        daKiemTra: true,
        ketQuaMathJS: computed,
        loi: `Tính lại bằng mathjs cho kết quả ${Number(lastVal.toFixed(4))}, lệch với đáp án đã soạn (${cauHoi.dapAn}).`,
      };
    }
  }

  // Also ensure independent Gemini answer agrees with mathjs when numeric
  const indNum =
    cauHoi.dang === 'nhieu_lua_chon'
      ? tachGiaTriVaDonVi(
          cauHoi.phuongAn[['A', 'B', 'C', 'D'].indexOf(chuanHoaDapAnTracNghiem(independentDapAn))] || '',
        ).giaTriSo
      : trichXuatGiaTriSo(independentDapAn);
  if (indNum !== null && !soSanhSoHoc(lastVal, indNum)) {
    return {
      khopMathJS: false,
      daKiemTra: true,
      ketQuaMathJS: computed,
      loi: `Biểu thức mathjs tính ra ${Number(lastVal.toFixed(4))}, không khớp đáp án kiểm định (${independentDapAn}).`,
    };
  }

  return { khopMathJS: true, daKiemTra: true, ketQuaMathJS: computed };
}

/**
 * Requirement 5 helper: Computes percentage distribution of A, B, C, D among MC questions.
 */
export function tinhPhanBoDapAnMC(questions: CauHoi[]): {
  tongMC: number;
  phanTram: Record<'A' | 'B' | 'C' | 'D', number>;
  canBang: boolean;
} {
  const counts: Record<'A' | 'B' | 'C' | 'D', number> = { A: 0, B: 0, C: 0, D: 0 };
  let tongMC = 0;

  for (const q of questions) {
    if (q.dang !== 'nhieu_lua_chon') continue;
    tongMC++;
    const letter = chuanHoaDapAnTracNghiem(q.dapAn) as 'A' | 'B' | 'C' | 'D';
    if (letter in counts) {
      counts[letter]++;
    }
  }

  const phanTram: Record<'A' | 'B' | 'C' | 'D', number> = {
    A: tongMC > 0 ? Math.round((counts.A / tongMC) * 1000) / 10 : 0,
    B: tongMC > 0 ? Math.round((counts.B / tongMC) * 1000) / 10 : 0,
    C: tongMC > 0 ? Math.round((counts.C / tongMC) * 1000) / 10 : 0,
    D: tongMC > 0 ? Math.round((counts.D / tongMC) * 1000) / 10 : 0,
  };

  // Distribution check applies meaningfully when there are >= 4 MC questions
  const canBang =
    tongMC < 4
      ? true
      : tongMC < 8
        ? Object.values(counts).every((c) => c >= 1)
        : (['A', 'B', 'C', 'D'] as const).every(
            (l) =>
              phanTram[l] >= NGUONG_PHAN_BO_MC_MIN &&
              phanTram[l] <= NGUONG_PHAN_BO_MC_MAX,
          );

  return { tongMC, phanTram, canBang };
}

/**
 * Compares independent Gemini solve output against drafted question using unit conversion & compareFinal().
 * Returns 'nghi_ngo' (Yellow) for numeric differences when the drafted answer is syntactically valid,
 * and 'lech' (Red) only when the problem lacks data / contradicts itself or options are broken.
 */
export function soSanhKiemDinhDocLap(
  cauHoi: CauHoi,
  independent: {
    dapAn: string;
    finalValue?: number | null;
    finalUnit?: string;
    conclusion?: string;
    duKienHopLe?: boolean;
    lyDoThieuHoacMauThuan?: string;
  },
): {
  trangThai: TrangThaiKiemDinh;
  giaTriGoc?: string;
  giaTriDocLap?: string;
  lyDo?: string;
} {
  if (independent.duKienHopLe === false) {
    return {
      trangThai: 'lech',
      lyDo:
        independent.lyDoThieuHoacMauThuan ||
        'Đề bài thiếu dữ kiện hoặc tự mâu thuẫn khi giải độc lập.',
    };
  }

  const indAns = String(independent.dapAn || '').trim();
  if (!indAns && independent.finalValue == null) {
    return {
      trangThai: 'chua_kiem_dinh',
      lyDo: 'Phản hồi kiểm định chưa đầy đủ dữ liệu.',
    };
  }

  // Extract drafted numeric value & unit
  let origVal: number | null | undefined = cauHoi.finalValue;
  let origUnit: string | undefined = cauHoi.finalUnit;
  let origLabel = cauHoi.dapAn;

  if (cauHoi.dang === 'nhieu_lua_chon') {
    const letters = ['A', 'B', 'C', 'D'];
    const idx = letters.indexOf(chuanHoaDapAnTracNghiem(cauHoi.dapAn));
    const chosenOpt = idx >= 0 ? cauHoi.phuongAn[idx] || '' : '';
    const parsedOpt = tachGiaTriVaDonVi(chosenOpt);
    if (origVal == null && parsedOpt.giaTriSo !== null) {
      origVal = parsedOpt.giaTriSo;
      origUnit = origUnit || parsedOpt.donVi;
    }
    if (chosenOpt) {
      origLabel = xoaTienToPhuongAn(chosenOpt);
    }
  } else if (cauHoi.dang === 'tra_loi_ngan' || cauHoi.dang === 'tu_luan') {
    const parsedAns = tachGiaTriVaDonVi(cauHoi.dapAn);
    if (origVal == null && parsedAns.giaTriSo !== null) {
      origVal = parsedAns.giaTriSo;
      origUnit = origUnit || parsedAns.donVi;
    }
  }

  // Extract independent numeric value & unit
  let indVal: number | null | undefined = independent.finalValue;
  let indUnit: string | undefined = independent.finalUnit;
  let indLabel = indAns;

  if (cauHoi.dang === 'nhieu_lua_chon') {
    const letters = ['A', 'B', 'C', 'D'];
    const idx = letters.indexOf(chuanHoaDapAnTracNghiem(indAns));
    const indOpt = idx >= 0 ? cauHoi.phuongAn[idx] || '' : '';
    const parsedIndOpt = tachGiaTriVaDonVi(indOpt);
    if (indVal == null && parsedIndOpt.giaTriSo !== null) {
      indVal = parsedIndOpt.giaTriSo;
      indUnit = indUnit || parsedIndOpt.donVi;
    }
    if (indOpt) {
      indLabel = xoaTienToPhuongAn(indOpt);
    }
  } else if (cauHoi.dang === 'tra_loi_ngan' || cauHoi.dang === 'tu_luan') {
    const parsedInd = tachGiaTriVaDonVi(indAns);
    if (indVal == null && parsedInd.giaTriSo !== null) {
      indVal = parsedInd.giaTriSo;
      indUnit = indUnit || parsedInd.donVi;
    }
  }

  // Numeric comparison with unit conversion & tolerance
  if (origVal != null && Number.isFinite(origVal) && indVal != null && Number.isFinite(indVal)) {
    const cmp = compareFinal(
      origVal,
      origUnit,
      indVal,
      indUnit,
      Boolean(cauHoi.lamTron),
    );
    if (cmp.ok) {
      return { trangThai: 'khop' };
    }

    const giaTriGoc = dinhDangGiaTriVaDonVi(origVal, origUnit, origLabel);
    const giaTriDocLap = dinhDangGiaTriVaDonVi(indVal, indUnit, indLabel);
    const suspectReason = cmp.reason
      ? `${cmp.reason}: đáp án ${giaTriGoc}, lời giải độc lập ${giaTriDocLap}.`
      : `Nghi ngờ: đáp án ${giaTriGoc}, lời giải độc lập ${giaTriDocLap}.`;
    if (cauHoi.dang === 'nhieu_lua_chon' && !kiemTraPhuongAnTracNghiem(cauHoi).hopLe) {
      return {
        trangThai: 'lech',
        giaTriGoc,
        giaTriDocLap,
        lyDo: suspectReason,
      };
    }
    return {
      trangThai: 'nghi_ngo',
      giaTriGoc,
      giaTriDocLap,
      lyDo: suspectReason,
    };
  }

  const textCmp = soSanhDapAn(cauHoi.dang, cauHoi.dapAn, indAns);
  if (textCmp === 'khop') {
    return { trangThai: 'khop' };
  }
  if (textCmp === 'chua_kiem_dinh') {
    return { trangThai: 'chua_kiem_dinh' };
  }

  const textOrig = origLabel || cauHoi.dapAn;
  const textInd = indLabel || indAns;
  const textReason = `Nghi ngờ: đáp án ${textOrig}, lời giải độc lập ${textInd}.`;
  if (cauHoi.dang === 'nhieu_lua_chon' && !kiemTraPhuongAnTracNghiem(cauHoi).hopLe) {
    return {
      trangThai: 'lech',
      giaTriGoc: textOrig,
      giaTriDocLap: textInd,
      lyDo: textReason,
    };
  }
  return {
    trangThai: 'nghi_ngo',
    giaTriGoc: textOrig,
    giaTriDocLap: textInd,
    lyDo: textReason,
  };
}

/**
 * Evaluates a single question using all local deterministic rules + existing kiemDinh status.
 */
export function danhGiaChatLuongMotCau(
  cauHoi: CauHoi,
  indexInList: number,
  extraTemplates: MauHinh[] = [],
): BaoCaoChatLuongCau {
  const loi: string[] = [];
  const canhBao: string[] = [];
  let nhanTrangThai: NhanTrangThaiChatLuong | undefined;
  let giaTriGoc: string | undefined;
  let giaTriDocLap: string | undefined;

  if (!cauHoi.noiDung || !cauHoi.noiDung.trim()) {
    loi.push('Nội dung câu hỏi đang trống.');
  }
  if (!cauHoi.dapAn || !cauHoi.dapAn.trim()) {
    loi.push('Chưa có đáp án cho câu hỏi.');
  }

  // Requirement 2 (Tier 1): MC options & answer integrity
  const mcCheck = kiemTraPhuongAnTracNghiem(cauHoi);
  if (!mcCheck.hopLe) {
    loi.push(...mcCheck.loi);
  }

  // True/False check (Tier 1)
  if (cauHoi.dang === 'dung_sai') {
    if (!Array.isArray(cauHoi.phuongAn) || cauHoi.phuongAn.length !== 4) {
      loi.push('Câu Đúng/Sai phải có đủ 4 mệnh đề a, b, c, d.');
    }
    const flags = phanTichDungSai(cauHoi.dapAn);
    if (flags.some((v) => v === null)) {
      loi.push('Đáp án câu Đúng/Sai chưa ghi đủ trạng thái Đúng/Sai cho cả 4 ý a–d.');
    }
  }

  // Requirement 3 (Tier 1): Clean solution & no broken external file reference (e.g. "Xem dapan.tex")
  const cleanSol = kiemTraLoiGiaiSach(cauHoi.loiGiai);
  if (!cleanSol.sach) {
    loi.push(
      `Lời giải còn chứa cụm từ nháp/tự sửa: ${cleanSol.cumViPham.map((c) => `"${c}"`).join(', ')}.`,
    );
  }
  const cleanStem = kiemTraLoiGiaiSach(cauHoi.noiDung);
  if (!cleanStem.sach) {
    loi.push(
      `Đề bài còn chứa cụm từ chưa hoàn chỉnh: ${cleanStem.cumViPham.map((c) => `"${c}"`).join(', ')}.`,
    );
  }
  if (/\bxem\s+(?:file\s+)?dapan\.tex\b/i.test(`${cauHoi.dapAn}\n${cauHoi.loiGiai}`)) {
    loi.push('Đáp án tham chiếu tệp "dapan.tex" không tồn tại — cần ghi trực tiếp đáp án/lời giải.');
  }

  // Tier 2: Local mathjs structured verification
  const mathCheck = kiemTraTinhToanMathJS(cauHoi);
  if (!mathCheck.hopLe) {
    loi.push(...mathCheck.loi);
  }

  // Figure & data consistency check (Tier 1 + figureCheck)
  const figErrors = kiemTraDanhSachCauHoiSauSinh([cauHoi], extraTemplates, true);
  for (const fe of figErrors) {
    loi.push(fe.lyDo);
  }

  const lessonTags = cauHoi.lessonId
    ? findLessonById(cauHoi.lessonId, 'Vật lí')?.lesson.tags
    : undefined;
  const computedFigCheck =
    cauHoi.figure || cauHoi.hinh
      ? checkQuestionFigure(cauHoi, lessonTags, extraTemplates)
      : cauHoi.figureCheck
        ? {
            status: cauHoi.figureCheck.status,
            reasons:
              cauHoi.figureCheck.reasons ??
              (cauHoi.figureCheck.issues?.map((i) => i.msg) || []),
          }
        : null;

  if (computedFigCheck?.status === 'warn') {
    for (const r of computedFigCheck.reasons) {
      canhBao.push(`Kiểm tra hình: ${r}`);
    }
  } else if (computedFigCheck?.status === 'error') {
    if (cauHoi.figure || cauHoi.hinh) {
      for (const r of computedFigCheck.reasons) {
        if (!loi.includes(r)) loi.push(r);
      }
    } else if (cauHoi.figureRejected || cauHoi.needsReview) {
      // Stripped figure after applyPolicy: mark Cần duyệt in yellow (if visual cue remains, figErrors above already handles Red)
      canhBao.push(
        `Cần duyệt hình: ${computedFigCheck.reasons.join(' ') || 'Hình chưa khớp đề, đã tạm gỡ.'}`,
      );
    }
  }

  // Tier 3: Independent solve status (429 / DailyQuota / JSON failures NEVER mark Red)
  const kd = cauHoi.kiemDinh;
  const daGiaiDocLap = Boolean(kd && kd.trangThai !== 'chua_kiem_dinh');

  if (!kd || kd.trangThai === 'chua_kiem_dinh') {
    nhanTrangThai = 'chua_kiem_dinh';
    canhBao.push(
      kd?.lyDo ? `Chưa kiểm định: ${kd.lyDo}` : 'Chưa kiểm định (chưa chạy giải độc lập AI).',
    );
  } else if (kd.giuNguyenBoiGiaoVien) {
    // Teacher explicitly confirmed "Giữ nguyên"
  } else if (kd.trangThai === 'nghi_ngo') {
    nhanTrangThai = 'nghi_ngo';
    giaTriGoc = dinhDangGiaTriVaDonVi(
      cauHoi.finalValue,
      cauHoi.finalUnit,
      cauHoi.dang === 'nhieu_lua_chon'
        ? xoaTienToPhuongAn(
            cauHoi.phuongAn[['A', 'B', 'C', 'D'].indexOf(chuanHoaDapAnTracNghiem(cauHoi.dapAn))] ||
              cauHoi.dapAn,
          )
        : cauHoi.dapAn,
    );
    giaTriDocLap = dinhDangGiaTriVaDonVi(
      kd.finalValue,
      kd.finalUnit,
      kd.dapAnKiemDinh,
    );
    canhBao.push(
      `Nghi ngờ: đáp án ${giaTriGoc || cauHoi.dapAn}, lời giải độc lập ${giaTriDocLap || kd.dapAnKiemDinh}.`,
    );
  } else if (kd.trangThai === 'lech') {
    loi.push(
      kd.lyDo ||
        `Giải độc lập ra "${kd.dapAnKiemDinh}", lệch với đáp án đã soạn "${cauHoi.dapAn}".`,
    );
  }

  if (cauHoi.hinh?.canDuyet) {
    canhBao.push('Hình TikZ tự viết gắn nhãn "Cần duyệt".');
  }
  if (cauHoi.needsReview && !canhBao.some((w) => w.includes('Cần duyệt'))) {
    canhBao.push('Cần duyệt phần hình minh họa.');
  }
  if (cauHoi.ngoaiTaiLieu) {
    canhBao.push('Có kiến thức ngoài tài liệu gốc (cờ vàng).');
  }
  if (cauHoi.dapAnAI && cauHoi.dapAn.trim() === cauHoi.dapAnAI.giaTri && !cauHoi.dapAnAI.duyet) {
    canhBao.push('Đáp án do AI đề xuất, thầy cô chưa duyệt.');
  }
  if (!cauHoi.paramTemplate && cauHoi.chuaThamSoHoa) {
    const detail = cauHoi.paramTemplateErrors?.length
      ? `: ${cauHoi.paramTemplateErrors.join('; ')}`
      : '';
    canhBao.push(`Chưa tham số hóa${detail}`);
  }

  const prevAutoFix = cauHoi.chatLuong?.soLanSuaTuDong;
  const prevReplaced = cauHoi.chatLuong?.daThayMoi;
  const prevMathChecked = Boolean(cauHoi.chatLuong?.daKiemTraMathJS);

  const trangThai: MucChatLuong =
    loi.length > 0 ? 'do' : canhBao.length > 0 ? 'vang' : 'xanh';

  const finalNhan: NhanTrangThaiChatLuong =
    trangThai === 'do'
      ? 'do'
      : trangThai === 'xanh'
        ? 'xanh'
        : nhanTrangThai || 'canh_bao';

  void indexInList;

  return {
    cauHoiId: cauHoi.id,
    trangThai,
    nhanTrangThai: finalNhan,
    loi,
    canhBao,
    daGiaiDocLap,
    daKiemTraMathJS: mathCheck.daKiemTra || prevMathChecked,
    soLanSuaTuDong: prevAutoFix,
    daThayMoi: prevReplaced,
    giaTriGoc,
    giaTriDocLap,
  };
}

/**
 * Evaluates the full exam list and returns the Quality Gate summary report.
 * Export buttons are enabled ONLY when datChuanXuat === true (soDo === 0 and tongCau > 0).
 */
export function danhGiaCongChatLuongDe(
  questions: CauHoi[],
  extraTemplates: MauHinh[] = [],
): KetQuaCongChatLuong {
  const chiTiet = questions.map((q, idx) =>
    danhGiaChatLuongMotCau(q, idx, extraTemplates),
  );
  const phanBoDapAnMC = tinhPhanBoDapAnMC(questions);

  const soXanh = chiTiet.filter((c) => c.trangThai === 'xanh').length;
  const soVang = chiTiet.filter((c) => c.trangThai === 'vang').length;
  const soDo = chiTiet.filter((c) => c.trangThai === 'do').length;
  const soChuaKiemDinh = chiTiet.filter(
    (c) => c.nhanTrangThai === 'chua_kiem_dinh',
  ).length;
  const soNghiNgo = chiTiet.filter(
    (c) => c.nhanTrangThai === 'nghi_ngo',
  ).length;

  return {
    datChuanXuat: questions.length > 0 && soDo === 0,
    tongCau: questions.length,
    soXanh,
    soVang,
    soDo,
    soChuaKiemDinh,
    soNghiNgo,
    chiTiet,
    phanBoDapAnMC,
  };
}

export function coTheGiaiDocLapKhongCanAI(
  a: CauHoi,
  independentAns: string,
): boolean {
  return soSanhDapAn(a.dang, a.dapAn, independentAns) === 'khop';
}
