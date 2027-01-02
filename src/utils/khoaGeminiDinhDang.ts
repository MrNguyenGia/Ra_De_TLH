// Quy ước chung (giao diện + máy chủ) cho "khóa Gemini riêng của người dùng".
// Khóa đi kèm mỗi lệnh /api qua header này; máy chủ chỉ dùng cho đúng lệnh đó, không lưu, không ghi log.
export const HEADER_KHOA_GEMINI = 'x-gemini-key';

/** Khóa từ Google AI Studio thường dạng "AIza..." (39 ký tự). Chỉ kiểm tra hình dạng để chặn nhầm lẫn, không đoán đúng/sai. */
export function dinhDangKhoaHopLe(khoa: string): boolean {
  return /^[A-Za-z0-9_-]{20,128}$/.test(khoa);
}

/** Bỏ khoảng trắng/xuống dòng/dấu ngoặc kép thừa khi người dùng dán khóa. */
export function chuanHoaKhoaDan(raw: string): string {
  return (raw ?? '').trim().replace(/^["'`]+|["'`]+$/g, '').replace(/\s+/g, '');
}

/** Hiện khóa dạng che: AIza…k3Fw */
export function cheKhoa(khoa: string): string {
  if (khoa.length <= 8) return '••••';
  return `${khoa.slice(0, 4)}…${khoa.slice(-4)}`;
}
