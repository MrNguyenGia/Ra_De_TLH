export type FigureCheckStatus = 'ok' | 'warn' | 'error';

export interface FigureTemplateMeta {
  keywords: string[];
  params: Record<string, string>;
  lessons?: string[];
  name?: string;
}

export interface FigureIssue {
  level: 'warn' | 'error';
  code: string;
  msg: string;
}

export interface FigureCheckResult {
  status: FigureCheckStatus;
  issues: FigureIssue[];
  suggest?: string;
}

export interface ExtractedNumber {
  value: number;
  unit: string;
}

export interface FigureCheckInput {
  stem?: string;
  statements?: string[];
  solution?: string;
  lessonId?: string;
  lessonTags?: string[];
  figure?: {
    template_id: string;
    params: Record<string, unknown>;
    placement?: string;
  } | null;
}

export const TEMPLATES: Record<string, FigureTemplateMeta>;
export const REF_RE: RegExp;
export const DIM: Record<string, { dim: string; k: number }>;

export function extractNumbers(text: string): ExtractedNumber[];
export function numbersWithUnit(text: string, unit: string): number[];
export function parseLabel(label: unknown): ExtractedNumber | null;
export function toBase(value: number, unit: string): { dim: string; val: number };
export function paramValue(label: unknown): number | null;

export function checkFigure(
  q: FigureCheckInput,
  templates?: Record<string, FigureTemplateMeta>,
): FigureCheckResult;

export function applyPolicy<T extends FigureCheckInput>(
  q: T,
  templates?: Record<string, FigureTemplateMeta>,
): T & {
  figure?: FigureCheckInput['figure'];
  figureRejected?: FigureCheckInput['figure'];
  figureCheck: FigureCheckResult;
  needsReview: boolean;
};
