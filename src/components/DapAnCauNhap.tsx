// Dòng "Đáp án" của một câu trong màn Nhập đề có sẵn (Bước 9): hiển thị đáp án, nhãn "AI đề xuất",
// duyệt / sửa / chọn giữa hai ứng viên khi hai lượt giải lệch, và nhập tay đáp án.
import { useEffect, useState } from 'react';
import { Check, Loader2, Pencil, RefreshCw, Sparkles } from 'lucide-react';
import type { CauHoi } from '../types/exam.ts';
import type { DeXuatMotCau } from '../utils/answerSuggest.ts';
import { canDeXuatDapAn, trangThaiDapAnAI } from '../utils/answerSuggest.ts';
import { chonUngVienDapAn, datDapAnThuCong, duyetDapAnAI } from '../utils/answerSuggestClient.ts';
import { MathText } from './MathText.tsx';

export interface DapAnCauNhapProps {
  cau: CauHoi;
  /** Kết quả đề xuất gần nhất cho câu này (để hiện hai ứng viên khi lệch, hoặc lý do chưa giải được). */
  deXuat?: DeXuatMotCau;
  dangDeXuat: boolean;
  /** Có cho phép nhờ AI (đang không chạy lô khác). */
  choPhepAI: boolean;
  onDoi: (q: CauHoi) => void;
  onDeXuatLai: () => void;
}

function nhanAI(q: CauHoi): { nhan: string; mau: 'chip-ok' | 'chip-warn' | 'chip-bad' } | null {
  const a = q.dapAnAI;
  if (!a) return null;
  if (a.khop === true) return { nhan: 'AI đề xuất · 2 lượt giải khớp', mau: a.mucTinCay === 'cao' ? 'chip-ok' : 'chip-warn' };
  if (a.khop === false) return { nhan: 'AI giải lệch · thầy cô đã chọn', mau: 'chip-warn' };
  if (a.soLuotGiai === 1) return { nhan: 'AI đề xuất · mới giải 1 lượt', mau: 'chip-warn' };
  return { nhan: 'AI đề xuất · chưa đối chiếu được', mau: a.mucTinCay === 'thap' ? 'chip-bad' : 'chip-warn' };
}

