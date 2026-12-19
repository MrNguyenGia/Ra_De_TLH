export type RobustErrorKind =
  | 'RATE_LIMIT'
  | 'TIMEOUT'
  | 'SERVER'
  | 'ABORT'
  | 'OTHER';

export interface RobustSplitOptions {
  maxChars?: number;
  overlap?: number;
}

export interface RobustRetryInfo {
  attempt: number;
  kind: RobustErrorKind;
  waitMs: number;
  error: unknown;
}

export interface RobustRetryOptions {
  timeoutMs?: number;
  retries?: number;
  baseDelayMs?: number;
  onRetry?: (info: RobustRetryInfo) => void;
}

export interface RobustProgressInfo {
  done: number;
  total: number;
  failed: number;
}

export interface RobustRunChunksOptions {
  minIntervalMs?: number;
  retry?: RobustRetryOptions;
  onProgress?: (info: RobustProgressInfo) => void;
  signal?: AbortSignal;
}

export interface RobustChunkFailure {
  index: number;
  kind: RobustErrorKind;
  message: string;
}

export interface RobustRunChunksResult<T> {
  results: Array<T | undefined>;
  failed: RobustChunkFailure[];
}

export declare function estimateTokens(text: string): number;
export declare function splitText(text: string, opt?: RobustSplitOptions): string[];
export declare function classifyError(e: unknown): RobustErrorKind;
export declare function callWithRetry<T>(
  fn: (attempt: number, signal?: AbortSignal) => Promise<T>,
  opt?: RobustRetryOptions,
): Promise<T>;
export declare function runChunks<C, T>(
  chunks: C[],
  worker: (
    chunk: C,
    index: number,
    attempt: number,
    signal?: AbortSignal,
  ) => Promise<T>,
  opt?: RobustRunChunksOptions,
): Promise<RobustRunChunksResult<T>>;
export declare function mergeTopics<T>(lists: Array<T[] | null | undefined>): T[];

declare const RobustGemini: {
  estimateTokens: typeof estimateTokens;
  splitText: typeof splitText;
  classifyError: typeof classifyError;
  callWithRetry: typeof callWithRetry;
  runChunks: typeof runChunks;
  mergeTopics: typeof mergeTopics;
};

export default RobustGemini;
