import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Layers,
  RotateCcw,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import {
  KHO_MAU_HINH,
  hopNhatVaKiemTraThongSo,
  layTatCaMauHinh,
  taoThongSoMacDinh,
} from '../data/diagramBank.ts';
import {
  REG as FIGURE_LIBRARY_REG,
  forLesson as figureLibraryForLesson,
  type FigureLibraryParamSpec,
} from '../lib/figureLibrary.js';
import type {
  CauHoi,
  MauHinh,
  MonHoc,
  ThongSoGiaTri,
  ViTriHinh,
} from '../types/exam.ts';
import {
  CATALOG,
  findLessonById,
  formatChapterTitle,
  lessonId as buildLessonId,
} from '../utils/curriculumCatalog.ts';
import { renderFigureSafe } from '../utils/figureCheckAdapter.ts';
import { chuanHoaViTriHinh } from '../utils/questionSchema.ts';
import { chuanHoaTexPackages } from '../utils/tikzHelpers.ts';
import { DiagramPreview } from './DiagramPreview.tsx';
import { TikZJaxRenderer } from './TikZJaxRenderer.tsx';

interface DiagramBankViewProps {
  extraTemplates?: MauHinh[];
  questions?: CauHoi[];
  onDeleteCustomTemplate?: (ma: string) => void;
  onAttachFigureToQuestion?: (
    questionId: string,
    payload: {
      maMau: string;
      thongSo: ThongSoGiaTri;
      placement: ViTriHinh;
    },
  ) => void;
}

type BankFilterMon = 'Tất cả' | MonHoc | 'Tự lưu';

interface LazyTemplateCardProps {
  mau: MauHinh;
  selected: boolean;
  onSelect: () => void;
}

