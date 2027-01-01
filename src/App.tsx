import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  BarChart3,
  BookOpen,
  ClipboardCheck,
  Download,
  ExternalLink,
  FileCheck2,
  FileCode2,
  Cloud,
  FilePenLine,
  FileText,
  FileUp,
  Library,
  Shapes,
  Shuffle,
  Sigma,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { AppShell } from './components/layout/AppShell.tsx';
import { Sidebar, type NhomSidebar } from './components/layout/Sidebar.tsx';
import { ConfigPanel } from './components/ConfigPanel.tsx';
import { DiagramBankView } from './components/DiagramBankView.tsx';
import type { SaveToBankPayload } from './components/DiagramPreview.tsx';
import { DocumentMatrixView } from './components/DocumentMatrixView.tsx';
import {
  ExamAnalysisView,
  type ExamMatrixSnapshot,
} from './components/ExamAnalysisView.tsx';
import { ExamShufflerView } from './components/ExamShufflerView.tsx';
import {
  ExamLintPanel,
  kiemLoiDanhSachCauHoi,
  tuSuaCauHoiAnToan,
} from './components/ExamLintPanel.tsx';
import { ExportConfirmModal } from './components/ExportConfirmModal.tsx';
import { GradingStatsView } from './components/GradingStatsView.tsx';
import { LintExportConfirmModal } from './components/LintExportConfirmModal.tsx';
import { NhapDeCoSanView } from './components/NhapDeCoSanView.tsx';
import { sinhCauMoiMacDinh } from './utils/swapQuestionClient.ts';
import { taoNhomChuDeMacDinh } from './utils/swapQuestion.ts';
import { ExamDossierModal } from './components/ExamDossierModal.tsx';
import { PrintPreflightPopover } from './components/PrintPreflightPopover.tsx';
import { QualityGatePanel } from './components/QualityGatePanel.tsx';
import { QuestionCard } from './components/QuestionCard.tsx';
import { StyleProfileView } from './components/StyleProfileView.tsx';
import { CloudSaveView } from './components/CloudSaveView.tsx';
import { ActionBar } from './components/ui/ActionBar.tsx';
import { QuotaChip } from './components/ui/QuotaChip.tsx';
import { LuoiBatDau, TheBatDau } from './components/ui/TheBatDau.tsx';
import { CHU_DE_GOI_Y } from './data/curriculum.ts';
import {
  hopNhatVaKiemTraThongSo,
  layTatCaMauHinh,
} from './data/diagramBank.ts';
import {
  BO_CAU_HOI_MAU,
  BO_CAU_HOI_VAT_LI_HINH_TIKZ,
} from './data/sampleQuestions.ts';
import type {
  CauHinhTaoDe,
  CauHoi,
  DangCauHoi,
  MaDeDaTron,
  MaMauCauTrucDe,
  MauHinh,
  MauHinhLuuTru,
  PhanCauTrucDe,
} from './types/exam.ts';
import {
  chuyenMauLuuTruThanhMauHinh,
  docKhoMauTuyChinh,
  ghiKhoMauTuyChinh,
  taoBanGhiLuuKho,
} from './utils/customDiagramBank.ts';
import {
  canBangDapAnTracNghiem,
  taoCauTrucKhopNganHang,
} from './utils/examShuffler.ts';
import {
  moDuAnTrongOverleaf,
  taiXuongFileTex,
  taiXuongZipLaTeX,
  taoBoFileLaTeXChoDanhSach,
  xuatDanhSachCauHoiTexHoanChinh,
} from './utils/latexExporter.ts';
import {
  loadExamStylePrefs,
  saveExamStylePrefs,
  type ExamExportStylePrefs,
} from './utils/examTemplateAdapter.ts';
import { danhGiaCongChatLuongDe } from './utils/qualityGate.ts';
import {
  formatGeminiErrorResponse,
  type GeminiQueueStatus,
} from './utils/geminiQueue.ts';
import {
  chiaCauHinhThanhLo,
  chiaDoiLoTaoDe,
  docTienDoTaoDe,
  luuTienDoTaoDe,
  uocLuongLuotVaCho,
  xoaTienDoTaoDe,
  type LoTaoDe,
  type TienDoTaoDe,
} from './utils/geminiEstimate.ts';
import {
  docHoSoPhongCach,
  luuHoSoPhongCach,
  themCauMauPhongCach,
  xayDungKhoiPhongCachPrompt,
  type HoSoPhongCach,
} from './utils/styleProfile.ts';
import type { PhatHienRedTeam } from './utils/redTeam.ts';
import {
  loadVerificationSettings,
  runAiFigureReview,
  runQualityGateStream,
  saveVerificationSettings,
  type VerificationSettings,
} from './utils/qualityGateClient.ts';
import {
  DANH_SACH_DANG_CAU_HO,
  NHAN_DANG_CAU_HO,
  chuanHoaViTriHinh,
  dongBoHinhVaFigure,
  kiemTraCauHinhTaoDe,
  tongSoCauHoi,
} from './utils/questionSchema.ts';
import { chuanHoaDapAnTracNghiem } from './utils/questionVerification.ts';
import { CATALOG, findLessonById, lessonId as buildLessonId, resolveSelectedLessons } from './utils/curriculumCatalog.ts';
import {
  dangKyVaoKho,
  docKhoNguoiDung,
  ghiKhoNguoiDung,
  goDangKy,
  xuatKho,
  type MauHinhNguoiDung,
  type RegEntry,
} from './utils/customFigure.ts';
import {
  checkQuestionFigure,
  getFigureLibraryCheckTemplates,
} from './utils/figureCheckAdapter.ts';
import {
  REG as FIGURE_LIBRARY_REG,
  forLesson as figureLibraryForLesson,
} from './lib/figureLibrary.js';

type TabKey =
  | 'soan_de'
  | 'tai_lieu'
  | 'nhap_de'
  | 'tron_de'
  | 'cham_diem'
  | 'phan_tich'
  | 'kho_mau_hinh'
  | 'phong_cach'
  | 'luu_mang';

const STORAGE_KEY = 'rade_toan_li_hoa_questions_v1';
const CONFIG_STORAGE_KEY = 'rade_toan_li_hoa_config_v1';

const DEFAULT_CONFIG: CauHinhTaoDe = {
  mon: 'Toán',
  lop: 'Lớp 10',
  chuDe: CHU_DE_GOI_Y['Toán']['Lớp 10'][0],
  soCauTheoDang: {
    nhieu_lua_chon: 2,
    dung_sai: 1,
    tra_loi_ngan: 1,
    tu_luan: 1,
  },
  mucDoDuocChon: ['Nhận biết', 'Thông hiểu', 'Vận dụng'],
  tuDongGanHinh: true,
};