function BoChonDungSai({ cau, onDoi }: { cau: CauHoi; onDoi: (q: CauHoi) => void }) {
  const doc = (da: string): Array<boolean | null> =>
    ['a', 'b', 'c', 'd'].map((l) => {
      const m = new RegExp(`${l}\\s*:\\s*(Đúng|Sai)`, 'i').exec(da);
      return m ? /đúng/i.test(m[1]) : null;
    });
  const [ys, setYs] = useState<Array<boolean | null>>(() => doc(cau.dapAn));
  useEffect(() => setYs(doc(cau.dapAn)), [cau.dapAn]);
  const dat = (i: number, v: boolean) => {
    const moi = ys.map((x, k) => (k === i ? v : x));
    setYs(moi);
    if (moi.every((x) => x !== null)) {
      onDoi(datDapAnThuCong(cau, moi.map((x, k) => `${'abcd'[k]}: ${x ? 'Đúng' : 'Sai'}`).join(', ')));
    }
  };
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5">
      {['a', 'b', 'c', 'd'].map((l, i) => (
        <div key={l} className="flex items-center gap-1 text-xs">
          <span className="font-semibold text-ink-3">{l})</span>
          {[true, false].map((v) => (
            <button
              key={String(v)}
              type="button"
              aria-pressed={ys[i] === v}
              onClick={() => dat(i, v)}
              data-testid={`dap-an-ds-${l}-${v ? 'd' : 's'}`}
              className={`h-7 rounded-md border px-2 font-semibold ${ys[i] === v ? 'border-brand bg-brand text-white' : 'border-line bg-white text-ink-2 hover:border-brand'}`}
            >
              {v ? 'Đúng' : 'Sai'}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

function BoNhapTay({ cau, onDoi }: { cau: CauHoi; onDoi: (q: CauHoi) => void }) {
  const [v, setV] = useState('');
  if (cau.dang === 'nhieu_lua_chon') {
    return (
      <div className="flex gap-1.5">
        {'ABCD'.split('').map((l) => (
          <button
            key={l}
            type="button"
            data-testid={`dap-an-chon-${l}`}
            onClick={() => onDoi(datDapAnThuCong(cau, l))}
            className={`h-8 w-9 rounded-md border text-sm font-bold ${cau.dapAn.trim().toUpperCase() === l ? 'border-brand bg-brand text-white' : 'border-line bg-white text-ink-2 hover:border-brand'}`}
          >
            {l}
          </button>
        ))}
      </div>
    );
  }
  if (cau.dang === 'dung_sai') return <BoChonDungSai cau={cau} onDoi={onDoi} />;
  return (
    <form
      className="flex gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (v.trim()) {
          onDoi(datDapAnThuCong(cau, v));
          setV('');
        }
      }}
    >
      <input
        value={v}
        onChange={(e) => setV(e.target.value)}
        placeholder={cau.dang === 'tra_loi_ngan' ? 'Ví dụ 3,5' : 'Đáp số hoặc kết luận'}
        aria-label="Nhập đáp án"
        data-testid="dap-an-nhap-tay"
        className="control-input h-8 min-w-0 flex-1 px-2 text-sm"
      />
      <button type="submit" className="btn-secondary h-8 px-3 text-xs" disabled={!v.trim()}>
        Lưu
      </button>
    </form>
  );
}

export function DapAnCauNhap({ cau, deXuat, dangDeXuat, choPhepAI, onDoi, onDeXuatLai }: DapAnCauNhapProps) {
  const [moSua, setMoSua] = useState(false);
  const trangThai = trangThaiDapAnAI(cau);
  const thieu = canDeXuatDapAn(cau);
  const chip = nhanAI(cau);
  const lech = thieu && deXuat?.ketLuan === 'lech' && deXuat.ungVien.length > 0;
  const khongGiai = thieu && deXuat?.ketLuan === 'khong_giai_duoc';
  const hienDapAn = cau.dang === 'tra_loi_ngan' || cau.dang === 'tu_luan' ? <MathText text={cau.dapAn} /> : cau.dapAn;

  return (
    <div className="mt-2 space-y-1.5 text-xs text-ink-2" data-testid="dap-an-cau" data-trang-thai={trangThai}>
      <div className="flex flex-wrap items-center gap-2">
        <span>
          <b>Đáp án:</b> {cau.dapAn ? hienDapAn : <span className="text-warn-ink">{dangDeXuat ? 'AI đang giải…' : 'chưa có trong đề'}</span>}
        </span>
        {dangDeXuat && <Loader2 className="h-3.5 w-3.5 animate-spin text-brand" aria-label="AI đang giải" />}
        {chip && trangThai === 'cho_duyet' && (
          <span className={`chip ${chip.mau}`} data-testid="dap-an-chip-ai">
            <Sparkles className="h-3 w-3" aria-hidden /> {chip.nhan}
          </span>
        )}
        {trangThai === 'da_duyet' && (
          <span className="chip chip-ok" data-testid="dap-an-chip-duyet">
            <Check className="h-3 w-3" aria-hidden /> Đã duyệt đáp án AI
          </span>
        )}
        {trangThai === 'da_sua' && <span className="chip chip-info">Đáp án do thầy cô chỉnh</span>}
        {trangThai === 'cho_duyet' && (
          <button
            type="button"
            className="btn-tint-emerald h-7 px-2.5 text-xs"
            data-testid="dap-an-duyet"
            onClick={() => onDoi(duyetDapAnAI(cau))}
          >
            <Check className="h-3.5 w-3.5" aria-hidden /> Duyệt
          </button>
        )}
        {(trangThai === 'cho_duyet' || thieu) && choPhepAI && (
          <button
            type="button"
            className="btn-secondary h-7 px-2.5 text-xs"
            data-testid="dap-an-de-xuat-lai"
            disabled={dangDeXuat}
            onClick={onDeXuatLai}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden /> {thieu ? 'Nhờ AI giải' : 'Đề xuất lại'}
          </button>
        )}
        <button
          type="button"
          className="btn-ghost h-7 px-2 text-xs"
          aria-expanded={moSua}
          data-testid="dap-an-sua"
          onClick={() => setMoSua((m) => !m)}
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden /> {moSua ? 'Đóng' : thieu ? 'Tự chọn đáp án' : 'Sửa đáp án'}
        </button>
      </div>

      {cau.dapAnAI?.ghiChu && trangThai !== 'da_sua' && <p className="text-warn-ink">{cau.dapAnAI.ghiChu}</p>}

      {lech && deXuat && (
        <div className="rounded-lg border border-amber-300 bg-warn-soft p-2.5 text-warn-ink" data-testid="dap-an-lech">
          <p className="font-semibold">AI giải hai lần ra hai đáp án khác nhau. Mời thầy cô chọn:</p>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {deXuat.ungVien.map((u, k) => (
              <button
                key={k}
                type="button"
                data-testid={`dap-an-ung-vien-${k}`}
                className="btn-secondary h-8 px-3 text-xs"
                onClick={() => onDoi(chonUngVienDapAn(cau, u, deXuat, new Date().toISOString()))}
              >
                Chọn: {u.dapAn.length > 40 ? u.dapAn.slice(0, 39) + '…' : u.dapAn}
              </button>
            ))}
          </div>
          {deXuat.ungVien.some((u) => u.loiGiai) && (
            <details className="mt-1.5">
              <summary className="cursor-pointer">Xem lời giải của hai lượt</summary>
              {deXuat.ungVien.map((u, k) => (
                <div key={k} className="mt-1 text-ink-2">
                  <b>Lượt {k + 1} ({u.dapAn}):</b> {u.loiGiai ? <MathText text={u.loiGiai} /> : 'không có lời giải'}
                </div>
              ))}
            </details>
          )}
        </div>
      )}

      {khongGiai && deXuat && (
        <p className="text-warn-ink" data-testid="dap-an-khong-giai">
          {deXuat.ghiChu.join(' ')}
        </p>
      )}

      {cau.dapAnAI && cau.loiGiai && (
        <details>
          <summary className="cursor-pointer text-ink-3">Lời giải AI viết kèm</summary>
          <div className="mt-1 text-ink">
            <MathText text={cau.loiGiai} />
          </div>
        </details>
      )}

      {moSua && (
        <div className="rounded-lg border border-line bg-slate-50 p-2.5">
          <BoNhapTay cau={cau} onDoi={onDoi} />
        </div>
      )}
    </div>
  );
}
