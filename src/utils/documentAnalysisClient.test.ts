import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReducedLoadPayload,
  chayPhanTichTaiLieuTheoPhan,
  DOC_ERROR_MESSAGES,
  hashDocumentInputs,
  loadDocCache,
  mergeAndDedupeTopics,
  parseChunkEndpointResponse,
  tinhUocLuongPhanTichTaiLieu,
} from './documentAnalysisClient';
import type { NguonTaiLieu } from '../types/exam';

function makeMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

function make40PageTextSource(): NguonTaiLieu {
  const pages: string[] = [];
  for (let p = 1; p <= 40; p++) {
    pages.push(
      `[Trang ${p}]\nChương ${Math.ceil(p / 10)}. Bài ${p}. Chuyển động và lực vật lí ${p}.\n` +
        'Nội dung bài học trình bày định nghĩa, công thức v = v0 + at, s = v0 t + 0.5 a t^2 và ví dụ vận dụng chi tiết cho học sinh THPT. '.repeat(
          22,
        ),
    );
  }
  const text = pages.join('\n\n');
  return {
    id: 'pdf_40p',
    tenFile: 'tai-lieu-40-trang.pdf',
    loai: 'pdf',
    mimeType: 'application/pdf',
    kichThuoc: 2_500_000,
    extractedText: text,
    pageCount: 40,
    textPagesCount: 40,
  };
}

test('40-page document splits cleanly into sequential ~12k-char parts with 15s/part estimate', () => {
  const src = make40PageTextSource();
  const est = tinhUocLuongPhanTichTaiLieu([src], '');
  assert.equal(est.totalPages, 40);
  assert.ok(est.totalChars > 100_000);
  assert.ok(est.totalParts >= 9 && est.totalParts <= 15);
  assert.equal(est.estimatedSeconds, est.totalParts * 15);
  for (const unit of est.workUnits) {
    assert.equal(unit.kind, 'text');
    assert.ok((unit.text || '').length <= 12_000);
  }
});

test('scan pages and images batch into at most 3 images per request', () => {
  const scanSrc: NguonTaiLieu = {
    id: 'scan_pdf',
    tenFile: 'de-scan.pdf',
    loai: 'pdf',
    mimeType: 'application/pdf',
    kichThuoc: 8_000_000,
    pageCount: 7,
    textPagesCount: 0,
    scanPages: Array.from({ length: 7 }, (_, i) => ({
      pageNumber: i + 1,
      mimeType: 'image/jpeg',
      data: `img_${i + 1}`,
    })),
  };
  const est = tinhUocLuongPhanTichTaiLieu([scanSrc], '');
  assert.equal(est.totalImages, 7);
  assert.equal(est.totalParts, 3);
  assert.deepEqual(
    est.imageBatches.map((b) => b.length),
    [3, 3, 1],
  );
});

test('retry load shedding halves text chunk and image batch on attempt >= 1', () => {
  const textPayload0 = buildReducedLoadPayload(
    { index: 0, kind: 'text', label: 'p1', text: 'A'.repeat(10_000) },
    0,
  );
  const textPayload1 = buildReducedLoadPayload(
    { index: 0, kind: 'text', label: 'p1', text: 'A'.repeat(10_000) },
    1,
  );
  assert.equal(textPayload0.reduceLoad, false);
  assert.equal(textPayload0.text?.length, 10_000);
  assert.equal(textPayload1.reduceLoad, true);
  assert.equal(textPayload1.text?.length, 5_000);
  assert.ok(textPayload1.maxOutputTokens < textPayload0.maxOutputTokens);

  const imgPayload1 = buildReducedLoadPayload(
    {
      index: 0,
      kind: 'images',
      label: 'imgs',
      images: [
        { label: '1', mimeType: 'image/jpeg', data: 'a' },
        { label: '2', mimeType: 'image/jpeg', data: 'b' },
        { label: '3', mimeType: 'image/jpeg', data: 'c' },
      ],
    },
    1,
  );
  assert.equal(imgPayload1.reduceLoad, true);
  assert.equal(imgPayload1.images?.length, 2);
});

