// "Nạp hình" cho một câu trong màn Nhập đề có sẵn (Bước 7b): ngay cạnh hình gốc,
// thầy cô chọn một trong ba cách: AI đọc ảnh rồi viết TikZ, dán mã TikZ, hoặc gỡ hình.
import { useRef, useState } from 'react';
import { AlertCircle, ImageUp, Loader2, Sparkles, Trash2, Wand2, X } from 'lucide-react';
import type { CauHoi, HinhCauHoi, MonHoc, ThongSoGiaTri } from '../types/exam.ts';
import type { AnhNhap } from '../utils/examImport.ts';
import { docAnhNap, guiVeLaiHinh, napHinhTuMa } from '../utils/examImportClient.ts';
import { DiagramPreview } from './DiagramPreview.tsx';

interface NguonAnh {
  khoa: string;
  nhan: string;
  anh: AnhNhap | null;
  xem: string;
}

export interface NapHinhCauNhapProps {
  mon: MonHoc;
  rateLimitPerMinute?: number;
  cau: CauHoi;
  /** Ảnh gốc của câu (đã trích từ tệp), theo số hình trong đề. */
  anhGoc: Array<{ stt: number; xem: string; anh: AnhNhap | null }>;
  onDoiHinh: (hinh: HinhCauHoi | null) => void;
  /** Mở sẵn khi câu có hình mà chưa có mã TikZ. */
  moSan?: boolean;
}

