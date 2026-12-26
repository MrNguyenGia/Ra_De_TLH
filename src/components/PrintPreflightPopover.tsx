import { useEffect, useMemo, useRef, useState } from 'react';
import { Printer, X } from 'lucide-react';
import type { CauHoi, MauHinh } from '../types/exam.ts';
import { kiemTraIn } from '../utils/printPreflight.ts';

export interface PrintPreflightPopoverProps {
  cauHoi: CauHoi[];
  extraTemplates?: MauHinh[];
}

export function PrintPreflightPopover({
  cauHoi,
  extraTemplates = [],
}: PrintPreflightPopoverProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const report = useMemo(
    () => kiemTraIn(cauHoi, extraTemplates),
    [cauHoi, extraTemplates],
  );

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  if (cauHoi.length === 0) return null;

  const hasWarnings = report.canhBao.length > 0;

  return (
    <div ref={rootRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        data-testid="print-preflight-btn"
        className={`chip ${hasWarnings ? 'chip-warn' : 'chip-neutral'} cursor-pointer whitespace-nowrap tabular-nums`}
      >
        <Printer className="w-3.5 h-3.5" aria-hidden="true" />
        <span>
          {hasWarnings
            ? `In ấn: ${report.canhBao.length} cảnh báo`
            : `In ấn: ${report.nhanSoTrang}`}
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Kiểm tra trước khi in"
          className="absolute right-0 z-40 mt-2 w-80 sm:w-96 rounded-xl border border-slate-200 bg-white p-3.5 shadow-lg space-y-2.5"
        >
          <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2">
            <div>
              <p className="text-xs font-bold text-slate-900">Kiểm tra photocopy đen trắng</p>
              <p className="text-[11px] text-slate-600 tabular-nums">{report.nhanSoTrang}</p>
            </div>
            <button
              type="button"
              aria-label="Đóng kiểm tra in ấn"
              onClick={() => setOpen(false)}
              className="btn-ghost p-1"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {report.canhBao.length === 0 ? (
            <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-2">
              Không phát hiện vấn đề nét mảnh, chữ quá nhỏ hoặc trùng màu khi photocopy đen trắng.
            </p>
          ) : (
            <ul className="max-h-60 overflow-y-auto space-y-2">
              {report.canhBao.map((w, i) => (
                <li
                  key={`${w.cauId}-${w.loai}-${i}`}
                  className="rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-2 text-xs text-amber-950"
                >
                  <span className="font-semibold">Câu {w.cauIndex}: </span>
                  {w.thongDiep}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
