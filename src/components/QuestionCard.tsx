import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flag,
  Loader2,
  Pencil,
  RefreshCw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Bookmark,
  BookmarkCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  hopNhatVaKiemTraThongSo,
  layTatCaMauHinh,
  taoThongSoMacDinh,
  timMauHinhTheoMa,
} from '../data/diagramBank.ts';
import {
  CUSTOM_TIKZ_CODE,
  type CauHoi,
  type HinhCauHoi,
  type MauHinh,
  type MonHoc,
  type MucDo,
  type ThongSoGiaTri,
  type ViTriHinh,
} from '../types/exam.ts';
import {
  CONG_THUC_NHANH,
  DANH_SACH_MUC_DO,
  NHAN_DANG_CAU_HO,
  chenCongThucVaoChuoi,
  chuanHoaViTriHinh,
  dongBoHinhVaFigure,
} from '../utils/questionSchema.ts';
import { taoDuLieuGuiKiemDinh } from '../utils/questionVerification.ts';
import {
  danhGiaChatLuongMotCau,
  soSanhKiemDinhDocLap,
} from '../utils/qualityGate.ts';
import { tinhMaBamKiemDinh } from '../utils/verifyBatch.ts';
import type { VerificationSettings } from '../utils/qualityGateClient.ts';
import {
  checkQuestionFigure,
  getFigureLibraryCheckTemplates,
} from '../utils/figureCheckAdapter.ts';
import { forLesson as figureLibraryForLesson } from '../lib/figureLibrary.js';
import { findLessonById } from '../utils/curriculumCatalog.ts';
import {
  chuanHoaTexPackages,
  coTheTuSuaLoiTikZ,
  lamSachMaTikZ,
} from '../utils/tikzHelpers.ts';
import { DiagramPreview, type SaveToBankPayload } from './DiagramPreview.tsx';
import { MathText } from './MathText.tsx';
import { DoiCauHoiPanel } from './DoiCauHoiPanel.tsx';
import type { NhomChuDe, YeuCauDoiCau } from '../utils/swapQuestion.ts';
import { duyetDapAnAI, trangThaiDapAnAI } from '../utils/answerSuggest.ts';
import { instantiate } from '../utils/paramVariants.ts';
import { SAI_LAM_MAX_LEN } from '../utils/misconceptions.ts';
import {
  NHAN_LOAI_RED_TEAM,
  type PhatHienRedTeam,
} from '../utils/redTeam.ts';

interface QuestionCardProps {
  cauHoi: CauHoi;
  index: number;
  monHienTai: MonHoc;
  extraTemplates?: MauHinh[];
  verificationSettings?: VerificationSettings;
  onSave: (updated: CauHoi) => void;
  onDelete: (id: string) => void;
  onSaveTemplateToBank?: (payload: SaveToBankPayload) => MauHinh;
  /** Bật nút "Đổi câu hỏi": danh sách bài/chủ đề để chọn và hàm soạn câu mới. */
  doiCau?: {
    nhomChuDe: NhomChuDe[];
    sinhCauMoi: (yc: YeuCauDoiCau, signal: AbortSignal) => Promise<CauHoi>;
  };
  onSaveStyleSample?: (cauHoi: CauHoi) => void;
  isStyleSample?: boolean;
  redTeamFindings?: PhatHienRedTeam[];
  onDismissRedTeam?: (cauId: string, idx: number) => void;
}

type EditableFieldKey =
  | 'noiDung'
  | 'dapAn'
  | 'loiGiai'
  | 'pa_0'
  | 'pa_1'
  | 'pa_2'
  | 'pa_3';

function parseDungSaiMap(dapAn: string): boolean[] {
  const result = [true, true, false, false];
  const labels = ['a', 'b', 'c', 'd'];
  const lower = dapAn.toLowerCase();
  labels.forEach((lbl, idx) => {
    const regex = new RegExp(`${lbl}\\s*[:\\-)]\\s*(đúng|sai|đ|s)`, 'i');
    const match = lower.match(regex);
    if (match) {
      result[idx] = match[1].startsWith('đ');
    }
  });
  return result;
}

function formatDungSaiMap(flags: boolean[]): string {
  const labels = ['a', 'b', 'c', 'd'];
  return flags
    .map((f, idx) => `${labels[idx]}: ${f ? 'Đúng' : 'Sai'}`)
    .join(', ');
}

