import { AlertTriangle, X } from 'lucide-react';

interface ExportConfirmModalProps {
  open: boolean;
  yellowCount: number;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ExportConfirmModal({
  open,
  yellowCount,
  onCancel,
  onConfirm,
}: ExportConfirmModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-confirm-title"
      data-testid="export-yellow-confirm-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 px-4 backdrop-blur-2xs"
    >
      <div className="w-full max-w-md rounded-2xl border border-amber-200 bg-white p-5 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h3
                id="export-confirm-title"
                className="text-base font-bold text-slate-900"
              >
                Xác nhận xuất đề khi còn câu Vàng
              </h3>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Hiện còn <strong className="text-amber-900">{yellowCount} câu Vàng</strong> (chưa kiểm định, cần xem hoặc nghi ngờ lệch nhẹ), không có câu Đỏ. Bạn có muốn tiếp tục xuất đề không?
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Đóng hộp thoại xác nhận"
            onClick={onCancel}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            data-testid="export-yellow-cancel-btn"
            onClick={onCancel}
            className="btn-secondary px-4 py-2 text-xs cursor-pointer"
          >
            Kiểm tra lại
          </button>
          <button
            type="button"
            data-testid="export-yellow-confirm-btn"
            onClick={onConfirm}
            className="btn-primary px-4 py-2 text-xs cursor-pointer"
          >
            Vẫn xuất đề ({yellowCount} câu Vàng)
          </button>
        </div>
      </div>
    </div>
  );
}
