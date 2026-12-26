// Bảng "Đổi câu hỏi": chọn bài/chủ đề, dạng câu, mức độ → AI soạn câu mới → xem trước → dùng hoặc giữ câu cũ.
// Câu cũ chỉ bị thay khi thầy cô bấm "Dùng câu mới".
import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, Loader2, RefreshCw, X } from 'lucide-react';
import type { CauHoi, DangCauHoi, MucDo } from '../types/exam.ts';
import { DANH_SACH_DANG_CAU_HO, DANH_SACH_MUC_DO, NHAN_DANG_CAU_HO } from '../utils/questionSchema.ts';
import {
  ghepCauSauDoi,
  kiemTraYeuCauDoiCau,
  moTaThayDoi,
  tatCaLuaChon,
  timChuDeHienTai,
  tinhMaOMaTranMoi,
  type NhomChuDe,
  type YeuCauDoiCau,
} from '../utils/swapQuestion.ts';
import { MathText } from './MathText.tsx';

export interface DoiCauHoiPanelProps {
  cauHoi: CauHoi;
  chiSo: number;
  nhomChuDe: NhomChuDe[];
  /** Soạn một câu mới theo yêu cầu (gọi máy chủ). Ném lỗi nếu không soạn được. */
  sinhCauMoi: (yc: YeuCauDoiCau, signal: AbortSignal) => Promise<CauHoi>;
  /** Thay câu cũ bằng câu mới (đã ghép id, mã ô ma trận). */
  onApDung: (cauMoi: CauHoi) => void;
  onDong: () => void;
}

const CHON_TU_DO = '__tu_do__';

