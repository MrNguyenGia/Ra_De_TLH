// Tự gắn "vé đăng nhập" (Authorization: Bearer ...) vào mọi lệnh gọi /api của app, để các nơi gọi fetch('/api/...')
// trong code không phải sửa từng chỗ. Chỉ gắn cho cùng tên miền và đường dẫn /api/ (không gắn cho nơi khác).
import { DUONG_DAN_MO } from './firebaseIdToken.ts';
import { ganFetch } from './apiFetchAnToan.ts';

export type LayToken = () => Promise<string | null>;

function duongDanApi(input: RequestInfo | URL, goc: string): string | null {
  try {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const u = new URL(raw, goc);
    if (u.origin !== new URL(goc).origin) return null;
    if (!u.pathname.startsWith('/api/')) return null;
    return u.pathname.slice('/api'.length);
  } catch {
    return null;
  }
}

/** Cài vào globalThis.fetch (hoặc đối tượng truyền vào). Trả hàm gỡ bỏ, trả lại fetch gốc. */
export function caiFetchCoToken(
  layToken: LayToken,
  moi: { fetch: typeof fetch; location: { href: string } } = globalThis as unknown as { fetch: typeof fetch; location: { href: string } },
): () => void {
  const goc = moi.fetch;
  const bao: typeof fetch = async (input, init) => {
    const dd = duongDanApi(input, moi.location.href);
    if (dd === null || DUONG_DAN_MO.has(dd)) return goc.call(moi, input, init);
    const headers = new Headers(init?.headers ?? (typeof input === 'object' && 'headers' in input ? (input as Request).headers : undefined));
    if (!headers.has('Authorization')) {
      let token: string | null = null;
      try {
        token = await layToken();
      } catch {
        token = null;
      }
      if (token) headers.set('Authorization', `Bearer ${token}`);
    }
    return goc.call(moi, input, { ...init, headers });
  };
  return ganFetch(moi, bao);
}
