import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  BookOpen,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  FileCode2,
  FileSpreadsheet,
  Pin,
  RefreshCw,
  Shuffle,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  CauHinhTronDe,
  CauHoi,
  DangCauHoi,
  KetQuaCongChatLuong,
  MaDeDaTron,
  MaMauCauTrucDe,
  MauHinh,
  MonHoc,
  PhanCauTrucDe,
} from '../types/exam.ts';
import {
  MAU_CAU_TRUC_DE,
  TY_LE_CHAM_DUNG_SAI,
  demNhomHinhTrongDanhSach,
  kiemTraCauHinhTronDe,
  layKhoaNhomHinh,
  taoBangDapAn,
  taoCauHinhTronDeMacDinh,
  taoCauTrucKhopNganHang,
  taoHatGiongNgauNhien,
  taoPhanTuMau,
  tinhDiemDungSai,
  tinhTongDiemCauTruc,
  tinhTongSoCauCauTruc,
  tronBoDeThi,
  xuatBangDapAnCSV,
  xuatBangDapAnTSV,
} from '../utils/examShuffler.ts';
import {
  danhGiaCongChatLuongDe,
  tinhPhanBoDapAnMC,
} from '../utils/qualityGate.ts';
import type { VerificationSettings } from '../utils/qualityGateClient.ts';
import { DANH_SACH_DANG_CAU_HO, NHAN_DANG_CAU_HO } from '../utils/questionSchema.ts';
import {
  moDuAnTrongOverleaf,
  taiXuongFileTex,
  taiXuongZipLaTeX,
  taoBoFileLaTeXChoCacMaDe,
  xuatMaDeTexHoanChinh,
} from '../utils/latexExporter.ts';
import { DiagramPreview } from './DiagramPreview.tsx';
import { ExamStylePanel } from './ExamStylePanel.tsx';
import { MathText } from './MathText.tsx';
import { QualityGatePanel } from './QualityGatePanel.tsx';
import { ResilientIllustration } from './ResilientIllustration.tsx';
import {
  loadExamStylePrefs,
  saveExamStylePrefs,
  type ExamExportStylePrefs,
} from '../utils/examTemplateAdapter.ts';
import { ExamDossierModal } from './ExamDossierModal.tsx';
import { PrintPreflightPopover } from './PrintPreflightPopover.tsx';

interface ExamShufflerViewProps {
  questions: CauHoi[];
  monHienTai: MonHoc;
  extraTemplates: MauHinh[];
  examStylePrefs?: ExamExportStylePrefs;
  onChangeExamStylePrefs?: (next: ExamExportStylePrefs) => void;
  initialStructure?: {
    maMauCauTruc: MaMauCauTrucDe;
    phan: Record<DangCauHoi, PhanCauTrucDe>;
  } | null;
  qualityReport?: KetQuaCongChatLuong;
  isRunningQualityGate?: boolean;
  qualityGateError?: string | null;
  waitSecondsRemaining?: number;
  qualityProgress?: { done: number; total: number } | null;
  dailyQuotaMessage?: string | null;
  verificationSettings?: VerificationSettings;
  onChangeVerificationSettings?: (next: VerificationSettings) => void;
  onRunQualityGate?: () => void;
  onRunUnverifiedOnly?: () => void;
  onBalanceAnswers?: () => void;
  onConfirmYellowExport?: (action: () => void) => void;
  onGoToCompose: () => void;
  onLoadSample: () => void;
  onVariantsChange?: (variants: MaDeDaTron[]) => void;
}

const SHORT_PART_LABELS: Record<DangCauHoi, string> = {
  nhieu_lua_chon: 'Phần I · Nhiều lựa chọn',
  dung_sai: 'Phần II · Đúng / Sai',
  tra_loi_ngan: 'Phần III · Trả lời ngắn',
  tu_luan: 'Phần IV · Tự luận',
};

function formatNumberVi(val: number): string {
  const rounded = Math.round(val * 1000) / 1000;
  return Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toString().replace('.', ',');
}

