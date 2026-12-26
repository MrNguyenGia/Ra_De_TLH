import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Download,
  ExternalLink,
  FileCode2,
  FileSpreadsheet,
  FileText,
  FileUp,
  Flag,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Square,
  Table2,
  Trash2,
  Upload,
} from 'lucide-react';
import { DANH_SACH_LOP, DANH_SACH_MON } from '../data/curriculum.ts';
import {
  type CauHoi,
  type CheDoBamTaiLieu,
  type ChuDeTaiLieu,
  type DangCauHoi,
  type DongMaTran,
  type KetQuaCongChatLuong,
  type LopHoc,
  type MaMauCauTrucDe,
  type MauHinh,
  type MauHinhLuuTru,
  type MonHoc,
  type MucDo,
  type NguonTaiLieu,
  type PhanCauTrucDe,
  type PhuongThucLapMaTran,
  type SoLuongMucDo,
} from '../types/exam.ts';
import {
  dinhDangKichThuocTep,
  xuLyTepTaiLieu,
} from '../utils/documentExtract.ts';
import {
  chayPhanTichTaiLieuTheoPhan,
  hashDocumentInputs,
  loadDocCache,
  tinhUocLuongPhanTichTaiLieu,
  type DocAnalysisProgressState,
  type DocChunkFailure,
} from '../utils/documentAnalysisClient.ts';
import {
  chaySoanDeTheoLo,
  DOC_GENERATE_DEFAULT_BATCH_SIZE,
  goiApiSoanDeLoStream,
  rutGonNguonChoLo,
  rutGonVanBanNguonChoLo,
  tinhKeHoachConLai,
  type DocGenerateProgress,
} from '../utils/docGenerateClient.ts';
import {
  MAU_CAU_TRUC_DE,
  taoPhanTuMau,
  tinhTongDiemCauTruc,
  tinhTongSoCauCauTruc,
} from '../utils/examShuffler.ts';
import {
  allocateMatrix,
  DEFAULT_LEVEL_TARGETS,
  DEFAULT_LEVEL_WEIGHTS,
  dongMaTranToMatrixResult,
  matrixResultToDongMaTran,
  phanCauTrucToStructure,
  TYPES,
  validateMatrix,
  type LevelWeightsMap,
  type MatrixTypeKey,
} from '../utils/allocateMatrix.ts';
import { formatGeminiErrorResponse } from '../utils/geminiQueue.ts';
import {
  chuanHoaBangChuDe,
  chuanHoaMaTranTuAI,
  dongBoMaTranVoiChuDe,
  kiemTraMaTranDeThi,
  kiemTraVaChuanHoaTrongSoAI,
  layDanhSachMucDoTheoSoLuong,
  MA_DANG_NGAN,
  MA_MUC_DO_NGAN,
  taoBangDacTa,
  taoDongMaTranRong,
  taoKeHoachSinhTuMaTran,
  taoMaOMaTran,
  taoPhanMaTranKhopCauTrucHienCo,
  taoTaiLieuWordHoanChinh,
  taiXuongTaiLieuWord,
  type KeHoachSinhCauHoi,
  THONG_BAO_AI_TRONG_SO_LOI,
  xuatBangDacTaCSV,
} from '../utils/matrixExam.ts';
import { danhGiaCongChatLuongDe } from '../utils/qualityGate.ts';
import type { VerificationSettings } from '../utils/qualityGateClient.ts';
import {
  DANH_SACH_DANG_CAU_HO,
  NHAN_DANG_CAU_HO,
} from '../utils/questionSchema.ts';
import {
  buildMatrixTopicsFromLessons,
  detectDocumentOutsideLessons,
} from '../utils/curriculumCatalog.ts';
import { isPhysicsCatalogGrade } from './PhysicsCatalogSelector.tsx';
import type { SaveToBankPayload } from './DiagramPreview.tsx';
import { MathText } from './MathText.tsx';
import { QualityGatePanel } from './QualityGatePanel.tsx';
import { QuestionCard } from './QuestionCard.tsx';
import { sinhCauMoiTaiLieu } from '../utils/swapQuestionClient.ts';
import { taoNhomChuDeTuTaiLieu, type YeuCauDoiCau } from '../utils/swapQuestion.ts';
import { WizardNavBar } from './WizardNavBar.tsx';
import { chayTheoLo, chiaKeHoachTheoLo, kiemTraSangBuoc } from '../utils/wizardRun.ts';
import { ExamLintPanel, kiemLoiDanhSachCauHoi, tuSuaCauHoiAnToan } from './ExamLintPanel.tsx';
import { LintExportConfirmModal } from './LintExportConfirmModal.tsx';
import { ExamStylePanel } from './ExamStylePanel.tsx';
import {
  loadExamStylePrefs,
  saveExamStylePrefs,
  type ExamExportStylePrefs,
} from '../utils/examTemplateAdapter.ts';
import {
  moDuAnTrongOverleaf,
  taiXuongFileTex,
  xuatDanhSachCauHoiTexHoanChinh,
} from '../utils/latexExporter.ts';

import type { ExamMatrixSnapshot } from './ExamAnalysisView.tsx';
import { ExamDossierModal } from './ExamDossierModal.tsx';
import { PrintPreflightPopover } from './PrintPreflightPopover.tsx';
import {
  xayDungKhoiPhongCachPrompt,
  type HoSoPhongCach,
} from '../utils/styleProfile.ts';

interface DocumentMatrixViewProps {
  monHienTai: MonHoc;
  lopHienTai: LopHoc;
  selectedLessonIds?: string[];
  questions: CauHoi[];
  customRecords: MauHinhLuuTru[];
  mauNguoiDung?: import('../utils/customFigure.ts').MauHinhNguoiDung[];
  extraTemplates: MauHinh[];
  examStylePrefs?: ExamExportStylePrefs;
  onChangeExamStylePrefs?: (next: ExamExportStylePrefs) => void;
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
  onMonChange: (mon: MonHoc) => void;
  onLopChange: (lop: LopHoc) => void;
  onChangeSelectedLessons?: (ids: string[]) => void;
  onApplyQuestions: (
    questions: CauHoi[],
    opts?: { triggerBackgroundVerify?: boolean },
  ) => void;
  onUpdateQuestion: (updated: CauHoi) => void;
  onDeleteQuestion: (id: string) => void;
  onSaveTemplateToBank: (payload: SaveToBankPayload) => MauHinh;
  onOpenVerifyTab: () => void;
  onOpenShuffleTab: (
    maMauCauTruc?: MaMauCauTrucDe,
    phan?: Record<DangCauHoi, PhanCauTrucDe>,
  ) => void;
  onMatrixSnapshotChange?: (snapshot: ExamMatrixSnapshot | null) => void;
  styleProfile?: HoSoPhongCach;
}

type StepNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7;
type ExportPreviewTab = 'de_thi' | 'dap_an' | 'ma_tran' | 'bang_dac_ta';
type FilterModeStep6 = 'tat_ca' | 'bam_tai_lieu' | 'ngoai_tai_lieu';

const STEPS: Array<{ step: StepNumber; shortTitle: string; fullTitle: string }> = [
  { step: 1, shortTitle: '1. Nguồn tài liệu', fullTitle: 'Bước 1 · Tải nguồn tài liệu' },
  { step: 2, shortTitle: '2. Bảng chủ đề', fullTitle: 'Bước 2 · Bảng chủ đề & công thức' },
  { step: 3, shortTitle: '3. Lập ma trận', fullTitle: 'Bước 3 · Thiết lập ma trận đề' },
  { step: 4, shortTitle: '4. Kiểm tra', fullTitle: 'Bước 4 · Kiểm tra ma trận & tỉ lệ' },
  { step: 5, shortTitle: '5. Soạn đề', fullTitle: 'Bước 5 · Soạn câu hỏi mới từ ma trận' },
  { step: 6, shortTitle: '6. Bám tài liệu', fullTitle: 'Bước 6 · Kiểm soát phạm vi & cờ vàng' },
  { step: 7, shortTitle: '7. Xuất tài liệu', fullTitle: 'Bước 7 · Xuất đề, đáp án, ma trận & đặc tả' },
];

const LOAI_NGUON_NHAN: Record<NguonTaiLieu['loai'], string> = {
  anh: 'Ảnh (nén JPEG ≤1600px)',
  pdf: 'PDF (trích chữ/ảnh nén trình duyệt)',
  word: 'Word (đã trích văn bản)',
  van_ban: 'Văn bản',
};

