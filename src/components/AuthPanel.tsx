import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, LogIn, LogOut, MailCheck, UserPlus } from 'lucide-react';
import { chuanHoaEmail, kiemTraFormEmail, MAT_KHAU_TOI_THIEU, type CheDoEmail } from '../utils/authForm.ts';
import { dichLoiFirebase, type DichVuFirebase, type NguoiDung } from '../utils/firebaseAdapter.ts';

/** Khung đăng nhập dùng chung: Google + email/mật khẩu (đăng nhập, tạo tài khoản, quên mật khẩu). */
export function AuthPanel({
  dv,
  testIdGoogle,
  onNguoi,
}: {
  dv: DichVuFirebase;
  testIdGoogle: string;
  onNguoi: (u: NguoiDung) => void;
}) {
  const [che, setChe] = useState<CheDoEmail>('dang-nhap');
  const [email, setEmail] = useState('');
  const [matKhau, setMatKhau] = useState('');
  const [nhapLai, setNhapLai] = useState('');
  const [dangLam, setDangLam] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  const [thongBao, setThongBao] = useState<string | null>(null);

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

  const gui = (ev: React.FormEvent) => {
    ev.preventDefault();
    const sai = kiemTraFormEmail(che, email, matKhau, nhapLai);
    if (sai) {
      setLoi(sai);
      setThongBao(null);
      return;
    }
    void chay(async () => {
      const u = che === 'dang-ky' ? await dv.dangKyEmail(chuanHoaEmail(email), matKhau) : await dv.dangNhapEmail(chuanHoaEmail(email), matKhau);
      onNguoi(u);
    });
  };

  const quen = () =>
    void chay(async () => {
      const sai = kiemTraFormEmail('dang-nhap', email, 'x');
      if (sai && !/mật khẩu/.test(sai)) throw Object.assign(new Error(sai), { code: 'form' });
      await dv.datLaiMatKhau(chuanHoaEmail(email));
      setThongBao('Nếu email này đã có tài khoản, Firebase vừa gửi thư đặt lại mật khẩu. Hãy kiểm tra hộp thư (cả mục Spam).');
    });

  return (
    <div className="space-y-3" data-testid="auth-panel">
      <button
        type="button"
        onClick={() =>
          void chay(async () => {
            onNguoi(await dv.dangNhapGoogle());
          })
        }
        disabled={dangLam}
        data-testid={testIdGoogle}
        className="btn-primary w-full px-4 py-2.5 text-sm cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-50"
      >
        <LogIn className="w-4 h-4" aria-hidden="true" />
        Đăng nhập bằng Google
      </button>

      <div className="flex items-center gap-3 text-xs text-slate-500" aria-hidden="true">
        <span className="h-px flex-1 bg-slate-200" />
        hoặc dùng email
        <span className="h-px flex-1 bg-slate-200" />
      </div>

      <form onSubmit={gui} className="space-y-2" noValidate>
        <label className="block text-xs text-slate-600">
          Email
          <input
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            data-testid="auth-email"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
        </label>
        <label className="block text-xs text-slate-600">
          Mật khẩu
          <input
            type="password"
            autoComplete={che === 'dang-ky' ? 'new-password' : 'current-password'}
            value={matKhau}
            onChange={(e) => setMatKhau(e.target.value)}
            data-testid="auth-matkhau"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
        </label>
        {che === 'dang-ky' ? (
          <>
            <label className="block text-xs text-slate-600">
              Nhập lại mật khẩu
              <input
                type="password"
                autoComplete="new-password"
                value={nhapLai}
                onChange={(e) => setNhapLai(e.target.value)}
                data-testid="auth-matkhau2"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </label>
            <p className="text-xs text-slate-500">Mật khẩu ít nhất {MAT_KHAU_TOI_THIEU} ký tự, gồm cả chữ và số. Sau khi tạo, Firebase gửi thư xác minh tới email của thầy cô.</p>
          </>
        ) : null}
        <button
          type="submit"
          disabled={dangLam}
          data-testid="auth-gui"
          className="btn-ghost w-full px-4 py-2.5 text-sm cursor-pointer inline-flex items-center justify-center gap-2 border border-slate-300 disabled:opacity-50"
        >
          {che === 'dang-ky' ? <UserPlus className="w-4 h-4" aria-hidden="true" /> : <LogIn className="w-4 h-4" aria-hidden="true" />}
          {che === 'dang-ky' ? 'Tạo tài khoản' : 'Đăng nhập bằng email'}
        </button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <button
          type="button"
          onClick={() => {
            setChe(che === 'dang-nhap' ? 'dang-ky' : 'dang-nhap');
            setLoi(null);
            setThongBao(null);
          }}
          data-testid="auth-chuyen-che-do"
          className="text-blue-700 underline cursor-pointer"
        >
          {che === 'dang-nhap' ? 'Chưa có tài khoản? Tạo tài khoản' : 'Đã có tài khoản? Đăng nhập'}
        </button>
        {che === 'dang-nhap' ? (
          <button type="button" onClick={quen} disabled={dangLam} data-testid="auth-quen" className="text-blue-700 underline cursor-pointer disabled:opacity-50">
            Quên mật khẩu?
          </button>
        ) : null}
      </div>

      {thongBao ? (
        <p className="flex items-start gap-2 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-3" role="status" data-testid="auth-thong-bao">
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          {thongBao}
        </p>
      ) : null}
      {loi ? (
        <p className="flex items-start gap-2 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg p-3" role="alert" data-testid="auth-loi">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          {loi}
        </p>
      ) : null}
    </div>
  );
}

