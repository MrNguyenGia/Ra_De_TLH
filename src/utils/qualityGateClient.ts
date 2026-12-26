import type {
  CauHoi,
  KetQuaCongChatLuong,
  MauHinhLuuTru,
  MonHoc,
} from '../types/exam.ts';
import {
  getBaseTemplatesRegistry,
  setActiveTemplateOverrides,
  type TemplateOverrideEntry,
  type TemplateOverridesMap,
} from './figureCheckAdapter.ts';

export type { TemplateOverrideEntry, TemplateOverridesMap };

export type VerifyModelId = 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite';

export interface VerificationSettings {
  rateLimitPerMinute: number;
  verifyModel: VerifyModelId;
  deepAiVerifyEnabled: boolean;
  aiFigureReviewEnabled: boolean;
}

export const VERIFY_SETTINGS_STORAGE_KEY = 'rade_verify_settings_v1';
export const TEMPLATE_OVERRIDES_STORAGE_KEY = 'rade_template_overrides_v1';

export const DEFAULT_VERIFICATION_SETTINGS: VerificationSettings = {
  rateLimitPerMinute: 5,
  verifyModel: 'gemini-4-hydrogen',
  deepAiVerifyEnabled: true,
  aiFigureReviewEnabled: false,
};

export function loadVerificationSettings(): VerificationSettings {
  try {
    const raw = localStorage.getItem(VERIFY_SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_VERIFICATION_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<VerificationSettings>;
    const rpm = Number(parsed.rateLimitPerMinute);
    const verifyModel: VerifyModelId =
      parsed.verifyModel === 'gemini-3.5-flash-lite'
        ? 'gemini-3.5-flash-lite'
        : 'gemini-4-hydrogen';
    return {
      rateLimitPerMinute: Number.isFinite(rpm) && rpm >= 2 ? Math.min(60, Math.floor(rpm)) : 5,
      verifyModel,
      deepAiVerifyEnabled: parsed.deepAiVerifyEnabled !== false,
      aiFigureReviewEnabled: parsed.aiFigureReviewEnabled === true,
    };
  } catch {
    return { ...DEFAULT_VERIFICATION_SETTINGS };
  }
}

export function saveVerificationSettings(settings: VerificationSettings): void {
  try {
    localStorage.setItem(VERIFY_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadTemplateOverrides(): TemplateOverridesMap {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(TEMPLATE_OVERRIDES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as TemplateOverridesMap)
      : {};
  } catch {
    return {};
  }
}

export function applyTemplateOverridesToTEMPLATES(
  overrides?: TemplateOverridesMap,
): void {
  const map = overrides ?? loadTemplateOverrides();
  setActiveTemplateOverrides(map);
}

export function getEditableTemplatesSnapshot(): Record<
  string,
  { keywords: string[]; params: Record<string, string> }
> {
  return getBaseTemplatesRegistry();
}

export function saveTemplateOverrides(overrides: TemplateOverridesMap): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(TEMPLATE_OVERRIDES_STORAGE_KEY, JSON.stringify(overrides));
    }
  } catch {
    // Ignore storage errors
  }
  applyTemplateOverridesToTEMPLATES(overrides);
}

export function resetTemplateOverrides(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(TEMPLATE_OVERRIDES_STORAGE_KEY);
    }
  } catch {
    // Ignore
  }
  applyTemplateOverridesToTEMPLATES({});
}

applyTemplateOverridesToTEMPLATES();

export interface QualityGateStreamCallbacks {
  onWait?: (waitMs: number, reason: string) => void;
  onProgress?: (done: number, total: number, questions: CauHoi[]) => void;
  onDailyQuotaExhausted?: (message: string) => void;
  onSoftWarning?: (message: string) => void;
}

export interface QualityGateStreamResult {
  questions: CauHoi[];
  report?: KetQuaCongChatLuong;
  dailyQuotaExhausted?: boolean;
  geminiCallsUsed?: number;
}

