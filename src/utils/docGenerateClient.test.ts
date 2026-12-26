import test from 'node:test';
import assert from 'node:assert/strict';
import type { CauHoi, NguonTaiLieu } from '../types/exam.ts';
import type { KeHoachSinhCauHoi } from './matrixExam.ts';
import {
  chaySoanDeTheoLo,
  DocGenerateError,
  gopCauHoiMoiKhongTrungId,
  rutGonNguonChoLo,
  rutGonVanBanNguonChoLo,
  tachLoThanhHaiNua,
  tinhKeHoachConLai,
} from './docGenerateClient.ts';

const samplePlan = (): KeHoachSinhCauHoi[] => [
  {
    maOMaTran: 'CD1-NB-NL',
    maChuDe: 'CD1',
    tenChuDe: 'Dao động điều hòa',
    yeuCauCanDat: 'Chu kỳ, tần số, biên độ con lắc lò xo',
    congThuc: 'T = 2\\pi\\sqrt{m/k}',
    mucDo: 'Nhận biết',
    dang: 'nhieu_lua_chon',
    soCau: 4,
  },
  {
    maOMaTran: 'CD2-TH-DS',
    maChuDe: 'CD2',
    tenChuDe: 'Sóng cơ học',
    yeuCauCanDat: 'Bước sóng, tốc độ truyền sóng',
    congThuc: '\\lambda = vT',
    mucDo: 'Thông hiểu',
    dang: 'dung_sai',
    soCau: 3,
  },
];

const fakeQ = (id: string, maOMaTran: string): CauHoi => ({
  id,
  dang: 'nhieu_lua_chon',
  mucDo: 'Nhận biết',
  noiDung: `Nội dung ${id}`,
  phuongAn: ['A', 'B', 'C', 'D'],
  dapAn: 'A',
  loiGiai: 'Giải',
  maOMaTran,
  hinh: null,
});

function makeSseResponse(events: Array<{ event: string; data: unknown }>): Response {
  const payload = events
    .map((e) => `event: ${e.event}\ndata: ${JSON.stringify(e.data)}\n\n`)
    .join('');
  return new Response(payload, {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
  });
}

test('tachLoThanhHaiNua chia đôi lô > 1 câu và bảo toàn tổng số câu', () => {
  const halves = tachLoThanhHaiNua(samplePlan());
  assert.ok(halves);
  const sum = (items: KeHoachSinhCauHoi[]) => items.reduce((s, p) => s + p.soCau, 0);
  assert.equal(sum(halves[0]), 4);
  assert.equal(sum(halves[1]), 3);
  assert.equal(tachLoThanhHaiNua([{ ...samplePlan()[0], soCau: 1 }]), null);
});

test('tinhKeHoachConLai trừ đúng các câu đã soạn theo mã ô ma trận', () => {
  const remaining = tinhKeHoachConLai(samplePlan(), [
    fakeQ('q1', 'CD1-NB-NL'),
    fakeQ('q2', 'CD1-NB-NL'),
    fakeQ('q3', 'CD1-NB-NL'),
    fakeQ('q4', 'CD1-NB-NL'),
    fakeQ('q5', 'CD2-TH-DS'),
  ]);
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].maOMaTran, 'CD2-TH-DS');
  assert.equal(remaining[0].soCau, 2);
});

test('gopCauHoiMoiKhongTrungId tự đổi id nếu trùng giữa các lô', () => {
  const merged = gopCauHoiMoiKhongTrungId(
    [fakeQ('doc_1', 'CD1-NB-NL')],
    [fakeQ('doc_1', 'CD2-TH-DS')],
  );
  assert.equal(merged.length, 2);
  assert.notEqual(merged[0].id, merged[1].id);
  assert.equal(merged[1].maOMaTran, 'CD2-TH-DS');
});

test('rutGonVanBanNguonChoLo giữ phần mở đầu và đoạn khớp từ khóa của lô', () => {
  const filler = 'Nội dung không liên quan tới chủ đề này. '.repeat(300);
  const target = 'Con lắc lò xo dao động điều hòa với chu kỳ T = 2pi sqrt(m/k) và biên độ A.';
  const text = `MỞ ĐẦU TÀI LIỆU\n${filler}\n${target}\n${filler}`;
  const trimmed = rutGonVanBanNguonChoLo(text, [samplePlan()[0]], 6000);
  assert.ok(trimmed.length <= 6000);
  assert.ok(trimmed.includes('MỞ ĐẦU TÀI LIỆU'));
  assert.ok(trimmed.includes('Con lắc lò xo'));
});