/** Hiện khi đã đăng nhập bằng email/mật khẩu nhưng chưa bấm link xác minh trong thư. */
export function XacMinhEmailPanel({
  dv,
  nguoi,
  onNguoi,
}: {
  dv: DichVuFirebase;
  nguoi: NguoiDung;
  onNguoi: (u: NguoiDung) => void;
}) {
  const [dangLam, setDangLam] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  const [thongBao, setThongBao] = useState<string | null>(null);
  const [choGuiLai, setChoGuiLai] = useState(0);
  const dangKiemRef = useRef(false);

  const kiem = async (imLang: boolean) => {
    if (dangKiemRef.current) return;
    dangKiemRef.current = true;
    if (!imLang) {
      setDangLam(true);
      setLoi(null);
      setThongBao(null);
    }
    try {
      const u = await dv.lamMoiXacMinh();
      if (u && u.daXacMinh) onNguoi({ ...u });
      else if (!imLang) setLoi('Chưa thấy xác minh. Hãy mở thư từ Firebase (xem cả mục Spam), bấm vào liên kết, rồi bấm lại nút này.');
    } catch (e) {
      if (!imLang) setLoi(dichLoiFirebase(e));
    } finally {
      dangKiemRef.current = false;
      if (!imLang) setDangLam(false);
    }
  };

  // Quay lại trình duyệt sau khi bấm link trong ứng dụng thư: tự kiểm tra lại
  useEffect(() => {
    const khiQuayLai = () => {
      if (document.visibilityState === 'visible') void kiem(true);
    };
    document.addEventListener('visibilitychange', khiQuayLai);
    window.addEventListener('focus', khiQuayLai);
    return () => {
      document.removeEventListener('visibilitychange', khiQuayLai);
      window.removeEventListener('focus', khiQuayLai);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dv]);

  useEffect(() => {
    if (choGuiLai <= 0) return;
    const t = window.setTimeout(() => setChoGuiLai((n) => n - 1), 1000);
    return () => window.clearTimeout(t);
  }, [choGuiLai]);

  const guiLai = async () => {
    setDangLam(true);
    setLoi(null);
    setThongBao(null);
    try {
      await dv.guiLaiXacMinh();
      setThongBao('Đã gửi lại thư xác minh. Kiểm tra hộp thư (cả mục Spam).');
      setChoGuiLai(30);
    } catch (e) {
      setLoi(dichLoiFirebase(e));
    } finally {
      setDangLam(false);
    }
  };

  return (
    <div className="space-y-3" data-testid="xacminh-panel">
      <p className="flex items-start gap-2 text-sm text-slate-800 bg-sky-50 border border-sky-200 rounded-lg p-3">
        <MailCheck className="w-4 h-4 mt-0.5 shrink-0 text-sky-700" aria-hidden="true" />
        <span>
          Cần xác minh email <strong>{nguoi.email}</strong>. Firebase đã gửi một thư có liên kết xác minh; hãy bấm vào liên kết đó, rồi quay lại đây.
        </span>
      </p>
      <div className="flex flex-col sm:flex-row gap-2">
        <button type="button" onClick={() => void kiem(false)} disabled={dangLam} data-testid="xacminh-da-xong" className="btn-primary px-4 py-2 text-sm cursor-pointer disabled:opacity-50">
          Tôi đã xác minh, tiếp tục
        </button>
        <button type="button" onClick={() => void guiLai()} disabled={dangLam || choGuiLai > 0} data-testid="xacminh-gui-lai" className="btn-ghost px-4 py-2 text-sm cursor-pointer disabled:opacity-50">
          {choGuiLai > 0 ? `Gửi lại thư (${choGuiLai}s)` : 'Gửi lại thư xác minh'}
        </button>
        <button type="button" onClick={() => void dv.dangXuat()} data-testid="xacminh-dang-xuat" className="btn-ghost px-4 py-2 text-sm cursor-pointer inline-flex items-center justify-center gap-2">
          <LogOut className="w-4 h-4" aria-hidden="true" />
          Đăng xuất
        </button>
      </div>
      {thongBao ? (
        <p className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-3" role="status" data-testid="xacminh-thong-bao">{thongBao}</p>
      ) : null}
      {loi ? (
        <p className="flex items-start gap-2 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg p-3" role="alert" data-testid="xacminh-loi">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          {loi}
        </p>
      ) : null}
    </div>
  );
}
