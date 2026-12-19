import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Search, Sparkles, X } from 'lucide-react';
import type { LopHoc, MonHoc } from '../types/exam.ts';
import {
  extractGradeNumber,
  filterLessonsByQuery,
  formatChapterTitle,
  getAllLessonsForGrade,
  getCatalogForSubjectGrade,
  getChapterSuggestions,
  lessonId,
  resolveSelectedLessons,
} from '../utils/curriculumCatalog.ts';

const PHYSICS_LESSONS_STORAGE_KEY = 'rade_physics_selected_lessons_v1';

export function isPhysicsCatalogGrade(mon: MonHoc | string, lop: LopHoc | string): boolean {
  if (mon !== 'Vật lí') return false;
  const g = extractGradeNumber(lop);
  return g === '10' || g === '11' || g === '12';
}

export function loadSavedPhysicsLessons(lop: LopHoc | string): string[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const g = extractGradeNumber(lop);
    if (!g) return [];
    const raw = localStorage.getItem(PHYSICS_LESSONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const list = parsed?.[g];
    if (!Array.isArray(list)) return [];
    return list.map((x) => String(x)).filter(Boolean);
  } catch {
    return [];
  }
}

export function savePhysicsLessons(lop: LopHoc | string, ids: string[]): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const g = extractGradeNumber(lop);
    if (!g) return;
    const raw = localStorage.getItem(PHYSICS_LESSONS_STORAGE_KEY);
    const parsed: Record<string, string[]> =
      raw && typeof JSON.parse(raw) === 'object' ? JSON.parse(raw) : {};
    parsed[g] = Array.from(new Set(ids));
    localStorage.setItem(PHYSICS_LESSONS_STORAGE_KEY, JSON.stringify(parsed));
  } catch {
    // Ignore storage quota errors
  }
}

interface PhysicsCatalogSelectorProps {
  mon: MonHoc;
  lop: LopHoc;
  selectedLessonIds: string[];
  customTopic: string;
  onChangeSelectedLessons: (ids: string[]) => void;
  onChangeCustomTopic: (val: string) => void;
}

