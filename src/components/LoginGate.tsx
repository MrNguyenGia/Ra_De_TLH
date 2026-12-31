import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AlertCircle, LogOut, ShieldCheck } from 'lucide-react';
import { AuthPanel, XacMinhEmailPanel } from './AuthPanel.tsx';
import { caiFetchCoToken } from '../utils/authFetch.ts';
import {
  dichLoiFirebase,
  docCauHinhFirebase,
  khoiTaoFirebase,
  type DichVuFirebase,
  type NguoiDung,
} from '../utils/firebaseAdapter.ts';

type TrangThai =
  | { loai: 'kiem-tra' }
  | { loai: 'mo' } // máy chủ không yêu cầu đăng nhập
  | { loai: 'chua-cau-hinh' }
  | { loai: 'cho-dang-nhap'; loi?: string }
  | { loai: 'khong-duoc-phep'; lyDo: string }
  | { loai: 'vao' };

/**
 * Cổng đăng nhập. Chỉ hiện khi máy chủ bật REQUIRE_LOGIN=1 (hỏi qua /api/auth-config).
 * Khi máy chủ không yêu cầu (ví dụ chạy trong AI Studio) thì cho vào thẳng, app chạy như cũ.
 */
export function LoginGate({ children }: { children: ReactNode }) {
  const cauHinh = docCauHinhFirebase(import.meta.env as unknown as Record<string, string | undefined>);
  const dichVuThu = import.meta.env.DEV ? window.__RADE_FIREBASE_TEST__ : undefined;
  const [tt, setTt] = useState<TrangThai>({ loai: 'kiem-tra' });
  const [dv, setDv] = useState<DichVuFirebase | null>(null);
  const [nguoi, setNguoi] = useState<NguoiDung | null>(null);
  const goRef = useRef<(() => void) | null>(null);

  // 1) Hỏi máy chủ có bắt đăng nhập không
  useEffect(() => {
    let huy = false;
    (async () => {
      let bat = false;
      try {
        const r = await fetch('/api/auth-config');
        const j = r.ok ? await r.json() : null;
        bat = Boolean(j && j.batBuoc === true);
      } catch {
        bat = false;
      }
      if (huy) return;
      if (!bat) return setTt({ loai: 'mo' });
      if (!cauHinh && !dichVuThu) return setTt({ loai: 'chua-cau-hinh' });
      try {
        const d = dichVuThu ?? (await khoiTaoFirebase(cauHinh!));
        if (huy) return;
        setDv(d);
        // giữ "Đang kiểm tra…" cho tới khi Firebase báo trạng thái đăng nhập lần đầu (tránh nháy màn đăng nhập)
        d.theoDoi((u) => {
          setNguoi(u);
          setTt((t) => (t.loai === 'kiem-tra' ? { loai: 'cho-dang-nhap' } : t));
        });
      } catch (e) {
        if (!huy) setTt({ loai: 'cho-dang-nhap', loi: dichLoiFirebase(e) });
      }
    })();
    return () => {
      huy = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2) Có người dùng: cài token cho fetch, hỏi máy chủ xem tài khoản có được phép không
  useEffect(() => {
    if (!dv) return;
    if (!nguoi) {
      goRef.current?.();
      goRef.current = null;
      setTt((t) => (t.loai === 'vao' || t.loai === 'khong-duoc-phep' ? { loai: 'cho-dang-nhap' } : t));
      return;
    }
    if (nguoi.daXacMinh === false) {
      // email/mật khẩu chưa xác minh: chưa gọi máy chủ, chờ người dùng bấm link trong thư
      goRef.current?.();
      goRef.current = null;
      setTt((t) => (t.loai === 'vao' || t.loai === 'khong-duoc-phep' ? { loai: 'cho-dang-nhap' } : t));
      return;
    }
    goRef.current?.();
    goRef.current = caiFetchCoToken(() => dv.layToken());
    let huy = false;
    (async () => {
      try {
        const r = await fetch('/api/auth-check');
        if (huy) return;
        if (r.ok) return setTt({ loai: 'vao' });
        const j = await r.json().catch(() => ({}));
        setTt({ loai: 'khong-duoc-phep', lyDo: String(j.error ?? `Máy chủ từ chối (mã ${r.status}).`) });
      } catch {
        if (!huy) setTt({ loai: 'khong-duoc-phep', lyDo: 'Không kết nối được máy chủ. Thử tải lại trang.' });
      }
    })();
    return () => {
      huy = true;
    };
  }, [dv, nguoi]);

  useEffect(() => () => goRef.current?.(), []);

  if (tt.loai === 'mo' || tt.loai === 'vao') return <>{children}</>;

  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 p-4" data-testid="login-gate">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-3">
          <ShieldCheck className="w-7 h-7 text-blue-600 shrink-0" aria-hidden="true" />
          <div>
            <h1 className="text-lg font-semibold text-slate-900">Ra đề Toán – Lí – Hóa</h1>
            <p className="text-sm text-slate-600">Đăng nhập để sử dụng.</p>
          </div>
        </div>

        {tt.loai === 'kiem-tra' ? <p className="text-sm text-slate-600" data-testid="gate-dang-kiem-tra">Đang kiểm tra…</p> : null}

        {tt.loai === 'chua-cau-hinh' ? (
          <p className="text-sm text-amber-900 bg-amber-50 border border-amber-300 rounded-lg p-3" data-testid="gate-chua-cau-hinh">
            Máy chủ yêu cầu đăng nhập nhưng trang chưa có cấu hình Firebase. Người quản trị cần thêm 4 biến{' '}
            <code>VITE_FIREBASE_*</code> trên Vercel rồi Redeploy.
          </p>
        ) : null}

        {tt.loai === 'cho-dang-nhap' && !nguoi && dv ? (
          <div className="space-y-2">
            <AuthPanel dv={dv} testIdGoogle="gate-dang-nhap" onNguoi={setNguoi} />
            {tt.loi ? (
              <p className="flex items-start gap-2 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg p-3" role="alert" data-testid="gate-loi">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
                {tt.loi}
              </p>
            ) : null}
          </div>
        ) : null}

        {nguoi && dv && nguoi.daXacMinh === false ? <XacMinhEmailPanel dv={dv} nguoi={nguoi} onNguoi={setNguoi} /> : null}

        {nguoi && nguoi.daXacMinh !== false && tt.loai === 'cho-dang-nhap' ? <p className="text-sm text-slate-600">Đang xác nhận tài khoản…</p> : null}

        {tt.loai === 'khong-duoc-phep' ? (
          <div className="space-y-2">
            <p className="flex items-start gap-2 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg p-3" role="alert" data-testid="gate-khong-duoc-phep">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
              {tt.lyDo}
            </p>
            <button
              type="button"
              onClick={() => void dv?.dangXuat()}
              data-testid="gate-dang-xuat"
              className="btn-ghost px-3 py-1.5 text-sm cursor-pointer inline-flex items-center gap-2"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              Đăng xuất để dùng tài khoản khác
            </button>
          </div>
        ) : null}
      </div>
    </main>
  );
}