export function DoiCauHoiPanel({ cauHoi, chiSo, nhomChuDe, sinhCauMoi, onApDung, onDong }: DoiCauHoiPanelProps) {
  const macDinhChuDe = useMemo(() => timChuDeHienTai(cauHoi, nhomChuDe), [cauHoi, nhomChuDe]);
  const [dang, setDang] = useState<DangCauHoi>(cauHoi.dang);
  const [mucDo, setMucDo] = useState<MucDo>(cauHoi.mucDo);
  const [chuDeId, setChuDeId] = useState<string>(macDinhChuDe?.id ?? (nhomChuDe.length ? '' : CHON_TU_DO));
  const [chuDeTuDo, setChuDeTuDo] = useState('');
  const [goiY, setGoiY] = useState('');
  const [dangSinh, setDangSinh] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  const [cauMoi, setCauMoi] = useState<CauHoi | null>(null);
  const huyRef = useRef<AbortController | null>(null);

  useEffect(() => () => huyRef.current?.abort(), []);

  const chuDe = useMemo(() => tatCaLuaChon(nhomChuDe).find((x) => x.id === chuDeId) ?? null, [nhomChuDe, chuDeId]);
  const yeuCau: YeuCauDoiCau = { cauCu: cauHoi, dang, mucDo, chuDe, chuDeTuDo: chuDeId === CHON_TU_DO || chuDeTuDo.trim() ? chuDeTuDo : '', goiY };
  const maMoi = tinhMaOMaTranMoi(cauHoi, dang, mucDo, chuDe?.maChuDe);
  const lechMaTran = !!cauHoi.maOMaTran && !!maMoi && maMoi !== cauHoi.maOMaTran;

  const soan = async () => {
    const e = kiemTraYeuCauDoiCau(yeuCau);
    if (e) {
      setLoi(e);
      return;
    }
    setLoi(null);
    setCauMoi(null);
    setDangSinh(true);
    huyRef.current?.abort();
    const ac = new AbortController();
    huyRef.current = ac;
    try {
      const q = await sinhCauMoi(yeuCau, ac.signal);
      if (!ac.signal.aborted) setCauMoi(q);
    } catch (err) {
      setLoi(ac.signal.aborted ? 'Đã dừng.' : err instanceof Error ? err.message : 'Chưa soạn được câu mới. Vui lòng thử lại.');
    } finally {
      setDangSinh(false);
    }
  };

  const dung = () => {
    if (!cauMoi) return;
    onApDung(ghepCauSauDoi(cauHoi, cauMoi, yeuCau));
    onDong();
  };

  return (
    <div
      className="mt-3 rounded-xl border border-blue-200 bg-blue-50/50 p-3 sm:p-4"
      data-testid="doi-cau-panel"
      role="region"
      aria-label={`Đổi Câu ${chiSo + 1}`}
    >
      <div className="flex items-center gap-2">
        <h3 className="text-sm font-bold text-slate-900">Đổi Câu {chiSo + 1} bằng câu mới</h3>
        <span className="grow" />
        <button type="button" className="btn-secondary h-8 px-2 text-xs" onClick={onDong} aria-label="Đóng bảng đổi câu">
          <X className="h-3.5 w-3.5" aria-hidden />
        </button>
      </div>

      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <div>
          <label className="text-xs font-semibold text-slate-600" htmlFor={`doi-chude-${cauHoi.id}`}>
            Bài học / chủ đề
          </label>
          <select
            id={`doi-chude-${cauHoi.id}`}
            data-testid="doi-cau-chu-de"
            value={chuDeId}
            onChange={(e) => setChuDeId(e.target.value)}
            className="control-input mt-1 h-10 w-full px-2 text-sm"
          >
            {!macDinhChuDe && nhomChuDe.length > 0 && <option value="">— Chọn bài / chủ đề —</option>}
            {nhomChuDe.map((g) => (
              <optgroup key={g.nhan} label={g.nhan}>
                {g.muc.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nhan}
                  </option>
                ))}
              </optgroup>
            ))}
            <option value={CHON_TU_DO}>Tự gõ chủ đề khác…</option>
          </select>
          {(chuDeId === CHON_TU_DO || nhomChuDe.length === 0) && (
            <input
              type="text"
              value={chuDeTuDo}
              onChange={(e) => setChuDeTuDo(e.target.value)}
              maxLength={300}
              placeholder="Ví dụ: Con lắc đơn, bài toán chuyển động ném ngang"
              data-testid="doi-cau-chu-de-tu-do"
              className="control-input mt-2 h-10 w-full px-2 text-sm"
              aria-label="Chủ đề tự gõ"
            />
          )}
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-600" htmlFor={`doi-mucdo-${cauHoi.id}`}>
            Mức độ
          </label>
          <select
            id={`doi-mucdo-${cauHoi.id}`}
            data-testid="doi-cau-muc-do"
            value={mucDo}
            onChange={(e) => setMucDo(e.target.value as MucDo)}
            className="control-input mt-1 h-10 w-full px-2 text-sm"
          >
            {DANH_SACH_MUC_DO.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
      </div>

      <fieldset className="mt-3">
        <legend className="text-xs font-semibold text-slate-600">Dạng câu hỏi</legend>
        <div className="mt-1 flex flex-wrap gap-2" role="radiogroup" aria-label="Dạng câu hỏi mới">
          {DANH_SACH_DANG_CAU_HO.map((d) => (
            <label
              key={d}
              className={`cursor-pointer rounded-lg border px-3 py-2 text-sm font-medium ${
                dang === d ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-blue-300'
              }`}
            >
              <input
                type="radio"
                name={`doi-dang-${cauHoi.id}`}
                className="sr-only"
                checked={dang === d}
                onChange={() => setDang(d)}
                data-testid={`doi-cau-dang-${d}`}
              />
              {NHAN_DANG_CAU_HO[d]}
              {d === cauHoi.dang ? ' (hiện tại)' : ''}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="mt-3">
        <label className="text-xs font-semibold text-slate-600" htmlFor={`doi-goiy-${cauHoi.id}`}>
          Gợi ý thêm cho AI (không bắt buộc)
        </label>
        <input
          id={`doi-goiy-${cauHoi.id}`}
          type="text"
          value={goiY}
          onChange={(e) => setGoiY(e.target.value)}
          maxLength={300}
          placeholder="Ví dụ: có đồ thị, số liệu tròn, bối cảnh thực tế"
          data-testid="doi-cau-goi-y"
          className="control-input mt-1 h-10 w-full px-2 text-sm"
        />
      </div>

      {lechMaTran && (
        <p className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950" data-testid="doi-cau-canh-bao-ma-tran">
          Câu này đang ở ô ma trận <b>{cauHoi.maOMaTran}</b>. Đổi xong, câu chuyển sang ô <b>{maMoi}</b>; hãy kiểm tra lại ma trận nếu cần giữ đúng số câu từng ô.
        </p>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          className="btn-primary h-10 px-4 text-sm"
          onClick={() => void soan()}
          disabled={dangSinh}
          data-testid="doi-cau-soan"
        >
          {dangSinh ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <RefreshCw className="h-4 w-4" aria-hidden />}
          {dangSinh ? 'AI đang soạn câu mới…' : cauMoi ? 'Soạn lại câu khác' : 'Soạn câu mới'}
        </button>
        {dangSinh && (
          <button type="button" className="btn-secondary h-10 px-3 text-sm" onClick={() => huyRef.current?.abort()}>
            <X className="h-4 w-4" aria-hidden /> Dừng
          </button>
        )}
        <button type="button" className="btn-secondary h-10 px-3 text-sm" onClick={onDong}>
          Giữ câu cũ
        </button>
      </div>

      {loi && (
        <p role="alert" data-testid="doi-cau-loi" className="mt-3 flex items-start gap-1.5 text-xs text-rose-800">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> {loi}
        </p>
      )}

      {cauMoi && (
        <div className="mt-3 rounded-lg border border-emerald-300 bg-white p-3" data-testid="doi-cau-xem-truoc">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-900">Câu mới (xem trước)</span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">{NHAN_DANG_CAU_HO[cauMoi.dang]}</span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">{cauMoi.mucDo}</span>
            {cauMoi.hinh && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-900">Có hình, xem sau khi dùng</span>}
          </div>
          <div className="mt-2 text-sm text-slate-900">
            <MathText text={cauMoi.noiDung} />
          </div>
          {cauMoi.phuongAn.length > 0 && (
            <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
              {cauMoi.phuongAn.map((p, k) => (
                <li key={k} className="flex gap-1.5">
                  {cauMoi.dang === 'nhieu_lua_chon' && (
                    <span className={`font-semibold ${cauMoi.dapAn === 'ABCD'[k] ? 'text-emerald-700' : 'text-slate-500'}`}>{'ABCD'[k]}.</span>
                  )}
                  <MathText text={p} />
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-slate-700">
            <b>Đáp án:</b> {cauMoi.dapAn || '—'}
          </p>
          {moTaThayDoi(cauHoi, yeuCau).length > 0 && (
            <p className="mt-1 text-xs text-slate-500">Đã đổi: {moTaThayDoi(cauHoi, yeuCau).join(', ')}.</p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn-primary h-10 px-4 text-sm" onClick={dung} data-testid="doi-cau-dung">
              <Check className="h-4 w-4" aria-hidden /> Dùng câu mới
            </button>
            <button type="button" className="btn-secondary h-10 px-3 text-sm" onClick={() => setCauMoi(null)}>
              Bỏ câu mới
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
