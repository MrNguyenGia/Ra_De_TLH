import type { CauHoi, NguonTaiLieu } from '../types/exam.ts';
import { chiaKeHoachThanhNhom, type KeHoachSinhCauHoi } from './matrixExam.ts';

export const DOC_GENERATE_DEFAULT_BATCH_SIZE = 5;
export const DOC_GENERATE_MIN_BATCH_SIZE = 1;
export const DOC_GENERATE_MAX_SOURCE_CHARS = 24_000;
export const DOC_GENERATE_RETRY_SOURCE_CHARS = 12_000;

export interface DocGenerateProgress {
  doneQuestions: number;
  totalQuestions: number;
  doneBatches: number;
  totalBatches: number;
  phase: 'soan' | 'kiem_pham_vi' | 'kiem_hinh' | 'cho_quota' | 'thu_lai';
  message: string;
}

export interface DocGenerateStreamPayload {
  mon: string;
  lop: string;
  selectedLessonIds?: string[];
  sources: NguonTaiLieu[];
  vanBanThem: string;
  yeuCauThem: string;
  topics: unknown[];
  plan: KeHoachSinhCauHoi[];
  cheDoBamTaiLieu: string;
  tuDongGanHinh: boolean;
  mauTuyChinh?: unknown[];
  mauNguoiDung?: unknown[];
  phongCach?: string;
  preferFastModel?: boolean;
  skipAiRepair?: boolean;
  stream?: boolean;
}

export interface DocGenerateStreamResult {
  questions: CauHoi[];
  qualityReport?: unknown;
}

export interface DocGenerateStreamCallbacks {
  onStatus?: (phase: string, message: string) => void;
  onWait?: (waitMs: number, reason: string) => void;
  onPing?: () => void;
}

export class DocGenerateError extends Error {
  status: number;
  retryAfterMs?: number;
  retryable: boolean;

  constructor(
    message: string,
    opts?: { status?: number; retryAfterMs?: number; retryable?: boolean },
  ) {
    super(message);
    this.name = 'DocGenerateError';
    this.status = opts?.status ?? 500;
    this.retryAfterMs = opts?.retryAfterMs;
    this.retryable =
      opts?.retryable ??
      (this.status === 429 ||
        this.status === 500 ||
        this.status === 502 ||
        this.status === 503 ||
        this.status === 504 ||
        /Timeout|DEADLINE_EXCEEDED|UNAVAILABLE|overloaded|high demand|aborted|fetch failed|ECONNRESET/i.test(
          message,
        ));
  }
}

export function isRetryableDocGenerateError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof DOMException && err.name === 'AbortError') return false;
  if (typeof err === 'object' && (err as { name?: unknown }).name === 'AbortError') {
    return false;
  }
  if (err instanceof DocGenerateError) {
    if (/PerDay|hết hạn mức gọi Gemini trong ngày/i.test(err.message)) return false;
    return err.retryable;
  }
  const msg = String((err as { message?: unknown })?.message ?? err);
  if (/PerDay|hết hạn mức gọi Gemini trong ngày/i.test(msg)) return false;
  return /Timeout|timed out|DEADLINE_EXCEEDED|UNAVAILABLE|overloaded|high demand|502|503|504|429|fetch failed|ECONNRESET|network/i.test(
    msg,
  );
}

export function isSplitWorthyTimeoutError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof DocGenerateError) {
    if (err.status === 429) return false;
    if (/PerDay|hết hạn mức/i.test(err.message)) return false;
    return (
      err.status === 502 ||
      err.status === 504 ||
      /Timeout|timed out|DEADLINE_EXCEEDED|chưa đúng định dạng JSON|chưa sinh được câu hỏi/i.test(
        err.message,
      )
    );
  }
  const msg = String((err as { message?: unknown })?.message ?? err);
  return /Timeout|timed out|DEADLINE_EXCEEDED|504|502/i.test(msg);
}

