import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  CheckCircle2,
  Code2,
  FileText,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { REG as FIGURE_LIBRARY_REG } from '../lib/figureLibrary.js';
import type { MonHoc } from '../types/exam.ts';
import {
  CATALOG,
  lessonId as buildLessonId,
} from '../utils/curriculumCatalog.ts';
import {
  ketXuatTikZ,
  kiemTraMaTikZ,
  taoMau,
  timMauTuongTu,
  type MauHinhNguoiDung,
  type NguonMau,
  type RegEntry,
  type ThamSoMau,
} from '../utils/customFigure.ts';
import { formatGeminiErrorResponse } from '../utils/geminiQueue.ts';
import { TikZJaxRenderer } from './TikZJaxRenderer.tsx';

export interface ImportDraftInfo {
  mau: MauHinhNguoiDung;
  daThamSoHoa?: boolean;
  giongHinhGoc?: boolean;
  warnings?: string[];
  isEdit?: boolean;
}

interface ImportFigureDialogProps {
  open: boolean;
  defaultMon: MonHoc;
  existingIds: string[];
  initialDraft?: ImportDraftInfo | null;
  onSave: (
    mau: MauHinhNguoiDung,
    isEdit: boolean,
  ) => { ok: boolean; storageFull?: boolean };
  onOpenSimilar?: (id: string) => void;
  onClose: () => void;
}

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_IMAGE_EDGE = 1600;
const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);

interface PhysicsLessonOption {
  id: string;
  gradeKey: string;
  no: number;
  title: string;
  label: string;
}

function getAllPhysicsLessons(): PhysicsLessonOption[] {
  const out: PhysicsLessonOption[] = [];
  for (const gradeKey of ['10', '11', '12']) {
    const grade = CATALOG.grades[gradeKey];
    if (!grade) continue;
    for (const ch of grade.chapters) {
      for (const lesson of ch.lessons) {
        const id = buildLessonId(gradeKey, lesson.no);
        out.push({
          id,
          gradeKey,
          no: lesson.no,
          title: lesson.title,
          label: `Bài ${lesson.no} – ${lesson.title} (Lớp ${gradeKey})`,
        });
      }
    }
  }
  return out;
}

const ALL_PHYSICS_LESSONS = getAllPhysicsLessons();
const PHYSICS_LESSON_ID_SET = new Set(ALL_PHYSICS_LESSONS.map((l) => l.id));

function buildDefaultParamValues(params: readonly ThamSoMau[]): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const p of params) {
    out[p.ten] = p.macDinh;
  }
  return out;
}

