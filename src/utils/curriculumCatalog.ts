import knttVatLiRaw from '../data/kntt-vat-li.json' with { type: 'json' };
import type { ChuDeTaiLieu, LopHoc, MonHoc } from '../types/exam.ts';

export interface CatalogLesson {
  no: number;
  title: string;
  tags: string[];
}

export interface CatalogChapter {
  no: number;
  roman?: string;
  title: string;
  lessons: CatalogLesson[];
}

export interface CatalogGrade {
  label?: string;
  chapters: CatalogChapter[];
}

export interface SubjectCatalog {
  source?: string;
  subject: string;
  book: string;
  program: string;
  grades: Record<string, CatalogGrade>;
}

const ROMAN_NUMERALS = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

export function toRomanNumeral(no: number): string {
  const n = Math.floor(no);
  if (n >= 1 && n < ROMAN_NUMERALS.length) return ROMAN_NUMERALS[n];
  return String(n);
}

export function formatChapterTitle(
  chapter?: Pick<CatalogChapter, 'no' | 'roman' | 'title'> | null,
): string {
  if (!chapter?.title) return '';
  if (/^Chương\s+/i.test(chapter.title.trim())) return chapter.title.trim();
  const roman = chapter.roman || toRomanNumeral(chapter.no);
  return `Chương ${roman}. ${chapter.title}`;
}

export const CATALOG: SubjectCatalog = knttVatLiRaw as SubjectCatalog;

export const CATALOGS_BY_SUBJECT: Partial<Record<MonHoc, SubjectCatalog>> = {
  'Vật lí': CATALOG,
};

export function extractGradeNumber(lop: LopHoc | string | number): string {
  if (typeof lop === 'number') return String(lop);
  const m = String(lop || '').match(/\d+/);
  return m ? m[0] : '';
}

export function lessonId(grade: string | number, lessonNo: number): string {
  const g = extractGradeNumber(grade);
  const numStr = String(Math.max(0, Math.floor(lessonNo))).padStart(2, '0');
  return `L${g}-B${numStr}`;
}

export function parseLessonId(id: string): { grade: string; lessonNo: number } | null {
  const m = String(id || '').trim().match(/^L(\d+)-B(\d+)$/i);
  if (!m) return null;
  return {
    grade: m[1],
    lessonNo: Number(m[2]),
  };
}

export function formatLessonCode(lessonNo: number): string {
  return `B${String(Math.max(0, Math.floor(lessonNo))).padStart(2, '0')}`;
}

export function formatLessonDisplay(
  lesson: Pick<CatalogLesson, 'no' | 'title'>,
  chapter?: Pick<CatalogChapter, 'no' | 'roman' | 'title'> | null,
): string {
  const base = `Bài ${lesson.no}. ${lesson.title}`;
  const chTitle = formatChapterTitle(chapter);
  return chTitle ? `${base} (${chTitle})` : base;
}

export function formatShortLessonTag(
  lesson: Pick<CatalogLesson, 'no' | 'title'>,
): string {
  return `Bài ${lesson.no} - ${lesson.title}`;
}

export function getCatalogForSubjectGrade(
  mon: MonHoc | string,
  lop: LopHoc | string,
): { catalog: SubjectCatalog; gradeKey: string; grade: CatalogGrade } | null {
  const catalog = CATALOGS_BY_SUBJECT[mon as MonHoc];
  if (!catalog) return null;
  const gradeKey = extractGradeNumber(lop);
  const grade = catalog.grades[gradeKey];
  if (!grade) return null;
  return { catalog, gradeKey, grade };
}

export interface ResolvedCatalogLesson {
  id: string;
  shortCode: string;
  gradeKey: string;
  chapter: CatalogChapter;
  lesson: CatalogLesson;
  displayLabel: string;
  shortLabel: string;
  sourceLabel: string;
}

export function getAllLessonsForGrade(
  mon: MonHoc | string,
  lop: LopHoc | string,
): ResolvedCatalogLesson[] {
  const found = getCatalogForSubjectGrade(mon, lop);
  if (!found) return [];
  const items: ResolvedCatalogLesson[] = [];
  for (const chapter of found.grade.chapters) {
    for (const lesson of chapter.lessons) {
      const id = lessonId(found.gradeKey, lesson.no);
      items.push({
        id,
        shortCode: formatLessonCode(lesson.no),
        gradeKey: found.gradeKey,
        chapter,
        lesson,
        displayLabel: formatLessonDisplay(lesson, chapter),
        shortLabel: formatShortLessonTag(lesson),
        sourceLabel: `SGK Kết nối tri thức Vật lí ${found.gradeKey}, Bài ${lesson.no}`,
      });
    }
  }
  return items;
}

