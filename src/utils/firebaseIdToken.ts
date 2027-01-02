// Kiểm tra "vé đăng nhập" (Firebase ID token) ở MÁY CHỦ để chỉ người đã đăng nhập mới dùng được các lệnh /api (gọi AI).
// Không cần khóa bí mật: token do Firebase ký, máy chủ kiểm tra chữ ký bằng khóa công khai của Google.
//
// Cách bật (biến môi trường trên Vercel / máy chủ):
//   REQUIRE_LOGIN=1                  bật chế độ bắt buộc đăng nhập
//   FIREBASE_PROJECT_ID=...          (không đặt thì dùng VITE_FIREBASE_PROJECT_ID)
//   ALLOWED_EMAILS=a@gmail.com,b@gmail.com   (tùy chọn, NÊN đặt) chỉ các email này được dùng; luôn yêu cầu email đã xác minh
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';

export const JWKS_MAC_DINH = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

/** Các đường dẫn /api luôn mở (không chứa dữ liệu, không gọi AI). */
export const DUONG_DAN_MO = new Set(['/health', '/queue-status', '/auth-config']);

export interface CauHinhDangNhap {
  batBuoc: boolean;
  projectId: string;
  emailChoPhep: string[]; // chữ thường; rỗng = mọi tài khoản Google đã đăng nhập
  jwksUrl: string;
}

export function docCauHinhDangNhap(env: Record<string, string | undefined>): CauHinhDangNhap {
  const bat = (env.REQUIRE_LOGIN ?? '').trim().toLowerCase();
  return {
    batBuoc: bat === '1' || bat === 'true' || bat === 'yes',
    projectId: (env.FIREBASE_PROJECT_ID || env.VITE_FIREBASE_PROJECT_ID || '').trim(),
    emailChoPhep: (env.ALLOWED_EMAILS ?? '')
      .split(/[\s,;]+/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
    jwksUrl: (env.FIREBASE_JWKS_URL || JWKS_MAC_DINH).trim(),
  };
}

export type KetQuaXacThuc =
  | { ok: true; uid: string; email: string | null }
  | { ok: false; trangThai: 401 | 403 | 503; ma: string; lyDo: string };

export function layBearer(header: string | string[] | undefined): string | null {
  const h = Array.isArray(header) ? header[0] : header;
  if (!h) return null;
  const m = /^Bearer\s+([A-Za-z0-9._~+/=-]+)$/i.exec(h.trim());
  return m ? m[1] : null;
}

const boKhoaTheoUrl = new Map<string, JWTVerifyGetKey>();
function layBoKhoa(url: string): JWTVerifyGetKey {
  let k = boKhoaTheoUrl.get(url);
  if (!k) {
    k = createRemoteJWKSet(new URL(url), { cooldownDuration: 30_000, cacheMaxAge: 3_600_000 });
    boKhoaTheoUrl.set(url, k);
  }
  return k;
}

export async function xacThucIdToken(
  token: string | null,
  cfg: CauHinhDangNhap,
  boKhoa?: JWTVerifyGetKey,
): Promise<KetQuaXacThuc> {
  if (!cfg.projectId) {
    return { ok: false, trangThai: 503, ma: 'thieu_cau_hinh', lyDo: 'Máy chủ bật yêu cầu đăng nhập nhưng chưa khai FIREBASE_PROJECT_ID.' };
  }
  if (!token) return { ok: false, trangThai: 401, ma: 'chua_dang_nhap', lyDo: 'Cần đăng nhập Google để dùng chức năng này.' };
  try {
    const { payload } = await jwtVerify(token, boKhoa ?? layBoKhoa(cfg.jwksUrl), {
      issuer: `https://securetoken.google.com/${cfg.projectId}`,
      audience: cfg.projectId,
      algorithms: ['RS256'],
    });
    const uid = typeof payload.sub === 'string' ? payload.sub : '';
    if (!uid || uid.length > 128) return { ok: false, trangThai: 401, ma: 'token_sai', lyDo: 'Phiên đăng nhập không hợp lệ.' };
    const email = typeof payload.email === 'string' ? payload.email.toLowerCase() : null;
    // Luôn yêu cầu email đã xác minh: chặn tài khoản ẩn danh (không có email) và email tự đăng ký chưa bấm link xác minh.
    if (!email) {
      return { ok: false, trangThai: 403, ma: 'khong_co_email', lyDo: 'Tài khoản này không có email (ví dụ đăng nhập ẩn danh) nên không được dùng ứng dụng.' };
    }
    if (payload.email_verified !== true) {
      return { ok: false, trangThai: 403, ma: 'email_chua_xac_minh', lyDo: `Email ${email} chưa được xác minh. Hãy bấm liên kết trong thư xác minh rồi tải lại trang.` };
    }
    if (cfg.emailChoPhep.length > 0 && !cfg.emailChoPhep.includes(email)) {
      return { ok: false, trangThai: 403, ma: 'email_khong_duoc_phep', lyDo: `Tài khoản ${email} chưa được cấp quyền dùng ứng dụng này.` };
    }
    return { ok: true, uid, email };
  } catch (e) {
    const ma = (e as { code?: string } | null)?.code ?? '';
    if (ma === 'ERR_JWT_EXPIRED') return { ok: false, trangThai: 401, ma: 'het_han', lyDo: 'Phiên đăng nhập đã hết hạn, hãy tải lại trang.' };
    if (ma === 'ERR_JWKS_TIMEOUT') {
      return { ok: false, trangThai: 503, ma: 'khong_lay_duoc_khoa', lyDo: 'Chưa kiểm tra được đăng nhập (mạng tới Google). Thử lại sau ít phút.' };
    }
    if (e instanceof TypeError || /fetch|network|ENOTFOUND|ECONN/i.test(String((e as Error)?.message))) {
      return { ok: false, trangThai: 503, ma: 'khong_lay_duoc_khoa', lyDo: 'Chưa kiểm tra được đăng nhập (mạng tới Google). Thử lại sau ít phút.' };
    }
    return { ok: false, trangThai: 401, ma: 'token_sai', lyDo: 'Phiên đăng nhập không hợp lệ. Hãy đăng nhập lại.' };
  }
}

// Kiểu tối thiểu để không phụ thuộc express khi test
interface Req { method: string; path: string; headers: Record<string, string | string[] | undefined>; emailDaXacThuc?: string | null }
interface Res { status(n: number): Res; json(b: unknown): unknown; setHeader(k: string, v: string): unknown }
type Next = () => void;

/** Gắn bằng app.use('/api', taoMiddlewareDangNhap(cfg)) TRƯỚC express.json() để kẻ lạ không bắt máy chủ đọc dữ liệu lớn. */
export function taoMiddlewareDangNhap(cfg: CauHinhDangNhap, boKhoa?: JWTVerifyGetKey) {
  return async (req: Req, res: Res, next: Next) => {
    if (!cfg.batBuoc) return next();
    if (req.method === 'OPTIONS' || DUONG_DAN_MO.has(req.path)) return next();
    const kq = await xacThucIdToken(layBearer(req.headers.authorization), cfg, boKhoa);
    if (kq.ok) {
      req.emailDaXacThuc = kq.email; // để các bước sau (ví dụ chọn khóa Gemini) biết người dùng là ai
      return next();
    }
    res.setHeader('Cache-Control', 'no-store');
    res.status(kq.trangThai).json({ error: kq.lyDo, code: kq.ma });
  };
}