export function NapHinhCauNhap({ mon, rateLimitPerMinute, cau, anhGoc, onDoiHinh, moSan = false }: NapHinhCauNhapProps) {
  const [mo, setMo] = useState(moSan);
  const [anhRieng, setAnhRieng] = useState<NguonAnh[]>([]);
  const [chonKhoa, setChonKhoa] = useState<string | null>(null);
  const [goiY, setGoiY] = useState('');
  const [ma, setMa] = useState('');
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  const [tin, setTin] = useState<string | null>(null);
  const huyRef = useRef<AbortController | null>(null);

  const cacNguon: NguonAnh[] = [
    ...anhGoc.map((a) => ({ khoa: `goc${a.stt}`, nhan: `Hình gốc ${a.stt}`, anh: a.anh, xem: a.xem })),
    ...anhRieng,
  ].filter((n) => !!n.anh);
  const dangChon = cacNguon.find((n) => n.khoa === chonKhoa) ?? cacNguon[0] ?? null;

  const themAnh = async (f: File | undefined) => {
    if (!f) return;
    setLoi(null);
    try {
      const { anh, xem } = await docAnhNap(f);
      const khoa = `rieng${Date.now()}`;
      setAnhRieng((d) => [...d, { khoa, nhan: f.name.length > 24 ? f.name.slice(0, 23) + '…' : f.name, anh, xem }]);
      setChonKhoa(khoa);
    } catch (e) {
      setLoi(e instanceof Error ? e.message : 'Không đọc được ảnh.');
    }
  };

  const aiVe = async () => {
    if (!dangChon?.anh) return;
    setLoi(null);
    setTin(null);
    setDang(true);
    huyRef.current?.abort();
    const ac = new AbortController();
    huyRef.current = ac;
    try {
      const kq = await guiVeLaiHinh(
        {
          mon,
          anh: [dangChon.anh],
          noiDungCau: cau.noiDung,
          phuongAn: cau.phuongAn,
          goiY: goiY.trim() || undefined,
          maHienTai: cau.hinh?.maTikZTuViet || undefined,
          rateLimitPerMinute,
        },
        ac.signal,
      );
      onDoiHinh(kq.hinh);
      setMa('');
      setTin(
        `AI đã vẽ lại hình${typeof kq.doTinCay === 'number' ? ` (tự đánh giá giống ${Math.round(kq.doTinCay * 100)}%)` : ''}. Hãy so với ảnh gốc; chưa giống thì ghi gợi ý rồi bấm vẽ lại.`,
      );
    } catch (e) {
      setLoi(ac.signal.aborted ? 'Đã dừng.' : e instanceof Error ? e.message : 'AI chưa vẽ lại được hình.');
    } finally {
      setDang(false);
    }
  };

  const dungMa = () => {
    setLoi(null);
    setTin(null);
    const r = napHinhTuMa(ma);
    if (!r.hinh) {
      setLoi(r.errors.join(' ') || 'Mã TikZ chưa dùng được.');
      return;
    }
    onDoiHinh(r.hinh);
    setMa('');
    setTin(`Đã nạp hình từ mã TikZ.${r.warnings.length ? ' Lưu ý: ' + r.warnings.join(' ') : ''}`);
  };

  const goHinh = () => {
    setLoi(null);
    setTin('Đã gỡ hình khỏi câu này.');
    onDoiHinh(null);
  };

  if (!mo) {
    return (
      <div className="mt-2">
        <button type="button" className="btn-tint-blue h-9 px-3 text-sm" onClick={() => setMo(true)} data-testid="nap-hinh-mo">
          <ImageUp className="h-4 w-4" aria-hidden /> Nạp hình{cau.hinh ? ' (đã có hình)' : ''}
        </button>
      </div>
    );
  }

  return (
    <div className="mt-3 rounded-lg border border-blue-200 bg-blue-50/50 p-3" data-testid="nap-hinh">
      <div className="flex items-center gap-2">
        <h3 className="text-sm font-bold text-ink">Nạp hình cho câu này</h3>
        <span className="grow" />
        <button type="button" className="btn-secondary h-8 px-2 text-xs" onClick={() => setMo(false)} aria-label="Thu gọn Nạp hình">
          <X className="h-3.5 w-3.5" aria-hidden />
        </button>
      </div>

      <div className="mt-2 grid gap-3 md:grid-cols-2">
        <div>
          <p className="text-xs font-semibold text-ink-3">Ảnh để AI đọc</p>
          {cacNguon.length > 0 ? (
            <div className="mt-1 flex flex-wrap gap-2" role="radiogroup" aria-label="Chọn ảnh để AI đọc">
              {cacNguon.map((n) => (
                <label
                  key={n.khoa}
                  className={`cursor-pointer rounded-lg border bg-white p-1 ${dangChon?.khoa === n.khoa ? 'border-brand ring-2 ring-brand/30' : 'border-line'}`}
                >
                  <input
                    type="radio"
                    name={`anh-${cau.id}`}
                    className="sr-only"
                    checked={dangChon?.khoa === n.khoa}
                    onChange={() => setChonKhoa(n.khoa)}
                  />
                  <img src={n.xem} alt={`${n.nhan} trong đề`} className="max-h-28 max-w-40 object-contain" />
                  <span className="block px-1 text-[11px] text-ink-3">{n.nhan}</span>
                </label>
              ))}
            </div>
          ) : (
            <p className="mt-1 text-xs text-ink-3">
              Chưa có ảnh hình của câu này (máy không tách được). Hãy chụp/cắt riêng phần hình rồi chọn ảnh bên dưới.
            </p>
          )}
          <label className="btn-secondary mt-2 inline-flex h-9 cursor-pointer items-center gap-1.5 px-3 text-sm">
            <ImageUp className="h-4 w-4" aria-hidden /> Chọn ảnh hình khác
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              data-testid="nap-hinh-anh"
              onChange={(e) => {
                void themAnh(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>
          <label className="mt-2 block text-xs font-semibold text-ink-3" htmlFor={`goiy-${cau.id}`}>
            Gợi ý cho AI (không bắt buộc)
          </label>
          <textarea
            id={`goiy-${cau.id}`}
            value={goiY}
            onChange={(e) => setGoiY(e.target.value)}
            rows={2}
            maxLength={1500}
            placeholder="Ví dụ: đường (1) là x, (2) là v, (3) là a; trục hoành là t (s)"
            className="control-input mt-1 w-full px-2 py-1.5 text-sm"
            data-testid="nap-hinh-goi-y"
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-primary h-10 px-3 text-sm"
              disabled={!dangChon?.anh || dang}
              onClick={() => void aiVe()}
              data-testid="nap-hinh-ai"
            >
              {dang ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : cau.hinh ? <Wand2 className="h-4 w-4" aria-hidden /> : <Sparkles className="h-4 w-4" aria-hidden />}
              {dang ? 'AI đang đọc hình…' : cau.hinh ? 'AI vẽ lại theo gợi ý' : 'AI đọc hình và vẽ'}
            </button>
            {dang && (
              <button type="button" className="btn-secondary h-10 px-3 text-sm" onClick={() => huyRef.current?.abort()}>
                <X className="h-4 w-4" aria-hidden /> Dừng
              </button>
            )}
            {cau.hinh && (
              <button type="button" className="btn-secondary h-10 px-3 text-sm" onClick={goHinh} data-testid="nap-hinh-go">
                <Trash2 className="h-4 w-4" aria-hidden /> Gỡ hình
              </button>
            )}
          </div>
        </div>

        <div>
          <p className="text-xs font-semibold text-ink-3">Hình trong câu</p>
          {cau.hinh && cau.hinh.maTikZTuViet ? (
            <div className="mt-1 rounded-lg border border-line bg-white p-2" data-testid="nap-hinh-xem">
              <DiagramPreview
                maMau={cau.hinh.maMau}
                thongSo={{} as ThongSoGiaTri}
                hinh={cau.hinh}
                monMacDinh={mon}
              />
            </div>
          ) : (
            <p className="mt-1 rounded-lg border border-dashed border-line-strong bg-white p-3 text-xs text-ink-3">
              Chưa có hình. Nhờ AI vẽ hoặc dán mã TikZ ở dưới.
            </p>
          )}
          <label className="mt-2 block text-xs font-semibold text-ink-3" htmlFor={`ma-${cau.id}`}>
            Hoặc dán mã TikZ có sẵn
          </label>
          <textarea
            id={`ma-${cau.id}`}
            value={ma}
            onChange={(e) => setMa(e.target.value)}
            rows={4}
            spellCheck={false}
            placeholder={'\\begin{tikzpicture}\n  ...\n\\end{tikzpicture}'}
            className="control-input mt-1 w-full px-2 py-1.5 font-mono text-xs"
            data-testid="nap-hinh-ma"
          />
          <button
            type="button"
            className="btn-secondary mt-1.5 h-9 px-3 text-sm"
            disabled={!ma.trim()}
            onClick={dungMa}
            data-testid="nap-hinh-dung-ma"
          >
            Dùng mã này
          </button>
        </div>
      </div>

      {tin && (
        <p role="status" className="mt-2 text-xs text-ok-hover" data-testid="nap-hinh-tin">
          {tin}
        </p>
      )}
      {loi && (
        <p role="alert" className="mt-2 flex items-start gap-1.5 text-xs text-rose-800" data-testid="nap-hinh-loi">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> {loi}
        </p>
      )}
    </div>
  );
}