export function findLessonById(
  id: string,
  mon: MonHoc | string = 'Vật lí',
): ResolvedCatalogLesson | null {
  const parsed = parseLessonId(id);
  if (!parsed) return null;
  const found = getCatalogForSubjectGrade(mon, parsed.grade);
  if (!found) return null;
  for (const chapter of found.grade.chapters) {
    const lesson = chapter.lessons.find((l) => l.no === parsed.lessonNo);
    if (lesson) {
      return {
        id: lessonId(parsed.grade, lesson.no),
        shortCode: formatLessonCode(lesson.no),
        gradeKey: parsed.grade,
        chapter,
        lesson,
        displayLabel: formatLessonDisplay(lesson, chapter),
        shortLabel: formatShortLessonTag(lesson),
        sourceLabel: `SGK Kết nối tri thức Vật lí ${parsed.grade}, Bài ${lesson.no}`,
      };
    }
  }
  return null;
}

export function resolveSelectedLessons(
  ids: string[] | undefined,
  mon: MonHoc | string = 'Vật lí',
  lop?: LopHoc | string,
): ResolvedCatalogLesson[] {
  if (!Array.isArray(ids) || ids.length === 0) return [];
  const gradeKey = lop ? extractGradeNumber(lop) : '';
  const allOrdered = gradeKey
    ? getAllLessonsForGrade(mon, gradeKey)
    : Object.keys(CATALOGS_BY_SUBJECT[mon as MonHoc]?.grades || {}).flatMap((gk) =>
        getAllLessonsForGrade(mon, gk),
      );
  const idSet = new Set(ids.map((x) => x.trim().toUpperCase()));
  return allOrdered.filter((item) => idSet.has(item.id.toUpperCase()));
}

export function getAllowedTagsForLessons(
  ids: string[] | undefined,
  mon: MonHoc | string = 'Vật lí',
): string[] {
  if (!Array.isArray(ids) || ids.length === 0) return [];
  const tagSet = new Set<string>();
  for (const id of ids) {
    const resolved = findLessonById(id, mon);
    if (!resolved) continue;
    for (const tag of resolved.lesson.tags) {
      if (tag && tag.trim()) tagSet.add(tag.trim());
    }
  }
  return Array.from(tagSet);
}

export function getChapterSuggestions(
  mon: MonHoc | string,
  lop: LopHoc | string,
  activeChapterNo?: number | null,
): Array<{ lessonId: string; title: string; fullLabel: string; tags: string[] }> {
  const found = getCatalogForSubjectGrade(mon, lop);
  if (!found || found.grade.chapters.length === 0) return [];

  const targetChapter =
    found.grade.chapters.find((ch) => ch.no === activeChapterNo) ??
    found.grade.chapters.find((ch) => ch.lessons.some((l) => l.tags.length > 0)) ??
    found.grade.chapters[0];

  if (!targetChapter) return [];

  // Pick up to 3 representative lessons from the active chapter (prefer varied lessons)
  const lessons = targetChapter.lessons;
  const picks: CatalogLesson[] = [];
  if (lessons.length <= 3) {
    picks.push(...lessons);
  } else {
    const tagged = lessons.filter((l) => l.tags.length > 0);
    for (const l of tagged) {
      if (picks.length >= 3) break;
      picks.push(l);
    }
    for (const l of lessons) {
      if (picks.length >= 3) break;
      if (!picks.some((p) => p.no === l.no)) picks.push(l);
    }
  }

  return picks.slice(0, 3).map((l) => ({
    lessonId: lessonId(found.gradeKey, l.no),
    title: l.title,
    fullLabel: `Bài ${l.no}. ${l.title}`,
    tags: l.tags,
  }));
}

export function buildMatrixTopicsFromLessons(
  ids: string[],
  mon: MonHoc | string = 'Vật lí',
  lop?: LopHoc | string,
): ChuDeTaiLieu[] {
  const resolved = resolveSelectedLessons(ids, mon, lop);
  return resolved.map((item) => ({
    id: `sgk_${item.id}`,
    maChuDe: item.shortCode,
    tenChuDe: item.displayLabel,
    yeuCauCanDat: `Chuẩn kiến thức, kỹ năng ${item.shortLabel} (${formatChapterTitle(item.chapter)}) theo SGK Kết nối tri thức Vật lí ${item.gradeKey}.`,
    congThuc: '',
    daiLuong: '',
    dangBaiThuongGap: `Bài tập và lý thuyết bám sát ${item.shortLabel}`,
    nguonThamChieu: item.sourceLabel,
    trongSo: 1,
    lessonId: item.id,
    isOutOfTextbook: false,
  }));
}

