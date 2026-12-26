import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Info,
  Printer,
  RotateCcw,
} from 'lucide-react';
import type {
  CauHoi,
  DangCauHoi,
  DongMaTran,
  MaDeDaTron,
  MucDo,
  SoLuongMucDo,
} from '../types/exam.ts';
import {
  PHUT_MOI_CAU_MAC_DINH,
  phanTichDe,
  type BaiHoc,
  type CauHinhPhanTich,
  type CauPhanTich,
  type MucNghiemTrong,
} from '../utils/examAnalysis.ts';
import { DANH_SACH_DANG_CAU_HO, NHAN_DANG_CAU_HO } from '../utils/questionSchema.ts';
import type { ExamExportStylePrefs } from '../utils/examTemplateAdapter.ts';

export interface ExamMatrixSnapshot {
  rows: DongMaTran[];
  soMucDo: SoLuongMucDo;
  activeLevels: MucDo[];
  targetPctByLevel: number[];
  tongCau: number;
  tongDiem: number;
  diemTheoDang: Record<DangCauHoi, number>;
}

export interface ExamAnalysisViewProps {
  questions: CauHoi[];
  shuffledVariants: MaDeDaTron[];
  selectedLessons: BaiHoc[];
  matrixSnapshot: ExamMatrixSnapshot | null;
  examStylePrefs: ExamExportStylePrefs;
  onChangeThoiGianMeta?: (minutes: number) => void;
  onGoToQuestion: (cauId: string) => void;
}

type PhutMoiCauKey = keyof typeof PHUT_MOI_CAU_MAC_DINH;

const COEFF_LABELS: Array<{ key: PhutMoiCauKey; label: string; shortLabel: string }> = [
  { key: 'tn_nhan_biet', label: 'Trắc nghiệm · Nhận biết', shortLabel: 'TN NB' },
  { key: 'tn_thong_hieu', label: 'Trắc nghiệm · Thông hiểu', shortLabel: 'TN TH' },
  { key: 'tn_van_dung', label: 'Trắc nghiệm · Vận dụng', shortLabel: 'TN VD' },
  { key: 'tn_van_dung_cao', label: 'Trắc nghiệm · Vận dụng cao', shortLabel: 'TN VDC' },
  { key: 'dung_sai', label: 'Đúng / Sai (mỗi câu 4 ý)', shortLabel: 'Đ/S' },
  { key: 'tra_loi_ngan', label: 'Trả lời ngắn', shortLabel: 'TLN' },
];

const SHORT_DANG_LABEL: Record<DangCauHoi, string> = {
  nhieu_lua_chon: 'Nhiều lựa chọn',
  dung_sai: 'Đúng / Sai',
  tra_loi_ngan: 'Trả lời ngắn',
  tu_luan: 'Tự luận',
};

const LEVEL_SHORT_LABEL: Record<MucDo, string> = {
  'Nhận biết': 'NB',
  'Thông hiểu': 'TH',
  'Vận dụng': 'VD',
  'Vận dụng cao': 'VDC',
};

const LEVEL_BAR_COLOR: Record<MucDo, string> = {
  'Nhận biết': 'bg-sky-600',
  'Thông hiểu': 'bg-blue-600',
  'Vận dụng': 'bg-indigo-600',
  'Vận dụng cao': 'bg-slate-700',
};

const DANG_BAR_COLOR: Record<DangCauHoi, string> = {
  nhieu_lua_chon: 'bg-blue-600',
  dung_sai: 'bg-teal-600',
  tra_loi_ngan: 'bg-amber-600',
  tu_luan: 'bg-indigo-600',
};

const SEVERITY_META: Record<
  MucNghiemTrong,
  { label: string; rowBg: string; badgeText: string; iconColor: string }
> = {
  loi: {
    label: 'Lỗi',
    rowBg: 'bg-rose-50/70',
    badgeText: 'text-rose-800',
    iconColor: 'text-rose-600',
  },
  canh_bao: {
    label: 'Cảnh báo',
    rowBg: 'bg-amber-50/60',
    badgeText: 'text-amber-900',
    iconColor: 'text-amber-600',
  },
  goi_y: {
    label: 'Gợi ý',
    rowBg: 'bg-sky-50/60',
    badgeText: 'text-sky-900',
    iconColor: 'text-sky-600',
  },
};

const SUMMARY_META = {
  tot: {
    title: 'Đề ổn',
    subtitle: 'Không có lỗi hay cảnh báo nghiêm trọng. Đề sẵn sàng để rà soát lần cuối và in.',
    container: 'border-emerald-200 bg-emerald-50/80 text-emerald-950',
    iconWrap: 'bg-emerald-600 text-white',
    Icon: CheckCircle2,
  },
  can_xem: {
    title: 'Nên xem lại',
    subtitle: 'Đề chưa có lỗi chặn, nhưng có một số cảnh báo nên cân nhắc điều chỉnh trước khi in.',
    container: 'border-amber-200 bg-amber-50/80 text-amber-950',
    iconWrap: 'bg-amber-500 text-white',
    Icon: AlertTriangle,
  },
  can_sua: {
    title: 'Cần sửa trước khi in',
    subtitle: 'Phát hiện lỗi ảnh hưởng trực tiếp tới đáp án, hình vẽ hoặc tổng điểm. Vui lòng xử lý trước khi xuất.',
    container: 'border-rose-200 bg-rose-50/80 text-rose-950',
    iconWrap: 'bg-rose-600 text-white',
    Icon: AlertCircle,
  },
} as const;

