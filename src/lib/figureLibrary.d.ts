import type { FigureTemplateMeta } from './figureCheck.js';

export interface FigureLibraryParamSpec {
  def: unknown;
  u?: string;
  note?: string;
}

export interface FigureLibraryTemplate {
  id: string;
  name: string;
  lessons: string[];
  kw: string[];
  params: Record<string, FigureLibraryParamSpec>;
  tikz: (params: Record<string, unknown>) => string;
}

export interface FigureLibraryListItem {
  id: string;
  name: string;
  lessons: string[];
  params: Record<string, unknown>;
}

export const PRELUDE: string;
export const REG: Record<string, FigureLibraryTemplate>;

export function render(
  id: string,
  params?: Record<string, unknown>,
  opts?: { scale?: number },
): string;
export function ids(): string[];
export function get(id: string): FigureLibraryTemplate | null;
export function forLesson(lessonId: string): string[];
export function toCheckTemplates(): Record<string, FigureTemplateMeta>;
export function list(): FigureLibraryListItem[];