export function DocumentMatrixView({
  monHienTai,
  lopHienTai,
  selectedLessonIds = [],
  questions,
  customRecords,
  mauNguoiDung = [],
  extraTemplates,
  examStylePrefs,
  onChangeExamStylePrefs,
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
  onMonChange,
  onLopChange,
  onChangeSelectedLessons,
  onApplyQuestions,
  onUpdateQuestion,
  onDeleteQuestion,
  onSaveTemplateToBank,
  onOpenVerifyTab,
  onOpenShuffleTab,
  onMatrixSnapshotChange,
  styleProfile,
}: DocumentMatrixViewProps) {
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
  const effectiveQualityReport = useMemo(
    () => qualityReport ?? danhGiaCongChatLuongDe(questions, extraTemplates),
    [extraTemplates, qualityReport, questions],
  );
  const [currentStep, setCurrentStep] = useState<StepNumber>(1);

  // Step 1 state
  const [sources, setSources] = useState<NguonTaiLieu[]>([]);
  const [vanBanThem, setVanBanThem] = useState('');
  const [yeuCauThem, setYeuCauThem] = useState('');
  const [isReadingFiles, setIsReadingFiles] = useState(false);
  const [previewSourceId, setPreviewSourceId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Step 2 state
  const [topics, setTopics] = useState<ChuDeTaiLieu[]>([]);
  const [isAnalyzingTopics, setIsAnalyzingTopics] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState<DocAnalysisProgressState | null>(null);
  const [failedChunks, setFailedChunks] = useState<DocChunkFailure[]>([]);
  const analysisAbortRef = useRef<AbortController | null>(null);
  // Tạm dừng / tiếp tục: phân tích tài liệu (Bước 1) và soạn đề theo lô (Bước 5)
  const rootRef = useRef<HTMLDivElement | null>(null);
  const buocTruocRef = useRef<StepNumber | null>(null);
  const [analysisPaused, setAnalysisPaused] = useState(false);
  const analysisPauseRef = useRef(false);
  const genRunRef = useRef<{
    batches: KeHoachSinhCauHoi[][];
    next: number;
    acc: CauHoi[];
    mode: CheDoBamTaiLieu;
    tongCau: number;
  } | null>(null);
  const genPauseRef = useRef(false);
  const genAbortRef = useRef<AbortController | null>(null);
  const [genPaused, setGenPaused] = useState(false);
  const [genProgress, setGenProgress] = useState<{ lo: number; tongLo: number; cau: number; tongCau: number } | null>(null);

  // Step 3 state
  const [soMucDo, setSoMucDo] = useState<SoLuongMucDo>(3);
  const [maMauCauTruc, setMaMauCauTruc] = useState<MaMauCauTrucDe>('ty_le_3_2_2_3');
  const [phanCauTruc, setPhanCauTruc] = useState<Record<DangCauHoi, PhanCauTrucDe>>(
    () => taoPhanTuMau('ty_le_3_2_2_3'),
  );
  const [phuongThucMaTran, setPhuongThucMaTran] =
    useState<PhuongThucLapMaTran>('ai_de_xuat');
  const [levelTargetsByMode, setLevelTargetsByMode] = useState<Record<SoLuongMucDo, number[]>>({
    3: DEFAULT_LEVEL_TARGETS[3].map((x) => Math.round(x * 100)),
    4: DEFAULT_LEVEL_TARGETS[4].map((x) => Math.round(x * 100)),
  });
  const [levelWeightsByMode, setLevelWeightsByMode] = useState<
    Record<SoLuongMucDo, LevelWeightsMap>
  >(() => ({
    3: {
      NL: [...DEFAULT_LEVEL_WEIGHTS[3].NL],
      DS: [...DEFAULT_LEVEL_WEIGHTS[3].DS],
      TLN: [...DEFAULT_LEVEL_WEIGHTS[3].TLN],
      TL: [...DEFAULT_LEVEL_WEIGHTS[3].TL],
    },
    4: {
      NL: [...DEFAULT_LEVEL_WEIGHTS[4].NL],
      DS: [...DEFAULT_LEVEL_WEIGHTS[4].DS],
      TLN: [...DEFAULT_LEVEL_WEIGHTS[4].TLN],
      TL: [...DEFAULT_LEVEL_WEIGHTS[4].TL],
    },
  }));
  const [showAdvancedRatios, setShowAdvancedRatios] = useState(false);
  const [hasManualMatrixEdits, setHasManualMatrixEdits] = useState(false);
  const [confirmOverwriteOpen, setConfirmOverwriteOpen] = useState(false);
  const [matrixRows, setMatrixRows] = useState<DongMaTran[]>([]);
  const [isSuggestingMatrix, setIsSuggestingMatrix] = useState(false);
  const [isParsingMatrixFile, setIsParsingMatrixFile] = useState(false);
  const matrixFileInputRef = useRef<HTMLInputElement | null>(null);

  // Step 5 & 6 state
  const [cheDoBamTaiLieu, setCheDoBamTaiLieu] =
    useState<CheDoBamTaiLieu>('chi_bam_tai_lieu');
  const [tuDongGanHinh, setTuDongGanHinh] = useState(true);
  const [isGeneratingQuestions, setIsGeneratingQuestions] = useState(false);
  const [generationProgress, setGenerationProgress] =
    useState<DocGenerateProgress | null>(null);
  const generateAbortRef = useRef<AbortController | null>(null);
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);
  const [filterStep6, setFilterStep6] = useState<FilterModeStep6>('tat_ca');

  useEffect(() => {
    return () => {
      generateAbortRef.current?.abort();
    };
  }, []);

  // Step 7 state
  const [exportTitle, setExportTitle] = useState(
    () => `ĐỀ KIỂM TRA MÔN ${monHienTai.toUpperCase()} - ${lopHienTai.toUpperCase()}`,
  );
  const [exportTab, setExportTab] = useState<ExportPreviewTab>('de_thi');

  // Shared error / warning / feedback banner
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [warningMsg, setWarningMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [pendingLintExport, setPendingLintExport] = useState<{
    action: (ds: CauHoi[]) => void;
    errorCount: number;
  } | null>(null);

  const lintSummary = useMemo(
    () => kiemLoiDanhSachCauHoi(questions).tomTat,
    [questions],
  );

  const runExportWithLintGuard = useCallback(
    (action: (ds: CauHoi[]) => void) => {
      const check = kiemLoiDanhSachCauHoi(questions);
      if (check.tomTat.loi > 0) {
        setPendingLintExport({ action, errorCount: check.tomTat.loi });
        return;
      }
      const run = () => action(questions);
      if (onConfirmYellowExport) {
        onConfirmYellowExport(run);
      } else {
        run();
      }
    },
    [onConfirmYellowExport, questions],
  );

  const activeLevels = useMemo(
    () => layDanhSachMucDoTheoSoLuong(soMucDo),
    [soMucDo],
  );

  // Sync matrix rows whenever topics change while preserving existing counts
  const syncedMatrixRows = useMemo(
    () => dongBoMaTranVoiChuDe(topics, matrixRows),
    [topics, matrixRows],
  );

  const currentStructure = useMemo(
    () => phanCauTrucToStructure(phanCauTruc),
    [phanCauTruc],
  );

  const currentTargetPct = levelTargetsByMode[soMucDo];
  const currentTargetSumPct = useMemo(
    () => currentTargetPct.reduce((s, v) => s + (Number.isFinite(v) ? v : 0), 0),
    [currentTargetPct],
  );

  const currentMatrixResult = useMemo(
    () => dongMaTranToMatrixResult(syncedMatrixRows, currentStructure, soMucDo),
    [syncedMatrixRows, currentStructure, soMucDo],
  );

  const matrixValidationErrors = useMemo(
    () => validateMatrix(currentStructure, currentMatrixResult),
    [currentStructure, currentMatrixResult],
  );

  // Step 4 deterministic validation
  const validationResult = useMemo(
    () => kiemTraMaTranDeThi(syncedMatrixRows, soMucDo, phanCauTruc),
    [syncedMatrixRows, soMucDo, phanCauTruc],
  );

  const levelPointDeviationWarnings = useMemo(() => {
    const warnings: string[] = [];
    if (validationResult.tongCauMaTran <= 0) return warnings;
    activeLevels.forEach((lv, idx) => {
      const actualPct =
        validationResult.theoMucDo.find((m) => m.mucDo === lv)?.phanTramDiem || 0;
      const targetPct = currentTargetPct[idx] ?? 0;
      const diff = Math.abs(actualPct - targetPct);
      if (diff > 5) {
        warnings.push(
          `${lv}: thực tế ${actualPct.toFixed(1)}% điểm, lệch mục tiêu ${targetPct}% (${diff.toFixed(1)} điểm %).`,
        );
      }
    });
    return warnings;
  }, [activeLevels, currentTargetPct, validationResult]);

  useEffect(() => {
    if (!onMatrixSnapshotChange) return;
    if (validationResult.tongCauMaTran <= 0 || syncedMatrixRows.length === 0) {
      onMatrixSnapshotChange(null);
      return;
    }
    onMatrixSnapshotChange({
      rows: syncedMatrixRows,
      soMucDo,
      activeLevels,
      targetPctByLevel: [...currentTargetPct],
      tongCau: validationResult.tongCauMaTran,
      tongDiem: validationResult.tongDiemCauTruc,
      diemTheoDang: {
        nhieu_lua_chon: phanCauTruc.nhieu_lua_chon.diemPhan,
        dung_sai: phanCauTruc.dung_sai.diemPhan,
        tra_loi_ngan: phanCauTruc.tra_loi_ngan.diemPhan,
        tu_luan: phanCauTruc.tu_luan.diemPhan,
      },
    });
  }, [
    activeLevels,
    currentTargetPct,
    onMatrixSnapshotChange,
    phanCauTruc,
    soMucDo,
    syncedMatrixRows,
    validationResult.tongCauMaTran,
    validationResult.tongDiemCauTruc,
  ]);

  // Step 7 specification table
  const bangDacTa = useMemo(
    () =>
      taoBangDacTa(
        topics,
        syncedMatrixRows,
        soMucDo,
        phanCauTruc,
        questions,
      ),
    [topics, syncedMatrixRows, soMucDo, phanCauTruc, questions],
  );

  const previewSource = useMemo(
    () => sources.find((s) => s.id === previewSourceId) || null,
    [sources, previewSourceId],
  );

  const outsideDocQuestions = useMemo(
    () => questions.filter((q) => Boolean(q.ngoaiTaiLieu)),
    [questions],
  );

  const filteredQuestionsStep6 = useMemo(() => {
    if (filterStep6 === 'bam_tai_lieu') {
      return questions.filter((q) => !q.ngoaiTaiLieu);
    }
    if (filterStep6 === 'ngoai_tai_lieu') {
      return questions.filter((q) => Boolean(q.ngoaiTaiLieu));
    }
    return questions;
  }, [questions, filterStep6]);

  const docLessonMismatch = useMemo(
    () =>
      detectDocumentOutsideLessons(
        [
          ...sources.map((s) => `${s.tenFile}\n${s.extractedText || ''}`),
          vanBanThem,
        ],
        monHienTai,
        lopHienTai,
        selectedLessonIds,
      ),
    [sources, vanBanThem, monHienTai, lopHienTai, selectedLessonIds],
  );

  const analysisEstimate = useMemo(
    () => tinhUocLuongPhanTichTaiLieu(sources, vanBanThem),
    [sources, vanBanThem],
  );

  const analysisHash = useMemo(
    () =>
      hashDocumentInputs(
        sources,
        vanBanThem,
        yeuCauThem,
        monHienTai,
        lopHienTai,
      ),
    [sources, vanBanThem, yeuCauThem, monHienTai, lopHienTai],
  );

  const topicsRef = useRef(topics);
  topicsRef.current = topics;
  const runAllocateMatrixRef = useRef<
    (opts?: {
      overrideTopics?: ChuDeTaiLieu[];
      overridePhan?: Record<DangCauHoi, PhanCauTrucDe>;
      overrideLevels?: SoLuongMucDo;
      overrideTargetPct?: number[];
      overrideLevelWeights?: LevelWeightsMap;
    }) => void
  >(() => {});

  // Sync selected KNTT Physics SGK lessons into matrix topic rows (ordered by textbook, preserving "Ngoài SGK" rows)
  const lastSyncedSignatureRef = useRef<string>('');
  useEffect(() => {
    if (!isPhysicsCatalogGrade(monHienTai, lopHienTai)) {
      lastSyncedSignatureRef.current = '';
      return;
    }
    const sig = `${monHienTai}|${lopHienTai}|${selectedLessonIds.join(',')}`;
    if (sig === lastSyncedSignatureRef.current) return;
    lastSyncedSignatureRef.current = sig;

    if (selectedLessonIds.length === 0) return;

    const sgkBuilt = buildMatrixTopicsFromLessons(
      selectedLessonIds,
      monHienTai,
      lopHienTai,
    );
    if (sgkBuilt.length === 0) return;

    const prevTopics = topicsRef.current;
    const existingByLessonId = new Map(
      prevTopics
        .filter((t) => t.lessonId && !t.isOutOfTextbook)
        .map((t) => [t.lessonId!.toUpperCase(), t]),
    );
    const mergedSgk = sgkBuilt.map((item) => {
      const existing = item.lessonId
        ? existingByLessonId.get(item.lessonId.toUpperCase())
        : undefined;
      return existing
        ? {
            ...existing,
            maChuDe: item.maChuDe,
            tenChuDe: item.tenChuDe,
            lessonId: item.lessonId,
            isOutOfTextbook: false,
          }
        : item;
    });
    const outOfBookRows = prevTopics.filter((t) => Boolean(t.isOutOfTextbook));
    const nextTopics = [...mergedSgk, ...outOfBookRows];
    setTopics(nextTopics);
    if (!hasManualMatrixEdits) {
      runAllocateMatrixRef.current({ overrideTopics: nextTopics });
    }
  }, [monHienTai, lopHienTai, selectedLessonIds, hasManualMatrixEdits]);

  // Restore cached partial/completed chunk analysis results for matching document hash
  useEffect(() => {
    if (isAnalyzingTopics) return;
    if (sources.length === 0 && !vanBanThem.trim()) {
      setAnalysisProgress(null);
      setFailedChunks([]);
      return;
    }
    const cached = loadDocCache(analysisHash);
    if (!cached) {
      setAnalysisProgress(null);
      setFailedChunks([]);
      return;
    }
    const completedParts = Object.keys(cached.completedByIndex).length;
    const restoredFailures = Object.values(cached.failedByIndex).sort(
      (a, b) => a.index - b.index,
    );
    setFailedChunks(restoredFailures);
    if (completedParts > 0 || restoredFailures.length > 0) {
      setAnalysisProgress({
        phase: restoredFailures.length > 0 ? 'partial_error' : 'done',
        currentPart: completedParts,
        totalParts: cached.totalParts || analysisEstimate.totalParts,
        completedParts,
        failedCount: restoredFailures.length,
        statusText:
          restoredFailures.length > 0
            ? `Đã khôi phục ${completedParts}/${cached.totalParts} phần xong từ bộ nhớ tạm; còn ${restoredFailures.length} phần lỗi cần thử lại.`
            : `Đã có sẵn kết quả ${completedParts}/${cached.totalParts} phần trong bộ nhớ tạm.`,
        topics: cached.mergedTopics,
        failedChunks: restoredFailures,
      });
      if (cached.mergedTopics.length > 0 && topicsRef.current.length === 0) {
        setTopics(cached.mergedTopics);
        runAllocateMatrixRef.current({ overrideTopics: cached.mergedTopics });
      }
    }
  }, [analysisHash, analysisEstimate.totalParts, sources.length, vanBanThem]);

  // ==================== HANDLERS ====================

  const handleUploadSourceFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMsg(null);
    setInfoMsg(null);
    setIsReadingFiles(true);

    const added: NguonTaiLieu[] = [];
    const errors: string[] = [];

    for (const file of Array.from(fileList)) {
      try {
        const extracted = await xuLyTepTaiLieu(file);
        added.push(extracted);
      } catch (err) {
        errors.push(
          err instanceof Error ? err.message : `Không thể đọc tệp ${file.name}.`,
        );
      }
    }

    if (added.length > 0) {
      setSources((prev) => [...prev, ...added]);
      setInfoMsg(`Đã nạp thêm ${added.length} nguồn tài liệu.`);
    }
    if (errors.length > 0) {
      setErrorMsg(errors.join(' '));
    }
    setIsReadingFiles(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const runAllocateMatrix = (opts?: {
    overrideTopics?: ChuDeTaiLieu[];
    overridePhan?: Record<DangCauHoi, PhanCauTrucDe>;
    overrideLevels?: SoLuongMucDo;
    overrideTargetPct?: number[];
    overrideLevelWeights?: LevelWeightsMap;
  }) => {
    const effTopics = opts?.overrideTopics ?? topics;
    const effPhan = opts?.overridePhan ?? phanCauTruc;
    const effLevels = opts?.overrideLevels ?? soMucDo;
    const effTargetPct = opts?.overrideTargetPct ?? levelTargetsByMode[effLevels];
    const effWeights = opts?.overrideLevelWeights ?? levelWeightsByMode[effLevels];

    if (effTopics.length === 0) {
      setMatrixRows([]);
      setHasManualMatrixEdits(false);
      return;
    }

    const structure = phanCauTrucToStructure(effPhan);
    const targetSum = effTargetPct.reduce(
      (s, v) => s + (Number.isFinite(v) && v > 0 ? v : 0),
      0,
    );
    const normalizedTargets =
      targetSum > 0
        ? effTargetPct.map((v) =>
            Number.isFinite(v) && v > 0 ? v / targetSum : 0,
          )
        : DEFAULT_LEVEL_TARGETS[effLevels];

    const sanitizedWeights = {} as LevelWeightsMap;
    TYPES.forEach((k) => {
      const row = effWeights[k] || DEFAULT_LEVEL_WEIGHTS[effLevels][k];
      const rowSum = row.reduce((s, v) => s + (Number.isFinite(v) && v > 0 ? v : 0), 0);
      sanitizedWeights[k] =
        rowSum > 0
          ? row.map((v) => (Number.isFinite(v) && v > 0 ? v / rowSum : 0))
          : [...DEFAULT_LEVEL_WEIGHTS[effLevels][k]];
    });

    const allocated = allocateMatrix(
      structure,
      effTopics.map((t) => ({
        id: t.id,
        weight: t.trongSo == null ? 1 : Math.max(0, t.trongSo),
      })),
      effLevels,
      sanitizedWeights,
      normalizedTargets,
    );

    setMatrixRows(matrixResultToDongMaTran(effTopics, allocated, effLevels));
    setHasManualMatrixEdits(false);
    setConfirmOverwriteOpen(false);
  };
  runAllocateMatrixRef.current = runAllocateMatrix;

  const handleCancelAnalyzeTopics = () => {
    analysisPauseRef.current = false;
    setAnalysisPaused(false);
    analysisAbortRef.current?.abort();
  };

  /** Tạm dừng phân tích: dừng gửi, giữ các phần đã xong (đã lưu bộ nhớ đệm) để tiếp tục sau. */
  const handlePauseAnalyzeTopics = () => {
    analysisPauseRef.current = true;
    setAnalysisPaused(true);
    analysisAbortRef.current?.abort();
  };

  const handleAnalyzeTopics = async (retryFailedOnly = false) => {
    setErrorMsg(null);
    setWarningMsg(null);
    setInfoMsg(null);
    if (sources.length === 0 && !vanBanThem.trim()) {
      setErrorMsg(
        'Vui lòng tải lên ít nhất 1 tệp tài liệu (ảnh, PDF, Word, văn bản) hoặc dán nội dung vào ô văn bản.',
      );
      return;
    }

    analysisPauseRef.current = false;
    setAnalysisPaused(false);
    analysisAbortRef.current?.abort();
    const ctrl = new AbortController();
    analysisAbortRef.current = ctrl;

    setIsAnalyzingTopics(true);
    setAnalysisProgress({
      phase: 'running',
      currentPart: 1,
      totalParts: Math.max(1, analysisEstimate.totalParts),
      completedParts: 0,
      failedCount: 0,
      statusText: `Đang phân tích phần 1/${Math.max(1, analysisEstimate.totalParts)}…`,
      topics,
      failedChunks: retryFailedOnly ? failedChunks : [],
    });

    try {
      const result = await chayPhanTichTaiLieuTheoPhan({
        sources,
        vanBanThem,
        yeuCauThem,
        mon: monHienTai,
        lop: lopHienTai,
        retryFailedOnly,
        signal: ctrl.signal,
        onProgress: (prog) => {
          setAnalysisProgress(prog);
          setFailedChunks(prog.failedChunks);
          if (prog.topics.length > 0) {
            setTopics(prog.topics);
            runAllocateMatrixRef.current({ overrideTopics: prog.topics });
          }
        },
      });

      setFailedChunks(result.failedChunks);

      if (result.topics.length > 0) {
        setTopics(result.topics);
        runAllocateMatrix({ overrideTopics: result.topics });
      }

      if (result.aborted) {
        setWarningMsg(
          result.topics.length > 0
            ? `Đã hủy giữa chừng. Giữ nguyên ${result.topics.length} chủ đề đã trích xuất ở các phần hoàn thành.`
            : 'Đã hủy phân tích tài liệu.',
        );
        return;
      }

      if (result.failedChunks.length > 0) {
        setWarningMsg(
          `Đã hoàn thành ${result.completedCount}/${result.estimate.totalParts} phần và giữ nguyên ${result.topics.length} chủ đề đã trích xuất. Bấm "Thử lại các phần lỗi" để xử lý nốt ${result.failedChunks.length} phần chưa xong.`,
        );
        return;
      }

      if (result.topics.length === 0) {
        throw new Error('Gemini chưa trả về chủ đề nào.');
      }

      setCurrentStep(2);
      setInfoMsg(
        `Đã trích xuất ${result.topics.length} chủ đề từ ${result.estimate.totalParts} phần tài liệu. Giáo viên có thể sửa trực tiếp trên bảng.`,
      );
    } catch (err) {
      setErrorMsg(
        formatGeminiErrorResponse(err, 'Lỗi kết nối khi phân tích tài liệu.').message,
      );
    } finally {
      if (analysisAbortRef.current === ctrl) {
        analysisAbortRef.current = null;
      }
      setIsAnalyzingTopics(false);
    }
  };

  const handleAddEmptyTopic = (outOfTextbook = false) => {
    const nextIdx = topics.length + 1;
    const newTopic: ChuDeTaiLieu = {
      id: `cd_${Date.now()}_${nextIdx}`,
      maChuDe: outOfTextbook ? `NSGK${nextIdx}` : `CD${nextIdx}`,
      tenChuDe: outOfTextbook ? `Chủ đề ngoài SGK ${nextIdx}` : `Chủ đề ${nextIdx}`,
      yeuCauCanDat: '',
      congThuc: '',
      daiLuong: '',
      dangBaiThuongGap: '',
      nguonThamChieu: outOfTextbook ? 'Ngoài SGK' : '',
      trongSo: 1,
      isOutOfTextbook: outOfTextbook,
    };
    const nextTopics = [...topics, newTopic];
    setTopics(nextTopics);
    runAllocateMatrix({ overrideTopics: nextTopics });
  };

  const handleUpdateTopicField = (
    id: string,
    field: keyof ChuDeTaiLieu,
    value: string,
  ) => {
    setTopics((prev) =>
      prev.map((t) => (t.id === id ? { ...t, [field]: value } : t)),
    );
  };

  const handleUpdateTopicWeight = (id: string, rawWeight: number) => {
    const safeWeight = Number.isFinite(rawWeight)
      ? Math.max(0, Math.min(20, rawWeight))
      : 0;
    setTopics((prev) =>
      prev.map((t) => (t.id === id ? { ...t, trongSo: safeWeight, lyDoTrongSo: '' } : t)),
    );
  };

  const handleDeleteTopic = (id: string) => {
    const nextTopics = topics.filter((t) => t.id !== id);
    setTopics(nextTopics);
    runAllocateMatrix({ overrideTopics: nextTopics });
  };

  const handleSelectStructurePreset = (ma: MaMauCauTrucDe) => {
    setMaMauCauTruc(ma);
    if (ma !== 'tuy_chinh') {
      const nextPhan = taoPhanTuMau(ma);
      setPhanCauTruc(nextPhan);
      runAllocateMatrix({ overridePhan: nextPhan });
    }
  };

  const handleUpdateStructurePart = (
    dang: DangCauHoi,
    field: 'soCau' | 'diemPhan',
    value: number,
  ) => {
    const safeVal = Number.isFinite(value) ? Math.max(0, value) : 0;
    const nextPhan: Record<DangCauHoi, PhanCauTrucDe> = {
      ...phanCauTruc,
      [dang]: {
        ...phanCauTruc[dang],
        [field]: field === 'soCau' ? Math.floor(safeVal) : safeVal,
      },
    };
    setMaMauCauTruc('tuy_chinh');
    setPhanCauTruc(nextPhan);
    runAllocateMatrix({ overridePhan: nextPhan });
  };

  const handleChangeSoMucDo = (cnt: SoLuongMucDo) => {
    setSoMucDo(cnt);
    runAllocateMatrix({ overrideLevels: cnt });
  };

  const handleUpdateLevelTargetPct = (idx: number, rawPct: number) => {
    const safePct = Number.isFinite(rawPct) ? Math.max(0, Math.min(100, rawPct)) : 0;
    const nextArr = levelTargetsByMode[soMucDo].map((v, i) => (i === idx ? safePct : v));
    setLevelTargetsByMode((prev) => ({ ...prev, [soMucDo]: nextArr }));
    const nextSum = nextArr.reduce((s, v) => s + v, 0);
    if (!hasManualMatrixEdits && topics.length > 0 && Math.abs(nextSum - 100) <= 1e-6) {
      runAllocateMatrix({ overrideTargetPct: nextArr });
    }
  };

  const handleUpdateLevelWeightCell = (
    typeKey: MatrixTypeKey,
    levelIdx: number,
    rawVal: number,
  ) => {
    const safeVal = Number.isFinite(rawVal) ? Math.max(0, rawVal) : 0;
    const curMode = levelWeightsByMode[soMucDo];
    const nextRow = curMode[typeKey].map((v, i) => (i === levelIdx ? safeVal : v));
    const nextWeights: LevelWeightsMap = {
      ...curMode,
      [typeKey]: nextRow,
    };
    setLevelWeightsByMode((prev) => ({
      ...prev,
      [soMucDo]: nextWeights,
    }));
    if (!hasManualMatrixEdits && topics.length > 0) {
      runAllocateMatrix({ overrideLevelWeights: nextWeights });
    }
  };

  const handleResetDefaultRatios = () => {
    const defTargets = DEFAULT_LEVEL_TARGETS[soMucDo].map((x) => Math.round(x * 100));
    const defWeights: LevelWeightsMap = {
      NL: [...DEFAULT_LEVEL_WEIGHTS[soMucDo].NL],
      DS: [...DEFAULT_LEVEL_WEIGHTS[soMucDo].DS],
      TLN: [...DEFAULT_LEVEL_WEIGHTS[soMucDo].TLN],
      TL: [...DEFAULT_LEVEL_WEIGHTS[soMucDo].TL],
    };
    setLevelTargetsByMode((prev) => ({ ...prev, [soMucDo]: defTargets }));
    setLevelWeightsByMode((prev) => ({ ...prev, [soMucDo]: defWeights }));
    runAllocateMatrix({
      overrideTargetPct: defTargets,
      overrideLevelWeights: defWeights,
    });
    setInfoMsg('Đã khôi phục tỉ lệ điểm mục tiêu và tỉ lệ mức độ mặc định và phân bổ lại bảng.');
  };

  const handleTriggerAutoAllocate = () => {
    setErrorMsg(null);
    setWarningMsg(null);
    if (topics.length === 0) {
      setErrorMsg('Cần có ít nhất 1 chủ đề ở Bước 2 trước khi tự phân bổ ma trận.');
      return;
    }
    if (Math.abs(currentTargetSumPct - 100) > 1e-6) {
      setErrorMsg(
        `Tổng tỉ lệ điểm mục tiêu theo mức độ hiện là ${Math.round(currentTargetSumPct * 10) / 10}%, bắt buộc phải bằng 100% trước khi phân bổ.`,
      );
      return;
    }
    if (hasManualMatrixEdits) {
      setConfirmOverwriteOpen(true);
      return;
    }
    runAllocateMatrix();
    setInfoMsg('Đã tự phân bổ ma trận bằng thuật toán (không dùng AI) khớp đúng cấu trúc đề.');
  };

  const handleConfirmAutoAllocateOverwrite = () => {
    runAllocateMatrix();
    setInfoMsg('Đã ghi đè và phân bổ lại toàn bộ bảng ma trận theo cấu trúc đề.');
  };

  const handleUpdateMatrixCell = (
    chuDeId: string,
    mucDo: MucDo,
    dang: DangCauHoi,
    count: number,
  ) => {
    const safeCount = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
    setHasManualMatrixEdits(true);
    setMatrixRows((prev) => {
      const synced = dongBoMaTranVoiChuDe(topics, prev);
      return synced.map((row) =>
        row.chuDeId === chuDeId
          ? {
              ...row,
              oTheoMucDo: {
                ...row.oTheoMucDo,
                [mucDo]: {
                  ...row.oTheoMucDo[mucDo],
                  [dang]: safeCount,
                },
              },
            }
          : row,
      );
    });
  };

  const handleAiSuggestMatrix = async () => {
    setErrorMsg(null);
    setWarningMsg(null);
    setInfoMsg(null);
    if (topics.length === 0) {
      setErrorMsg('Cần có ít nhất 1 chủ đề ở Bước 2 trước khi AI đề xuất ma trận.');
      return;
    }

    setIsSuggestingMatrix(true);
    try {
      const res = await fetch('/api/doc-suggest-matrix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mon: monHienTai,
          lop: lopHienTai,
          topics,
          sources,
          vanBanThem,
          yeuCauThem,
        }),
      });
      const data = await res.json().catch(() => null);
      const checked = kiemTraVaChuanHoaTrongSoAI(data?.weights, topics);

      if (!res.ok || !data || data.valid === false || !checked.hopLe) {
        const uniformTopics = topics.map((t) => ({
          ...t,
          trongSo: 1,
          lyDoTrongSo: '',
        }));
        setTopics(uniformTopics);
        runAllocateMatrix({ overrideTopics: uniformTopics });
        setWarningMsg(THONG_BAO_AI_TRONG_SO_LOI);
        return;
      }

      const weightById = new Map(checked.weights.map((w) => [w.topicId, w]));
      const weightedTopics = topics.map((t) => {
        const found = weightById.get(t.id);
        return {
          ...t,
          trongSo: found ? found.weight : 1,
          lyDoTrongSo: found ? found.reason : '',
        };
      });
      setTopics(weightedTopics);
      runAllocateMatrix({ overrideTopics: weightedTopics });
      setInfoMsg(
        'AI đã gợi ý trọng số chủ đề theo tài liệu và hệ thống đã phân bổ ma trận khớp tuyệt đối cấu trúc đề.',
      );
    } catch {
      const uniformTopics = topics.map((t) => ({
        ...t,
        trongSo: 1,
        lyDoTrongSo: '',
      }));
      setTopics(uniformTopics);
      runAllocateMatrix({ overrideTopics: uniformTopics });
      setWarningMsg(THONG_BAO_AI_TRONG_SO_LOI);
    } finally {
      setIsSuggestingMatrix(false);
    }
  };

  const handleUploadExistingMatrix = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMsg(null);
    setWarningMsg(null);
    setInfoMsg(null);
    setIsParsingMatrixFile(true);

    try {
      const matrixSource = await xuLyTepTaiLieu(fileList[0]);
      const res = await fetch('/api/doc-parse-matrix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mon: monHienTai,
          lop: lopHienTai,
          matrixSource,
          topics,
          soMucDo,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Không thể đọc ma trận từ tệp đã tải lên.');
      }
      const nextTopics =
        Array.isArray(data?.topics) && data.topics.length > 0
          ? chuanHoaBangChuDe(data.topics)
          : topics;
      const parsedRows = chuanHoaMaTranTuAI(data?.rows, nextTopics);
      const parsedTotal = parsedRows.reduce(
        (s, r) =>
          s +
          activeLevels.reduce(
            (ls, lv) =>
              ls +
              DANH_SACH_DANG_CAU_HO.reduce(
                (ds, d) => ds + (r.oTheoMucDo[lv]?.[d] || 0),
                0,
              ),
            0,
          ),
        0,
      );

      setTopics(nextTopics);
      if (parsedTotal > 0) {
        setMatrixRows(parsedRows);
        setHasManualMatrixEdits(false);
        setInfoMsg(
          `Đã đọc bảng ma trận từ tệp "${matrixSource.tenFile}". Hãy kiểm tra lại số câu ở từng ô.`,
        );
      } else {
        runAllocateMatrix({ overrideTopics: nextTopics });
        setWarningMsg(
          `Tệp "${matrixSource.tenFile}" chưa trích xuất được số câu cụ thể, hệ thống đã tự phân bổ theo cấu trúc đề.`,
        );
      }
    } catch (err) {
      setErrorMsg(
        formatGeminiErrorResponse(err, 'Lỗi khi đọc tệp ma trận có sẵn.').message,
      );
    } finally {
      setIsParsingMatrixFile(false);
      if (matrixFileInputRef.current) {
        matrixFileInputRef.current.value = '';
      }
    }
  };

  const handleMatchStructureToMatrix = () => {
    const matched = taoPhanMaTranKhopCauTrucHienCo(
      syncedMatrixRows,
      soMucDo,
      phanCauTruc,
    );
    setMaMauCauTruc('tuy_chinh');
    setPhanCauTruc(matched);
    setInfoMsg('Đã tự động cập nhật số câu và phân bổ đủ 10 điểm theo ma trận vừa nhập.');
  };

  const fullGenerationPlan = useMemo(
    () => taoKeHoachSinhTuMaTran(syncedMatrixRows, topics, soMucDo),
    [syncedMatrixRows, topics, soMucDo],
  );

  const remainingGenerationPlan = useMemo(
    () => tinhKeHoachConLai(fullGenerationPlan, questions),
    [fullGenerationPlan, questions],
  );

  const remainingQuestionCount = useMemo(
    () => remainingGenerationPlan.reduce((sum, item) => sum + item.soCau, 0),
    [remainingGenerationPlan],
  );

  const handleStopGeneratingQuestions = () => {
    generateAbortRef.current?.abort();
    genPauseRef.current = true;
    genAbortRef.current?.abort();
  };

  /** Soạn đề theo từng lô nhỏ (≤ 6 câu). Bấm Tạm dừng thì giữ các câu đã soạn; Tiếp tục chạy phần còn lại. */
  const handleGenerateQuestionsFromMatrix = async (overrideMode?: CheDoBamTaiLieu, tiepTuc = false) => {
    setErrorMsg(null);
    setInfoMsg(null);

    if (!tiepTuc || !genRunRef.current) {
      const activeMode = overrideMode || cheDoBamTaiLieu;
      const plan = taoKeHoachSinhTuMaTran(syncedMatrixRows, topics, soMucDo);
      if (plan.length === 0) {
        setErrorMsg('Ma trận chưa có câu hỏi nào. Vui lòng nhập số câu ở Bước 3.');
        return;
      }
      genRunRef.current = {
        batches: chiaKeHoachTheoLo(plan, 6),
        next: 0,
        acc: [],
        mode: activeMode,
        tongCau: plan.reduce((t, x) => t + x.soCau, 0),
      };
    }
    const run = genRunRef.current;
    if (!run) return;

    genPauseRef.current = false;
    setGenPaused(false);
    genAbortRef.current?.abort();
    const ctrl = new AbortController();
    genAbortRef.current = ctrl;
    setIsGeneratingQuestions(true);
    setGenProgress({ lo: run.next, tongLo: run.batches.length, cau: run.acc.length, tongCau: run.tongCau });

    const ketQua = await chayTheoLo(
      run.batches,
      run.next,
      async (lo) => {
        const res = await fetch('/api/doc-generate-questions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mon: monHienTai,
            lop: lopHienTai,
            selectedLessonIds,
            sources,
            vanBanThem,
            yeuCauThem,
            topics,
            plan: lo,
            cheDoBamTaiLieu: run.mode,
            tuDongGanHinh,
            mauTuyChinh: customRecords,
          }),
          signal: ctrl.signal,
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || 'Không thể soạn đề từ tài liệu và ma trận.');
        if (!Array.isArray(data?.questions) || data.questions.length === 0) {
          throw new Error('Gemini chưa trả về danh sách câu hỏi.');
        }
        return data.questions as CauHoi[];
      },
      { daTamDung: () => genPauseRef.current },
      (qs, i) => {
        const daCo = new Set(run.acc.map((q) => q.id));
        for (const q of qs) run.acc.push(daCo.has(q.id) ? { ...q, id: `${q.id}_l${i + 1}` } : q);
        run.next = i + 1;
        setGenProgress({ lo: run.next, tongLo: run.batches.length, cau: run.acc.length, tongCau: run.tongCau });
        // Hiện ngay các câu đã soạn để thầy cô xem trong lúc các lô sau còn chạy.
        if (run.next < run.batches.length) onApplyQuestions([...run.acc]);
      },
    );
    run.next = ketQua.tiepTheo;

    if (genAbortRef.current === ctrl) genAbortRef.current = null;
    setIsGeneratingQuestions(false);

    if (ketQua.trangThai === 'xong') {
      onApplyQuestions([...run.acc], { triggerBackgroundVerify: true });
      setInfoMsg(
        `Đã soạn xong ${run.acc.length} câu hỏi mới (gắn mã ô ma trận & nguồn tài liệu) và đồng bộ sang Kiểm định / Trộn đề.`,
      );
      genRunRef.current = null;
      setGenProgress(null);
    } else if (ketQua.trangThai === 'tam_dung') {
      if (run.acc.length > 0) onApplyQuestions([...run.acc]);
      setGenPaused(true);
    } else if (ketQua.trangThai === 'huy') {
      genRunRef.current = null;
      setGenProgress(null);
    } else {
      // Lỗi (429, mạng…): giữ các lô đã xong, cho thầy cô bấm Tiếp tục để thử lại đúng lô lỗi.
      if (run.acc.length > 0) onApplyQuestions([...run.acc]);
      setGenPaused(true);
      setErrorMsg(
        `${formatGeminiErrorResponse(ketQua.loi, 'Lỗi khi soạn câu hỏi từ ma trận.').message} Đã giữ ${run.acc.length}/${run.tongCau} câu; bấm "Tiếp tục" để soạn phần còn lại.`,
      );
    }
  };

  const handlePauseGenerate = () => {
    genPauseRef.current = true;
    genAbortRef.current?.abort();
  };

  const handleResumeGenerate = () => void handleGenerateQuestionsFromMatrix(undefined, true);

  const handleDiscardPausedGenerate = () => {
    genRunRef.current = null;
    setGenPaused(false);
    setGenProgress(null);
  };

  const handleRegenerateSingleStrict = async (question: CauHoi) => {
    setErrorMsg(null);
    setInfoMsg(null);
    setRegeneratingId(question.id);

    try {
      const matchedTopic =
        topics.find((t) =>
          question.maOMaTran?.startsWith(t.maChuDe),
        ) || topics[0];
      const singlePlan = [
        {
          maOMaTran:
            question.maOMaTran ||
            taoMaOMaTran(
              matchedTopic?.maChuDe || 'CD1',
              question.mucDo,
              question.dang,
            ),
          maChuDe: matchedTopic?.maChuDe || 'CD1',
          tenChuDe: matchedTopic?.tenChuDe || 'Theo tài liệu đã tải lên',
          yeuCauCanDat: matchedTopic?.yeuCauCanDat || '',
          congThuc: matchedTopic?.congThuc || '',
          mucDo: question.mucDo,
          dang: question.dang,
          soCau: 1,
        },
      ];

      const data = await goiApiSoanDeLoStream({
        mon: monHienTai,
        lop: lopHienTai,
        selectedLessonIds,
        sources: rutGonNguonChoLo(sources, singlePlan),
        vanBanThem: rutGonVanBanNguonChoLo(vanBanThem, singlePlan),
        yeuCauThem,
        topics,
        plan: singlePlan,
        cheDoBamTaiLieu: 'chi_bam_tai_lieu',
        tuDongGanHinh,
        mauTuyChinh: customRecords,
        mauNguoiDung,
        phongCach: styleProfile
          ? xayDungKhoiPhongCachPrompt(styleProfile, monHienTai, [question.dang])
          : '',
      });

      const replacement: CauHoi = {
        ...data.questions[0],
        id: question.id,
        maOMaTran: singlePlan[0].maOMaTran,
      };
      onUpdateQuestion(replacement);
      setInfoMsg(`Đã soạn lại câu thuộc ô ${singlePlan[0].maOMaTran} theo chế độ Chỉ bám tài liệu.`);
    } catch (err) {
      setErrorMsg(
        formatGeminiErrorResponse(err, 'Lỗi khi soạn lại câu hỏi.').message,
      );
    } finally {
      setRegeneratingId(null);
    }
  };

  // "Đổi câu hỏi" trong chế độ theo tài liệu: chọn chủ đề đã trích ở Bước 2, soạn lại bám tài liệu.
  const doiCauTaiLieu = useMemo(
    () => ({
      nhomChuDe: taoNhomChuDeTuTaiLieu(topics),
      sinhCauMoi: (yc: YeuCauDoiCau, signal: AbortSignal) =>
        sinhCauMoiTaiLieu(
          {
            mon: monHienTai,
            lop: lopHienTai,
            selectedLessonIds,
            sources,
            vanBanThem,
            yeuCauThem,
            topics,
            tuDongGanHinh,
            customRecords,
          },
          yc,
          signal,
        ),
    }),
    [monHienTai, lopHienTai, selectedLessonIds, sources, vanBanThem, yeuCauThem, topics, tuDongGanHinh, customRecords],
  );

  const handleDownloadWordBundle = (overrideQuestions?: CauHoi[]) => {
    const html = taoTaiLieuWordHoanChinh({
      tieuDe: exportTitle.trim() || `ĐỀ KIỂM TRA MÔN ${monHienTai.toUpperCase()}`,
      mon: monHienTai,
      lop: lopHienTai,
      chuDeList: topics,
      rows: syncedMatrixRows,
      soMucDo,
      phanCauTruc,
      kiemTra: validationResult,
      bangDacTa,
      questions: overrideQuestions ?? questions,
    });
    taiXuongTaiLieuWord(html, 'bo-de-ma-tran-dac-ta.doc');
  };

  const handleDownloadSpecCSV = () => {
    const csv = xuatBangDacTaCSV(bangDacTa);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bang-dac-ta.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // ==================== ORDERED QUESTIONS FOR STEP 7 PREVIEW ====================
  const orderedQuestionsForPreview = useMemo(() => {
    const groups = DANH_SACH_DANG_CAU_HO.map((dang) => ({
      dang,
      items: questions.filter((q) => q.dang === dang),
    })).filter((g) => g.items.length > 0);
    let seq = 1;
    return groups.map((g) => ({
      dang: g.dang,
      diemPhan: phanCauTruc[g.dang]?.diemPhan || 0,
      items: g.items.map((q) => ({ q, thuTu: seq++ })),
    }));
  }, [questions, phanCauTruc]);

  useEffect(() => {
    if (buocTruocRef.current !== null && buocTruocRef.current !== currentStep) {
      rootRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
    }
    buocTruocRef.current = currentStep;
  }, [currentStep]);

  // ---- Thanh điều hướng: Quay lại / Tạm dừng / Tiếp theo ----
  const kiemTraBuocTiep = kiemTraSangBuoc(currentStep, {
    soChuDe: topics.length,
    tongCauMaTran: validationResult.tongCauMaTran,
    maTranHopLe: matrixValidationErrors.length === 0 && validationResult.hopLe,
    soCauDaSoan: questions.length,
  });
  const tenBuoc = (n: number) => STEPS.find((x) => x.step === n)?.shortTitle.replace(/^\d+\.\s*/, '');
  const dangChayBatKy = isAnalyzingTopics || isGeneratingQuestions;
  const daTamDungBatKy = !dangChayBatKy && (analysisPaused || genPaused);
  const trangThaiNav = (() => {
    if (isAnalyzingTopics) return analysisProgress?.statusText || 'Đang phân tích tài liệu…';
    if (isGeneratingQuestions && genProgress) {
      return `Đang soạn đề: lô ${Math.min(genProgress.lo + 1, genProgress.tongLo)}/${genProgress.tongLo} · đã có ${genProgress.cau}/${genProgress.tongCau} câu.`;
    }
    if (analysisPaused) {
      return `Đã tạm dừng phân tích${analysisProgress ? `: xong ${analysisProgress.completedParts}/${analysisProgress.totalParts} phần` : ''}. Các phần đã xong được giữ lại; bấm Tiếp tục để làm phần còn lại.`;
    }
    if (genPaused && genProgress) {
      return `Đã tạm dừng: đã soạn ${genProgress.cau}/${genProgress.tongCau} câu (lô ${genProgress.lo}/${genProgress.tongLo}). Bấm Tiếp tục để soạn phần còn lại.`;
    }
    return !kiemTraBuocTiep.ok && currentStep < 7 ? kiemTraBuocTiep.lyDo : undefined;
  })();
  const handleNavTamDung = () => {
    if (isAnalyzingTopics) handlePauseAnalyzeTopics();
    else if (isGeneratingQuestions) handlePauseGenerate();
  };
  const handleNavTiepTuc = () => {
    if (analysisPaused) void handleAnalyzeTopics(false);
    else if (genPaused) handleResumeGenerate();
  };
  const handleNavTiepTheo = () => {
    if (!kiemTraBuocTiep.ok || currentStep >= 7) return;
    if (currentStep === 2 && validationResult.tongCauMaTran === 0 && topics.length > 0) runAllocateMatrix();
    setCurrentStep((currentStep + 1) as StepNumber);
  };

  return (
    <div className="space-y-5" data-testid="document-matrix-view" ref={rootRef}>
      {/* Header + 7-step interactive Stepper */}
      <section className="surface-card p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
              Ra đề theo tài liệu và ma trận (7 bước)
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-600">
              Tải lên nhiều tài liệu, trích bảng chủ đề, lập &amp; kiểm tra ma trận bằng code, soạn câu mới gắn nguồn, kiểm soát phạm vi và xuất bộ hồ sơ đề kiểm tra.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 tabular-nums">
            <span>
              Nguồn: <strong className="text-slate-900">{sources.length + (vanBanThem.trim() ? 1 : 0)}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Chủ đề: <strong className="text-slate-900">{topics.length}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Ma trận: <strong className="text-slate-900">{validationResult.tongCauMaTran} câu</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Đã soạn: <strong className="text-blue-700">{questions.length} câu</strong>
            </span>
          </div>
        </div>

        <nav aria-label="Tiến trình 7 bước" className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {STEPS.map((item) => {
            const isActive = currentStep === item.step;
            const isPassed = item.step < currentStep;
            const labelWithoutNum = item.shortTitle.replace(/^\d+\.\s*/, '');
            return (
              <button
                key={item.step}
                type="button"
                data-testid={`matrix-step-btn-${item.step}`}
                aria-current={isActive ? 'step' : undefined}
                onClick={() => setCurrentStep(item.step)}
                className={`group flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs font-semibold transition-all cursor-pointer ${
                  isActive
                    ? 'border-brand bg-brand text-white shadow-sm shadow-blue-600/20'
                    : isPassed
                      ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900 hover:border-emerald-300 hover:bg-emerald-50'
                      : 'border-line bg-slate-50/90 text-slate-700 hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-900'
                }`}
              >
                <span
                  className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[11px] font-bold tabular-nums ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : isPassed
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200/80 text-slate-600 group-hover:bg-blue-100 group-hover:text-blue-700'
                  }`}
                >
                  {item.step}
                </span>
                <span className="min-w-0 truncate">{labelWithoutNum}</span>
              </button>
            );
          })}
        </nav>

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs sm:text-sm text-rose-900"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        {docLessonMismatch && (
          <div
            role="status"
            data-testid="doc-lesson-mismatch-warning"
            className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs sm:text-sm text-amber-950"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" aria-hidden="true" />
            <div className="flex-1 space-y-1">
              <p className="font-semibold">{docLessonMismatch.warning}</p>
              {onChangeSelectedLessons && (
                <button
                  type="button"
                  data-testid="add-mismatched-lesson-btn"
                  onClick={() =>
                    onChangeSelectedLessons(
                      Array.from(new Set([...selectedLessonIds, docLessonMismatch.lessonId])),
                    )
                  }
                  className="text-xs font-bold text-blue-700 hover:underline cursor-pointer"
                >
                  + Thêm Bài {docLessonMismatch.lessonNo} ({docLessonMismatch.title}) vào danh sách bài SGK
                </button>
              )}
            </div>
          </div>
        )}

        {warningMsg && currentStep !== 3 && (
          <div
            role="status"
            data-testid="matrix-warning-banner"
            className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs sm:text-sm text-amber-950"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" aria-hidden="true" />
            <span>{warningMsg}</span>
          </div>
        )}

        {infoMsg && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs sm:text-sm text-emerald-900"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" aria-hidden="true" />
            <span>{infoMsg}</span>
          </div>
        )}
      </section>

      {/* ==================== STEP 1: MULTI-SOURCE UPLOAD ==================== */}
      {currentStep === 1 && (
        <section className="surface-card p-5 sm:p-6 space-y-5" data-testid="matrix-step-1">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                Bước 1. Tải nhiều nguồn tài liệu &amp; nhập yêu cầu
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Hỗ trợ chọn cùng lúc ảnh (tự nén JPEG ≤1600px), PDF (trích chữ từng trang trên trình duyệt, trang scan nén JPEG ≤1600px), Word (.docx) và tệp văn bản (.txt/.md).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                aria-label="Môn học"
                value={monHienTai}
                onChange={(e) => onMonChange(e.target.value as MonHoc)}
                className="control-input px-3 py-1.5 text-xs font-semibold"
              >
                {DANH_SACH_MON.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <select
                aria-label="Khối lớp"
                value={lopHienTai}
                onChange={(e) => onLopChange(e.target.value as LopHoc)}
                className="control-input px-3 py-1.5 text-xs font-semibold"
              >
                {DANH_SACH_LOP.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: File uploader & uploaded list */}
            <div className="lg:col-span-6 space-y-3">
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Tải tệp nguồn (chọn được nhiều tệp cùng lúc)
              </label>
              <div className="rounded-xl border-2 border-dashed border-blue-200 bg-blue-50/40 p-5 text-center space-y-2.5">
                <Upload className="w-7 h-7 mx-auto text-blue-600" aria-hidden="true" />
                <p className="text-sm font-semibold text-slate-800">
                  Kéo thả hoặc chọn ảnh, PDF, Word (.docx), văn bản
                </p>
                <p className="text-xs text-slate-500">
                  PDF và Word được trích văn bản ngay trên trình duyệt; ảnh và trang scan tự nén JPEG tối đa 1600px trước khi gửi theo từng phần nhỏ.
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*,.pdf,.docx,.txt,.md,.csv"
                  data-testid="doc-source-file-input"
                  onChange={(e) => void handleUploadSourceFiles(e.target.files)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isReadingFiles}
                  onClick={() => fileInputRef.current?.click()}
                  className="btn-tint-blue px-4 py-2 text-xs cursor-pointer"
                >
                  {isReadingFiles ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      Đang xử lý tệp...
                    </>
                  ) : (
                    <>
                      <FileUp className="w-4 h-4" aria-hidden="true" />
                      Chọn nhiều tệp tài liệu
                    </>
                  )}
                </button>
              </div>

              {sources.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-700">
                    Danh sách nguồn đã nạp ({sources.length}):
                  </p>
                  <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
                    {sources.map((src) => (
                      <div
                        key={src.id}
                        className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-slate-900 truncate">
                            {src.tenFile}
                          </p>
                          <p className="text-slate-500 mt-0.5 tabular-nums">
                            {LOAI_NGUON_NHAN[src.loai]} · {dinhDangKichThuocTep(src.kichThuoc)}
                            {src.extractedText
                              ? ` · ${src.extractedText.length.toLocaleString('vi-VN')} ký tự`
                              : ''}
                            {src.ghiChu ? ` · ${src.ghiChu}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {src.extractedText && (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewSourceId((prev) =>
                                  prev === src.id ? null : src.id,
                                )
                              }
                              className="btn-secondary px-2.5 py-1 text-[11px] cursor-pointer"
                            >
                              {previewSourceId === src.id ? 'Đóng' : 'Xem trích xuất'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setSources((prev) => prev.filter((s) => s.id !== src.id))
                            }
                            aria-label={`Xóa nguồn ${src.tenFile}`}
                            className="btn-danger-ghost px-2 py-1 text-[11px] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {previewSource && previewSource.extractedText && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span>Nội dung đã trích từ {previewSource.tenFile}</span>
                    <button
                      type="button"
                      onClick={() => setPreviewSourceId(null)}
                      className="text-blue-700 hover:underline cursor-pointer"
                    >
                      Thu gọn
                    </button>
                  </div>
                  <pre className="max-h-44 overflow-y-auto whitespace-pre-wrap text-xs text-slate-700 font-sans">
                    {previewSource.extractedText}
                  </pre>
                </div>
              )}
            </div>

            {/* Right: Pasted text & teacher instructions */}
            <div className="lg:col-span-6 space-y-4">
              <div>
                <label
                  htmlFor="doc-van-ban-them"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5"
                >
                  Dán thêm văn bản tài liệu (tùy chọn)
                </label>
                <textarea
                  id="doc-van-ban-them"
                  rows={5}
                  value={vanBanThem}
                  onChange={(e) => setVanBanThem(e.target.value)}
                  placeholder="Dán nội dung bài giảng, đề cương, lý thuyết hoặc đoạn sách giáo khoa..."
                  className="control-input w-full px-3 py-2.5 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="doc-yeu-cau-them"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5"
                >
                  Yêu cầu bổ sung của giáo viên
                </label>
                <textarea
                  id="doc-yeu-cau-them"
                  rows={3}
                  value={yeuCauThem}
                  onChange={(e) => setYeuCauThem(e.target.value)}
                  placeholder="Ví dụ: Tập trung phần ứng dụng thực tế, kiểm tra giữa kì I, không dùng số quá lẻ..."
                  className="control-input w-full px-3 py-2.5 text-sm"
                />
              </div>
            </div>
          </div>

          {/* Preflight estimate & warning banner before running */}
          {analysisEstimate.totalParts > 0 && (
            <div
              data-testid="doc-analysis-preflight"
              className={`rounded-xl border px-4 py-3 text-xs space-y-1.5 ${
                analysisEstimate.totalParts > 1
                  ? 'border-amber-200 bg-amber-50/70 text-amber-950'
                  : 'border-blue-200 bg-blue-50/60 text-slate-800'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold flex items-center gap-1.5">
                  <AlertTriangle
                    className={`w-4 h-4 shrink-0 ${
                      analysisEstimate.totalParts > 1 ? 'text-amber-600' : 'text-blue-600'
                    }`}
                    aria-hidden="true"
                  />
                  Dự kiến phân tích tài liệu trước khi chạy
                </span>
                <span className="tabular-nums font-semibold">
                  {analysisEstimate.totalPages} trang ·{' '}
                  {analysisEstimate.totalChars.toLocaleString('vi-VN')} ký tự
                  {analysisEstimate.totalImages > 0
                    ? ` · ${analysisEstimate.totalImages} trang ảnh nén`
                    : ''}{' '}
                  · {analysisEstimate.totalParts} phần sẽ chia · Thời gian dự kiến ~
                  {analysisEstimate.estimatedSeconds} giây
                </span>
              </div>
              <p className="text-[11px] opacity-90">
                Mỗi phần mất khoảng 15 giây và chạy tuần tự (giãn cách 12,5 giây để không vượt 5 yêu cầu/phút). Kết quả từng phần được tự động lưu vào trình duyệt để không mất khi gián đoạn.
              </p>
            </div>
          )}

          {/* Active chunk progress + Cancel + Retry Failed Parts + Per-chunk Errors */}
          {(isAnalyzingTopics || analysisProgress || failedChunks.length > 0) && (
            <div
              data-testid="doc-analysis-progress"
              className="rounded-xl border border-slate-200 bg-slate-50/90 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <p className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2">
                    {isAnalyzingTopics && (
                      <Loader2 className="w-4 h-4 animate-spin text-blue-600" aria-hidden="true" />
                    )}
                    <span data-testid="doc-progress-status-text">
                      {analysisProgress?.statusText || 'Sẵn sàng phân tích tài liệu'}
                    </span>
                  </p>
                  {analysisProgress && (
                    <p className="text-[11px] text-slate-600 tabular-nums">
                      Hoàn thành {analysisProgress.completedParts}/{analysisProgress.totalParts} phần
                      {topics.length > 0 ? ` · Đã trích ${topics.length} chủ đề` : ''}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isAnalyzingTopics && (
                    <button
                      type="button"
                      data-testid="doc-analyze-cancel-btn"
                      onClick={handleCancelAnalyzeTopics}
                      className="btn-secondary border-rose-300 text-rose-800 hover:bg-rose-50 px-3 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      Hủy
                    </button>
                  )}
                  {!isAnalyzingTopics && failedChunks.length > 0 && (
                    <button
                      type="button"
                      data-testid="doc-analyze-retry-btn"
                      onClick={() => void handleAnalyzeTopics(true)}
                      className="btn-tint-blue px-3 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      Thử lại các phần lỗi ({failedChunks.length})
                    </button>
                  )}
                  {!isAnalyzingTopics && topics.length > 0 && (
                    <button
                      type="button"
                      data-testid="doc-goto-step2-btn"
                      onClick={() => setCurrentStep(2)}
                      className="btn-secondary px-3 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      Xem {topics.length} chủ đề ở Bước 2
                    </button>
                  )}
                </div>
              </div>

              {analysisProgress && analysisProgress.totalParts > 0 && (
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={`h-full transition-all duration-300 ${
                      failedChunks.length > 0 && !isAnalyzingTopics
                        ? 'bg-amber-500'
                        : 'bg-blue-600'
                    }`}
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(
                          (analysisProgress.completedParts / analysisProgress.totalParts) * 100,
                        ),
                      )}%`,
                    }}
                  />
                </div>
              )}

              {failedChunks.length > 0 && (
                <div
                  data-testid="doc-failed-chunk-list"
                  className="rounded-lg border border-rose-200 bg-rose-50/80 p-3 space-y-1.5"
                >
                  <p className="text-xs font-bold text-rose-900">
                    Các phần gặp lỗi ({failedChunks.length} — các phần khác đã xong vẫn được giữ nguyên):
                  </p>
                  <ul className="space-y-1 text-[11px] text-rose-800">
                    {failedChunks.map((fc) => (
                      <li key={fc.index}>
                        <span className="font-semibold">
                          Phần {fc.index + 1} ({fc.label}) · [{fc.kind}]:
                        </span>{' '}
                        {fc.message}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                if (topics.length === 0) {
                  handleAddEmptyTopic();
                }
                setCurrentStep(2);
              }}
              className="btn-secondary px-4 py-2 text-xs sm:text-sm cursor-pointer"
            >
              Bỏ qua phân tích, tự nhập bảng chủ đề ở Bước 2
            </button>

            <button
              type="button"
              data-testid="step1-analyze-btn"
              disabled={isAnalyzingTopics}
              onClick={() => void handleAnalyzeTopics(false)}
              className="btn-primary px-5 py-2.5 text-xs sm:text-sm cursor-pointer"
            >
              {isAnalyzingTopics ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  {analysisProgress?.statusText || 'Đang phân tích theo từng phần...'}
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  Phân tích tài liệu → Bước 2
                </>
              )}
            </button>
          </div>
        </section>
      )}

      {/* ==================== STEP 2: EDITABLE TOPIC TABLE ==================== */}
      {currentStep === 2 && (
        <section className="surface-card p-5 sm:p-6 space-y-4" data-testid="matrix-step-2">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                Bước 2. Bảng chủ đề kiến thức (duyệt, thêm, xóa, sửa)
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Kiểm tra và chỉnh sửa tên chủ đề, yêu cầu cần đạt, công thức, đại lượng và dạng bài trước khi lập ma trận.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="step2-add-topic-btn"
                onClick={() => handleAddEmptyTopic(false)}
                className="btn-tint-blue px-3.5 py-2 text-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Thêm chủ đề
              </button>
              <button
                type="button"
                data-testid="step2-add-out-of-book-btn"
                onClick={() => handleAddEmptyTopic(true)}
                className="btn-secondary px-3.5 py-2 text-xs cursor-pointer border-amber-300 text-amber-900 hover:bg-amber-50"
              >
                <Plus className="w-4 h-4 text-amber-700" aria-hidden="true" />
                Thêm chủ đề Ngoài SGK
              </button>
            </div>
          </div>

          {topics.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-8 text-center space-y-3">
              <p className="text-sm text-slate-600">
                Chưa có chủ đề nào. Hãy chọn bài SGK ở tab Soạn câu hỏi, quay lại Bước 1 để Gemini phân tích tài liệu, hoặc bấm &ldquo;Thêm chủ đề&rdquo; để tự nhập.
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setCurrentStep(1)}
                  className="btn-secondary px-4 py-2 text-xs cursor-pointer"
                >
                  Quay lại Bước 1
                </button>
                <button
                  type="button"
                  onClick={() => handleAddEmptyTopic(false)}
                  className="btn-primary px-4 py-2 text-xs cursor-pointer"
                >
                  Thêm chủ đề thủ công
                </button>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[980px] text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100/90 text-slate-700 text-left">
                    <th className="p-2.5 border-b border-slate-200 w-20">Mã CĐ</th>
                    <th className="p-2.5 border-b border-slate-200 w-44">Tên chủ đề</th>
                    <th className="p-2.5 border-b border-slate-200">Yêu cầu cần đạt</th>
                    <th className="p-2.5 border-b border-slate-200 w-56">Công thức (KaTeX)</th>
                    <th className="p-2.5 border-b border-slate-200 w-44">Đại lượng</th>
                    <th className="p-2.5 border-b border-slate-200 w-44">Dạng bài thường gặp</th>
                    <th className="p-2.5 border-b border-slate-200 w-36">Nguồn</th>
                    <th className="p-2.5 border-b border-slate-200 w-12 text-center">Xóa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {topics.map((t) => (
                    <tr key={t.id} className="align-top hover:bg-slate-50/50">
                      <td className="p-2">
                        <input
                          type="text"
                          value={t.maChuDe}
                          onChange={(e) =>
                            handleUpdateTopicField(t.id, 'maChuDe', e.target.value)
                          }
                          aria-label={`Mã chủ đề ${t.tenChuDe}`}
                          className="control-input w-full px-2 py-1.5 text-xs font-mono font-semibold"
                        />
                      </td>
                      <td className="p-2">
                        <div className="space-y-1">
                          <textarea
                            rows={2}
                            value={t.tenChuDe}
                            onChange={(e) =>
                              handleUpdateTopicField(t.id, 'tenChuDe', e.target.value)
                            }
                            aria-label="Tên chủ đề"
                            className="control-input w-full px-2 py-1.5 text-xs font-semibold"
                          />
                          {t.isOutOfTextbook && (
                            <span
                              data-testid={`out-of-book-badge-${t.id}`}
                              className="inline-block rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-900"
                            >
                              Ngoài SGK
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-2">
                        <textarea
                          rows={3}
                          value={t.yeuCauCanDat}
                          onChange={(e) =>
                            handleUpdateTopicField(t.id, 'yeuCauCanDat', e.target.value)
                          }
                          aria-label="Yêu cầu cần đạt"
                          className="control-input w-full px-2 py-1.5 text-xs"
                        />
                      </td>
                      <td className="p-2 space-y-1.5">
                        <textarea
                          rows={2}
                          value={t.congThuc}
                          onChange={(e) =>
                            handleUpdateTopicField(t.id, 'congThuc', e.target.value)
                          }
                          aria-label="Công thức"
                          className="control-input w-full px-2 py-1.5 text-xs font-mono"
                        />
                        {t.congThuc.trim() && (
                          <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-2 py-1 text-[11px] text-slate-800">
                            <MathText text={t.congThuc} />
                          </div>
                        )}
                      </td>
                      <td className="p-2">
                        <textarea
                          rows={3}
                          value={t.daiLuong}
                          onChange={(e) =>
                            handleUpdateTopicField(t.id, 'daiLuong', e.target.value)
                          }
                          aria-label="Đại lượng"
                          className="control-input w-full px-2 py-1.5 text-xs"
                        />
                      </td>
                      <td className="p-2">
                        <textarea
                          rows={3}
                          value={t.dangBaiThuongGap}
                          onChange={(e) =>
                            handleUpdateTopicField(t.id, 'dangBaiThuongGap', e.target.value)
                          }
                          aria-label="Dạng bài thường gặp"
                          className="control-input w-full px-2 py-1.5 text-xs"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          value={t.nguonThamChieu || ''}
                          onChange={(e) =>
                            handleUpdateTopicField(t.id, 'nguonThamChieu', e.target.value)
                          }
                          aria-label="Nguồn tham chiếu"
                          className="control-input w-full px-2 py-1.5 text-xs"
                        />
                      </td>
                      <td className="p-2 text-center">
                        <button
                          type="button"
                          onClick={() => handleDeleteTopic(t.id)}
                          aria-label={`Xóa ${t.tenChuDe}`}
                          className="btn-danger-ghost p-1.5 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setCurrentStep(1)}
              className="btn-secondary px-4 py-2 text-xs sm:text-sm cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Bước 1
            </button>
            <button
              type="button"
              data-testid="step2-next-btn"
              disabled={topics.length === 0}
              onClick={() => {
                if (validationResult.tongCauMaTran === 0 && topics.length > 0) {
                  runAllocateMatrix();
                }
                setCurrentStep(3);
              }}
              className="btn-primary px-5 py-2.5 text-xs sm:text-sm cursor-pointer"
            >
              Sang Bước 3 (Lập ma trận)
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      {/* ==================== STEP 3: MATRIX BUILDER ==================== */}
      {currentStep === 3 && (
        <section className="space-y-5" data-testid="matrix-step-3">
          {/* Exam structure + difficulty level count */}
          <div className="surface-card p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Bước 3. Cấu trúc đề &amp; Thiết lập ma trận
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Số câu trong ma trận được phân bổ bằng thuật toán theo trọng số chủ đề và cấu trúc đề; có thể chỉnh tay từng ô hoặc nhờ AI gợi ý trọng số từ tài liệu.
                </p>
              </div>
              <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
                {([3, 4] as const).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    data-testid={`level-count-${cnt}`}
                    onClick={() => handleChangeSoMucDo(cnt)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      soMucDo === cnt
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-slate-700 hover:text-slate-900'
                    }`}
                  >
                    {cnt} mức độ
                  </button>
                ))}
              </div>
            </div>

            {/* Structure template picker + editable part counts/points */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div className="lg:col-span-5 space-y-2">
                <label
                  htmlFor="matrix-structure-select"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Mẫu cấu trúc đề (tổng điểm bắt buộc = 10)
                </label>
                <select
                  id="matrix-structure-select"
                  value={maMauCauTruc}
                  onChange={(e) =>
                    handleSelectStructurePreset(e.target.value as MaMauCauTrucDe)
                  }
                  className="control-input w-full px-3 py-2 text-xs sm:text-sm font-medium"
                >
                  {MAU_CAU_TRUC_DE.map((m) => (
                    <option key={m.ma} value={m.ma}>
                      {m.ten} — {m.moTa}
                    </option>
                  ))}
                </select>
                <div className="text-xs text-slate-600 tabular-nums">
                  Mục tiêu cấu trúc:{' '}
                  <strong className="text-slate-900">
                    {tinhTongSoCauCauTruc(phanCauTruc)} câu
                  </strong>{' '}
                  ·{' '}
                  <strong
                    className={
                      Math.abs(tinhTongDiemCauTruc(phanCauTruc) - 10) <= 1e-6
                        ? 'text-emerald-700'
                        : 'text-rose-700'
                    }
                  >
                    {tinhTongDiemCauTruc(phanCauTruc)} điểm
                  </strong>
                </div>
              </div>

              <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {DANH_SACH_DANG_CAU_HO.map((dang) => {
                  const p = phanCauTruc[dang];
                  return (
                    <div
                      key={dang}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 space-y-1.5"
                    >
                      <p className="text-[11px] font-bold text-slate-800 truncate">
                        {NHAN_DANG_CAU_HO[dang]}
                      </p>
                      <div className="grid grid-cols-2 gap-1.5">
                        <div>
                          <label className="block text-[10px] text-slate-500">
                            Số câu
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={60}
                            value={p.soCau}
                            onChange={(e) =>
                              handleUpdateStructurePart(
                                dang,
                                'soCau',
                                Number(e.target.value),
                              )
                            }
                            className="control-input w-full px-2 py-1 text-xs font-mono tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-500">
                            Điểm
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={10}
                            step={0.25}
                            value={p.diemPhan}
                            onChange={(e) =>
                              handleUpdateStructurePart(
                                dang,
                                'diemPhan',
                                Number(e.target.value),
                              )
                            }
                            className="control-input w-full px-2 py-1 text-xs font-mono tabular-nums"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Target difficulty point ratio & level weights per type */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-800">
                    Tỉ lệ điểm mục tiêu theo mức độ (tổng = 100%)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Thuật toán sẽ điều chỉnh tỉ trọng mức độ của từng dạng để tổng điểm bám sát mục tiêu này.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="toggle-level-weights-btn"
                    onClick={() => setShowAdvancedRatios((v) => !v)}
                    className="btn-secondary px-2.5 py-1.5 text-[11px] cursor-pointer"
                  >
                    {showAdvancedRatios ? 'Ẩn tỉ lệ mức độ theo dạng' : 'Chỉnh tỉ lệ mức độ theo dạng'}
                  </button>
                  <button
                    type="button"
                    data-testid="reset-default-ratios-btn"
                    onClick={handleResetDefaultRatios}
                    className="btn-secondary px-2.5 py-1.5 text-[11px] cursor-pointer"
                  >
                    Mặc định
                  </button>
                </div>
              </div>

              <div
                className={`grid grid-cols-2 gap-2 items-end ${
                  soMucDo === 4 ? 'sm:grid-cols-5' : 'sm:grid-cols-4'
                }`}
              >
                {activeLevels.map((lv, idx) => (
                  <label key={lv} className="block space-y-1">
                    <span className="block text-[11px] font-semibold text-slate-700">
                      {lv} ({MA_MUC_DO_NGAN[lv]}) %
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={5}
                      aria-label={`Mục tiêu % ${lv}`}
                      value={currentTargetPct[idx] ?? 0}
                      onChange={(e) =>
                        handleUpdateLevelTargetPct(idx, Number(e.target.value))
                      }
                      className="control-input w-full px-2.5 py-1.5 text-xs font-mono tabular-nums"
                    />
                  </label>
                ))}
                <div
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold tabular-nums ${
                    Math.abs(currentTargetSumPct - 100) <= 1e-6
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-rose-300 bg-rose-50 text-rose-800'
                  }`}
                >
                  Tổng: {Math.round(currentTargetSumPct * 10) / 10}%
                  {Math.abs(currentTargetSumPct - 100) > 1e-6 && ' (phải = 100%)'}
                </div>
              </div>

              {showAdvancedRatios && (
                <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                  <table className="w-full min-w-[520px] text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-100/80 text-slate-700">
                        <th className="p-2 text-left border-b border-slate-200">
                          Tỉ lệ mức độ theo dạng câu
                        </th>
                        {activeLevels.map((lv) => (
                          <th
                            key={lv}
                            className="p-2 text-center border-b border-slate-200"
                          >
                            {MA_MUC_DO_NGAN[lv]}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {TYPES.map((typeKey) => {
                        const dang =
                          typeKey === 'NL'
                            ? 'nhieu_lua_chon'
                            : typeKey === 'DS'
                              ? 'dung_sai'
                              : typeKey === 'TLN'
                                ? 'tra_loi_ngan'
                                : 'tu_luan';
                        return (
                          <tr key={typeKey}>
                            <td className="p-2 font-semibold text-slate-800">
                              {NHAN_DANG_CAU_HO[dang]} ({typeKey})
                            </td>
                            {activeLevels.map((lv, j) => (
                              <td key={lv} className="p-1.5 text-center">
                                <input
                                  type="number"
                                  min={0}
                                  max={1}
                                  step={0.05}
                                  aria-label={`Tỉ lệ ${typeKey} ${lv}`}
                                  value={
                                    Math.round(
                                      (levelWeightsByMode[soMucDo][typeKey][j] ?? 0) * 100,
                                    ) / 100
                                  }
                                  onChange={(e) =>
                                    handleUpdateLevelWeightCell(
                                      typeKey,
                                      j,
                                      Number(e.target.value),
                                    )
                                  }
                                  className="control-input w-20 px-2 py-1 text-right text-xs font-mono tabular-nums"
                                />
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* 3 methods + Auto-allocate toolbar */}
            <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'nhap_tay', label: 'Cách 1: Nhập tay trực tiếp' },
                    { id: 'ai_de_xuat', label: 'Cách 2: AI gợi ý trọng số & phân bổ' },
                    { id: 'tai_ma_tran', label: 'Cách 3: Tải ma trận có sẵn' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    data-testid={`matrix-method-${mode.id}`}
                    onClick={() => setPhuongThucMaTran(mode.id)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      phuongThucMaTran === mode.id
                        ? 'border-blue-600 bg-blue-50 text-blue-800'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="auto-allocate-matrix-btn"
                  onClick={handleTriggerAutoAllocate}
                  className="btn-tint-blue px-3.5 py-2 text-xs cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  {hasManualMatrixEdits ? 'Tự phân bổ lại' : 'Tự phân bổ'}
                </button>

                {phuongThucMaTran === 'ai_de_xuat' && (
                  <button
                    type="button"
                    data-testid="ai-suggest-matrix-btn"
                    disabled={isSuggestingMatrix}
                    onClick={() => void handleAiSuggestMatrix()}
                    className="btn-primary px-4 py-2 text-xs cursor-pointer"
                  >
                    {isSuggestingMatrix ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        AI đang phân tích trọng số...
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" aria-hidden="true" />
                        AI đề xuất ma trận theo cấu trúc
                      </>
                    )}
                  </button>
                )}

                {phuongThucMaTran === 'tai_ma_tran' && (
                  <div className="flex items-center gap-2">
                    <input
                      ref={matrixFileInputRef}
                      type="file"
                      accept="image/*,.pdf,.docx,.txt,.csv"
                      onChange={(e) => void handleUploadExistingMatrix(e.target.files)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      data-testid="upload-existing-matrix-btn"
                      disabled={isParsingMatrixFile}
                      onClick={() => matrixFileInputRef.current?.click()}
                      className="btn-tint-blue px-4 py-2 text-xs cursor-pointer"
                    >
                      {isParsingMatrixFile ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                          Đang đọc ma trận...
                        </>
                      ) : (
                        <>
                          <FileUp className="w-4 h-4" aria-hidden="true" />
                          Tải ảnh / PDF / Word ma trận
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {confirmOverwriteOpen && (
              <div
                role="alertdialog"
                data-testid="confirm-overwrite-matrix-box"
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950"
              >
                <span>
                  Bạn đã chỉnh tay số câu trong bảng. Chọn <strong>Xác nhận phân bổ lại</strong> để ghi đè toàn bộ bảng theo trọng số chủ đề hiện tại?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmOverwriteOpen(false)}
                    className="btn-secondary px-3 py-1.5 text-xs cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    data-testid="confirm-overwrite-matrix-btn"
                    onClick={handleConfirmAutoAllocateOverwrite}
                    className="btn-primary px-3 py-1.5 text-xs cursor-pointer"
                  >
                    Xác nhận phân bổ lại
                  </button>
                </div>
              </div>
            )}

            {warningMsg && (
              <div
                role="status"
                data-testid="step3-warning-banner"
                className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" aria-hidden="true" />
                <span>{warningMsg}</span>
              </div>
            )}
          </div>

          {/* Interactive Matrix Grid + Mobile Cards */}
          <div className="surface-card p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm sm:text-base font-bold text-slate-900">
                Bảng ma trận chi tiết (Hàng = Chủ đề · Cột = {soMucDo} mức độ · 4 dạng câu hỏi)
              </h3>
              <span className="text-xs text-slate-500">
                NL: Nhiều lựa chọn · ĐS: Đúng/Sai · TLN: Trả lời ngắn · TL: Tự luận
              </span>
            </div>

            {syncedMatrixRows.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
                Chưa có chủ đề nào. Hãy thêm chủ đề ở Bước 2 hoặc tải ma trận có sẵn ở Cách 3.
              </div>
            ) : (
              <>
                {/* Mobile view (< md): Card per topic with 4 rows (NL, ĐS, TLN, TL) */}
                <div className="space-y-3 md:hidden" data-testid="matrix-mobile-cards">
                  {syncedMatrixRows.map((row) => {
                    const topicObj = topics.find((t) => t.id === row.chuDeId);
                    const rowWeight = topicObj?.trongSo ?? 1;
                    const rowTotal = activeLevels.reduce((s, lv) => {
                      const cell = row.oTheoMucDo[lv];
                      return (
                        s +
                        DANH_SACH_DANG_CAU_HO.reduce(
                          (cs, d) => cs + (cell?.[d] || 0),
                          0,
                        )
                      );
                    }, 0);

                    return (
                      <div
                        key={row.chuDeId}
                        data-testid={`matrix-mobile-card-${row.chuDeId}`}
                        className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3 shadow-xs"
                      >
                        <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-xs font-bold text-indigo-700">
                                {row.maChuDe}
                              </span>
                              {topicObj?.isOutOfTextbook && (
                                <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                                  Ngoài SGK
                                </span>
                              )}
                            </div>
                            <h4 className="text-sm font-bold text-slate-900">
                              {row.tenChuDe}
                            </h4>
                            {topicObj?.lyDoTrongSo && (
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                {topicObj.lyDoTrongSo}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                              <span>Trọng số</span>
                              <input
                                type="number"
                                min={0}
                                max={20}
                                step={0.5}
                                aria-label={`Trọng số ${row.maChuDe}`}
                                value={rowWeight}
                                onChange={(e) =>
                                  handleUpdateTopicWeight(
                                    row.chuDeId,
                                    Number(e.target.value),
                                  )
                                }
                                className="control-input w-14 px-1.5 py-1 text-right text-xs font-mono tabular-nums"
                              />
                            </label>
                            <span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-bold text-slate-800 tabular-nums">
                              {rowTotal} câu
                            </span>
                          </div>
                        </div>

                        <div className="space-y-2">
                          {DANH_SACH_DANG_CAU_HO.map((dang) => (
                            <div
                              key={dang}
                              className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-2 space-y-1.5"
                            >
                              <div className="text-[11px] font-bold text-slate-700">
                                {MA_DANG_NGAN[dang]} · {NHAN_DANG_CAU_HO[dang]}
                              </div>
                              <div
                                className={`grid gap-1.5 ${
                                  soMucDo === 4 ? 'grid-cols-4' : 'grid-cols-3'
                                }`}
                              >
                                {activeLevels.map((lv) => (
                                  <label
                                    key={lv}
                                    className="flex flex-col rounded-md border border-slate-200 bg-white px-1.5 py-1"
                                  >
                                    <span className="text-[10px] font-semibold text-slate-500">
                                      {MA_MUC_DO_NGAN[lv]}
                                    </span>
                                    <input
                                      type="number"
                                      min={0}
                                      max={60}
                                      aria-label={`${row.maChuDe} ${lv} ${NHAN_DANG_CAU_HO[dang]} mobile`}
                                      value={row.oTheoMucDo[lv]?.[dang] || 0}
                                      onChange={(e) =>
                                        handleUpdateMatrixCell(
                                          row.chuDeId,
                                          lv,
                                          dang,
                                          Number(e.target.value),
                                        )
                                      }
                                      className="w-full text-right text-xs font-mono tabular-nums text-slate-900 focus:outline-none"
                                    />
                                  </label>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop view (>= md): Full table with sticky left topic column and horizontal scroll */}
                <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full min-w-[980px] text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-100 text-slate-800">
                        <th className="sticky left-0 z-10 bg-slate-100 p-2.5 border-b border-r border-slate-200 text-left min-w-[230px] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]">
                          Chủ đề kiến thức &amp; Trọng số
                        </th>
                        {activeLevels.map((lv) => (
                          <th
                            key={lv}
                            className="p-2.5 border-b border-r border-slate-200 text-center min-w-[185px] whitespace-nowrap"
                          >
                            {lv} ({MA_MUC_DO_NGAN[lv]})
                          </th>
                        ))}
                        <th className="p-2.5 border-b border-slate-200 text-center w-24 whitespace-nowrap">
                          Tổng câu
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {syncedMatrixRows.map((row) => {
                        const topicObj = topics.find((t) => t.id === row.chuDeId);
                        const rowWeight = topicObj?.trongSo ?? 1;
                        const rowTotal = activeLevels.reduce((s, lv) => {
                          const cell = row.oTheoMucDo[lv];
                          return (
                            s +
                            DANH_SACH_DANG_CAU_HO.reduce(
                              (cs, d) => cs + (cell?.[d] || 0),
                              0,
                            )
                          );
                        }, 0);

                        return (
                          <tr key={row.chuDeId} className="align-top">
                            <td className="sticky left-0 z-10 bg-white p-2.5 border-r border-slate-200 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)]">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5">
                                  <p className="font-mono font-bold text-indigo-700">
                                    {row.maChuDe}
                                  </p>
                                  {topicObj?.isOutOfTextbook && (
                                    <span className="rounded border border-amber-300 bg-amber-50 px-1 py-0.5 text-[10px] font-bold text-amber-900">
                                      Ngoài SGK
                                    </span>
                                  )}
                                </div>
                                <label className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                  <span>TS</span>
                                  <input
                                    type="number"
                                    min={0}
                                    max={20}
                                    step={0.5}
                                    aria-label={`Trọng số ${row.maChuDe}`}
                                    value={rowWeight}
                                    onChange={(e) =>
                                      handleUpdateTopicWeight(
                                        row.chuDeId,
                                        Number(e.target.value),
                                      )
                                    }
                                    className="w-11 bg-transparent text-right font-mono text-xs text-slate-900 focus:outline-none tabular-nums"
                                  />
                                </label>
                              </div>
                              <p className="font-semibold text-slate-900 mt-0.5">
                                {row.tenChuDe}
                              </p>
                              {topicObj?.lyDoTrongSo && (
                                <p className="text-[10px] text-slate-500 mt-1 line-clamp-2">
                                  {topicObj.lyDoTrongSo}
                                </p>
                              )}
                            </td>
                            {activeLevels.map((lv) => {
                              const cell = row.oTheoMucDo[lv];
                              const cellCode = taoMaOMaTran(row.maChuDe, lv);
                              return (
                                <td
                                  key={lv}
                                  className="p-2 border-r border-slate-200 bg-slate-50/40"
                                >
                                  <div className="text-[10px] font-mono text-slate-400 mb-1">
                                    {cellCode}
                                  </div>
                                  <div className="grid grid-cols-2 gap-1.5">
                                    {DANH_SACH_DANG_CAU_HO.map((dang) => (
                                      <label
                                        key={dang}
                                        className="flex items-center justify-between gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-1"
                                      >
                                        <span className="text-[10px] font-semibold text-slate-600">
                                          {MA_DANG_NGAN[dang]}
                                        </span>
                                        <input
                                          type="number"
                                          min={0}
                                          max={60}
                                          aria-label={`${row.maChuDe} ${lv} ${NHAN_DANG_CAU_HO[dang]}`}
                                          value={cell?.[dang] || 0}
                                          onChange={(e) =>
                                            handleUpdateMatrixCell(
                                              row.chuDeId,
                                              lv,
                                              dang,
                                              Number(e.target.value),
                                            )
                                          }
                                          className="w-11 text-right text-xs font-mono tabular-nums text-slate-900 focus:outline-none"
                                        />
                                      </label>
                                    ))}
                                  </div>
                                </td>
                              );
                            })}
                            <td className="p-2.5 text-center font-bold text-slate-900 tabular-nums">
                              {rowTotal}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {/* Required Validation Summary Row under Matrix Table (BƯỚC 3) */}
            <div
              data-testid="matrix-summary-bar"
              className={`rounded-xl border p-4 space-y-3 ${
                matrixValidationErrors.length === 0 && validationResult.hopLe
                  ? 'border-emerald-300 bg-emerald-50/60'
                  : 'border-rose-300 bg-rose-50/60'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-900">
                  {matrixValidationErrors.length === 0 && validationResult.hopLe ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                      <span className="text-emerald-900">
                        Kiểm tổng ma trận đạt chuẩn: {validationResult.tongCauMaTran}/{validationResult.tongCauCauTruc} câu · {validationResult.tongDiemCauTruc}/10 điểm
                      </span>
                    </>
                  ) : (
                    <>
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
                      <span className="text-rose-900">
                        Ma trận chưa khớp cấu trúc ({validationResult.tongCauMaTran}/{validationResult.tongCauCauTruc} câu · {validationResult.tongDiemCauTruc}/10 điểm)
                      </span>
                    </>
                  )}
                </div>

                <div className="text-xs text-slate-700 font-semibold tabular-nums">
                  Theo mức độ:{' '}
                  {validationResult.theoMucDo
                    .map((m) => `${MA_MUC_DO_NGAN[m.mucDo]}: ${m.soCau}`)
                    .join(' · ')}
                </div>
              </div>

              {/* Per-type badges */}
              <div className="flex flex-wrap gap-2 text-xs tabular-nums">
                {validationResult.theoDang.map((item) => {
                  const matched = item.chenhLech === 0;
                  const diffLabel =
                    item.chenhLech > 0
                      ? `thừa ${item.chenhLech}`
                      : item.chenhLech < 0
                        ? `thiếu ${Math.abs(item.chenhLech)}`
                        : 'khớp';
                  return (
                    <span
                      key={item.dang}
                      data-testid={`summary-type-${item.dang}`}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-semibold ${
                        matched
                          ? 'border-emerald-300 bg-white text-emerald-800'
                          : 'border-rose-300 bg-rose-100 text-rose-900'
                      }`}
                    >
                      <span>
                        {NHAN_DANG_CAU_HO[item.dang]} {item.soCauMaTran}/{item.soCauCauTruc}
                      </span>
                      {!matched && <span className="text-[11px]">({diffLabel})</span>}
                    </span>
                  );
                })}
              </div>

              {/* Level point distribution vs target (yellow warning only if diff > 5 pp) */}
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-700 tabular-nums">
                <span className="font-semibold">Tỉ lệ điểm theo mức độ:</span>
                {activeLevels.map((lv, idx) => {
                  const actual =
                    validationResult.theoMucDo.find((m) => m.mucDo === lv)
                      ?.phanTramDiem || 0;
                  const target = currentTargetPct[idx] ?? 0;
                  const dev = Math.abs(actual - target) > 5;
                  return (
                    <span
                      key={lv}
                      className={`rounded-md border px-2 py-0.5 ${
                        dev
                          ? 'border-amber-300 bg-amber-100/80 text-amber-950 font-semibold'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      {MA_MUC_DO_NGAN[lv]}: {actual.toFixed(1)}% (mục tiêu {target}%)
                    </span>
                  );
                })}
              </div>

              {levelPointDeviationWarnings.length > 0 && (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" aria-hidden="true" />
                  <span>
                    Cảnh báo lệch tỉ lệ điểm trên 5 điểm % (vẫn cho phép tạo đề):{' '}
                    {levelPointDeviationWarnings.join(' ')}
                  </span>
                </div>
              )}

              {matrixValidationErrors.length > 0 && (
                <div
                  role="alert"
                  data-testid="matrix-red-errors"
                  className="rounded-lg border border-rose-300 bg-rose-100/80 px-3 py-2 text-xs text-rose-950 space-y-1"
                >
                  <p className="font-bold">
                    Nút Tạo đề đang bị khóa do ma trận chưa hợp lệ:
                  </p>
                  <ul className="list-disc pl-5 space-y-0.5">
                    {matrixValidationErrors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setCurrentStep(2)}
                className="btn-secondary px-4 py-2 text-xs sm:text-sm cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                Bước 2
              </button>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="step3-next-btn"
                  onClick={() => setCurrentStep(4)}
                  className="btn-secondary px-4 py-2 text-xs sm:text-sm cursor-pointer"
                >
                  Kiểm tra chi tiết (Bước 4)
                </button>
                <button
                  type="button"
                  data-testid="create-exam-from-matrix-btn"
                  disabled={
                    matrixValidationErrors.length > 0 || !validationResult.hopLe
                  }
                  onClick={() => setCurrentStep(5)}
                  title={
                    matrixValidationErrors.length > 0
                      ? matrixValidationErrors.join('; ')
                      : undefined
                  }
                  className="btn-primary px-5 py-2.5 text-xs sm:text-sm cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  Tạo đề (Bước 5)
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ==================== STEP 4: CODE-BASED VALIDATION ==================== */}
      {currentStep === 4 && (
        <section className="surface-card p-5 sm:p-6 space-y-5" data-testid="matrix-step-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                Bước 4. Kiểm tra ma trận bằng code (không dùng AI)
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Đối chiếu tổng số câu từng phần, tổng điểm 10 theo cấu trúc đề và thống kê tỉ lệ % theo {soMucDo} mức độ.
              </p>
            </div>
            {!validationResult.hopLe && validationResult.tongCauMaTran > 0 && (
              <button
                type="button"
                data-testid="sync-structure-to-matrix-btn"
                onClick={handleMatchStructureToMatrix}
                className="btn-tint-blue px-3.5 py-2 text-xs cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                Khớp cấu trúc đề theo số câu ma trận
              </button>
            )}
          </div>

          {/* Pass / Fail banner */}
          <div
            data-testid="matrix-validation-status"
            className={`rounded-xl border px-4 py-3.5 space-y-2 ${
              validationResult.hopLe
                ? 'border-emerald-300 bg-emerald-50/80 text-emerald-950'
                : 'border-rose-300 bg-rose-50/80 text-rose-950'
            }`}
          >
            <div className="flex items-center gap-2 text-sm font-bold">
              {validationResult.hopLe ? (
                <>
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" aria-hidden="true" />
                  <span>
                    Ma trận hợp lệ! Khớp đúng {validationResult.tongCauMaTran} câu và {validationResult.tongDiemCauTruc} điểm theo cấu trúc đề.
                  </span>
                </>
              ) : (
                <>
                  <AlertTriangle className="w-5 h-5 text-rose-600" aria-hidden="true" />
                  <span>Phát hiện {validationResult.loi.length} lỗi lệch giữa ma trận và cấu trúc đề</span>
                </>
              )}
            </div>

            {validationResult.loi.length > 0 && (
              <ul className="list-disc pl-6 text-xs space-y-1 text-rose-900">
                {validationResult.loi.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            )}

            {validationResult.canhBao.length > 0 && (
              <ul className="list-disc pl-6 text-xs space-y-1 text-amber-800">
                {validationResult.canhBao.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Comparison by 4 question types */}
            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 text-xs font-bold text-slate-800">
                Đối chiếu theo 4 dạng câu hỏi
              </div>
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-white text-slate-600 text-left">
                    <th className="p-2.5">Dạng câu hỏi</th>
                    <th className="p-2.5 text-right">Ma trận</th>
                    <th className="p-2.5 text-right">Cấu trúc</th>
                    <th className="p-2.5 text-right">Điểm</th>
                    <th className="p-2.5 text-right">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white tabular-nums">
                  {validationResult.theoDang.map((row) => (
                    <tr key={row.dang}>
                      <td className="p-2.5 font-semibold text-slate-900">
                        {NHAN_DANG_CAU_HO[row.dang]}
                      </td>
                      <td className="p-2.5 text-right">{row.soCauMaTran}</td>
                      <td className="p-2.5 text-right">{row.soCauCauTruc}</td>
                      <td className="p-2.5 text-right">{row.diemCauTruc}</td>
                      <td className="p-2.5 text-right font-semibold">
                        {row.chenhLech === 0 ? (
                          <span className="text-emerald-700">Khớp</span>
                        ) : (
                          <span className="text-rose-700">
                            {row.chenhLech > 0 ? `+${row.chenhLech}` : row.chenhLech}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 font-bold text-slate-900 tabular-nums">
                    <td className="p-2.5">Tổng cộng</td>
                    <td className="p-2.5 text-right">{validationResult.tongCauMaTran}</td>
                    <td className="p-2.5 text-right">{validationResult.tongCauCauTruc}</td>
                    <td className="p-2.5 text-right">{validationResult.tongDiemCauTruc}</td>
                    <td className="p-2.5 text-right">
                      {validationResult.hopLe ? 'Đạt' : 'Cần sửa'}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Difficulty percentage breakdown */}
            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 text-xs font-bold text-slate-800">
                Tỉ lệ phần trăm theo {soMucDo} mức độ nhận thức
              </div>
              <div className="p-4 space-y-3.5 bg-white">
                {validationResult.theoMucDo.map((lv) => (
                  <div key={lv.mucDo} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800">{lv.mucDo}</span>
                      <span className="text-slate-600 tabular-nums">
                        <strong>{lv.soCau}</strong> câu ({lv.phanTramCau}%) ·{' '}
                        <strong>{lv.diem}</strong>đ ({lv.phanTramDiem}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-blue-600 transition-all"
                        style={{ width: `${Math.min(100, lv.phanTramCau)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setCurrentStep(3)}
              className="btn-secondary px-4 py-2 text-xs sm:text-sm cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Quay lại sửa ma trận (Bước 3)
            </button>
            <button
              type="button"
              data-testid="step4-next-btn"
              disabled={
                matrixValidationErrors.length > 0 ||
                !validationResult.hopLe ||
                validationResult.tongCauMaTran <= 0
              }
              onClick={() => setCurrentStep(5)}
              className="btn-primary px-5 py-2.5 text-xs sm:text-sm cursor-pointer"
            >
              Tạo đề (Sang Bước 5)
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      {/* ==================== STEP 5: GENERATE QUESTIONS ==================== */}
      {currentStep === 5 && (
        <section className="space-y-4" data-testid="matrix-step-5">
          <div className="surface-card p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Bước 5. Soạn đề mới từ tài liệu và ma trận
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Mỗi câu được gắn mã ô ma trận và nguồn (trang/đoạn). Không chép nguyên văn câu hỏi từ tài liệu gốc.
                </p>
              </div>
              <span className="text-xs font-semibold text-blue-800 bg-blue-50 border border-blue-200 rounded-lg px-2.5 py-1 tabular-nums">
                Kế hoạch: {validationResult.tongCauMaTran} câu
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
                <p className="text-xs font-bold text-slate-800">Chế độ bám tài liệu khi soạn</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setCheDoBamTaiLieu('chi_bam_tai_lieu')}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                      cheDoBamTaiLieu === 'chi_bam_tai_lieu'
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    Chỉ bám tài liệu
                  </button>
                  <button
                    type="button"
                    onClick={() => setCheDoBamTaiLieu('duoc_mo_rong')}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                      cheDoBamTaiLieu === 'duoc_mo_rong'
                        ? 'border-amber-600 bg-amber-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    Được mở rộng (gắn cờ vàng câu ngoài)
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tuDongGanHinh}
                    onChange={(e) => setTuDongGanHinh(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                  />
                  <span>Tự động gắn hình minh họa (Kho mẫu / TikZ)</span>
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  {isGeneratingQuestions ? (
                    <button
                      type="button"
                      data-testid="step5-stop-btn"
                      onClick={handleStopGeneratingQuestions}
                      className="btn-danger-ghost px-4 py-2 text-xs sm:text-sm cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                      Dừng
                    </button>
                  ) : questions.length > 0 && remainingQuestionCount > 0 ? (
                    <>
                      <button
                        type="button"
                        data-testid="step5-resume-btn"
                        disabled={
                          matrixValidationErrors.length > 0 || !validationResult.hopLe
                        }
                        onClick={() =>
                          void handleGenerateQuestionsFromMatrix(undefined, true)
                        }
                        className="btn-primary px-4 py-2.5 text-xs sm:text-sm cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4" aria-hidden="true" />
                        Soạn tiếp ({remainingQuestionCount} câu)
                      </button>
                      <button
                        type="button"
                        data-testid="step5-generate-btn"
                        disabled={
                          matrixValidationErrors.length > 0 || !validationResult.hopLe
                        }
                        onClick={() =>
                          void handleGenerateQuestionsFromMatrix(undefined, false)
                        }
                        className="btn-secondary px-3.5 py-2.5 text-xs sm:text-sm cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                        Soạn lại toàn bộ
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      data-testid="step5-generate-btn"
                      disabled={
                        matrixValidationErrors.length > 0 || !validationResult.hopLe
                      }
                      onClick={() =>
                        void handleGenerateQuestionsFromMatrix(undefined, false)
                      }
                      className="btn-primary px-4 py-2.5 text-xs sm:text-sm cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4" aria-hidden="true" />
                      Tạo đề từ ma trận
                    </button>
                  )}
                </div>
              </div>
              {isGeneratingQuestions && (
                <div
                  role="status"
                  data-testid="step5-progress-banner"
                  className="md:col-span-2 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-3 text-xs text-blue-900 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 font-semibold">
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-blue-600" aria-hidden="true" />
                      {generationProgress?.message ||
                        'Đang soạn đề theo từng lô nhỏ để đảm bảo ổn định kết nối...'}
                    </span>
                    <span className="tabular-nums font-bold text-blue-800">
                      {generationProgress?.doneQuestions ?? questions.length}/
                      {generationProgress?.totalQuestions ?? validationResult.tongCauMaTran} câu
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-blue-100">
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all duration-300"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round(
                            ((generationProgress?.doneQuestions ?? questions.length) /
                              Math.max(
                                1,
                                generationProgress?.totalQuestions ??
                                  validationResult.tongCauMaTran,
                              )) *
                              100,
                          ),
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={() => setCurrentStep(4)}
                className="btn-secondary px-4 py-2 text-xs sm:text-sm cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                Bước 4
              </button>
              <button
                type="button"
                data-testid="step5-next-btn"
                onClick={() => setCurrentStep(6)}
                className="btn-primary px-5 py-2.5 text-xs sm:text-sm cursor-pointer"
              >
                Sang Bước 6 (Kiểm soát phạm vi)
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {questions.length > 0 && (
            <div className="space-y-4">
              {questions.map((q, idx) => (
                <QuestionCard
                  key={q.id}
                  cauHoi={q}
                  index={idx}
                  monHienTai={monHienTai}
                  extraTemplates={extraTemplates}
                  verificationSettings={verificationSettings}
                  onSave={onUpdateQuestion}
                  onDelete={onDeleteQuestion}
                  onSaveTemplateToBank={onSaveTemplateToBank}
                  doiCau={doiCauTaiLieu}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* ==================== STEP 6: SCOPE MODE & YELLOW FLAGS ==================== */}
      {currentStep === 6 && (
        <section className="space-y-4" data-testid="matrix-step-6">
          <div className="surface-card p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Bước 6. Chế độ bám tài liệu &amp; rà soát cờ vàng
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Chuyển đổi giữa hai chế độ &ldquo;Chỉ bám tài liệu&rdquo; và &ldquo;Được mở rộng&rdquo;. Câu dùng kiến thức ngoài tài liệu được gắn cờ vàng để giáo viên xử lý.
                </p>
              </div>
              <button
                type="button"
                disabled={isGeneratingQuestions}
                onClick={() => void handleGenerateQuestionsFromMatrix()}
                className="btn-tint-blue px-3.5 py-2 text-xs cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                Soạn lại toàn bộ theo chế độ đang chọn
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <button
                type="button"
                data-testid="mode-strict-btn"
                onClick={() => setCheDoBamTaiLieu('chi_bam_tai_lieu')}
                className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                  cheDoBamTaiLieu === 'chi_bam_tai_lieu'
                    ? 'border-blue-600 bg-blue-50/70'
                    : 'border-slate-200 bg-white hover:border-blue-300'
                }`}
              >
                <p className="text-sm font-bold text-slate-900">Chỉ bám tài liệu</p>
                <p className="text-xs text-slate-600 mt-1">
                  Chỉ dùng công thức, khái niệm và dạng bài có trong các nguồn tài liệu đã tải lên.
                </p>
              </button>

              <button
                type="button"
                data-testid="mode-extended-btn"
                onClick={() => setCheDoBamTaiLieu('duoc_mo_rong')}
                className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                  cheDoBamTaiLieu === 'duoc_mo_rong'
                    ? 'border-amber-500 bg-amber-50/70'
                    : 'border-slate-200 bg-white hover:border-amber-300'
                }`}
              >
                <p className="text-sm font-bold text-slate-900">
                  Được mở rộng (tự gắn cờ vàng)
                </p>
                <p className="text-xs text-slate-600 mt-1">
                  Cho phép mở rộng kiến thức ngoài tài liệu cho câu nâng cao; mọi câu ngoài tài liệu được gắn cờ vàng cảnh báo.
                </p>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap gap-2 text-xs">
                {(
                  [
                    { id: 'tat_ca', label: `Tất cả (${questions.length})` },
                    {
                      id: 'bam_tai_lieu',
                      label: `Bám tài liệu (${questions.length - outsideDocQuestions.length})`,
                    },
                    {
                      id: 'ngoai_tai_lieu',
                      label: `Cờ vàng ngoài tài liệu (${outsideDocQuestions.length})`,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterStep6(tab.id)}
                    className={`rounded-lg border px-3 py-1.5 font-semibold cursor-pointer ${
                      filterStep6 === tab.id
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCurrentStep(5)}
                  className="btn-secondary px-4 py-2 text-xs cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  Bước 5
                </button>
                <button
                  type="button"
                  data-testid="step6-next-btn"
                  onClick={() => setCurrentStep(7)}
                  className="btn-primary px-5 py-2 text-xs sm:text-sm cursor-pointer"
                >
                  Sang Bước 7 (Xuất tài liệu)
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          {filteredQuestionsStep6.length === 0 ? (
            <div className="surface-card p-6 text-center text-sm text-slate-600">
              Không có câu hỏi nào trong bộ lọc này.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredQuestionsStep6.map((q) => {
                const origIdx = questions.findIndex((x) => x.id === q.id);
                return (
                  <div key={q.id} className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-800">
                          Câu {origIdx + 1}
                        </span>
                        {q.ngoaiTaiLieu ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-100 px-2 py-0.5 font-semibold text-amber-900">
                            <Flag className="w-3 h-3 text-amber-700" aria-hidden="true" />
                            Cờ vàng: Ngoài tài liệu
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-800">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" aria-hidden="true" />
                            Bám sát tài liệu
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQuestion({
                              ...q,
                              ngoaiTaiLieu: !q.ngoaiTaiLieu,
                            })
                          }
                          className="btn-secondary px-2.5 py-1 text-[11px] cursor-pointer"
                        >
                          {q.ngoaiTaiLieu ? 'Gỡ cờ vàng' : 'Gắn cờ vàng'}
                        </button>
                        <button
                          type="button"
                          disabled={regeneratingId === q.id}
                          onClick={() => void handleRegenerateSingleStrict(q)}
                          className="btn-tint-blue px-2.5 py-1 text-[11px] cursor-pointer"
                        >
                          {regeneratingId === q.id ? (
                            <>
                              <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                              Đang soạn lại...
                            </>
                          ) : (
                            <>
                              <RefreshCw className="w-3 h-3" aria-hidden="true" />
                              Soạn lại chỉ bám tài liệu
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <QuestionCard
                      cauHoi={q}
                      index={origIdx >= 0 ? origIdx : 0}
                      monHienTai={monHienTai}
                      extraTemplates={extraTemplates}
                      verificationSettings={verificationSettings}
                      onSave={onUpdateQuestion}
                      onDelete={onDeleteQuestion}
                      onSaveTemplateToBank={onSaveTemplateToBank}
                      doiCau={doiCauTaiLieu}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ==================== STEP 7: EXPORT & FLOW BRIDGE ==================== */}
      {currentStep === 7 && (
        <section className="space-y-4" data-testid="matrix-step-7">
          {questions.length > 0 && (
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
          )}

          {questions.length > 0 && (
            <ExamLintPanel
              cauHoi={questions}
              panelId="step7-exam-lint-panel"
              onSua={(_id, cauMoi) => onUpdateQuestion(cauMoi)}
              onSuaTatCa={(ds) => onApplyQuestions(ds)}
            />
          )}

          <div className="surface-card p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Bước 7. Xuất Đề kiểm tra, Đáp án, Ma trận &amp; Bảng đặc tả
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Xem trước 4 tài liệu hoàn chỉnh, tải xuống Word (.doc) hoặc CSV, hoặc chuyển tiếp sang luồng Kiểm định, Trộn mã đề và Xuất LaTeX.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {questions.length > 0 && lintSummary.loi === 0 && lintSummary.canhBao > 0 && (
                  <span className="text-xs font-medium text-amber-800 whitespace-nowrap tabular-nums">
                    Còn {lintSummary.canhBao} cảnh báo
                  </span>
                )}
                <PrintPreflightPopover
                  cauHoi={questions}
                  extraTemplates={extraTemplates}
                />
                <button
                  type="button"
                  data-testid="step7-open-dossier-btn"
                  disabled={questions.length === 0 || isRunningQualityGate}
                  onClick={() => setDossierOpen(true)}
                  className="btn-secondary px-3.5 py-2 text-xs cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-brand" aria-hidden="true" />
                  Xuất hồ sơ đề (CV 7991)
                </button>
                <button
                  type="button"
                  data-testid="step7-download-word-btn"
                  disabled={!effectiveQualityReport.datChuanXuat || isRunningQualityGate}
                  onClick={() => {
                    if (!effectiveQualityReport.datChuanXuat) return;
                    runExportWithLintGuard((ds) => handleDownloadWordBundle(ds));
                  }}
                  className="btn-primary px-4 py-2 text-xs cursor-pointer"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  Tải bộ Word (.doc) đủ 4 phần
                </button>
                <button
                  type="button"
                  data-testid="step7-download-csv-btn"
                  disabled={!effectiveQualityReport.datChuanXuat || isRunningQualityGate}
                  onClick={() => {
                    if (!effectiveQualityReport.datChuanXuat) return;
                    if (onConfirmYellowExport) {
                      onConfirmYellowExport(handleDownloadSpecCSV);
                    } else {
                      handleDownloadSpecCSV();
                    }
                  }}
                  className="btn-secondary px-3.5 py-2 text-xs cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                  Tải Bảng đặc tả (.csv)
                </button>
                <button
                  type="button"
                  data-testid="step7-download-tex-btn"
                  disabled={!effectiveQualityReport.datChuanXuat || isRunningQualityGate || questions.length === 0}
                  onClick={() => {
                    if (!effectiveQualityReport.datChuanXuat || questions.length === 0) return;
                    runExportWithLintGuard((ds) => {
                      const tex = xuatDanhSachCauHoiTexHoanChinh(
                        ds,
                        exportTitle,
                        extraTemplates,
                        effectiveStylePrefs.mode === 'solution',
                        effectiveStylePrefs.includeLessonLabels,
                        effectiveStylePrefs,
                        phanCauTruc,
                      );
                      taiXuongFileTex(
                        tex,
                        `de-thi-${effectiveStylePrefs.theme}-${effectiveStylePrefs.mode}.tex`,
                      );
                    });
                  }}
                  className="btn-secondary px-3.5 py-2 text-xs cursor-pointer"
                >
                  <FileCode2 className="w-4 h-4 text-blue-600" aria-hidden="true" />
                  Tải .tex
                </button>
                <ExamDossierModal
                  open={dossierOpen}
                  onClose={() => setDossierOpen(false)}
                  cauHoi={questions}
                  mon={monHienTai}
                  lop={lopHienTai}
                  phanCauTruc={phanCauTruc}
                  soMucDo={soMucDo}
                  chuDeList={topics}
                  rows={syncedMatrixRows}
                />
                <button
                  type="button"
                  data-testid="step7-open-overleaf-btn"
                  disabled={!effectiveQualityReport.datChuanXuat || isRunningQualityGate || questions.length === 0}
                  onClick={() => {
                    if (!effectiveQualityReport.datChuanXuat || questions.length === 0) return;
                    runExportWithLintGuard((ds) => {
                      const tex = xuatDanhSachCauHoiTexHoanChinh(
                        ds,
                        exportTitle,
                        extraTemplates,
                        effectiveStylePrefs.mode === 'solution',
                        effectiveStylePrefs.includeLessonLabels,
                        effectiveStylePrefs,
                        phanCauTruc,
                      );
                      moDuAnTrongOverleaf([{ name: 'main.tex', content: tex }]);
                    });
                  }}
                  className="btn-overleaf px-3.5 py-2 text-xs cursor-pointer"
                >
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                  Mở Overleaf
                </button>
              </div>
            </div>

            <ExamStylePanel
              prefs={effectiveStylePrefs}
              onChange={handleChangeStylePrefs}
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
              <div className="lg:col-span-6">
                <label
                  htmlFor="step7-export-title"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Tiêu đề đề kiểm tra
                </label>
                <input
                  id="step7-export-title"
                  type="text"
                  value={exportTitle}
                  onChange={(e) => setExportTitle(e.target.value)}
                  className="control-input w-full px-3 py-2 text-sm font-medium"
                />
              </div>

              <div className="lg:col-span-6 flex flex-wrap lg:justify-end gap-2">
                <button
                  type="button"
                  data-testid="step7-go-verify-btn"
                  onClick={onOpenVerifyTab}
                  className="btn-tint-blue px-3.5 py-2 text-xs cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  Kiểm định &amp; Xuất LaTeX
                </button>
                <button
                  type="button"
                  data-testid="step7-go-shuffle-btn"
                  onClick={() => onOpenShuffleTab(maMauCauTruc, phanCauTruc)}
                  className="btn-tint-emerald px-3.5 py-2 text-xs cursor-pointer"
                >
                  <Shuffle className="w-4 h-4" aria-hidden="true" />
                  Trộn mã đề &amp; Xuất LaTeX nhiều mã
                </button>
              </div>
            </div>

            {/* 4 document tabs */}
            <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
              {(
                [
                  { id: 'de_thi', label: '1. Đề kiểm tra', icon: FileText },
                  { id: 'dap_an', label: '2. Đáp án & Lời giải', icon: ClipboardCheck },
                  { id: 'ma_tran', label: '3. Ma trận đề thi', icon: Layers },
                  { id: 'bang_dac_ta', label: '4. Bảng đặc tả điền sẵn', icon: Table2 },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-testid={`step7-tab-${tab.id}`}
                    onClick={() => setExportTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      exportTab === tab.id
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tab content */}
          <div className="surface-card p-5 sm:p-6">
            {exportTab === 'de_thi' && (
              <div className="space-y-5">
                <div className="text-center border-b border-slate-200 pb-4">
                  <h3 className="text-base sm:text-lg font-bold text-slate-900">
                    {exportTitle}
                  </h3>
                  <p className="text-xs text-slate-600 mt-1 tabular-nums">
                    Môn: {monHienTai} · Khối: {lopHienTai} · Tổng câu: {questions.length} · Tổng điểm: {validationResult.tongDiemCauTruc}
                  </p>
                </div>

                {orderedQuestionsForPreview.length === 0 ? (
                  <p className="text-sm text-slate-600 text-center py-6">
                    Chưa có câu hỏi nào. Hãy quay lại Bước 5 để soạn đề.
                  </p>
                ) : (
                  orderedQuestionsForPreview.map((group) => (
                    <div key={group.dang} className="space-y-3">
                      <h4 className="text-sm font-bold text-blue-800 border-b border-blue-100 pb-1">
                        {NHAN_DANG_CAU_HO[group.dang]} ({group.diemPhan} điểm)
                      </h4>
                      <div className="space-y-3">
                        {group.items.map(({ q, thuTu }) => (
                          <div
                            key={q.id}
                            className="rounded-xl border border-slate-200 bg-slate-50/40 p-3.5 space-y-2 text-sm"
                          >
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                              <strong className="text-slate-900">Câu {thuTu}</strong>
                              <span>({q.mucDo})</span>
                              {q.maOMaTran && (
                                <span className="font-mono text-indigo-700">
                                  [{q.maOMaTran}]
                                </span>
                              )}
                              {q.ngoaiTaiLieu && (
                                <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-900">
                                  <Flag className="w-3 h-3" aria-hidden="true" />
                                  Ngoài tài liệu
                                </span>
                              )}
                            </div>
                            <div className="text-slate-900">
                              <MathText text={q.noiDung} />
                            </div>
                            {q.dang === 'nhieu_lua_chon' && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs pt-1">
                                {q.phuongAn.map((pa, i) => (
                                  <div key={i} className="text-slate-800">
                                    <strong>{['A', 'B', 'C', 'D'][i]}.</strong>{' '}
                                    <MathText text={pa} />
                                  </div>
                                ))}
                              </div>
                            )}
                            {q.dang === 'dung_sai' && (
                              <div className="space-y-1 text-xs pt-1 text-slate-800">
                                {q.phuongAn.map((pa, i) => (
                                  <div key={i}>
                                    <MathText text={pa} />
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {exportTab === 'dap_an' && (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-left text-slate-700">
                      <th className="p-2.5 border border-slate-200 w-16">Câu</th>
                      <th className="p-2.5 border border-slate-200 w-28">Mã ô</th>
                      <th className="p-2.5 border border-slate-200 w-36">Đáp án</th>
                      <th className="p-2.5 border border-slate-200">Lời giải chi tiết</th>
                      <th className="p-2.5 border border-slate-200 w-44">Nguồn tài liệu</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orderedQuestionsForPreview.flatMap((g) =>
                      g.items.map(({ q, thuTu }) => (
                        <tr key={q.id} className="align-top bg-white">
                          <td className="p-2.5 border border-slate-200 font-bold">
                            Câu {thuTu}
                          </td>
                          <td className="p-2.5 border border-slate-200 font-mono text-indigo-700">
                            {q.maOMaTran || '—'}
                          </td>
                          <td className="p-2.5 border border-slate-200 font-semibold text-emerald-800">
                            <MathText text={q.dapAn} />
                          </td>
                          <td className="p-2.5 border border-slate-200 text-slate-800">
                            <MathText text={q.loiGiai || '—'} />
                          </td>
                          <td className="p-2.5 border border-slate-200 text-slate-600">
                            {q.nguonTaiLieu || '—'}
                          </td>
                        </tr>
                      )),
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {exportTab === 'ma_tran' && (
              <div className="space-y-4">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-100 text-left text-slate-700">
                        <th className="p-2.5 border border-slate-200">Mã CĐ</th>
                        <th className="p-2.5 border border-slate-200">Chủ đề</th>
                        {activeLevels.map((lv) => (
                          <th key={lv} className="p-2.5 border border-slate-200">
                            {lv}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {syncedMatrixRows.map((r) => (
                        <tr key={r.chuDeId} className="bg-white">
                          <td className="p-2.5 border border-slate-200 font-mono font-bold">
                            {r.maChuDe}
                          </td>
                          <td className="p-2.5 border border-slate-200 font-semibold">
                            {r.tenChuDe}
                          </td>
                          {activeLevels.map((lv) => {
                            const cell = r.oTheoMucDo[lv];
                            const summary = DANH_SACH_DANG_CAU_HO.filter(
                              (d) => (cell?.[d] || 0) > 0,
                            )
                              .map((d) => `${cell[d]} ${MA_DANG_NGAN[d]}`)
                              .join(', ');
                            return (
                              <td key={lv} className="p-2.5 border border-slate-200 tabular-nums">
                                {summary || '0'}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-slate-600 tabular-nums">
                  Tỉ lệ mức độ:{' '}
                  {validationResult.theoMucDo
                    .map((m) => `${m.mucDo}: ${m.soCau} câu (${m.phanTramCau}% · ${m.phanTramDiem}% điểm)`)
                    .join(' · ')}
                </p>
              </div>
            )}

            {exportTab === 'bang_dac_ta' && (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[920px] text-xs border-collapse" data-testid="spec-table-preview">
                  <thead>
                    <tr className="bg-slate-100 text-left text-slate-700">
                      <th className="p-2.5 border border-slate-200">TT</th>
                      <th className="p-2.5 border border-slate-200">Mã ô</th>
                      <th className="p-2.5 border border-slate-200">Chủ đề</th>
                      <th className="p-2.5 border border-slate-200">Yêu cầu cần đạt</th>
                      <th className="p-2.5 border border-slate-200">Mức độ</th>
                      <th className="p-2.5 border border-slate-200">Dạng</th>
                      <th className="p-2.5 border border-slate-200">Vị trí câu</th>
                      <th className="p-2.5 border border-slate-200">Điểm</th>
                      <th className="p-2.5 border border-slate-200">Nguồn &amp; phạm vi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bangDacTa.map((row) => (
                      <tr key={row.thuTu} className="align-top bg-white">
                        <td className="p-2.5 border border-slate-200 tabular-nums">{row.thuTu}</td>
                        <td className="p-2.5 border border-slate-200 font-mono font-bold text-indigo-700">
                          {row.maOMaTran}
                        </td>
                        <td className="p-2.5 border border-slate-200 font-semibold">
                          {row.tenChuDe}
                        </td>
                        <td className="p-2.5 border border-slate-200 text-slate-700">
                          {row.yeuCauCanDat || '—'}
                        </td>
                        <td className="p-2.5 border border-slate-200">{row.mucDo}</td>
                        <td className="p-2.5 border border-slate-200">
                          {NHAN_DANG_CAU_HO[row.dang]}
                        </td>
                        <td className="p-2.5 border border-slate-200 font-semibold text-blue-800">
                          {row.viTriCauHoi}
                        </td>
                        <td className="p-2.5 border border-slate-200 tabular-nums">
                          {row.diemToiDa}
                        </td>
                        <td className="p-2.5 border border-slate-200">
                          <div className="space-y-1">
                            <p>{row.nguonTaiLieu}</p>
                            {row.ngoaiTaiLieu && (
                              <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-900">
                                <Flag className="w-3 h-3" aria-hidden="true" />
                                Có câu ngoài tài liệu
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setCurrentStep(6)}
                className="btn-secondary px-4 py-2 text-xs sm:text-sm cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                Quay lại Bước 6
              </button>
              <span className="text-xs text-slate-500">
                Bước 7 hoàn tất · Dùng nút &ldquo;Trộn mã đề &amp; Xuất LaTeX&rdquo; ở trên để tạo nhiều mã đề
              </span>
            </div>
          </div>
        </section>
      )}

      <LintExportConfirmModal
        open={pendingLintExport !== null}
        errorCount={pendingLintExport?.errorCount ?? 0}
        onCancel={() => setPendingLintExport(null)}
        onViewErrors={() => {
          setPendingLintExport(null);
          document
            .getElementById('step7-exam-lint-panel')
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }}
        onFixAndExport={() => {
          const pending = pendingLintExport;
          setPendingLintExport(null);
          if (!pending) return;
          const fixedList = questions.map((q) => tuSuaCauHoiAnToan(q).cau);
          onApplyQuestions(fixedList);
          const run = () => pending.action(fixedList);
          if (onConfirmYellowExport) {
            onConfirmYellowExport(run);
          } else {
            run();
          }
        }}
        onExportAnyway={() => {
          const pending = pendingLintExport;
          setPendingLintExport(null);
          if (!pending) return;
          const run = () => pending.action(questions);
          if (onConfirmYellowExport) {
            onConfirmYellowExport(run);
          } else {
            run();
          }
        }}
      />
      <WizardNavBar
        buoc={currentStep}
        tongBuoc={STEPS.length}
        tenBuocTruoc={tenBuoc(currentStep - 1)}
        tenBuocSau={tenBuoc(currentStep + 1)}
        onQuayLai={() => currentStep > 1 && setCurrentStep((currentStep - 1) as StepNumber)}
        onTiepTheo={handleNavTiepTheo}
        tiepTheoTat={!kiemTraBuocTiep.ok}
        lyDoChuaTiep={!kiemTraBuocTiep.ok && currentStep < 7 ? kiemTraBuocTiep.lyDo : undefined}
        tamDung={{
          kha: dangChayBatKy,
          dangChay: dangChayBatKy,
          daTamDung: daTamDungBatKy,
          trangThai: trangThaiNav,
          lyDoTat: 'Chưa có tác vụ nào đang chạy (phân tích tài liệu hoặc soạn đề) để tạm dừng.',
          onTamDung: handleNavTamDung,
          onTiepTuc: handleNavTiepTuc,
        }}
      />
    </div>
  );
}
