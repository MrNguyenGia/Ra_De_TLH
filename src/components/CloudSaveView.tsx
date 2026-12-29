import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Cloud, CloudDownload, CloudUpload, LogIn, LogOut, Trash2 } from 'lucide-react';
import {
  DANH_SACH_KHOA,
  docThongTinSaoLuu,
  khoiPhucTuMay,
  saoLuuLenMay,
  xoaSaoLuuTrenMay,
} from '../utils/cloudStore.ts';
import {
  dichLoiFirebase,
  docCauHinhFirebase,
  khoiTaoFirebase,
  type DichVuFirebase,
  type NguoiDung,
} from '../utils/firebaseAdapter.ts';

declare global {
  interface Window {
    /** Chỉ dùng khi chạy thử (npm run dev): cho phép thay Firebase bằng bản giả. Bản build không có đường này. */
    __RADE_FIREBASE_TEST__?: DichVuFirebase;
  }
}

function dinhDangGio(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('vi-VN');
}

export function CloudSaveView() {
  const cauHinh = docCauHinhFirebase(import.meta.env as unknown as Record<string, string | undefined>);
  const dichVuThu = import.meta.env.DEV ? window.__RADE_FIREBASE_TEST__ : undefined;
  const daCauHinh = Boolean(cauHinh || dichVuThu);

  const [dichVu, setDichVu] = useState<DichVuFirebase | null>(dichVuThu ?? null);
  const [nguoiDung, setNguoiDung] = useState<NguoiDung | null>(null);
  const [dangTai, setDangTai] = useState(daCauHinh); // đang khởi tạo / chờ biết trạng thái đăng nhập
  const [dangLam, setDangLam] = useState(false);
  const [thongBao, setThongBao] = useState<string | null>(null);
  const [loi, setLoi] = useState<string | null>(null);
  const [banTrenMang, setBanTrenMang] = useState<{ capNhat: string; soKhoa: number } | null | undefined>(undefined);
  const huyRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!daCauHinh) return;
    let huy = false;
    (async () => {
      try {
        const dv = dichVuThu ?? (await khoiTaoFirebase(cauHinh!));
        if (huy) return;
        setDichVu(dv);
        huyRef.current = dv.theoDoi((u) => {
          setNguoiDung(u);
          setDangTai(false);
        });
      } catch (e) {
        if (!huy) {
          setLoi(dichLoiFirebase(e));
          setDangTai(false);
        }
      }
    })();
    return () => {
      huy = true;
      huyRef.current?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const napThongTin = useCallback(async () => {
    if (!dichVu || !nguoiDung) return;
    try {
      setBanTrenMang(await docThongTinSaoLuu(dichVu.kho, nguoiDung.uid));
    } catch (e) {
      setLoi(dichLoiFirebase(e));
      setBanTrenMang(null);
    }
  }, [dichVu, nguoiDung]);

  useEffect(() => {
    setBanTrenMang(undefined);
    void napThongTin();
  }, [napThongTin]);

  const chay = async (viec: () => Promise<void>) => {
    setDangLam(true);
    setLoi(null);
    setThongBao(null);
    try {
      await viec();
    } catch (e) {
      setLoi(dichLoiFirebase(e));
    } finally {
      setDangLam(false);
    }
  };

  const dangNhap = () =>
    chay(async () => {
      await dichVu!.dangNhapGoogle();
    });
  const dangXuat = () =>
    chay(async () => {
      await dichVu!.dangXuat();
      setBanTrenMang(undefined);
    });
  const luuLen = () =>
    chay(async () => {
      const kq = await saoLuuLenMay(dichVu!.kho, nguoiDung!.uid, localStorage);
      setThongBao(
        `Đã lưu ${kq.soKhoa} mục lên mạng lúc ${dinhDangGio(kq.thoiDiem)}.` +
          (kq.boQua.length ? ` Bỏ qua ${kq.boQua.length} mục vì quá lớn.` : ''),
      );
      await napThongTin();
    });
  const taiVe = () =>
    chay(async () => {
      const ok = window.confirm(
        'Khôi phục sẽ GHI ĐÈ đề đang soạn, cấu hình và kho mẫu trên máy này bằng bản trên mạng. Thầy chắc chắn chứ?',
      );
      if (!ok) return;
      const kq = await khoiPhucTuMay(dichVu!.kho, nguoiDung!.uid, localStorage);
      if (kq.khongCoBan) {
        setThongBao('Trên mạng chưa có bản sao lưu nào. Hãy bấm "Lưu lên mạng" trước.');
        return;
      }
      setThongBao(`Đã khôi phục ${kq.soKhoa} mục. Đang tải lại trang…`);
      window.setTimeout(() => window.location.reload(), 900);
    });
  const xoaBan = () =>
    chay(async () => {
      if (!window.confirm('Xóa toàn bộ bản sao lưu của thầy trên mạng? (Dữ liệu trên máy này vẫn giữ nguyên.)')) return;
      await xoaSaoLuuTrenMay(dichVu!.kho, nguoiDung!.uid);
      setThongBao('Đã xóa bản sao lưu trên mạng.');
      await napThongTin();
    });

  return (
    <section className="space-y-4" data-testid="cloud-save-view">
      <header className="flex items-start gap-3">
        <Cloud className="w-6 h-6 text-sky-600 shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Lưu trên mạng (Firebase)</h2>
          <p className="text-sm text-slate-600">
            Sao lưu đề đang soạn, cấu hình và kho mẫu của thầy lên tài khoản Google riêng, để mở lại trên điện thoại hoặc máy
            khác. Dữ liệu chấm điểm và thông tin học sinh <strong>không bao giờ</strong> được tải lên.
          </p>
        </div>
      </header>

      {!daCauHinh ? (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900" data-testid="cloud-chua-cau-hinh">
          <p className="font-medium">Chưa kết nối Firebase.</p>
          <p className="mt-1">
            Cần thêm 4 biến môi trường <code>VITE_FIREBASE_API_KEY</code>, <code>VITE_FIREBASE_AUTH_DOMAIN</code>,{' '}
            <code>VITE_FIREBASE_PROJECT_ID</code>, <code>VITE_FIREBASE_APP_ID</code> (trong Vercel: Settings → Environment
            Variables) rồi Redeploy. Xem tài liệu hướng dẫn từng bước.
          </p>
        </div>
      ) : dangTai ? (
        <p className="text-sm text-slate-600" data-testid="cloud-dang-tai">Đang kết nối…</p>
      ) : !nguoiDung ? (
        <div className="space-y-2">
          <button
            type="button"
            onClick={dangNhap}
            disabled={dangLam || !dichVu}
            data-testid="cloud-dang-nhap"
            className="btn-primary px-4 py-2 text-sm cursor-pointer inline-flex items-center gap-2 disabled:opacity-50"
          >
            <LogIn className="w-4 h-4" aria-hidden="true" />
            Đăng nhập bằng Google
          </button>
          <p className="text-xs text-slate-500">Chỉ dùng để tạo ngăn lưu riêng của thầy. Không ai khác đọc được dữ liệu này.</p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
            <span data-testid="cloud-email">
              Đã đăng nhập: <strong>{nguoiDung.email ?? nguoiDung.ten ?? nguoiDung.uid}</strong>
            </span>
            <button type="button" onClick={dangXuat} disabled={dangLam} className="btn-ghost px-2.5 py-1 text-xs cursor-pointer inline-flex items-center gap-1" data-testid="cloud-dang-xuat">
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              Đăng xuất
            </button>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-3 text-sm" data-testid="cloud-ban-tren-mang">
            {banTrenMang === undefined ? (
              'Đang kiểm tra bản sao lưu…'
            ) : banTrenMang === null ? (
              'Chưa có bản sao lưu nào trên mạng.'
            ) : (
              <>Bản sao lưu gần nhất: <strong>{dinhDangGio(banTrenMang.capNhat)}</strong> ({banTrenMang.soKhoa} mục).</>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <button type="button" onClick={luuLen} disabled={dangLam} data-testid="cloud-luu-len" className="btn-primary px-4 py-2 text-sm cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-50">
              <CloudUpload className="w-4 h-4" aria-hidden="true" />
              Lưu lên mạng
            </button>
            <button type="button" onClick={taiVe} disabled={dangLam} data-testid="cloud-khoi-phuc" className="btn-ghost px-4 py-2 text-sm cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-50">
              <CloudDownload className="w-4 h-4" aria-hidden="true" />
              Khôi phục từ mạng
            </button>
            <button type="button" onClick={xoaBan} disabled={dangLam} data-testid="cloud-xoa" className="btn-ghost px-4 py-2 text-sm cursor-pointer inline-flex items-center justify-center gap-2 text-red-700 disabled:opacity-50">
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              Xóa bản trên mạng
            </button>
          </div>

          <details className="text-xs text-slate-600">
            <summary className="cursor-pointer">Những mục được sao lưu</summary>
            <ul className="list-disc pl-5 mt-1 space-y-0.5">
              {DANH_SACH_KHOA.map((k) => (
                <li key={k.khoa}>{k.nhan}</li>
              ))}
            </ul>
          </details>
        </div>
      )}

      {thongBao ? (
        <p className="flex items-start gap-2 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-3" role="status" data-testid="cloud-thong-bao">
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          {thongBao}
        </p>
      ) : null}
      {loi ? (
        <p className="flex items-start gap-2 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg p-3" role="alert" data-testid="cloud-loi">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          {loi}
        </p>
      ) : null}
    </section>
  );
}
