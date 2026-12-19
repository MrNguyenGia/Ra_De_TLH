import RobustGemini, {
  type RobustErrorKind,
  type RobustRetryOptions,
} from '../lib/robustGemini.js';
import type { ChuDeTaiLieu, LopHoc, MonHoc, NguonTaiLieu } from '../types/exam.ts';
import { chuanHoaBangChuDe } from './matrixExam.ts';

export const DOC_CHUNK_MAX_CHARS = 12_000;
export const DOC_CHUNK_OVERLAP = 300;
export const DOC_MAX_IMAGES_PER_REQUEST = 3;
export const DOC_MIN_INTERVAL_MS = 12_500;
export const DOC_RETRY_TIMEOUT_MS = 90_000;
export const DOC_RETRY_COUNT = 2;
export const DOC_RETRY_BASE_DELAY_MS = 4_000;
export const DOC_ESTIMATED_SECONDS_PER_PART = 15;
export const DOC_CACHE_KEY_PREFIX = 'edugen_doc_cache_v1_';

export const DOC_ERROR_MESSAGES: Record<RobustErrorKind, string> = {
  TIMEOUT: 'Tài liệu quá lớn, app đã tự chia nhỏ, hãy bấm Thử lại các phần lỗi',
  RATE_LIMIT: 'Đang chờ giới hạn 5 yêu cầu/phút, app sẽ tự chạy tiếp',
  SERVER: 'Máy chủ đang bận hoặc gián đoạn tạm thời, hãy bấm Thử lại các phần lỗi',
  ABORT: 'Đã hủy quá trình phân tích tài liệu.',
  OTHER: 'Phần này gặp sự cố xử lý, hãy bấm Thử lại các phần lỗi',
};

export interface ImagePayloadItem {
  label: string;
  mimeType: string;
  data: string;
}

export interface DocumentWorkUnit {
  index: number;
  kind: 'text' | 'images';
  label: string;
  text?: string;
  images?: ImagePayloadItem[];
}

export interface DocumentAnalysisEstimate {
  totalPages: number;
  totalChars: number;
  totalImages: number;
  totalParts: number;
  estimatedSeconds: number;
  estimatedTokens: number;
  textChunks: string[];
  imageBatches: ImagePayloadItem[][];
  workUnits: DocumentWorkUnit[];
}

export interface DocChunkFailure {
  index: number;
  label: string;
  kind: RobustErrorKind;
  message: string;
  rawError?: string;
}

export interface DocAnalysisProgressState {
  phase: 'idle' | 'running' | 'waiting_rate_limit' | 'merging' | 'done' | 'partial_error' | 'aborted';
  currentPart: number;
  totalParts: number;
  completedParts: number;
  failedCount: number;
  statusText: string;
  waitReason?: RobustErrorKind;
  topics: ChuDeTaiLieu[];
  failedChunks: DocChunkFailure[];
}

export interface DocAnalysisCacheEntry {
  hash: string;
  updatedAt: string;
  totalParts: number;
  completedByIndex: Record<number, ChuDeTaiLieu[]>;
  failedByIndex: Record<number, DocChunkFailure>;
  mergedTopics: ChuDeTaiLieu[];
}

export function friendlyDocErrorMessage(kind: RobustErrorKind, rawMessage?: string): string {
  if (kind === 'TIMEOUT') return DOC_ERROR_MESSAGES.TIMEOUT;
  if (kind === 'RATE_LIMIT') return DOC_ERROR_MESSAGES.RATE_LIMIT;
  if (kind === 'ABORT') return DOC_ERROR_MESSAGES.ABORT;
  if (kind === 'SERVER') return DOC_ERROR_MESSAGES.SERVER;
  if (rawMessage && rawMessage.trim() && !rawMessage.trim().startsWith('{')) {
    return `${DOC_ERROR_MESSAGES.OTHER} (${rawMessage.trim()})`;
  }
  return DOC_ERROR_MESSAGES.OTHER;
}

