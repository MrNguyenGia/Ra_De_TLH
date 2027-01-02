// Phía MÁY CHỦ: quyết định mỗi lệnh /api dùng khóa Gemini nào.
//
// Biến môi trường (Vercel / máy chủ):
//   REQUIRE_USER_KEY=1        bật chế độ "mỗi người dùng khóa Gemini của chính họ"
//   OWNER_EMAILS=a@gmail.com  (tùy chọn) email được dùng khóa GEMINI_API_KEY của máy chủ; cần REQUIRE_LOGIN=1 để biết email
//
// Quy tắc (khi REQUIRE_USER_KEY=1):
//   - Có header x-gemini-key hợp lệ  -> dùng khóa đó (cả chủ lẫn người khác)
//   - Không có khóa, email thuộc OWNER_EMAILS -> dùng khóa máy chủ
//   - Còn lại -> từ chối 403, mã can_khoa_gemini
// Khi REQUIRE_USER_KEY không bật: dùng khóa máy chủ như trước (header nếu có và hợp lệ vẫn được ưu tiên).
import { createHash } from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import { DUONG_DAN_MO } from './firebaseIdToken.ts';
import { GeminiQueue, type GeminiQueueOptions } from './geminiQueue.ts';
import { HEADER_KHOA_GEMINI, dinhDangKhoaHopLe } from './khoaGeminiDinhDang.ts';

export interface CauHinhKhoaRieng {
  yeuCauKhoaRieng: boolean;
  chuSoHuu: string[]; // email chữ thường
}

