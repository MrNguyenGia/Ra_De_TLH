import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  BookOpen,
  ExternalLink,
  FileCode2,
  FileQuestion,
  Trash2,
} from 'lucide-react';
import { ConfigPanel } from './components/ConfigPanel.tsx';
import { DiagramBankView } from './components/DiagramBankView.tsx';
import type { SaveToBankPayload } from './components/DiagramPreview.tsx';
import { DocumentMatrixView } from './components/DocumentMatrixView.tsx';
import { ExamShufflerView } from './components/ExamShufflerView.tsx';
import { ExportConfirmModal } from './components/ExportConfirmModal.tsx';
import { QualityGatePanel } from './components/QualityGatePanel.tsx';
import { QuestionCard } from './components/QuestionCard.tsx';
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
import { formatGeminiErrorResponse } from './utils/geminiQueue.ts';
import {
  loadVerificationSettings,
  runAiFigureReview,
  runQualityGateStream,
  saveVerificationSettings,
  type VerificationSettings,
} from './utils/qualityGateClient.ts';
import { ResilientIllustration } from './components/ResilientIllustration.tsx';
import {
  DANH_SACH_DANG_CAU_HO,
  NHAN_DANG_CAU_HO,
  chuanHoaViTriHinh,
  dongBoHinhVaFigure,
  kiemTraCauHinhTaoDe,
  tongSoCauHoi,
} from './utils/questionSchema.ts';
import { chuanHoaDapAnTracNghiem } from './utils/questionVerification.ts';
import { findLessonById } from './utils/curriculumCatalog.ts';
import {
  checkQuestionFigure,
  getFigureLibraryCheckTemplates,
} from './utils/figureCheckAdapter.ts';
import { forLesson as figureLibraryForLesson } from './lib/figureLibrary.js';