function LazyTemplateCard({ mau, selected, onSelect }: LazyTemplateCardProps) {
  const cardRef = useRef<HTMLButtonElement | null>(null);
  const [hasIntersected, setHasIntersected] = useState(false);

  useEffect(() => {
    const el = cardRef.current;
    if (!el || hasIntersected) return;
    if (typeof IntersectionObserver === 'undefined') {
      setHasIntersected(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setHasIntersected(true);
          observer.disconnect();
        }
      },
      { rootMargin: '180px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasIntersected]);

  const regEntry = FIGURE_LIBRARY_REG[mau.ma];
  const lessons = regEntry?.lessons || [];

  const tikzPreviewCode = useMemo(() => {
    if (!hasIntersected) return '';
    if (regEntry) {
      const rendered = renderFigureSafe(mau.ma);
      return rendered.ok ? rendered.tikz : '';
    }
    const defaults = taoThongSoMacDinh(mau);
    return mau.sinhMaTikZ(defaults);
  }, [hasIntersected, mau, regEntry]);

  const texPkg = chuanHoaTexPackages(mau.texPackages);

  return (
    <button
      ref={cardRef}
      type="button"
      data-testid={`bank-card-${mau.ma}`}
      onClick={onSelect}
      className={`text-left rounded-xl border p-3 transition-all cursor-pointer flex flex-col gap-2 bg-white ${
        selected
          ? 'border-blue-600 ring-2 ring-blue-500/20 shadow-sm'
          : 'border-slate-200/90 hover:border-slate-300 hover:shadow-xs'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div
            className={`text-xs font-bold leading-snug line-clamp-2 ${
              selected ? 'text-blue-900' : 'text-slate-900'
            }`}
          >
            {mau.ten}
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-slate-500 truncate">
            {mau.ma}
          </div>
        </div>
        <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
          {mau.laMauTuyChinh ? 'Tự lưu' : mau.mon}
        </span>
      </div>

      {/* Lazy TikZJax render surface */}
      <div className="h-32 w-full rounded-lg border border-slate-100 bg-slate-50/70 flex items-center justify-center overflow-hidden p-1.5">
        {!hasIntersected ? (
          <span className="text-[11px] text-slate-400">Đang chờ hiển thị...</span>
        ) : tikzPreviewCode ? (
          <div className="w-full h-full flex items-center justify-center overflow-hidden pointer-events-none [&_svg]:max-h-28 [&_svg]:max-w-full [&_svg]:w-auto [&_svg]:h-auto">
            <TikZJaxRenderer
              tikzCode={tikzPreviewCode}
              texPackages={texPkg}
            />
          </div>
        ) : (
          <span className="text-[11px] text-slate-400">{mau.linhVuc}</span>
        )}
      </div>

      {/* Related lessons or domain footer */}
      <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1 mt-auto">
        {lessons.length > 0 ? (
          <>
            {lessons.slice(0, 3).map((lid) => {
              const info = findLessonById(lid, 'Vật lí');
              return (
                <span
                  key={lid}
                  title={info?.displayLabel || lid}
                  className="rounded bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-blue-700"
                >
                  {lid}
                </span>
              );
            })}
            {lessons.length > 3 && (
              <span className="text-[10px] font-medium text-slate-500">
                +{lessons.length - 3}
              </span>
            )}
          </>
        ) : (
          <span className="truncate">{mau.linhVuc}</span>
        )}
      </div>
    </button>
  );
}

export function DiagramBankView({
  extraTemplates = [],
  questions = [],
  onDeleteCustomTemplate,
  onAttachFigureToQuestion,
}: DiagramBankViewProps) {
  const allTemplates = useMemo(
    () => layTatCaMauHinh(extraTemplates),
    [extraTemplates],
  );

  const [filterMon, setFilterMon] = useState<BankFilterMon>('Vật lí');
  const [gradeFilter, setGradeFilter] = useState<string>('');
  const [chapterFilter, setChapterFilter] = useState<string>('');
  const [lessonFilter, setLessonFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCode, setSelectedCode] = useState<string>(
    KHO_MAU_HINH.find((m) => m.mon === 'Vật lí')?.ma || KHO_MAU_HINH[0].ma,
  );
  const [paramDrafts, setParamDrafts] = useState<Record<string, ThongSoGiaTri>>(() => {
    const initial: Record<string, ThongSoGiaTri> = {};
    for (const m of allTemplates) {
      initial[m.ma] = taoThongSoMacDinh(m);
    }
    return initial;
  });
  const [jsonTextDrafts, setJsonTextDrafts] = useState<Record<string, string>>({});
  const [targetQuestionId, setTargetQuestionId] = useState<string>('');
  const [attachFeedback, setAttachFeedback] = useState<string | null>(null);
  const [copiedTikz, setCopiedTikz] = useState(false);

  useEffect(() => {
    if (questions.length === 0) {
      setTargetQuestionId('');
      return;
    }
    if (!targetQuestionId || !questions.some((q) => q.id === targetQuestionId)) {
      setTargetQuestionId(questions[0].id);
    }
  }, [questions, targetQuestionId]);

  const gradeChapters = useMemo(() => {
    if (!gradeFilter) return [];
    return CATALOG.grades[gradeFilter]?.chapters || [];
  }, [gradeFilter]);

  const chapterLessons = useMemo(() => {
    if (!gradeFilter) return [];
    const chList = chapterFilter
      ? gradeChapters.filter((ch) => String(ch.no) === chapterFilter)
      : gradeChapters;
    return chList.flatMap((ch) =>
      ch.lessons.map((lesson) => {
        const lid = buildLessonId(gradeFilter, lesson.no);
        const tplCount = figureLibraryForLesson(lid).length;
        return {
          lid,
          lesson,
          chapter: ch,
          tplCount,
        };
      }),
    );
  }, [gradeFilter, chapterFilter, gradeChapters]);

  const lessonAllowedSet = useMemo(() => {
    if (lessonFilter) {
      return new Set(figureLibraryForLesson(lessonFilter));
    }
    if (gradeFilter && chapterLessons.length > 0) {
      const ids = new Set<string>();
      for (const item of chapterLessons) {
        for (const id of figureLibraryForLesson(item.lid)) {
          ids.add(id);
        }
      }
      return ids;
    }
    return null;
  }, [lessonFilter, gradeFilter, chapterLessons]);

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allTemplates.filter((m) => {
      if (filterMon === 'Tự lưu') {
        if (!m.laMauTuyChinh) return false;
      } else if (filterMon !== 'Tất cả' && m.mon !== filterMon) {
        return false;
      }

      if (
        (filterMon === 'Vật lí' || filterMon === 'Tất cả') &&
        lessonAllowedSet !== null
      ) {
        if (!lessonAllowedSet.has(m.ma)) return false;
      }

      if (!q) return true;
      const reg = FIGURE_LIBRARY_REG[m.ma];
      const kwText = reg?.kw?.join(' ').toLowerCase() || '';
      const lessonText = reg?.lessons?.join(' ').toLowerCase() || '';
      return (
        m.ma.toLowerCase().includes(q) ||
        m.ten.toLowerCase().includes(q) ||
        m.linhVuc.toLowerCase().includes(q) ||
        kwText.includes(q) ||
        lessonText.includes(q)
      );
    });
  }, [allTemplates, filterMon, lessonAllowedSet, searchQuery]);

  const activeMau: MauHinh =
    filteredList.find((m) => m.ma === selectedCode) ??
    filteredList[0] ??
    allTemplates[0] ??
    KHO_MAU_HINH[0];

  const activeParams =
    paramDrafts[activeMau.ma] ?? taoThongSoMacDinh(activeMau);

  // 400ms debounced parameters for live TikZJax preview
  const [debouncedParams, setDebouncedParams] = useState<ThongSoGiaTri>(activeParams);
  const [debouncedMauId, setDebouncedMauId] = useState<string>(activeMau.ma);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedMauId(activeMau.ma);
      setDebouncedParams(activeParams);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [activeMau.ma, activeParams]);

  const effectivePreviewParams =
    debouncedMauId === activeMau.ma ? debouncedParams : activeParams;

  const checkResult = hopNhatVaKiemTraThongSo(
    activeMau.ma,
    activeParams,
    extraTemplates,
  );

  const activeTikzCode = useMemo(() => {
    if (FIGURE_LIBRARY_REG[activeMau.ma]) {
      const rendered = renderFigureSafe(activeMau.ma, activeParams);
      if (rendered.ok) return rendered.tikz;
    }
    return checkResult.mau
      ? checkResult.mau.sinhMaTikZ(checkResult.thongSo)
      : '';
  }, [activeMau.ma, activeParams, checkResult]);

  const activeRegEntry = FIGURE_LIBRARY_REG[activeMau.ma];

  const updateParam = (key: string, val: unknown) => {
    setParamDrafts((prev) => ({
      ...prev,
      [activeMau.ma]: {
        ...(prev[activeMau.ma] ?? taoThongSoMacDinh(activeMau)),
        [key]: val,
      },
    }));
  };

  const resetParams = () => {
    const defaults = taoThongSoMacDinh(activeMau);
    setParamDrafts((prev) => ({
      ...prev,
      [activeMau.ma]: defaults,
    }));
    setDebouncedParams(defaults);
    setJsonTextDrafts((prev) => {
      const next = { ...prev };
      for (const k of Object.keys(next)) {
        if (k.startsWith(`${activeMau.ma}::`)) {
          delete next[k];
        }
      }
      return next;
    });
  };

  const handleCopyTikz = async () => {
    if (!activeTikzCode) return;
    try {
      await navigator.clipboard.writeText(activeTikzCode);
      setCopiedTikz(true);
      window.setTimeout(() => setCopiedTikz(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
  };

  const handleAttachToQuestion = () => {
    if (!onAttachFigureToQuestion || !targetQuestionId) return;
    const targetIdx = questions.findIndex((q) => q.id === targetQuestionId);
    onAttachFigureToQuestion(targetQuestionId, {
      maMau: activeMau.ma,
      thongSo: { ...checkResult.thongSo },
      placement: chuanHoaViTriHinh(undefined, activeMau.ma),
    });
    setAttachFeedback(
      `Đã gắn mẫu "${activeMau.ma}" vào Câu ${targetIdx >= 0 ? targetIdx + 1 : 1}.`,
    );
    window.setTimeout(() => setAttachFeedback(null), 3000);
  };

  const showPhysicsCatalogFilter = filterMon === 'Vật lí' || filterMon === 'Tất cả';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left browser: filters, 3-level KNTT selector & lazy template card grid */}
      <div className="lg:col-span-7 surface-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900">
              Kho mẫu hình ({filteredList.length}/{allTemplates.length} mẫu)
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Chọn mẫu theo môn hoặc theo Lớp → Chương → Bài (SGK Vật lí KNTT), chỉnh tham số và gắn trực tiếp vào câu hỏi.
            </p>
          </div>
        </div>

        {/* Subject filter tabs */}
        <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100/90 p-1">
          {(['Vật lí', 'Toán', 'Hóa học', 'Tất cả', 'Tự lưu'] as const).map((mon) => (
            <button
              key={mon}
              type="button"
              data-testid={`bank-filter-${mon}`}
              onClick={() => {
                setFilterMon(mon);
                if (mon !== 'Vật lí' && mon !== 'Tất cả') {
                  setGradeFilter('');
                  setChapterFilter('');
                  setLessonFilter('');
                }
              }}
              className={`flex-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 ${
                filterMon === mon
                  ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-600/20'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              {mon}
            </button>
          ))}
        </div>

        {/* 3-level KNTT Physics filter: Grade -> Chapter -> Lesson (N) */}
        {showPhysicsCatalogFilter && (
          <div
            data-testid="bank-physics-kntt-filter"
            className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <Layers className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                Lọc theo SGK Vật lí 2018 (Kết nối tri thức)
              </span>
              {(gradeFilter || chapterFilter || lessonFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    setGradeFilter('');
                    setChapterFilter('');
                    setLessonFilter('');
                  }}
                  className="text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
                >
                  Bỏ lọc bài SGK
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                aria-label="Chọn lớp SGK Vật lí"
                data-testid="bank-grade-select"
                value={gradeFilter}
                onChange={(e) => {
                  setGradeFilter(e.target.value);
                  setChapterFilter('');
                  setLessonFilter('');
                }}
                className="control-input px-2.5 py-1.5 text-xs"
              >
                <option value="">Tất cả lớp (10, 11, 12)</option>
                <option value="10">Lớp 10</option>
                <option value="11">Lớp 11</option>
                <option value="12">Lớp 12</option>
              </select>

              <select
                aria-label="Chọn chương SGK Vật lí"
                data-testid="bank-chapter-select"
                disabled={!gradeFilter}
                value={chapterFilter}
                onChange={(e) => {
                  setChapterFilter(e.target.value);
                  setLessonFilter('');
                }}
                className="control-input px-2.5 py-1.5 text-xs disabled:opacity-50"
              >
                <option value="">Tất cả chương</option>
                {gradeChapters.map((ch) => (
                  <option key={ch.no} value={String(ch.no)}>
                    {formatChapterTitle(ch)}
                  </option>
                ))}
              </select>

              <select
                aria-label="Chọn bài SGK Vật lí"
                data-testid="bank-lesson-select"
                disabled={!gradeFilter}
                value={lessonFilter}
                onChange={(e) => setLessonFilter(e.target.value)}
                className="control-input px-2.5 py-1.5 text-xs disabled:opacity-50"
              >
                <option value="">Tất cả bài học</option>
                {chapterLessons.map((item) => (
                  <option key={item.lid} value={item.lid}>
                    Bài {item.lesson.no}. {item.lesson.title} ({item.tplCount})
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Search box */}
        <div className="relative">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo mã mẫu (vd: incline), tên hình, từ khóa hoặc mã bài (L10-B09)..."
            aria-label="Tìm mẫu hình"
            data-testid="bank-search-input"
            className="control-input w-full pl-9 pr-3 py-2 text-sm placeholder:text-slate-400"
          />
        </div>

        {/* Lazy Card Grid */}
        <div className="max-h-[540px] lg:max-h-[720px] overflow-y-auto pr-1">
          {filteredList.length === 0 ? (
            <div className="rounded-xl border border-slate-200 p-6 text-center text-sm text-slate-500">
              Không có mẫu hình phù hợp với bộ lọc hiện tại.
            </div>
          ) : (
            <div
              data-testid="bank-template-grid"
              className="grid grid-cols-1 sm:grid-cols-2 gap-3"
            >
              {filteredList.map((m) => (
                <LazyTemplateCard
                  key={m.ma}
                  mau={m}
                  selected={m.ma === activeMau.ma}
                  onSelect={() => setSelectedCode(m.ma)}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right detail editor & 400ms debounced live preview */}
      <div className="lg:col-span-5 surface-card p-5 sm:p-6 space-y-5 lg:sticky lg:top-6">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-200">
          <div className="min-w-0">
            <div className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5 mb-1">
              <span className="font-semibold text-blue-700">{activeMau.mon}</span>
              <span aria-hidden="true">·</span>
              <span>{activeMau.linhVuc}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-semibold text-slate-700">{activeMau.ma}</span>
              {activeMau.laMauTuyChinh && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-emerald-700">Mẫu tự lưu</span>
                </>
              )}
            </div>
            <h3 className="text-lg font-bold tracking-tight text-slate-900">
              {activeMau.ten}
            </h3>
            <p className="text-xs text-slate-600 mt-1">{activeMau.moTa}</p>
            {activeRegEntry?.lessons && activeRegEntry.lessons.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {activeRegEntry.lessons.map((lid) => {
                  const info = findLessonById(lid, 'Vật lí');
                  return (
                    <span
                      key={lid}
                      className="rounded-md bg-blue-50 border border-blue-200/70 px-2 py-0.5 text-[11px] font-medium text-blue-800"
                    >
                      {info ? `${lid}: Bài ${info.lesson.no}. ${info.lesson.title}` : lid}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {activeMau.laMauTuyChinh && onDeleteCustomTemplate && (
              <button
                type="button"
                onClick={() => onDeleteCustomTemplate(activeMau.ma)}
                className="btn-danger-ghost px-3 py-1.5 text-xs cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Xóa mẫu
              </button>
            )}
            <button
              type="button"
              onClick={resetParams}
              className="btn-secondary px-3 py-1.5 text-xs cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
              Mặc định
            </button>
          </div>
        </div>

        {/* Validation status */}
        <div
          className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs ${
            checkResult.ketQua.hopLe
              ? 'border-emerald-200 bg-emerald-50/60 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          {checkResult.ketQua.hopLe ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" aria-hidden="true" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
          )}
          <div>
            <span className="font-semibold">
              {checkResult.ketQua.hopLe
                ? 'Thông số hợp lệ'
                : 'Vi phạm điều kiện hợp lệ'}
              :{' '}
            </span>
            <span>
              {checkResult.ketQua.hopLe
                ? activeMau.moTaDieuKien
                : checkResult.ketQua.loi}
            </span>
          </div>
        </div>

        {/* Parameter Inputs */}
        <div className="space-y-3" data-testid="bank-param-editor">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-slate-900">
              Chỉnh tham số ({activeMau.thongSo.length} tham số)
            </h4>
            <span className="text-[11px] text-slate-500">Tự cập nhật sau 400 ms</span>
          </div>

          {activeMau.thongSo.length === 0 ? (
            <p className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-xs text-slate-600">
              Mẫu này là sơ đồ/mô hình cố định, không cần tham số tùy chỉnh.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {activeMau.thongSo.map((def) => {
                const regSpec: FigureLibraryParamSpec | undefined =
                  activeRegEntry?.params?.[def.key];
                const val = activeParams[def.key] ?? def.macDinh;
                const id = `bank-${activeMau.ma}-${def.key}`;
                const unitText = regSpec?.u || def.donVi;
                const noteText = regSpec?.note || def.moTa;

                if (def.kieu === 'boolean') {
                  return (
                    <label
                      key={def.key}
                      htmlFor={id}
                      className="sm:col-span-2 flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 cursor-pointer hover:bg-slate-50"
                    >
                      <div>
                        <span className="block text-xs font-semibold text-slate-800">
                          {def.ten}
                        </span>
                        <span className="block text-[11px] text-slate-500">
                          {noteText}
                        </span>
                      </div>
                      <input
                        id={id}
                        type="checkbox"
                        checked={Boolean(val)}
                        onChange={(e) => updateParam(def.key, e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-sky-700 focus:ring-sky-600"
                      />
                    </label>
                  );
                }

                if (def.kieu === 'json') {
                  const bufKey = `${activeMau.ma}::${def.key}`;
                  const serializedDefault =
                    typeof val === 'string' ? val : JSON.stringify(val);
                  const textVal = jsonTextDrafts[bufKey] ?? serializedDefault;
                  let jsonParseErr: string | null = null;
                  try {
                    JSON.parse(textVal);
                  } catch {
                    jsonParseErr = 'Cú pháp JSON chưa hợp lệ';
                  }
                  return (
                    <div
                      key={def.key}
                      className="sm:col-span-2 rounded-lg border border-slate-200 p-2.5 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor={id}
                          className="text-xs font-semibold text-slate-800"
                        >
                          {def.ten}
                        </label>
                        <span className="font-mono text-[11px] text-slate-400">
                          {def.key} (JSON)
                        </span>
                      </div>
                      <textarea
                        id={id}
                        rows={2}
                        value={textVal}
                        onChange={(e) => {
                          const rawText = e.target.value;
                          setJsonTextDrafts((prev) => ({ ...prev, [bufKey]: rawText }));
                          try {
                            const parsed = JSON.parse(rawText);
                            updateParam(def.key, parsed);
                          } catch {
                            updateParam(def.key, rawText);
                          }
                        }}
                        className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-mono text-slate-900 focus:border-sky-600 focus:outline-none"
                      />
                      {jsonParseErr && (
                        <p className="text-[11px] font-medium text-rose-700">{jsonParseErr}</p>
                      )}
                      <p className="text-[11px] text-slate-500">{noteText}</p>
                    </div>
                  );
                }

                return (
                  <div
                    key={def.key}
                    className="rounded-lg border border-slate-200 p-2.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor={id}
                        className="text-xs font-semibold text-slate-800"
                      >
                        {def.ten}
                        {unitText ? ` (${unitText})` : ''}
                      </label>
                      <span className="font-mono text-[10px] text-slate-400">
                        {def.key}
                      </span>
                    </div>
                    <input
                      id={id}
                      data-testid={`bank-param-input-${def.key}`}
                      type={def.kieu === 'number' ? 'number' : 'text'}
                      step={def.step ?? 'any'}
                      value={
                        def.kieu === 'number' && Number.isNaN(Number(val))
                          ? ''
                          : String(val ?? '')
                      }
                      onChange={(e) => {
                        if (def.kieu === 'number') {
                          const parsed =
                            e.target.value === '' ? NaN : Number(e.target.value);
                          updateParam(def.key, parsed);
                        } else {
                          updateParam(def.key, e.target.value);
                        }
                      }}
                      className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-900 focus:border-sky-600 focus:outline-none"
                    />
                    {noteText && (
                      <p className="text-[11px] text-slate-500 line-clamp-2">{noteText}</p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 400ms Debounced Live Preview */}
        <DiagramPreview
          maMau={activeMau.ma}
          thongSo={effectivePreviewParams}
          extraTemplates={extraTemplates}
          macDinhMoTikZ={false}
        />

        {/* Attach to Question & Copy TikZ actions */}
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-800">
              Thao tác nhanh với mẫu hình
            </span>
            <button
              type="button"
              data-testid="copy-tikz-btn"
              onClick={() => void handleCopyTikz()}
              disabled={!activeTikzCode}
              className="btn-secondary px-3 py-1.5 text-xs cursor-pointer"
            >
              {copiedTikz ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  Đã sao chép mã TikZ
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                  Sao chép mã TikZ
                </>
              )}
            </button>
          </div>

          {onAttachFigureToQuestion && (
            <div className="space-y-2 pt-2 border-t border-slate-200/80">
              <label
                htmlFor="bank-attach-question-select"
                className="block text-xs font-semibold text-slate-700"
              >
                Dùng cho câu số…
              </label>
              {questions.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Danh sách câu hỏi hiện đang trống. Hãy soạn hoặc nạp đề mẫu ở tab Soạn câu hỏi để gắn hình trực tiếp.
                </p>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    id="bank-attach-question-select"
                    data-testid="attach-to-question-select"
                    value={targetQuestionId}
                    onChange={(e) => setTargetQuestionId(e.target.value)}
                    className="control-input flex-1 min-w-[180px] px-2.5 py-1.5 text-xs"
                  >
                    {questions.map((q, idx) => {
                      const snippet = q.noiDung.replace(/\s+/g, ' ').trim().slice(0, 48);
                      return (
                        <option key={q.id} value={q.id}>
                          Câu {idx + 1}: {snippet}
                          {q.noiDung.length > 48 ? '...' : ''}
                        </option>
                      );
                    })}
                  </select>
                  <button
                    type="button"
                    data-testid="attach-to-question-btn"
                    onClick={handleAttachToQuestion}
                    disabled={!checkResult.ketQua.hopLe}
                    className="btn-primary px-3.5 py-1.5 text-xs cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    Áp dụng
                  </button>
                </div>
              )}
              {attachFeedback && (
                <p
                  data-testid="attach-feedback"
                  className="text-xs font-semibold text-emerald-700"
                >
                  {attachFeedback}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
