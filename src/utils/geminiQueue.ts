// Hàng đợi gọi Gemini: không vượt số lượt/phút, tự chờ khi gặp 429, dừng hẳn khi hết hạn mức NGÀY.
export class DailyQuotaError extends Error {
  constructor(m: string) {
    super(m);
    this.name = 'DailyQuotaError';
  }
}

export type WaitReason = 'rate_limit' | '429' | 'overload';

export interface GeminiQueueOptions {
  maxPerMinute?: number;
  maxRetries?: number;
  transientRetryDelayMs?: number;
  onWait?: (waitMs: number, reason: WaitReason) => void;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

function extractNestedErrorInfo(err: unknown): {
  code: number | null;
  statusText: string;
  message: string;
  rawText: string;
} {
  const errObj = err as Record<string, unknown> | null | undefined;
  let parsed: unknown = errObj && (errObj.raw || errObj.error || errObj);
  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      // keep raw string
    }
  } else if (
    errObj &&
    typeof errObj.message === 'string' &&
    errObj.message.trim().startsWith('{')
  ) {
    try {
      parsed = JSON.parse(errObj.message);
    } catch {
      // ignore invalid json
    }
  }

  const rawObj =
    parsed && typeof parsed === 'object'
      ? (parsed as Record<string, unknown>)
      : null;
  const nested =
    rawObj && rawObj.error && typeof rawObj.error === 'object'
      ? (rawObj.error as Record<string, unknown>)
      : rawObj;

  const rawCode =
    nested?.code ??
    rawObj?.status ??
    errObj?.status ??
    errObj?.code ??
    null;
  const code =
    typeof rawCode === 'number' && Number.isFinite(rawCode)
      ? rawCode
      : typeof rawCode === 'string' && /^\d{3}$/.test(rawCode)
        ? Number(rawCode)
        : null;

  const statusText =
    (typeof nested?.status === 'string' && nested.status) ||
    (typeof errObj?.status === 'string' && errObj.status) ||
    '';
  const message =
    (typeof nested?.message === 'string' && nested.message) ||
    (typeof errObj?.message === 'string' && errObj.message) ||
    (typeof err === 'string' ? err : '');
  const rawText = `${code ?? ''} ${statusText} ${message} ${JSON.stringify(rawObj || '')}`;

  return { code, statusText, message, rawText };
}

export function parseRetryDelayMs(err: unknown): number | null {
  const errObj = err as Record<string, unknown> | null | undefined;
  let raw: unknown = errObj && (errObj.raw || errObj.error || errObj);
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch {
      // keep raw string
    }
  }
  const rawObj =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  const e =
    rawObj && rawObj.error && typeof rawObj.error === 'object'
      ? (rawObj.error as Record<string, unknown>)
      : rawObj;
  const details = Array.isArray(e?.details) ? e.details : [];
  for (const d of details) {
    if (d && typeof d === 'object' && typeof (d as { retryDelay?: unknown }).retryDelay === 'string') {
      const m = ((d as { retryDelay: string }).retryDelay).match(/([\d.]+)\s*s/);
      if (m) return Math.ceil(parseFloat(m[1]) * 1000);
    }
  }
  const msg =
    (typeof e?.message === 'string' && e.message) ||
    (typeof errObj?.message === 'string' && errObj.message) ||
    String(err || '');
  const m = msg.match(/retry in ([\d.]+)\s*s/i);
  return m ? Math.ceil(parseFloat(m[1]) * 1000) : null;
}

export function isQuotaError(err: unknown): boolean {
  const errObj = err as Record<string, unknown> | null | undefined;
  const nestedError =
    errObj?.error && typeof errObj.error === 'object'
      ? (errObj.error as Record<string, unknown>)
      : null;
  const code = errObj && (errObj.status || errObj.code || nestedError?.code);
  const text = JSON.stringify(
    (errObj && (errObj.raw || errObj.error || errObj.message || errObj)) || '',
  );
  return code === 429 || /RESOURCE_EXHAUSTED/.test(text);
}