test('short 1-2 page document finishes in 1 call without extra merge request', async () => {
  const storage = makeMemoryStorage();
  const calls: string[] = [];

  const shortSrc: NguonTaiLieu = {
    id: 'short_1',
    tenFile: 'tom-tat-1-trang.txt',
    loai: 'van_ban',
    mimeType: 'text/plain',
    kichThuoc: 1200,
    extractedText: 'Bài 9. Chuyển động thẳng biến đổi đều. Công thức $v = v_0 + at$.',
    pageCount: 1,
  };

  const result = await chayPhanTichTaiLieuTheoPhan({
    sources: [shortSrc],
    vanBanThem: '',
    yeuCauThem: '',
    mon: 'Vật lí',
    lop: 'Lớp 10',
    storage,
    minIntervalMs: 0,
    retry: { timeoutMs: 2000, retries: 1, baseDelayMs: 5 },
    fetchFn: async (input) => {
      const url = String(input);
      calls.push(url);
      return new Response(
        JSON.stringify({
          topics: [
            {
              maChuDe: 'CD1',
              tenChuDe: 'Chuyển động thẳng biến đổi đều',
              yeuCauCanDat: 'Viết được phương trình vận tốc',
              congThuc: '$v = v_0 + at$',
              daiLuong: 'v, v0, a, t',
              dangBaiThuongGap: 'Tính gia tốc',
              nguonThamChieu: 'Trang 1',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    },
  });

  assert.deepEqual(calls, ['/api/doc-analyze-chunk']);
  assert.equal(result.usedMergeCall, false);
  assert.equal(result.topics.length, 1);
  assert.equal(result.failedChunks.length, 0);
});

test('partial chunk timeout saves completed parts in cache and retries only failed parts', async () => {
  const storage = makeMemoryStorage();
  const longText = [
    `Bài 1. Đoạn đầu. ${'Nội dung 1. '.repeat(900)}`,
    `Bài 2. Đoạn giữa. ${'Nội dung 2. '.repeat(900)}`,
    `Bài 3. Đoạn cuối. ${'Nội dung 3. '.repeat(900)}`,
  ].join('\n\n');

  const src: NguonTaiLieu = {
    id: 'multi_p',
    tenFile: 'tai-lieu-nhieu-phan.txt',
    loai: 'van_ban',
    mimeType: 'text/plain',
    kichThuoc: longText.length,
    extractedText: longText,
    pageCount: 12,
  };

  const est = tinhUocLuongPhanTichTaiLieu([src], '');
  assert.ok(est.totalParts >= 3);

  const attemptHistory: Array<{ partIndex: number; attempt: number; reduceLoad: boolean }> = [];
  let failPart1 = true;

  const firstRun = await chayPhanTichTaiLieuTheoPhan({
    sources: [src],
    vanBanThem: '',
    yeuCauThem: '',
    mon: 'Vật lí',
    lop: 'Lớp 10',
    storage,
    minIntervalMs: 0,
    retry: { timeoutMs: 2000, retries: 1, baseDelayMs: 5 },
    fetchFn: async (input, init) => {
      const url = String(input);
      if (url === '/api/doc-merge-topics') {
        return new Response(JSON.stringify({ orderedIds: [] }), { status: 200 });
      }
      const body = JSON.parse(String(init?.body || '{}')) as {
        partIndex: number;
        attempt: number;
        reduceLoad: boolean;
      };
      attemptHistory.push({
        partIndex: body.partIndex,
        attempt: body.attempt,
        reduceLoad: body.reduceLoad,
      });

      if (body.partIndex === 1 && failPart1) {
        return new Response(JSON.stringify({ error: 'DEADLINE_EXCEEDED timeout' }), {
          status: 504,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      return new Response(
        JSON.stringify({
          topics: [
            {
              maChuDe: `CD${body.partIndex + 1}`,
              tenChuDe: `Chủ đề phần ${body.partIndex + 1}`,
              yeuCauCanDat: 'Đạt chuẩn',
              congThuc: '$s = vt$',
              daiLuong: 's, v, t',
              dangBaiThuongGap: 'Cơ bản',
              nguonThamChieu: `Phần ${body.partIndex + 1}`,
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    },
  });

  // Part 1 failed after 2 attempts (attempt 0 + attempt 1 with reduceLoad=true), other parts succeeded!
  assert.equal(firstRun.failedChunks.length, 1);
  assert.equal(firstRun.failedChunks[0].index, 1);
  assert.equal(firstRun.failedChunks[0].kind, 'TIMEOUT');
  assert.equal(firstRun.failedChunks[0].message, DOC_ERROR_MESSAGES.TIMEOUT);
  assert.ok(
    attemptHistory.some((h) => h.partIndex === 1 && h.attempt === 1 && h.reduceLoad === true),
  );
  assert.equal(firstRun.topics.length, est.totalParts - 1);

  // Verify cache kept completed chunks + failed chunk
  const hash = hashDocumentInputs([src], '', '', 'Vật lí', 'Lớp 10');
  const cached = loadDocCache(hash, storage);
  assert.ok(cached);
  assert.equal(Object.keys(cached.completedByIndex).length, est.totalParts - 1);
  assert.ok(cached.failedByIndex['1' as unknown as number]);

  // Now retry ONLY failed parts; parts 0 and 2+ MUST NOT run again
  failPart1 = false;
  const secondCalls: Array<{ url: string; partIndex?: number }> = [];
  const retryRun = await chayPhanTichTaiLieuTheoPhan({
    sources: [src],
    vanBanThem: '',
    yeuCauThem: '',
    mon: 'Vật lí',
    lop: 'Lớp 10',
    retryFailedOnly: true,
    storage,
    minIntervalMs: 0,
    retry: { timeoutMs: 2000, retries: 1, baseDelayMs: 5 },
    fetchFn: async (input, init) => {
      const url = String(input);
      if (url === '/api/doc-merge-topics') {
        secondCalls.push({ url });
        return new Response(
          JSON.stringify({ orderedIds: firstRun.topics.map((t) => t.id) }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      const body = JSON.parse(String(init?.body || '{}')) as { partIndex: number };
      secondCalls.push({ url, partIndex: body.partIndex });
      return new Response(
        JSON.stringify({
          topics: [
            {
              maChuDe: 'CD2',
              tenChuDe: 'Chủ đề phần 2',
              yeuCauCanDat: 'Đạt chuẩn',
              congThuc: '$a = F/m$',
              daiLuong: 'a, F, m',
              dangBaiThuongGap: 'Động lực học',
              nguonThamChieu: 'Phần 2',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    },
  });

  const chunkCallsInRetry = secondCalls.filter((c) => c.url === '/api/doc-analyze-chunk');
  assert.deepEqual(
    chunkCallsInRetry.map((c) => c.partIndex),
    [1],
  );
  assert.equal(retryRun.failedChunks.length, 0);
  assert.equal(retryRun.topics.length, est.totalParts);
  assert.equal(retryRun.usedMergeCall, true);
});

test('rate limit emits Vietnamese wait status and SSE parser handles ping + done', async () => {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode('event: ping\ndata: {"ts":1}\n\n'));
      controller.enqueue(
        encoder.encode(
          'event: done\ndata: {"topics":[{"maChuDe":"CD1","tenChuDe":"Sóng cơ"}]}\n\n',
        ),
      );
      controller.close();
    },
  });
  const sseRes = new Response(stream, {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
  });
  const parsed = await parseChunkEndpointResponse(sseRes);
  assert.equal(parsed.topics.length, 1);

  const merged = mergeAndDedupeTopics([
    [
      {
        id: 'a',
        maChuDe: 'CD1',
        tenChuDe: 'Sóng cơ và sự truyền sóng',
        yeuCauCanDat: '',
        congThuc: '',
        daiLuong: '',
        dangBaiThuongGap: '',
      },
    ],
    [
      {
        id: 'b',
        maChuDe: 'CD2',
        tenChuDe: 'Sóng cơ và sự truyền sóng!',
        yeuCauCanDat: '',
        congThuc: '',
        daiLuong: '',
        dangBaiThuongGap: '',
      },
      {
        id: 'c',
        maChuDe: 'CD3',
        tenChuDe: 'Giao thoa sóng',
        yeuCauCanDat: '',
        congThuc: '',
        daiLuong: '',
        dangBaiThuongGap: '',
      },
    ],
  ]);
  assert.equal(merged.length, 2);
  assert.deepEqual(
    merged.map((t) => t.maChuDe),
    ['CD1', 'CD2'],
  );

  // Also test 429 retry message
  const storage = makeMemoryStorage();
  const statuses: string[] = [];
  let count = 0;
  await chayPhanTichTaiLieuTheoPhan({
    sources: [
      {
        id: 's1',
        tenFile: 't.txt',
        loai: 'van_ban',
        mimeType: 'text/plain',
        kichThuoc: 100,
        extractedText: 'Dao động điều hòa',
        pageCount: 1,
      },
    ],
    vanBanThem: '',
    yeuCauThem: '',
    mon: 'Vật lí',
    lop: 'Lớp 11',
    storage,
    minIntervalMs: 0,
    retry: { timeoutMs: 2000, retries: 1, baseDelayMs: 5 },
    onProgress: (p) => statuses.push(p.statusText),
    fetchFn: async () => {
      count++;
      if (count === 1) {
        return new Response(JSON.stringify({ error: '429 RESOURCE_EXHAUSTED' }), {
          status: 429,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify({
          topics: [{ maChuDe: 'CD1', tenChuDe: 'Dao động điều hòa' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    },
  });
  assert.ok(statuses.some((s) => s.includes(DOC_ERROR_MESSAGES.RATE_LIMIT)));
});