function loadSavedConfig(): CauHinhTaoDe {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<CauHinhTaoDe>;
    return {
      ...DEFAULT_CONFIG,
      ...parsed,
      soCauTheoDang: {
        ...DEFAULT_CONFIG.soCauTheoDang,
        ...(parsed.soCauTheoDang || {}),
      },
      mucDoDuocChon: Array.isArray(parsed.mucDoDuocChon) && parsed.mucDoDuocChon.length > 0
        ? parsed.mucDoDuocChon
        : DEFAULT_CONFIG.mucDoDuocChon,
      selectedLessonIds: Array.isArray(parsed.selectedLessonIds)
        ? parsed.selectedLessonIds
        : [],
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

function loadSavedQuestions(): CauHoi[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.map((q) => dongBoHinhVaFigure(q as CauHoi))
      : [];
  } catch {
    return [];
  }
}

const PHYSICS_LESSON_ID_SET: ReadonlySet<string> = new Set(
  ['10', '11', '12'].flatMap((g) =>
    (CATALOG.grades[g]?.chapters || []).flatMap((ch) =>
      ch.lessons.map((l) => buildLessonId(g, l.no)),
    ),
  ),
);

function loadInitialUserFigures(): MauHinhNguoiDung[] {
  if (typeof localStorage === 'undefined') return [];
  const loaded = docKhoNguoiDung(localStorage, { baiHopLe: PHYSICS_LESSON_ID_SET });
  if (loaded.length > 0) {
    dangKyVaoKho(FIGURE_LIBRARY_REG as unknown as Record<string, RegEntry>, loaded);
  }
  return loaded;
}

function downloadUserFiguresBackup(list: MauHinhNguoiDung[]): void {
  const blob = new Blob([xuatKho(list)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `sao-luu-kho-mau-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('soan_de');
  const [config, setConfig] = useState<CauHinhTaoDe>(loadSavedConfig);
  const [questions, setQuestions] = useState<CauHoi[]>(loadSavedQuestions);
  const [customRecords, setCustomRecords] = useState<MauHinhLuuTru[]>(
    docKhoMauTuyChinh,
  );
  const [mauNguoiDung, setMauNguoiDung] = useState<MauHinhNguoiDung[]>(
    loadInitialUserFigures,
  );
  const [isGenerating, setIsGenerating] = useState(false);
  const [menuMo, setMenuMo] = useState(false);
  const dongMenu = useCallback(() => setMenuMo(false), []);
  const [isRunningQualityGate, setIsRunningQualityGate] = useState(false);
  const [qualityGateError, setQualityGateError] = useState<string | null>(null);
  const [verificationSettings, setVerificationSettings] =
    useState<VerificationSettings>(loadVerificationSettings);
  const [waitSecondsRemaining, setWaitSecondsRemaining] = useState(0);
  const [qualityProgress, setQualityProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [dailyQuotaMessage, setDailyQuotaMessage] = useState<string | null>(null);
  const [pendingExportAction, setPendingExportAction] = useState<(() => void) | null>(null);
  const [pendingLintExport, setPendingLintExport] = useState<{
    action: (ds: CauHoi[]) => void;
    errorCount: number;
  } | null>(null);
  const gateAbortRef = useRef<AbortController | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [includeLessonLabels, setIncludeLessonLabels] = useState(false);
  const [examStylePrefs, setExamStylePrefs] =
    useState<ExamExportStylePrefs>(loadExamStylePrefs);
  const [matrixStructurePreset, setMatrixStructurePreset] = useState<{
    maMauCauTruc: MaMauCauTrucDe;
    phan: Record<DangCauHoi, PhanCauTrucDe>;
  } | null>(null);
  const [shuffledVariants, setShuffledVariants] = useState<MaDeDaTron[]>([]);
  const [matrixSnapshot, setMatrixSnapshot] = useState<ExamMatrixSnapshot | null>(null);
  const [pendingScrollQuestionId, setPendingScrollQuestionId] = useState<string | null>(null);
  const [queueStatus, setQueueStatus] = useState<GeminiQueueStatus | null>(null);
  const [pendingGenProgress, setPendingGenProgress] = useState<TienDoTaoDe | null>(
    docTienDoTaoDe,
  );
  const [genBatchNotice, setGenBatchNotice] = useState<string | null>(null);
  const [styleProfile, setStyleProfile] = useState<HoSoPhongCach>(docHoSoPhongCach);
  const [styleNotice, setStyleNotice] = useState<string | null>(null);
  const [dossierOpen, setDossierOpen] = useState(false);
  const [redTeamFindings, setRedTeamFindings] = useState<PhatHienRedTeam[]>([]);
  const [hasRunRedTeam, setHasRunRedTeam] = useState(false);
  const [isRunningRedTeam, setIsRunningRedTeam] = useState(false);
  const [redTeamError, setRedTeamError] = useState<string | null>(null);

  useEffect(() => {
    luuHoSoPhongCach(styleProfile);
  }, [styleProfile]);

  const selectedLessonsForAnalysis = useMemo(
    () =>
      resolveSelectedLessons(config.selectedLessonIds, config.mon, config.lop).map((item) => ({
        id: item.id,
        title: item.shortLabel || item.displayLabel,
      })),
    [config.lop, config.mon, config.selectedLessonIds],
  );

  const canShowAnalysisTab = questions.length > 0 || shuffledVariants.length > 0;
  const canShowGradingTab = shuffledVariants.length > 0;

  useEffect(() => {
    if (!pendingScrollQuestionId || activeTab !== 'soan_de') return;
    const targetId = pendingScrollQuestionId;
    const timer = window.setTimeout(() => {
      const el = document.querySelector(`[data-testid="question-card-${CSS.escape(targetId)}"]`);
      if (el instanceof HTMLElement) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.add('ring-2', 'ring-blue-500', 'ring-offset-2');
        window.setTimeout(() => {
          el.classList.remove('ring-2', 'ring-blue-500', 'ring-offset-2');
        }, 2000);
      }
      setPendingScrollQuestionId(null);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [activeTab, pendingScrollQuestionId]);

  const handleGoToQuestionFromAnalysis = useCallback((cauId: string) => {
    setActiveTab('soan_de');
    setPendingScrollQuestionId(cauId);
  }, []);

  const handleStartRemedialCompose = useCallback(
    (payload: {
      lessonIds: string[];
      lessonTitles: string[];
      totalQuestions: number;
      byLesson: Array<{ lessonId: string; lessonTitle: string; tiLeDung: number; soCau: number }>;
    }) => {
      const total = Math.max(1, Math.floor(payload.totalQuestions));
      // Giữ tỉ lệ gần giống cấu trúc đề hiện tại nhưng luôn đảm bảo tổng đúng bằng số câu ôn bù
      const summary = payload.byLesson
        .map((b) => `${b.lessonTitle} (${b.soCau} câu)`)
        .join(', ');
      setConfig((prev) => {
        const mc = Math.max(1, Math.round(total * 0.6));
        const tf = total >= 4 ? Math.max(0, Math.round(total * 0.2)) : 0;
        const short = Math.max(0, total - mc - tf);
        return {
          ...prev,
          selectedLessonIds: payload.lessonIds,
          chuDe: `Đề ôn bù: ${summary}`,
          soCauTheoDang: {
            nhieu_lua_chon: mc,
            dung_sai: tf,
            tra_loi_ngan: short,
            tu_luan: 0,
          },
          mucDoDuocChon: ['Nhận biết', 'Thông hiểu'],
        };
      });
      setActiveTab('soan_de');
    },
    [],
  );

  const handleChangeThoiGianMeta = useCallback((minutes: number) => {
    setExamStylePrefs((prev) => ({
      ...prev,
      meta: {
        ...prev.meta,
        thoiGian: `Thời gian làm bài: ${minutes} phút, không kể thời gian phát đề`,
      },
    }));
  }, []);

  const customTemplates = useMemo(
    () => customRecords.map(chuyenMauLuuTruThanhMauHinh),
    [customRecords],
  );

  const qualityReport = useMemo(
    () => danhGiaCongChatLuongDe(questions, customTemplates),
    [questions, customTemplates],
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(questions));
    } catch {
      // Ignore storage quota errors
    }
  }, [questions]);

  useEffect(() => {
    try {
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Ignore storage quota errors
    }
  }, [config]);

  useEffect(() => {
    ghiKhoMauTuyChinh(customRecords);
  }, [customRecords]);

  useEffect(() => {
    saveExamStylePrefs(examStylePrefs);
  }, [examStylePrefs]);

  useEffect(() => {
    if (waitSecondsRemaining <= 0) return;
    const timer = window.setTimeout(() => {
      setWaitSecondsRemaining((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [waitSecondsRemaining]);

  useEffect(() => {
    return () => {
      gateAbortRef.current?.abort();
    };
  }, []);

  const handleChangeVerificationSettings = useCallback(
    (next: VerificationSettings) => {
      setVerificationSettings(next);
      saveVerificationSettings(next);
    },
    [],
  );

  const countsByType = useMemo(() => {
    const map: Record<string, number> = {
      nhieu_lua_chon: 0,
      dung_sai: 0,
      tra_loi_ngan: 0,
      tu_luan: 0,
    };
    for (const q of questions) {
      map[q.dang] = (map[q.dang] || 0) + 1;
    }
    return map;
  }, [questions]);

  const handleLoadSample = () => {
    setErrorMsg(null);
    setQuestions(
      BO_CAU_HOI_MAU.map((q) =>
        dongBoHinhVaFigure(JSON.parse(JSON.stringify(q)) as CauHoi),
      ),
    );
    setActiveTab('soan_de');
  };

  const handleLoadPhysicsSample = () => {
    setErrorMsg(null);
    setConfig((prev) => ({
      ...prev,
      mon: 'Vật lí',
      lop: 'Lớp 10',
      chuDe: CHU_DE_GOI_Y['Vật lí']['Lớp 10'][0],
    }));
    setQuestions(
      BO_CAU_HOI_VAT_LI_HINH_TIKZ.map((q) =>
        dongBoHinhVaFigure(JSON.parse(JSON.stringify(q)) as CauHoi),
      ),
    );
    setActiveTab('soan_de');
  };

  const handleClearAll = () => {
    setQuestions([]);
    setErrorMsg(null);
  };

  const handleAttachFigureToQuestion = useCallback(
    (
      questionId: string,
      payload: {
        maMau: string;
        thongSo: Record<string, unknown>;
        placement: 'right' | 'below';
      },
    ) => {
      setQuestions((prev) =>
        prev.map((q) => {
          if (q.id !== questionId) return q;
          const checkedParams = hopNhatVaKiemTraThongSo(
            payload.maMau,
            payload.thongSo,
            customTemplates,
          );
          const updated = dongBoHinhVaFigure({
            ...q,
            hinh: {
              maMau: payload.maMau,
              thongSo: checkedParams.thongSo,
              placement: chuanHoaViTriHinh(payload.placement, payload.maMau),
              canDuyet: false,
            },
            figureRejected: undefined,
            kiemDinh: null,
            chatLuong: null,
          });
          const lessonInfo = updated.lessonId
            ? findLessonById(updated.lessonId, 'Vật lí')
            : null;
          const lessonTags = updated.lessonId
            ? figureLibraryForLesson(updated.lessonId)
            : lessonInfo?.lesson.tags;
          const figCheck = checkQuestionFigure(
            updated,
            lessonTags && lessonTags.length > 0 ? lessonTags : undefined,
            customTemplates,
            lessonInfo ? getFigureLibraryCheckTemplates() : undefined,
          );
          return {
            ...updated,
            figureCheck: figCheck,
            needsReview: figCheck.status === 'error',
          };
        }),
      );
    },
    [customTemplates],
  );

  const runBatchedGenerate = async (
    baseConfig: CauHinhTaoDe,
    batches: LoTaoDe[],
    existingCount: number,
    tongLo: number,
    loDaXongBanDau: number,
  ) => {
    if (batches.length === 0) return;
    setErrorMsg(null);
    setGenBatchNotice(null);
    setIsGenerating(true);

    const activeTypes = DANH_SACH_DANG_CAU_HO.filter(
      (d) => (baseConfig.soCauTheoDang[d] || 0) > 0,
    );
    const phongCach = xayDungKhoiPhongCachPrompt(
      styleProfile,
      baseConfig.mon,
      activeTypes,
    );

    let collected: CauHoi[] = existingCount > 0 ? [...questions] : [];
    let completed = loDaXongBanDau;
    // Tổng số lô có thể tăng lên nếu máy chủ quá giờ và app tự chia đôi một lô.
    let tongLoHienTai = tongLo;
    const remaining = [...batches];

    try {
      while (remaining.length > 0) {
        const batch = remaining[0];
        if (tongLoHienTai > 1) {
          setGenBatchNotice(`Đang tạo lô ${completed + 1}/${tongLoHienTai} (${batch.tongCau} câu)…`);
        }

        const res = await fetch('/api/generate-questions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...baseConfig,
            soCauTheoDang: batch.soCauTheoDang,
            mauTuyChinh: customRecords,
            mauNguoiDung,
            phongCach,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          // Máy chủ quá giờ (Vercel cắt sau 300 giây): tự chia đôi lô rồi thử lại, không bắt người dùng làm lại từ đầu.
          const hetGio = res.status === 504 || data?.code === 'het_gio_may_chu';
          const haiNua = hetGio ? chiaDoiLoTaoDe(batch) : null;
          if (haiNua) {
            remaining.splice(0, 1, haiNua[0], haiNua[1]);
            tongLoHienTai += 1;
            setGenBatchNotice(
              `Máy chủ chạy quá giờ, đang chia nhỏ lô (${batch.tongCau} câu thành ${haiNua[0].tongCau} + ${haiNua[1].tongCau}) rồi thử lại…`,
            );
            continue;
          }
          throw new Error(
            data?.error || 'Không thể tạo câu hỏi từ Gemini API. Vui lòng thử lại.',
          );
        }
        if (!Array.isArray(data?.questions) || data.questions.length === 0) {
          throw new Error('Không nhận được câu hỏi hợp lệ từ máy chủ.');
        }

        collected = [...collected, ...data.questions];
        remaining.shift();
        completed += 1;

        setQuestions(collected);
        setRedTeamFindings([]);
        setHasRunRedTeam(false);
        setRedTeamError(null);

        if (remaining.length > 0) {
          const snap: TienDoTaoDe = {
            version: 1,
            configSnapshot: baseConfig,
            tongLo: tongLoHienTai,
            loDaXong: completed,
            cacLoConLai: [...remaining],
            capNhatLuc: new Date().toISOString(),
          };
          luuTienDoTaoDe(snap);
          setPendingGenProgress(snap);
        } else {
          xoaTienDoTaoDe();
          setPendingGenProgress(null);
        }
      }

      setGenBatchNotice(null);
      setIsGenerating(false);
      if (verificationSettings.deepAiVerifyEnabled && collected.length > 0) {
        void runQualityGateWithStream(collected);
      }
    } catch (err) {
      setGenBatchNotice(null);
      setErrorMsg(
        formatGeminiErrorResponse(err, 'Đã xảy ra lỗi khi kết nối tới máy chủ.').message,
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const doiCauMacDinh = useMemo(
    () => ({
      nhomChuDe: taoNhomChuDeMacDinh(config.mon, config.lop),
      sinhCauMoi: (yc: Parameters<typeof sinhCauMoiMacDinh>[1], signal: AbortSignal) =>
        sinhCauMoiMacDinh(
          { mon: config.mon, lop: config.lop, customRecords, tuDongGanHinh: config.tuDongGanHinh },
          yc,
          signal,
        ),
    }),
    [config.mon, config.lop, config.tuDongGanHinh, customRecords],
  );

  const handleGenerate = async () => {
    setErrorMsg(null);
    const check = kiemTraCauHinhTaoDe(config);
    if (!check.hopLe) {
      setErrorMsg(check.loi || 'Cấu hình đề chưa hợp lệ.');
      return;
    }
    const batches = chiaCauHinhThanhLo(config.soCauTheoDang);
    xoaTienDoTaoDe();
    setPendingGenProgress(null);
    await runBatchedGenerate(config, batches, 0, batches.length, 0);
  };

  const handleResumeGenerate = async () => {
    if (!pendingGenProgress || pendingGenProgress.cacLoConLai.length === 0) return;
    await runBatchedGenerate(
      pendingGenProgress.configSnapshot,
      pendingGenProgress.cacLoConLai,
      questions.length,
      pendingGenProgress.tongLo,
      pendingGenProgress.loDaXong,
    );
  };

  const handleSaveStyleSample = useCallback(
    (cauHoi: CauHoi) => {
      const res = themCauMauPhongCach(styleProfile, cauHoi, config.mon);
      if (res.daCo) {
        setStyleNotice('Câu này đã có trong hồ sơ phong cách.');
      } else if (res.dayKho) {
        setStyleNotice('Hồ sơ phong cách đã đủ 12 câu mẫu tối đa.');
      } else {
        setStyleProfile(res.hoSo);
        setStyleNotice('Đã lưu câu vào hồ sơ phong cách của tổ.');
      }
      window.setTimeout(() => setStyleNotice(null), 2800);
    },
    [config.mon, styleProfile],
  );

  const handleRunRedTeam = useCallback(async () => {
    if (questions.length === 0) return;
    setIsRunningRedTeam(true);
    setRedTeamError(null);
    try {
      const payload = questions.slice(0, 40).map((q) => ({
        id: q.id,
        dang: q.dang,
        noiDung: q.noiDung,
        phuongAn: q.phuongAn,
        dapAn: q.dapAn,
      }));
      const res = await fetch('/api/red-team', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cauHoi: payload }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Không thể chạy đọc soát đề.');
      }
      setRedTeamFindings(Array.isArray(data?.phatHien) ? data.phatHien : []);
      setHasRunRedTeam(true);
    } catch (err) {
      setRedTeamError(
        formatGeminiErrorResponse(err, 'Không thể kết nối máy chủ đọc soát.').message,
      );
    } finally {
      setIsRunningRedTeam(false);
    }
  }, [questions]);

  const handleDismissRedTeam = useCallback((cauId: string, idx: number) => {
    setRedTeamFindings((prev) => {
      let seen = -1;
      return prev.filter((item) => {
        if (item.cauId !== cauId) return true;
        seen += 1;
        return seen !== idx;
      });
    });
  }, []);

  const handleUpdateQuestion = useCallback((updated: CauHoi) => {
    setQuestions((prev) =>
      prev.map((q) => (q.id === updated.id ? updated : q)),
    );
  }, []);

  const handleDeleteQuestion = useCallback((id: string) => {
    setQuestions((prev) => prev.filter((q) => q.id !== id));
  }, []);

  const handleSaveTemplateToBank = useCallback(
    (payload: SaveToBankPayload): MauHinh => {
      const existingCodes = layTatCaMauHinh(customTemplates).map((m) => m.ma);
      const record = taoBanGhiLuuKho({
        ...payload,
        existingCodes,
      });
      setCustomRecords((prev) => [record, ...prev]);
      return chuyenMauLuuTruThanhMauHinh(record);
    },
    [customTemplates],
  );

  const handleDeleteCustomTemplate = useCallback((ma: string) => {
    setCustomRecords((prev) => prev.filter((r) => r.ma !== ma));
  }, []);

  const handleSaveUserFigure = useCallback(
    (mau: MauHinhNguoiDung, isEdit: boolean): { ok: boolean; storageFull?: boolean } => {
      const reg = FIGURE_LIBRARY_REG as unknown as Record<string, RegEntry>;
      if (isEdit) {
        goDangKy(reg, [mau.id]);
      }
      dangKyVaoKho(reg, [mau]);
      const next = isEdit
        ? mauNguoiDung.map((item) => (item.id === mau.id ? mau : item))
        : [mau, ...mauNguoiDung.filter((item) => item.id !== mau.id)];
      const savedOk = ghiKhoNguoiDung(
        typeof localStorage !== 'undefined' ? localStorage : undefined,
        next,
      );
      setMauNguoiDung(next);
      return { ok: true, storageFull: !savedOk };
    },
    [mauNguoiDung],
  );

  const handleDeleteUserFigure = useCallback(
    (id: string) => {
      const reg = FIGURE_LIBRARY_REG as unknown as Record<string, RegEntry>;
      goDangKy(reg, [id]);
      const next = mauNguoiDung.filter((item) => item.id !== id);
      ghiKhoNguoiDung(
        typeof localStorage !== 'undefined' ? localStorage : undefined,
        next,
      );
      setMauNguoiDung(next);
    },
    [mauNguoiDung],
  );

  const handleImportUserFigures = useCallback(
    (list: MauHinhNguoiDung[], replaceIds: string[]): { ok: boolean; storageFull?: boolean } => {
      const reg = FIGURE_LIBRARY_REG as unknown as Record<string, RegEntry>;
      const replaceSet = new Set(replaceIds);
      if (replaceIds.length > 0) {
        goDangKy(reg, replaceIds);
      }
      dangKyVaoKho(reg, list);
      const kept = mauNguoiDung.filter((item) => !replaceSet.has(item.id));
      const keptIds = new Set(kept.map((item) => item.id));
      const added = list.filter((item) => !keptIds.has(item.id) || replaceSet.has(item.id));
      const next = [...added, ...kept];
      const savedOk = ghiKhoNguoiDung(
        typeof localStorage !== 'undefined' ? localStorage : undefined,
        next,
      );
      if (!savedOk) {
        downloadUserFiguresBackup(next);
      }
      setMauNguoiDung(next);
      return { ok: true, storageFull: !savedOk };
    },
    [mauNguoiDung],
  );

  const runQualityGateWithStream = useCallback(
    async (
      targetQuestions: CauHoi[],
      opts?: { onlyUnverified?: boolean },
    ) => {
      if (targetQuestions.length === 0) return;
      gateAbortRef.current?.abort();
      const controller = new AbortController();
      gateAbortRef.current = controller;

      setQualityGateError(null);
      setDailyQuotaMessage(null);
      setWaitSecondsRemaining(0);
      setQualityProgress({ done: 0, total: targetQuestions.length });
      setIsRunningQualityGate(true);

      try {
        const result = await runQualityGateStream(
          {
            questions: targetQuestions,
            mon: config.mon,
            lop: config.lop,
            chuDe: config.chuDe,
            tuDongGanHinh: config.tuDongGanHinh,
            mauTuyChinh: customRecords,
            mauNguoiDung,
            rateLimitPerMinute: verificationSettings.rateLimitPerMinute,
            verifyModel: verificationSettings.verifyModel,
            onlyUnverified: opts?.onlyUnverified,
            runAiTier: true,
          },
          {
            onWait: (waitMs) => {
              const secs = Math.max(1, Math.ceil(waitMs / 1000));
              setWaitSecondsRemaining(secs);
            },
            onProgress: (done, total, partialQuestions) => {
              setWaitSecondsRemaining(0);
              setQualityProgress({ done, total });
              if (partialQuestions.length > 0) {
                const partialById = new Map(
                  partialQuestions.map((pq) => [pq.id, pq]),
                );
                setQuestions((prev) =>
                  prev.map((item) => partialById.get(item.id) ?? item),
                );
              }
            },
            onDailyQuotaExhausted: (msg) => {
              setWaitSecondsRemaining(0);
              setDailyQuotaMessage(msg);
            },
            onSoftWarning: (msg) => {
              if (msg) setQualityGateError(msg);
            },
          },
          controller.signal,
        );

        let latestForReview = targetQuestions;
        if (Array.isArray(result?.questions) && result.questions.length > 0) {
          latestForReview = result.questions;
          const finalById = new Map(result.questions.map((rq) => [rq.id, rq]));
          setQuestions((prev) => {
            if (prev.length === result.questions.length) {
              return result.questions;
            }
            return prev.map((item) => finalById.get(item.id) ?? item);
          });
        }
        if (result?.dailyQuotaExhausted) {
          setDailyQuotaMessage(
            'Đã hết hạn mức trong ngày, các câu còn lại để ở trạng thái Chưa kiểm định',
          );
        } else if (verificationSettings.aiFigureReviewEnabled) {
          const rev = await runAiFigureReview({
            questions: latestForReview,
            mon: config.mon,
            rateLimitPerMinute: verificationSettings.rateLimitPerMinute,
            verifyModel: verificationSettings.verifyModel,
            signal: controller.signal,
          });
          if (!rev.skippedDueToQuota && Array.isArray(rev.reviews) && rev.reviews.length > 0) {
            const byId = new Map(rev.reviews.map((r) => [r.id, r]));
            setQuestions((prev) =>
              prev.map((item) => {
                const matchInfo = byId.get(item.id);
                if (!matchInfo || matchInfo.match) return item;
                const reason = `[AI nhìn lại hình] ${matchInfo.reason}`;
                const prevReasons =
                  item.figureCheck?.reasons ??
                  item.figureCheck?.issues?.map((i) => i.msg) ??
                  [];
                const prevIssues = item.figureCheck?.issues ?? [];
                return {
                  ...item,
                  figureCheck: {
                    status: 'warn',
                    code: item.figureCheck?.code || 'AI_FIGURE_REVIEW',
                    reasons: prevReasons.includes(reason)
                      ? prevReasons
                      : [...prevReasons, reason],
                    issues: prevIssues.some((i) => i.msg === reason)
                      ? prevIssues
                      : [
                          ...prevIssues,
                          { level: 'warn', code: 'AI_FIGURE_REVIEW', msg: reason },
                        ],
                    suggest: item.figureCheck?.suggest,
                  },
                };
              }),
            );
          }
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setQualityGateError(
          formatGeminiErrorResponse(
            err,
            'Đã xảy ra lỗi khi chạy Cổng kiểm tra chất lượng.',
          ).message,
        );
      } finally {
        if (gateAbortRef.current === controller) {
          setIsRunningQualityGate(false);
          setWaitSecondsRemaining(0);
          setQualityProgress(null);
        }
      }
    },
    [
      config.chuDe,
      config.lop,
      config.mon,
      config.tuDongGanHinh,
      customRecords,
      mauNguoiDung,
      verificationSettings.aiFigureReviewEnabled,
      verificationSettings.rateLimitPerMinute,
      verificationSettings.verifyModel,
    ],
  );

  const handleRunQualityGate = useCallback(async () => {
    await runQualityGateWithStream(questions, { onlyUnverified: false });
  }, [questions, runQualityGateWithStream]);

  const handleRunUnverifiedOnly = useCallback(async () => {
    await runQualityGateWithStream(questions, { onlyUnverified: true });
  }, [questions, runQualityGateWithStream]);

  const handleConfirmYellowExport = useCallback(
    (action: () => void) => {
      if (!qualityReport.datChuanXuat) return;
      if (qualityReport.soVang > 0) {
        setPendingExportAction(() => action);
        return;
      }
      action();
    },
    [qualityReport.datChuanXuat, qualityReport.soVang],
  );

  const handleBalanceMcAnswers = useCallback(() => {
    setQuestions((prev) => {
      const balanced = canBangDapAnTracNghiem(prev, `UI-BAL-${Date.now()}`);
      return balanced.map((q, idx) => {
        const orig = prev[idx];
        if (
          q.dang === 'nhieu_lua_chon' &&
          orig?.kiemDinh?.trangThai === 'khop' &&
          q.dapAn !== orig.dapAn
        ) {
          return {
            ...q,
            kiemDinh: {
              ...orig.kiemDinh,
              dapAnKiemDinh: chuanHoaDapAnTracNghiem(q.dapAn),
            },
          };
        }
        return q;
      });
    });
  }, []);

  const expectedTotal = tongSoCauHoi(config.soCauTheoDang);
  const geminiEstimate = useMemo(
    () => uocLuongLuotVaCho(expectedTotal, queueStatus),
    [expectedTotal, queueStatus],
  );
  const configValidation = kiemTraCauHinhTaoDe(config);
  const generateDisabledReason = !configValidation.hopLe
    ? configValidation.loi || 'Cấu hình đề chưa hợp lệ.'
    : null;
  const styleSampleIds = useMemo(
    () => new Set(styleProfile.cauMau.map((m) => m.id)),
    [styleProfile.cauMau],
  );
  const redTeamByQuestion = useMemo(() => {
    const map = new Map<string, PhatHienRedTeam[]>();
    for (const f of redTeamFindings) {
      const arr = map.get(f.cauId) ?? [];
      arr.push(f);
      map.set(f.cauId, arr);
    }
    return map;
  }, [redTeamFindings]);

  const handleFocusConfigSubject = useCallback(() => {
    const el = document.getElementById('config-first-subject-btn') as HTMLButtonElement | null;
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.focus({ preventScroll: true });
    }
  }, []);

  const exportDisabled = !qualityReport.datChuanXuat || isRunningQualityGate;

  const lintSummary = useMemo(
    () => kiemLoiDanhSachCauHoi(questions).tomTat,
    [questions],
  );

  const handleLintFixOne = useCallback((id: string, cauMoi: CauHoi) => {
    setQuestions((prev) => prev.map((q) => (q.id === id ? cauMoi : q)));
  }, []);

  const handleLintFixAll = useCallback((ds: CauHoi[]) => {
    setQuestions(ds);
  }, []);

  const runExportWithLintGuard = useCallback(
    (action: (ds: CauHoi[]) => void) => {
      const check = kiemLoiDanhSachCauHoi(questions);
      if (check.tomTat.loi > 0) {
        setPendingLintExport({ action, errorCount: check.tomTat.loi });
        return;
      }
      handleConfirmYellowExport(() => action(questions));
    },
    [handleConfirmYellowExport, questions],
  );

  const triggerOverleafExport = () => {
    runExportWithLintGuard((ds) => {
      const phan = matrixStructurePreset?.phan ?? taoCauTrucKhopNganHang(ds);
      const tex = xuatDanhSachCauHoiTexHoanChinh(
        ds,
        `ĐỀ KIỂM TRA MÔN ${config.mon.toUpperCase()}`,
        customTemplates,
        examStylePrefs.mode === 'solution',
        includeLessonLabels,
        {
          ...examStylePrefs,
          includeLessonLabels:
            examStylePrefs.includeLessonLabels || includeLessonLabels,
        },
        phan,
      );
      moDuAnTrongOverleaf([{ name: 'main.tex', content: tex }]);
    });
  };

  const triggerZipExport = () => {
    runExportWithLintGuard((ds) => {
      const phan = matrixStructurePreset?.phan ?? taoCauTrucKhopNganHang(ds);
      const files = taoBoFileLaTeXChoDanhSach(
        ds,
        `ĐỀ KIỂM TRA MÔN ${config.mon.toUpperCase()}`,
        customTemplates,
        phan,
        includeLessonLabels,
        {
          ...examStylePrefs,
          includeLessonLabels:
            examStylePrefs.includeLessonLabels || includeLessonLabels,
        },
      );
      void taiXuongZipLaTeX(files, 'bo-de-latex.zip');
    });
  };

  const triggerTexExport = () => {
    runExportWithLintGuard((ds) => {
      const phan = matrixStructurePreset?.phan ?? taoCauTrucKhopNganHang(ds);
      const tex = xuatDanhSachCauHoiTexHoanChinh(
        ds,
        `ĐỀ KIỂM TRA MÔN ${config.mon.toUpperCase()}`,
        customTemplates,
        examStylePrefs.mode === 'solution',
        includeLessonLabels,
        {
          ...examStylePrefs,
          includeLessonLabels:
            examStylePrefs.includeLessonLabels || includeLessonLabels,
        },
        phan,
      );
      taiXuongFileTex(tex, 'de-thi.tex');
    });
  };

  const khongXuatDuoc =
    questions.length === 0 || !qualityReport.datChuanXuat || isRunningQualityGate;
  const lyDoKhongXuat =
    questions.length === 0
      ? 'Chưa có câu hỏi nào để xuất'
      : !qualityReport.datChuanXuat
        ? `Còn ${qualityReport.soDo} câu lỗi (Đỏ) chưa đạt chuẩn xuất`
        : undefined;

  const styleRuleCount =
    styleProfile.luat.filter((r) => r.bat).length + styleProfile.cauMau.length;

  const TEN_TRANG: Record<TabKey, [string, string]> = {
    soan_de: ['Soạn đề', 'Soạn câu hỏi'],
    tai_lieu: ['Soạn đề', 'Theo tài liệu & ma trận'],
    nhap_de: ['Soạn đề', 'Nhập đề có sẵn'],
    tron_de: ['Trộn & kiểm tra', 'Trộn đề'],
    cham_diem: ['Trộn & kiểm tra', 'Chấm điểm & thống kê'],
    phan_tich: ['Trộn & kiểm tra', 'Phân tích đề'],
    kho_mau_hinh: ['Thư viện', 'Kho mẫu hình'],
    phong_cach: ['Thư viện', 'Hồ sơ phong cách'],
    luu_mang: ['Thư viện', 'Lưu trên mạng'],
  };

  const nhomSidebar: NhomSidebar[] = [
    {
      id: 'soan',
      nhan: 'Soạn đề',
      Icon: FilePenLine,
      muc: [
        {
          id: 'soan_de',
          nhan: 'Soạn câu hỏi',
          Icon: FilePenLine,
          dangChon: activeTab === 'soan_de',
          onChon: () => setActiveTab('soan_de'),
        },
        {
          id: 'tai_lieu',
          nhan: 'Theo tài liệu & ma trận',
          Icon: FileText,
          dangChon: activeTab === 'tai_lieu',
          testId: 'nav-tai-lieu-tab',
          onChon: () => setActiveTab('tai_lieu'),
        },
        {
          id: 'nhap_de',
          nhan: 'Nhập đề có sẵn',
          Icon: FileUp,
          dangChon: activeTab === 'nhap_de',
          testId: 'nav-nhap-de-tab',
          onChon: () => setActiveTab('nhap_de'),
        },
        {
          id: 'mau_vl',
          nhan: 'Đề mẫu Vật lí (4 hình TikZ)',
          Icon: BookOpen,
          testId: 'load-physics-figure-sample-btn',
          onChon: handleLoadPhysicsSample,
        },
        {
          id: 'mau_tlh',
          nhan: 'Đề mẫu Toán · Lí · Hóa',
          Icon: BookOpen,
          onChon: handleLoadSample,
        },
      ],
    },
    {
      id: 'tron',
      nhan: 'Trộn & kiểm tra',
      Icon: Shuffle,
      muc: [
        {
          id: 'tron_de',
          nhan: 'Trộn đề',
          Icon: Shuffle,
          dangChon: activeTab === 'tron_de',
          onChon: () => setActiveTab('tron_de'),
        },
        ...(canShowGradingTab
          ? [
              {
                id: 'cham_diem',
                nhan: 'Chấm điểm & thống kê',
                Icon: ClipboardCheck,
                dangChon: activeTab === 'cham_diem',
                testId: 'nav-cham-diem-tab',
                onChon: () => setActiveTab('cham_diem'),
              },
            ]
          : []),
        ...(canShowAnalysisTab
          ? [
              {
                id: 'phan_tich',
                nhan: 'Phân tích đề',
                Icon: BarChart3,
                dangChon: activeTab === 'phan_tich',
                testId: 'nav-phan-tich-tab',
                onChon: () => setActiveTab('phan_tich'),
              },
            ]
          : []),
      ],
    },
    {
      id: 'xuat',
      nhan: 'Xuất đề',
      Icon: Download,
      muc: [
        {
          id: 'overleaf',
          nhan: 'Mở trong Overleaf',
          Icon: ExternalLink,
          testId: 'compose-open-overleaf-btn',
          voHieu: khongXuatDuoc,
          tieuDe: lyDoKhongXuat,
          onChon: triggerOverleafExport,
        },
        {
          id: 'zip',
          nhan: 'Tải .zip',
          Icon: Archive,
          testId: 'compose-export-zip-btn',
          voHieu: khongXuatDuoc,
          tieuDe: lyDoKhongXuat,
          onChon: triggerZipExport,
        },
        {
          id: 'tex',
          nhan: 'Xuất .tex',
          Icon: FileCode2,
          testId: 'compose-export-tex-btn',
          voHieu: khongXuatDuoc,
          tieuDe: lyDoKhongXuat,
          onChon: triggerTexExport,
        },
        {
          id: 'ho_so',
          nhan: 'Hồ sơ CV 7991 (.docx)',
          Icon: FileCheck2,
          testId: 'sidebar-dossier-btn',
          voHieu: questions.length === 0,
          tieuDe: questions.length === 0 ? 'Chưa có câu hỏi nào để xuất' : undefined,
          onChon: () => setDossierOpen(true),
        },
        {
          id: 'nhan',
          nhan: 'Kèm nhãn bài SGK trong lời giải',
          Icon: FileText,
          testId: 'compose-include-lesson-labels-toggle',
          hopTich: { bat: includeLessonLabels, doi: setIncludeLessonLabels },
        },
        {
          id: 'xoa',
          nhan: 'Xóa danh sách',
          Icon: Trash2,
          nguyHiem: true,
          voHieu: questions.length === 0,
          tieuDe: questions.length === 0 ? 'Chưa có câu hỏi nào để xóa' : undefined,
          onChon: handleClearAll,
        },
      ],
    },
    {
      id: 'thuvien',
      nhan: 'Thư viện',
      Icon: Library,
      muc: [
        {
          id: 'kho',
          nhan: 'Kho mẫu',
          Icon: Shapes,
          dangChon: activeTab === 'kho_mau_hinh',
          onChon: () => setActiveTab('kho_mau_hinh'),
        },
        {
          id: 'phong_cach',
          nhan: 'Hồ sơ phong cách',
          Icon: Sparkles,
          dangChon: activeTab === 'phong_cach',
          testId: 'nav-phong-cach-tab',
          huyHieu: styleRuleCount > 0 ? styleRuleCount : undefined,
          onChon: () => setActiveTab('phong_cach'),
        },
        {
          id: 'luu_mang',
          nhan: 'Lưu trên mạng',
          Icon: Cloud,
          dangChon: activeTab === 'luu_mang',
          testId: 'nav-luu-mang-tab',
          onChon: () => setActiveTab('luu_mang'),
        },
      ],
    },
  ];
  const [nhomTrang, tenTrang] = TEN_TRANG[activeTab];

  return (
    <>
      <AppShell
        onMoMenu={() => setMenuMo(true)}
        duongDan={
          <span>
            <span className="text-ink-3">{nhomTrang}</span>
            <span className="mx-1.5 text-ink-3" aria-hidden="true">›</span>
            <span className="text-ink">{tenTrang}</span>
          </span>
        }
        trangThai={
          questions.length > 0 ? (
            <>
              <span className="chip chip-info whitespace-nowrap">{questions.length} câu</span>
              {qualityReport.soVang > 0 ? (
                <span className="chip chip-warn whitespace-nowrap">{qualityReport.soVang} vàng</span>
              ) : null}
              {qualityReport.soDo > 0 ? (
                <span className="chip chip-bad whitespace-nowrap">{qualityReport.soDo} đỏ</span>
              ) : null}
              <span className="hidden sm:inline-flex">
                <PrintPreflightPopover
                  cauHoi={questions}
                  extraTemplates={customTemplates}
                />
              </span>
            </>
          ) : (
            <span className="chip chip-neutral whitespace-nowrap">Chưa có câu hỏi</span>
          )
        }
        thanhBen={
          <Sidebar
            nhom={nhomSidebar}
            dangMo={menuMo}
            onDong={dongMenu}
            tieuDeApp={
              <button
                type="button"
                onClick={() => {
                  setActiveTab('soan_de');
                  dongMenu();
                }}
                className="flex min-w-0 items-center gap-3 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 cursor-pointer"
                aria-label="Về trang Soạn câu hỏi"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-indigo-500 text-white shadow-xs">
                  <Sigma className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-display text-[15px] font-bold leading-tight text-white">
                    Ra đề Toán - Lí - Hóa
                  </span>
                  <span className="block truncate text-xs text-nav-mute">
                    Soạn đề · LaTeX · Overleaf
                  </span>
                </span>
              </button>
            }
            chanTrang={
              <div className="space-y-2">
                <div className="rounded-lg bg-white/10 px-3 py-2.5 text-xs text-nav-ink">
                  <p className="font-semibold text-white">Đề đang soạn</p>
                  <p className="mt-0.5 tabular-nums">
                    {questions.length} câu · {config.mon} · {config.lop}
                  </p>
                </div>
                <div className="flex flex-wrap">
                  <QuotaChip tone="dark" onStatusChange={setQueueStatus} />
                </div>
              </div>
            }
          />
        }
      >
        {activeTab === 'luu_mang' ? (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => setActiveTab('soan_de')}
              className="btn-ghost px-2.5 py-1.5 text-xs cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Quay lại Soạn câu hỏi
            </button>
            <CloudSaveView />
          </div>
        ) : activeTab === 'phong_cach' ? (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => setActiveTab('soan_de')}
              className="btn-ghost px-2.5 py-1.5 text-xs cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Quay lại Soạn câu hỏi
            </button>
            <StyleProfileView
              profile={styleProfile}
              onChange={setStyleProfile}
            />
          </div>
        ) : activeTab === 'cham_diem' && canShowGradingTab ? (
          <GradingStatsView
            shuffledVariants={shuffledVariants}
            cauHoiGoc={questions}
            schoolName={examStylePrefs.meta.truong}
            onStartRemedialCompose={handleStartRemedialCompose}
          />
        ) : activeTab === 'phan_tich' ? (
          <ExamAnalysisView
            questions={questions}
            shuffledVariants={shuffledVariants}
            selectedLessons={selectedLessonsForAnalysis}
            matrixSnapshot={matrixSnapshot}
            examStylePrefs={examStylePrefs}
            onChangeThoiGianMeta={handleChangeThoiGianMeta}
            onGoToQuestion={handleGoToQuestionFromAnalysis}
          />
        ) : activeTab === 'kho_mau_hinh' ? (
          <DiagramBankView
            extraTemplates={customTemplates}
            mauNguoiDung={mauNguoiDung}
            defaultMon={config.mon}
            questions={questions}
            onDeleteCustomTemplate={handleDeleteCustomTemplate}
            onSaveUserFigure={handleSaveUserFigure}
            onDeleteUserFigure={handleDeleteUserFigure}
            onImportUserFigures={handleImportUserFigures}
            onAttachFigureToQuestion={handleAttachFigureToQuestion}
          />
        ) : activeTab === 'nhap_de' ? (
          <NhapDeCoSanView
            mon={config.mon}
            questions={questions}
            meta={examStylePrefs.meta ?? {}}
            customRecords={customRecords}
            rateLimitPerMinute={verificationSettings.rateLimitPerMinute}
            onApDung={(cauMoi, metaMoi) => {
              setQuestions(cauMoi);
              if (metaMoi) setExamStylePrefs((prev) => ({ ...prev, meta: metaMoi }));
            }}
            onMoDanhSach={() => setActiveTab('soan_de')}
            onMoTronDe={() => setActiveTab('tron_de')}
          />
        ) : activeTab === 'tai_lieu' ? (
          <DocumentMatrixView
            monHienTai={config.mon}
            lopHienTai={config.lop}
            selectedLessonIds={config.selectedLessonIds || []}
            questions={questions}
            customRecords={customRecords}
            mauNguoiDung={mauNguoiDung}
            extraTemplates={customTemplates}
            examStylePrefs={examStylePrefs}
            onChangeExamStylePrefs={setExamStylePrefs}
            qualityReport={qualityReport}
            isRunningQualityGate={isRunningQualityGate}
            qualityGateError={qualityGateError}
            waitSecondsRemaining={waitSecondsRemaining}
            qualityProgress={qualityProgress}
            dailyQuotaMessage={dailyQuotaMessage}
            verificationSettings={verificationSettings}
            onChangeVerificationSettings={handleChangeVerificationSettings}
            onRunQualityGate={handleRunQualityGate}
            onRunUnverifiedOnly={handleRunUnverifiedOnly}
            onBalanceAnswers={handleBalanceMcAnswers}
            onConfirmYellowExport={handleConfirmYellowExport}
            onMonChange={(mon) =>
              setConfig((prev) => ({
                ...prev,
                mon,
                selectedLessonIds: mon === 'Vật lí' ? prev.selectedLessonIds : [],
              }))
            }
            onLopChange={(lop) => setConfig((prev) => ({ ...prev, lop }))}
            onChangeSelectedLessons={(ids) =>
              setConfig((prev) => ({ ...prev, selectedLessonIds: ids }))
            }
            onApplyQuestions={(qs, opts) => {
              setQuestions(qs);
              if (opts?.triggerBackgroundVerify && verificationSettings.deepAiVerifyEnabled) {
                void runQualityGateWithStream(qs);
              }
            }}
            onUpdateQuestion={handleUpdateQuestion}
            onDeleteQuestion={handleDeleteQuestion}
            onSaveTemplateToBank={handleSaveTemplateToBank}
            onOpenVerifyTab={() => setActiveTab('soan_de')}
            onOpenShuffleTab={(maMau, phan) => {
              if (maMau && phan) {
                setMatrixStructurePreset({ maMauCauTruc: maMau, phan });
              }
              setActiveTab('tron_de');
            }}
            onMatrixSnapshotChange={setMatrixSnapshot}
            styleProfile={styleProfile}
          />
        ) : activeTab === 'tron_de' ? (
          <ExamShufflerView
            questions={questions}
            monHienTai={config.mon}
            extraTemplates={customTemplates}
            examStylePrefs={examStylePrefs}
            onChangeExamStylePrefs={setExamStylePrefs}
            initialStructure={matrixStructurePreset}
            qualityReport={qualityReport}
            isRunningQualityGate={isRunningQualityGate}
            qualityGateError={qualityGateError}
            waitSecondsRemaining={waitSecondsRemaining}
            qualityProgress={qualityProgress}
            dailyQuotaMessage={dailyQuotaMessage}
            verificationSettings={verificationSettings}
            onChangeVerificationSettings={handleChangeVerificationSettings}
            onRunQualityGate={handleRunQualityGate}
            onRunUnverifiedOnly={handleRunUnverifiedOnly}
            onBalanceAnswers={handleBalanceMcAnswers}
            onConfirmYellowExport={handleConfirmYellowExport}
            onGoToCompose={() => setActiveTab('soan_de')}
            onLoadSample={() => {
              handleLoadSample();
              setActiveTab('tron_de');
            }}
            onVariantsChange={setShuffledVariants}
          />
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              <div className="xl:col-span-4 xl:sticky xl:top-20">
                <ConfigPanel
                  config={config}
                  isGenerating={isGenerating}
                  onChange={setConfig}
                  onGenerate={handleGenerate}
                />
              </div>

              <section
                aria-label="Danh sách câu hỏi"
                className="xl:col-span-8 space-y-4"
              >
                {/* Băng tiêu đề trang */}
                <div className="page-banner">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
                        Danh sách câu hỏi ({questions.length})
                      </h1>
                      <p className="mt-1 text-sm text-blue-100">
                        Chọn môn, lớp, chủ đề ở bảng cấu hình, tạo câu hỏi rồi xuất đề từ menu bên trái.
                      </p>
                    </div>
                    {questions.length > 0 && lintSummary.loi === 0 && lintSummary.canhBao > 0 && (
                      <span
                        data-testid="compose-lint-warning-note"
                        className="chip chip-warn tabular-nums"
                      >
                        Còn {lintSummary.canhBao} cảnh báo
                      </span>
                    )}
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {DANH_SACH_DANG_CAU_HO.map((dang, idx) => {
                      const mau = [
                        'bg-blue-100 text-blue-900',
                        'bg-indigo-100 text-indigo-900',
                        'bg-teal-100 text-teal-900',
                        'bg-orange-100 text-orange-900',
                      ][idx % 4];
                      return (
                        <div key={dang} className={`stat-tile ${mau}`}>
                          <span className="text-xl font-bold leading-none">{countsByType[dang] || 0}</span>
                          <span className="leading-tight">{NHAN_DANG_CAU_HO[dang]}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {!isGenerating && questions.length > 0 && (
                  <>
                    <QualityGatePanel
                      questions={questions}
                      report={qualityReport}
                      isRunning={isRunningQualityGate}
                      gateError={qualityGateError}
                      waitSecondsRemaining={waitSecondsRemaining}
                      progress={qualityProgress}
                      dailyQuotaMessage={dailyQuotaMessage}
                      settings={verificationSettings}
                      onChangeSettings={handleChangeVerificationSettings}
                      onRunGate={() => void handleRunQualityGate()}
                      onRunUnverifiedOnly={() => void handleRunUnverifiedOnly()}
                      onBalanceAnswers={handleBalanceMcAnswers}
                      onRunRedTeam={() => void handleRunRedTeam()}
                      isRunningRedTeam={isRunningRedTeam}
                      hasRunRedTeam={hasRunRedTeam}
                      redTeamError={redTeamError}
                      redTeamFindings={redTeamFindings}
                      onDismissRedTeam={handleDismissRedTeam}
                    />
                    <ExamLintPanel
                      cauHoi={questions}
                      onSua={handleLintFixOne}
                      onSuaTatCa={handleLintFixAll}
                    />
                  </>
                )}

                {styleNotice && (
                  <div
                    role="status"
                    className="rounded-xl border border-emerald-200 bg-ok-soft px-3.5 py-2 text-xs font-semibold text-ok-hover"
                  >
                    {styleNotice}
                  </div>
                )}

                {genBatchNotice && (
                  <div
                    role="status"
                    className="rounded-xl border border-blue-200 bg-brand-soft px-3.5 py-2 text-xs font-semibold text-blue-900"
                  >
                    {genBatchNotice}
                  </div>
                )}

                {!isGenerating && pendingGenProgress && pendingGenProgress.cacLoConLai.length > 0 && (
                  <div
                    data-testid="resume-generate-banner"
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-warn-soft px-4 py-3 text-xs text-warn-ink"
                  >
                    <span>
                      Đã lưu tiến độ tạo đề dở ({pendingGenProgress.loDaXong}/{pendingGenProgress.tongLo} lô). Còn{' '}
                      {pendingGenProgress.cacLoConLai.reduce((s, b) => s + b.tongCau, 0)} câu chưa tạo.
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleResumeGenerate()}
                        className="btn-primary px-3 py-1.5 text-xs cursor-pointer"
                      >
                        Tạo tiếp phần còn lại
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          xoaTienDoTaoDe();
                          setPendingGenProgress(null);
                        }}
                        className="btn-ghost px-2 py-1.5 text-xs cursor-pointer"
                      >
                        Bỏ qua
                      </button>
                    </div>
                  </div>
                )}

                {/* Error Alert */}
                {errorMsg && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-bad-soft px-4 py-3.5 text-sm text-rose-900"
                  >
                    <AlertCircle
                      className="w-5 h-5 shrink-0 mt-0.5 text-rose-600"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="font-semibold">Không thể hoàn tất yêu cầu</p>
                      <p className="text-rose-800 mt-0.5">{errorMsg}</p>
                    </div>
                  </div>
                )}

                {/* Loading Skeletons */}
                {isGenerating && (
                  <div
                    className="space-y-4"
                    aria-busy="true"
                    aria-label="Đang tạo câu hỏi"
                  >
                    {Array.from({ length: Math.min(expectedTotal || 3, 4) }).map(
                      (_, idx) => (
                        <div
                          key={idx}
                          className="surface-card p-5 space-y-3 animate-pulse"
                        >
                          <div className="h-4 w-48 rounded-lg bg-slate-200" />
                          <div className="h-4 w-full rounded-lg bg-slate-100" />
                          <div className="h-4 w-4/5 rounded-lg bg-slate-100" />
                          <div className="grid grid-cols-2 gap-3 pt-2">
                            <div className="h-10 rounded-xl bg-slate-100" />
                            <div className="h-10 rounded-xl bg-slate-100" />
                          </div>
                        </div>
                      ),
                    )}
                  </div>
                )}

                {/* Empty State */}
                {!isGenerating && questions.length === 0 && (
                  <div className="space-y-4">
                    <div className="surface-card p-5 flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1">
                        <h2 className="text-base font-bold text-ink">
                          Bắt đầu soạn đề
                        </h2>
                        <p className="text-sm text-ink-2">
                          Chọn cấu hình ở cột trái, rồi nhấn <strong>Tạo câu hỏi bằng Gemini</strong> ở thanh bên dưới.
                        </p>
                      </div>
                      <button
                        type="button"
                        data-testid="empty-physics-figure-sample-btn"
                        onClick={handleLoadPhysicsSample}
                        className="btn-tint-blue px-3.5 py-2 text-xs cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                        Thử nhanh 4 hình TikZ
                      </button>
                    </div>
                    <LuoiBatDau>
                      <TheBatDau
                        id="quick-start-compose"
                        tieuDe="Soạn nhanh"
                        moTa="Chọn môn, lớp, bài rồi bấm Tạo. Phù hợp khi cần vài câu ngay."
                        thoiGian="~2 phút"
                        Icon={FilePenLine}
                        onChon={handleFocusConfigSubject}
                      />
                      <TheBatDau
                        id="quick-start-doc"
                        tieuDe="Từ tài liệu và ma trận"
                        moTa="Tải đề cương hoặc ma trận của tổ, app tạo đề đúng cấu trúc."
                        thoiGian="~5 phút"
                        Icon={FileText}
                        onChon={() => setActiveTab('tai_lieu')}
                      />
                      <TheBatDau
                        id="quick-start-sample"
                        tieuDe="Mở đề mẫu"
                        moTa="Xem thử app trên đề Toán · Lí · Hóa có sẵn, không tốn lượt Gemini."
                        thoiGian="Không cần mạng"
                        Icon={BookOpen}
                        onChon={handleLoadSample}
                      />
                    </LuoiBatDau>
                  </div>
                )}

                {/* Populated Questions */}
                {!isGenerating && questions.length > 0 && (
                  <div className="space-y-4" data-testid="question-list">
                    {questions.map((q, idx) => (
                      <QuestionCard
                        key={q.id}
                        cauHoi={q}
                        index={idx}
                        monHienTai={config.mon}
                        extraTemplates={customTemplates}
                        verificationSettings={verificationSettings}
                        onSave={handleUpdateQuestion}
                        onDelete={handleDeleteQuestion}
                        onSaveTemplateToBank={handleSaveTemplateToBank}
                        doiCau={doiCauMacDinh}
                        onSaveStyleSample={handleSaveStyleSample}
                        isStyleSample={styleSampleIds.has(q.id)}
                        redTeamFindings={redTeamByQuestion.get(q.id) ?? []}
                        onDismissRedTeam={handleDismissRedTeam}
                      />
                    ))}
                  </div>
                )}
              </section>
            </div>

            <ActionBar
              tomTat={`${expectedTotal} câu · ${config.mon} ${config.lop} · ${geminiEstimate.moTaNgan}`}
              nhan="Tạo câu hỏi bằng Gemini"
              onChay={() => void handleGenerate()}
              dangChay={isGenerating}
              lyDoVoHieu={generateDisabledReason}
            />
          </div>
        )}
      </AppShell>

      <ExportConfirmModal
        open={pendingExportAction !== null}
        yellowCount={qualityReport.soVang}
        onCancel={() => setPendingExportAction(null)}
        onConfirm={() => {
          const fn = pendingExportAction;
          setPendingExportAction(null);
          fn?.();
        }}
      />

      <LintExportConfirmModal
        open={pendingLintExport !== null}
        errorCount={pendingLintExport?.errorCount ?? 0}
        onCancel={() => setPendingLintExport(null)}
        onViewErrors={() => {
          setPendingLintExport(null);
          document.getElementById('exam-lint-panel')?.scrollIntoView({
            behavior: 'smooth',
            block: 'center',
          });
        }}
        onExportAnyway={() => {
          const pending = pendingLintExport;
          setPendingLintExport(null);
          if (pending) {
            handleConfirmYellowExport(() => pending.action(questions));
          }
        }}
        onFixAndExport={() => {
          const pending = pendingLintExport;
          setPendingLintExport(null);
          if (!pending) return;
          const fixedList = questions.map((c) => tuSuaCauHoiAnToan(c).cau);
          setQuestions(fixedList);
          handleConfirmYellowExport(() => pending.action(fixedList));
        }}
      />

      <ExamDossierModal
        open={dossierOpen}
        onClose={() => setDossierOpen(false)}
        cauHoi={questions}
        mon={config.mon}
        lop={config.lop}
        phanCauTruc={matrixStructurePreset?.phan ?? taoCauTrucKhopNganHang(questions)}
      />
    </>
  );
}
