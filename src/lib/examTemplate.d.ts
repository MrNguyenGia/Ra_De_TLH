export type ExamThemeId = 'xanh' | 'tim' | 'luc' | 'cam' | 'muc';
export type ExamMode = 'exam' | 'solution' | 'practice';
export type ExamPartType = 'mcq' | 'tf' | 'short' | 'essay';

export interface ExamThemeDefinition {
  name: string;
  accent: string;
  dark: string;
  light: string;
  ok: string;
  bad: string;
}

export interface ExamMeta {
  soGD?: string;
  truong?: string;
  tenDe?: string;
  namHoc?: string;
  monLop?: string;
  thoiGian?: string;
  loaiDe?: string;
  maDe?: string;
}

export interface ExamFigureRef {
  template_id?: string;
  params?: Record<string, unknown>;
  tikz?: string;
}

export interface ExamMCQQuestion {
  stem: string;
  options: string[];
  answer: 'A' | 'B' | 'C' | 'D' | string;
  solution?: string;
  figure?: ExamFigureRef | null;
  figPos?: 'side' | 'below';
  cols?: 1 | 2 | 4;
  points?: number;
}

export interface ExamTFSubItem {
  text: string;
  truth: boolean;
}

export interface ExamTFQuestion {
  stem: string;
  items: ExamTFSubItem[];
  solution?: string;
  figure?: ExamFigureRef | null;
  figPos?: 'side' | 'below';
  points?: number;
}

export interface ExamShortQuestion {
  stem: string;
  answer: string;
  solution?: string;
  figure?: ExamFigureRef | null;
  figPos?: 'side' | 'below';
  points?: number;
}

export interface ExamEssayQuestion {
  stem: string;
  points?: number;
  lines?: number;
  answer?: string;
  solution?: string;
  figure?: ExamFigureRef | null;
  figPos?: 'side' | 'below';
}

export type ExamQuestion =
  | ExamMCQQuestion
  | ExamTFQuestion
  | ExamShortQuestion
  | ExamEssayQuestion;

export interface ExamPart {
  type: ExamPartType;
  points?: number | null;
  title?: string;
  instr?: string;
  questions: ExamQuestion[];
}

export interface ExamData {
  meta: ExamMeta;
  parts: ExamPart[];
}

export interface ExamPreambleOptions {
  theme?: ExamThemeId;
  mode?: ExamMode;
  meta?: ExamMeta;
  figurePrelude?: string;
  qBase?: string;
  qGap?: string;
  textRatio?: string;
  figScale?: string;
  /** Chiều cao tối đa của hình ở chế độ Tự động, ví dụ '4.3cm'. */
  figMaxH?: string;
  lineGap?: string;
}

export interface ExamBuildOptions extends ExamPreambleOptions {
  renderFigure?: (id: string, params?: Record<string, unknown>) => string;
  numbering?: 'restart' | 'continue';
  showPoints?: 'essay' | 'all' | false;
  /** 'auto' (mặc định): tự đo và chọn cách xếp gọn nhất; 'side'/'below': cố định kiểu cũ. */
  figPos?: 'auto' | 'side' | 'below';
  answerKey?: boolean;
}

export declare const THEMES: Record<ExamThemeId, ExamThemeDefinition>;
export declare function buildPreamble(o?: ExamPreambleOptions): string;
export declare function buildDocument(exam: ExamData, o?: ExamBuildOptions): string;
export declare function esc(s: unknown): string;
export declare function autoCols(opts: string[]): 1 | 2 | 4;
export declare function plainLen(s: string): number;

declare const ExamTemplate: {
  THEMES: typeof THEMES;
  buildPreamble: typeof buildPreamble;
  buildDocument: typeof buildDocument;
  esc: typeof esc;
  autoCols: typeof autoCols;
  plainLen: typeof plainLen;
};

export default ExamTemplate;