function normalizeVietnameseSearch(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function filterLessonsByQuery(
  lessons: ResolvedCatalogLesson[],
  query: string,
): ResolvedCatalogLesson[] {
  const q = normalizeVietnameseSearch(query);
  if (!q) return lessons;
  return lessons.filter((item) => {
    const hay = normalizeVietnameseSearch(
      `${item.id} ${item.shortCode} bai ${item.lesson.no} ${item.lesson.title} ${formatChapterTitle(item.chapter)}`,
    );
    return hay.includes(q);
  });
}

export interface DocumentLessonMismatchWarning {
  lessonId: string;
  lessonNo: number;
  title: string;
  warning: string;
}

/**
 * Checks whether uploaded document text/filenames appear to belong to a KNTT lesson
 * that is NOT currently selected by the teacher.
 */
export function detectDocumentOutsideLessons(
  documentTexts: string[],
  mon: MonHoc | string,
  lop: LopHoc | string,
  selectedLessonIds: string[],
): DocumentLessonMismatchWarning | null {
  if (mon !== 'Vật lí' || selectedLessonIds.length === 0) return null;
  const combined = documentTexts.filter(Boolean).join('\n').trim();
  if (!combined) return null;

  const allLessons = getAllLessonsForGrade(mon, lop);
  if (allLessons.length === 0) return null;

  const selectedSet = new Set(selectedLessonIds.map((id) => id.toUpperCase()));
  const normDoc = normalizeVietnameseSearch(combined);

  // Explicit "Bài N" or "Bai N" mention
  const lessonNumMatches = Array.from(normDoc.matchAll(/\bbai\s*(\d{1,2})\b/g));
  for (const m of lessonNumMatches) {
    const num = Number(m[1]);
    const match = allLessons.find((l) => l.lesson.no === num);
    if (match && !selectedSet.has(match.id.toUpperCase())) {
      return {
        lessonId: match.id,
        lessonNo: match.lesson.no,
        title: match.lesson.title,
        warning: `Tài liệu có vẻ thuộc Bài ${match.lesson.no} (${match.lesson.title}), chưa được chọn trong danh sách bài SGK.`,
      };
    }
  }

  // Fallback: match exact normalized lesson title (>= 10 chars) appearing inside the document
  let bestMatch: { item: ResolvedCatalogLesson; score: number } | null = null;
  for (const item of allLessons) {
    if (selectedSet.has(item.id.toUpperCase())) continue;
    const normTitle = normalizeVietnameseSearch(item.lesson.title);
    if (normTitle.length < 8) continue;
    if (normDoc.includes(normTitle)) {
      const score = normTitle.length;
      if (!bestMatch || score > bestMatch.score) {
        bestMatch = { item, score };
      }
    }
  }

  if (bestMatch) {
    const { item } = bestMatch;
    return {
      lessonId: item.id,
      lessonNo: item.lesson.no,
      title: item.lesson.title,
      warning: `Tài liệu có vẻ thuộc Bài ${item.lesson.no} (${item.lesson.title}), chưa được chọn trong danh sách bài SGK.`,
    };
  }

  return null;
}

export function buildScopePromptBlock(
  selectedLessonIds: string[] | undefined,
  mon: MonHoc | string,
  lop?: LopHoc | string,
  customTopic?: string,
): string {
  const selected = resolveSelectedLessons(selectedLessonIds, mon, lop);
  if (selected.length === 0) return '';

  const lines: string[] = [
    'PHẠM VI BẮT BUỘC (BÁM SÁT SGK KẾT NỐI TRI THỨC VỚI CUỘC SỐNG - GDPT 2018):',
    'Chỉ được soạn câu hỏi thuộc ĐÚNG các bài học sau đây (mỗi câu BẮT BUỘC trả thêm trường lessonId, lessonTitle và source):',
  ];

  for (const item of selected) {
    const tagsStr =
      item.lesson.tags.length > 0
        ? item.lesson.tags.join(', ')
        : 'KHÔNG DÙNG MẪU HÌNH VẬT LÍ NÀO (tags=[])';
    lines.push(
      `- lessonId: "${item.id}" | ${item.displayLabel} | Nguồn chuẩn: "${item.sourceLabel}" | Mẫu hình cho phép: [${tagsStr}]`,
    );
  }

  if (customTopic && customTopic.trim()) {
    lines.push(
      `- Yêu cầu bổ sung của giáo viên: "${customTopic.trim()}" (CHỈ áp dụng trong phạm vi các bài đã chọn ở trên, TUYỆT ĐỐI không vượt sang bài chưa chọn).`,
    );
  }

  lines.push(
    'QUY TẮC HÌNH THEO BÀI HỌC:',
    '- Nếu câu hỏi thuộc bài có danh sách mẫu hình cho phép, CHỈ được chọn template_id nằm trong danh sách đó (hoặc null nếu không cần hình).',
    '- Nếu bài không có mẫu hình (tags=[]) hoặc là câu hỏi lý thuyết thuần túy không có cụm "hình vẽ/như hình/đồ thị/sơ đồ", đặt figure/hinh = NONE.',
    '- Các thông số trong hình PHẢI chép đúng từng con số và đơn vị trong đề bài (ví dụ đề ghi góc 30° thì angle_deg = 30, đề ghi cách nhau 120 m thì distance_label = "120\\ \\mathrm{m}").',
  );

  return lines.join('\n');
}
