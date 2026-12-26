import { AlertCircle, Wrench, X } from 'lucide-react';

export interface LintExportConfirmModalProps {
  open: boolean;
  errorCount: number;
  onFixAndExport: () => void;
  onViewErrors: () => void;
  onExportAnyway: () => void;
  onCancel: () => void;
}

export function LintExportConfirmModal({
  open,
  errorCount,
  onFixAndExport,
  onViewErrors,
  onExportAnyway,
  onCancel,
}: LintExportConfirmModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lint-export-confirm-title"
      data-testid="lint-export-confirm-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 px-4 backdrop-blur-2xs"
    >
      <div className="w-full max-w-md rounded-xl border border-rose-200 bg-white p-5 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-bad-soft text-bad-ink">
              <AlertCircle className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h3
                id="lint-export-confirm-title"
                className="text-base font-bold text-ink"
              >
                Phát hiện lỗi cú pháp trước khi xuất
              </h3>
              <p className="text-sm text-ink-2 mt-1 leading-relaxed tabular-nums">
                Phát hiện <strong className="text-bad-ink">{errorCount} lỗi</strong> có thể làm PDF không biên dịch được.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Đóng hộp thoại kiểm lỗi"
            onClick={onCancel}
            className="rounded-lg p-1 text-ink-3 hover:bg-slate-100 hover:text-ink cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-line">
          <button
            type="button"
            data-testid="lint-export-anyway-btn"
            onClick={onExportAnyway}
            className="btn-ghost h-10 px-3 text-sm cursor-pointer"
          >
            Vẫn xuất
          </button>
          <button
            type="button"
            data-testid="lint-view-errors-btn"
            onClick={onViewErrors}
            className="btn-secondary h-10 px-3 text-sm cursor-pointer"
          >
            Xem lỗi
          </button>
          <button
            type="button"
            data-testid="lint-fix-and-export-btn"
            onClick={onFixAndExport}
            className="btn-primary h-10 px-4 text-sm cursor-pointer"
          >
            <Wrench className="w-4 h-4" aria-hidden="true" />
            Sửa tự động rồi xuất
          </button>
        </div>
      </div>
    </div>
  );
}