export async function runQualityGateStream(
  payload: {
    questions: CauHoi[];
    mon: MonHoc;
    lop?: string;
    chuDe?: string;
    tuDongGanHinh?: boolean;
    mauTuyChinh?: MauHinhLuuTru[];
    mauNguoiDung?: import('./customFigure.ts').MauHinhNguoiDung[];
    rateLimitPerMinute: number;
    verifyModel: string;
    onlyUnverified?: boolean;
    runAiTier?: boolean;
  },
  callbacks?: QualityGateStreamCallbacks,
  signal?: AbortSignal,
): Promise<QualityGateStreamResult> {
  const res = await fetch('/api/quality-gate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream, application/json',
    },
    body: JSON.stringify({
      ...payload,
      stream: true,
    }),
    signal,
  });

  if (!res.ok) {
    const errJson = await res.json().catch(() => null);
    throw new Error(
      errJson?.error || 'Không thể kết nối Cổng kiểm tra chất lượng.',
    );
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('text/event-stream') || !res.body) {
    const json = (await res.json()) as QualityGateStreamResult;
    if (json.dailyQuotaExhausted) {
      callbacks?.onDailyQuotaExhausted?.(
        'Đã hết hạn mức trong ngày, các câu còn lại để ở trạng thái Chưa kiểm định',
      );
    }
    return json;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let finalResult: QualityGateStreamResult | null = null;

  const processBlock = (rawBlock: string) => {
    const lines = rawBlock.split('\n');
    let eventName = 'message';
    const dataLines: string[] = [];
    for (const line of lines) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }
    if (dataLines.length === 0) return;
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = JSON.parse(dataLines.join('\n')) as Record<string, unknown>;
    } catch {
      return;
    }
    if (!parsed) return;

    if (eventName === 'wait') {
      callbacks?.onWait?.(
        Number(parsed.waitMs) || 0,
        String(parsed.reason || 'rate_limit'),
      );
    } else if (eventName === 'progress') {
      const partialQs = Array.isArray(parsed.questions)
        ? (parsed.questions as CauHoi[])
        : [];
      callbacks?.onProgress?.(
        Number(parsed.done) || 0,
        Number(parsed.total) || 0,
        partialQs,
      );
    } else if (eventName === 'daily_quota') {
      callbacks?.onDailyQuotaExhausted?.(
        String(
          parsed.message ||
            'Đã hết hạn mức trong ngày, các câu còn lại để ở trạng thái Chưa kiểm định',
        ),
      );
    } else if (eventName === 'error_soft') {
      callbacks?.onSoftWarning?.(String(parsed.message || ''));
    } else if (eventName === 'done') {
      finalResult = parsed as unknown as QualityGateStreamResult;
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx: number;
    while ((idx = buffer.indexOf('\n\n')) !== -1) {
      const block = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      if (block.trim()) processBlock(block);
    }
  }
  if (buffer.trim()) {
    processBlock(buffer);
  }

  return (
    finalResult ?? {
      questions: payload.questions,
    }
  );
}

export interface AiFigureReviewItem {
  id: string;
  match: boolean;
  reason: string;
}

export async function runAiFigureReview(params: {
  questions: CauHoi[];
  mon: MonHoc;
  rateLimitPerMinute: number;
  verifyModel: string;
  signal?: AbortSignal;
}): Promise<{ reviews: AiFigureReviewItem[]; skippedDueToQuota?: boolean }> {
  try {
    const res = await fetch('/api/review-figures', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal: params.signal,
    });
    if (!res.ok) {
      return { reviews: [], skippedDueToQuota: res.status === 429 };
    }
    return (await res.json()) as {
      reviews: AiFigureReviewItem[];
      skippedDueToQuota?: boolean;
    };
  } catch {
    return { reviews: [], skippedDueToQuota: true };
  }
}
