// Thanh điều hướng cố định cuối màn hình cho quy trình nhiều bước: Quay lại · Tạm dừng/Tiếp tục · Tiếp theo.
import { ArrowLeft, ArrowRight, Info, Pause, Play } from 'lucide-react';

export interface WizardTamDung {
  /** Có tác vụ đang chạy (hoặc đang tạm dừng) để bấm hay không. */
  kha: boolean;
  dangChay: boolean;
  daTamDung: boolean;
  /** Dòng trạng thái, ví dụ "Đã tạm dừng ở lô 2/4 (8/21 câu)". */
  trangThai?: string;
  /** Giải thích khi nút bị tắt. */
  lyDoTat?: string;
  onTamDung: () => void;
  onTiepTuc: () => void;
}

export interface WizardNavBarProps {
  buoc: number;
  tongBuoc: number;
  tenBuocTruoc?: string;
  tenBuocSau?: string;
  onQuayLai: () => void;
  onTiepTheo: () => void;
  tiepTheoTat?: boolean;
  /** Lý do chưa cho sang bước kế (hiện dưới thanh). */
  lyDoChuaTiep?: string;
  tamDung: WizardTamDung;
}

export function WizardNavBar({
  buoc,
  tongBuoc,
  tenBuocTruoc,
  tenBuocSau,
  onQuayLai,
  onTiepTheo,
  tiepTheoTat,
  lyDoChuaTiep,
  tamDung,
}: WizardNavBarProps) {
  const dauTien = buoc <= 1;
  const cuoiCung = buoc >= tongBuoc;
  const tatTamDung = !tamDung.kha && !tamDung.daTamDung;
  return (
    <nav
      aria-label="Điều hướng các bước"
      data-testid="wizard-nav"
      className="sticky bottom-0 z-30 -mx-1 mt-4 rounded-t-2xl border border-slate-200 bg-white/95 px-3 pt-2.5 shadow-[0_-6px_20px_rgba(15,23,42,0.08)] backdrop-blur sm:px-4"
      style={{ paddingBottom: 'max(0.625rem, env(safe-area-inset-bottom))' }}
    >
      {(tamDung.trangThai || lyDoChuaTiep) && (
        <p
          role="status"
          data-testid="wizard-nav-status"
          className="mb-2 flex items-start gap-1.5 text-xs text-slate-700"
        >
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" aria-hidden="true" />
          <span>{tamDung.trangThai || lyDoChuaTiep}</span>
        </p>
      )}
      <div className="grid grid-cols-3 items-center gap-2">
        <button
          type="button"
          onClick={onQuayLai}
          disabled={dauTien}
          data-testid="wizard-back"
          aria-label={tenBuocTruoc ? `Quay lại: ${tenBuocTruoc}` : 'Quay lại bước trước'}
          className="btn-secondary h-11 justify-center px-2 text-xs sm:text-sm cursor-pointer disabled:cursor-not-allowed"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">Quay lại</span>
        </button>

        {tamDung.daTamDung ? (
          <button
            type="button"
            onClick={tamDung.onTiepTuc}
            data-testid="wizard-resume"
            className="btn-primary h-11 justify-center px-2 text-xs sm:text-sm cursor-pointer"
          >
            <Play className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">Tiếp tục</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={tamDung.onTamDung}
            disabled={tatTamDung}
            data-testid="wizard-pause"
            title={tatTamDung ? tamDung.lyDoTat || 'Chưa có tác vụ nào đang chạy để tạm dừng.' : 'Tạm dừng tác vụ đang chạy; kết quả đã có được giữ lại'}
            className="btn-tint-blue h-11 justify-center px-2 text-xs sm:text-sm cursor-pointer disabled:cursor-not-allowed"
          >
            <Pause className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">Tạm dừng</span>
          </button>
        )}

        <button
          type="button"
          onClick={onTiepTheo}
          disabled={cuoiCung || tiepTheoTat}
          data-testid="wizard-next"
          aria-label={tenBuocSau ? `Tiếp theo: ${tenBuocSau}` : 'Sang bước kế tiếp'}
          className="btn-primary h-11 justify-center px-2 text-xs sm:text-sm cursor-pointer disabled:cursor-not-allowed"
        >
          <span className="truncate">{cuoiCung ? 'Hoàn tất' : 'Tiếp theo'}</span>
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </button>
      </div>
      <p className="mt-1.5 text-center text-[11px] text-slate-500">
        Bước {buoc}/{tongBuoc}
        {!cuoiCung && tenBuocSau ? ` · Kế tiếp: ${tenBuocSau}` : ''}
      </p>
    </nav>
  );
}
