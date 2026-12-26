import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  RotateCcw,
  X,
} from 'lucide-react';
import type {
  CauHoi,
  ChuDeTaiLieu,
  DangCauHoi,
  DongMaTran,
  PhanCauTrucDe,
  SoLuongMucDo,
} from '../types/exam.ts';
import {
  docMauDauTrang,
  khoiPhucMauDauTrang,
  luuMauDauTrang,
  taiXuongBlob,
  taoHoSoDe,
  xuatHoSoDocxBlob,
  xuatHoSoHtml,
  type ThongTinDauTrang,
} from '../utils/examDossier.ts';
import { taiXuongTaiLieuWord } from '../utils/matrixExam.ts';

export interface ExamDossierModalProps {
  open: boolean;
  onClose: () => void;
  cauHoi: CauHoi[];
  mon: string;
  lop: string;
  phanCauTruc: Record<DangCauHoi, PhanCauTrucDe>;
  soMucDo?: SoLuongMucDo;
  chuDeList?: ChuDeTaiLieu[];
  rows?: DongMaTran[];
}

const HEADER_FIELDS: Array<{ key: keyof ThongTinDauTrang; label: string }> = [
  { key: 'soGD', label: 'Sở GD&ĐT' },
  { key: 'truong', label: 'Tên trường' },
  { key: 'tenDe', label: 'Tên đề kiểm tra' },
  { key: 'namHoc', label: 'Năm học' },
  { key: 'monLop', label: 'Môn / Lớp' },
  { key: 'thoiGian', label: 'Thời gian làm bài' },
  { key: 'ghiChu', label: 'Ghi chú cuối đầu trang' },
];

export function ExamDossierModal({
  open,
  onClose,
  cauHoi,
  mon,
  lop,
  phanCauTruc,
  soMucDo = 4,
  chuDeList,
  rows,
}: ExamDossierModalProps) {
  const [dauTrang, setDauTrang] = useState<ThongTinDauTrang>(() => docMauDauTrang());
  const [exportingDocx, setExportingDocx] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const hoSo = useMemo(
    () =>
      taoHoSoDe(
        cauHoi,
        { mon, lop, soMucDo, phanCauTruc, chuDeList, rows },
        dauTrang,
      ),
    [cauHoi, chuDeList, dauTrang, lop, mon, phanCauTruc, rows, soMucDo],
  );

  if (!open) return null;

  const updateField = (key: keyof ThongTinDauTrang, value: string) => {
    const next = { ...dauTrang, [key]: value };
    setDauTrang(next);
    luuMauDauTrang(next);
  };

  const handleReset = () => {
    const macDinh = khoiPhucMauDauTrang();
    setDauTrang(macDinh);
  };

  const handleExportDocx = async () => {
    if (hoSo.kiemTraXuat.chanXuat) return;
    setExportingDocx(true);
    try {
      const blob = await xuatHoSoDocxBlob(hoSo);
      taiXuongBlob(blob, 'ho-so-de-kiem-tra-cv7991.docx');
    } finally {
      setExportingDocx(false);
    }
  };

  const handleExportDoc = () => {
    if (hoSo.kiemTraXuat.chanXuat) return;
    const html = xuatHoSoHtml(hoSo);
    taiXuongTaiLieuWord(html, 'ho-so-de-kiem-tra-cv7991.doc');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="exam-dossier-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h3 id="exam-dossier-title" className="text-base font-bold text-slate-900">
              Xuất Hồ sơ đề kiểm tra (Công văn 7991/BGDĐT-GDTrH)
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">
              Gồm đủ 5 phần: Ma trận, Bản đặc tả, Đề kiểm tra, Đáp án và Hướng dẫn chấm.
            </p>
          </div>
          <button
            type="button"
            aria-label="Đóng hộp thoại hồ sơ đề"
            onClick={onClose}
            className="btn-ghost p-1.5"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Kiểm tra trước khi xuất */}
        {hoSo.kiemTraXuat.hopLe ? (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
            <span>
              Đủ điều kiện xuất hồ sơ: <strong>{hoSo.deThi.length} câu</strong>, tổng điểm{' '}
              <strong>{String(hoSo.tongDiem).replace('.', ',')}</strong>, mọi câu đều có đáp án.
            </span>
          </div>
        ) : (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-900 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertCircle className="w-4 h-4 text-rose-700 shrink-0" aria-hidden="true" />
              <span>Chưa thể xuất hồ sơ đề:</span>
            </div>
            <ul className="list-disc pl-5 space-y-0.5">
              {hoSo.kiemTraXuat.loi.map((msg, i) => (
                <li key={i}>{msg}</li>
              ))}
            </ul>
          </div>
        )}

        {hoSo.kiemTraXuat.canhBao.length > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 space-y-0.5">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
              <span>Lưu ý:</span>
            </div>
            <ul className="list-disc pl-5">
              {hoSo.kiemTraXuat.canhBao.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Mẫu đầu trang tùy chỉnh */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-slate-900">Mẫu đầu trang (tự lưu)</h4>
            <button
              type="button"
              onClick={handleReset}
              className="btn-ghost px-2.5 py-1 text-xs"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Khôi phục mặc định
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {HEADER_FIELDS.map(({ key, label }) => (
              <div key={key} className={key === 'ghiChu' ? 'sm:col-span-2' : ''}>
                <label
                  htmlFor={`dossier-header-${key}`}
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  {label}
                </label>
                <input
                  id={`dossier-header-${key}`}
                  type="text"
                  value={dauTrang[key]}
                  onChange={(e) => updateField(key, e.target.value)}
                  className="control-input w-full px-3 py-1.5 text-sm"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Tóm tắt thang điểm Đúng/Sai */}
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
          <span className="font-semibold text-slate-900">Bậc điểm Đúng/Sai (CV 7991):</span>{' '}
          {hoSo.bangDiemDungSai
            .map((b) => `${b.soYDung} ý = ${String(b.diem).replace('.', ',')}`)
            .join(' · ')}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200">
          <button type="button" onClick={onClose} className="btn-ghost px-3 py-2 text-xs">
            Đóng
          </button>
          <button
            type="button"
            disabled={hoSo.kiemTraXuat.chanXuat}
            onClick={handleExportDoc}
            data-testid="dossier-export-doc-btn"
            className="btn-secondary px-3.5 py-2 text-xs"
          >
            <FileText className="w-4 h-4" aria-hidden="true" />
            Tải .doc (cũ)
          </button>
          <button
            type="button"
            disabled={hoSo.kiemTraXuat.chanXuat || exportingDocx}
            onClick={() => void handleExportDocx()}
            data-testid="dossier-export-docx-btn"
            className="btn-primary px-4 py-2 text-xs"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            {exportingDocx ? 'Đang tạo .docx...' : 'Tải Hồ sơ (.docx)'}
          </button>
        </div>
      </div>
    </div>
  );
}
