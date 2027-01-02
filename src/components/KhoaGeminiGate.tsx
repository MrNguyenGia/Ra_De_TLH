import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { AlertCircle, CheckCircle2, ExternalLink, Eye, EyeOff, KeyRound, X } from 'lucide-react';
import { cheKhoa, chuanHoaKhoaDan, dinhDangKhoaHopLe, HEADER_KHOA_GEMINI } from '../utils/khoaGeminiDinhDang.ts';
import { docKhoaDaLuu, luuKhoa, xoaKhoa } from '../utils/khoaGeminiTrinhDuyet.ts';

interface TrangThaiKhoa { yeuCau: boolean; dungKhoaChung: boolean }

function FormKhoa({ onXong, onDong, batBuoc }: { onXong: () => void; onDong?: () => void; batBuoc: boolean }) {
  const [gia, setGia] = useState('');
  const [hien, setHien] = useState(false);
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  const [daLuu, setDaLuu] = useState<string | null>(() => docKhoaDaLuu());

  const luu = useCallback(async () => {
    const khoa = chuanHoaKhoaDan(gia);
    if (!dinhDangKhoaHopLe(khoa)) {
      setLoi('Khóa chưa đúng dạng. Khóa Gemini thường bắt đầu bằng "AIza" và dài khoảng 39 ký tự. Hãy sao chép lại từ Google AI Studio.');
      return;
    }
    setDang(true);
    setLoi(null);
    try {
      const r = await fetch('/api/kiem-tra-khoa', { method: 'POST', headers: { [HEADER_KHOA_GEMINI]: khoa } });
      if (r.status === 400 || r.status === 401 || r.status === 403) {
        const j = (await r.json().catch(() => ({}))) as { error?: string };
        setLoi(String(j.error ?? 'Google không chấp nhận khóa này.'));
        return;
      }
      // mã khác (ví dụ không kết nối được Google): vẫn cho lưu, báo lỗi thật khi tạo đề
      luuKhoa(khoa);
      setDaLuu(khoa);
      setGia('');
      onXong();
    } catch {
      luuKhoa(khoa);
      setDaLuu(khoa);
      setGia('');
      onXong();
    } finally {
      setDang(false);
    }
  }, [gia, onXong]);

  return (
    <div className="space-y-3" data-testid="khoa-form">
      <ol className="text-sm text-slate-700 list-decimal pl-5 space-y-1">
        <li>
          Mở{' '}
          <a className="text-blue-700 underline inline-flex items-center gap-1" href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
            aistudio.google.com/apikey <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>{' '}
          bằng Gmail của bạn.
        </li>
        <li>Bấm <b>Create API key</b> (Tạo khóa API), rồi sao chép khóa.</li>
        <li>Dán vào ô dưới đây. Khóa chỉ được nhớ trên trình duyệt này.</li>
      </ol>
      {daLuu ? (
        <p className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-2 flex items-center gap-2" data-testid="khoa-da-luu">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          Đang dùng khóa <code>{cheKhoa(daLuu)}</code> của bạn.
        </p>
      ) : null}
      <div className="flex gap-2">
        <input
          type={hien ? 'text' : 'password'}
          value={gia}
          onChange={(e) => setGia(e.target.value)}
          placeholder="Dán khóa Gemini (AIza…)"
          autoComplete="off"
          spellCheck={false}
          data-testid="khoa-o-nhap"
          className="flex-1 min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <button type="button" onClick={() => setHien((v) => !v)} className="btn-ghost px-2 cursor-pointer" aria-label={hien ? 'Ẩn khóa' : 'Hiện khóa'}>
          {hien ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
        </button>
      </div>
      {loi ? (
        <p className="flex items-start gap-2 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg p-3" role="alert" data-testid="khoa-loi">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          {loi}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void luu()}
          disabled={dang || !gia.trim()}
          data-testid="khoa-luu"
          className="btn-primary px-4 py-2 text-sm cursor-pointer disabled:opacity-50"
        >
          {dang ? 'Đang kiểm tra…' : 'Kiểm tra và lưu khóa'}
        </button>
        {daLuu ? (
          <button
            type="button"
            onClick={() => {
              xoaKhoa();
              setDaLuu(null);
              onXong(); // cho cổng cập nhật: không còn khóa -> (người không phải chủ) quay lại màn nhập khóa
            }}
            data-testid="khoa-xoa"
            className="btn-ghost px-3 py-2 text-sm cursor-pointer"
          >
            Xóa khóa khỏi máy này
          </button>
        ) : null}
        {onDong && !batBuoc ? (
          <button type="button" onClick={onDong} className="btn-ghost px-3 py-2 text-sm cursor-pointer">
            Đóng
          </button>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Bọc bên trong LoginGate. Hỏi máy chủ /api/khoa-trang-thai: nếu máy chủ yêu cầu mỗi người dùng khóa Gemini riêng
 * (REQUIRE_USER_KEY=1) và tài khoản này không thuộc OWNER_EMAILS thì chặn tới khi người dùng dán khóa.
 * Máy chủ không bật chế độ này (ví dụ chạy trong AI Studio) thì không hiện gì thêm.
 */
export function KhoaGeminiGate({ children }: { children: ReactNode }) {
  const [tt, setTt] = useState<TrangThaiKhoa | null | 'loi'>(null);
  const [coKhoa, setCoKhoa] = useState<boolean>(() => docKhoaDaLuu() !== null);
  const [moHop, setMoHop] = useState(false);

  useEffect(() => {
    let huy = false;
    (async () => {
      try {
        const r = await fetch('/api/khoa-trang-thai');
        const j = r.ok ? ((await r.json()) as TrangThaiKhoa) : null;
        if (!huy) setTt(j && typeof j.yeuCau === 'boolean' ? j : 'loi');
      } catch {
        if (!huy) setTt('loi');
      }
    })();
    return () => {
      huy = true;
    };
  }, []);

  if (tt === null) return <p className="p-6 text-sm text-slate-600" data-testid="khoa-dang-kiem-tra">Đang kiểm tra…</p>;
  // máy chủ cũ / không trả lời: không chặn, app chạy như trước
  if (tt === 'loi' || !tt.yeuCau) return <>{children}</>;

  const phaiNhap = !tt.dungKhoaChung && !coKhoa;
  if (phaiNhap) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-50 p-4" data-testid="khoa-gate">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-3">
            <KeyRound className="w-7 h-7 text-blue-600 shrink-0" aria-hidden="true" />
            <div>
              <h1 className="text-lg font-semibold text-slate-900">Nhập khóa Gemini của bạn</h1>
              <p className="text-sm text-slate-600">Khi tạo đề, app dùng hạn mức Gemini của chính tài khoản Google của bạn.</p>
            </div>
          </div>
          <FormKhoa batBuoc onXong={() => setCoKhoa(docKhoaDaLuu() !== null)} />
        </div>
      </main>
    );
  }

  return (
    <>
      {children}
      <button
        type="button"
        onClick={() => setMoHop(true)}
        data-testid="khoa-mo"
        className="fixed bottom-3 left-3 z-[60] inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white/95 px-3 py-1.5 text-xs text-slate-700 shadow cursor-pointer hover:bg-white"
      >
        <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
        {coKhoa ? 'Khóa Gemini của tôi' : 'Khóa Gemini (đang dùng khóa chung)'}
      </button>
      {moHop ? (
        <div className="fixed inset-0 z-[70] bg-black/40 flex items-center justify-center p-4" role="dialog" aria-modal="true" data-testid="khoa-hop">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Khóa Gemini của tôi</h2>
              <button type="button" onClick={() => setMoHop(false)} aria-label="Đóng" className="btn-ghost p-1 cursor-pointer">
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <FormKhoa
              batBuoc={false}
              onXong={() => {
                setCoKhoa(docKhoaDaLuu() !== null);
                setMoHop(false);
              }}
              onDong={() => setMoHop(false)}
            />
          </div>
        </div>
      ) : null}
    </>
  );
}