type TabKey = 'soan_de' | 'tai_lieu' | 'tron_de' | 'kho_mau_hinh';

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

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('soan_de');
  const [config, setConfig] = useState<CauHinhTaoDe>(loadSavedConfig);
  const [questions, setQuestions] = useState<CauHoi[]>(loadSavedQuestions);
  const [customRecords, setCustomRecords] = useState<MauHinhLuuTru[]>(
    docKhoMauTuyChinh,
  );
  const [isGenerating, setIsGenerating] = useState(false);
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
  const gateAbortRef = useRef<AbortController | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [includeLessonLabels, setIncludeLessonLabels] = useState(false);
  const [examStylePrefs, setExamStylePrefs] =
    useState<ExamExportStylePrefs>(loadExamStylePrefs);
  const [matrixStructurePreset, setMatrixStructurePreset] = useState<{
    maMauCauTruc: MaMauCauTrucDe;
    phan: Record<DangCauHoi, PhanCauTrucDe>;
  } | null>(null);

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

  const handleGenerate = async () => {
    setErrorMsg(null);
    const check = kiemTraCauHinhTaoDe(config);
    if (!check.hopLe) {
      setErrorMsg(check.loi || 'Cấu hình đề chưa hợp lệ.');
      return;
    }

    setIsGenerating(true);
    try {
      const res = await fetch('/api/generate-questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...config,
          mauTuyChinh: customRecords,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data?.error || 'Không thể tạo câu hỏi từ Gemini API. Vui lòng thử lại.',
        );
      }
      if (!Array.isArray(data?.questions) || data.questions.length === 0) {
        throw new Error('Không nhận được câu hỏi hợp lệ từ máy chủ.');
      }
      setQuestions(data.questions);
      setIsGenerating(false);
      if (verificationSettings.deepAiVerifyEnabled) {
        void runQualityGateWithStream(data.questions);
      }
    } catch (err) {
      setErrorMsg(
        formatGeminiErrorResponse(err, 'Đã xảy ra lỗi khi kết nối tới máy chủ.').message,
      );
    } finally {
      setIsGenerating(false);
    }
  };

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

  return (
    <div className="min-h-screen flex flex-col text-slate-900">
      {/* Three-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200/80 shadow-[0_1px_12px_rgba(15,23,42,0.04)]">
        <div className="max-w-[1360px] mx-auto px-2.5 sm:px-6 lg:px-8 min-h-14 sm:h-16 py-2 sm:py-0 flex items-center justify-between gap-1.5 sm:gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('soan_de');
            }}
            className="text-[12px] sm:text-lg font-bold tracking-tight text-slate-900 hover:text-blue-700 transition-colors whitespace-nowrap shrink-0"
          >
            <span className="sm:hidden">Toán-Lí-Hóa</span>
            <span className="hidden sm:inline">Ra đề Toán - Lí - Hóa</span>
          </a>

          <nav aria-label="Điều hướng chính" className="flex items-center gap-1.5 sm:gap-7">
            <button
              type="button"
              onClick={() => setActiveTab('soan_de')}
              className={`py-2 text-[11px] sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'soan_de'
                  ? 'border-blue-600 text-blue-700'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <span className="sm:hidden">Soạn đề</span>
              <span className="hidden sm:inline">Soạn câu hỏi</span>
            </button>
            <button
              type="button"
              data-testid="nav-tai-lieu-tab"
              onClick={() => setActiveTab('tai_lieu')}
              className={`py-2 text-[11px] sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'tai_lieu'
                  ? 'border-blue-600 text-blue-700'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <span className="sm:hidden">Tài liệu</span>
              <span className="hidden sm:inline">Theo tài liệu &amp; ma trận</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('tron_de')}
              className={`py-2 text-[11px] sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'tron_de'
                  ? 'border-blue-600 text-blue-700'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Trộn đề
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('kho_mau_hinh')}
              className={`py-2 text-[11px] sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'kho_mau_hinh'
                  ? 'border-blue-600 text-blue-700'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Kho mẫu
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={handleLoadSample}
              className="btn-primary px-2.5 sm:px-4 py-1.5 sm:py-2 text-[11px] sm:text-xs cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 hidden sm:inline" aria-hidden="true" />
              <span className="sm:hidden">Đề mẫu</span>
              <span className="hidden sm:inline">Nạp đề mẫu</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-7">
        {activeTab === 'kho_mau_hinh' ? (
          <DiagramBankView
            extraTemplates={customTemplates}
            questions={questions}
            onDeleteCustomTemplate={handleDeleteCustomTemplate}
            onAttachFigureToQuestion={handleAttachFigureToQuestion}
          />
        ) : activeTab === 'tai_lieu' ? (
          <DocumentMatrixView
            monHienTai={config.mon}
            lopHienTai={config.lop}
            selectedLessonIds={config.selectedLessonIds || []}
            questions={questions}
            customRecords={customRecords}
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
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-4">
              <ConfigPanel
                config={config}
                isGenerating={isGenerating}
                onChange={setConfig}
                onGenerate={handleGenerate}
              />
            </div>

            <section
              aria-label="Danh sách câu hỏi"
              className="lg:col-span-8 space-y-4"
            >
              {/* Workspace Summary Bar */}
              <div className="surface-card px-5 py-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
                    Danh sách câu hỏi ({questions.length})
                  </h1>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    {DANH_SACH_DANG_CAU_HO.map((dang, idx) => (
                      <span key={dang} className="inline-flex items-center gap-2">
                        {idx > 0 && <span aria-hidden="true">·</span>}
                        <span className="tabular-nums">
                          {NHAN_DANG_CAU_HO[dang]}: <strong className="font-semibold text-slate-700">{countsByType[dang] || 0}</strong>
                        </span>
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="load-physics-figure-sample-btn"
                    onClick={handleLoadPhysicsSample}
                    className="btn-tint-blue px-3 py-2 text-xs cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
                    Đề mẫu Vật lí (4 hình TikZ)
                  </button>
                  {questions.length > 0 && (
                    <>
                      <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer mr-1">
                        <input
                          type="checkbox"
                          data-testid="compose-include-lesson-labels-toggle"
                          checked={includeLessonLabels}
                          onChange={(e) => setIncludeLessonLabels(e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                        />
                        <span>Kèm nhãn bài SGK trong lời giải</span>
                      </label>
                      <button
                        type="button"
                        data-testid="compose-export-tex-btn"
                        disabled={!qualityReport.datChuanXuat || isRunningQualityGate}
                        title={
                          !qualityReport.datChuanXuat
                            ? `Còn ${qualityReport.soDo} câu lỗi (Đỏ) chưa đạt chuẩn xuất`
                            : undefined
                        }
                        onClick={() => {
                          handleConfirmYellowExport(() => {
                            const phan =
                              matrixStructurePreset?.phan ?? taoCauTrucKhopNganHang(questions);
                            const tex = xuatDanhSachCauHoiTexHoanChinh(
                              questions,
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
                        }}
                        className="btn-secondary px-3.5 py-2 text-xs cursor-pointer"
                      >
                        <FileCode2 className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                        Xuất .tex
                      </button>
                      <button
                        type="button"
                        data-testid="compose-open-overleaf-btn"
                        disabled={!qualityReport.datChuanXuat || isRunningQualityGate}
                        title={
                          !qualityReport.datChuanXuat
                            ? `Còn ${qualityReport.soDo} câu lỗi (Đỏ) chưa đạt chuẩn xuất`
                            : undefined
                        }
                        onClick={() => {
                          handleConfirmYellowExport(() => {
                            const phan =
                              matrixStructurePreset?.phan ?? taoCauTrucKhopNganHang(questions);
                            const tex = xuatDanhSachCauHoiTexHoanChinh(
                              questions,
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
                        }}
                        className="btn-overleaf px-3.5 py-2 text-xs cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        Mở trong Overleaf
                      </button>
                      <button
                        type="button"
                        data-testid="compose-export-zip-btn"
                        disabled={!qualityReport.datChuanXuat || isRunningQualityGate}
                        title={
                          !qualityReport.datChuanXuat
                            ? `Còn ${qualityReport.soDo} câu lỗi (Đỏ) chưa đạt chuẩn xuất`
                            : undefined
                        }
                        onClick={() => {
                          handleConfirmYellowExport(() => {
                            const phan =
                              matrixStructurePreset?.phan ?? taoCauTrucKhopNganHang(questions);
                            const files = taoBoFileLaTeXChoDanhSach(
                              questions,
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
                        }}
                        className="btn-tint-blue px-3.5 py-2 text-xs cursor-pointer"
                      >
                        <Archive className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
                        Tải .zip
                      </button>
                      <button
                        type="button"
                        onClick={handleClearAll}
                        className="btn-danger-ghost px-3.5 py-2 text-xs cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Xóa danh sách
                      </button>
                    </>
                  )}
                </div>
              </div>

              {!isGenerating && questions.length > 0 && (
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
                />
              )}

              {/* Error Alert */}
              {errorMsg && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-900"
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
                <div className="surface-card p-6 sm:p-8 space-y-6">
                  <div className="max-w-xl mx-auto">
                    <ResilientIllustration
                      src="/src/assets/images/stem_exam_atelier_1797323867387.jpg"
                      alt="Minh họa đồ thị Toán học, lăng kính Vật lí và cấu trúc phân tử Hóa học"
                      fallbackTitle="Soạn đề Toán - Lí - Hóa với KaTeX & TikZ"
                    />
                  </div>
                  <div className="max-w-lg mx-auto text-center space-y-2">
                    <div className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                      <FileQuestion className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <h2 className="text-lg font-bold tracking-tight text-slate-900">
                      Chưa có câu hỏi nào trong danh sách
                    </h2>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Chọn môn, lớp, chủ đề và số câu theo 4 dạng ở bảng bên trái rồi nhấn{' '}
                      <strong className="text-slate-800">Tạo câu hỏi bằng Gemini</strong>, hoặc nạp bộ câu hỏi mẫu để xem công thức KaTeX và hình vẽ.
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={handleLoadSample}
                      className="btn-primary px-5 py-2.5 text-sm cursor-pointer"
                    >
                      <BookOpen className="w-4 h-4" aria-hidden="true" />
                      Xem bộ đề mẫu (Toán · Lí · Hóa)
                    </button>
                    <button
                      type="button"
                      data-testid="empty-physics-figure-sample-btn"
                      onClick={handleLoadPhysicsSample}
                      className="btn-secondary px-5 py-2.5 text-sm cursor-pointer"
                    >
                      <BookOpen className="w-4 h-4 text-blue-600" aria-hidden="true" />
                      Đề mẫu Vật lí (4 hình TikZ)
                    </button>
                  </div>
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
                    />
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      <footer className="border-t border-slate-200/80 bg-white/80 backdrop-blur-sm py-4 mt-8">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>Ra đề Toán - Lí - Hóa · Hiển thị công thức KaTeX &amp; mhchem</span>
          <span>Kho mẫu hình sinh mã TikZ chuẩn xác · Xuất Overleaf &amp; ZIP</span>
        </div>
      </footer>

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
    </div>
  );
}