test('rutGonNguonChoLo bỏ base64 PDF dư thừa khi đã có extractedText', () => {
  const sources: NguonTaiLieu[] = [
    {
      id: 's1',
      tenFile: 'de.pdf',
      loai: 'pdf',
      mimeType: 'application/pdf',
      kichThuoc: 1000,
      extractedText: 'Văn bản đã trích',
      base64Data: 'AAAA_HEAVY_PDF',
      scanPages: Array.from({ length: 6 }, (_, i) => ({
        pageNumber: i + 1,
        mimeType: 'image/jpeg',
        data: 'IMG',
      })),
    },
  ];
  const out = rutGonNguonChoLo(sources, samplePlan(), { maxScanPages: 2 });
  assert.equal(out[0].base64Data, undefined);
  assert.equal(out[0].scanPages?.length, 2);
});

test('chaySoanDeTheoLo tự chia đôi lô khi gặp Timeout và giữ nguyên các câu đã xong', async () => {
  const callSizes: number[] = [];
  const savedSnapshots: number[] = [];

  const mockFetch = async (_input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const body = JSON.parse(String(init?.body || '{}')) as { plan: KeHoachSinhCauHoi[] };
    const count = body.plan.reduce((s, p) => s + p.soCau, 0);
    callSizes.push(count);

    // Lô 5 câu đầu tiên bị 504 Timeout => kỳ vọng tự chia đôi thành 3 + 2
    if (callSizes.length === 1) {
      return new Response(
        JSON.stringify({ error: 'Yêu cầu tới Gemini mất quá nhiều thời gian phản hồi (Timeout).' }),
        { status: 504, headers: { 'Content-Type': 'application/json' } },
      );
    }

    const qs = Array.from({ length: count }, (_, i) =>
      fakeQ(`q_${callSizes.length}_${i}`, body.plan[0].maOMaTran),
    );
    return makeSseResponse([
      { event: 'ping', data: { ts: Date.now() } },
      { event: 'status', data: { phase: 'soan', message: 'Đang soạn' } },
      { event: 'done', data: { questions: qs } },
    ]);
  };

  const result = await chaySoanDeTheoLo({
    basePayload: {
      mon: 'Vật lí',
      lop: 'Lớp 12',
      yeuCauThem: '',
      topics: [],
      cheDoBamTaiLieu: 'chi_bam_tai_lieu',
      tuDongGanHinh: true,
    },
    sources: [],
    vanBanThem: '',
    planToGenerate: samplePlan(),
    batchSize: 5,
    fetchFn: mockFetch as typeof fetch,
    sleep: async () => {},
    onBatchComplete: (all) => savedSnapshots.push(all.length),
  });

  assert.equal(result.failedMessage, null);
  assert.equal(result.stopped, false);
  assert.equal(result.remainingPlan.length, 0);
  assert.equal(result.questions.length, 7);
  assert.deepEqual(callSizes, [5, 3, 2, 2]);
  assert.deepEqual(savedSnapshots, [3, 5, 7]);
});

test('chaySoanDeTheoLo giữ lại các câu đã xong và trả remainingPlan khi lô sau lỗi hẳn', async () => {
  let callNum = 0;
  const mockFetch = async (_input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    callNum++;
    const body = JSON.parse(String(init?.body || '{}')) as { plan: KeHoachSinhCauHoi[] };
    if (callNum === 1) {
      const qs = body.plan.flatMap((p) =>
        Array.from({ length: p.soCau }, (_, i) => fakeQ(`ok_${i}`, p.maOMaTran)),
      );
      return makeSseResponse([{ event: 'done', data: { questions: qs } }]);
    }
    throw new DocGenerateError('Đã hết hạn mức gọi Gemini trong ngày (429 PerDay).', {
      status: 429,
      retryable: false,
    });
  };

  const result = await chaySoanDeTheoLo({
    basePayload: {
      mon: 'Toán',
      lop: 'Lớp 12',
      yeuCauThem: '',
      topics: [],
      cheDoBamTaiLieu: 'chi_bam_tai_lieu',
      tuDongGanHinh: false,
    },
    sources: [],
    vanBanThem: '',
    planToGenerate: samplePlan(),
    batchSize: 5,
    fetchFn: mockFetch as typeof fetch,
    sleep: async () => {},
  });

  assert.equal(result.questions.length, 5);
  assert.ok(result.failedMessage?.includes('PerDay'));
  assert.equal(result.remainingPlan.reduce((s, p) => s + p.soCau, 0), 2);
});