export function docCauHinhKhoaRieng(env: Record<string, string | undefined>): CauHinhKhoaRieng {
  const bat = (env.REQUIRE_USER_KEY ?? '').trim().toLowerCase();
  return {
    yeuCauKhoaRieng: bat === '1' || bat === 'true' || bat === 'yes',
    chuSoHuu: (env.OWNER_EMAILS ?? '')
      .split(/[\s,;]+/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  };
}

export type NguonKhoa = 'rieng' | 'chung' | 'thieu' | 'sai_dinh_dang';

export function quyetDinhNguonKhoa(
  cfg: CauHinhKhoaRieng,
  email: string | null | undefined,
  headerKhoa: string | string[] | undefined,
): { nguon: NguonKhoa; khoa: string | null } {
  const raw = Array.isArray(headerKhoa) ? headerKhoa[0] : headerKhoa;
  const khoa = (raw ?? '').trim();
  if (khoa) {
    if (!dinhDangKhoaHopLe(khoa)) return { nguon: 'sai_dinh_dang', khoa: null };
    return { nguon: 'rieng', khoa };
  }
  if (!cfg.yeuCauKhoaRieng) return { nguon: 'chung', khoa: null };
  if (email && cfg.chuSoHuu.includes(email.toLowerCase())) return { nguon: 'chung', khoa: null };
  return { nguon: 'thieu', khoa: null };
}

/** Dấu vân tay ngắn của khóa (không thể suy ngược ra khóa) dùng làm tên ngăn riêng trong bộ nhớ. */
export function dauVanTayKhoa(khoa: string): string {
  return createHash('sha256').update(khoa).digest('hex').slice(0, 16);
}

export interface NganKhoa {
  queue: GeminiQueue;
  daHetModel: Set<string>;
  lanCuoi: number;
}

/** Mỗi khóa riêng có hàng đợi (giới hạn lượt/phút) và danh sách "model đã hết hạn mức ngày" của riêng nó, để người này hết hạn mức không ảnh hưởng người khác. */
export class KhoNganTheoKhoa {
  private readonly map = new Map<string, NganKhoa>();
  constructor(
    private readonly tao: () => GeminiQueue,
    private readonly toiDa = 200,
    private readonly now: () => number = Date.now,
  ) {}
  lay(dauVanTay: string): NganKhoa {
    let n = this.map.get(dauVanTay);
    if (!n) {
      if (this.map.size >= this.toiDa) {
        let cuNhat: string | null = null;
        let t = Infinity;
        for (const [k, v] of this.map) if (v.lanCuoi < t) { t = v.lanCuoi; cuNhat = k; }
        if (cuNhat) this.map.delete(cuNhat);
      }
      n = { queue: this.tao(), daHetModel: new Set(), lanCuoi: this.now() };
      this.map.set(dauVanTay, n);
    }
    n.lanCuoi = this.now();
    return n;
  }
  get soLuong(): number { return this.map.size; }
}

export interface NguCanhGemini {
  nguon: NguonKhoa;
  khoa: string | null;
  queue: GeminiQueue | null; // null = dùng hàng đợi mặc định của máy chủ
  daHetModel: Set<string> | null;
}

export const nguCanhGemini = new AsyncLocalStorage<NguCanhGemini>();

/** Đường dẫn /api không cần khóa Gemini (không gọi AI). */
export const DUONG_DAN_KHONG_CAN_KHOA = new Set<string>([...DUONG_DAN_MO, '/auth-check', '/khoa-trang-thai']);

interface Req { method: string; path: string; headers: Record<string, string | string[] | undefined>; emailDaXacThuc?: string | null }
interface Res { status(n: number): Res; json(b: unknown): unknown; setHeader(k: string, v: string): unknown }

export const LOI_CAN_KHOA =
  'Ứng dụng này yêu cầu dùng khóa Gemini của chính bạn. Hãy bấm nút "Khóa Gemini" để dán khóa (lấy miễn phí tại aistudio.google.com/apikey).';
export const LOI_KHOA_SAI_DINH_DANG = 'Khóa Gemini không đúng dạng (chỉ gồm chữ, số, dấu gạch; dài 20–128 ký tự). Hãy dán lại khóa.';

/**
 * Gắn SAU express.json() (để ngữ cảnh không bị mất khi đọc dữ liệu gửi lên) và SAU middleware đăng nhập.
 * Đặt ngữ cảnh cho cả lượt xử lý: getGeminiClient() và hàng đợi đọc từ đây.
 */
export function taoMiddlewareKhoaRieng(cfg: CauHinhKhoaRieng, kho: KhoNganTheoKhoa) {
  return (req: Req, res: Res, next: () => void) => {
    const q = quyetDinhNguonKhoa(cfg, req.emailDaXacThuc, req.headers[HEADER_KHOA_GEMINI]);
    if (q.nguon === 'sai_dinh_dang') {
      res.setHeader('Cache-Control', 'no-store');
      res.status(400).json({ error: LOI_KHOA_SAI_DINH_DANG, code: 'khoa_gemini_sai_dinh_dang' });
      return;
    }
    if (q.nguon === 'thieu' && !DUONG_DAN_KHONG_CAN_KHOA.has(req.path)) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(403).json({ error: LOI_CAN_KHOA, code: 'can_khoa_gemini' });
      return;
    }
    if (q.nguon === 'rieng' && q.khoa) {
      const ngan = kho.lay(dauVanTayKhoa(q.khoa));
      nguCanhGemini.run({ nguon: 'rieng', khoa: q.khoa, queue: ngan.queue, daHetModel: ngan.daHetModel }, next);
      return;
    }
    nguCanhGemini.run({ nguon: q.nguon, khoa: null, queue: null, daHetModel: null }, next);
  };
}

/** Trả lời /api/khoa-trang-thai cho giao diện. */
export function trangThaiKhoaChoGiaoDien(cfg: CauHinhKhoaRieng, email: string | null | undefined) {
  const dungKhoaChung = !cfg.yeuCauKhoaRieng || Boolean(email && cfg.chuSoHuu.includes(email.toLowerCase()));
  return { yeuCau: cfg.yeuCauKhoaRieng, dungKhoaChung };
}

export type { GeminiQueueOptions };