/**
 * Chia 1 lô plan bị quá tải/timeout thành 2 lô nhỏ hơn để thử lại tự động.
 * Trả về null nếu lô chỉ còn 1 câu (không thể chia nhỏ hơn).
 */
export function tachLoThanhHaiNua(
  batchPlan: KeHoachSinhCauHoi[],
): [KeHoachSinhCauHoi[], KeHoachSinhCauHoi[]] | null {
  const total = batchPlan.reduce(
    (sum, item) => sum + Math.max(0, Math.floor(Number(item.soCau || 0))),
    0,
  );
  if (total <= DOC_GENERATE_MIN_BATCH_SIZE) return null;
  const half = Math.max(1, Math.ceil(total / 2));
  const parts = chiaKeHoachThanhNhom(batchPlan, half);
  if (parts.length < 2) return null;
  const first = parts[0];
  const rest = parts.slice(1).flat();
  if (first.length === 0 || rest.length === 0) return null;
  return [first, rest];
}

/**
 * Tính kế hoạch CÒN LẠI chưa được soạn dựa trên ma trận đầy đủ và danh sách câu đã có.
 * Giúp khôi phục an toàn khi dừng giữa chừng hoặc lỗi 1 lô mà không tốn lại lượt Gemini.
 */
export function tinhKeHoachConLai(
  fullPlan: KeHoachSinhCauHoi[],
  existingQuestions: Pick<CauHoi, 'maOMaTran' | 'dang' | 'mucDo'>[],
): KeHoachSinhCauHoi[] {
  if (!Array.isArray(fullPlan) || fullPlan.length === 0) return [];
  if (!Array.isArray(existingQuestions) || existingQuestions.length === 0) {
    return fullPlan
      .filter((item) => Math.max(0, Math.floor(Number(item.soCau || 0))) > 0)
      .map((item) => ({ ...item, soCau: Math.floor(Number(item.soCau || 0)) }));
  }

  const haveByCell = new Map<string, number>();
  for (const q of existingQuestions) {
    const code = (q.maOMaTran || '').trim();
    if (!code) continue;
    haveByCell.set(code, (haveByCell.get(code) ?? 0) + 1);
  }

  const remaining: KeHoachSinhCauHoi[] = [];
  for (const item of fullPlan) {
    const target = Math.max(0, Math.floor(Number(item.soCau || 0)));
    if (target <= 0) continue;
    const code = (item.maOMaTran || '').trim();
    const already = haveByCell.get(code) ?? 0;
    const used = Math.min(target, already);
    haveByCell.set(code, Math.max(0, already - used));
    const need = target - used;
    if (need > 0) {
      remaining.push({ ...item, soCau: need });
    }
  }
  return remaining;
}

/**
 * Ghép câu hỏi lô mới vào danh sách đã có mà không bị trùng `id`.
 */
export function gopCauHoiMoiKhongTrungId(
  existing: CauHoi[],
  incoming: CauHoi[],
): CauHoi[] {
  const usedIds = new Set(existing.map((q) => q.id));
  const out = [...existing];
  let seq = existing.length + 1;
  for (const q of incoming) {
    let nextId = q.id;
    while (!nextId || usedIds.has(nextId)) {
      nextId = `doc_q_${Date.now()}_${seq++}`;
    }
    usedIds.add(nextId);
    out.push(nextId === q.id ? q : { ...q, id: nextId });
  }
  return out;
}

function tokenizeKeywords(text: string): string[] {
  const normalized = String(text || '')
    .toLowerCase()
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}]+/gu, ' ');
  const out = new Set<string>();
  for (const w of normalized.split(/\s+/)) {
    if (w.length >= 3) out.add(w);
  }
  return Array.from(out);
}

/**
 * Rút gọn văn bản quá dài theo mức độ liên quan với chủ đề của lô hiện tại
 * (luôn giữ đoạn mở đầu để không mất ngữ cảnh chương/bài).
 */
