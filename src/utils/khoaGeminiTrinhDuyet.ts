// Phía TRÌNH DUYỆT: nhớ khóa Gemini riêng của người dùng trên máy họ và tự gắn vào mọi lệnh /api của app.
// Khóa chỉ nằm trong localStorage của trình duyệt này; không gửi lên Firebase, không lưu trên máy chủ.
import { HEADER_KHOA_GEMINI, chuanHoaKhoaDan, dinhDangKhoaHopLe } from './khoaGeminiDinhDang.ts';

export const KHOA_LUU_TRU = 'rade.geminiKey.v1';

interface KhoLuu { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

let boNho: string | null = null; // dự phòng khi trình duyệt chặn localStorage (chế độ riêng tư...)

function kho(): KhoLuu | null {
  try {
    return (globalThis as unknown as { localStorage?: KhoLuu }).localStorage ?? null;
  } catch {
    return null;
  }
}

export function docKhoaDaLuu(k: KhoLuu | null = kho()): string | null {
  try {
    const v = k?.getItem(KHOA_LUU_TRU) ?? boNho;
    const sach = chuanHoaKhoaDan(v ?? '');
    return sach && dinhDangKhoaHopLe(sach) ? sach : null;
  } catch {
    return boNho;
  }
}

/** Lưu khóa. Trả về false nếu khóa sai dạng. */
export function luuKhoa(khoaDan: string, k: KhoLuu | null = kho()): boolean {
  const sach = chuanHoaKhoaDan(khoaDan);
  if (!dinhDangKhoaHopLe(sach)) return false;
  boNho = sach;
  try {
    k?.setItem(KHOA_LUU_TRU, sach);
  } catch {
    // chỉ giữ trong bộ nhớ của tab
  }
  return true;
}

export function xoaKhoa(k: KhoLuu | null = kho()): void {
  boNho = null;
  try {
    k?.removeItem(KHOA_LUU_TRU);
  } catch {
    // bỏ qua
  }
}

const MAU_KHOA_SAI = /API key not valid|API_KEY_INVALID|API key expired|invalid api key/i;

function laApiCungNguon(input: RequestInfo | URL, goc: string): boolean {
  try {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const u = new URL(raw, goc);
    return u.origin === new URL(goc).origin && u.pathname.startsWith('/api/');
  } catch {
    return false;
  }
}

/**
 * Gắn header x-gemini-key vào mọi lệnh /api cùng tên miền khi người dùng đã lưu khóa; và đổi lỗi "API key not valid"
 * của Google thành lời nhắn tiếng Việt. Cài một lần. Trả hàm gỡ.
 */
export function caiFetchCoKhoaGemini(
  layKhoa: () => string | null = () => docKhoaDaLuu(),
  moi: { fetch: typeof fetch; location: { href: string } } = globalThis as unknown as { fetch: typeof fetch; location: { href: string } },
): () => void {
  if ((moi.fetch as unknown as { __khoaGemini?: boolean }).__khoaGemini) return () => {};
  const goc = moi.fetch;
  const bao: typeof fetch = async (input, init) => {
    if (!laApiCungNguon(input, moi.location.href)) return goc(input, init);
    const headers = new Headers(init?.headers ?? (typeof input === 'object' && 'headers' in input ? (input as Request).headers : undefined));
    if (!headers.has(HEADER_KHOA_GEMINI)) {
      const khoa = layKhoa();
      if (khoa) headers.set(HEADER_KHOA_GEMINI, khoa);
    }
    const res = await goc(input, { ...init, headers });
    if (res.ok) return res;
    const kieu = (res.headers.get('content-type') || '').toLowerCase();
    if (!kieu.includes('json')) return res;
    try {
      const j = (await res.clone().json()) as { error?: unknown; code?: unknown };
      if (typeof j.error === 'string' && MAU_KHOA_SAI.test(j.error)) {
        return new Response(
          JSON.stringify({
            code: 'khoa_gemini_sai',
            error: 'Google không chấp nhận khóa Gemini của bạn (sai hoặc đã bị thu hồi). Hãy bấm nút "Khóa Gemini" để dán khóa mới (aistudio.google.com/apikey).',
          }),
          { status: res.status, statusText: res.statusText, headers: { 'Content-Type': 'application/json; charset=utf-8' } },
        );
      }
    } catch {
      // không phải JSON hợp lệ: trả nguyên
    }
    return res;
  };
  (bao as unknown as { __khoaGemini?: boolean }).__khoaGemini = true;
  moi.fetch = bao;
  return () => {
    if (moi.fetch === bao) moi.fetch = goc;
  };
}