function stripHtmlMathPreview(text: string): string {
  return text
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\ce\{([^}]*)\}/g, '$1')
    .replace(/\\mathrm\{([^}]*)\}/g, '$1')
    .replace(/\$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function ExamShufflerView({
  questions,
  monHienTai,
  extraTemplates,
  examStylePrefs,
  onChangeExamStylePrefs,
  initialStructure,
  qualityReport,
  isRunningQualityGate = false,
  qualityGateError = null,
  waitSecondsRemaining = 0,
  qualityProgress = null,
  dailyQuotaMessage = null,
  verificationSettings,
  onChangeVerificationSettings,
  onRunQualityGate,
  onRunUnverifiedOnly,
  onBalanceAnswers,
  onConfirmYellowExport,
  onGoToCompose,
  onLoadSample,
  onVariantsChange,
}: ExamShufflerViewProps) {
  const [dossierOpen, setDossierOpen] = useState(false);
  const [localStylePrefs, setLocalStylePrefs] =
    useState<ExamExportStylePrefs>(loadExamStylePrefs);
  const effectiveStylePrefs = examStylePrefs ?? localStylePrefs;
  const handleChangeStylePrefs = (next: ExamExportStylePrefs) => {
    if (onChangeExamStylePrefs) {
      onChangeExamStylePrefs(next);
    } else {
      setLocalStylePrefs(next);
      saveExamStylePrefs(next);
    }
  };
  const [config, setConfig] = useState<CauHinhTronDe>(() => {
    const base = taoCauHinhTronDeMacDinh(questions);
    if (initialStructure) {
      return {
        ...base,
        maMauCauTruc: initialStructure.maMauCauTruc,
        phan: {
          nhieu_lua_chon: { ...initialStructure.phan.nhieu_lua_chon },
          dung_sai: { ...initialStructure.phan.dung_sai },
          tra_loi_ngan: { ...initialStructure.phan.tra_loi_ngan },
          tu_luan: { ...initialStructure.phan.tu_luan },
        },
      };
    }
    return base;
  });
  const [variants, setVariants] = useState<MaDeDaTron[]>([]);
  const [selectedCode, setSelectedCode] = useState<string>('');
  const [showAnswersInPreview, setShowAnswersInPreview] = useState<boolean>(true);
  const [shuffleError, setShuffleError] = useState<string | null>(null);
  const [copiedSeed, setCopiedSeed] = useState(false);
  const [copiedTable, setCopiedTable] = useState(false);
  const [includeLessonLabels, setIncludeLessonLabels] = useState(false);
  const [isDirtySinceShuffle, setIsDirtySinceShuffle] = useState(false);
  const prevQuestionCountRef = useRef<number>(questions.length);

  useEffect(() => {
    onVariantsChange?.(variants);
  }, [onVariantsChange, variants]);

  // Sync valid pinned IDs and auto-fit structure when transitioning from empty bank
  useEffect(() => {
    const prevCount = prevQuestionCountRef.current;
    prevQuestionCountRef.current = questions.length;
    const validIds = new Set(questions.map((q) => q.id));
    setConfig((prev) => {
      const nextPinned = prev.cauGhimIds.filter((id) => validIds.has(id));
      if (prevCount === 0 && questions.length > 0 && variants.length === 0) {
        return {
          ...prev,
          maMauCauTruc: 'tuy_chinh',
          phan: taoCauTrucKhopNganHang(questions),
          cauGhimIds: nextPinned,
        };
      }
      if (nextPinned.length === prev.cauGhimIds.length) return prev;
      return { ...prev, cauGhimIds: nextPinned };
    });
  }, [questions, variants.length]);

  const countsByType = useMemo(() => {
    const counts: Record<DangCauHoi, number> = {
      nhieu_lua_chon: 0,
      dung_sai: 0,
      tra_loi_ngan: 0,
      tu_luan: 0,
    };
    for (const q of questions) {
      counts[q.dang] = (counts[q.dang] || 0) + 1;
    }
    return counts;
  }, [questions]);

  const figureCounts = useMemo(
    () => demNhomHinhTrongDanhSach(questions),
    [questions],
  );

  const validation = useMemo(
    () => kiemTraCauHinhTronDe(config, questions),
    [config, questions],
  );

  const tongDiem = useMemo(() => tinhTongDiemCauTruc(config.phan), [config.phan]);
  const tongCauCauTruc = useMemo(
    () => tinhTongSoCauCauTruc(config.phan),
    [config.phan],
  );

  const activePreset = useMemo(
    () =>
      MAU_CAU_TRUC_DE.find((m) => m.ma === config.maMauCauTruc) ||
      MAU_CAU_TRUC_DE[MAU_CAU_TRUC_DE.length - 1],
    [config.maMauCauTruc],
  );

  const answerRows = useMemo(() => taoBangDapAn(variants), [variants]);

  const effectiveQualityReport = useMemo(
    () => qualityReport ?? danhGiaCongChatLuongDe(questions, extraTemplates),
    [extraTemplates, qualityReport, questions],
  );

  const activeVariant = useMemo(
    () => variants.find((v) => v.maDe === selectedCode) || variants[0] || null,
    [selectedCode, variants],
  );

  const parameterizedCount = useMemo(
    () => questions.filter((q) => Boolean(q.paramTemplate)).length,
    [questions],
  );

  const unparameterizedVariantCount = useMemo(() => {
    if (!config.dungBienTheSoLieu || variants.length === 0) return 0;
    const seen = new Set<string>();
    for (const v of variants) {
      for (const q of v.tatCaCauHoi) {
        if (q.chuaThamSoHoa) seen.add(q.cauHoiGocId);
      }
    }
    return seen.size;
  }, [config.dungBienTheSoLieu, variants]);

  const activeVariantMcDistribution = useMemo(() => {
    if (!activeVariant) return null;
    const mapped: CauHoi[] = activeVariant.tatCaCauHoi.map((item) => ({
      id: item.cauHoiGocId,
      dang: item.dang,
      mucDo: item.mucDo,
      noiDung: item.noiDung,
      phuongAn: item.phuongAn,
      dapAn: item.dapAn,
      loiGiai: item.loiGiai,
      hinh: item.hinh,
    }));
    return tinhPhanBoDapAnMC(mapped);
  }, [activeVariant]);

  const updateConfig = (updater: (prev: CauHinhTronDe) => CauHinhTronDe) => {
    setConfig((prev) => updater(prev));
    setShuffleError(null);
    if (variants.length > 0) {
      setIsDirtySinceShuffle(true);
    }
  };

  const handleSelectPreset = (ma: MaMauCauTrucDe) => {
    updateConfig((prev) => ({
      ...prev,
      maMauCauTruc: ma,
      phan:
        ma === 'tuy_chinh' && prev.maMauCauTruc !== 'tuy_chinh'
          ? { ...prev.phan }
          : taoPhanTuMau(ma),
    }));
  };

  const handleMatchCurrentBank = () => {
    updateConfig((prev) => ({
      ...prev,
      maMauCauTruc: 'tuy_chinh',
      phan: taoCauTrucKhopNganHang(questions),
    }));
  };

  const handlePartChange = (
    dang: DangCauHoi,
    field: 'soCau' | 'diemPhan',
    rawValue: string,
  ) => {
    const parsed = field === 'soCau' ? parseInt(rawValue || '0', 10) : parseFloat(rawValue || '0');
    const safeVal = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
    updateConfig((prev) => ({
      ...prev,
      maMauCauTruc: 'tuy_chinh',
      phan: {
        ...prev.phan,
        [dang]: {
          ...prev.phan[dang],
          [field]: safeVal,
        },
      },
    }));
  };

  const handleTogglePin = (id: string) => {
    updateConfig((prev) => {
      const exists = prev.cauGhimIds.includes(id);
      return {
        ...prev,
        cauGhimIds: exists
          ? prev.cauGhimIds.filter((item) => item !== id)
          : [...prev.cauGhimIds, id],
      };
    });
  };

  const handleRunShuffle = () => {
    setShuffleError(null);
    if (!effectiveQualityReport.datChuanXuat) {
      setShuffleError(
        `Không thể trộn & xuất đề khi còn ${effectiveQualityReport.soDo} câu bị gắn cờ Đỏ ở Cổng kiểm tra chất lượng.`,
      );
      return;
    }
    const check = kiemTraCauHinhTronDe(config, questions);
    if (!check.hopLe) {
      setShuffleError(check.loi || 'Cấu hình trộn đề chưa hợp lệ.');
      return;
    }

    try {
      const generated = tronBoDeThi(questions, config);
      setVariants(generated);
      setSelectedCode(generated[0]?.maDe || '');
      setIsDirtySinceShuffle(false);
    } catch (err) {
      setShuffleError(
        err instanceof Error ? err.message : 'Không thể trộn mã đề.',
      );
    }
  };

  const handleCopySeed = async () => {
    try {
      await navigator.clipboard.writeText(config.hatGiong.trim());
      setCopiedSeed(true);
      setTimeout(() => setCopiedSeed(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCopyTableTSV = async () => {
    if (variants.length === 0) return;
    try {
      await navigator.clipboard.writeText(xuatBangDapAnTSV(variants));
      setCopiedTable(true);
      setTimeout(() => setCopiedTable(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadCSV = () => {
    if (variants.length === 0) return;
    const csv = xuatBangDapAnCSV(variants);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const safeSeed = config.hatGiong.trim().replace(/[^a-zA-Z0-9_-]+/g, '_') || 'seed';
    link.download = `bang-dap-an-${safeSeed}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (questions.length === 0) {
    return (
      <div className="surface-card p-6 sm:p-8 max-w-2xl mx-auto space-y-5">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
            <Shuffle className="w-5 h-5" aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <h1 className="text-base sm:text-xl font-bold tracking-tight text-ink">
              Chưa có câu hỏi để trộn mã đề
            </h1>
            <p className="text-sm text-ink-2">
              3 bước trộn đề: <strong>1.</strong> Soạn hoặc nạp bộ câu hỏi → <strong>2.</strong> Chọn cấu trúc &amp; số mã đề → <strong>3.</strong> Xuất tệp LaTeX và bảng đáp án.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onGoToCompose}
            className="btn-primary h-10 px-4 text-sm cursor-pointer"
          >
            Quay lại Soạn câu hỏi
          </button>
          <button
            type="button"
            onClick={onLoadSample}
            className="btn-secondary h-10 px-4 text-sm cursor-pointer"
          >
            <BookOpen className="w-4 h-4 text-brand" aria-hidden="true" />
            Nạp đề mẫu (4 câu)
          </button>
        </div>
      </div>
    );
  }

  const tfPart = config.phan.dung_sai;
  const tfPerQuestion =
    tfPart.soCau > 0 && tfPart.diemPhan > 0 ? tfPart.diemPhan / tfPart.soCau : 1;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Configuration Column */}
      <aside className="lg:col-span-5 space-y-5">
        <div className="surface-card p-5 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900">
                Trộn mã đề bằng thuật toán
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Xử lý hoàn toàn bằng mã nguồn theo hạt giống, không dùng AI.
              </p>
            </div>
            <button
              type="button"
              onClick={handleMatchCurrentBank}
              className="btn-tint-blue px-3 py-1.5 text-xs cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              Khớp ngân hàng ({questions.length} câu)
            </button>
          </div>

          {/* 1. Structure Presets */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-700">
              Mẫu cấu trúc đề
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-2">
              {MAU_CAU_TRUC_DE.map((mau) => {
                const active = config.maMauCauTruc === mau.ma;
                return (
                  <button
                    key={mau.ma}
                    type="button"
                    onClick={() => handleSelectPreset(mau.ma)}
                    aria-pressed={active}
                    className={`rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap truncate ${
                      active
                        ? 'border-transparent bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-600/25'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50/40 hover:text-blue-800'
                    }`}
                  >
                    {mau.ten}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              {activePreset.moTa}
            </p>
          </div>

          {/* 2. Part Counts & Score Matrix (Must sum to 10) */}
          <div className="space-y-2.5 pt-3 border-t border-slate-100">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-slate-800">
                Số câu &amp; điểm từng phần
              </span>
              <span
                data-testid="total-score-indicator"
                className={`text-xs font-semibold tabular-nums ${
                  Math.abs(tongDiem - 10) <= 1e-6
                    ? 'text-emerald-700'
                    : 'text-red-700'
                }`}
              >
                Tổng: {formatNumberVi(tongDiem)} / 10 điểm
              </span>
            </div>

            <div className="rounded-lg border border-slate-200 overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-2.5 text-left font-medium">Phần</th>
                    <th className="py-2 px-2 text-right font-medium">Số câu</th>
                    <th className="py-2 px-2 text-right font-medium">Điểm phần</th>
                    <th className="py-2 px-2.5 text-right font-medium">Đ/câu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {DANH_SACH_DANG_CAU_HO.map((dang) => {
                    const part = config.phan[dang];
                    const available = countsByType[dang] || 0;
                    const lackQuestions = part.soCau > available;
                    const perQ =
                      part.soCau > 0 && part.diemPhan > 0
                        ? part.diemPhan / part.soCau
                        : 0;
                    return (
                      <tr key={dang} className="bg-white">
                        <td className="py-2 px-2.5">
                          <div className="font-medium text-slate-800">
                            {SHORT_PART_LABELS[dang]}
                          </div>
                          <div
                            className={`text-[11px] tabular-nums ${
                              lackQuestions ? 'text-amber-700 font-medium' : 'text-slate-500'
                            }`}
                          >
                            Hiện có {available} câu
                            {lackQuestions ? ` (thiếu ${part.soCau - available})` : ''}
                          </div>
                        </td>
                        <td className="py-2 px-1.5 text-right">
                          <input
                            type="number"
                            min={0}
                            max={60}
                            step={1}
                            value={part.soCau}
                            aria-label={`Số câu ${NHAN_DANG_CAU_HO[dang]}`}
                            onChange={(e) =>
                              handlePartChange(dang, 'soCau', e.target.value)
                            }
                            className={`w-16 rounded-md border px-2 py-1 text-right tabular-nums text-slate-900 focus:outline-none ${
                              lackQuestions
                                ? 'border-amber-400 bg-amber-50/40 focus:border-amber-600'
                                : 'border-slate-300 focus:border-sky-600'
                            }`}
                          />
                        </td>
                        <td className="py-2 px-1.5 text-right">
                          <input
                            type="number"
                            min={0}
                            max={10}
                            step={0.25}
                            value={part.diemPhan}
                            aria-label={`Điểm ${NHAN_DANG_CAU_HO[dang]}`}
                            onChange={(e) =>
                              handlePartChange(dang, 'diemPhan', e.target.value)
                            }
                            className="w-16 rounded-md border border-slate-300 px-2 py-1 text-right tabular-nums text-slate-900 focus:border-sky-600 focus:outline-none"
                          />
                        </td>
                        <td className="py-2 px-2.5 text-right tabular-nums text-slate-600">
                          {perQ > 0 ? `${formatNumberVi(perQ)}đ` : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* True / False 10%-25%-50%-100% Scoring Rule */}
            <div
              data-testid="tf-scoring-rubric"
              className="rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2.5 space-y-1.5"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-800">
                  Quy tắc chấm câu Đúng / Sai
                </span>
                <span className="text-slate-500 tabular-nums">
                  {tfPart.soCau > 0
                    ? `Mỗi câu ${formatNumberVi(tfPerQuestion)}đ`
                    : 'Mặc định 1đ/câu'}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5 text-center text-[11px] tabular-nums">
                {TY_LE_CHAM_DUNG_SAI.map((tier) => (
                  <div
                    key={tier.soY}
                    className="rounded border border-slate-200 bg-white py-1.5 px-1"
                  >
                    <div className="font-semibold text-slate-800">
                      {tier.soY} ý · {tier.phanTram}%
                    </div>
                    <div className="text-slate-500">
                      {formatNumberVi(tinhDiemDungSai(tier.soY, tfPerQuestion))}đ
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 3. Seed & Number of Variants */}
          <div className="space-y-3 pt-3 border-t border-slate-100">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="shuffle-count"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Số mã đề
                </label>
                <input
                  id="shuffle-count"
                  type="number"
                  min={1}
                  max={24}
                  value={config.soMaDe}
                  onChange={(e) =>
                    updateConfig((prev) => ({
                      ...prev,
                      soMaDe: Math.max(1, Math.min(24, Number(e.target.value) || 1)),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm tabular-nums text-slate-900 focus:border-sky-600 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="shuffle-start-code"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Mã đề bắt đầu
                </label>
                <input
                  id="shuffle-start-code"
                  type="number"
                  min={1}
                  max={9999}
                  value={config.maDeBatDau}
                  onChange={(e) =>
                    updateConfig((prev) => ({
                      ...prev,
                      maDeBatDau: Math.max(1, Number(e.target.value) || 101),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm tabular-nums text-slate-900 focus:border-sky-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="shuffle-seed"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Mã hạt giống (dùng lại mã này để trộn giống hệt)
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="shuffle-seed"
                  type="text"
                  value={config.hatGiong}
                  onChange={(e) =>
                    updateConfig((prev) => ({
                      ...prev,
                      hatGiong: e.target.value,
                    }))
                  }
                  placeholder="VD: DE2026"
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono text-slate-900 focus:border-sky-600 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() =>
                    updateConfig((prev) => ({
                      ...prev,
                      hatGiong: taoHatGiongNgauNhien(),
                    }))
                  }
                  className="btn-secondary px-3 py-1.5 text-xs cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                  Đổi mã
                </button>
              </div>
            </div>

            {/* Shuffling Options */}
            <div className="space-y-2 pt-1">
              <span className="block text-xs font-medium text-slate-700">
                Tùy chọn trộn &amp; ràng buộc
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1.5">
                {[
                  { key: 'tronCau' as const, label: 'Trộn thứ tự câu hỏi trong từng phần' },
                  { key: 'tronPhuongAn' as const, label: 'Trộn phương án A - D (nhiều lựa chọn)' },
                  { key: 'tronYDungSai' as const, label: 'Trộn ý a - d (câu Đúng / Sai)' },
                  { key: 'giuTheoMucDo' as const, label: 'Giữ thứ tự theo mức độ (Nhận biết → VDC)' },
                  { key: 'giuNhomChungHinh' as const, label: 'Giữ nhóm câu hỏi chung hình nằm liền kề' },
                  {
                    key: 'dungBienTheSoLieu' as const,
                    label: 'Mỗi mã đề dùng số liệu riêng',
                  },
                ].map((opt) => (
                  <label
                    key={opt.key}
                    className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-xs text-slate-800 cursor-pointer hover:bg-slate-50 transition-colors ${
                      opt.key === 'dungBienTheSoLieu' && config.dungBienTheSoLieu
                        ? 'border-emerald-300 bg-emerald-50/50'
                        : 'border-slate-200'
                    }`}
                  >
                    <input
                      type="checkbox"
                      data-testid={
                        opt.key === 'dungBienTheSoLieu'
                          ? 'toggle-param-variants'
                          : undefined
                      }
                      checked={Boolean(config[opt.key])}
                      onChange={(e) =>
                        updateConfig((prev) => ({
                          ...prev,
                          [opt.key]: e.target.checked,
                        }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-sky-700 focus:ring-sky-600"
                    />
                    <span className="flex-1">{opt.label}</span>
                    {opt.key === 'dungBienTheSoLieu' && (
                      <span className="text-[11px] font-medium text-slate-500 tabular-nums shrink-0">
                        {parameterizedCount}/{questions.length} câu
                      </span>
                    )}
                  </label>
                ))}
              </div>
              {config.dungBienTheSoLieu && parameterizedCount === 0 && (
                <p className="text-[11px] text-amber-700">
                  Hiện chưa có câu hỏi nào có mẫu tham số hóa. Khi tạo đề định lượng mới bằng AI hoặc gắn mẫu, các mã đề sẽ tự sinh số liệu riêng.
                </p>
              )}
              {unparameterizedVariantCount > 0 && (
                <p
                  data-testid="unparameterized-variant-warning"
                  className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5"
                >
                  Có {unparameterizedVariantCount} câu &ldquo;Chưa tham số hóa&rdquo; (không sinh được bộ số liệu hợp lệ) — đã giữ nguyên số liệu gốc.
                </p>
              )}
            </div>
          </div>

          {/* 4. Pin Questions */}
          <div className="space-y-2 pt-3 border-t border-slate-100">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-800">
                Ghim câu cố định vị trí
              </span>
              <span className="text-slate-500 tabular-nums">
                Đã ghim: {config.cauGhimIds.length} câu
              </span>
            </div>
            <div className="max-h-52 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
              {questions.map((q, idx) => {
                const pinned = config.cauGhimIds.includes(q.id);
                const figKey = layKhoaNhomHinh(q.hinh);
                const isSharedFig = figKey ? (figureCounts.get(figKey) || 0) > 1 : false;
                return (
                  <div
                    key={q.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-slate-700 font-medium">
                        <span className="tabular-nums">Câu {idx + 1}</span>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <span className="text-sky-800">{NHAN_DANG_CAU_HO[q.dang]}</span>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <span className="text-slate-500">{q.mucDo}</span>
                        {isSharedFig && (
                          <>
                            <span aria-hidden="true" className="text-slate-300">·</span>
                            <span className="text-amber-700">Chung hình</span>
                          </>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {stripHtmlMathPreview(q.noiDung)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleTogglePin(q.id)}
                      aria-pressed={pinned}
                      aria-label={`${pinned ? 'Bỏ ghim' : 'Ghim'} Câu ${idx + 1}`}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        pinned
                          ? 'border-blue-600 bg-blue-50 text-blue-800'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:bg-blue-50/40'
                      }`}
                    >
                      <Pin className="w-3 h-3" aria-hidden="true" />
                      {pinned ? 'Đã ghim' : 'Ghim'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {!effectiveQualityReport.datChuanXuat && (
            <div
              role="alert"
              data-testid="shuffle-quality-lock-alert"
              className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2.5 text-xs text-rose-900"
            >
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" aria-hidden="true" />
              <span>
                <strong>Đang khóa xuất &amp; trộn:</strong> còn {effectiveQualityReport.soDo} câu bị lỗi (Đỏ). Hãy sửa hoặc chạy Cổng kiểm tra chất lượng trước khi trộn &amp; xuất đề.
              </span>
            </div>
          )}

          {/* Validation alert */}
          {(!validation.hopLe || shuffleError) && (
            <div
              role="alert"
              data-testid="shuffle-validation-error"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800"
            >
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" aria-hidden="true" />
              <span>{shuffleError || validation.loi}</span>
            </div>
          )}

          <button
            type="button"
            onClick={handleRunShuffle}
            disabled={!validation.hopLe || !effectiveQualityReport.datChuanXuat || isRunningQualityGate}
            data-testid="run-shuffle-btn"
            className="btn-primary w-full px-4 py-3 text-sm cursor-pointer"
          >
            <Shuffle className="w-4 h-4" aria-hidden="true" />
            Trộn {config.soMaDe} mã đề ({tongCauCauTruc} câu · 10 điểm)
          </button>
        </div>
      </aside>

      {/* Right Output Column */}
      <section className="lg:col-span-7 space-y-5" aria-label="Kết quả trộn mã đề">
        <QualityGatePanel
          questions={questions}
          report={effectiveQualityReport}
          isRunning={isRunningQualityGate}
          gateError={qualityGateError}
          waitSecondsRemaining={waitSecondsRemaining}
          progress={qualityProgress}
          dailyQuotaMessage={dailyQuotaMessage}
          settings={verificationSettings}
          onChangeSettings={onChangeVerificationSettings}
          onRunGate={() => onRunQualityGate?.()}
          onRunUnverifiedOnly={onRunUnverifiedOnly}
          onBalanceAnswers={onBalanceAnswers}
          compact
        />

        {variants.length === 0 ? (
          <div className="surface-card p-6 sm:p-8 text-center space-y-5">
            <div className="max-w-lg mx-auto">
              <ResilientIllustration
                src="/src/assets/images/exam_matrix_blueprint_1797323866210.jpg"
                alt="Minh họa bộ đề thi trắc nghiệm và bảng ma trận đáp án"
                fallbackTitle="Sẵn sàng trộn mã đề & xuất bảng đáp án"
              />
            </div>
            <div className="space-y-1.5">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                <FileSpreadsheet className="w-5 h-5" aria-hidden="true" />
              </div>
              <h2 className="text-lg font-bold tracking-tight text-slate-900">
                Sẵn sàng trộn mã đề &amp; xuất bảng đáp án
              </h2>
              <p className="text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
                Kiểm tra mẫu cấu trúc (tổng 10 điểm), mã hạt giống và các ràng buộc ở cột bên trái rồi nhấn{' '}
                <strong className="text-slate-800">Trộn {config.soMaDe} mã đề</strong> để tạo bộ mã đề và bảng đáp án.
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Summary Strip & LaTeX / Overleaf / ZIP Export */}
            <div className="surface-card px-5 py-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                    <span className="text-sm font-bold text-slate-900">
                      Đã tạo {variants.length} mã đề
                    </span>
                    <span>Mẫu: {activePreset.ten}</span>
                    <span>
                      Hạt giống:{' '}
                      <strong className="font-mono text-slate-800">
                        {config.hatGiong.trim()}
                      </strong>
                    </span>
                  </div>
                  {isDirtySinceShuffle && (
                    <p className="text-xs text-amber-700 mt-1">
                      Cấu hình vừa thay đổi — nhấn nút Trộn mã đề để cập nhật kết quả.
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => void handleCopySeed()}
                  className="btn-secondary px-3 py-1.5 text-xs cursor-pointer"
                >
                  {copiedSeed ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                      Đã chép hạt giống
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                      Sao chép hạt giống
                    </>
                  )}
                </button>
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-xs text-slate-500">
                    Xuất LaTeX (chỉ nạp gói cần dùng · kèm file đáp án &amp; ma trận):
                  </span>
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      data-testid="shuffle-include-lesson-labels-toggle"
                      checked={includeLessonLabels}
                      onChange={(e) => setIncludeLessonLabels(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                    />
                    <span>Kèm nhãn bài SGK trong lời giải</span>
                  </label>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <PrintPreflightPopover
                    cauHoi={questions}
                    extraTemplates={extraTemplates}
                  />
                  <button
                    type="button"
                    data-testid="shuffle-open-dossier-btn"
                    disabled={questions.length === 0 || isRunningQualityGate}
                    onClick={() => setDossierOpen(true)}
                    className="btn-secondary px-3.5 py-2 text-xs cursor-pointer"
                  >
                    <FileCheck2 className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
                    Xuất hồ sơ đề (CV 7991)
                  </button>
                  <button
                    type="button"
                    data-testid="shuffle-export-tex-btn"
                    disabled={!effectiveQualityReport.datChuanXuat || isRunningQualityGate}
                    onClick={() => {
                      if (!activeVariant || !effectiveQualityReport.datChuanXuat) return;
                      const doExport = () => {
                        const tex = xuatMaDeTexHoanChinh(
                          activeVariant,
                          monHienTai,
                          extraTemplates,
                          effectiveStylePrefs.mode === 'solution',
                          includeLessonLabels,
                          {
                            ...effectiveStylePrefs,
                            includeLessonLabels:
                              effectiveStylePrefs.includeLessonLabels || includeLessonLabels,
                          },
                        );
                        taiXuongFileTex(tex, `de-${activeVariant.maDe}.tex`);
                      };
                      if (onConfirmYellowExport) {
                        onConfirmYellowExport(doExport);
                      } else {
                        doExport();
                      }
                    }}
                    className="btn-secondary px-3.5 py-2 text-xs cursor-pointer"
                  >
                    <FileCode2 className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                    Xuất .tex (Mã {activeVariant?.maDe})
                  </button>
                  <button
                    type="button"
                    data-testid="shuffle-open-overleaf-single-btn"
                    disabled={!effectiveQualityReport.datChuanXuat || isRunningQualityGate}
                    onClick={() => {
                      if (!activeVariant || !effectiveQualityReport.datChuanXuat) return;
                      const doExport = () => {
                        const tex = xuatMaDeTexHoanChinh(
                          activeVariant,
                          monHienTai,
                          extraTemplates,
                          effectiveStylePrefs.mode === 'solution',
                          includeLessonLabels,
                          {
                            ...effectiveStylePrefs,
                            includeLessonLabels:
                              effectiveStylePrefs.includeLessonLabels || includeLessonLabels,
                          },
                        );
                        moDuAnTrongOverleaf([{ name: 'main.tex', content: tex }]);
                      };
                      if (onConfirmYellowExport) {
                        onConfirmYellowExport(doExport);
                      } else {
                        doExport();
                      }
                    }}
                    className="btn-overleaf px-3.5 py-2 text-xs cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    Mở Overleaf (Mã {activeVariant?.maDe})
                  </button>
                  <button
                    type="button"
                    data-testid="shuffle-open-overleaf-btn"
                    disabled={!effectiveQualityReport.datChuanXuat || isRunningQualityGate}
                    onClick={() => {
                      if (!effectiveQualityReport.datChuanXuat) return;
                      const doExport = () => {
                        const files = taoBoFileLaTeXChoCacMaDe(
                          variants,
                          config,
                          monHienTai,
                          extraTemplates,
                          includeLessonLabels,
                          {
                            ...effectiveStylePrefs,
                            includeLessonLabels:
                              effectiveStylePrefs.includeLessonLabels || includeLessonLabels,
                          },
                        );
                        moDuAnTrongOverleaf(files);
                      };
                      if (onConfirmYellowExport) {
                        onConfirmYellowExport(doExport);
                      } else {
                        doExport();
                      }
                    }}
                    className="btn-secondary px-3.5 py-2 text-xs cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                    Overleaf ({variants.length} mã)
                  </button>
                  <ExamDossierModal
                    open={dossierOpen}
                    onClose={() => setDossierOpen(false)}
                    cauHoi={questions}
                    mon={monHienTai}
                    lop="THPT"
                    phanCauTruc={config.phan}
                  />
                  <button
                    type="button"
                    data-testid="shuffle-export-zip-btn"
                    disabled={!effectiveQualityReport.datChuanXuat || isRunningQualityGate}
                    onClick={() => {
                      if (!effectiveQualityReport.datChuanXuat) return;
                      const doExport = () => {
                        const files = taoBoFileLaTeXChoCacMaDe(
                          variants,
                          config,
                          monHienTai,
                          extraTemplates,
                          includeLessonLabels,
                          {
                            ...effectiveStylePrefs,
                            includeLessonLabels:
                              effectiveStylePrefs.includeLessonLabels || includeLessonLabels,
                          },
                        );
                        const safeSeed =
                          config.hatGiong.trim().replace(/[^a-zA-Z0-9_-]+/g, '_') || 'de';
                        void taiXuongZipLaTeX(
                          files,
                          `bo-de-latex-${safeSeed}.zip`,
                          variants,
                        );
                      };
                      if (onConfirmYellowExport) {
                        onConfirmYellowExport(doExport);
                      } else {
                        doExport();
                      }
                    }}
                    className="btn-tint-blue px-3.5 py-2 text-xs cursor-pointer"
                  >
                    <Archive className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
                    Tải .zip
                  </button>
                </div>
              </div>
            </div>

            <ExamStylePanel
              prefs={effectiveStylePrefs}
              onChange={handleChangeStylePrefs}
              compact
            />

            {/* 1. Answer Key Matrix Table */}
            <div
              data-testid="answer-matrix-card"
              className="surface-card p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900">
                    Bảng đáp án tất cả mã đề
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Tổng hợp đáp án cho {variants.length} mã đề ({variants[0]?.maDe}–{variants[variants.length - 1]?.maDe}).
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!effectiveQualityReport.datChuanXuat}
                    onClick={() => {
                      if (!effectiveQualityReport.datChuanXuat) return;
                      if (onConfirmYellowExport) {
                        onConfirmYellowExport(() => void handleCopyTableTSV());
                      } else {
                        void handleCopyTableTSV();
                      }
                    }}
                    className="btn-secondary px-3.5 py-2 text-xs cursor-pointer"
                  >
                    {copiedTable ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                        Đã chép bảng
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                        Sao chép bảng (Excel)
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={!effectiveQualityReport.datChuanXuat}
                    onClick={() => {
                      if (!effectiveQualityReport.datChuanXuat) return;
                      if (onConfirmYellowExport) {
                        onConfirmYellowExport(handleDownloadCSV);
                      } else {
                        handleDownloadCSV();
                      }
                    }}
                    className="btn-primary px-3.5 py-2 text-xs cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    Xuất bảng CSV
                  </button>
                </div>
              </div>

              {activeVariant && activeVariantMcDistribution && activeVariantMcDistribution.tongMC >= 4 && (
                <div
                  data-testid="variant-answer-distribution"
                  className="rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2"
                >
                  <span className="font-semibold text-slate-700">
                    Phân bố đáp án Mã {activeVariant.maDe} ({activeVariantMcDistribution.tongMC} câu TNKQ — chuẩn 15%–35%):
                  </span>
                  <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
                    {(['A', 'B', 'C', 'D'] as const).map((letter) => (
                      <span
                        key={letter}
                        className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-800"
                      >
                        {letter}: {activeVariantMcDistribution.phanTram[letter]}%
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table
                  className="w-full text-xs border-separate border-spacing-0"
                  data-testid="answer-matrix-table"
                >
                  <thead className="bg-slate-50 text-slate-700">
                    <tr>
                      <th className="py-2.5 px-3 text-left font-semibold whitespace-nowrap bg-slate-50 border-b border-r border-slate-200">
                        Câu
                      </th>
                      <th className="py-2.5 px-3 text-left font-medium whitespace-nowrap border-b border-r border-slate-200">
                        Phần
                      </th>
                      <th className="py-2.5 px-2.5 text-right font-medium whitespace-nowrap border-b border-r border-slate-200">
                        Điểm
                      </th>
                      {variants.map((v) => (
                        <th
                          key={v.maDe}
                          className="py-2.5 px-3 text-center font-semibold tabular-nums whitespace-nowrap border-b border-r last:border-r-0 border-slate-200"
                        >
                          Mã {v.maDe}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {answerRows.map((row, rIdx) => {
                      const isLast = rIdx === answerRows.length - 1;
                      const rowBorder = isLast ? '' : 'border-b border-slate-100';
                      const isEssay = row.dang === 'tu_luan';
                      return (
                        <tr key={row.thuTu} className="bg-white hover:bg-slate-50/70">
                          <td
                            className={`py-2 px-3 font-semibold text-slate-900 tabular-nums whitespace-nowrap bg-white border-r border-slate-200 ${rowBorder}`}
                          >
                            Câu {row.thuTu}
                          </td>
                          <td
                            className={`py-2 px-3 text-slate-600 whitespace-nowrap border-r border-slate-200 ${rowBorder}`}
                          >
                            {row.tenPhanNgan}
                          </td>
                          <td
                            className={`py-2 px-2.5 text-right text-slate-600 tabular-nums whitespace-nowrap border-r border-slate-200 ${rowBorder}`}
                          >
                            {formatNumberVi(row.diemToiDa)}
                          </td>
                          {variants.map((v) => {
                            const cell = row.dapAnTheoMaDe[v.maDe] || '';
                            return (
                              <td
                                key={v.maDe}
                                title={cell}
                                className={`py-2 px-3 font-medium text-slate-900 tabular-nums border-r last:border-r-0 border-slate-100 ${
                                  isEssay
                                    ? 'text-left align-top'
                                    : 'text-center whitespace-nowrap'
                                } ${rowBorder}`}
                              >
                                {isEssay ? (
                                  <div className="min-w-[220px] max-w-[280px] overflow-x-auto leading-relaxed">
                                    <MathText text={cell} />
                                  </div>
                                ) : cell.includes('$') ? (
                                  <MathText text={cell} />
                                ) : (
                                  cell
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <p className="text-[11px] text-slate-500">
                Ghi chú chấm câu Đúng / Sai: đúng 1 ý = 10% · 2 ý = 25% · 3 ý = 50% · 4 ý = 100% điểm tối đa của câu.
              </p>
            </div>

            {/* 2. Per-Variant Exam Preview */}
            <div
              data-testid="variant-detail-card"
              className="surface-card p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="flex flex-wrap items-center gap-1.5">
                  {variants.map((v) => {
                    const isSelected = activeVariant?.maDe === v.maDe;
                    return (
                      <button
                        key={v.maDe}
                        type="button"
                        onClick={() => setSelectedCode(v.maDe)}
                        className={`rounded-xl px-3.5 py-2 text-xs font-semibold tabular-nums transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 ${
                          isSelected
                            ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-600/25'
                            : 'bg-slate-100 text-slate-700 hover:bg-blue-50 hover:text-blue-800'
                        }`}
                      >
                        Mã đề {v.maDe}
                      </button>
                    );
                  })}
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showAnswersInPreview}
                    onChange={(e) => setShowAnswersInPreview(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                  />
                  <span>Hiện đáp án &amp; lời giải</span>
                </label>
              </div>

              {activeVariant && (
                <div className="space-y-6">
                  {activeVariant.phan.map((part) => (
                    <div key={part.dang} className="space-y-3">
                      <div className="flex flex-wrap items-baseline justify-between gap-2 pb-1.5 border-b border-slate-200">
                        <h3 className="text-sm font-semibold text-slate-900">
                          {part.tenPhan}
                        </h3>
                        <span className="text-xs text-slate-500 tabular-nums">
                          {part.soCau} câu · {formatNumberVi(part.tongDiem)} điểm ({formatNumberVi(part.diemMoiCau)}đ/câu)
                        </span>
                      </div>

                      <div className="space-y-4">
                        {part.cauHoi.map((q) => (
                          <div
                            key={`${activeVariant.maDe}-${q.thuTu}-${q.cauHoiGocId}`}
                            data-testid={`variant-question-${q.thuTu}`}
                            data-source-id={q.cauHoiGocId}
                            className="rounded-lg border border-slate-200 bg-white p-4 space-y-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-slate-900 tabular-nums">
                                  Câu {q.thuTu}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{q.mucDo}</span>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">{formatNumberVi(q.diemToiDa)} điểm</span>
                                {q.duocGhim && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-sky-700 font-medium">Ghim cố định</span>
                                  </>
                                )}
                                {q.nhomHinhKey && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-amber-700 font-medium">Chung hình</span>
                                  </>
                                )}
                                {q.daThamSoHoa && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span
                                      data-testid="variant-param-badge"
                                      className="inline-flex items-center rounded border border-emerald-300 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800"
                                    >
                                      Số liệu riêng
                                    </span>
                                  </>
                                )}
                                {!q.daThamSoHoa && q.chuaThamSoHoa && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span
                                      data-testid="variant-unparam-badge"
                                      className="inline-flex items-center rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800"
                                    >
                                      Chưa tham số hóa
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>

                            <div className="text-sm text-slate-900 leading-relaxed">
                              <MathText text={q.noiDung} />
                            </div>

                            {q.hinh && (
                              <div className="max-w-sm">
                                <DiagramPreview
                                  maMau={q.hinh.maMau}
                                  thongSo={q.hinh.thongSo}
                                  hinh={q.hinh}
                                  extraTemplates={extraTemplates}
                                  monMacDinh={monHienTai}
                                />
                              </div>
                            )}

                            {q.dang === 'nhieu_lua_chon' && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {['A', 'B', 'C', 'D'].map((letter, idx) => {
                                  const isRight = showAnswersInPreview && q.dapAn === letter;
                                  return (
                                    <div
                                      key={letter}
                                      className={`rounded-lg border px-3 py-2 text-sm ${
                                        isRight
                                          ? 'border-emerald-300 bg-emerald-50/70 text-slate-900'
                                          : 'border-slate-200 bg-slate-50/40 text-slate-800'
                                      }`}
                                    >
                                      <span className="font-semibold mr-1.5">{letter}.</span>
                                      <MathText text={q.phuongAn[idx] || ''} />
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            {q.dang === 'dung_sai' && (
                              <div className="space-y-1.5">
                                {q.phuongAn.map((stmt, idx) => (
                                  <div
                                    key={idx}
                                    className="rounded-lg border border-slate-200 bg-slate-50/40 px-3 py-2 text-sm text-slate-800"
                                  >
                                    <MathText text={stmt} />
                                  </div>
                                ))}
                              </div>
                            )}

                            {showAnswersInPreview && (
                              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700 space-y-1">
                                <div className="font-semibold text-slate-900">
                                  Đáp án: <MathText text={q.dapAn} />
                                </div>
                                {q.loiGiai && (
                                  <div className="leading-relaxed">
                                    <MathText text={q.loiGiai} />
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