export function rutGonVanBanNguonChoLo(
  text: string,
  batchPlan: KeHoachSinhCauHoi[],
  maxChars = DOC_GENERATE_MAX_SOURCE_CHARS,
): string {
  const clean = String(text || '').trim();
  if (!clean || clean.length <= maxChars) return clean;

  const keywords = tokenizeKeywords(
    batchPlan
      .map((p) => `${p.tenChuDe} ${p.yeuCauCanDat || ''} ${p.congThuc || ''}`)
      .join(' '),
  );
  if (keywords.length === 0) {
    return clean.slice(0, maxChars);
  }

  // Cắt thành các đoạn ~1800 ký tự để chấm điểm từ khóa
  const segSize = 1800;
  const segments: Array<{ idx: number; text: string; score: number }> = [];
  for (let i = 0, idx = 0; i < clean.length; i += segSize, idx++) {
    const slice = clean.slice(i, i + segSize);
    const lower = slice.toLowerCase().normalize('NFC');
    let score = idx === 0 ? 1000 : 0; // luôn ưu tiên phần mở đầu
    for (const kw of keywords) {
      if (lower.includes(kw)) score += 1;
    }
    segments.push({ idx, text: slice, score });
  }

  const picked = new Set<number>();
  let used = 0;
  const ranked = [...segments].sort((a, b) => b.score - a.score || a.idx - b.idx);
  for (const seg of ranked) {
    const cost = seg.text.length + 2;
    if (used + cost > maxChars) continue;
    picked.add(seg.idx);
    used += cost;
    if (used >= maxChars * 0.96) break;
  }

  return segments
    .filter((s) => picked.has(s.idx))
    .map((s) => s.text)
    .join('\n\n')
    .slice(0, maxChars);
}

/**
 * Chuẩn bị bản sao nhẹ của `sources` gửi kèm 1 lô:
 * - Không gửi `base64Data` dư thừa nếu đã có `extractedText`.
 * - Cắt `extractedText` dài theo từ khóa của lô hiện tại để tăng tốc Gemini rõ rệt.
 * - Giới hạn số trang scan đính kèm mỗi nguồn (mặc định 4 trang, hoặc 2 khi thử lại).
 */
export function rutGonNguonChoLo(
  sources: NguonTaiLieu[],
  batchPlan: KeHoachSinhCauHoi[],
  opts?: { maxCharsPerSource?: number; maxScanPages?: number },
): NguonTaiLieu[] {
  const maxChars = opts?.maxCharsPerSource ?? DOC_GENERATE_MAX_SOURCE_CHARS;
  const maxScans = opts?.maxScanPages ?? 4;
  return sources.map((src) => {
    const hasText = Boolean(src.extractedText && src.extractedText.trim());
    const trimmedText = hasText
      ? rutGonVanBanNguonChoLo(src.extractedText!, batchPlan, maxChars)
      : src.extractedText;
    const trimmedScans = Array.isArray(src.scanPages)
      ? src.scanPages.slice(0, maxScans)
      : src.scanPages;
    return {
      ...src,
      extractedText: trimmedText,
      scanPages: trimmedScans,
      // Nếu đã trích text thì bỏ base64 PDF/Word để tránh gửi lặp hàng MB qua mỗi lô
      base64Data: hasText && src.loai !== 'anh' ? undefined : src.base64Data,
    };
  });
}

/**
 * Gọi POST /api/doc-generate-questions với SSE streaming (có ping giữ kết nối)
 * và fallback tự động nếu server trả JSON thường.
 */
