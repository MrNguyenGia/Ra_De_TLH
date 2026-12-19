import type { CauHoi, MauHinh, MonHoc } from '../types/exam.ts';
import { taoDuLieuGuiKiemDinh } from './questionVerification.ts';

export interface BatchIndependentItemResult {
  id: string;
  dapAn: string;
  finalValue: number | null;
  finalUnit: string;
  conclusion: string;
  duKienHopLe: boolean;
  lyDoThieuHoacMauThuan: string;
}

/**
 * Deterministic hash over (noiDung, phuongAn, dapAn).
 * Works identically in browser and Node so verification cache survives reloads and edits invalidate automatically.
 */
export function tinhMaBamKiemDinh(
  cauHoi: Pick<CauHoi, 'noiDung' | 'phuongAn' | 'dapAn'>,
): string {
  const payload = JSON.stringify({
    n: String(cauHoi.noiDung || '').trim(),
    p: Array.isArray(cauHoi.phuongAn)
      ? cauHoi.phuongAn.map((s) => String(s ?? '').trim())
      : [],
    d: String(cauHoi.dapAn || '').trim(),
  });
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= (ch + i) & 0xff;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(36)}_${(h2 >>> 0).toString(36)}`;
}

/**
 * Returns true if the question already has a completed verification result for its exact current hash.
 */
export function daCoKetQuaKiemDinhHopLe(cauHoi: CauHoi): boolean {
  if (!cauHoi.kiemDinh) return false;
  if (cauHoi.kiemDinh.trangThai === 'chua_kiem_dinh') return false;
  const currentHash = tinhMaBamKiemDinh(cauHoi);
  if (!cauHoi.kiemDinh.hash) return false;
  return cauHoi.kiemDinh.hash === currentHash;
}

/**
 * Filters a question list down to ONLY questions that still need AI verification
 * (never sends already-verified matching-hash questions back to Gemini).
 */
export function chonCauCanKiemDinhAI(
  questions: CauHoi[],
  options?: { onlyUnverified?: boolean },
): CauHoi[] {
  return questions.filter((q) => {
    if (options?.onlyUnverified) {
      return !q.kiemDinh || q.kiemDinh.trangThai === 'chua_kiem_dinh' || !daCoKetQuaKiemDinhHopLe(q);
    }
    return !daCoKetQuaKiemDinhHopLe(q);
  });
}

/**
 * Builds the prompt for up to 4 questions in a single Gemini verification call.
 * Strictly strips `dapAn` and `loiGiai` — never exposes original answers to the independent solver.
 */
export function taoPromptGiaiDocLapTheoNhom(
  batch: CauHoi[],
  mon?: MonHoc,
  extraTemplates: MauHinh[] = [],
): string {
  const blocks = batch.map((q, idx) => {
    const payload = taoDuLieuGuiKiemDinh(q, mon, extraTemplates);
    const lines: string[] = [
      `--- CÂU ${idx + 1} | id="${q.id}" | dang="${payload.dang}" ---`,
      `Đề bài:\n${payload.noiDung}`,
    ];
    if (payload.dang === 'nhieu_lua_chon' && payload.phuongAn.length > 0) {
      const letters = ['A', 'B', 'C', 'D'];
      lines.push(
        'Các phương án:',
        ...payload.phuongAn.map(
          (opt, i) =>
            `${letters[i] || i + 1}. ${opt.replace(/^[A-Da-d]\s*[\.\)\:\-]\s*/, '')}`,
        ),
      );
    } else if (payload.dang === 'dung_sai' && payload.phuongAn.length > 0) {
      lines.push('Các mệnh đề:', ...payload.phuongAn);
    }
    if (payload.hinh) {
      const figDetails: string[] = [];
      if (payload.hinh.tenMau || payload.hinh.moTaHinh) {
        figDetails.push(`Mô tả: ${payload.hinh.tenMau || payload.hinh.moTaHinh}`);
      }
      if (payload.hinh.thongSo && Object.keys(payload.hinh.thongSo).length > 0) {
        figDetails.push(`Thông số: ${JSON.stringify(payload.hinh.thongSo)}`);
      }
      if (payload.hinh.tikzCode) {
        figDetails.push(`TikZ:\n${payload.hinh.tikzCode}`);
      }
      if (figDetails.length > 0) {
        lines.push('Hình minh họa:', ...figDetails);
      }
    }
    return lines.join('\n');
  });

  return [
    `Hãy giải độc lập từng câu hỏi ${mon ? `môn ${mon} ` : ''}dưới đây (tổng ${batch.length} câu). CHỈ dựa vào đề bài và hình vẽ.`,
    '',
    'QUY TẮC TRẢ VỀ MẢNG JSON (giữ nguyên đúng từng `id`):',
    '- id: đúng chuỗi id của câu hỏi.',
    '- dapAn: với nhieu_lua_chon chỉ ghi 1 chữ "A"|"B"|"C"|"D" (nếu không khớp phương án nào thì ghi giá trị tính ra và đặt duKienHopLe=false); với dung_sai ghi "a: Đúng, b: Sai, c: Đúng, d: Sai"; với tra_loi_ngan/tu_luan ghi kết quả cuối gọn.',
    '- hasNumericValue: true nếu kết quả cuối có giá trị số cụ thể, false nếu thuần lý thuyết/chữ.',
    '- finalValue: giá trị số cuối cùng (nếu hasNumericValue=false đặt 0).',
    '- finalUnit: đơn vị vật lí/hóa học/toán của giá trị cuối (ví dụ "m", "m/s", "s", "mol"; nếu không có đơn vị để "").',
    '- conclusion: ĐÚNG 1 câu ngắn tóm tắt kết quả độc lập (không viết nháp, không "chờ đã").',
    '- duKienHopLe: false nếu đề thiếu dữ kiện, tự mâu thuẫn, hoặc câu trắc nghiệm không có đáp án đúng trong 4 phương án.',
    '- lyDoThieuHoacMauThuan: mô tả ngắn lý do nếu duKienHopLe=false, ngược lại để "".',
    '',
    blocks.join('\n\n'),
  ].join('\n');
}

export function chuanHoaKetQuaNhomGiaiDocLap(
  rawParsed: unknown,
  batch: CauHoi[],
): Map<string, BatchIndependentItemResult> {
  const map = new Map<string, BatchIndependentItemResult>();
  if (!Array.isArray(rawParsed)) return map;

  const validIds = new Set(batch.map((q) => q.id));

  for (let i = 0; i < rawParsed.length; i++) {
    const item = rawParsed[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const rawId = typeof obj.id === 'string' ? obj.id.trim() : '';
    const matchedId =
      rawId && validIds.has(rawId)
        ? rawId
        : rawParsed.length === batch.length && batch[i]
          ? batch[i].id
          : '';
    if (!matchedId) continue;

    const hasNumeric = obj.hasNumericValue !== false && typeof obj.finalValue === 'number' && Number.isFinite(obj.finalValue);
    map.set(matchedId, {
      id: matchedId,
      dapAn: typeof obj.dapAn === 'string' ? obj.dapAn.trim() : '',
      finalValue: hasNumeric ? Number(obj.finalValue) : null,
      finalUnit: typeof obj.finalUnit === 'string' ? obj.finalUnit.trim() : '',
      conclusion: typeof obj.conclusion === 'string' ? obj.conclusion.trim() : '',
      duKienHopLe: obj.duKienHopLe !== false,
      lyDoThieuHoacMauThuan:
        typeof obj.lyDoThieuHoacMauThuan === 'string'
          ? obj.lyDoThieuHoacMauThuan.trim()
          : '',
    });
  }

  return map;
}
