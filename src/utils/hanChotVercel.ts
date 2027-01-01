// Vercel (gói Hobby) cắt hàm sau tối đa 300 giây và trả về MỘT TRANG CHỮ THƯỜNG ("An error occurred with your deployment ...
// FUNCTION_INVOCATION_TIMEOUT"), không phải JSON. Giao diện đọc bằng res.json() nên báo "Unexpected token 'A' ... is not valid JSON".
// Middleware này đặt "hạn chót" ngắn hơn giới hạn của Vercel: quá hạn thì tự trả JSON 504 có lời nhắn tiếng Việt,
// để giao diện biết chia nhỏ lô và thử lại thay vì báo lỗi khó hiểu.
import type { IncomingMessage, ServerResponse } from 'node:http';

export const HAN_CHOT_VERCEL_MAC_DINH_MS = 280_000;
export const MA_HET_GIO = 'het_gio_may_chu';
export const LOI_HET_GIO =
  'Máy chủ chạy quá lâu cho một lượt (giới hạn 300 giây của Vercel) nên đã dừng. Hãy bấm "Tạo tiếp phần còn lại" hoặc giảm số câu mỗi lần; app sẽ tự chia nhỏ lô khi thử lại.';

/** Đọc hạn chót (mili giây) từ môi trường: RA_DE_HAN_CHOT_MS nếu có; trên Vercel mặc định 280000; nơi khác: không đặt (0). */
export function docHanChotMs(env: Record<string, string | undefined>): number {
  const raw = Number(env.RA_DE_HAN_CHOT_MS);
  if (Number.isFinite(raw) && raw >= 0 && env.RA_DE_HAN_CHOT_MS !== undefined && env.RA_DE_HAN_CHOT_MS !== '') return Math.floor(raw);
  return env.VERCEL ? HAN_CHOT_VERCEL_MAC_DINH_MS : 0;
}

type Req = IncomingMessage;
type Res = ServerResponse & {
  status?: (n: number) => Res;
  json?: (b: unknown) => Res;
  send?: (b: unknown) => Res;
};

/** hanMs <= 0: không làm gì. Luồng đã bắt đầu trả dữ liệu (ví dụ SSE) thì không bị cắt. */
export function taoMiddlewareHanChot(hanMs: number) {
  return (_req: Req, res: Res, next: () => void): void => {
    if (!(hanMs > 0)) return next();
    const timer = setTimeout(() => {
      if (res.headersSent || res.writableEnded) return;
      const body = JSON.stringify({ error: LOI_HET_GIO, code: MA_HET_GIO });
      res.statusCode = 504;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Length', Buffer.byteLength(body));
      res.end(body);
      // Sau hạn chót, mã xử lý chậm có thể còn gọi res.status().json(): biến các lệnh đó thành vô hại (không ném lỗi, không làm sập hàm).
      const vo = () => res;
      res.status = vo;
      res.json = vo;
      res.send = vo;
    }, hanMs);
    if (typeof timer.unref === 'function') timer.unref();
    const xoa = () => clearTimeout(timer);
    res.on('finish', xoa);
    res.on('close', xoa);
    next();
  };
}
