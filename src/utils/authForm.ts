// Kiểm tra form đăng nhập/đăng ký bằng email trước khi gửi lên Firebase (chạy ở trình duyệt, thuần logic để dễ test).
export type CheDoEmail = 'dang-nhap' | 'dang-ky';

export const MAT_KHAU_TOI_THIEU = 8;

export function chuanHoaEmail(s: string): string {
  return s.trim().toLowerCase();
}

export function emailHopLe(s: string): boolean {
  const e = chuanHoaEmail(s);
  return e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
}

export function matKhauManhDu(s: string): boolean {
  return s.length >= MAT_KHAU_TOI_THIEU && /[A-Za-zÀ-ỹ]/.test(s) && /\d/.test(s);
}

/** Trả thông báo lỗi tiếng Việt, hoặc null nếu hợp lệ. */
export function kiemTraFormEmail(che: CheDoEmail, email: string, matKhau: string, nhapLai = ''): string | null {
  if (!email.trim()) return 'Hãy nhập email.';
  if (!emailHopLe(email)) return 'Địa chỉ email chưa đúng (ví dụ: ten@gmail.com).';
  if (!matKhau) return 'Hãy nhập mật khẩu.';
  if (che === 'dang-ky') {
    if (!matKhauManhDu(matKhau)) return `Mật khẩu cần ít nhất ${MAT_KHAU_TOI_THIEU} ký tự, gồm cả chữ và số.`;
    if (matKhau !== nhapLai) return 'Hai lần nhập mật khẩu chưa giống nhau.';
  }
  return null;
}
