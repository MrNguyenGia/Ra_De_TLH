// Điều khiển quy trình nhiều bước: chia kế hoạch soạn đề thành lô, chạy từng lô có thể tạm dừng/tiếp tục,
// và luật cho phép sang bước kế tiếp. Module thuần, không phụ thuộc giao diện.

import type { KeHoachSinhCauHoi } from './matrixExam.ts';

/** Chia kế hoạch thành các lô ≤ toiDa câu (một ô nhiều câu được tách nhỏ), giữ nguyên thứ tự. */
export function chiaKeHoachTheoLo(plan: KeHoachSinhCauHoi[], toiDa = 6): KeHoachSinhCauHoi[][] {
  const gioiHan = Math.max(1, Math.floor(toiDa));
  const lo: KeHoachSinhCauHoi[][] = [];
  let hienTai: KeHoachSinhCauHoi[] = [];
  let dem = 0;
  for (const muc of plan) {
    let con = Math.max(0, Math.floor(Number(muc.soCau) || 0));
    while (con > 0) {
      const lay = Math.min(con, gioiHan - dem);
      hienTai.push({ ...muc, soCau: lay });
      dem += lay;
      con -= lay;
      if (dem >= gioiHan) {
        lo.push(hienTai);
        hienTai = [];
        dem = 0;
      }
    }
  }
  if (hienTai.length) lo.push(hienTai);
  return lo;
}

export type KetThucChayLo = 'xong' | 'tam_dung' | 'huy' | 'loi';

export interface KetQuaChayLo<T> {
  trangThai: KetThucChayLo;
  /** Kết quả của các lô đã xong trong lần chạy này, theo thứ tự. */
  ketQua: T[];
  /** Chỉ số lô sẽ chạy tiếp khi bấm "Tiếp tục". */
  tiepTheo: number;
  loi?: unknown;
}

export interface DieuKhienChayLo {
  /** true khi thầy cô bấm Tạm dừng. */
  daTamDung: () => boolean;
  /** true khi thầy cô bấm Hủy hẳn. */
  daHuy?: () => boolean;
}

function laLoiHuy(e: unknown): boolean {
  return !!e && typeof e === 'object' && (e as { name?: string }).name === 'AbortError';
}

/**
 * Chạy lần lượt các lô từ chỉ số batDauTu. Kiểm tra tạm dừng/hủy trước mỗi lô và khi một lô bị ngắt.
 * Lô bị ngắt giữa chừng không tính là xong nên được chạy lại khi tiếp tục.
 * Lỗi khác (429, mạng) dừng ở đúng lô đó, giữ nguyên kết quả các lô trước.
 */
export async function chayTheoLo<L, T>(
  lo: L[],
  batDauTu: number,
  chay: (l: L, chiSo: number) => Promise<T>,
  dk: DieuKhienChayLo,
  onLoXong?: (ketQuaLo: T, chiSo: number) => void,
): Promise<KetQuaChayLo<T>> {
  const ketQua: T[] = [];
  let i = Math.max(0, batDauTu);
  while (i < lo.length) {
    if (dk.daHuy?.()) return { trangThai: 'huy', ketQua, tiepTheo: i };
    if (dk.daTamDung()) return { trangThai: 'tam_dung', ketQua, tiepTheo: i };
    try {
      const r = await chay(lo[i], i);
      if (dk.daHuy?.()) return { trangThai: 'huy', ketQua, tiepTheo: i };
      ketQua.push(r);
      onLoXong?.(r, i);
      i++;
    } catch (e) {
      if (dk.daHuy?.()) return { trangThai: 'huy', ketQua, tiepTheo: i };
      if (dk.daTamDung() || laLoiHuy(e)) return { trangThai: 'tam_dung', ketQua, tiepTheo: i };
      return { trangThai: 'loi', ketQua, tiepTheo: i, loi: e };
    }
  }
  return { trangThai: 'xong', ketQua, tiepTheo: lo.length };
}

export type SoBuoc = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface NguCanhSangBuoc {
  soChuDe: number;
  tongCauMaTran: number;
  maTranHopLe: boolean;
  soCauDaSoan: number;
}

/** Có được bấm "Tiếp theo" từ bước này không; lyDo hiện cho thầy cô khi chưa được. */
export function kiemTraSangBuoc(tu: SoBuoc, ctx: NguCanhSangBuoc): { ok: boolean; lyDo?: string } {
  switch (tu) {
    case 1:
      return { ok: true };
    case 2:
      return ctx.soChuDe > 0 ? { ok: true } : { ok: false, lyDo: 'Cần có ít nhất 1 chủ đề (phân tích tài liệu hoặc bấm "Thêm chủ đề") trước khi lập ma trận.' };
    case 3:
      return ctx.tongCauMaTran > 0 ? { ok: true } : { ok: false, lyDo: 'Ma trận chưa có câu nào: hãy nhập số câu hoặc bấm tự phân bổ.' };
    case 4:
      return ctx.maTranHopLe && ctx.tongCauMaTran > 0 ? { ok: true } : { ok: false, lyDo: 'Ma trận còn lỗi: hãy quay lại Bước 3 sửa theo thông báo màu đỏ.' };
    case 5:
    case 6:
      return ctx.soCauDaSoan > 0 ? { ok: true } : { ok: false, lyDo: 'Chưa có câu hỏi nào: hãy bấm "Tạo đề từ ma trận" ở Bước 5.' };
    default:
      return { ok: false, lyDo: 'Đây là bước cuối.' };
  }
}
