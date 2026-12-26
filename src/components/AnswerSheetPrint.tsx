import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import type { SoCauTheoDang } from '../utils/gradingStats.ts';

interface AnswerSheetPrintProps {
  open: boolean;
  onClose: () => void;
  tenLop: string;
  title?: string;
  schoolName?: string;
  soCau: SoCauTheoDang;
  maDeDigits?: number;
}

const MC_LETTERS = ['A', 'B', 'C', 'D'] as const;
const TF_ITEMS = ['a', 'b', 'c', 'd'] as const;
const SHORT_ROWS = ['-', ',', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

export function AnswerSheetPrint({
  open,
  onClose,
  tenLop,
  title = 'PHIẾU TRẢ LỜI TRẮC NGHIỆM & TỰ LUẬN',
  schoolName = 'TRƯỜNG THPT ............................',
  soCau,
  maDeDigits = 3,
}: AnswerSheetPrintProps) {
  useEffect(() => {
    if (!open) return;
    document.body.classList.add('printing-answer-sheet');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.classList.remove('printing-answer-sheet');
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const hasMc = soCau.nhieu_lua_chon > 0;
  const hasTf = soCau.dung_sai > 0;
  const hasShort = soCau.tra_loi_ngan > 0;
  const hasEssay = soCau.tu_luan > 0;

  const mcCols = soCau.nhieu_lua_chon > 20 ? 3 : soCau.nhieu_lua_chon > 10 ? 2 : 1;
  const mcItemsPerCol = Math.ceil(Math.max(1, soCau.nhieu_lua_chon) / mcCols);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Xem trước và in phiếu trả lời A4"
      data-testid="answer-sheet-modal"
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs overflow-y-auto p-3 sm:p-6 answer-sheet-modal-backdrop"
    >
      {/* Toolbar (hidden when printing) */}
      <div className="max-w-[210mm] mx-auto mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white px-4 py-3 shadow-lg border border-slate-200 print:hidden">
        <div>
          <p className="text-sm font-bold text-slate-900">Phiếu trả lời A4 (tự khớp cấu trúc đề)</p>
          <p className="text-xs text-slate-500">
            Phần I: {soCau.nhieu_lua_chon} câu · Phần II: {soCau.dung_sai} câu · Phần III:{' '}
            {soCau.tra_loi_ngan} câu · Phần IV: {soCau.tu_luan} câu
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="answer-sheet-print-now-btn"
            onClick={() => window.print()}
            className="btn-primary px-4 py-2 text-xs cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            In phiếu (A4)
          </button>
          <button
            type="button"
            data-testid="answer-sheet-close-btn"
            onClick={onClose}
            className="btn-secondary px-3 py-2 text-xs cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            Đóng
          </button>
        </div>
      </div>

      {/* Printable A4 Sheet */}
      <article
        data-testid="answer-sheet-page"
        className="answer-sheet-print-root mx-auto w-full max-w-[210mm] min-h-[297mm] bg-white text-slate-900 shadow-2xl border border-slate-300 rounded-sm p-[12mm] print:shadow-none print:border-0 print:rounded-none print:p-0 print:max-w-none print:min-h-0"
      >
        {/* Header */}
        <div className="border-b-2 border-slate-900 pb-3 mb-3 flex items-start justify-between gap-4">
          <div className="space-y-1 flex-1">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-700">
              {schoolName}
            </div>
            <h1 className="text-base font-extrabold tracking-tight text-slate-950 uppercase">
              {title}
            </h1>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 pt-2 text-[12px]">
              <div className="flex items-end gap-1.5">
                <span className="font-semibold whitespace-nowrap">Họ và tên:</span>
                <span className="flex-1 border-b border-dotted border-slate-600 h-4" />
              </div>
              <div className="flex items-end gap-3">
                <div className="flex items-end gap-1.5 flex-1">
                  <span className="font-semibold whitespace-nowrap">Lớp:</span>
                  <span className="flex-1 border-b border-dotted border-slate-600 h-4 px-1 text-[11px]">
                    {tenLop}
                  </span>
                </div>
                <div className="flex items-end gap-1.5">
                  <span className="font-semibold whitespace-nowrap">STT:</span>
                  <span className="w-10 border-b border-dotted border-slate-600 h-4" />
                </div>
              </div>
            </div>
          </div>

          {/* Exam Code & Score Box */}
          <div className="flex items-stretch gap-2 shrink-0">
            <div className="border border-slate-900 px-2.5 py-1.5 text-center">
              <div className="text-[10px] font-bold uppercase tracking-wide mb-1">Mã đề</div>
              <div className="flex items-center justify-center gap-0.5">
                {Array.from({ length: Math.max(3, maDeDigits) }).map((_, i) => (
                  <span
                    key={i}
                    className="inline-block w-5 h-6 border border-slate-800 bg-white"
                  />
                ))}
              </div>
            </div>
            <div className="border border-slate-900 px-3 py-1.5 text-center min-w-[66px]">
              <div className="text-[10px] font-bold uppercase tracking-wide mb-1">Điểm</div>
              <div className="h-6" />
            </div>
          </div>
        </div>

        <p className="text-[10px] text-slate-600 italic mb-3">
          Hướng dẫn: Tô kín một ô tròn bằng bút chì hoặc bút bi xanh/đen. Muốn đổi đáp án phải tẩy sạch hoặc gạch chéo rõ ràng ô cũ.
        </p>

        {/* PHẦN I: TRẮC NGHIỆM NHIỀU LỰA CHỌN */}
        {hasMc && (
          <section className="mb-4" data-testid="sheet-part-1">
            <h2 className="text-[11px] font-extrabold uppercase tracking-wide bg-slate-100 border border-slate-800 px-2 py-1 mb-2">
              Phần I. Trắc nghiệm nhiều lựa chọn ({soCau.nhieu_lua_chon} câu)
            </h2>
            <div
              className="grid gap-3"
              style={{ gridTemplateColumns: `repeat(${mcCols}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: mcCols }).map((_, colIdx) => {
                const start = colIdx * mcItemsPerCol;
                const end = Math.min(soCau.nhieu_lua_chon, start + mcItemsPerCol);
                if (start >= end) return null;
                return (
                  <table
                    key={colIdx}
                    className="w-full border-collapse border border-slate-800 text-[11px]"
                  >
                    <thead>
                      <tr className="bg-slate-50">
                        <th className="border border-slate-700 py-0.5 px-1.5 w-10 text-center font-bold">
                          Câu
                        </th>
                        {MC_LETTERS.map((l) => (
                          <th
                            key={l}
                            className="border border-slate-700 py-0.5 px-1 text-center font-bold"
                          >
                            {l}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {Array.from({ length: end - start }).map((__, rIdx) => {
                        const qNo = start + rIdx + 1;
                        return (
                          <tr key={qNo}>
                            <td className="border border-slate-400 py-1 px-1.5 text-center font-semibold tabular-nums">
                              {qNo}
                            </td>
                            {MC_LETTERS.map((l) => (
                              <td
                                key={l}
                                className="border border-slate-400 py-1 text-center"
                              >
                                <span className="inline-flex items-center justify-center w-4 h-4 rounded-full border border-slate-800 text-[8px] font-medium text-slate-400">
                                  {l}
                                </span>
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                );
              })}
            </div>
          </section>
        )}

        {/* PHẦN II: ĐÚNG / SAI */}
        {hasTf && (
          <section className="mb-4 break-inside-avoid" data-testid="sheet-part-2">
            <h2 className="text-[11px] font-extrabold uppercase tracking-wide bg-slate-100 border border-slate-800 px-2 py-1 mb-2">
              Phần II. Trắc nghiệm Đúng / Sai ({soCau.dung_sai} câu)
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 print:grid-cols-4">
              {Array.from({ length: soCau.dung_sai }).map((_, idx) => (
                <table
                  key={idx}
                  className="w-full border-collapse border border-slate-800 text-[10.5px]"
                >
                  <thead>
                    <tr className="bg-slate-50">
                      <th className="border border-slate-700 py-0.5 px-1 text-center font-bold" colSpan={3}>
                        Câu {idx + 1}
                      </th>
                    </tr>
                    <tr className="bg-slate-50 text-[9.5px]">
                      <th className="border border-slate-700 py-0.5 px-1 w-8">Ý</th>
                      <th className="border border-slate-700 py-0.5 px-1">Đúng</th>
                      <th className="border border-slate-700 py-0.5 px-1">Sai</th>
                    </tr>
                  </thead>
                  <tbody>
                    {TF_ITEMS.map((sub) => (
                      <tr key={sub}>
                        <td className="border border-slate-400 py-0.5 text-center font-semibold">
                          {sub})
                        </td>
                        <td className="border border-slate-400 py-0.5 text-center">
                          <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full border border-slate-800 text-[7.5px] font-semibold text-slate-500">
                            Đ
                          </span>
                        </td>
                        <td className="border border-slate-400 py-0.5 text-center">
                          <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full border border-slate-800 text-[7.5px] font-semibold text-slate-500">
                            S
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ))}
            </div>
          </section>
        )}

        {/* PHẦN III: TRẢ LỜI NGẮN */}
        {hasShort && (
          <section className="mb-4 break-inside-avoid" data-testid="sheet-part-3">
            <h2 className="text-[11px] font-extrabold uppercase tracking-wide bg-slate-100 border border-slate-800 px-2 py-1 mb-2">
              Phần III. Trả lời ngắn ({soCau.tra_loi_ngan} câu — tối đa 4 ô ký tự gồm dấu &quot;-&quot;, &quot;,&quot; và chữ số)
            </h2>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 print:grid-cols-6">
              {Array.from({ length: soCau.tra_loi_ngan }).map((_, idx) => (
                <div key={idx} className="border border-slate-800 p-1">
                  <div className="text-[10px] font-bold text-center border-b border-slate-400 pb-0.5 mb-1">
                    Câu {idx + 1}
                  </div>
                  {/* 4 write-in boxes */}
                  <div className="grid grid-cols-4 gap-0.5 mb-1">
                    {[0, 1, 2, 3].map((c) => (
                      <div
                        key={c}
                        className="h-4 border border-slate-800 bg-white"
                      />
                    ))}
                  </div>
                  {/* 4 columns bubble grid */}
                  <div className="space-y-[1.5px]">
                    {SHORT_ROWS.map((sym) => (
                      <div key={sym} className="grid grid-cols-4 gap-0.5">
                        {[0, 1, 2, 3].map((c) => (
                          <div key={c} className="flex justify-center">
                            {(sym === '-' && c !== 0) ||
                            (sym === ',' && (c === 0 || c === 3)) ? (
                              <span className="w-3 h-3" />
                            ) : (
                              <span className="inline-flex items-center justify-center w-3 h-3 rounded-full border border-slate-600 text-[6.5px] leading-none text-slate-600">
                                {sym}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* PHẦN IV: TỰ LUẬN */}
        {hasEssay && (
          <section className="break-inside-avoid" data-testid="sheet-part-4">
            <h2 className="text-[11px] font-extrabold uppercase tracking-wide bg-slate-100 border border-slate-800 px-2 py-1 mb-2">
              Phần IV. Tự luận ({soCau.tu_luan} câu)
            </h2>
            <div className="space-y-3">
              {Array.from({ length: soCau.tu_luan }).map((_, idx) => (
                <div key={idx} className="border border-slate-800 px-2.5 py-2">
                  <div className="text-[10.5px] font-bold text-slate-800 mb-1.5">
                    Câu {idx + 1}:
                  </div>
                  <div className="space-y-4">
                    {Array.from({ length: 5 }).map((__, lineIdx) => (
                      <div
                        key={lineIdx}
                        className="border-b border-dotted border-slate-400 h-2"
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </article>
    </div>,
    document.body,
  );
}