export function isDailyQuota(err: unknown): boolean {
  const errObj = err as Record<string, unknown> | null | undefined;
  return /PerDay/i.test(
    JSON.stringify(
      (errObj && (errObj.raw || errObj.error || errObj.message || errObj)) || '',
    ),
  );
}

export function isTransientOverloadError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof DailyQuotaError || isDailyQuota(err) || isQuotaError(err)) {
    return false;
  }
  const errObj = err as { name?: unknown } | null | undefined;
  if (errObj?.name === 'AbortError') return false;

  const { code, statusText, rawText } = extractNestedErrorInfo(err);
  if (code === 500 || code === 502 || code === 503 || code === 504) {
    return true;
  }
  if (/UNAVAILABLE|DEADLINE_EXCEEDED/i.test(statusText)) {
    return true;
  }
  return /503|504|502|UNAVAILABLE|DEADLINE_EXCEEDED|high demand|overloaded|ETIMEDOUT|ECONNRESET|EAI_AGAIN|fetch failed|Timeout|aborted/i.test(
    rawText,
  );
}

export function formatGeminiErrorResponse(
  err: unknown,
  fallbackViMessage = 'Đã xảy ra lỗi khi kết nối tới Gemini API. Vui lòng thử lại.',
): { httpStatus: number; message: string } {
  if (err instanceof DailyQuotaError || isDailyQuota(err)) {
    return {
      httpStatus: 429,
      message:
        'Đã hết hạn mức gọi Gemini trong ngày (429 PerDay). Vui lòng thử lại vào ngày mai hoặc đổi API key có hạn mức cao hơn.',
    };
  }

  if (isQuotaError(err)) {
    return {
      httpStatus: 429,
      message:
        'Đã chạm giới hạn lượt gọi Gemini mỗi phút (429). Vui lòng đợi khoảng 30–60 giây rồi bấm thử lại.',
    };
  }

  const { code, statusText, message, rawText } = extractNestedErrorInfo(err);

  if (
    code === 401 ||
    code === 403 ||
    /API_KEY_INVALID|PERMISSION_DENIED/i.test(rawText)
  ) {
    return {
      httpStatus: 401,
      message:
        'API key Gemini chưa hợp lệ hoặc chưa đủ quyền truy cập. Vui lòng kiểm tra cấu hình Secrets.',
    };
  }

  if (
    code === 503 ||
    /UNAVAILABLE|high demand|overloaded/i.test(`${statusText} ${rawText}`)
  ) {
    return {
      httpStatus: 503,
      message:
        'Máy chủ Gemini đang quá tải tạm thời (503). Hệ thống đã tự thử lại và chuyển model dự phòng nhưng chưa phản hồi kịp — vui lòng đợi vài giây rồi bấm thử lại.',
    };
  }

  if (
    code === 504 ||
    code === 502 ||
    /DEADLINE_EXCEEDED|Timeout|aborted/i.test(`${statusText} ${rawText}`)
  ) {
    return {
      httpStatus: 504,
      message:
        'Yêu cầu tới Gemini mất quá nhiều thời gian phản hồi (Timeout). Vui lòng thử lại hoặc giảm bớt dung lượng tài liệu / số câu.',
    };
  }

  if (code === 400 || /INVALID_ARGUMENT/i.test(statusText)) {
    const cleanDetail =
      message && !message.trim().startsWith('{') ? `: ${message.trim()}` : '.';
    return {
      httpStatus: 400,
      message: `Yêu cầu gửi tới Gemini chưa hợp lệ${cleanDetail}`,
    };
  }

  const cleanedMessage =
    message && !message.trim().startsWith('{') ? message.trim() : '';
  return {
    httpStatus: 500,
    message: cleanedMessage || fallbackViMessage,
  };
}

export interface GeminiQueueStatus {
  maxPerMinute: number;
  dungTrongPhutNay: number;
  choDuKienMs: number;
  dangChay: number;
  dangCho: number;
  dayExhausted: boolean;
}

