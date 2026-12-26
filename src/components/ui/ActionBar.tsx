import type { ReactNode } from 'react';
import { Loader2 } from 'lucide-react';

export interface ActionBarProps {
  /** Dòng tóm tắt bên trái, ví dụ "5 câu · Vật lí 10 · ~2 lượt Gemini". */
  tomTat: ReactNode;
  /** Nhãn nút chính. */
  nhan: string;
  onChay: () => void;
  dangChay?: boolean;
  /** Lý do vô hiệu (hiện thành dòng chữ nhỏ, không chỉ làm mờ nút). */
  lyDoVoHieu?: string | null;
  /** Nút phụ (ví dụ "Đặt lại"). */
  phu?: ReactNode;
}

/** Thanh hành động dính đáy: nút chính luôn nhìn thấy, kể cả khi form dài. */
export function ActionBar({ tomTat, nhan, onChay, dangChay = false, lyDoVoHieu = null, phu }: ActionBarProps) {
  const voHieu = dangChay || !!lyDoVoHieu;
  return (
    <div className="action-bar" role="region" aria-label="Hành động chính">
      <div className="mx-auto flex max-w-[1360px] items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-ink tabular-nums">{tomTat}</p>
          {lyDoVoHieu ? (
            <p role="status" className="truncate text-xs text-warn-ink">
              {lyDoVoHieu}
            </p>
          ) : null}
        </div>
        {phu}
        <button
          type="button"
          className="btn-primary h-11 px-5 text-sm"
          onClick={onChay}
          disabled={voHieu}
          aria-busy={dangChay}
        >
          {dangChay ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
          {dangChay ? 'Đang tạo…' : nhan}
        </button>
      </div>
    </div>
  );
}