export function PhysicsCatalogSelector({
  mon,
  lop,
  selectedLessonIds,
  customTopic,
  onChangeSelectedLessons,
  onChangeCustomTopic,
}: PhysicsCatalogSelectorProps) {
  const catalogData = useMemo(
    () => getCatalogForSubjectGrade(mon, lop),
    [mon, lop],
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [expandedChapters, setExpandedChapters] = useState<Record<number, boolean>>(() => {
    const firstNo = catalogData?.grade.chapters[0]?.no ?? 1;
    return { [firstNo]: true };
  });
  const [activeChapterNo, setActiveChapterNo] = useState<number>(
    () => catalogData?.grade.chapters[0]?.no ?? 1,
  );

  useEffect(() => {
    const firstNo = catalogData?.grade.chapters[0]?.no ?? 1;
    setExpandedChapters({ [firstNo]: true });
    setActiveChapterNo(firstNo);
    setSearchQuery('');
  }, [catalogData?.gradeKey, catalogData?.grade.chapters]);

  const allLessons = useMemo(
    () => getAllLessonsForGrade(mon, lop),
    [mon, lop],
  );

  const filteredIds = useMemo(() => {
    if (!searchQuery.trim()) return null;
    const matched = filterLessonsByQuery(allLessons, searchQuery);
    return new Set(matched.map((m) => m.id));
  }, [allLessons, searchQuery]);

  const selectedResolved = useMemo(
    () => resolveSelectedLessons(selectedLessonIds, mon, lop),
    [selectedLessonIds, mon, lop],
  );

  const selectedSet = useMemo(
    () => new Set(selectedLessonIds.map((x) => x.toUpperCase())),
    [selectedLessonIds],
  );

  const chapterSuggestions = useMemo(
    () => getChapterSuggestions(mon, lop, activeChapterNo),
    [mon, lop, activeChapterNo],
  );

  if (!catalogData) return null;

  const { gradeKey, grade } = catalogData;

  const updateSelection = (nextIds: string[]) => {
    const unique = Array.from(new Set(nextIds));
    savePhysicsLessons(lop, unique);
    onChangeSelectedLessons(unique);
  };

  const toggleLesson = (id: string) => {
    if (selectedSet.has(id.toUpperCase())) {
      updateSelection(selectedLessonIds.filter((x) => x.toUpperCase() !== id.toUpperCase()));
    } else {
      updateSelection([...selectedLessonIds, id]);
    }
  };

  const toggleChapterSelection = (chapterNo: number) => {
    const chapter = grade.chapters.find((c) => c.no === chapterNo);
    if (!chapter) return;
    const chIds = chapter.lessons.map((l) => lessonId(gradeKey, l.no));
    const allChecked = chIds.every((id) => selectedSet.has(id.toUpperCase()));
    if (allChecked) {
      const chSet = new Set(chIds.map((x) => x.toUpperCase()));
      updateSelection(selectedLessonIds.filter((id) => !chSet.has(id.toUpperCase())));
    } else {
      updateSelection([...selectedLessonIds, ...chIds]);
    }
    setActiveChapterNo(chapterNo);
  };

  const handleToggleChapterAccordion = (chapterNo: number) => {
    setActiveChapterNo(chapterNo);
    setExpandedChapters((prev) => ({
      ...prev,
      [chapterNo]: !prev[chapterNo],
    }));
  };

  return (
    <div className="space-y-2.5" data-testid="physics-catalog-selector">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-700">
          Chủ đề SGK Vật lí {gradeKey} (Kết nối tri thức)
        </span>
        {selectedResolved.length > 0 && (
          <button
            type="button"
            data-testid="clear-all-lessons-btn"
            onClick={() => updateSelection([])}
            className="text-[11px] font-semibold text-rose-700 hover:underline cursor-pointer"
          >
            Bỏ chọn tất cả ({selectedResolved.length})
          </button>
        )}
      </div>

      {/* Selected lesson chips bar */}
      {selectedResolved.length > 0 ? (
        <div
          data-testid="selected-lesson-chips"
          className="flex flex-wrap gap-1.5 rounded-xl border border-blue-200 bg-blue-50/60 p-2"
        >
          {selectedResolved.map((item) => (
            <span
              key={item.id}
              data-testid={`selected-chip-${item.id}`}
              className="inline-flex items-center gap-1 rounded-lg border border-blue-300 bg-white px-2 py-1 text-[11px] font-semibold text-blue-900 shadow-2xs"
            >
              <span className="max-w-[205px] truncate" title={item.displayLabel}>
                {item.shortLabel}
              </span>
              <button
                type="button"
                aria-label={`Bỏ chọn ${item.shortLabel}`}
                data-testid={`remove-chip-${item.id}`}
                onClick={() => toggleLesson(item.id)}
                className="rounded p-0.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
              >
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      ) : (
        <p className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] text-slate-600">
          Chưa chọn bài SGK nào. Tích chọn 1 hoặc nhiều bài bên dưới (có thể chọn nhiều chương).
        </p>
      )}

      {/* Quick search */}
      <div className="relative">
        <Search
          className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          type="text"
          data-testid="lesson-search-input"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Tìm nhanh theo số bài hoặc tên bài..."
          aria-label="Tìm nhanh bài học SGK"
          className="control-input w-full pl-8 pr-8 py-2 text-xs placeholder:text-slate-400"
        />
        {searchQuery && (
          <button
            type="button"
            aria-label="Xóa từ khóa tìm bài"
            onClick={() => setSearchQuery('')}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Hierarchical Chapter -> Lesson accordion */}
      <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white divide-y divide-slate-200">
        {grade.chapters.map((chapter) => {
          const chLessonIds = chapter.lessons.map((l) => lessonId(gradeKey, l.no));
          const checkedCount = chLessonIds.filter((id) =>
            selectedSet.has(id.toUpperCase()),
          ).length;
          const allChecked =
            chLessonIds.length > 0 && checkedCount === chLessonIds.length;
          const visibleLessons = chapter.lessons.filter((l) => {
            if (!filteredIds) return true;
            return filteredIds.has(lessonId(gradeKey, l.no));
          });

          if (filteredIds && visibleLessons.length === 0) {
            return null;
          }

          const isExpanded = Boolean(filteredIds) || Boolean(expandedChapters[chapter.no]);

          return (
            <div key={chapter.no} data-testid={`catalog-chapter-${chapter.no}`}>
              <div
                className={`min-h-[44px] flex items-center justify-between gap-2 px-2.5 py-2 transition-colors ${
                  activeChapterNo === chapter.no ? 'bg-slate-50' : 'bg-white'
                }`}
              >
                <button
                  type="button"
                  data-testid={`chapter-toggle-${chapter.no}`}
                  aria-expanded={isExpanded}
                  onClick={() => handleToggleChapterAccordion(chapter.no)}
                  className="flex-1 min-w-0 flex items-center gap-1.5 text-left text-xs font-bold text-slate-800 hover:text-blue-700 cursor-pointer py-1"
                >
                  {isExpanded ? (
                    <ChevronDown className="w-4 h-4 shrink-0 text-slate-500" aria-hidden="true" />
                  ) : (
                    <ChevronRight className="w-4 h-4 shrink-0 text-slate-500" aria-hidden="true" />
                  )}
                  <span className="truncate">{formatChapterTitle(chapter)}</span>
                  {checkedCount > 0 && (
                    <span className="shrink-0 rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-800 tabular-nums">
                      {checkedCount}/{chapter.lessons.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  data-testid={`select-chapter-${chapter.no}-btn`}
                  onClick={() => toggleChapterSelection(chapter.no)}
                  className={`shrink-0 rounded-lg border px-2 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                    allChecked
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-400 hover:text-blue-700'
                  }`}
                >
                  {allChecked ? 'Bỏ chương' : 'Chọn cả chương'}
                </button>
              </div>

              {isExpanded && (
                <div className="border-t border-slate-100 bg-slate-50/40 divide-y divide-slate-100">
                  {visibleLessons.map((lesson) => {
                    const id = lessonId(gradeKey, lesson.no);
                    const checked = selectedSet.has(id.toUpperCase());
                    return (
                      <label
                        key={id}
                        data-testid={`lesson-row-${id}`}
                        className={`min-h-[44px] flex items-center gap-2.5 px-3 py-2 text-xs cursor-pointer transition-colors ${
                          checked
                            ? 'bg-blue-50/70 text-blue-950 font-semibold'
                            : 'text-slate-800 hover:bg-white'
                        }`}
                      >
                        <input
                          type="checkbox"
                          data-testid={`lesson-checkbox-${id}`}
                          checked={checked}
                          onChange={() => {
                            setActiveChapterNo(chapter.no);
                            toggleLesson(id);
                          }}
                          className="h-4 w-4 shrink-0 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                        />
                        <span className="flex-1 leading-snug">
                          Bài {lesson.no}. {lesson.title}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        {filteredIds && filteredIds.size === 0 && (
          <div className="p-4 text-center text-xs text-slate-500">
            Không tìm thấy bài học phù hợp với &ldquo;{searchQuery}&rdquo;.
          </div>
        )}
      </div>

      {/* Optional scoped custom topic */}
      <div className="space-y-1.5 pt-1">
        <label
          htmlFor="input-chu-de"
          className="block text-xs font-semibold text-slate-700"
        >
          Chủ đề tự gõ thêm (không bắt buộc)
        </label>
        <input
          id="input-chu-de"
          data-testid="custom-topic-input"
          type="text"
          value={customTopic}
          onChange={(e) => onChangeCustomTopic(e.target.value)}
          placeholder="Ví dụ: bài toán thực tế về phanh xe (chỉ trong các bài đã tích)"
          className="control-input w-full px-3 py-2 text-xs placeholder:text-slate-400"
        />
      </div>

      {/* 3 Dynamic chapter suggestions */}
      {chapterSuggestions.length > 0 && (
        <div className="space-y-1" data-testid="chapter-suggestions-box">
          <div className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
            <Sparkles className="w-3 h-3 text-blue-600" aria-hidden="true" />
            <span>Gợi ý nhanh trong Chương đang mở:</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {chapterSuggestions.map((item) => {
              const isSelected = selectedSet.has(item.lessonId.toUpperCase());
              return (
                <button
                  key={item.lessonId}
                  type="button"
                  data-testid="chapter-suggestion-btn"
                  onClick={() => toggleLesson(item.lessonId)}
                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] text-left cursor-pointer transition-colors ${
                    isSelected
                      ? 'border-blue-600 bg-blue-50 text-blue-800 font-semibold'
                      : 'border-slate-200 bg-slate-50/80 text-slate-700 hover:border-blue-300 hover:bg-blue-50/40'
                  }`}
                >
                  {item.fullLabel}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