export class GeminiQueue {
  maxPerMinute: number;
  maxRetries: number;
  transientRetryDelayMs: number;
  onWait: (waitMs: number, reason: WaitReason) => void;
  timestamps: number[];
  tail: Promise<unknown>;
  dayExhausted: boolean;
  callCount: number;
  private _activeCount: number;
  private _waitingCount: number;
  private readonly _now: () => number;
  private readonly _sleep: (ms: number) => Promise<void>;

  constructor({
    maxPerMinute,
    maxRetries,
    transientRetryDelayMs,
    onWait,
    now,
    sleep,
  }: GeminiQueueOptions = {}) {
    this.maxPerMinute = maxPerMinute ?? 4;
    this.maxRetries = maxRetries ?? 4;
    this.transientRetryDelayMs = transientRetryDelayMs ?? 3_000;
    this.onWait = onWait ?? (() => {});
    this.timestamps = [];
    this.tail = Promise.resolve();
    this.dayExhausted = false;
    this.callCount = 0;
    this._activeCount = 0;
    this._waitingCount = 0;
    this._now = now ?? (() => Date.now());
    this._sleep = sleep ?? defaultSleep;
  }

  getStatus(): GeminiQueueStatus {
    const now = this._now();
    this.timestamps = this.timestamps.filter((t) => t > now - 60_000);
    const used = this.timestamps.length;
    const waitMs =
      used >= this.maxPerMinute && this.timestamps.length > 0
        ? Math.max(0, this.timestamps[0] + 60_000 - now + 500)
        : 0;
    return {
      maxPerMinute: this.maxPerMinute,
      dungTrongPhutNay: used,
      choDuKienMs: waitMs,
      dangChay: this._activeCount,
      dangCho: this._waitingCount,
      dayExhausted: this.dayExhausted,
    };
  }

  private async _pace(signal?: AbortSignal): Promise<void> {
    while (true) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const now = this._now();
      this.timestamps = this.timestamps.filter((t) => t > now - 60_000);
      if (this.timestamps.length < this.maxPerMinute) {
        this.timestamps.push(now);
        return;
      }
      const wait = this.timestamps[0] + 60_000 - now + 500;
      this.onWait(wait, 'rate_limit');
      await this._sleep(wait);
    }
  }

  /** maxTransientRetries: số lần thử lại khi Gemini quá tải/Timeout (mặc định tối đa 2). Đặt 0 cho yêu cầu nặng (ảnh) để không chồng nhiều lần chờ. */
  run<T>(fn: () => Promise<T>, signal?: AbortSignal, opts: { maxTransientRetries?: number } = {}): Promise<T> {
    this._waitingCount++;
    const task = this.tail.then(async () => {
      this._waitingCount = Math.max(0, this._waitingCount - 1);
      if (this.dayExhausted) {
        throw new DailyQuotaError('Đã hết hạn mức trong ngày');
      }
      const maxTransientRetries = Math.max(0, Math.min(this.maxRetries, opts.maxTransientRetries ?? 2));
      let quotaAttempt = 0;
      let transientAttempt = 0;

      while (true) {
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        await this._pace(signal);
        this.callCount++;
        this._activeCount++;
        try {
          return await fn();
        } catch (err) {
          if (signal?.aborted) throw err;
          if (isDailyQuota(err)) {
            this.dayExhausted = true;
            throw new DailyQuotaError('Đã hết hạn mức trong ngày');
          }
          if (isQuotaError(err)) {
            if (quotaAttempt >= this.maxRetries) throw err;
            const wait =
              (parseRetryDelayMs(err) ?? 15_000 * Math.pow(2, quotaAttempt)) + 1_000;
            quotaAttempt++;
            this.onWait(wait, '429');
            await this._sleep(wait);
            continue;
          }
          if (isTransientOverloadError(err)) {
            if (transientAttempt >= maxTransientRetries) throw err;
            const wait = this.transientRetryDelayMs * Math.pow(2, transientAttempt);
            transientAttempt++;
            this.onWait(wait, 'overload');
            await this._sleep(wait);
            continue;
          }
          throw err;
        } finally {
          this._activeCount = Math.max(0, this._activeCount - 1);
        }
      }
    });
    this.tail = task.catch(() => {});
    return task;
  }
}

export function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}