export function tinhUocLuongPhanTichTaiLieu(
  sources: NguonTaiLieu[],
  vanBanThem: string,
): DocumentAnalysisEstimate {
  const textBlocks: string[] = [];
  const allImages: ImagePayloadItem[] = [];
  let totalPages = 0;

  for (const src of sources) {
    if (!src) continue;
    const text = (src.extractedText || '').trim();
    if (text) {
      textBlocks.push(`[Nguồn: ${src.tenFile}]\n${text}`);
    }

    if (src.loai === 'anh' && src.base64Data) {
      allImages.push({
        label: src.tenFile,
        mimeType: src.mimeType || 'image/jpeg',
        data: src.base64Data,
      });
      totalPages += 1;
      continue;
    }

    if (Array.isArray(src.scanPages) && src.scanPages.length > 0) {
      for (const page of src.scanPages) {
        if (!page?.data) continue;
        allImages.push({
          label: `${src.tenFile} (trang ${page.pageNumber})`,
          mimeType: page.mimeType || 'image/jpeg',
          data: page.data,
        });
      }
    }

    if (typeof src.pageCount === 'number' && src.pageCount > 0) {
      totalPages += src.pageCount;
    } else if (text) {
      totalPages += Math.max(1, Math.ceil(text.length / 2800));
    } else {
      totalPages += 1;
    }
  }

  const extraText = vanBanThem.trim();
  if (extraText) {
    textBlocks.push(`[Văn bản giáo viên dán]\n${extraText}`);
    totalPages += Math.max(1, Math.ceil(extraText.length / 2800));
  }

  const combinedText = textBlocks.join('\n\n').trim();
  const textChunks = combinedText
    ? RobustGemini.splitText(combinedText, {
        maxChars: DOC_CHUNK_MAX_CHARS,
        overlap: DOC_CHUNK_OVERLAP,
      })
    : [];

  const imageBatches: ImagePayloadItem[][] = [];
  for (let i = 0; i < allImages.length; i += DOC_MAX_IMAGES_PER_REQUEST) {
    imageBatches.push(allImages.slice(i, i + DOC_MAX_IMAGES_PER_REQUEST));
  }

  const workUnits: DocumentWorkUnit[] = [];
  textChunks.forEach((chunkText, idx) => {
    workUnits.push({
      index: workUnits.length,
      kind: 'text',
      label: `Phần văn bản ${idx + 1}/${textChunks.length}`,
      text: chunkText,
    });
  });
  imageBatches.forEach((batch, idx) => {
    workUnits.push({
      index: workUnits.length,
      kind: 'images',
      label: `Nhóm trang ảnh ${idx + 1}/${imageBatches.length} (${batch.map((b) => b.label).join(', ')})`,
      images: batch,
    });
  });

  const totalParts = workUnits.length;
  const totalChars = combinedText.length;

  return {
    totalPages,
    totalChars,
    totalImages: allImages.length,
    totalParts,
    estimatedSeconds: totalParts * DOC_ESTIMATED_SECONDS_PER_PART,
    estimatedTokens: RobustGemini.estimateTokens(combinedText) + allImages.length * 800,
    textChunks,
    imageBatches,
    workUnits,
  };
}

export function hashDocumentInputs(
  sources: NguonTaiLieu[],
  vanBanThem: string,
  yeuCauThem: string,
  mon: MonHoc | string,
  lop: LopHoc | string,
): string {
  const parts: string[] = [
    String(mon || ''),
    String(lop || ''),
    yeuCauThem.trim(),
    `extra:${vanBanThem.length}:${vanBanThem.slice(0, 120)}:${vanBanThem.slice(-120)}`,
  ];

  for (const s of sources) {
    if (!s) continue;
    const text = s.extractedText || '';
    const b64 = s.base64Data || '';
    const scanSig = (s.scanPages || [])
      .map((p) => `${p.pageNumber}:${p.data.length}:${p.data.slice(0, 24)}`)
      .join(',');
    parts.push(
      `${s.loai}|${s.tenFile}|${s.kichThuoc}|t:${text.length}:${text.slice(0, 120)}:${text.slice(-120)}|b:${b64.length}:${b64.slice(0, 40)}|sc:${scanSig}`,
    );
  }

  const joined = parts.join('||');
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < joined.length; i++) {
    const ch = joined.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= (ch + i) & 0xffff;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

function resolveStorage(custom?: Storage): Storage | null {
  if (custom) return custom;
  if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
    try {
      return globalThis.localStorage;
    } catch {
      return null;
    }
  }
  return null;
}