function extractMinutesFromMeta(raw: string | undefined): number {
  const match = String(raw || '').match(/(\d+(?:[.,]\d+)?)\s*ph[uú]t/i);
  if (!match) return 45;
  const parsed = Number(match[1].replace(',', '.'));
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 45;
}

function formatViNum(val: number, decimals = 1): string {
  const factor = 10 ** decimals;
  const rounded = Math.round(val * factor) / factor;
  return Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toString().replace('.', ',');
}

export function ExamAnalysisView({
  questions,
  shuffledVariants,
  selectedLessons,
  matrixSnapshot,
  examStylePrefs,
  onChangeThoiGianMeta,
  onGoToQuestion,
}: ExamAnalysisViewProps) {
  // 'bank' analyzes original questions (without diem); otherwise a shuffled maDe code (with diem = diemToiDa).
  const [sourceKey, setSourceKey] = useState<string>(() =>
    questions.length > 0 ? 'bank' : shuffledVariants[0]?.maDe ?? 'bank',
  );
  const [thoiGianInput, setThoiGianInput] = useState<string>(() =>
    String(extractMinutesFromMeta(examStylePrefs.meta.thoiGian)),
  );
  const [phutMoiCau, setPhutMoiCau] = useState<Record<PhutMoiCauKey, number>>({
    ...PHUT_MOI_CAU_MAC_DINH,
  });
  const [phutMoiDiemTuLuan, setPhutMoiDiemTuLuan] = useState<number>(5);
  const [severityFilter, setSeverityFilter] = useState<'all' | MucNghiemTrong>('all');
  const [showCoeffEditor, setShowCoeffEditor] = useState<boolean>(false);

  const effectiveSourceKey = useMemo(() => {
    if (sourceKey === 'bank' && questions.length > 0) return 'bank';
    if (shuffledVariants.some((v) => v.maDe === sourceKey)) return sourceKey;
    if (questions.length > 0) return 'bank';
    return shuffledVariants[0]?.maDe ?? 'bank';
  }, [questions.length, shuffledVariants, sourceKey]);

  const activeVariant = useMemo(
    () =>
      effectiveSourceKey !== 'bank'
        ? shuffledVariants.find((v) => v.maDe === effectiveSourceKey) ?? null
        : null,
    [effectiveSourceKey, shuffledVariants],
  );

  // Build lookup of original question metadata (figureCheck, needsReview, kiemDinh, lessonTitle)
  const originalById = useMemo(
    () => new Map(questions.map((q) => [q.id, q])),
    [questions],
  );

  // Question list passed directly to phanTichDe
  const analysisInput = useMemo<CauPhanTich[]>(() => {
    if (activeVariant) {
      return activeVariant.tatCaCauHoi.map((item) => {
        const orig = originalById.get(item.cauHoiGocId);
        return {
          id: item.cauHoiGocId,
          dang: item.dang,
          mucDo: item.mucDo,
          noiDung: item.noiDung,
          phuongAn: item.phuongAn,
          dapAn: item.dapAn,
          loiGiai: item.loiGiai,
          lessonId: item.lessonId ?? orig?.lessonId,
          lessonTitle: item.lessonTitle ?? orig?.lessonTitle,
          diem: item.diemToiDa,
          needsReview: orig?.needsReview,
          figureCheck: orig?.figureCheck ?? null,
          kiemDinh: orig?.kiemDinh ?? null,
        };
      });
    }
    return questions;
  }, [activeVariant, originalById, questions]);

  // Display numbering map: id -> "Câu N"
  const questionLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    if (activeVariant) {
      activeVariant.tatCaCauHoi.forEach((item) => {
        map.set(item.cauHoiGocId, `Câu ${item.thuTu}`);
      });
    } else {
      questions.forEach((q, idx) => {
        map.set(q.id, `Câu ${idx + 1}`);
      });
    }
    return map;
  }, [activeVariant, questions]);

  // Target level ratios derived from matrix snapshot (if a matrix exists)
  const mucTieuMucDo = useMemo<CauHinhPhanTich['mucTieuMucDo']>(() => {
    if (!matrixSnapshot || matrixSnapshot.tongCau <= 0) return undefined;
    const sumTargetPct = matrixSnapshot.targetPctByLevel.reduce(
      (acc, v) => acc + (Number.isFinite(v) && v > 0 ? v : 0),
      0,
    );
    const out: Partial<Record<MucDo, number>> = {};
    if (sumTargetPct > 0) {
      matrixSnapshot.activeLevels.forEach((lv, idx) => {
        const pctVal = matrixSnapshot.targetPctByLevel[idx];
        if (Number.isFinite(pctVal) && pctVal >= 0) {
          out[lv] = pctVal / sumTargetPct;
        }
      });
      return out;
    }
    // Fallback: compute ratio directly from matrix cell counts
    const countsByLevel: Partial<Record<MucDo, number>> = {};
    for (const row of matrixSnapshot.rows) {
      for (const lv of matrixSnapshot.activeLevels) {
        const cell = row.oTheoMucDo[lv];
        const sum =
          (cell?.nhieu_lua_chon || 0) +
          (cell?.dung_sai || 0) +
          (cell?.tra_loi_ngan || 0) +
          (cell?.tu_luan || 0);
        countsByLevel[lv] = (countsByLevel[lv] || 0) + sum;
      }
    }
    matrixSnapshot.activeLevels.forEach((lv) => {
      out[lv] = (countsByLevel[lv] || 0) / matrixSnapshot.tongCau;
    });
    return out;
  }, [matrixSnapshot]);

  const parsedMinutes = useMemo(() => {
    const trimmed = thoiGianInput.trim();
    if (!trimmed) return undefined;
    const val = Number(trimmed.replace(',', '.'));
    return Number.isFinite(val) && val > 0 ? val : undefined;
  }, [thoiGianInput]);

  const analysis = useMemo(
    () =>
      phanTichDe(analysisInput, {
        thoiGianPhut: parsedMinutes,
        baiCanPhu: selectedLessons.length > 0 ? selectedLessons : undefined,
        mucTieuMucDo,
        phutMoiCau,
        phutMoiDiemTuLuan,
      }),
    [analysisInput, mucTieuMucDo, parsedMinutes, phutMoiCau, phutMoiDiemTuLuan, selectedLessons],
  );

  const errorCount = useMemo(
    () => analysis.canhBao.filter((c) => c.muc === 'loi').length,
    [analysis.canhBao],
  );
  const warnCount = useMemo(
    () => analysis.canhBao.filter((c) => c.muc === 'canh_bao').length,
    [analysis.canhBao],
  );
  const hintCount = useMemo(
    () => analysis.canhBao.filter((c) => c.muc === 'goi_y').length,
    [analysis.canhBao],
  );

  const visibleAlerts = useMemo(() => {
    if (severityFilter === 'all') return analysis.canhBao;
    return analysis.canhBao.filter((c) => c.muc === severityFilter);
  }, [analysis.canhBao, severityFilter]);

  const maxLevelBarPct = useMemo(() => {
    let maxVal = 40;
    for (const r of analysis.theoMucDo) {
      if (r.phanTram > maxVal) maxVal = r.phanTram;
      if (r.mucTieu !== undefined && r.mucTieu * 100 > maxVal) maxVal = r.mucTieu * 100;
    }
    return Math.min(100, Math.ceil(maxVal / 10) * 10);
  }, [analysis.theoMucDo]);

  const maxDangBarPct = useMemo(() => {
    const maxVal = Math.max(40, ...analysis.theoDang.map((d) => d.phanTram));
    return Math.min(100, Math.ceil(maxVal / 10) * 10);
  }, [analysis.theoDang]);

  const lessonRows = useMemo(() => {
    const rows: Array<{ id: string; title: string; soCau: number; covered: boolean }> = [
      ...analysis.theoBai.map((b) => ({
        id: b.lessonId,
        title: b.lessonTitle,
        soCau: b.soCau,
        covered: true,
      })),
      ...analysis.baiChuaPhu.map((b) => ({
        id: b.id,
        title: b.title,
        soCau: 0,
        covered: false,
      })),
    ];
    return rows;
  }, [analysis.baiChuaPhu, analysis.theoBai]);

  const maxLessonCount = useMemo(
    () => Math.max(1, ...lessonRows.map((r) => r.soCau)),
    [lessonRows],
  );

  const mcValidTotal =
    analysis.phanBoDapAnTN.dem.A +
    analysis.phanBoDapAnTN.dem.B +
    analysis.phanBoDapAnTN.dem.C +
    analysis.phanBoDapAnTN.dem.D;

  const maxMcPct = useMemo(() => {
    const peak = Math.max(
      45,
      analysis.phanBoDapAnTN.phanTram.A,
      analysis.phanBoDapAnTN.phanTram.B,
      analysis.phanBoDapAnTN.phanTram.C,
      analysis.phanBoDapAnTN.phanTram.D,
    );
    return Math.min(100, Math.ceil(peak / 10) * 10);
  }, [analysis.phanBoDapAnTN.phanTram]);

  const timeProgress = useMemo(() => {
    const est = analysis.thoiGian.uocTinhPhut;
    const lim = analysis.thoiGian.quyDinhPhut;
    if (!lim || lim <= 0) return { pct: 0, limitMarkerPct: 100, tolMarkerPct: 100, status: 'none' as const };
    const scaleMax = Math.max(lim * 1.25, est * 1.05, 1);
    const pct = Math.min(100, (est / scaleMax) * 100);
    const limitMarkerPct = (lim / scaleMax) * 100;
    const tolMarkerPct = ((lim * 1.1) / scaleMax) * 100;
    const status =
      est > lim * 1.1 ? ('over' as const) : est > lim ? ('near' as const) : ('ok' as const);
    return { pct, limitMarkerPct, tolMarkerPct, status };
  }, [analysis.thoiGian.quyDinhPhut, analysis.thoiGian.uocTinhPhut]);

  const summaryInfo = SUMMARY_META[analysis.tomTat];
  const SummaryIcon = summaryInfo.Icon;

  const handleThoiGianChange = (raw: string) => {
    setThoiGianInput(raw);
    const num = Number(raw.replace(',', '.'));
    if (Number.isFinite(num) && num > 0 && onChangeThoiGianMeta) {
      onChangeThoiGianMeta(Math.round(num));
    }
  };

  const handleResetCoeffs = () => {
    setPhutMoiCau({ ...PHUT_MOI_CAU_MAC_DINH });
    setPhutMoiDiemTuLuan(5);
  };

  const todayVi = new Date().toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  if (analysisInput.length === 0) {
    return (
      <section className="surface-card p-8 text-center space-y-3">
        <h1 className="text-xl font-bold text-slate-900">Phân tích chất lượng đề</h1>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          Chưa có câu hỏi hoặc mã đề trộn để phân tích. Hãy soạn câu hỏi hoặc nạp đề mẫu trước.
        </p>
      </section>
    );
  }

  return (
    <div className="exam-analysis-print-root space-y-5" data-testid="exam-analysis-view">
      {/* Print-only formal A4 header */}
      <div className="hidden print:block border-b-2 border-slate-800 pb-3 mb-4">
        <div className="flex items-start justify-between gap-4">
          <div className="text-xs text-slate-700 leading-relaxed">
            <div className="font-semibold uppercase">{examStylePrefs.meta.soGD || 'SỞ GD&ĐT'}</div>
            <div className="font-bold uppercase">{examStylePrefs.meta.truong || 'TRƯỜNG THPT'}</div>
          </div>
          <div className="text-right text-xs text-slate-600 tabular-nums">
            <div>Ngày in: {todayVi}</div>
            {activeVariant && <div className="font-semibold text-slate-900">Mã đề: {activeVariant.maDe}</div>}
          </div>
        </div>
        <h1 className="mt-3 text-center text-lg font-bold uppercase tracking-tight text-slate-950">
          PHIẾU PHÂN TÍCH CHẤT LƯỢNG ĐỀ KIỂM TRA
        </h1>
        <p className="text-center text-sm text-slate-700 mt-0.5">
          {examStylePrefs.meta.tenDe || 'Đề kiểm tra'}
          {examStylePrefs.meta.monLop ? ` · ${examStylePrefs.meta.monLop}` : ''}
          {examStylePrefs.meta.namHoc ? ` · ${examStylePrefs.meta.namHoc}` : ''}
        </p>
      </div>

      {/* Screen Toolbar */}
      <div className="surface-card p-5 flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="space-y-1">
          <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
            Phân tích chất lượng đề
          </h1>
          <p className="text-xs text-slate-500">
            Phân tích trực tiếp trên trình duyệt, không gọi AI và không gửi dữ liệu ra máy chủ.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {shuffledVariants.length > 0 && (
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <span className="whitespace-nowrap">Nguồn phân tích</span>
              <select
                data-testid="analysis-source-select"
                value={effectiveSourceKey}
                onChange={(e) => setSourceKey(e.target.value)}
                className="control-input px-3 py-2 text-xs font-semibold"
              >
                {questions.length > 0 && (
                  <option value="bank">Ngân hàng câu gốc ({questions.length} câu)</option>
                )}
                {shuffledVariants.map((v) => (
                  <option key={v.maDe} value={v.maDe}>
                    Mã đề {v.maDe} ({v.tongCau} câu · {formatViNum(v.tongDiem, 2)}đ)
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <span className="whitespace-nowrap">Thời gian làm bài (phút)</span>
            <input
              type="number"
              min={5}
              max={240}
              step={5}
              data-testid="analysis-time-limit-input"
              value={thoiGianInput}
              onChange={(e) => handleThoiGianChange(e.target.value)}
              placeholder="45"
              className="control-input w-16 px-2 py-1.5 text-xs font-semibold tabular-nums text-center"
            />
          </label>

          <button
            type="button"
            data-testid="analysis-print-btn"
            onClick={() => window.print()}
            className="btn-primary px-4 py-2 text-xs cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            In phiếu phân tích
          </button>
        </div>
      </div>

      {/* 1. Large Summary Card */}
      <section
        aria-label="Kết luận tổng quan"
        data-testid="analysis-summary-card"
        data-summary={analysis.tomTat}
        className={`rounded-2xl border p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 break-inside-avoid ${summaryInfo.container}`}
      >
        <div className="flex items-start gap-4">
          <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${summaryInfo.iconWrap}`}>
            <SummaryIcon className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <div className="text-xs font-medium opacity-75">
              Kết quả đánh giá tự động
              {activeVariant ? ` · Mã đề ${activeVariant.maDe}` : ' · Bộ câu hỏi hiện tại'}
            </div>
            <h2 className="text-2xl font-bold tracking-tight" data-testid="analysis-summary-title">
              {summaryInfo.title}
            </h2>
            <p className="text-sm opacity-85 max-w-2xl">{summaryInfo.subtitle}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm tabular-nums sm:border-l sm:border-current/15 sm:pl-6 shrink-0">
          <div>
            <div className="text-xs opacity-70">Tổng câu</div>
            <div className="text-xl font-bold">{analysis.tongCau}</div>
          </div>
          {analysis.tongDiem !== null && (
            <div>
              <div className="text-xs opacity-70">Tổng điểm</div>
              <div className="text-xl font-bold">{formatViNum(analysis.tongDiem, 2)}</div>
            </div>
          )}
          <div>
            <div className="text-xs opacity-70">Lỗi</div>
            <div className="text-xl font-bold text-rose-700">{errorCount}</div>
          </div>
          <div>
            <div className="text-xs opacity-70">Cảnh báo</div>
            <div className="text-xl font-bold text-amber-700">{warnCount}</div>
          </div>
          <div>
            <div className="text-xs opacity-70">Gợi ý</div>
            <div className="text-xl font-bold text-sky-700">{hintCount}</div>
          </div>
        </div>
      </section>

      {/* 2. Three Pure SVG/CSS Bar Charts */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5 print:grid-cols-2 print:gap-4">
        {/* Chart A: Theo mức độ */}
        <article className="surface-card p-5 space-y-4 break-inside-avoid print:shadow-none">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Phân bố theo mức độ</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {mucTieuMucDo ? 'Vạch đứng là tỉ lệ mục tiêu từ ma trận đề' : 'Chưa có ma trận để so mục tiêu'}
              </p>
            </div>
          </div>

          <div className="space-y-3.5" role="img" aria-label="Biểu đồ cột tỉ lệ câu hỏi theo mức độ nhận thức">
            {analysis.theoMucDo.map((item) => {
              const widthPct = Math.min(100, (item.phanTram / maxLevelBarPct) * 100);
              const targetPctVal = item.mucTieu !== undefined ? item.mucTieu * 100 : null;
              const targetLeft =
                targetPctVal !== null
                  ? Math.min(100, (targetPctVal / maxLevelBarPct) * 100)
                  : null;
              const isOff = targetPctVal !== null && Math.abs(item.phanTram - targetPctVal) > 10;

              return (
                <div key={item.mucDo} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-800">
                      {item.mucDo}{' '}
                      <span className="text-slate-400 font-normal">({LEVEL_SHORT_LABEL[item.mucDo]})</span>
                    </span>
                    <span className="tabular-nums text-slate-700">
                      <strong className={isOff ? 'text-amber-700' : 'text-slate-900'}>
                        {item.soCau} câu ({formatViNum(item.phanTram)}%)
                      </strong>
                      {targetPctVal !== null && (
                        <span className="text-slate-500"> · MT {Math.round(targetPctVal)}%</span>
                      )}
                    </span>
                  </div>
                  <div className="relative h-5 rounded-md bg-slate-100 overflow-visible">
                    <div
                      className={`h-full rounded-md transition-all duration-150 ${
                        isOff ? 'bg-amber-500' : LEVEL_BAR_COLOR[item.mucDo]
                      }`}
                      style={{ width: `${Math.max(item.soCau > 0 ? 3 : 0, widthPct)}%` }}
                    />
                    {targetLeft !== null && (
                      <div
                        className="absolute -top-0.5 -bottom-0.5 w-0.5 bg-slate-900"
                        style={{ left: `${targetLeft}%` }}
                        title={`Mục tiêu: ${Math.round(targetPctVal!)}%`}
                      >
                        <span className="block w-1.5 h-1.5 -ml-[2px] -mt-1 rounded-full bg-slate-900" />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </article>

        {/* Chart B: Theo dạng câu */}
        <article className="surface-card p-5 space-y-4 break-inside-avoid print:shadow-none">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Phân bố theo dạng câu</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Số câu và tỉ trọng trên tổng {analysis.tongCau} câu
            </p>
          </div>

          <div className="space-y-3.5" role="img" aria-label="Biểu đồ cột số câu hỏi theo 4 dạng câu">
            {analysis.theoDang.map((item) => {
              const widthPct = Math.min(100, (item.phanTram / maxDangBarPct) * 100);
              return (
                <div key={item.dang} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-800">{SHORT_DANG_LABEL[item.dang]}</span>
                    <span className="tabular-nums text-slate-700">
                      <strong className="text-slate-900">{item.soCau} câu</strong> ({formatViNum(item.phanTram)}%)
                    </span>
                  </div>
                  <div className="h-5 rounded-md bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-md transition-all duration-150 ${DANG_BAR_COLOR[item.dang]}`}
                      style={{ width: `${Math.max(item.soCau > 0 ? 3 : 0, widthPct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </article>

        {/* Chart C: Theo bài SGK */}
        <article className="surface-card p-5 space-y-4 break-inside-avoid print:col-span-2 print:shadow-none">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Độ phủ theo bài SGK</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {selectedLessons.length > 0
                ? `Đã phủ ${selectedLessons.length - analysis.baiChuaPhu.length}/${selectedLessons.length} bài đã chọn`
                : 'Dựa trên mã bài gắn trong câu hỏi'}
            </p>
          </div>

          {lessonRows.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 leading-relaxed">
              Chưa có câu hỏi gắn mã bài SGK và chưa chọn bài cần phủ ở bộ chọn chủ đề.
            </p>
          ) : (
            <div className="space-y-3 max-h-64 overflow-y-auto pr-1 print:max-h-none" data-testid="analysis-lesson-chart">
              {lessonRows.map((row) => {
                const widthPct = row.covered ? (row.soCau / maxLessonCount) * 100 : 100;
                return (
                  <div key={row.id} className="space-y-1">
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span
                        className={`font-medium truncate ${
                          row.covered ? 'text-slate-800' : 'text-rose-700 font-semibold'
                        }`}
                        title={row.title}
                      >
                        {row.title}
                      </span>
                      <span
                        className={`tabular-nums shrink-0 font-semibold ${
                          row.covered ? 'text-slate-700' : 'text-rose-700'
                        }`}
                      >
                        {row.covered ? `${row.soCau} câu` : 'Chưa phủ (0)'}
                      </span>
                    </div>
                    <div className="h-4 rounded-md bg-slate-100 overflow-hidden">
                      {row.covered ? (
                        <div
                          className="h-full rounded-md bg-cyan-600"
                          style={{ width: `${Math.max(4, widthPct)}%` }}
                        />
                      ) : (
                        <div
                          className="h-full rounded-md border border-dashed border-rose-400 bg-rose-100"
                          style={{ width: `${widthPct}%` }}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </article>
      </section>

      {/* 3 & 5. Time Block + A/B/C/D Distribution side by side */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 print:grid-cols-12 print:gap-4">
        {/* Time Block */}
        <article className="surface-card p-5 space-y-4 lg:col-span-7 print:col-span-7 break-inside-avoid print:shadow-none">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ước tính thời gian làm bài</span>
              </div>
              <h3 className="text-lg font-bold text-slate-900 tabular-nums" data-testid="analysis-time-headline">
                Ước tính {formatViNum(analysis.thoiGian.uocTinhPhut)} phút
                {analysis.thoiGian.quyDinhPhut !== null && (
                  <> / quy định {formatViNum(analysis.thoiGian.quyDinhPhut)} phút</>
                )}
              </h3>
              {analysis.thoiGian.chenhLechPhanTram !== null && (
                <p
                  className={`text-xs font-medium tabular-nums ${
                    timeProgress.status === 'over'
                      ? 'text-rose-700'
                      : timeProgress.status === 'near'
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                  }`}
                >
                  {analysis.thoiGian.chenhLechPhanTram > 0
                    ? `Vượt ${formatViNum(analysis.thoiGian.chenhLechPhanTram)}% so với quy định (ngưỡng cảnh báo > 10%)`
                    : analysis.thoiGian.chenhLechPhanTram < 0
                      ? `Còn dư ${formatViNum(Math.abs(analysis.thoiGian.chenhLechPhanTram))}% thời gian`
                      : 'Khớp đúng thời gian quy định'}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 print:hidden">
              <button
                type="button"
                data-testid="analysis-toggle-coeffs-btn"
                onClick={() => setShowCoeffEditor((v) => !v)}
                className="btn-secondary px-3 py-1.5 text-xs cursor-pointer"
              >
                {showCoeffEditor ? 'Thu gọn hệ số' : 'Chỉnh hệ số phút'}
              </button>
              <button
                type="button"
                onClick={handleResetCoeffs}
                className="btn-danger-ghost px-2.5 py-1.5 text-xs cursor-pointer"
                title="Khôi phục hệ số mặc định"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Mặc định
              </button>
            </div>
          </div>

          {/* Progress Bar */}
          {analysis.thoiGian.quyDinhPhut !== null && (
            <div className="space-y-1.5">
              <div className="relative h-4 rounded-full bg-slate-100 overflow-visible">
                <div
                  className={`h-full rounded-full transition-all duration-150 ${
                    timeProgress.status === 'over'
                      ? 'bg-rose-500'
                      : timeProgress.status === 'near'
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                  }`}
                  style={{ width: `${timeProgress.pct}%` }}
                />
                <div
                  className="absolute -top-1 -bottom-1 w-0.5 bg-slate-800"
                  style={{ left: `${timeProgress.limitMarkerPct}%` }}
                  title={`Quy định: ${analysis.thoiGian.quyDinhPhut} phút`}
                />
                <div
                  className="absolute -top-1 -bottom-1 w-0.5 bg-rose-600/80"
                  style={{ left: `${Math.min(100, timeProgress.tolMarkerPct)}%` }}
                  title="Ngưỡng +10%"
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                <span>0 phút</span>
                <span>
                  Vạch đen: {formatViNum(analysis.thoiGian.quyDinhPhut)}p · Vạch đỏ: +10% (
                  {formatViNum(analysis.thoiGian.quyDinhPhut * 1.1)}p)
                </span>
              </div>
            </div>
          )}

          {/* Breakdown by question type */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
            {DANH_SACH_DANG_CAU_HO.map((dang) => (
              <div key={dang} className="space-y-0.5">
                <div className="text-[11px] text-slate-500">{SHORT_DANG_LABEL[dang]}</div>
                <div className="text-sm font-bold text-slate-900 tabular-nums">
                  {formatViNum(analysis.thoiGian.theoDang[dang] ?? 0)} phút
                </div>
              </div>
            ))}
          </div>

          {/* Coefficient explanation & editor */}
          <div className="pt-3 border-t border-slate-100 space-y-2.5">
            <p className="text-xs text-slate-600 tabular-nums">
              Hệ số đang dùng: NB {formatViNum(phutMoiCau.tn_nhan_biet)}p · TH{' '}
              {formatViNum(phutMoiCau.tn_thong_hieu)}p · VD {formatViNum(phutMoiCau.tn_van_dung)}p ·
              VDC {formatViNum(phutMoiCau.tn_van_dung_cao)}p · Đ/S{' '}
              {formatViNum(phutMoiCau.dung_sai)}p · TLN {formatViNum(phutMoiCau.tra_loi_ngan)}p ·
              Tự luận {formatViNum(phutMoiDiemTuLuan)}p/điểm.
            </p>

            {showCoeffEditor && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 rounded-xl bg-slate-50/90 p-3 print:hidden">
                {COEFF_LABELS.map((c) => (
                  <label key={c.key} className="space-y-1 text-xs">
                    <span className="block font-medium text-slate-700">{c.shortLabel} (phút/câu)</span>
                    <input
                      type="number"
                      min={0}
                      max={30}
                      step={0.5}
                      data-testid={`coeff-${c.key}`}
                      value={phutMoiCau[c.key]}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setPhutMoiCau((prev) => ({
                          ...prev,
                          [c.key]: Number.isFinite(val) && val >= 0 ? val : 0,
                        }));
                      }}
                      className="control-input w-full px-2.5 py-1.5 text-xs font-semibold tabular-nums"
                    />
                  </label>
                ))}
                <label className="space-y-1 text-xs">
                  <span className="block font-medium text-slate-700">Tự luận (phút/điểm)</span>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    step={0.5}
                    data-testid="coeff-tu-luan-diem"
                    value={phutMoiDiemTuLuan}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setPhutMoiDiemTuLuan(Number.isFinite(val) && val >= 0 ? val : 0);
                    }}
                    className="control-input w-full px-2.5 py-1.5 text-xs font-semibold tabular-nums"
                  />
                </label>
              </div>
            )}
          </div>
        </article>

        {/* 5. A/B/C/D Distribution (4 vertical SVG/CSS columns) */}
        <article className="surface-card p-5 space-y-4 lg:col-span-5 print:col-span-5 break-inside-avoid print:shadow-none">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Phân bố đáp án trắc nghiệm (A/B/C/D)</h3>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {mcValidTotal > 0
                  ? `${mcValidTotal} câu hợp lệ${
                      analysis.phanBoDapAnTN.tong > mcValidTotal
                        ? ` / ${analysis.phanBoDapAnTN.tong} câu TN`
                        : ''
                    } · Cảnh báo nếu 1 chữ > 40% (từ 5 câu)`
                  : 'Không có câu nhiều lựa chọn hợp lệ'}
              </p>
            </div>
          </div>

          <div
            className="relative pt-4 pb-1"
            data-testid="analysis-abcd-chart"
            role="img"
            aria-label="Biểu đồ 4 cột phân bố đáp án A, B, C, D"
          >
            {/* Chart plotting area */}
            <div className="relative h-40 grid grid-cols-4 gap-4 items-end border-b border-slate-300 pl-2 pr-10">
              {/* 40% warning threshold line */}
              {mcValidTotal > 0 && 40 <= maxMcPct && (
                <div
                  className="absolute inset-x-0 border-t border-dashed border-amber-500/80 pointer-events-none"
                  style={{ bottom: `${(40 / maxMcPct) * 100}%` }}
                >
                  <span className="absolute right-0 -top-2.5 text-[10px] font-semibold text-amber-700 bg-white pl-1 tabular-nums leading-none">
                    40%
                  </span>
                </div>
              )}
              {/* 25% balanced reference line */}
              {mcValidTotal > 0 && (
                <div
                  className="absolute inset-x-0 border-t border-dotted border-slate-400/70 pointer-events-none"
                  style={{ bottom: `${(25 / maxMcPct) * 100}%` }}
                >
                  <span className="absolute right-0 -top-2.5 text-[10px] text-slate-500 bg-white pl-1 tabular-nums leading-none">
                    25%
                  </span>
                </div>
              )}

              {(['A', 'B', 'C', 'D'] as const).map((letter) => {
                const count = analysis.phanBoDapAnTN.dem[letter];
                const pctVal = analysis.phanBoDapAnTN.phanTram[letter];
                const isSkewed = mcValidTotal >= 5 && count / mcValidTotal > 0.4;
                const heightPct = mcValidTotal > 0 ? Math.min(100, (pctVal / maxMcPct) * 100) : 0;

                return (
                  <div key={letter} className="relative h-full flex flex-col justify-end items-center z-10">
                    <div className="text-[11px] font-bold tabular-nums mb-1 text-slate-800 whitespace-nowrap bg-white/85 px-0.5 rounded">
                      {count} <span className="font-normal text-slate-500">({formatViNum(pctVal)}%)</span>
                    </div>
                    <div
                      className={`w-full max-w-12 rounded-t-lg transition-all duration-150 ${
                        isSkewed ? 'bg-amber-500' : count > 0 ? 'bg-blue-600' : 'bg-slate-200'
                      }`}
                      style={{ height: `${Math.max(count > 0 ? 4 : 2, heightPct)}%` }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="grid grid-cols-4 gap-4 pl-2 pr-10 pt-2 text-center">
              {(['A', 'B', 'C', 'D'] as const).map((letter) => (
                <div key={letter} className="text-sm font-bold text-slate-900">
                  {letter}
                </div>
              ))}
            </div>
          </div>
        </article>
      </section>

      {/* 4. Alerts Table */}
      <section className="surface-card p-5 space-y-4 break-inside-avoid print:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Bảng cảnh báo &amp; gợi ý ({analysis.canhBao.length})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Bấm &ldquo;Đi tới câu&rdquo; để nhảy thẳng tới đúng câu hỏi cần kiểm tra.
            </p>
          </div>

          {analysis.canhBao.length > 0 && (
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 print:hidden">
              {(
                [
                  { key: 'all', label: `Tất cả (${analysis.canhBao.length})` },
                  { key: 'loi', label: `Lỗi (${errorCount})` },
                  { key: 'canh_bao', label: `Cảnh báo (${warnCount})` },
                  { key: 'goi_y', label: `Gợi ý (${hintCount})` },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setSeverityFilter(opt.key)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    severityFilter === opt.key
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {visibleAlerts.length === 0 ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-3.5 text-sm text-emerald-900 flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
            <span>
              {analysis.canhBao.length === 0
                ? 'Không phát hiện lỗi, cảnh báo hay gợi ý nào.'
                : 'Không có mục nào thuộc bộ lọc đã chọn.'}
            </span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse" data-testid="analysis-alerts-table">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs font-semibold text-slate-500">
                  <th className="py-2.5 pr-4 w-28">Mức độ</th>
                  <th className="py-2.5 pr-4">Nội dung</th>
                  <th className="py-2.5 w-48 text-right print:hidden">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleAlerts.map((alert, idx) => {
                  const meta = SEVERITY_META[alert.muc];
                  const Icon =
                    alert.muc === 'loi'
                      ? AlertCircle
                      : alert.muc === 'canh_bao'
                        ? AlertTriangle
                        : Info;

                  return (
                    <tr
                      key={`${alert.ma}-${idx}`}
                      data-testid={`analysis-alert-${alert.ma}`}
                      className={meta.rowBg}
                    >
                      <td className="py-3 pr-4 align-top whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 text-xs font-bold ${meta.badgeText}`}>
                          <Icon className={`w-4 h-4 shrink-0 ${meta.iconColor}`} aria-hidden="true" />
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-3 pr-4 align-top text-slate-800 leading-relaxed">
                        {alert.thongDiep}
                      </td>
                      <td className="py-3 align-top text-right print:hidden">
                        {alert.cauIds.length === 0 ? (
                          <span className="text-xs text-slate-400">Toàn đề</span>
                        ) : (
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {alert.cauIds.slice(0, 6).map((id) => (
                              <button
                                key={id}
                                type="button"
                                onClick={() => onGoToQuestion(id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 hover:border-blue-400 hover:text-blue-700 hover:bg-blue-50/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <span>
                                  {alert.cauIds.length === 1
                                    ? `Đi tới câu`
                                    : `Đi tới ${questionLabelMap.get(id) ?? id}`}
                                </span>
                                <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                              </button>
                            ))}
                            {alert.cauIds.length > 6 && (
                              <span className="text-xs text-slate-500 self-center tabular-nums">
                                +{alert.cauIds.length - 6} câu
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Matrix Snapshot (visible cleanly when printing, and summarized on screen when available) */}
      {matrixSnapshot && matrixSnapshot.rows.length > 0 && matrixSnapshot.tongCau > 0 && (
        <section className="surface-card p-5 space-y-3 break-inside-avoid print:shadow-none">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">Ma trận đề đính kèm</h3>
            <span className="text-xs text-slate-500 tabular-nums">
              {matrixSnapshot.tongCau} câu · {formatViNum(matrixSnapshot.tongDiem, 2)} điểm ·{' '}
              {matrixSnapshot.soMucDo} mức độ
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse border border-slate-300">
              <thead>
                <tr className="bg-slate-100 text-slate-800">
                  <th className="border border-slate-300 px-2.5 py-1.5 text-left" rowSpan={2}>
                    Chủ đề / Bài
                  </th>
                  {matrixSnapshot.activeLevels.map((lv) => (
                    <th
                      key={lv}
                      className="border border-slate-300 px-2 py-1 text-center font-semibold"
                      colSpan={4}
                    >
                      {lv}
                    </th>
                  ))}
                  <th className="border border-slate-300 px-2 py-1.5 text-center" rowSpan={2}>
                    Tổng
                  </th>
                </tr>
                <tr className="bg-slate-50 text-slate-600">
                  {matrixSnapshot.activeLevels.flatMap((lv) =>
                    (['TN', 'ĐS', 'TLN', 'TL'] as const).map((short) => (
                      <th key={`${lv}-${short}`} className="border border-slate-300 px-1.5 py-1 text-center font-medium">
                        {short}
                      </th>
                    )),
                  )}
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {matrixSnapshot.rows.map((row) => {
                  let rowSum = 0;
                  return (
                    <tr key={row.chuDeId}>
                      <td className="border border-slate-300 px-2.5 py-1.5 font-medium text-slate-800">
                        {row.maChuDe ? `${row.maChuDe}. ` : ''}
                        {row.tenChuDe}
                      </td>
                      {matrixSnapshot.activeLevels.flatMap((lv) => {
                        const cell = row.oTheoMucDo[lv];
                        const vals = [
                          cell?.nhieu_lua_chon || 0,
                          cell?.dung_sai || 0,
                          cell?.tra_loi_ngan || 0,
                          cell?.tu_luan || 0,
                        ];
                        rowSum += vals[0] + vals[1] + vals[2] + vals[3];
                        return vals.map((v, i) => (
                          <td
                            key={`${row.chuDeId}-${lv}-${i}`}
                            className={`border border-slate-300 px-1.5 py-1 text-center ${
                              v > 0 ? 'font-semibold text-slate-900' : 'text-slate-300'
                            }`}
                          >
                            {v > 0 ? v : '–'}
                          </td>
                        ));
                      })}
                      <td className="border border-slate-300 px-2 py-1 text-center font-bold text-slate-900">
                        {rowSum}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-slate-500">
            Chú thích: {DANH_SACH_DANG_CAU_HO.map((d) => `${NHAN_DANG_CAU_HO[d]} (${SHORT_DANG_LABEL[d]})`).join(' · ')}.
          </p>
        </section>
      )}
    </div>
  );
}