function downloadJsonBackup(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

async function resizeImageFileToJpegBase64(file: File): Promise<{
  mimeType: 'image/jpeg';
  data: string;
  previewUrl: string;
  sizeBytes: number;
}> {
  if (!ALLOWED_IMAGE_MIMES.has(file.type)) {
    throw new Error(
      `Định dạng ảnh "${file.type || 'không rõ'}" chưa được hỗ trợ. Chỉ nhận ảnh PNG, JPEG hoặc WebP (không nhận ảnh GIF).`,
    );
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Ảnh gốc quá lớn (vượt quá 15 MB). Vui lòng chọn ảnh nhỏ hơn 5 MB.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Không thể đọc dữ liệu ảnh.'));
    };
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh đã chọn.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Tệp ảnh bị hỏng hoặc không giải mã được.'));
    el.src = dataUrl;
  });

  const longest = Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height, 1);
  const ratio = longest > MAX_IMAGE_EDGE ? MAX_IMAGE_EDGE / longest : 1;
  const targetW = Math.max(1, Math.round((img.naturalWidth || img.width) * ratio));
  const targetH = Math.max(1, Math.round((img.naturalHeight || img.height) * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Trình duyệt không hỗ trợ xử lý ảnh bằng canvas.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const outDataUrl = canvas.toDataURL('image/jpeg', 0.85);
  const prefix = 'data:image/jpeg;base64,';
  const base64 = outDataUrl.startsWith(prefix) ? outDataUrl.slice(prefix.length) : outDataUrl;
  const approxBytes = Math.ceil((base64.length * 3) / 4);
  if (approxBytes > MAX_IMAGE_BYTES) {
    throw new Error(
      `Ảnh sau khi nén vẫn quá lớn (${(approxBytes / (1024 * 1024)).toFixed(1)} MB, tối đa 5 MB). Vui lòng chụp gần hơn hoặc giảm độ phân giải.`,
    );
  }

  return {
    mimeType: 'image/jpeg',
    data: base64,
    previewUrl: outDataUrl,
    sizeBytes: approxBytes,
  };
}

export function ImportFigureDialog({
  open,
  defaultMon,
  existingIds,
  initialDraft = null,
  onSave,
  onOpenSimilar,
  onClose,
}: ImportFigureDialogProps) {
  const [stage, setStage] = useState<'input' | 'review'>('input');
  const [tab, setTab] = useState<NguonMau>('mo_ta');
  const [mon, setMon] = useState<MonHoc>(defaultMon);
  const [tenGoiY, setTenGoiY] = useState('');
  const [moTa, setMoTa] = useState('');
  const [maTikZ, setMaTikZ] = useState('');
  const [imagePayload, setImagePayload] = useState<{
    mimeType: 'image/jpeg';
    data: string;
    previewUrl: string;
    sizeBytes: number;
    fileName: string;
  } | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Review state
  const [draftMau, setDraftMau] = useState<MauHinhNguoiDung | null>(null);
  const [isEditMode, setIsEditMode] = useState(false);
  const [daThamSoHoa, setDaThamSoHoa] = useState<boolean>(true);
  const [giongHinhGoc, setGiongHinhGoc] = useState<boolean | undefined>(undefined);
  const [draftWarnings, setDraftWarnings] = useState<string[]>([]);
  const [paramValues, setParamValues] = useState<Record<string, string | number>>({});
  const [debouncedParamValues, setDebouncedParamValues] = useState<Record<string, string | number>>({});
  const [kwInput, setKwInput] = useState('');
  const [lessonSearch, setLessonSearch] = useState('');
  const [lessonGradeFilter, setLessonGradeFilter] = useState<string>('10');
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      return;
    }
    setErrorMsg(null);
    setSaveFeedback(null);
    setPreviewError(null);
    setProgressText('');
    setIsLoading(false);
    setMon(defaultMon);

    if (initialDraft) {
      const cloned: MauHinhNguoiDung = JSON.parse(JSON.stringify(initialDraft.mau));
      setDraftMau(cloned);
      setIsEditMode(Boolean(initialDraft.isEdit));
      setDaThamSoHoa(initialDraft.daThamSoHoa ?? cloned.params.length > 0);
      setGiongHinhGoc(initialDraft.giongHinhGoc);
      setDraftWarnings(initialDraft.warnings || []);
      setMon(cloned.mon);
      const defs = buildDefaultParamValues(cloned.params);
      setParamValues(defs);
      setDebouncedParamValues(defs);
      setStage('review');
    } else {
      setDraftMau(null);
      setIsEditMode(false);
      setStage('input');
      setTenGoiY('');
      setMoTa('');
      setMaTikZ('');
      setImagePayload(null);
      setDraftWarnings([]);
      setGiongHinhGoc(undefined);
      setDaThamSoHoa(true);
    }
  }, [open, defaultMon, initialDraft]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLoading) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isLoading, onClose]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedParamValues(paramValues);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [paramValues]);

  const liveTikzCheck = useMemo(() => {
    if (!maTikZ.trim()) return null;
    return kiemTraMaTikZ(maTikZ);
  }, [maTikZ]);

  const previewTikzCode = useMemo(() => {
    if (!draftMau) return '';
    try {
      return ketXuatTikZ(draftMau, debouncedParamValues);
    } catch {
      return '';
    }
  }, [draftMau, debouncedParamValues]);

  const similarTemplates = useMemo(() => {
    if (!draftMau) return [];
    const results = timMauTuongTu(
      draftMau,
      FIGURE_LIBRARY_REG as unknown as Record<string, RegEntry>,
      0.5,
    );
    return results.filter((item) => item.id !== draftMau.id);
  }, [draftMau]);

  const filteredLessonOptions = useMemo(() => {
    const q = lessonSearch.trim().toLowerCase();
    return ALL_PHYSICS_LESSONS.filter((l) => {
      if (lessonGradeFilter && l.gradeKey !== lessonGradeFilter) return false;
      if (!q) return true;
      return (
        l.label.toLowerCase().includes(q) ||
        l.id.toLowerCase().includes(q)
      );
    });
  }, [lessonGradeFilter, lessonSearch]);

  if (!open) return null;

  const enterReviewStage = (info: ImportDraftInfo) => {
    setDraftMau(info.mau);
    setIsEditMode(Boolean(info.isEdit));
    setDaThamSoHoa(info.daThamSoHoa ?? info.mau.params.length > 0);
    setGiongHinhGoc(info.giongHinhGoc);
    setDraftWarnings(info.warnings || []);
    const defs = buildDefaultParamValues(info.mau.params);
    setParamValues(defs);
    setDebouncedParamValues(defs);
    setPreviewError(null);
    setErrorMsg(null);
    setStage('review');
  };

  const handleSaveRawTikzOffline = () => {
    setErrorMsg(null);
    const check = kiemTraMaTikZ(maTikZ);
    if (!check.ok) {
      setErrorMsg(check.errors.join(' ') || 'Mã TikZ không hợp lệ.');
      return;
    }
    const ten = tenGoiY.trim() || 'Hình TikZ tự nạp';
    const created = taoMau({
      ten,
      moTa: 'Lưu nguyên bản từ mã TikZ (chưa tham số hóa).',
      mon,
      tikz: maTikZ,
      nguon: 'ma_tikz',
      existingIds,
      baiHopLe: mon === 'Vật lí' ? PHYSICS_LESSON_ID_SET : undefined,
    });
    if (!created.ok || !created.mau) {
      setErrorMsg(created.errors.join(' ') || 'Không thể tạo mẫu từ mã TikZ.');
      return;
    }
    enterReviewStage({
      mau: created.mau,
      daThamSoHoa: false,
      giongHinhGoc: true,
      warnings: created.warnings,
      isEdit: false,
    });
  };

  const handleSelectImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const processed = await resizeImageFileToJpegBase64(file);
      setImagePayload({ ...processed, fileName: file.name });
    } catch (err) {
      setImagePayload(null);
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xử lý ảnh đã chọn.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmitToGemini = async () => {
    setErrorMsg(null);
    if (tab === 'mo_ta') {
      if (moTa.trim().length < 8) {
        setErrorMsg('Vui lòng nhập mô tả hình tối thiểu 8 ký tự.');
        return;
      }
    } else if (tab === 'ma_tikz') {
      const check = kiemTraMaTikZ(maTikZ);
      if (!check.ok) {
        setErrorMsg(check.errors.join(' ') || 'Mã TikZ chứa lỗi hoặc lệnh không được phép.');
        return;
      }
    } else if (tab === 'hinh_anh') {
      if (!imagePayload) {
        setErrorMsg('Vui lòng chọn hoặc chụp một ảnh hình minh họa trước khi gửi.');
        return;
      }
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    setProgressText(
      tab === 'hinh_anh'
        ? 'Đang đọc hình…'
        : tab === 'ma_tikz'
          ? 'Đang phân tích và tham số hóa mã TikZ…'
          : 'Đang dựng mẫu hình từ mô tả…',
    );

    const progressTimer = window.setTimeout(() => {
      setProgressText('Đang kiểm tra…');
    }, 3500);

    try {
      const res = await fetch('/api/figure-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          che: tab,
          mon,
          moTa: tab === 'mo_ta' ? moTa.trim() : undefined,
          maTikZ: tab === 'ma_tikz' ? maTikZ : undefined,
          tenGoiY: tenGoiY.trim() || undefined,
          existingIds,
          anh:
            tab === 'hinh_anh' && imagePayload
              ? { mimeType: imagePayload.mimeType, data: imagePayload.data }
              : undefined,
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        if (res.status === 429 && data?.dailyQuotaExhausted) {
          throw new Error(
            data?.error ||
              'Đã chạm hạn mức Gemini hôm nay. Ở thẻ "Từ mã TikZ", thầy/cô vẫn có thể bấm "Lưu nguyên bản, không dùng AI".',
          );
        }
        throw new Error(data?.error || 'Không thể nạp hình bằng Gemini API.');
      }

      if (!data?.ok || !data?.mau) {
        const errs = Array.isArray(data?.errors) ? data.errors.join(' ') : '';
        throw new Error(errs || 'Kết quả trả về chưa tạo được mẫu hình hợp lệ.');
      }

      enterReviewStage({
        mau: data.mau as MauHinhNguoiDung,
        daThamSoHoa: Boolean(data.daThamSoHoa),
        giongHinhGoc: typeof data.giongHinhGoc === 'boolean' ? data.giongHinhGoc : undefined,
        warnings: Array.isArray(data.warnings) ? data.warnings : [],
        isEdit: false,
      });
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
      setErrorMsg(
        formatGeminiErrorResponse(err, 'Không thể nạp hình bằng Gemini API.').message,
      );
    } finally {
      window.clearTimeout(progressTimer);
      setIsLoading(false);
      setProgressText('');
    }
  };

  const handleAddKeyword = () => {
    if (!draftMau) return;
    const clean = kwInput.toLowerCase().replace(/\s+/g, ' ').trim();
    if (clean.length < 2) return;
    if (draftMau.kw.includes(clean)) {
      setKwInput('');
      return;
    }
    setDraftMau({ ...draftMau, kw: [...draftMau.kw, clean].slice(0, 30) });
    setKwInput('');
  };

  const handleRemoveKeyword = (kw: string) => {
    if (!draftMau) return;
    setDraftMau({ ...draftMau, kw: draftMau.kw.filter((item) => item !== kw) });
  };

  const handleToggleLesson = (lid: string) => {
    if (!draftMau) return;
    const exists = draftMau.lessons.includes(lid);
    setDraftMau({
      ...draftMau,
      lessons: exists
        ? draftMau.lessons.filter((x) => x !== lid)
        : [...draftMau.lessons, lid],
    });
  };

  const handleConfirmSave = () => {
    if (!draftMau) return;
    const trimmedName = draftMau.ten.trim();
    if (!trimmedName) {
      setErrorMsg('Tên mẫu hình không được để trống.');
      return;
    }
    if (trimmedName.length > 80) {
      setErrorMsg('Tên mẫu tối đa 80 ký tự.');
      return;
    }
    const finalMau: MauHinhNguoiDung = {
      ...draftMau,
      ten: trimmedName,
      mon,
      kw: draftMau.kw,
      lessons: draftMau.lessons,
    };
    const res = onSave(finalMau, isEditMode);
    if (res.storageFull) {
      setSaveFeedback(
        'Bộ nhớ trình duyệt bị đầy hoặc bị chặn — đã tự động tải về tệp sao lưu .json để thầy/cô không mất mẫu!',
      );
      downloadJsonBackup(
        `sao-luu-mau-${finalMau.id}.json`,
        JSON.stringify({ loai: 'kho-mau-hinh-nguoi-dung', phienBan: 1, mau: [finalMau] }, null, 1),
      );
      window.setTimeout(() => onClose(), 2200);
      return;
    }
    if (res.ok) {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-figure-dialog-title"
      data-testid="import-figure-dialog"
    >
      <div className="relative flex flex-col w-full h-full sm:h-auto sm:max-h-[92vh] sm:max-w-4xl bg-white sm:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-slate-200 bg-slate-50/80 shrink-0">
          <div className="min-w-0">
            <h2
              id="import-figure-dialog-title"
              className="text-base sm:text-lg font-bold text-slate-900 truncate"
            >
              {stage === 'review'
                ? isEditMode
                  ? 'Chỉnh sửa mẫu hình của tôi'
                  : 'Duyệt mẫu hình trước khi lưu vào kho'
                : 'Nạp hình mới vào kho mẫu'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              {stage === 'review'
                ? 'Kiểm tra hình xem trước, thử kéo tham số và gắn bài SGK phù hợp.'
                : 'Thêm hình từ mô tả, dán mã TikZ có sẵn hoặc chụp/tải ảnh hình vẽ.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!isLoading) onClose();
            }}
            aria-label="Đóng hộp thoại nạp hình"
            data-testid="import-dialog-close-btn"
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
          {errorMsg && (
            <div
              role="alert"
              data-testid="import-dialog-error"
              className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs sm:text-sm text-red-900"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <div className="break-words">{errorMsg}</div>
            </div>
          )}

          {saveFeedback && (
            <div
              data-testid="import-dialog-save-feedback"
              className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs sm:text-sm text-amber-900"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <div>{saveFeedback}</div>
            </div>
          )}

          {stage === 'input' ? (
            <div className="space-y-4">
              {/* Horizontally scrollable tabs on mobile */}
              <div
                className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1"
                role="tablist"
                aria-label="Cách nạp hình"
              >
                {(
                  [
                    { key: 'mo_ta', label: 'Từ mô tả', icon: FileText },
                    { key: 'ma_tikz', label: 'Từ mã TikZ', icon: Code2 },
                    { key: 'hinh_anh', label: 'Từ ảnh', icon: Camera },
                  ] as const
                ).map(({ key, label, icon: Icon }) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={tab === key}
                    data-testid={`import-tab-${key}`}
                    onClick={() => {
                      setTab(key);
                      setErrorMsg(null);
                    }}
                    className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                      tab === key
                        ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                    {label}
                  </button>
                ))}
              </div>

              {/* Subject & suggested name */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="import-mon-select"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Môn học
                  </label>
                  <select
                    id="import-mon-select"
                    value={mon}
                    onChange={(e) => setMon(e.target.value as MonHoc)}
                    className="control-input w-full min-h-[44px] px-3 text-sm"
                  >
                    <option value="Vật lí">Vật lí</option>
                    <option value="Toán">Toán</option>
                    <option value="Hóa học">Hóa học</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="import-ten-goi-y"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Tên gợi ý (tùy chọn)
                  </label>
                  <input
                    id="import-ten-goi-y"
                    data-testid="import-name-input"
                    type="text"
                    value={tenGoiY}
                    onChange={(e) => setTenGoiY(e.target.value)}
                    placeholder="Ví dụ: Vật trượt mặt phẳng nghiêng có ma sát"
                    maxLength={80}
                    className="control-input w-full min-h-[44px] px-3 text-sm"
                  />
                </div>
              </div>

              {/* Tab 1: Description */}
              {tab === 'mo_ta' && (
                <div className="space-y-2">
                  <label
                    htmlFor="import-mo-ta-textarea"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Mô tả hình muốn vẽ (tối thiểu 8 ký tự)
                  </label>
                  <textarea
                    id="import-mo-ta-textarea"
                    data-testid="import-desc-textarea"
                    rows={5}
                    value={moTa}
                    onChange={(e) => setMoTa(e.target.value)}
                    placeholder="Vật nhỏ trượt xuống mặt phẳng nghiêng góc 30°, có lực ma sát, ghi các lực P, N, Fms"
                    className="control-input w-full p-3 text-sm leading-relaxed"
                  />
                  <div className="text-xs text-slate-500 flex justify-between">
                    <span>Mô tả càng rõ vị trí, góc, nhãn lực/đại lượng thì mẫu càng chuẩn.</span>
                    <span>{moTa.trim().length}/2000</span>
                  </div>
                </div>
              )}

              {/* Tab 2: TikZ code */}
              {tab === 'ma_tikz' && (
                <div className="space-y-3">
                  <label
                    htmlFor="import-tikz-textarea"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Dán mã TikZ (cả \begin&#123;tikzpicture&#125; hoặc chỉ các lệnh \draw, \node…)
                  </label>
                  <textarea
                    id="import-tikz-textarea"
                    data-testid="import-tikz-textarea"
                    rows={8}
                    value={maTikZ}
                    onChange={(e) => setMaTikZ(e.target.value)}
                    placeholder={'\\begin{tikzpicture}\n  \\draw[->] (0,0) -- (3,0) node[right] {$x$};\n  \\draw[->] (0,0) -- (0,2) node[above] {$y$};\n\\end{tikzpicture}'}
                    className="control-input w-full p-3 font-mono text-xs sm:text-sm leading-relaxed"
                  />

                  {liveTikzCheck && (
                    <div
                      data-testid="import-tikz-check-feedback"
                      className={`rounded-xl border px-3.5 py-2.5 text-xs space-y-1 ${
                        liveTikzCheck.ok
                          ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                          : 'border-red-200 bg-red-50 text-red-900'
                      }`}
                    >
                      {liveTikzCheck.ok ? (
                        <div className="flex items-center gap-1.5 font-semibold">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          Mã TikZ hợp lệ và an toàn.
                          {liveTikzCheck.thuVien.length > 0 && (
                            <span className="font-normal text-emerald-800">
                              (Thư viện: {liveTikzCheck.thuVien.join(', ')})
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-1">
                          <div className="font-semibold flex items-center gap-1.5">
                            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                            Mã TikZ chưa dùng được:
                          </div>
                          <ul className="list-disc pl-5 space-y-0.5">
                            {liveTikzCheck.errors.map((err, i) => (
                              <li key={i}>{err}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {liveTikzCheck.warnings.length > 0 && (
                        <ul className="list-disc pl-5 text-amber-800 space-y-0.5 pt-1">
                          {liveTikzCheck.warnings.map((w, i) => (
                            <li key={i}>{w}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Tab 3: Image upload/capture */}
              {tab === 'hinh_anh' && (
                <div className="space-y-3">
                  <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900">
                    Ảnh chỉ gửi đến Gemini để vẽ lại thành hình ký hiệu, không lưu. Không dùng ảnh có tên hay hình học sinh. Hình lấy từ sách là để dùng nội bộ.
                  </div>

                  <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-5 gap-3 text-center">
                    <input
                      ref={fileInputRef}
                      id="import-image-file-input"
                      data-testid="import-image-input"
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={(e) => void handleSelectImageFile(e)}
                      className="sr-only"
                    />
                    <label
                      htmlFor="import-image-file-input"
                      className="min-h-[44px] px-5 rounded-xl bg-white border border-slate-300 shadow-xs text-sm font-semibold text-slate-800 inline-flex items-center gap-2 cursor-pointer hover:bg-slate-50"
                    >
                      <Upload className="w-4 h-4 text-blue-600" />
                      Chọn ảnh hoặc chụp hình
                    </label>
                    <p className="text-xs text-slate-500">
                      Hỗ trợ PNG, JPEG, WebP (không nhận GIF). Ảnh tự thu nhỏ về cạnh dài ≤ 1600 px, nén JPEG dưới 5 MB trước khi gửi.
                    </p>
                  </div>

                  {imagePayload && (
                    <div
                      data-testid="import-image-preview"
                      className="rounded-xl border border-slate-200 bg-white p-3 flex flex-col sm:flex-row items-center gap-3"
                    >
                      <img
                        src={imagePayload.previewUrl}
                        alt="Xem trước ảnh đã chọn"
                        className="max-h-48 w-auto rounded-lg border border-slate-100 object-contain"
                      />
                      <div className="text-xs text-slate-600 space-y-1 flex-1 min-w-0">
                        <div className="font-semibold text-slate-900 truncate">
                          {imagePayload.fileName}
                        </div>
                        <div>
                          Đã nén JPEG: {(imagePayload.sizeBytes / 1024).toFixed(0)} KB
                        </div>
                        <button
                          type="button"
                          onClick={() => setImagePayload(null)}
                          className="min-h-[40px] px-3 rounded-lg text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                        >
                          Bỏ ảnh này
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {isLoading && (
                <div
                  data-testid="import-loading-state"
                  className="flex items-center gap-2.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-medium text-blue-900"
                >
                  <Loader2 className="w-4 h-4 animate-spin text-blue-600 shrink-0" />
                  <span>{progressText || 'Đang xử lý…'}</span>
                </div>
              )}
            </div>
          ) : draftMau ? (
            /* REVIEW STAGE (D) */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left: Live TikZJax Preview + status badges */}
              <div className="lg:col-span-6 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold rounded-md bg-slate-100 px-2 py-1 text-slate-700">
                    {draftMau.id}
                  </span>
                  {giongHinhGoc === true && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 border border-emerald-200 px-2 py-1 text-xs font-semibold text-emerald-800">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Khớp hình gốc
                    </span>
                  )}
                  {daThamSoHoa === false && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 border border-amber-200 px-2 py-1 text-xs font-semibold text-amber-800">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Lưu nguyên bản (chưa có tham số)
                    </span>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 min-h-[200px] flex flex-col items-center justify-center">
                  {previewTikzCode ? (
                    <TikZJaxRenderer
                      tikzCode={previewTikzCode}
                      onRenderSuccess={() => setPreviewError(null)}
                      onRenderError={(msg) => setPreviewError(msg)}
                    />
                  ) : (
                    <p className="text-xs text-slate-500">Không tạo được mã xem trước.</p>
                  )}
                </div>

                <p className="text-[11px] text-slate-500">
                  Lưu ý: Xem trước trên trình duyệt bỏ dấu tiếng Việt; bản xuất .tex vẫn giữ nguyên dấu.
                </p>

                {previewError && (
                  <div
                    data-testid="import-preview-error"
                    className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900 space-y-1"
                  >
                    <div className="font-semibold">Lỗi biên dịch khi xem trước (TikZJax):</div>
                    <div className="font-mono break-words text-[11px]">{previewError}</div>
                  </div>
                )}

                {draftWarnings.length > 0 && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900 space-y-1">
                    <div className="font-semibold">Cần kiểm tra:</div>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {draftWarnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {similarTemplates.length > 0 && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-900 space-y-1.5">
                    <div className="font-semibold">
                      Giống mẫu đã có: {similarTemplates.map((s) => `${s.ten} (${s.id})`).join(', ')}
                    </div>
                    {onOpenSimilar && (
                      <div className="flex flex-wrap gap-1.5">
                        {similarTemplates.slice(0, 3).map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              onOpenSimilar(s.id);
                              onClose();
                            }}
                            className="min-h-[36px] px-2.5 rounded-lg bg-white border border-blue-200 text-xs font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer"
                          >
                            Mở mẫu {s.id}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Right: Editable metadata, parameters, lessons, keywords */}
              <div className="lg:col-span-6 space-y-4">
                <div>
                  <label
                    htmlFor="review-ten-mau"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Tên mẫu hình
                  </label>
                  <input
                    id="review-ten-mau"
                    data-testid="review-name-input"
                    type="text"
                    value={draftMau.ten}
                    maxLength={80}
                    onChange={(e) => setDraftMau({ ...draftMau, ten: e.target.value })}
                    className="control-input w-full min-h-[44px] px-3 text-sm"
                  />
                </div>

                {/* Parameters */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800">
                      Tham số thử xem trước ({draftMau.params.length})
                    </span>
                    {draftMau.params.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const defs = buildDefaultParamValues(draftMau.params);
                          setParamValues(defs);
                          setDebouncedParamValues(defs);
                        }}
                        className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Về mặc định
                      </button>
                    )}
                  </div>

                  {draftMau.params.length === 0 ? (
                    <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                      Mẫu này không có tham số thay đổi (hình cố định).
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {draftMau.params.map((p) => {
                        const val = paramValues[p.ten] ?? p.macDinh;
                        const minVal = typeof p.min === 'number' ? p.min : Number(p.macDinh) - 10;
                        const maxVal = typeof p.max === 'number' ? p.max : Number(p.macDinh) + 10;
                        const stepVal =
                          p.kieu === 'so' && Math.abs(maxVal - minVal) <= 10 ? 0.5 : 1;

                        return (
                          <div
                            key={p.ten}
                            className="rounded-lg border border-slate-200 p-2.5 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-800">
                                {p.ten}
                                {p.donVi ? ` (${p.donVi})` : ''}
                              </span>
                              <span className="text-[11px] text-slate-500">
                                {p.ghiChu || (p.kieu === 'so' ? 'Số' : 'Chữ / nhãn')}
                              </span>
                            </div>
                            {p.kieu === 'so' ? (
                              <div className="flex items-center gap-2">
                                <input
                                  type="range"
                                  aria-label={`Thanh trượt ${p.ten}`}
                                  data-testid={`review-slider-${p.ten}`}
                                  min={Number.isFinite(minVal) ? minVal : 0}
                                  max={Number.isFinite(maxVal) && maxVal > minVal ? maxVal : minVal + 20}
                                  step={stepVal}
                                  value={Number.isFinite(Number(val)) ? Number(val) : Number(p.macDinh)}
                                  onChange={(e) =>
                                    setParamValues((prev) => ({
                                      ...prev,
                                      [p.ten]: Number(e.target.value),
                                    }))
                                  }
                                  className="flex-1 accent-blue-600"
                                />
                                <input
                                  type="number"
                                  aria-label={`Giá trị ${p.ten}`}
                                  data-testid={`review-param-${p.ten}`}
                                  value={String(val)}
                                  onChange={(e) =>
                                    setParamValues((prev) => ({
                                      ...prev,
                                      [p.ten]: e.target.value === '' ? 0 : Number(e.target.value),
                                    }))
                                  }
                                  className="control-input w-20 min-h-[38px] px-2 text-xs font-mono text-right"
                                />
                              </div>
                            ) : (
                              <input
                                type="text"
                                aria-label={`Nhãn ${p.ten}`}
                                data-testid={`review-param-${p.ten}`}
                                value={String(val)}
                                onChange={(e) =>
                                  setParamValues((prev) => ({
                                    ...prev,
                                    [p.ten]: e.target.value,
                                  }))
                                }
                                className="control-input w-full min-h-[38px] px-2.5 text-xs font-mono"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Lessons multi-select */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800">
                      Gắn bài SGK ({draftMau.lessons.length} bài)
                    </span>
                    <select
                      aria-label="Lọc lớp bài SGK"
                      value={lessonGradeFilter}
                      onChange={(e) => setLessonGradeFilter(e.target.value)}
                      className="control-input px-2 py-1 text-xs"
                    >
                      <option value="10">Lớp 10</option>
                      <option value="11">Lớp 11</option>
                      <option value="12">Lớp 12</option>
                      <option value="">Tất cả lớp</option>
                    </select>
                  </div>

                  {draftMau.lessons.length === 0 && (
                    <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                      Chưa chọn bài nào — mẫu sẽ không được Gemini chọn tự động theo bài.
                    </p>
                  )}

                  {draftMau.lessons.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {draftMau.lessons.map((lid) => (
                        <button
                          key={lid}
                          type="button"
                          onClick={() => handleToggleLesson(lid)}
                          className="inline-flex items-center gap-1 rounded-md bg-blue-50 border border-blue-200 px-2 py-1 text-[11px] font-semibold text-blue-800 hover:bg-blue-100 cursor-pointer"
                        >
                          {lid}
                          <X className="w-3 h-3" />
                        </button>
                      ))}
                    </div>
                  )}

                  <input
                    type="text"
                    value={lessonSearch}
                    onChange={(e) => setLessonSearch(e.target.value)}
                    placeholder="Tìm bài SGK theo tên hoặc mã bài (vd: L10-B09)..."
                    className="control-input w-full min-h-[38px] px-2.5 text-xs"
                  />

                  <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
                    {filteredLessonOptions.map((item) => {
                      const checked = draftMau.lessons.includes(item.id);
                      return (
                        <label
                          key={item.id}
                          className="flex items-center gap-2 px-2.5 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleLesson(item.id)}
                            className="h-4 w-4 rounded border-slate-300 text-blue-600"
                          />
                          <span className="font-mono text-[11px] text-slate-500 shrink-0">
                            {item.id}
                          </span>
                          <span className="text-slate-800 truncate">{item.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Keywords chips */}
                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-slate-800">
                    Từ khóa gợi ý
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {draftMau.kw.map((kw) => (
                      <span
                        key={kw}
                        className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-800"
                      >
                        {kw}
                        <button
                          type="button"
                          aria-label={`Xóa từ khóa ${kw}`}
                          onClick={() => handleRemoveKeyword(kw)}
                          className="text-slate-500 hover:text-rose-600 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={kwInput}
                      onChange={(e) => setKwInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddKeyword();
                        }
                      }}
                      placeholder="Thêm từ khóa (Enter)"
                      className="control-input flex-1 min-h-[40px] px-2.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleAddKeyword}
                      className="min-h-[40px] px-3 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Thêm
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2 px-4 sm:px-6 py-3 border-t border-slate-200 bg-slate-50/80 shrink-0">
          {stage === 'input' ? (
            <>
              <button
                type="button"
                onClick={onClose}
                disabled={isLoading}
                className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              {tab === 'ma_tikz' && (
                <button
                  type="button"
                  data-testid="import-save-raw-tikz-btn"
                  disabled={isLoading || !maTikZ.trim() || !liveTikzCheck?.ok}
                  onClick={handleSaveRawTikzOffline}
                  className="min-h-[44px] px-4 rounded-xl border border-blue-200 bg-blue-50 text-sm font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-50 cursor-pointer"
                >
                  Lưu nguyên bản, không dùng AI
                </button>
              )}
              <button
                type="button"
                data-testid="import-submit-gemini-btn"
                disabled={
                  isLoading ||
                  (tab === 'ma_tikz' && !liveTikzCheck?.ok) ||
                  (tab === 'mo_ta' && moTa.trim().length < 8) ||
                  (tab === 'hinh_anh' && !imagePayload)
                }
                onClick={() => void handleSubmitToGemini()}
                className="min-h-[44px] px-5 rounded-xl bg-blue-600 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                {tab === 'ma_tikz' ? 'Tham số hóa bằng Gemini' : 'Tạo mẫu hình'}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              {!isEditMode && (
                <button
                  type="button"
                  onClick={() => {
                    setStage('input');
                    setErrorMsg(null);
                  }}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Thử lại với mô tả khác
                </button>
              )}
              <button
                type="button"
                data-testid="review-save-to-bank-btn"
                onClick={handleConfirmSave}
                className={`min-h-[44px] px-5 rounded-xl text-sm font-semibold text-white inline-flex items-center gap-2 cursor-pointer ${
                  previewError
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                <Save className="w-4 h-4" />
                {previewError ? 'Vẫn lưu (chưa xem được)' : 'Lưu vào kho'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