export function loadDocCache(
  hash: string,
  storage?: Storage,
): DocAnalysisCacheEntry | null {
  const store = resolveStorage(storage);
  if (!store || !hash) return null;
  try {
    const raw = store.getItem(`${DOC_CACHE_KEY_PREFIX}${hash}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DocAnalysisCacheEntry;
    if (!parsed || parsed.hash !== hash) return null;
    return {
      hash: parsed.hash,
      updatedAt: parsed.updatedAt || '',
      totalParts: Number(parsed.totalParts) || 0,
      completedByIndex: parsed.completedByIndex || {},
      failedByIndex: parsed.failedByIndex || {},
      mergedTopics: Array.isArray(parsed.mergedTopics) ? parsed.mergedTopics : [],
    };
  } catch {
    return null;
  }
}

export function saveDocCache(entry: DocAnalysisCacheEntry, storage?: Storage): void {
  const store = resolveStorage(storage);
  if (!store || !entry.hash) return;
  try {
    store.setItem(`${DOC_CACHE_KEY_PREFIX}${entry.hash}`, JSON.stringify(entry));
  } catch {
    // Ignore storage quota overflow gracefully
  }
}

export function clearDocCache(hash: string, storage?: Storage): void {
  const store = resolveStorage(storage);
  if (!store || !hash) return;
  try {
    store.removeItem(`${DOC_CACHE_KEY_PREFIX}${hash}`);
  } catch {
    // Ignore
  }
}

export function mergeAndDedupeTopics(topicLists: ChuDeTaiLieu[][]): ChuDeTaiLieu[] {
  const prepared = topicLists.map((list) =>
    (list || []).map((t) => ({ ...t, title: t.tenChuDe })),
  );
  const merged = RobustGemini.mergeTopics(prepared);
  return chuanHoaBangChuDe(
    merged.map((t, idx) => ({
      id: t.id || `cd_${Date.now()}_${idx + 1}`,
      maChuDe: `CD${idx + 1}`,
      tenChuDe: t.tenChuDe,
      yeuCauCanDat: t.yeuCauCanDat,
      congThuc: t.congThuc,
      daiLuong: t.daiLuong,
      dangBaiThuongGap: t.dangBaiThuongGap,
      nguonThamChieu: t.nguonThamChieu,
      trongSo: t.trongSo,
      lyDoTrongSo: t.lyDoTrongSo,
      lessonId: t.lessonId,
      isOutOfTextbook: t.isOutOfTextbook,
    })),
  );
}

function createClassifiedError(
  message: string,
  opts?: { status?: number; code?: string; retryAfterMs?: number; name?: string },
): Error & { status?: number; code?: string; retryAfterMs?: number } {
  const err = new Error(message) as Error & {
    status?: number;
    code?: string;
    retryAfterMs?: number;
  };
  if (opts?.name) err.name = opts.name;
  if (opts?.status !== undefined) err.status = opts.status;
  if (opts?.code !== undefined) err.code = opts.code;
  if (opts?.retryAfterMs !== undefined) err.retryAfterMs = opts.retryAfterMs;
  return err;
}

export async function parseChunkEndpointResponse(
  res: Response,
  signal?: AbortSignal,
): Promise<{ topics: unknown[] }> {
  const contentType = res.headers.get('content-type') || '';

  if (contentType.includes('text/event-stream') && res.body) {
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let donePayload: { topics?: unknown[] } | null = null;
    let errorPayload: {
      error?: string;
      message?: string;
      status?: number;
      code?: string;
      retryAfterMs?: number;
    } | null = null;

    const parseEventBlock = (block: string) => {
      const lines = block.split(/\r?\n/);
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
      const rawData = dataLines.join('\n');
      let parsed: unknown = null;
      try {
        parsed = JSON.parse(rawData);
      } catch {
        parsed = { message: rawData };
      }

      if (eventName === 'done') {
        donePayload = (parsed || {}) as { topics?: unknown[] };
      } else if (eventName === 'error') {
        errorPayload = (parsed || {}) as NonNullable<typeof errorPayload>;
      }
    };

    while (true) {
      if (signal?.aborted) {
        try {
          await reader.cancel();
        } catch {
          // ignore
        }
        throw createClassifiedError('Aborted', { name: 'AbortError' });
      }
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? '';
      for (const block of blocks) {
        if (block.trim()) parseEventBlock(block);
      }
    }

    if (buffer.trim()) {
      parseEventBlock(buffer);
    }

    const errData = errorPayload as {
      error?: string;
      message?: string;
      status?: number;
      code?: string;
      retryAfterMs?: number;
    } | null;
    if (errData) {
      throw createClassifiedError(
        errData.error || errData.message || 'Lỗi máy chủ khi phân tích phần tài liệu.',
        {
          status: errData.status,
          code: errData.code,
          retryAfterMs: errData.retryAfterMs,
        },
      );
    }

    const okData = donePayload as { topics?: unknown[] } | null;
    if (!okData) {
      throw createClassifiedError(
        'Kết nối streaming kết thúc sớm trước khi nhận xong dữ liệu.',
        { status: 504 },
      );
    }

    return { topics: Array.isArray(okData.topics) ? okData.topics : [] };
  }

  const data = (await res.json().catch(() => null)) as {
    topics?: unknown[];
    error?: string;
    retryAfterMs?: number;
  } | null;

  if (!res.ok) {
    throw createClassifiedError(
      data?.error || `HTTP ${res.status} khi phân tích phần tài liệu.`,
      {
        status: res.status,
        retryAfterMs: data?.retryAfterMs,
      },
    );
  }

  return { topics: Array.isArray(data?.topics) ? data.topics : [] };
}

export function buildReducedLoadPayload(
  unit: DocumentWorkUnit,
  attempt: number,
): {
  text?: string;
  images?: ImagePayloadItem[];
  reduceLoad: boolean;
  compactMode: boolean;
  maxOutputTokens: number;
  attempt: number;
} {
  const isRetry = attempt >= 1;
  if (unit.kind === 'text') {
    const rawText = unit.text || '';
    const factor = attempt === 0 ? 1 : attempt === 1 ? 0.5 : 0.35;
    const text =
      isRetry && rawText.length > 600
        ? rawText.slice(0, Math.max(500, Math.ceil(rawText.length * factor)))
        : rawText;
    return {
      text,
      reduceLoad: isRetry,
      compactMode: isRetry,
      maxOutputTokens: attempt === 0 ? 4096 : attempt === 1 ? 2048 : 1280,
      attempt,
    };
  }

  const rawImages = unit.images || [];
  const images =
    isRetry && rawImages.length > 1
      ? rawImages.slice(0, Math.max(1, Math.ceil(rawImages.length / (attempt + 1))))
      : rawImages;

  return {
    images,
    reduceLoad: isRetry,
    compactMode: isRetry,
    maxOutputTokens: attempt === 0 ? 4096 : attempt === 1 ? 2048 : 1280,
    attempt,
  };
}

export interface RunDocumentAnalysisOptions {
  sources: NguonTaiLieu[];
  vanBanThem: string;
  yeuCauThem: string;
  mon: MonHoc;
  lop: LopHoc;
  retryFailedOnly?: boolean;
  useCache?: boolean;
  signal?: AbortSignal;
  storage?: Storage;
  fetchFn?: typeof fetch;
  minIntervalMs?: number;
  retry?: RobustRetryOptions;
  onProgress?: (state: DocAnalysisProgressState) => void;
}

export interface RunDocumentAnalysisResult {
  hash: string;
  estimate: DocumentAnalysisEstimate;
  topics: ChuDeTaiLieu[];
  failedChunks: DocChunkFailure[];
  completedCount: number;
  aborted: boolean;
  usedMergeCall: boolean;
}

export async function chayPhanTichTaiLieuTheoPhan(
  options: RunDocumentAnalysisOptions,
): Promise<RunDocumentAnalysisResult> {
  const {
    sources,
    vanBanThem,
    yeuCauThem,
    mon,
    lop,
    retryFailedOnly = false,
    useCache = true,
    signal,
    storage,
    fetchFn = fetch,
    minIntervalMs = DOC_MIN_INTERVAL_MS,
    retry,
    onProgress,
  } = options;

  const estimate = tinhUocLuongPhanTichTaiLieu(sources, vanBanThem);
  const hash = hashDocumentInputs(sources, vanBanThem, yeuCauThem, mon, lop);

  if (estimate.totalParts === 0) {
    throw new Error('Không tìm thấy nội dung chữ hoặc hình ảnh hợp lệ để phân tích.');
  }

  const existingCache = useCache ? loadDocCache(hash, storage) : null;
  const completedByIndex: Record<number, ChuDeTaiLieu[]> = {};
  const failedByIndex: Record<number, DocChunkFailure> = {};

  if (existingCache && existingCache.totalParts === estimate.totalParts) {
    const cachedCompletedCount = Object.keys(existingCache.completedByIndex).length;
    const cachedFailedCount = Object.keys(existingCache.failedByIndex).length;
    const shouldReuseCompleted =
      retryFailedOnly || cachedCompletedCount < estimate.totalParts || cachedFailedCount > 0;

    if (shouldReuseCompleted) {
      Object.assign(completedByIndex, existingCache.completedByIndex);
      if (!retryFailedOnly) {
        Object.assign(failedByIndex, existingCache.failedByIndex);
      }
    }
  }

  const targetUnits = estimate.workUnits.filter((unit) => {
    if (retryFailedOnly) {
      return !completedByIndex[unit.index];
    }
    return !completedByIndex[unit.index];
  });

  const buildCurrentMerged = () => {
    const orderedLists: ChuDeTaiLieu[][] = [];
    for (let i = 0; i < estimate.totalParts; i++) {
      if (completedByIndex[i]) orderedLists.push(completedByIndex[i]);
    }
    return mergeAndDedupeTopics(orderedLists);
  };

  const buildFailedList = (): DocChunkFailure[] =>
    Object.values(failedByIndex).sort((a, b) => a.index - b.index);

  const persistCache = (mergedTopics: ChuDeTaiLieu[]) => {
    saveDocCache(
      {
        hash,
        updatedAt: new Date().toISOString(),
        totalParts: estimate.totalParts,
        completedByIndex,
        failedByIndex,
        mergedTopics,
      },
      storage,
    );
  };

  const retryOptions: RobustRetryOptions = {
    timeoutMs: retry?.timeoutMs ?? DOC_RETRY_TIMEOUT_MS,
    retries: retry?.retries ?? DOC_RETRY_COUNT,
    baseDelayMs: retry?.baseDelayMs ?? DOC_RETRY_BASE_DELAY_MS,
    onRetry: (info) => {
      retry?.onRetry?.(info);
      const completedParts = Object.keys(completedByIndex).length;
      const mergedNow = buildCurrentMerged();
      if (info.kind === 'RATE_LIMIT') {
        onProgress?.({
          phase: 'waiting_rate_limit',
          currentPart: Math.min(completedParts + 1, estimate.totalParts),
          totalParts: estimate.totalParts,
          completedParts,
          failedCount: Object.keys(failedByIndex).length,
          statusText: `${DOC_ERROR_MESSAGES.RATE_LIMIT} (thử lại lần ${info.attempt}, đợi ${Math.ceil(info.waitMs / 1000)} giây)...`,
          waitReason: info.kind,
          topics: mergedNow,
          failedChunks: buildFailedList(),
        });
      }
    },
  };

  if (targetUnits.length > 0) {
    await RobustGemini.runChunks(
      targetUnits,
      async (unit, _localIdx, attempt, chunkSignal) => {
        const combinedCtrl = new AbortController();
        const abortFromOuter = () => combinedCtrl.abort();
        const abortFromChunk = () => combinedCtrl.abort();
        signal?.addEventListener('abort', abortFromOuter, { once: true });
        chunkSignal?.addEventListener('abort', abortFromChunk, { once: true });

        try {
          if (signal?.aborted) {
            throw createClassifiedError('Aborted', { name: 'AbortError' });
          }

          const reduced = buildReducedLoadPayload(unit, attempt);
          const res = await fetchFn('/api/doc-analyze-chunk', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'text/event-stream, application/json',
            },
            signal: combinedCtrl.signal,
            body: JSON.stringify({
              mon,
              lop,
              yeuCauThem,
              partIndex: unit.index,
              totalParts: estimate.totalParts,
              partLabel: unit.label,
              kind: unit.kind,
              text: reduced.text,
              images: reduced.images,
              reduceLoad: reduced.reduceLoad,
              compactMode: reduced.compactMode,
              maxOutputTokens: reduced.maxOutputTokens,
              attempt: reduced.attempt,
              stream: true,
            }),
          });

          const parsed = await parseChunkEndpointResponse(res, combinedCtrl.signal);
          const normalized = chuanHoaBangChuDe(parsed.topics).map((t, idx) => ({
            ...t,
            id: `cd_${unit.index + 1}_${idx + 1}`,
            nguonThamChieu: t.nguonThamChieu || unit.label,
          }));

          completedByIndex[unit.index] = normalized;
          delete failedByIndex[unit.index];

          const mergedNow = buildCurrentMerged();
          persistCache(mergedNow);

          return normalized;
        } finally {
          signal?.removeEventListener('abort', abortFromOuter);
          chunkSignal?.removeEventListener('abort', abortFromChunk);
        }
      },
      {
        minIntervalMs,
        retry: retryOptions,
        signal,
        onProgress: (prog) => {
          const completedParts = Object.keys(completedByIndex).length;
          const activePart =
            prog.done < prog.total
              ? targetUnits[prog.done]?.index + 1
              : estimate.totalParts;
          const mergedNow = buildCurrentMerged();
          onProgress?.({
            phase: 'running',
            currentPart: Math.min(activePart || completedParts + 1, estimate.totalParts),
            totalParts: estimate.totalParts,
            completedParts,
            failedCount: Object.keys(failedByIndex).length,
            statusText: `Đang phân tích phần ${Math.min(activePart || completedParts + 1, estimate.totalParts)}/${estimate.totalParts}…`,
            topics: mergedNow,
            failedChunks: buildFailedList(),
          });
        },
      },
    ).then((runRes) => {
      for (const fail of runRes.failed) {
        const unit = targetUnits[fail.index];
        if (!unit) continue;
        if (fail.kind === 'ABORT' && signal?.aborted) continue;
        failedByIndex[unit.index] = {
          index: unit.index,
          label: unit.label,
          kind: fail.kind,
          message: friendlyDocErrorMessage(fail.kind, fail.message),
          rawError: fail.message,
        };
      }
      persistCache(buildCurrentMerged());
    });
  }

  let mergedTopics = buildCurrentMerged();
  const failedChunks = buildFailedList();
  const completedCount = Object.keys(completedByIndex).length;
  const aborted = Boolean(signal?.aborted);
  let usedMergeCall = false;

  // Short synthesis ONLY when multi-part (> 1) completed cleanly with multiple topics (1 short title-only call)
  if (
    !aborted &&
    estimate.totalParts > 1 &&
    failedChunks.length === 0 &&
    mergedTopics.length > 1
  ) {
    onProgress?.({
      phase: 'merging',
      currentPart: estimate.totalParts,
      totalParts: estimate.totalParts,
      completedParts: completedCount,
      failedCount: 0,
      statusText: 'Đang tổng hợp và sắp xếp danh sách chủ đề theo chương/bài…',
      topics: mergedTopics,
      failedChunks: [],
    });

    try {
      const res = await fetchFn('/api/doc-merge-topics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({
          mon,
          lop,
          topics: mergedTopics.map((t) => ({
            id: t.id,
            maChuDe: t.maChuDe,
            tenChuDe: t.tenChuDe,
          })),
        }),
      });
      if (res.ok) {
        const data = (await res.json().catch(() => null)) as {
          orderedIds?: string[];
          renamedTitles?: Record<string, string>;
        } | null;
        if (data && Array.isArray(data.orderedIds) && data.orderedIds.length > 0) {
          usedMergeCall = true;
          const byId = new Map(mergedTopics.map((t) => [t.id, t]));
          const reordered: ChuDeTaiLieu[] = [];
          for (const id of data.orderedIds) {
            const found = byId.get(id);
            if (!found) continue;
            byId.delete(id);
            const renamed = data.renamedTitles?.[id];
            reordered.push({
              ...found,
              tenChuDe:
                typeof renamed === 'string' && renamed.trim()
                  ? renamed.trim()
                  : found.tenChuDe,
            });
          }
          // Never accidentally drop any topic if merge call skipped one
          for (const leftover of byId.values()) {
            reordered.push(leftover);
          }
          if (reordered.length > 0) {
            mergedTopics = reordered.map((t, idx) => ({
              ...t,
              maChuDe: `CD${idx + 1}`,
            }));
          }
        }
      }
    } catch {
      // Keep locally merged topics if optional short title synthesis fails
    }
  }

  persistCache(mergedTopics);

  const finalPhase = aborted
    ? 'aborted'
    : failedChunks.length > 0
      ? 'partial_error'
      : 'done';

  onProgress?.({
    phase: finalPhase,
    currentPart: completedCount,
    totalParts: estimate.totalParts,
    completedParts: completedCount,
    failedCount: failedChunks.length,
    statusText: aborted
      ? DOC_ERROR_MESSAGES.ABORT
      : failedChunks.length > 0
        ? `Hoàn thành ${completedCount}/${estimate.totalParts} phần; có ${failedChunks.length} phần lỗi.`
        : `Đã hoàn tất phân tích ${estimate.totalParts}/${estimate.totalParts} phần.`,
    topics: mergedTopics,
    failedChunks,
  });

  return {
    hash,
    estimate,
    topics: mergedTopics,
    failedChunks,
    completedCount,
    aborted,
    usedMergeCall,
  };
}