export async function goiApiSoanDeLoStream(
  payload: DocGenerateStreamPayload,
  options?: {
    signal?: AbortSignal;
    timeoutMs?: number;
    fetchFn?: typeof fetch;
    callbacks?: DocGenerateStreamCallbacks;
  },
): Promise<DocGenerateStreamResult> {
  const fetchFn = options?.fetchFn ?? fetch;
  const timeoutMs = options?.timeoutMs ?? 120_000;
  const internalCtrl = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => internalCtrl.abort();
  if (options?.signal) {
    if (options.signal.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    options.signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  let timer: ReturnType<typeof setTimeout> | null = null;
  const resetTimer = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timedOut = true;
      internalCtrl.abort();
    }, timeoutMs);
  };
  resetTimer();

  try {
    const res = await fetchFn('/api/doc-generate-questions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      },
      body: JSON.stringify({ ...payload, stream: true }),
      signal: internalCtrl.signal,
    });

    const contentType = res.headers.get('content-type') || '';

    if (!res.ok) {
      let errMessage = 'Không thể soạn đề từ tài liệu và ma trận.';
      let retryAfterMs: number | undefined;
      try {
        const data = (await res.json()) as { error?: string; retryAfterMs?: number };
        if (data?.error) errMessage = data.error;
        if (typeof data?.retryAfterMs === 'number') retryAfterMs = data.retryAfterMs;
      } catch {
        // keep default message
      }
      throw new DocGenerateError(errMessage, {
        status: res.status,
        retryAfterMs,
      });
    }

    if (!contentType.includes('text/event-stream') || !res.body) {
      const data = (await res.json()) as {
        questions?: CauHoi[];
        qualityReport?: unknown;
        error?: string;
      };
      if (!Array.isArray(data?.questions) || data.questions.length === 0) {
        throw new DocGenerateError(
          data?.error || 'Gemini chưa trả về danh sách câu hỏi.',
          { status: 502 },
        );
      }
      return {
        questions: data.questions,
        qualityReport: data.qualityReport,
      };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let result: DocGenerateStreamResult | null = null;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      resetTimer();
      buffer += decoder.decode(value, { stream: true });

      let sepIdx = buffer.indexOf('\n\n');
      while (sepIdx !== -1) {
        const rawEvent = buffer.slice(0, sepIdx);
        buffer = buffer.slice(sepIdx + 2);
        sepIdx = buffer.indexOf('\n\n');

        let eventName = 'message';
        const dataLines: string[] = [];
        for (const line of rawEvent.split('\n')) {
          if (line.startsWith('event:')) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            dataLines.push(line.slice(5).trim());
          }
        }
        if (dataLines.length === 0) continue;
        let parsed: Record<string, unknown> = {};
        try {
          parsed = JSON.parse(dataLines.join('\n')) as Record<string, unknown>;
        } catch {
          continue;
        }

        if (eventName === 'ping') {
          options?.callbacks?.onPing?.();
        } else if (eventName === 'status') {
          options?.callbacks?.onStatus?.(
            String(parsed.phase || 'soan'),
            String(parsed.message || ''),
          );
        } else if (eventName === 'wait') {
          options?.callbacks?.onWait?.(
            Number(parsed.waitMs || 0),
            String(parsed.reason || 'rate_limit'),
          );
        } else if (eventName === 'error') {
          const status = typeof parsed.status === 'number' ? parsed.status : 500;
          const retryAfterMs =
            typeof parsed.retryAfterMs === 'number' ? parsed.retryAfterMs : undefined;
          throw new DocGenerateError(
            String(parsed.error || 'Không thể soạn lô câu hỏi này.'),
            {
              status,
              retryAfterMs,
              retryable:
                typeof parsed.retryable === 'boolean' ? parsed.retryable : undefined,
            },
          );
        } else if (eventName === 'done') {
          const qs = Array.isArray(parsed.questions)
            ? (parsed.questions as CauHoi[])
            : [];
          if (qs.length === 0) {
            throw new DocGenerateError(
              'Gemini chưa trả về danh sách câu hỏi cho lô này.',
              { status: 502 },
            );
          }
          result = {
            questions: qs,
            qualityReport: parsed.qualityReport,
          };
        }
      }
    }

    if (!result) {
      throw new DocGenerateError(
        'Kết nối bị ngắt trước khi nhận đủ câu hỏi (Timeout). Vui lòng thử lại.',
        { status: 504 },
      );
    }
    return result;
  } catch (err) {
    if (timedOut) {
      throw new DocGenerateError(
        'Yêu cầu tới Gemini mất quá nhiều thời gian phản hồi (Timeout). Hệ thống sẽ tự chia nhỏ lô hoặc bạn có thể bấm tiếp tục.',
        { status: 504, retryable: true },
      );
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
    if (options?.signal) {
      options.signal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export interface RunBatchedDocGenerateOptions {
  basePayload: Omit<DocGenerateStreamPayload, 'plan' | 'sources' | 'vanBanThem'>;
  sources: NguonTaiLieu[];
  vanBanThem: string;
  planToGenerate: KeHoachSinhCauHoi[];
  initialQuestions?: CauHoi[];
  totalTargetQuestions?: number;
  batchSize?: number;
  signal?: AbortSignal;
  fetchFn?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  onProgress?: (progress: DocGenerateProgress) => void;
  onBatchComplete?: (allQuestions: CauHoi[], batchQuestions: CauHoi[]) => void;
}

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Điều phối soạn đề theo từng lô nhỏ ở phía trình duyệt:
 * - Gửi từng lô <= 5 câu qua SSE (ping mỗi 8s chống proxy ngắt kết nối).
 * - Lưu câu hỏi NGAY sau mỗi lô thành công (lỗi lô sau KHÔNG mất lô trước).
 * - Tự thử lại khi quá tải/429/503; nếu timeout hoặc JSON hỏng thì tự chia đôi lô để soạn tiếp.
 */
export async function chaySoanDeTheoLo(
  opts: RunBatchedDocGenerateOptions,
): Promise<{
  questions: CauHoi[];
  stopped: boolean;
  failedMessage: string | null;
  remainingPlan: KeHoachSinhCauHoi[];
}> {
  const batchSize = Math.max(1, opts.batchSize ?? DOC_GENERATE_DEFAULT_BATCH_SIZE);
  const sleep = opts.sleep ?? defaultSleep;
  const fullPending = opts.planToGenerate.filter((p) => Number(p.soCau || 0) > 0);
  const targetTotal =
    opts.totalTargetQuestions ??
    ((opts.initialQuestions?.length ?? 0) +
      fullPending.reduce((s, p) => s + Math.max(0, Math.floor(Number(p.soCau || 0))), 0));

  const queue: KeHoachSinhCauHoi[][] = chiaKeHoachThanhNhom(fullPending, batchSize);
  let accumulated: CauHoi[] = [...(opts.initialQuestions ?? [])];
  let completedBatches = 0;
  let totalBatches = queue.length;
  let stopped = false;
  let failedMessage: string | null = null;

  const emitProgress = (
    phase: DocGenerateProgress['phase'],
    message: string,
  ) => {
    opts.onProgress?.({
      doneQuestions: accumulated.length,
      totalQuestions: targetTotal,
      doneBatches: completedBatches,
      totalBatches,
      phase,
      message,
    });
  };

  while (queue.length > 0) {
    if (opts.signal?.aborted) {
      stopped = true;
      break;
    }

    const currentBatch = queue.shift()!;
    const batchCount = currentBatch.reduce(
      (s, p) => s + Math.max(0, Math.floor(Number(p.soCau || 0))),
      0,
    );
    const batchLabel = `lô ${completedBatches + 1}/${totalBatches} (${batchCount} câu)`;
    emitProgress('soan', `Đang soạn ${batchLabel} · Đã xong ${accumulated.length}/${targetTotal} câu...`);

    let succeeded = false;
    let splitIntoSubBatches = false;
    const maxAttempts = 2;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      if (opts.signal?.aborted) {
        stopped = true;
        break;
      }
      const isRetry = attempt > 0;
      const compactedSources = rutGonNguonChoLo(opts.sources, currentBatch, {
        maxCharsPerSource: isRetry
          ? DOC_GENERATE_RETRY_SOURCE_CHARS
          : DOC_GENERATE_MAX_SOURCE_CHARS,
        maxScanPages: isRetry ? 2 : 4,
      });
      const compactedExtraText = rutGonVanBanNguonChoLo(
        opts.vanBanThem,
        currentBatch,
        isRetry ? DOC_GENERATE_RETRY_SOURCE_CHARS : DOC_GENERATE_MAX_SOURCE_CHARS,
      );

      try {
        const res = await goiApiSoanDeLoStream(
          {
            ...opts.basePayload,
            sources: compactedSources,
            vanBanThem: compactedExtraText,
            plan: currentBatch,
            preferFastModel: isRetry,
            skipAiRepair: isRetry,
          },
          {
            signal: opts.signal,
            fetchFn: opts.fetchFn,
            callbacks: {
              onStatus: (phase, message) => {
                if (phase === 'kiem_pham_vi' || phase === 'kiem_hinh' || phase === 'soan') {
                  emitProgress(
                    phase,
                    message || `Đang xử lý ${batchLabel}...`,
                  );
                }
              },
              onWait: (waitMs, reason) => {
                const sec = Math.max(1, Math.ceil(waitMs / 1000));
                const lyDo =
                  reason === '429'
                    ? 'giới hạn lượt/phút (429)'
                    : reason === 'overload'
                      ? 'máy chủ bận'
                      : 'hàng đợi lượt/phút';
                emitProgress(
                  'cho_quota',
                  `Đang chờ ${sec} giây (${lyDo}) trước khi tiếp tục ${batchLabel}...`,
                );
              },
            },
          },
        );

        accumulated = gopCauHoiMoiKhongTrungId(accumulated, res.questions);
        completedBatches++;
        succeeded = true;
        opts.onBatchComplete?.(accumulated, res.questions);
        break;
      } catch (err) {
        if (opts.signal?.aborted || (err as { name?: string })?.name === 'AbortError') {
          stopped = true;
          break;
        }

        // Timeout/JSON lỗi trên lô > 1 câu => chia đôi ngay để thành công nhanh hơn
        if (isSplitWorthyTimeoutError(err)) {
          const halves = tachLoThanhHaiNua(currentBatch);
          if (halves) {
            queue.unshift(halves[0], halves[1]);
            totalBatches = completedBatches + queue.length;
            splitIntoSubBatches = true;
            emitProgress(
              'thu_lai',
              `Lô ${batchCount} câu phản hồi chậm — tự động chia thành 2 lô nhỏ hơn để soạn ổn định...`,
            );
            await sleep(800);
            break;
          }
        }

        if (attempt + 1 < maxAttempts && isRetryableDocGenerateError(err)) {
          const retryMs =
            err instanceof DocGenerateError && err.retryAfterMs
              ? Math.min(err.retryAfterMs + 500, 30_000)
              : err instanceof DocGenerateError && err.status === 429
                ? 16_000
                : 3_000;
          const sec = Math.max(1, Math.ceil(retryMs / 1000));
          emitProgress(
            'thu_lai',
            `Đang thử lại ${batchLabel} sau ${sec} giây (chế độ rút gọn để tránh Timeout)...`,
          );
          await sleep(retryMs);
          continue;
        }

        failedMessage =
          err instanceof Error
            ? err.message
            : 'Không thể soạn lô câu hỏi này. Vui lòng thử lại.';
        break;
      }
    }

    if (stopped) {
      queue.unshift(currentBatch);
      break;
    }
    if (splitIntoSubBatches) {
      continue;
    }
    if (!succeeded) {
      queue.unshift(currentBatch);
      break;
    }
  }

  const remainingPlan = queue.flat();
  return {
    questions: accumulated,
    stopped,
    failedMessage,
    remainingPlan,
  };
}
