// Quét hình cho đề có chữ (Bước 12): Word/PDF có chữ không kèm ảnh hình dùng được (PDF; hình EMF/WMF hoặc hình vẽ bằng
// công cụ Shape của Word) thì lấy ẢNH TRANG của bản PDF làm nguồn để AI vẽ lại hình thành TikZ.
// Ở đây chỉ có phần tính toán thuần: nhận ra câu nhắc tới hình và tìm trang PDF chứa câu đó.

import type { CauHoi } from '../types/exam.ts';
import type { AnhNhap } from './examImport.ts';
import type { BaoCaoCauNhap } from './examImportClient.ts';

/** Bỏ dấu, chữ thường: để so khớp chữ PDF với chữ Word dù khác kiểu gõ dấu. */
export function boDau(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase();
}

const MAU_CO_HINH: RegExp[] = [
  /(?:như|trong|ở|theo|xem|quan sát|dựa vào)\s+hình(?!\s*(?:chữ nhật|vuông|thang|bình hành|thoi|tròn|chóp|lăng trụ|hộp|cầu|nón|trụ|tam giác|học|thức|phẳng|elip|cánh))/i,
  /hình\s*(?:vẽ|bên|dưới|trên|sau|ảnh|\d+)/i,
  /\((?:H|Hình)\s*\d+\)/i,
  /\bcho\s+(?:đồ thị|biểu đồ|sơ đồ|mạch điện|bảng số liệu)/i,
  /(?:đồ thị|biểu đồ|sơ đồ|mạch điện)\s+(?:dưới đây|sau đây|bên|ở hình)/i,
  /(?:đồ thị|biểu đồ|sơ đồ|mạch điện)[^.?!\n]{0,60}\bhình\b/i,
];

/** Câu nhắc tới một hình/đồ thị nhìn thấy trong đề (không tính "đồ thị hàm số" nói chung). */
export function phatHienCoHinh(q: Pick<CauHoi, 'noiDung' | 'phuongAn'>): boolean {
  const t = `${q.noiDung ?? ''}\n${(q.phuongAn ?? []).join('\n')}`;
  return MAU_CO_HINH.some((re) => re.test(t));
}

function gonChu(s: string): string {
  return boDau(s).replace(/[^a-z0-9]/g, '');
}

/** Bỏ phần "Câu k." ở đầu và các thẻ [NB]/(TH)... để lấy đoạn chữ đặc trưng của câu. */
function doanDauCau(noiDung: string, n = 22): string {
  const s = String(noiDung ?? '')
    .replace(/^\s*(?:c[âa]u|bài)\s*\d+\s*[.:)]?\s*/i, '')
    .replace(/[([]\s*(?:NB|TH|VDC|VD)\s*[)\]]/g, '')
    .replace(/\$[^$]*\$/g, ' ');
  return gonChu(s).slice(0, n);
}

/**
 * Tìm các trang (từ 0) của PDF chứa câu này: trang bắt đầu câu và, nếu câu bắt đầu ở cuối trang, cả trang kế tiếp.
 * Ưu tiên khớp "Câu k" rồi đối chiếu đoạn đầu câu; không thấy thì thử đoạn đầu câu trên mọi trang.
 */
export function timTrangCuaCau(so: number, noiDung: string, trangVanBan: ReadonlyArray<string>): number[] {
  if (trangVanBan.length === 0) return [];
  const doan = doanDauCau(noiDung);
  const dauCau = new RegExp(`(?:^|[^a-z0-9])(?:cau|bai)\\s*${so}\\s*[.:)]`, 'g');
  const trangBoDau = trangVanBan.map((t) => boDau(t));
  const ungVien: Array<{ trang: number; viTri: number }> = [];
  trangBoDau.forEach((t, i) => {
    dauCau.lastIndex = 0;
    const m = dauCau.exec(t);
    if (m) ungVien.push({ trang: i, viTri: m.index });
  });
  let chon: { trang: number; viTri: number } | undefined;
  if (ungVien.length === 1) chon = ungVien[0];
  else if (ungVien.length > 1 && doan.length >= 8) chon = ungVien.find((u) => gonChu(trangVanBan[u.trang]).includes(doan)) ?? ungVien[0];
  else if (ungVien.length > 1) chon = ungVien[0];
  if (!chon && doan.length >= 8) {
    const i = trangVanBan.findIndex((t) => gonChu(t).includes(doan));
    if (i >= 0) chon = { trang: i, viTri: Math.max(0, trangBoDau[i].indexOf(doan.slice(0, 8))) };
  }
  if (!chon) return [];
  const kq = [chon.trang];
  const dai = Math.max(1, trangVanBan[chon.trang].length);
  if (chon.viTri / dai > 0.7 && chon.trang + 1 < trangVanBan.length) kq.push(chon.trang + 1);
  return kq;
}

export interface NguonQuetHinh {
  /** Chữ từng trang PDF, cùng thứ tự với trangHinh. */
  trangVanBan: string[];
  trangHinh: AnhNhap[];
}

export interface KetQuaQuetHinh {
  bao: BaoCaoCauNhap[];
  /** Chỉ số trang PDF cần dùng cho từng câu (rỗng = không có). */
  trangCuaCau: number[][];
  /** Số câu được đánh dấu có hình nhờ nội dung câu (không có dấu hình trong tệp). */
  soCauPhatHien: number;
}

/**
 * Với các câu có hình mà không có ảnh gốc dùng được: đánh dấu câu có hình (nếu nội dung nhắc tới hình)
 * và gắn trang PDF chứa câu để làm ảnh nguồn vẽ lại.
 */
export function quetHinhTuTrang(
  questions: ReadonlyArray<Pick<CauHoi, 'noiDung' | 'phuongAn'>>,
  bao: ReadonlyArray<BaoCaoCauNhap>,
  nguon: NguonQuetHinh,
): KetQuaQuetHinh {
  let soCauPhatHien = 0;
  const trangCuaCau: number[][] = [];
  const baoMoi = bao.map((b, i) => {
    trangCuaCau[i] = [];
    if ((b.hinhGoc?.length ?? 0) > 0) return b;
    const q = questions[i];
    if (!q) return b;
    const coHinh = !!b.coHinh || phatHienCoHinh(q);
    if (!coHinh) return b;
    const trang = timTrangCuaCau(b.so, q.noiDung, nguon.trangVanBan);
    trangCuaCau[i] = trang;
    if (!b.coHinh) soCauPhatHien++;
    return { ...b, coHinh: true, canXem: true };
  });
  return { bao: baoMoi, trangCuaCau, soCauPhatHien };
}