export function QuestionCard({
  cauHoi,
  index,
  monHienTai,
  extraTemplates = [],
  verificationSettings,
  onSave,
  onDelete,
  onSaveTemplateToBank,
  doiCau,
  onSaveStyleSample,
  isStyleSample = false,
  redTeamFindings = [],
  onDismissRedTeam,
}: QuestionCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [showDoiCau, setShowDoiCau] = useState(false);
  const [showSolution, setShowSolution] = useState(false);
  const [showMisconceptions, setShowMisconceptions] = useState(false);

  // Auto-fix & natural-language diagram edit state
  const [autoFixCount, setAutoFixCount] = useState(0);
  const [isAutoFixing, setIsAutoFixing] = useState(false);
  const [lastFixError, setLastFixError] = useState<string | null>(null);
  const [isEditingByPrompt, setIsEditingByPrompt] = useState(false);
  const [promptEditError, setPromptEditError] = useState<string | null>(null);

  // Second-pass answer verification ("Kiểm định") state
  const [isVerifying, setIsVerifying] = useState(false);
  const [isRegeneratingQuestion, setIsRegeneratingQuestion] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [showVerifiedDetail, setShowVerifiedDetail] = useState(false);

  const [showQuickTemplatePicker, setShowQuickTemplatePicker] = useState(false);
  const [filterTemplatesByLesson, setFilterTemplatesByLesson] = useState(true);
  const [showFigureCheckDetail, setShowFigureCheckDetail] = useState(false);
  const [showParamVariants, setShowParamVariants] = useState(false);
  const [showInlineParams, setShowInlineParams] = useState(true);
  const [inlineParams, setInlineParams] = useState<ThongSoGiaTri>(
    () => cauHoi.hinh?.thongSo ?? {},
  );
  const [inlineJsonBuffers, setInlineJsonBuffers] = useState<Record<string, string>>({});
  const [inlineParamError, setInlineParamError] = useState<string | null>(null);

  const latestQuestionRef = useRef(cauHoi);
  latestQuestionRef.current = cauHoi;

  const autoFixCountRef = useRef(0);
  const autoFixInFlightRef = useRef(false);
  const attemptedBrokenCodesRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    autoFixCountRef.current = 0;
    autoFixInFlightRef.current = false;
    attemptedBrokenCodesRef.current.clear();
    setAutoFixCount(0);
    setIsAutoFixing(false);
    setLastFixError(null);
    setPromptEditError(null);
    setIsVerifying(false);
    setVerifyError(null);
    setShowVerifiedDetail(false);
    setShowQuickTemplatePicker(false);
    setShowParamVariants(false);
    setInlineParamError(null);
    setInlineJsonBuffers({});
  }, [cauHoi.id]);

  const sampleParamVariants = useMemo(() => {
    if (!showParamVariants || !cauHoi.paramTemplate) return [];
    const seeds = ['xem-1', 'xem-2', 'xem-3', 'xem-4', 'xem-5'];
    return seeds.map((seed) => ({
      seed,
      instance: instantiate(cauHoi.paramTemplate!, seed),
    }));
  }, [showParamVariants, cauHoi.paramTemplate]);

  useEffect(() => {
    setInlineParams(cauHoi.hinh?.thongSo ?? {});
    setInlineJsonBuffers({});
    setInlineParamError(null);
  }, [cauHoi.id, cauHoi.hinh?.maMau, cauHoi.hinh?.thongSo]);

  // Draft state for inline editing
  const [draft, setDraft] = useState<CauHoi>(cauHoi);
  const [editJsonBuffers, setEditJsonBuffers] = useState<Record<string, string>>({});
  const [dungSaiFlags, setDungSaiFlags] = useState<boolean[]>(() =>
    parseDungSaiMap(cauHoi.dapAn),
  );
  const [editError, setEditError] = useState<string | null>(null);
  const [activeField, setActiveField] = useState<EditableFieldKey>('noiDung');
  const fieldRefs = useRef<
    Partial<Record<EditableFieldKey, HTMLTextAreaElement | HTMLInputElement | null>>
  >({});

  const handleRenderSuccess = useCallback(() => {
    setLastFixError(null);
  }, []);

  const handleRenderError = useCallback(
    async (errMsg: string) => {
      const current = latestQuestionRef.current;
      const hinh = current.hinh;
      setLastFixError(errMsg);

      const isCustom = hinh?.maMau === CUSTOM_TIKZ_CODE;
      const tikzCode = (hinh?.maTikZTuViet || '').trim();
      if (!isCustom || !tikzCode) return;
      if (
        !coTheTuSuaLoiTikZ(
          autoFixCountRef.current,
          autoFixInFlightRef.current,
          true,
        )
      ) {
        return;
      }
      if (attemptedBrokenCodesRef.current.has(tikzCode)) {
        return;
      }

      attemptedBrokenCodesRef.current.add(tikzCode);
      autoFixInFlightRef.current = true;
      const nextAttempt = autoFixCountRef.current + 1;
      autoFixCountRef.current = nextAttempt;
      setAutoFixCount(nextAttempt);
      setIsAutoFixing(true);

      try {
        const res = await fetch('/api/fix-tikz', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tikzCode,
            texPackages:
              typeof hinh?.texPackages === 'string'
                ? hinh.texPackages
                : hinh?.texPackages
                  ? JSON.stringify(hinh.texPackages)
                  : undefined,
            errorMessage: errMsg,
            questionText: current.noiDung,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || 'Không thể tự sửa mã TikZ.');
        }
        const fixedCode = lamSachMaTikZ(String(data?.maTikZTuViet || ''));
        if (!fixedCode) {
          throw new Error('Gemini trả về mã TikZ trống.');
        }

        const latestNow = latestQuestionRef.current;
        if (latestNow.hinh?.maMau === CUSTOM_TIKZ_CODE) {
          onSave(
            dongBoHinhVaFigure({
              ...latestNow,
              hinh: {
                ...latestNow.hinh,
                maTikZTuViet: fixedCode,
                texPackages: data?.texPackages ?? latestNow.hinh.texPackages,
                moTaHinh: data?.moTaHinh || latestNow.hinh.moTaHinh,
                canDuyet: true,
              },
            }),
          );
        }
      } catch (err) {
        setLastFixError(
          err instanceof Error
            ? `${errMsg}\n(Lỗi gọi Gemini sửa: ${err.message})`
            : errMsg,
        );
      } finally {
        autoFixInFlightRef.current = false;
        setIsAutoFixing(false);
      }
    },
    [onSave],
  );

  const handleEditByPrompt = useCallback(
    async (
      instruction: string,
      currentTikz: string,
      texPackages?: string | Record<string, string>,
    ): Promise<boolean> => {
      setPromptEditError(null);
      setIsEditingByPrompt(true);
      try {
        const res = await fetch('/api/edit-tikz', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            instruction,
            currentTikz,
            texPackages:
              typeof texPackages === 'string'
                ? texPackages
                : texPackages
                  ? JSON.stringify(texPackages)
                  : undefined,
            questionText: latestQuestionRef.current.noiDung,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || 'Không thể sửa hình theo yêu cầu.');
        }
        const editedCode = lamSachMaTikZ(String(data?.maTikZTuViet || ''));
        if (!editedCode) {
          throw new Error('Không nhận được mã TikZ hợp lệ sau khi sửa.');
        }

        autoFixCountRef.current = 0;
        attemptedBrokenCodesRef.current.clear();
        setAutoFixCount(0);
        setLastFixError(null);

        const latestNow = latestQuestionRef.current;
        onSave(
          dongBoHinhVaFigure({
            ...latestNow,
            hinh: {
              maMau: CUSTOM_TIKZ_CODE,
              thongSo: {},
              placement: latestNow.hinh?.placement,
              maTikZTuViet: editedCode,
              texPackages: data?.texPackages ?? texPackages,
              moTaHinh:
                data?.moTaHinh ||
                latestNow.hinh?.moTaHinh ||
                'Hình TikZ đã chỉnh sửa',
              canDuyet: true,
            },
          }),
        );
        return true;
      } catch (err) {
        setPromptEditError(
          err instanceof Error
            ? err.message
            : 'Đã xảy ra lỗi khi sửa hình bằng lời.',
        );
        return false;
      } finally {
        setIsEditingByPrompt(false);
      }
    },
    [onSave],
  );

  const handleSaveToBank = useCallback(
    (payload: SaveToBankPayload) => {
      if (!onSaveTemplateToBank) return;
      const savedMau = onSaveTemplateToBank(payload);
      const latestNow = latestQuestionRef.current;
      onSave(
        dongBoHinhVaFigure({
          ...latestNow,
          hinh: {
            maMau: savedMau.ma,
            thongSo: { tyLe: 1 },
            placement: latestNow.hinh?.placement,
            canDuyet: false,
          },
        }),
      );
    },
    [onSave, onSaveTemplateToBank],
  );

  const handleVerifyQuestion = useCallback(async () => {
    setVerifyError(null);
    setIsVerifying(true);
    try {
      const current = latestQuestionRef.current;
      const payload = {
        ...taoDuLieuGuiKiemDinh(current, monHienTai, extraTemplates),
        rateLimitPerMinute: verificationSettings?.rateLimitPerMinute,
        verifyModel: verificationSettings?.verifyModel,
      };
      const res = await fetch('/api/verify-question', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data?.error || 'Không thể kiểm định câu hỏi qua Gemini API.',
        );
      }

      const latestNow = latestQuestionRef.current;
      if (data?.unverified) {
        onSave({
          ...latestNow,
          kiemDinh: {
            trangThai: 'chua_kiem_dinh',
            dapAnKiemDinh: '',
            loiGiaiKiemDinh: '',
            lyDo: String(
              data?.reason || 'Chưa hoàn tất kiểm định, giữ ở trạng thái Chưa kiểm định.',
            ),
            thoiGian: new Date().toISOString(),
          },
          chatLuong: null,
        });
        return;
      }

      const dapAnKiemDinh = String(data?.dapAnKiemDinh || '').trim();
      const loiGiaiKiemDinh = String(data?.loiGiaiKiemDinh || '').trim();
      if (!dapAnKiemDinh) {
        onSave({
          ...latestNow,
          kiemDinh: {
            trangThai: 'chua_kiem_dinh',
            dapAnKiemDinh: '',
            loiGiaiKiemDinh: '',
            lyDo: 'Gemini chưa trả về đáp án kiểm định đầy đủ.',
            thoiGian: new Date().toISOString(),
          },
          chatLuong: null,
        });
        return;
      }

      const cmp = soSanhKiemDinhDocLap(latestNow, {
        dapAn: dapAnKiemDinh,
        finalValue: typeof data?.finalValue === 'number' ? data.finalValue : null,
        finalUnit: typeof data?.finalUnit === 'string' ? data.finalUnit : '',
        conclusion: typeof data?.conclusion === 'string' ? data.conclusion : '',
        duKienHopLe: true,
      });

      onSave({
        ...latestNow,
        kiemDinh: {
          trangThai: cmp.trangThai,
          dapAnKiemDinh,
          loiGiaiKiemDinh,
          finalValue: typeof data?.finalValue === 'number' ? data.finalValue : null,
          finalUnit: typeof data?.finalUnit === 'string' ? data.finalUnit : '',
          conclusion: typeof data?.conclusion === 'string' ? data.conclusion : '',
          lyDo: cmp.lyDo,
          hash: tinhMaBamKiemDinh(latestNow),
          thoiGian: new Date().toISOString(),
        },
        chatLuong: null,
      });
      setShowVerifiedDetail(false);
    } catch (err) {
      const latestNow = latestQuestionRef.current;
      onSave({
        ...latestNow,
        kiemDinh: {
          trangThai: 'chua_kiem_dinh',
          dapAnKiemDinh: '',
          loiGiaiKiemDinh: '',
          lyDo:
            err instanceof Error
              ? err.message
              : 'Lỗi kết nối khi kiểm định câu hỏi.',
          thoiGian: new Date().toISOString(),
        },
        chatLuong: null,
      });
    } finally {
      setIsVerifying(false);
    }
  }, [
    extraTemplates,
    monHienTai,
    onSave,
    verificationSettings?.rateLimitPerMinute,
    verificationSettings?.verifyModel,
  ]);

  const handleKeepSuspectOriginal = useCallback(() => {
    const latestNow = latestQuestionRef.current;
    if (!latestNow.kiemDinh) return;
    onSave({
      ...latestNow,
      kiemDinh: {
        ...latestNow.kiemDinh,
        trangThai: 'khop',
        hash: tinhMaBamKiemDinh(latestNow),
        giuNguyenBoiGiaoVien: true,
      },
      chatLuong: null,
    });
  }, [onSave]);

  const handleRegenerateSingleQuestion = useCallback(async () => {
    setVerifyError(null);
    setIsRegeneratingQuestion(true);
    try {
      const latestNow = latestQuestionRef.current;
      const res = await fetch('/api/regenerate-question', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: latestNow,
          reason:
            latestNow.kiemDinh?.lyDo ||
            'Chênh lệch kết quả số khi kiểm định độc lập, cần sinh lại câu hỏi mới cùng ô ma trận.',
          mon: monHienTai,
          rateLimitPerMinute: verificationSettings?.rateLimitPerMinute,
          verifyModel: verificationSettings?.verifyModel,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.question) {
        throw new Error(data?.error || 'Không thể sinh lại câu hỏi lúc này.');
      }
      onSave({
        ...data.question,
        id: latestNow.id,
        maOMaTran: latestNow.maOMaTran,
      });
    } catch (err) {
      setVerifyError(
        err instanceof Error
          ? err.message
          : 'Không thể sinh lại câu hỏi lúc này.',
      );
    } finally {
      setIsRegeneratingQuestion(false);
    }
  }, [
    monHienTai,
    onSave,
    verificationSettings?.rateLimitPerMinute,
    verificationSettings?.verifyModel,
  ]);

  const handleChooseOriginalSolution = useCallback(() => {
    const latestNow = latestQuestionRef.current;
    onSave({
      ...latestNow,
      kiemDinh: null,
      chatLuong: null,
    });
  }, [onSave]);

  const handleChooseVerifiedSolution = useCallback(() => {
    const latestNow = latestQuestionRef.current;
    if (!latestNow.kiemDinh) return;
    const nextDapAn = latestNow.kiemDinh.dapAnKiemDinh;
    onSave({
      ...latestNow,
      dapAn: nextDapAn,
      loiGiai: latestNow.kiemDinh.loiGiaiKiemDinh || latestNow.loiGiai,
      kiemDinh: {
        ...latestNow.kiemDinh,
        trangThai: 'khop',
        hash: tinhMaBamKiemDinh({
          noiDung: latestNow.noiDung,
          phuongAn: latestNow.phuongAn,
          dapAn: nextDapAn,
        }),
      },
      chatLuong: null,
    });
  }, [onSave]);

  const startEditing = () => {
    setDraft({
      ...cauHoi,
      phuongAn: [...cauHoi.phuongAn],
      hinh: cauHoi.hinh
        ? {
            ...cauHoi.hinh,
            thongSo: { ...cauHoi.hinh.thongSo },
          }
        : null,
    });
    setEditJsonBuffers({});
    setDungSaiFlags(parseDungSaiMap(cauHoi.dapAn));
    setEditError(null);
    setActiveField('noiDung');
    setIsEditing(true);
  };

  const cancelEditing = () => {
    setIsEditing(false);
    setEditError(null);
  };

  const handleInsertFormula = (snippet: string) => {
    const targetKey = activeField;
    const el = fieldRefs.current[targetKey];
    const selStart = el?.selectionStart ?? null;
    const selEnd = el?.selectionEnd ?? null;

    const applyTo = (currentVal: string) => {
      const { text, nextCursor } = chenCongThucVaoChuoi(
        currentVal,
        snippet,
        selStart,
        selEnd,
      );
      requestAnimationFrame(() => {
        const node = fieldRefs.current[targetKey];
        if (node) {
          node.focus();
          node.setSelectionRange(nextCursor, nextCursor);
        }
      });
      return text;
    };

    if (targetKey === 'noiDung') {
      setDraft((prev) => ({ ...prev, noiDung: applyTo(prev.noiDung) }));
    } else if (targetKey === 'dapAn') {
      setDraft((prev) => ({ ...prev, dapAn: applyTo(prev.dapAn) }));
    } else if (targetKey === 'loiGiai') {
      setDraft((prev) => ({ ...prev, loiGiai: applyTo(prev.loiGiai) }));
    } else if (targetKey.startsWith('pa_')) {
      const paIdx = Number(targetKey.split('_')[1]);
      setDraft((prev) => {
        const nextPa = [...prev.phuongAn];
        nextPa[paIdx] = applyTo(nextPa[paIdx] || '');
        return { ...prev, phuongAn: nextPa };
      });
    }
  };

  const handleTemplateChange = (maMau: string) => {
    setEditJsonBuffers({});
    if (!maMau) {
      setDraft((prev) => ({ ...prev, hinh: null }));
      return;
    }
    if (maMau === CUSTOM_TIKZ_CODE) {
      setDraft((prev) => ({
        ...prev,
        hinh: {
          maMau: CUSTOM_TIKZ_CODE,
          thongSo: {},
          placement: prev.hinh?.placement ?? 'right',
          maTikZTuViet:
            prev.hinh?.maTikZTuViet ||
            '\\begin{tikzpicture}\n  \\draw (0,0) -- (3,0) -- (1.5,2) -- cycle;\n\\end{tikzpicture}',
          texPackages: prev.hinh?.texPackages,
          moTaHinh: prev.hinh?.moTaHinh || 'Hình TikZ tự viết',
          canDuyet: true,
        },
      }));
      return;
    }
    const mau = timMauHinhTheoMa(maMau, extraTemplates);
    if (!mau) return;
    setDraft((prev) => ({
      ...prev,
      hinh: {
        maMau: mau.ma,
        thongSo: taoThongSoMacDinh(mau),
        placement: chuanHoaViTriHinh(undefined, mau.ma),
        canDuyet: false,
      },
    }));
  };

  const handleParamChange = (key: string, value: unknown) => {
    setDraft((prev) => {
      if (!prev.hinh) return prev;
      return {
        ...prev,
        hinh: {
          ...prev.hinh,
          thongSo: {
            ...prev.hinh.thongSo,
            [key]: value,
          },
        },
      };
    });
  };

  const lessonMeta = useMemo(
    () => (cauHoi.lessonId ? findLessonById(cauHoi.lessonId, 'Vật lí') : null),
    [cauHoi.lessonId],
  );
  const allowedLessonTags = useMemo(() => {
    if (cauHoi.lessonId) {
      const fromLib = figureLibraryForLesson(cauHoi.lessonId);
      if (fromLib.length > 0) return fromLib;
    }
    return lessonMeta?.lesson.tags ?? [];
  }, [cauHoi.lessonId, lessonMeta]);

  const recomputeQuestionWithFigureCheck = useCallback(
    (candidate: CauHoi): CauHoi => {
      const synced = dongBoHinhVaFigure(candidate);
      const figLibTemplates = getFigureLibraryCheckTemplates();
      const recheck = checkQuestionFigure(
        synced,
        allowedLessonTags.length > 0 ? allowedLessonTags : undefined,
        extraTemplates,
        lessonMeta ? figLibTemplates : undefined,
      );
      return {
        ...synced,
        figureCheck: recheck,
        needsReview:
          recheck.status === 'error' || Boolean(synced.hinh?.canDuyet),
      };
    },
    [allowedLessonTags, extraTemplates, lessonMeta],
  );

  const handleQuickTemplateChange = (maMau: string) => {
    setInlineJsonBuffers({});
    setInlineParamError(null);
    if (!maMau) {
      onSave(
        recomputeQuestionWithFigureCheck({
          ...cauHoi,
          hinh: null,
          figureRejected: undefined,
          kiemDinh: null,
          chatLuong: null,
        }),
      );
      setShowQuickTemplatePicker(false);
      return;
    }
    if (maMau === CUSTOM_TIKZ_CODE) {
      onSave(
        recomputeQuestionWithFigureCheck({
          ...cauHoi,
          hinh: {
            maMau: CUSTOM_TIKZ_CODE,
            thongSo: {},
            placement: cauHoi.hinh?.placement ?? 'right',
            maTikZTuViet:
              cauHoi.hinh?.maTikZTuViet ||
              '\\begin{tikzpicture}[>=Stealth, font=\\small]\n  \\draw (0,0) -- (3,0) -- (1.5,2) -- cycle;\n\\end{tikzpicture}',
            texPackages: cauHoi.hinh?.texPackages,
            moTaHinh: cauHoi.hinh?.moTaHinh || 'Hình TikZ tự viết',
            canDuyet: true,
          },
          figureRejected: undefined,
          kiemDinh: null,
          chatLuong: null,
        }),
      );
      setShowQuickTemplatePicker(false);
      return;
    }
    const mau = timMauHinhTheoMa(maMau, extraTemplates);
    if (!mau) return;
    onSave(
      recomputeQuestionWithFigureCheck({
        ...cauHoi,
        hinh: {
          maMau: mau.ma,
          thongSo: taoThongSoMacDinh(mau),
          placement: chuanHoaViTriHinh(cauHoi.hinh?.placement, mau.ma),
          canDuyet: false,
        },
        figureRejected: undefined,
        kiemDinh: null,
        chatLuong: null,
      }),
    );
    setShowQuickTemplatePicker(false);
    setShowInlineParams(true);
  };

  const handleInlineParamChange = (key: string, value: unknown) => {
    if (!cauHoi.hinh) return;
    const nextParams = { ...inlineParams, [key]: value };
    setInlineParams(nextParams);
    const check = hopNhatVaKiemTraThongSo(
      cauHoi.hinh.maMau,
      nextParams,
      extraTemplates,
    );
    if (!check.ketQua.hopLe) {
      setInlineParamError(check.ketQua.loi || 'Thông số hình chưa hợp lệ.');
      return;
    }
    setInlineParamError(null);
    onSave(
      recomputeQuestionWithFigureCheck({
        ...cauHoi,
        hinh: {
          ...cauHoi.hinh,
          thongSo: check.thongSo,
          canDuyet: false,
        },
        figureRejected: undefined,
        chatLuong: null,
      }),
    );
  };

  const handleInlinePlacementChange = (placement: ViTriHinh) => {
    if (!cauHoi.hinh) return;
    onSave(
      dongBoHinhVaFigure({
        ...cauHoi,
        hinh: {
          ...cauHoi.hinh,
          placement,
        },
      }),
    );
  };

  const handleSave = () => {
    if (!draft.noiDung.trim()) {
      setEditError('Nội dung câu hỏi không được để trống.');
      return;
    }

    let finalHinh: HinhCauHoi | null = draft.hinh;
    if (draft.hinh) {
      if (draft.hinh.maMau === CUSTOM_TIKZ_CODE) {
        const cleanedTikz = lamSachMaTikZ(draft.hinh.maTikZTuViet || '');
        if (!cleanedTikz) {
          setEditError('Mã TikZ tự viết không được để trống.');
          return;
        }
        if (cleanedTikz !== (cauHoi.hinh?.maTikZTuViet || '').trim()) {
          autoFixCountRef.current = 0;
          attemptedBrokenCodesRef.current.clear();
          setAutoFixCount(0);
          setLastFixError(null);
        }
        finalHinh = {
          maMau: CUSTOM_TIKZ_CODE,
          thongSo: {},
          placement: draft.hinh.placement ?? 'right',
          maTikZTuViet: cleanedTikz,
          texPackages:
            typeof draft.hinh.texPackages === 'string'
              ? chuanHoaTexPackages(draft.hinh.texPackages)
              : draft.hinh.texPackages,
          moTaHinh: draft.hinh.moTaHinh?.trim() || 'Hình TikZ tự viết',
          canDuyet: true,
        };
      } else {
        const check = hopNhatVaKiemTraThongSo(
          draft.hinh.maMau,
          draft.hinh.thongSo,
          extraTemplates,
        );
        if (!check.ketQua.hopLe) {
          setEditError(
            check.ketQua.loi || 'Thông số hình minh họa chưa hợp lệ.',
          );
          return;
        }
        finalHinh = {
          maMau: draft.hinh.maMau,
          thongSo: check.thongSo,
          placement: chuanHoaViTriHinh(draft.hinh.placement, draft.hinh.maMau),
          canDuyet: false,
        };
      }
    }

    const finalDapAn =
      draft.dang === 'dung_sai' ? formatDungSaiMap(dungSaiFlags) : draft.dapAn;

    onSave(
      recomputeQuestionWithFigureCheck({
        ...draft,
        noiDung: draft.noiDung.trim(),
        dapAn: finalDapAn.trim(),
        loiGiai: draft.loiGiai.trim(),
        hinh: finalHinh,
        figureRejected: undefined,
        kiemDinh: null,
        chatLuong: null,
      }),
    );
    setIsEditing(false);
    setEditError(null);
  };

  const liveQuality = useMemo(
    () => danhGiaChatLuongMotCau(cauHoi, index, extraTemplates),
    [cauHoi, index, extraTemplates],
  );

  const liveFigureCheck = useMemo(() => {
    if (cauHoi.hinh || cauHoi.figure) {
      return checkQuestionFigure(
        cauHoi,
        allowedLessonTags.length > 0 ? allowedLessonTags : undefined,
        extraTemplates,
      );
    }
    if (!cauHoi.figureCheck) return null;
    return {
      status: cauHoi.figureCheck.status,
      code: cauHoi.figureCheck.code || cauHoi.figureCheck.issues?.[0]?.code || 'OK',
      reasons:
        cauHoi.figureCheck.reasons ??
        (cauHoi.figureCheck.issues?.map((i) => i.msg) || []),
      issues: cauHoi.figureCheck.issues ?? [],
      suggest: cauHoi.figureCheck.suggest,
    };
  }, [
    cauHoi,
    allowedLessonTags,
    extraTemplates,
  ]);

  const allTemplates = layTatCaMauHinh(extraTemplates);
  const sortedTemplates = [...allTemplates].sort((a, b) => {
    if (a.mon === monHienTai && b.mon !== monHienTai) return -1;
    if (a.mon !== monHienTai && b.mon === monHienTai) return 1;
    return 0;
  });

  const pickerTemplates = useMemo(() => {
    if (allowedLessonTags.length > 0 && filterTemplatesByLesson) {
      const tagSet = new Set(allowedLessonTags);
      const matched = sortedTemplates.filter((m) => tagSet.has(m.ma));
      if (matched.length > 0) return matched;
    }
    return sortedTemplates;
  }, [allowedLessonTags, filterTemplatesByLesson, sortedTemplates]);

  if (isEditing) {
    const isCustomDraft = draft.hinh?.maMau === CUSTOM_TIKZ_CODE;
    const selectedMau =
      draft.hinh && !isCustomDraft
        ? timMauHinhTheoMa(draft.hinh.maMau, extraTemplates)
        : undefined;
    const paramValidation =
      draft.hinh && !isCustomDraft
        ? hopNhatVaKiemTraThongSo(
            draft.hinh.maMau,
            draft.hinh.thongSo,
            extraTemplates,
          )
        : null;

    return (
      <article
        className="surface-card border-blue-400 ring-2 ring-blue-500/15 p-5 sm:p-6"
        data-testid={`question-editor-${cauHoi.id}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
          <div className="text-sm font-semibold text-slate-900">
            <span>Đang chỉnh sửa Câu {index + 1}</span>
            <span className="mx-2 text-slate-400" aria-hidden="true">·</span>
            <span className="text-blue-700">{NHAN_DANG_CAU_HO[draft.dang]}</span>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor={`mucdo-${cauHoi.id}`} className="text-xs font-semibold text-slate-700">
              Mức độ:
            </label>
            <select
              id={`mucdo-${cauHoi.id}`}
              value={draft.mucDo}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, mucDo: e.target.value as MucDo }))
              }
              className="control-input px-2.5 py-1.5 text-xs font-semibold"
            >
              {DANH_SACH_MUC_DO.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Non-LaTeX quick formula bar */}
        <div className="mt-4 rounded-xl bg-slate-50/90 border border-slate-200/80 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <span className="text-xs font-semibold text-slate-800">
              Chèn nhanh công thức (không cần nhớ LaTeX)
            </span>
            <span className="text-xs text-slate-500">
              Nhấn vào ô nhập liệu rồi bấm nút mẫu để chèn
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {CONG_THUC_NHANH.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleInsertFormula(item.chen)}
                className="btn-secondary px-2.5 py-1.5 text-xs cursor-pointer"
              >
                <span>{item.nhan}</span>
                <span className="font-mono text-[11px] text-slate-400">{item.viDu}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Stem editor + live preview */}
        <div className="mt-4 space-y-2">
          <label
            htmlFor={`stem-${cauHoi.id}`}
            className="block text-sm font-medium text-slate-800"
          >
            Nội dung câu hỏi
          </label>
          <textarea
            id={`stem-${cauHoi.id}`}
            ref={(el) => {
              fieldRefs.current.noiDung = el;
            }}
            rows={3}
            value={draft.noiDung}
            onFocus={() => setActiveField('noiDung')}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, noiDung: e.target.value }))
            }
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none"
          />
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5">
            <p className="text-xs font-medium text-slate-500 mb-1">
              Xem trước hiển thị KaTeX:
            </p>
            <div className="text-sm text-slate-900 leading-relaxed">
              <MathText text={draft.noiDung || 'Chưa có nội dung'} />
            </div>
          </div>
        </div>

        {/* Options editor by type */}
        {draft.dang === 'nhieu_lua_chon' && (
          <div className="mt-4 space-y-2.5">
            <span className="block text-sm font-medium text-slate-800">
              Các phương án lựa chọn &amp; Đáp án đúng
            </span>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {['A', 'B', 'C', 'D'].map((letter, idx) => {
                const key = `pa_${idx}` as EditableFieldKey;
                const isRight = draft.dapAn.trim().toUpperCase() === letter;
                return (
                  <div
                    key={letter}
                    className={`rounded-lg border p-2.5 ${
                      isRight
                        ? 'border-emerald-300 bg-emerald-50/40'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor={`opt-${cauHoi.id}-${letter}`}
                        className="text-xs font-semibold text-slate-700"
                      >
                        Phương án {letter}
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({ ...prev, dapAn: letter }))
                        }
                        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          isRight
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {isRight && <Check className="w-3 h-3" aria-hidden="true" />}
                        {isRight ? 'Đáp án đúng' : 'Chọn làm đáp án'}
                      </button>
                    </div>
                    <input
                      id={`opt-${cauHoi.id}-${letter}`}
                      ref={(el) => {
                        fieldRefs.current[key] = el;
                      }}
                      type="text"
                      value={draft.phuongAn[idx] ?? ''}
                      onFocus={() => setActiveField(key)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDraft((prev) => {
                          const next = [...prev.phuongAn];
                          next[idx] = val;
                          return { ...prev, phuongAn: next };
                        });
                      }}
                      className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none"
                    />
                    <div className="mt-1.5 text-xs text-slate-700">
                      <MathText text={draft.phuongAn[idx] ?? ''} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {draft.dang === 'dung_sai' && (
          <div className="mt-4 space-y-2.5">
            <span className="block text-sm font-medium text-slate-800">
              4 mệnh đề Đúng / Sai
            </span>
            <div className="space-y-2.5">
              {['a', 'b', 'c', 'd'].map((lbl, idx) => {
                const key = `pa_${idx}` as EditableFieldKey;
                const isTrue = dungSaiFlags[idx] ?? false;
                return (
                  <div
                    key={lbl}
                    className="rounded-lg border border-slate-200 bg-white p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <label
                        htmlFor={`tf-${cauHoi.id}-${lbl}`}
                        className="text-xs font-semibold text-slate-700"
                      >
                        Mệnh đề {lbl})
                      </label>
                      <div className="flex items-center gap-1 rounded-md bg-slate-100 p-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            setDungSaiFlags((prev) =>
                              prev.map((v, i) => (i === idx ? true : v)),
                            )
                          }
                          className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                            isTrue
                              ? 'bg-emerald-600 text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Đúng
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDungSaiFlags((prev) =>
                              prev.map((v, i) => (i === idx ? false : v)),
                            )
                          }
                          className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                            !isTrue
                              ? 'bg-amber-600 text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Sai
                        </button>
                      </div>
                    </div>
                    <input
                      id={`tf-${cauHoi.id}-${lbl}`}
                      ref={(el) => {
                        fieldRefs.current[key] = el;
                      }}
                      type="text"
                      value={draft.phuongAn[idx] ?? ''}
                      onFocus={() => setActiveField(key)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDraft((prev) => {
                          const next = [...prev.phuongAn];
                          next[idx] = val;
                          return { ...prev, phuongAn: next };
                        });
                      }}
                      className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none"
                    />
                    <div className="mt-1.5 text-xs text-slate-700">
                      <MathText text={draft.phuongAn[idx] ?? ''} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {(draft.dang === 'tra_loi_ngan' || draft.dang === 'tu_luan') && (
          <div className="mt-4 space-y-1.5">
            <label
              htmlFor={`ans-${cauHoi.id}`}
              className="block text-sm font-medium text-slate-800"
            >
              {draft.dang === 'tra_loi_ngan'
                ? 'Đáp án trả lời ngắn'
                : 'Đáp số / Ý chính chấm điểm'}
            </label>
            <input
              id={`ans-${cauHoi.id}`}
              ref={(el) => {
                fieldRefs.current.dapAn = el;
              }}
              type="text"
              value={draft.dapAn}
              onFocus={() => setActiveField('dapAn')}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, dapAn: e.target.value }))
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none"
            />
          </div>
        )}

        {/* Diagram Editor */}
        <div className="mt-5 pt-4 border-t border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor={`diagram-${cauHoi.id}`}
              className="text-sm font-medium text-slate-800"
            >
              Hình minh họa (từ Kho mẫu hình)
            </label>
            <select
              id={`diagram-${cauHoi.id}`}
              value={draft.hinh?.maMau ?? ''}
              onChange={(e) => handleTemplateChange(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800 focus:border-sky-600 focus:outline-none"
            >
              <option value="">Không dùng hình minh họa</option>
              <option value={CUSTOM_TIKZ_CODE}>
                Hình TikZ tự viết ({CUSTOM_TIKZ_CODE})
              </option>
              {sortedTemplates.map((m) => (
                <option key={m.ma} value={m.ma}>
                  [{m.mon}] {m.ten} ({m.ma})
                </option>
              ))}
            </select>
          </div>

          {draft.hinh && (
            <div className="flex flex-wrap items-center gap-3 rounded-lg bg-slate-50 px-3 py-2 border border-slate-200">
              <span className="text-xs font-semibold text-slate-700">
                Vị trí đặt hình trong file .tex:
              </span>
              <select
                value={chuanHoaViTriHinh(draft.hinh.placement, draft.hinh.maMau)}
                onChange={(e) =>
                  setDraft((prev) =>
                    prev.hinh
                      ? { ...prev, hinh: { ...prev.hinh, placement: e.target.value as ViTriHinh } }
                      : prev,
                  )
                }
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 focus:border-sky-600 focus:outline-none"
              >
                <option value="right">Bên phải đề bài (right · minipage)</option>
                <option value="below">Bên dưới đề bài (below · center)</option>
              </select>
            </div>
          )}

          {isCustomDraft && draft.hinh && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
              <div className="space-y-3">
                <div>
                  <label
                    htmlFor={`custom-desc-${cauHoi.id}`}
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Mô tả ngắn hình
                  </label>
                  <input
                    id={`custom-desc-${cauHoi.id}`}
                    type="text"
                    value={draft.hinh.moTaHinh || ''}
                    onChange={(e) =>
                      setDraft((prev) =>
                        prev.hinh
                          ? { ...prev, hinh: { ...prev.hinh, moTaHinh: e.target.value } }
                          : prev,
                      )
                    }
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor={`custom-pkg-${cauHoi.id}`}
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Gói TeX bổ sung (tùy chọn: circuitikz, chemfig, tkz-tab)
                  </label>
                  <input
                    id={`custom-pkg-${cauHoi.id}`}
                    type="text"
                    value={
                      typeof draft.hinh.texPackages === 'string'
                        ? draft.hinh.texPackages
                        : ''
                    }
                    onChange={(e) =>
                      setDraft((prev) =>
                        prev.hinh
                          ? { ...prev, hinh: { ...prev.hinh, texPackages: e.target.value } }
                          : prev,
                      )
                    }
                    placeholder="Để trống nếu dùng TikZ cơ bản"
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-mono text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor={`custom-tikz-${cauHoi.id}`}
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Mã TikZ tự viết (chỉ dùng ký hiệu và số)
                  </label>
                  <textarea
                    id={`custom-tikz-${cauHoi.id}`}
                    rows={6}
                    value={draft.hinh.maTikZTuViet || ''}
                    onChange={(e) =>
                      setDraft((prev) =>
                        prev.hinh
                          ? { ...prev, hinh: { ...prev.hinh, maTikZTuViet: e.target.value } }
                          : prev,
                      )
                    }
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-mono text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(draft.hinh.canDuyet)}
                    onChange={(e) =>
                      setDraft((prev) =>
                        prev.hinh
                          ? { ...prev, hinh: { ...prev.hinh, canDuyet: e.target.checked } }
                          : prev,
                      )
                    }
                    className="h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                  />
                  <span>Gắn nhãn Cần duyệt</span>
                </label>
              </div>

              <DiagramPreview
                maMau={draft.hinh.maMau}
                thongSo={draft.hinh.thongSo as ThongSoGiaTri}
                hinh={draft.hinh}
                extraTemplates={extraTemplates}
                monMacDinh={monHienTai}
              />
            </div>
          )}

          {selectedMau && draft.hinh && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
              <div className="space-y-3">
                <p className="text-xs text-slate-500">
                  Điều kiện hợp lệ: {selectedMau.moTaDieuKien}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {selectedMau.thongSo.map((def) => {
                    const val = draft.hinh?.thongSo[def.key] ?? def.macDinh;
                    const inputId = `param-${cauHoi.id}-${def.key}`;
                    if (def.kieu === 'boolean') {
                      return (
                        <label
                          key={def.key}
                          htmlFor={inputId}
                          className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800 sm:col-span-2 cursor-pointer"
                        >
                          <input
                            id={inputId}
                            type="checkbox"
                            checked={Boolean(val)}
                            onChange={(e) =>
                              handleParamChange(def.key, e.target.checked)
                            }
                            className="h-4 w-4 rounded border-slate-300 text-sky-700 focus:ring-sky-600"
                          />
                          <span>{def.ten}</span>
                        </label>
                      );
                    }
                    if (def.kieu === 'json') {
                      const serialized =
                        typeof val === 'string' ? val : JSON.stringify(val);
                      const bufVal = editJsonBuffers[def.key] ?? serialized;
                      return (
                        <div key={def.key} className="sm:col-span-2">
                          <label
                            htmlFor={inputId}
                            className="block text-xs font-medium text-slate-700 mb-1"
                          >
                            {def.ten} (JSON)
                          </label>
                          <textarea
                            id={inputId}
                            rows={2}
                            value={bufVal}
                            onChange={(e) => {
                              const rawTxt = e.target.value;
                              setEditJsonBuffers((prev) => ({ ...prev, [def.key]: rawTxt }));
                              try {
                                handleParamChange(def.key, JSON.parse(rawTxt));
                              } catch {
                                handleParamChange(def.key, rawTxt);
                              }
                            }}
                            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-mono text-slate-900 focus:border-sky-600 focus:outline-none"
                          />
                        </div>
                      );
                    }
                    return (
                      <div key={def.key}>
                        <label
                          htmlFor={inputId}
                          className="block text-xs font-medium text-slate-700 mb-1"
                        >
                          {def.ten}
                          {def.donVi ? ` (${def.donVi})` : ''}
                        </label>
                        <input
                          id={inputId}
                          type={def.kieu === 'number' ? 'number' : 'text'}
                          step={def.step ?? 'any'}
                          value={String(val)}
                          onChange={(e) => {
                            if (def.kieu === 'number') {
                              const parsed = e.target.value === '' ? NaN : Number(e.target.value);
                              handleParamChange(def.key, parsed);
                            } else {
                              handleParamChange(def.key, e.target.value);
                            }
                          }}
                          className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm font-mono tabular-nums text-slate-900 focus:border-sky-600 focus:outline-none"
                        />
                      </div>
                    );
                  })}
                </div>
                {paramValidation && !paramValidation.ketQua.hopLe && (
                  <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
                    <span>{paramValidation.ketQua.loi}</span>
                  </div>
                )}
              </div>

              <DiagramPreview
                maMau={draft.hinh.maMau}
                thongSo={draft.hinh.thongSo as ThongSoGiaTri}
                hinh={draft.hinh}
                extraTemplates={extraTemplates}
                monMacDinh={monHienTai}
              />
            </div>
          )}
        </div>

        {/* Solution editor */}
        <div className="mt-4 pt-4 border-t border-slate-200 space-y-2">
          <label
            htmlFor={`sol-${cauHoi.id}`}
            className="block text-sm font-medium text-slate-800"
          >
            Lời giải chi tiết
          </label>
          <textarea
            id={`sol-${cauHoi.id}`}
            ref={(el) => {
              fieldRefs.current.loiGiai = el;
            }}
            rows={3}
            value={draft.loiGiai}
            onFocus={() => setActiveField('loiGiai')}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, loiGiai: e.target.value }))
            }
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none"
          />
          {draft.loiGiai && (
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5">
              <p className="text-xs font-medium text-slate-500 mb-1">
                Xem trước lời giải:
              </p>
              <div className="text-sm text-slate-800 leading-relaxed">
                <MathText text={draft.loiGiai} />
              </div>
            </div>
          )}
        </div>

        {(draft.maOMaTran || draft.nguonTaiLieu || draft.ngoaiTaiLieu) && (
          <div className="mt-4 pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Mã ô ma trận
              </label>
              <input
                type="text"
                value={draft.maOMaTran || ''}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, maOMaTran: e.target.value }))
                }
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-mono text-slate-900 focus:border-sky-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nguồn trong tài liệu
              </label>
              <input
                type="text"
                value={draft.nguonTaiLieu || ''}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, nguonTaiLieu: e.target.value }))
                }
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
              />
            </div>
            <div className="flex items-end pb-1.5">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-amber-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(draft.ngoaiTaiLieu)}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, ngoaiTaiLieu: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                />
                <span>Gắn cờ vàng (ngoài tài liệu)</span>
              </label>
            </div>
          </div>
        )}

        {editError && (
          <div
            role="alert"
            className="mt-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" aria-hidden="true" />
            <span>{editError}</span>
          </div>
        )}

        <div className="mt-5 pt-4 border-t border-slate-200 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={cancelEditing}
            className="btn-secondary px-4 py-2 text-sm cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
            Hủy
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="btn-primary px-4 py-2 text-sm cursor-pointer"
          >
            <Save className="w-4 h-4" aria-hidden="true" />
            Lưu thay đổi
          </button>
        </div>
      </article>
    );
  }

  // ==================== VIEW MODE ====================
  const correctLetter = cauHoi.dapAn.trim().toUpperCase();
  const tfFlags = cauHoi.dang === 'dung_sai' ? parseDungSaiMap(cauHoi.dapAn) : [];

  return (
    <article
      className="surface-card p-5 sm:p-6 transition-colors hover:border-blue-200/90"
      data-testid={`question-card-${cauHoi.id}`}
    >
      {/* Top quiet unboxed metadata row */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span className="font-bold text-slate-900 text-sm tabular-nums">
            Câu {index + 1}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-semibold text-blue-700">
            {NHAN_DANG_CAU_HO[cauHoi.dang]}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-medium text-slate-600">{cauHoi.mucDo}</span>
          {cauHoi.maOMaTran && (
            <>
              <span aria-hidden="true">·</span>
              <span
                data-testid="matrix-cell-code"
                className="font-mono font-semibold text-indigo-700"
              >
                Ô: {cauHoi.maOMaTran}
              </span>
            </>
          )}
          {(lessonMeta?.shortLabel || cauHoi.lessonTitle) && (
            <>
              <span aria-hidden="true">·</span>
              <span
                data-testid="lesson-label-badge"
                title={cauHoi.lessonTitle || lessonMeta?.displayLabel}
                className="inline-flex items-center rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-900 max-w-[260px] truncate"
              >
                {lessonMeta?.shortLabel || cauHoi.lessonTitle}
              </span>
            </>
          )}
          {cauHoi.hinh && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-slate-500">
                Hình: {cauHoi.hinh.maMau}
              </span>
              {cauHoi.hinh.canDuyet && (
                <span className="inline-flex items-center rounded-md border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800">
                  Cần duyệt
                </span>
              )}
            </>
          )}
          {(cauHoi.needsReview || cauHoi.figureRejected) && !cauHoi.hinh?.canDuyet && (
            <>
              <span aria-hidden="true">·</span>
              <span
                data-testid="figure-needs-review-badge"
                className="inline-flex items-center rounded-md border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-900"
              >
                Cần duyệt
              </span>
            </>
          )}
          {cauHoi.ngoaiTaiLieu && (
            <>
              <span aria-hidden="true">·</span>
              <span
                data-testid="outside-doc-flag"
                title={cauHoi.ghiChuPhamVi || 'Câu hỏi có sử dụng kiến thức ngoài tài liệu'}
                className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-100/90 px-2 py-0.5 text-[11px] font-semibold text-amber-900"
              >
                <Flag className="w-3 h-3 text-amber-700" aria-hidden="true" />
                Ngoài tài liệu
              </span>
            </>
          )}
          {cauHoi.kiemDinh && (
            <>
              <span aria-hidden="true">·</span>
              {cauHoi.kiemDinh.trangThai === 'khop' || cauHoi.kiemDinh.giuNguyenBoiGiaoVien ? (
                <span
                  data-testid="verify-badge-khop"
                  className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800"
                >
                  <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                  Khớp
                </span>
              ) : cauHoi.kiemDinh.trangThai === 'chua_kiem_dinh' ? (
                <span
                  data-testid="verify-badge-chua-kiem-dinh"
                  className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900"
                >
                  <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                  Chưa kiểm định
                </span>
              ) : cauHoi.kiemDinh.trangThai === 'nghi_ngo' ? (
                <span
                  data-testid="verify-badge-nghi-ngo"
                  className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900"
                >
                  <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                  Nghi ngờ
                </span>
              ) : (
                <span
                  data-testid="verify-badge-lech"
                  className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-800"
                >
                  <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                  Lệch đáp án
                </span>
              )}
            </>
          )}
          {cauHoi.paramTemplate && (
            <>
              <span aria-hidden="true">·</span>
              <span
                data-testid="param-template-badge"
                className="inline-flex items-center gap-1 rounded-md border border-teal-300 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-900"
              >
                Đáp án tính bằng code ✔
              </span>
            </>
          )}
          {!cauHoi.paramTemplate && cauHoi.chuaThamSoHoa && (
            <>
              <span aria-hidden="true">·</span>
              <span
                data-testid="param-failed-badge"
                title={
                  cauHoi.paramTemplateErrors?.join('\n') ||
                  'Mẫu tham số hóa chưa hợp lệ'
                }
                className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900"
              >
                Chưa tham số hóa
              </span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span
            data-testid={`quality-badge-${liveQuality.trangThai}`}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
              liveQuality.trangThai === 'xanh'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                : liveQuality.trangThai === 'vang'
                  ? 'border-amber-300 bg-amber-50 text-amber-900'
                  : 'border-rose-300 bg-rose-50 text-rose-800'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                liveQuality.trangThai === 'xanh'
                  ? 'bg-emerald-600'
                  : liveQuality.trangThai === 'vang'
                    ? 'bg-amber-500'
                    : 'bg-rose-600'
              }`}
              aria-hidden="true"
            />
            {liveQuality.nhanTrangThai === 'chua_kiem_dinh'
              ? 'Chưa kiểm định'
              : liveQuality.nhanTrangThai === 'nghi_ngo'
                ? 'Nghi ngờ'
                : liveQuality.trangThai === 'xanh'
                  ? 'Đạt'
                  : liveQuality.trangThai === 'vang'
                    ? 'Cần xem'
                    : 'Lỗi'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleVerifyQuestion()}
            disabled={isVerifying}
            aria-label={`Kiểm định Câu ${index + 1}`}
            className="btn-tint-blue px-3 py-1.5 text-xs cursor-pointer"
          >
            {isVerifying ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                Đang kiểm định...
              </>
            ) : (
              <>
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                Kiểm định
              </>
            )}
          </button>
          {onSaveStyleSample && (
            <button
              type="button"
              data-testid={`save-style-sample-${cauHoi.id}`}
              onClick={() => onSaveStyleSample(cauHoi)}
              disabled={isStyleSample}
              aria-label={`Dùng Câu ${index + 1} làm mẫu phong cách`}
              className="btn-secondary px-2.5 py-1.5 text-xs cursor-pointer"
            >
              {isStyleSample ? (
                <>
                  <BookmarkCheck className="w-3.5 h-3.5 text-ok-hover" aria-hidden="true" />
                  Đã lưu mẫu
                </>
              ) : (
                <>
                  <Bookmark className="w-3.5 h-3.5 text-ink-2" aria-hidden="true" />
                  Dùng làm mẫu phong cách
                </>
              )}
            </button>
          )}
          {doiCau && (
            <button
              type="button"
              onClick={() => setShowDoiCau((v) => !v)}
              aria-label={`Đổi Câu ${index + 1}`}
              aria-expanded={showDoiCau}
              data-testid="doi-cau-mo"
              className="btn-tint-blue px-3 py-1.5 text-xs cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Đổi câu hỏi
            </button>
          )}
          <button
            type="button"
            onClick={startEditing}
            aria-label={`Sửa Câu ${index + 1}`}
            className="btn-secondary px-3 py-1.5 text-xs cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
            Sửa câu hỏi
          </button>
          <button
            type="button"
            onClick={() => onDelete(cauHoi.id)}
            aria-label={`Xóa Câu ${index + 1}`}
            className="btn-danger-ghost px-2.5 py-1.5 text-xs cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            Xóa
          </button>
        </div>
      </div>

      {redTeamFindings.length > 0 && (
        <div
          data-testid={`red-team-chips-${cauHoi.id}`}
          className="mt-3 flex flex-wrap items-center gap-2"
        >
          {redTeamFindings.map((f, fIdx) => (
            <span
              key={`${f.loai}-${fIdx}`}
              title={f.moTa}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-warn-soft px-2.5 py-1 text-[11px] font-medium text-warn-ink"
            >
              <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
              <strong className="font-semibold">{NHAN_LOAI_RED_TEAM[f.loai]}:</strong>
              <span className="max-w-[260px] truncate">{f.moTa}</span>
              {onDismissRedTeam && (
                <button
                  type="button"
                  onClick={() => onDismissRedTeam(cauHoi.id, fIdx)}
                  aria-label="Bỏ qua cảnh báo đọc soát"
                  className="ml-0.5 rounded px-1 hover:bg-amber-200/70 cursor-pointer"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
            </span>
          ))}
        </div>
      )}

      {cauHoi.paramTemplate && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-teal-200 bg-teal-50/50 px-3 py-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="open-param-variants-btn"
              aria-expanded={showParamVariants}
              onClick={() => setShowParamVariants((v) => !v)}
              className="btn-secondary px-2.5 py-1 text-xs cursor-pointer border-teal-300 text-teal-900 hover:bg-teal-100/70"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
              Biến thể số liệu
            </button>
            <button
              type="button"
              data-testid="disable-param-template-btn"
              onClick={() => {
                setShowParamVariants(false);
                onSave({
                  ...cauHoi,
                  paramTemplate: undefined,
                  chuaThamSoHoa: false,
                  paramTemplateErrors: undefined,
                });
              }}
              className="btn-danger-ghost px-2.5 py-1 text-xs cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              Tắt tham số hóa
            </button>
          </div>
          <span className="text-[11px] text-teal-800">
            Công thức: <code className="font-mono font-semibold">{cauHoi.paramTemplate.answerExpr}</code>
            {cauHoi.paramTemplate.unit ? ` (${cauHoi.paramTemplate.unit})` : ''}
          </span>
        </div>
      )}

      {showParamVariants && cauHoi.paramTemplate && (
        <div
          data-testid="param-variants-panel"
          className="mt-2 rounded-xl border border-teal-200 bg-white p-3.5 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-bold text-slate-900">
              5 biến thể số liệu mẫu (tính đáp án bằng code)
            </h4>
            <button
              type="button"
              onClick={() => setShowParamVariants(false)}
              className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Đóng
            </button>
          </div>
          <div className="space-y-2">
            {sampleParamVariants.map(({ seed, instance }, sampleIdx) => (
              <div
                key={seed}
                data-testid={`param-sample-${seed}`}
                className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-teal-900 tabular-nums">
                    Mẫu {sampleIdx + 1} · <span className="font-mono text-[11px]">{seed}</span>
                  </span>
                  {instance ? (
                    <span className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 tabular-nums">
                      Đáp án: {instance.dapAn}
                      {cauHoi.paramTemplate?.dang === 'nhieu_lua_chon' && (
                        <span className="font-normal text-emerald-700">
                          ({instance.answerText}
                          {cauHoi.paramTemplate.unit ? ` ${cauHoi.paramTemplate.unit}` : ''})
                        </span>
                      )}
                    </span>
                  ) : (
                    <span className="text-[11px] font-semibold text-amber-800">
                      Không sinh được biến thể hợp lệ
                    </span>
                  )}
                </div>
                {instance && (
                  <>
                    <div className="text-slate-800 leading-relaxed">
                      <MathText text={instance.stem} />
                    </div>
                    {instance.options && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-0.5">
                        {instance.options.map((opt, oIdx) => {
                          const letter = ['A', 'B', 'C', 'D'][oIdx] ?? String(oIdx + 1);
                          const isCorrect = instance.correctIndex === oIdx;
                          return (
                            <div
                              key={letter}
                              className={`rounded border px-2 py-1 text-[11px] ${
                                isCorrect
                                  ? 'border-emerald-300 bg-emerald-50 font-semibold text-emerald-900'
                                  : 'border-slate-200 bg-white text-slate-700'
                              }`}
                            >
                              <span className="font-semibold mr-1">{letter}.</span>
                              <MathText text={opt} />
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {Object.keys(instance.figureParams).length > 0 && (
                      <div className="text-[11px] text-slate-500 font-mono">
                        Tham số hình: {Object.entries(instance.figureParams).map(([k, v]) => `${k}=${String(v)}`).join(', ')}
                      </div>
                    )}
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {trangThaiDapAnAI(cauHoi) === 'cho_duyet' && cauHoi.dapAnAI && (
        <div
          data-testid="dap-an-ai-cho-duyet"
          className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950"
        >
          <span className="min-w-0 flex-1">
            <b>Đáp án do AI đề xuất, chưa duyệt.</b>{' '}
            {cauHoi.dapAnAI.khop === true
              ? 'Hai lượt AI giải độc lập cho kết quả khớp nhau.'
              : cauHoi.dapAnAI.soLuotGiai === 1
                ? 'AI mới giải một lượt.'
                : 'Chưa đối chiếu tự động được giữa hai lượt giải.'}{' '}
            Thầy cô kiểm tra rồi bấm Duyệt (hoặc Sửa câu hỏi để đổi).
          </span>
          <button
            type="button"
            onClick={() => onSave(duyetDapAnAI(cauHoi))}
            data-testid="dap-an-ai-duyet"
            className="btn-tint-emerald px-3 py-1.5 text-xs cursor-pointer"
          >
            Duyệt đáp án
          </button>
        </div>
      )}

      {doiCau && showDoiCau && (
        <DoiCauHoiPanel
          cauHoi={cauHoi}
          chiSo={index}
          nhomChuDe={doiCau.nhomChuDe}
          sinhCauMoi={doiCau.sinhCauMoi}
          onApDung={(q) => onSave(q)}
          onDong={() => setShowDoiCau(false)}
        />
      )}
      {liveQuality.loi.length > 0 && (
        <div
          role="alert"
          data-testid="question-quality-errors"
          className="mt-3 rounded-lg border border-rose-200 bg-rose-50/90 px-3 py-2 text-xs text-rose-900 space-y-1"
        >
          <div className="flex items-center gap-1.5 font-semibold">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-600" aria-hidden="true" />
            <span>Lỗi Cổng kiểm tra chất lượng:</span>
          </div>
          <ul className="list-disc pl-5 space-y-0.5">
            {liveQuality.loi.map((errMsg, errIdx) => (
              <li key={errIdx}>{errMsg}</li>
            ))}
          </ul>
        </div>
      )}

      {verifyError && (
        <div
          role="alert"
          className="mt-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
        >
          <AlertCircle className="w-4 h-4 shrink-0 text-red-600" aria-hidden="true" />
          <span>{verifyError}</span>
        </div>
      )}

      {(cauHoi.nguonTaiLieu || cauHoi.source || cauHoi.ghiChuPhamVi) && (
        <div
          data-testid="source-attribution-bar"
          className={`mt-3 rounded-lg border px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2 ${
            cauHoi.ngoaiTaiLieu
              ? 'border-amber-200 bg-amber-50/70 text-amber-950'
              : 'border-slate-200 bg-slate-50/70 text-slate-700'
          }`}
        >
          {(cauHoi.nguonTaiLieu || cauHoi.source) && (
            <span>
              <strong className="font-semibold">Nguồn:</strong>{' '}
              {cauHoi.nguonTaiLieu || cauHoi.source}
            </span>
          )}
          {cauHoi.ngoaiTaiLieu && cauHoi.ghiChuPhamVi && (
            <span className="text-amber-900">
              <strong>Lưu ý mở rộng:</strong> {cauHoi.ghiChuPhamVi}
            </span>
          )}
        </div>
      )}

      {/* Stem + optional Diagram */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
        <div className={cauHoi.hinh ? 'lg:col-span-7' : 'lg:col-span-12'}>
          <div className="text-[15px] leading-relaxed text-slate-900">
            <MathText text={cauHoi.noiDung} />
          </div>

          {/* Options */}
          {cauHoi.dang === 'nhieu_lua_chon' && (
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {cauHoi.phuongAn.map((pa, i) => {
                const letter = ['A', 'B', 'C', 'D'][i] ?? String(i + 1);
                const isCorrect = correctLetter === letter;
                return (
                  <div
                    key={letter}
                    className={`flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-sm ${
                      isCorrect
                        ? 'border-emerald-300 bg-emerald-50/60 text-slate-900'
                        : 'border-slate-200 bg-slate-50/40 text-slate-800'
                    }`}
                  >
                    <span className="font-semibold shrink-0 text-slate-900">
                      {letter}.
                    </span>
                    <div className="flex-1 min-w-0">
                      <MathText text={pa} />
                    </div>
                    {isCorrect && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 shrink-0">
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        Đúng
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {cauHoi.dang === 'dung_sai' && (
            <div className="mt-4 space-y-2">
              {cauHoi.phuongAn.map((pa, i) => {
                const isTrue = tfFlags[i] ?? false;
                return (
                  <div
                    key={i}
                    className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/40 px-3 py-2.5 text-sm"
                  >
                    <div className="flex-1 min-w-0 text-slate-800">
                      <MathText text={pa} />
                    </div>
                    <span
                      className={`text-xs font-semibold shrink-0 ${
                        isTrue ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {isTrue ? 'Đúng' : 'Sai'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {(cauHoi.dang === 'tra_loi_ngan' || cauHoi.dang === 'tu_luan') && (
            <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50/50 px-3.5 py-2.5 text-sm">
              <span className="font-semibold text-emerald-900 mr-2">
                {cauHoi.dang === 'tra_loi_ngan'
                  ? 'Đáp án ngắn:'
                  : 'Đáp số / Ý chính:'}
              </span>
              <span className="text-slate-900">
                <MathText text={cauHoi.dapAn} />
              </span>
            </div>
          )}
        </div>

        {cauHoi.hinh ? (
          <div className="lg:col-span-5 space-y-2.5">
            <DiagramPreview
              maMau={cauHoi.hinh.maMau}
              thongSo={cauHoi.hinh.thongSo}
              hinh={cauHoi.hinh}
              extraTemplates={extraTemplates}
              monMacDinh={monHienTai}
              isAutoFixing={isAutoFixing}
              autoFixAttempt={autoFixCount}
              lastFixError={lastFixError}
              isEditingByPrompt={isEditingByPrompt}
              promptEditError={promptEditError}
              onRenderSuccess={handleRenderSuccess}
              onRenderError={handleRenderError}
              onEditByPrompt={handleEditByPrompt}
              onSaveToBank={
                onSaveTemplateToBank ? handleSaveToBank : undefined
              }
            />

            {/* Clickable figure-match status bar */}
            {(() => {
              const mauMeta = timMauHinhTheoMa(cauHoi.hinh.maMau, extraTemplates);
              const tplName = mauMeta?.ten || cauHoi.hinh.maMau;
              const checkStatus = liveFigureCheck?.status || 'ok';
              const statusText =
                checkStatus === 'error'
                  ? 'Lỗi'
                  : checkStatus === 'warn'
                    ? 'Kiểm tra hình'
                    : 'OK';
              const barStyle =
                checkStatus === 'error'
                  ? 'border-rose-300 bg-rose-50 text-rose-900'
                  : checkStatus === 'warn'
                    ? 'border-amber-300 bg-amber-50 text-amber-950'
                    : 'border-emerald-200 bg-emerald-50/70 text-emerald-900';

              return (
                <div className="space-y-1.5">
                  <button
                    type="button"
                    data-testid="figure-status-bar"
                    aria-expanded={showFigureCheckDetail}
                    onClick={() => setShowFigureCheckDetail((v) => !v)}
                    className={`w-full rounded-lg border px-3 py-2 text-left text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer transition-colors ${barStyle}`}
                  >
                    <span className="truncate">
                      Hình: {tplName} | khớp đề: {statusText}
                    </span>
                    <span className="shrink-0 flex items-center gap-1 text-[11px]">
                      {checkStatus === 'warn' && (
                        <span
                          data-testid="figure-warn-badge"
                          className="rounded border border-amber-400 bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-950"
                        >
                          Kiểm tra hình
                        </span>
                      )}
                      {showFigureCheckDetail ? (
                        <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </span>
                  </button>

                  {showFigureCheckDetail && (
                    <div
                      data-testid="figure-status-detail"
                      className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 space-y-1.5"
                    >
                      {liveFigureCheck && liveFigureCheck.reasons.length > 0 ? (
                        <ul className="list-disc pl-4 space-y-0.5">
                          {liveFigureCheck.reasons.map((r, rIdx) => (
                            <li key={rIdx}>{r}</li>
                          ))}
                        </ul>
                      ) : (
                        <p>Thông số và từ khóa của hình khớp với đề bài.</p>
                      )}
                      {liveFigureCheck?.suggest && (
                        <button
                          type="button"
                          data-testid="use-suggested-template-btn"
                          onClick={() =>
                            handleQuickTemplateChange(liveFigureCheck.suggest!)
                          }
                          className="btn-tint-blue px-2.5 py-1 text-[11px] cursor-pointer"
                        >
                          Dùng mẫu gợi ý (
                          {timMauHinhTheoMa(liveFigureCheck.suggest, extraTemplates)?.ten ||
                            liveFigureCheck.suggest}
                          )
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Quick inline template switcher, placement toggle & parameter inputs */}
            <div className="rounded-xl border border-slate-200/80 bg-white p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  data-testid="change-diagram-template-btn"
                  onClick={() => setShowQuickTemplatePicker((v) => !v)}
                  className="btn-secondary px-2.5 py-1 text-xs cursor-pointer"
                >
                  Đổi mẫu hình
                </button>

                <div className="flex items-center gap-1.5">
                  <select
                    aria-label={`Vị trí hình Câu ${index + 1}`}
                    value={chuanHoaViTriHinh(cauHoi.hinh.placement, cauHoi.hinh.maMau)}
                    onChange={(e) =>
                      handleInlinePlacementChange(e.target.value as ViTriHinh)
                    }
                    className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 focus:border-sky-600 focus:outline-none"
                  >
                    <option value="right">Vị trí: Bên phải</option>
                    <option value="below">Vị trí: Bên dưới</option>
                  </select>

                  {cauHoi.hinh.maMau !== CUSTOM_TIKZ_CODE && (
                    <button
                      type="button"
                      onClick={() => setShowInlineParams((v) => !v)}
                      className="btn-secondary px-2 py-1 text-[11px] cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3 h-3 text-blue-600" aria-hidden="true" />
                      {showInlineParams ? 'Ẩn thông số' : 'Sửa thông số'}
                    </button>
                  )}
                </div>
              </div>

              {showQuickTemplatePicker && (
                <div className="pt-1 space-y-1.5">
                  {allowedLessonTags.length > 0 && (
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={filterTemplatesByLesson}
                        onChange={(e) => setFilterTemplatesByLesson(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                      />
                      <span>Chỉ hiện mẫu thuộc bài SGK ({allowedLessonTags.length} mẫu)</span>
                    </label>
                  )}
                  <select
                    aria-label={`Chọn mẫu hình cho Câu ${index + 1}`}
                    value={cauHoi.hinh.maMau}
                    onChange={(e) => handleQuickTemplateChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-sky-600 focus:outline-none"
                  >
                    <option value="">Không dùng hình minh họa</option>
                    <option value={CUSTOM_TIKZ_CODE}>
                      Hình TikZ tự viết ({CUSTOM_TIKZ_CODE})
                    </option>
                    {pickerTemplates.map((m) => (
                      <option key={m.ma} value={m.ma}>
                        [{m.mon}] {m.ten} ({m.ma})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {showInlineParams &&
                cauHoi.hinh.maMau !== CUSTOM_TIKZ_CODE &&
                (() => {
                  const mau = timMauHinhTheoMa(cauHoi.hinh.maMau, extraTemplates);
                  if (!mau || mau.thongSo.length === 0) return null;
                  return (
                    <div
                      data-testid="inline-figure-params"
                      className="pt-1 border-t border-slate-100 space-y-2"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {mau.thongSo.map((def) => {
                          const val = inlineParams[def.key] ?? def.macDinh;
                          const inputId = `inline-param-${cauHoi.id}-${def.key}`;
                          if (def.kieu === 'boolean') {
                            return (
                              <label
                                key={def.key}
                                htmlFor={inputId}
                                className="sm:col-span-2 flex items-center gap-2 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-800 cursor-pointer"
                              >
                                <input
                                  id={inputId}
                                  type="checkbox"
                                  checked={Boolean(val)}
                                  onChange={(e) =>
                                    handleInlineParamChange(def.key, e.target.checked)
                                  }
                                  className="h-3.5 w-3.5 rounded border-slate-300 text-sky-700"
                                />
                                <span>{def.ten}</span>
                              </label>
                            );
                          }
                          if (def.kieu === 'json') {
                            const serialized =
                              typeof val === 'string' ? val : JSON.stringify(val);
                            const bufVal = inlineJsonBuffers[def.key] ?? serialized;
                            return (
                              <div key={def.key} className="sm:col-span-2">
                                <label
                                  htmlFor={inputId}
                                  className="block text-[11px] font-medium text-slate-600 mb-0.5"
                                >
                                  {def.ten}
                                </label>
                                <textarea
                                  id={inputId}
                                  rows={2}
                                  value={bufVal}
                                  onChange={(e) => {
                                    const rawTxt = e.target.value;
                                    setInlineJsonBuffers((prev) => ({
                                      ...prev,
                                      [def.key]: rawTxt,
                                    }));
                                    try {
                                      handleInlineParamChange(def.key, JSON.parse(rawTxt));
                                    } catch {
                                      setInlineParamError(
                                        `Cú pháp JSON ở "${def.key}" chưa hợp lệ.`,
                                      );
                                    }
                                  }}
                                  className="w-full rounded-md border border-slate-300 px-2 py-1 text-[11px] font-mono text-slate-900 focus:border-sky-600 focus:outline-none"
                                />
                              </div>
                            );
                          }
                          return (
                            <div key={def.key}>
                              <label
                                htmlFor={inputId}
                                className="block text-[11px] font-medium text-slate-600 mb-0.5"
                              >
                                {def.ten}
                                {def.donVi ? ` (${def.donVi})` : ''}
                              </label>
                              <input
                                id={inputId}
                                type={def.kieu === 'number' ? 'number' : 'text'}
                                step={def.step ?? 'any'}
                                value={
                                  def.kieu === 'number' && Number.isNaN(Number(val))
                                    ? ''
                                    : String(val)
                                }
                                onChange={(e) => {
                                  if (def.kieu === 'number') {
                                    const parsed =
                                      e.target.value === ''
                                        ? NaN
                                        : Number(e.target.value);
                                    handleInlineParamChange(def.key, parsed);
                                  } else {
                                    handleInlineParamChange(def.key, e.target.value);
                                  }
                                }}
                                className="w-full rounded-md border border-slate-300 px-2 py-1 text-xs font-mono tabular-nums text-slate-900 focus:border-sky-600 focus:outline-none"
                              />
                            </div>
                          );
                        })}
                      </div>
                      {inlineParamError && (
                        <p className="text-[11px] font-medium text-rose-700">
                          {inlineParamError}
                        </p>
                      )}
                    </div>
                  );
                })()}
            </div>
          </div>
        ) : (
          <div className="lg:col-span-12 space-y-2.5">
            {cauHoi.figure_note && cauHoi.figure_note.trim() && (
              <div
                data-testid="question-figure-note"
                className="rounded-xl border border-sky-200 bg-sky-50/75 px-3.5 py-2.5 text-xs text-sky-950"
              >
                <span className="font-semibold">Ghi chú hình cần vẽ: </span>
                <span>{cauHoi.figure_note}</span>
              </div>
            )}
            {(cauHoi.figureRejected || cauHoi.needsReview || liveFigureCheck) && (
              <div
                data-testid="figure-needs-review-panel"
                className="rounded-xl border border-amber-300 bg-amber-50/75 p-3 space-y-2 text-xs text-amber-950"
              >
                <button
                  type="button"
                  data-testid="figure-status-bar"
                  aria-expanded={showFigureCheckDetail}
                  onClick={() => setShowFigureCheckDetail((v) => !v)}
                  className="w-full flex items-center justify-between gap-2 text-left font-semibold cursor-pointer"
                >
                  <span>
                    Hình: Không có (đã gỡ để kiểm tra) | khớp đề:{' '}
                    {liveFigureCheck?.status === 'error'
                      ? 'Lỗi'
                      : liveFigureCheck?.status === 'warn'
                        ? 'Kiểm tra hình'
                        : 'Cần duyệt'}
                  </span>
                  {showFigureCheckDetail ? (
                    <ChevronUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                </button>
                {(showFigureCheckDetail || (liveFigureCheck?.reasons?.length ?? 0) > 0) && (
                  <p className="text-[11px] text-amber-900">
                    {liveFigureCheck?.reasons?.join(' ') ||
                      'Hình minh họa cũ chưa khớp với nội dung đề bài hoặc vượt phạm vi bài học.'}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  {liveFigureCheck?.suggest && (
                    <button
                      type="button"
                      data-testid="use-suggested-template-btn"
                      onClick={() =>
                        handleQuickTemplateChange(liveFigureCheck.suggest!)
                      }
                      className="btn-primary px-3 py-1.5 text-xs cursor-pointer"
                    >
                      Dùng mẫu gợi ý (
                      {timMauHinhTheoMa(liveFigureCheck.suggest, extraTemplates)?.ten ||
                        liveFigureCheck.suggest}
                      )
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="reselect-figure-btn"
                    onClick={() => setShowQuickTemplatePicker((v) => !v)}
                    className="btn-secondary px-3 py-1.5 text-xs cursor-pointer"
                  >
                    Chọn lại hình
                  </button>
                  <button
                    type="button"
                    data-testid="regenerate-question-figure-btn"
                    disabled={isRegeneratingQuestion}
                    onClick={() => void handleRegenerateSingleQuestion()}
                    className="btn-tint-blue px-3 py-1.5 text-xs cursor-pointer"
                  >
                    {isRegeneratingQuestion ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        Đang tạo lại câu...
                      </>
                    ) : (
                      <>
                        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                        Tạo lại câu
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="change-diagram-template-btn"
                onClick={() => setShowQuickTemplatePicker((v) => !v)}
                className="btn-secondary px-2.5 py-1 text-xs cursor-pointer"
              >
                Đổi mẫu hình
              </button>
              {showQuickTemplatePicker && (
                <div className="flex flex-wrap items-center gap-2">
                  {allowedLessonTags.length > 0 && (
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={filterTemplatesByLesson}
                        onChange={(e) => setFilterTemplatesByLesson(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                      />
                      <span>Theo bài ({allowedLessonTags.length})</span>
                    </label>
                  )}
                  <select
                    aria-label={`Chọn mẫu hình cho Câu ${index + 1}`}
                    value=""
                    onChange={(e) => handleQuickTemplateChange(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-800 focus:border-sky-600 focus:outline-none"
                  >
                    <option value="">-- Chọn mẫu hình minh họa --</option>
                    <option value={CUSTOM_TIKZ_CODE}>
                      Hình TikZ tự viết ({CUSTOM_TIKZ_CODE})
                    </option>
                    {pickerTemplates.map((m) => (
                      <option key={m.ma} value={m.ma}>
                        [{m.mon}] {m.ten} ({m.ma})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Verification Result Panels */}
      {(cauHoi.kiemDinh?.trangThai === 'khop' ||
        cauHoi.kiemDinh?.giuNguyenBoiGiaoVien) && (
        <div
          data-testid="verify-matched-panel"
          className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50/50 px-3.5 py-2.5 text-xs text-emerald-900"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" aria-hidden="true" />
              <span>
                <strong>
                  {cauHoi.kiemDinh?.giuNguyenBoiGiaoVien
                    ? 'Giáo viên đã xác nhận giữ nguyên:'
                    : 'Kiểm định lần 2 khớp đáp án:'}
                </strong>{' '}
                <MathText
                  text={
                    cauHoi.kiemDinh?.giuNguyenBoiGiaoVien
                      ? cauHoi.dapAn
                      : cauHoi.kiemDinh?.dapAnKiemDinh || ''
                  }
                />
              </span>
            </div>
            {cauHoi.kiemDinh?.loiGiaiKiemDinh && (
              <button
                type="button"
                onClick={() => setShowVerifiedDetail((v) => !v)}
                className="font-medium text-emerald-800 hover:underline whitespace-nowrap shrink-0"
              >
                {showVerifiedDetail ? 'Ẩn lời giải kiểm định' : 'Xem lời giải kiểm định'}
              </button>
            )}
          </div>
          {showVerifiedDetail && cauHoi.kiemDinh?.loiGiaiKiemDinh && (
            <div className="mt-2 border-t border-emerald-200/80 pt-2 text-sm text-slate-800 leading-relaxed">
              <MathText text={cauHoi.kiemDinh.loiGiaiKiemDinh} />
            </div>
          )}
        </div>
      )}

      {cauHoi.kiemDinh?.trangThai === 'chua_kiem_dinh' && (
        <div
          data-testid="verify-unverified-panel"
          className="mt-4 rounded-lg border border-amber-200 bg-amber-50/60 px-3.5 py-2.5 text-xs text-amber-950 flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" aria-hidden="true" />
            <span>
              <strong>Chưa kiểm định:</strong>{' '}
              {cauHoi.kiemDinh.lyDo ||
                'Câu hỏi đang chờ kiểm định lại bằng AI (không tính là lỗi Đỏ).'}
            </span>
          </div>
        </div>
      )}

      {cauHoi.kiemDinh?.trangThai === 'nghi_ngo' &&
        !cauHoi.kiemDinh?.giuNguyenBoiGiaoVien && (
          <div
            data-testid="verify-suspect-panel"
            className="mt-4 rounded-xl border border-amber-300 bg-amber-50/70 p-3.5 space-y-2.5 text-xs text-amber-950"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-2">
                <AlertTriangle
                  className="w-4 h-4 shrink-0 mt-0.5 text-amber-700"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="font-bold text-amber-950">
                    Nghi ngờ chênh lệch kết quả: đáp án{' '}
                    <span className="font-mono">
                      {liveQuality.giaTriGoc || cauHoi.dapAn}
                    </span>
                    , lời giải độc lập{' '}
                    <span className="font-mono">
                      {liveQuality.giaTriDocLap || cauHoi.kiemDinh.dapAnKiemDinh}
                    </span>
                  </p>
                  {cauHoi.kiemDinh.loiGiaiKiemDinh && (
                    <p className="text-amber-900">
                      <MathText text={cauHoi.kiemDinh.loiGiaiKiemDinh} />
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  data-testid="keep-original-suspect-btn"
                  onClick={handleKeepSuspectOriginal}
                  className="btn-secondary px-3 py-1.5 text-xs cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  Giữ nguyên
                </button>
                <button
                  type="button"
                  data-testid="regenerate-suspect-btn"
                  disabled={isRegeneratingQuestion}
                  onClick={() => void handleRegenerateSingleQuestion()}
                  className="btn-primary px-3 py-1.5 text-xs cursor-pointer"
                >
                  {isRegeneratingQuestion ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      Đang sinh lại...
                    </>
                  ) : (
                    <>
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      Sinh lại câu này
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

      {cauHoi.kiemDinh?.trangThai === 'lech' && (
        <div
          data-testid="verify-conflict-panel"
          className="mt-4 rounded-xl border border-red-200 bg-red-50/50 p-4 space-y-3"
        >
          <div className="flex items-start gap-2 text-xs text-red-900">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
            <div>
              <p className="font-semibold">
                Kết quả kiểm định lần 2 lệch với đáp án hiện tại
              </p>
              <p className="text-red-800 mt-0.5">
                So sánh hai lời giải bên dưới và chọn lời giải bạn muốn giữ cho câu hỏi này.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Solution 1: Current / Original */}
            <div className="rounded-lg border border-slate-200 bg-white p-3.5 flex flex-col justify-between gap-3">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                  <span className="text-xs font-semibold text-slate-900">
                    Lời giải gốc (hiện tại)
                  </span>
                  <span className="text-xs font-semibold text-slate-700">
                    Đáp án: <MathText text={cauHoi.dapAn} />
                  </span>
                </div>
                <div className="text-sm text-slate-800 leading-relaxed max-h-60 overflow-y-auto">
                  <MathText text={cauHoi.loiGiai || 'Chưa có lời giải.'} />
                </div>
              </div>
              <button
                type="button"
                data-testid="choose-original-solution"
                onClick={handleChooseOriginalSolution}
                className="btn-secondary w-full px-3 py-2 text-xs cursor-pointer"
              >
                Chọn lời giải gốc
              </button>
            </div>

            {/* Solution 2: Gemini Verification Pass */}
            <div className="rounded-xl border border-blue-200 bg-white p-3.5 flex flex-col justify-between gap-3">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                  <span className="text-xs font-semibold text-blue-900">
                    Lời giải kiểm định (Gemini lần 2)
                  </span>
                  <span className="text-xs font-semibold text-blue-800">
                    Đáp án: <MathText text={cauHoi.kiemDinh.dapAnKiemDinh} />
                  </span>
                </div>
                <div className="text-sm text-slate-800 leading-relaxed max-h-60 overflow-y-auto">
                  <MathText
                    text={cauHoi.kiemDinh.loiGiaiKiemDinh || 'Chưa có lời giải.'}
                  />
                </div>
              </div>
              <button
                type="button"
                data-testid="choose-verified-solution"
                onClick={handleChooseVerifiedSolution}
                className="btn-primary w-full px-3 py-2 text-xs cursor-pointer"
              >
                Chọn lời giải kiểm định
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution & misconception disclosures */}
      <div className="mt-4 pt-3.5 border-t border-slate-100 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSolution((v) => !v)}
            aria-expanded={showSolution}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50 hover:text-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {showSolution ? (
              <>
                <ChevronUp className="w-4 h-4" aria-hidden="true" />
                Ẩn lời giải chi tiết
              </>
            ) : (
              <>
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
                Xem lời giải chi tiết
              </>
            )}
          </button>

          {(cauHoi.dang === 'nhieu_lua_chon' || cauHoi.dang === 'dung_sai') &&
            cauHoi.phuongAn.length > 0 && (
              <button
                type="button"
                data-testid={`misconception-toggle-${cauHoi.id}`}
                onClick={() => setShowMisconceptions((v) => !v)}
                aria-expanded={showMisconceptions}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold text-ink-2 hover:bg-slate-100 hover:text-ink transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {showMisconceptions ? (
                  <ChevronUp className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4" aria-hidden="true" />
                )}
                Vì sao học sinh chọn nhầm
                {cauHoi.saiLam && Object.keys(cauHoi.saiLam).length > 0 && (
                  <span className="chip chip-neutral tabular-nums">
                    {Object.keys(cauHoi.saiLam).length}
                  </span>
                )}
              </button>
            )}
        </div>

        {showSolution && (
          <div className="rounded-xl bg-slate-50/90 px-4 py-3 text-sm leading-relaxed text-slate-800 border border-slate-200/80">
            <MathText text={cauHoi.loiGiai || 'Chưa có lời giải chi tiết.'} />
          </div>
        )}

        {showMisconceptions &&
          (cauHoi.dang === 'nhieu_lua_chon' || cauHoi.dang === 'dung_sai') && (
            <div
              data-testid={`misconception-editor-${cauHoi.id}`}
              className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 space-y-2"
            >
              <p className="text-[11px] text-ink-2">
                Gắn nhãn lỗi sai điển hình (tối đa {SAI_LAM_MAX_LEN} ký tự) cho từng phương án sai để thống kê sau khi chấm lớp.
              </p>
              <div className="space-y-2">
                {cauHoi.phuongAn.slice(0, 4).map((optText, oIdx) => {
                  const labels = cauHoi.dang === 'nhieu_lua_chon' ? ['A', 'B', 'C', 'D'] : ['a', 'b', 'c', 'd'];
                  const isCorrectOpt =
                    cauHoi.dang === 'nhieu_lua_chon'
                      ? labels[oIdx] === correctLetter
                      : tfFlags[oIdx] === true;
                  const val = cauHoi.saiLam?.[String(oIdx)] ?? '';
                  return (
                    <div
                      key={oIdx}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center text-xs"
                    >
                      <div className="sm:col-span-4 flex items-center gap-1.5 min-w-0">
                        <span
                          className={`font-bold shrink-0 ${
                            isCorrectOpt ? 'text-ok-hover' : 'text-ink'
                          }`}
                        >
                          {labels[oIdx]}.
                        </span>
                        <span className="truncate text-ink-2" title={optText}>
                          {optText.replace(/^[A-Da-d][.)]\s*/, '')}
                        </span>
                      </div>
                      <div className="sm:col-span-8">
                        {isCorrectOpt && cauHoi.dang === 'nhieu_lua_chon' ? (
                          <span className="text-[11px] font-medium text-ok-hover">
                            Đáp án đúng
                          </span>
                        ) : (
                          <input
                            type="text"
                            maxLength={SAI_LAM_MAX_LEN}
                            value={val}
                            placeholder={
                              cauHoi.dang === 'dung_sai'
                                ? 'Lỗi hiểu sai thường gặp (nếu học sinh nhầm ý này)...'
                                : 'Ví dụ: Quên đổi cm sang m'
                            }
                            onChange={(e) => {
                              const nextText = e.target.value.slice(0, SAI_LAM_MAX_LEN);
                              const nextMap: Record<string, string> = {
                                ...(cauHoi.saiLam || {}),
                              };
                              if (nextText.trim()) {
                                nextMap[String(oIdx)] = nextText;
                              } else {
                                delete nextMap[String(oIdx)];
                              }
                              onSave({
                                ...cauHoi,
                                saiLam: Object.keys(nextMap).length > 0 ? nextMap : undefined,
                              });
                            }}
                            className="w-full rounded-lg border border-line-strong bg-white px-2.5 py-1.5 text-xs text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
      </div>
    </article>
  );
}
