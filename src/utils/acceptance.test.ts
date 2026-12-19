import test from 'node:test';
import assert from 'node:assert/strict';
import type { CauHoi } from '../types/exam.ts';
import { DailyQuotaError, GeminiQueue, chunk } from './geminiQueue.ts';
import {
  chonCauCanKiemDinhAI,
  chuanHoaKetQuaNhomGiaiDocLap,
  tinhMaBamKiemDinh,
} from './verifyBatch.ts';
import {
  danhGiaChatLuongMotCau,
  danhGiaCongChatLuongDe,
  soSanhKiemDinhDocLap,
} from './qualityGate.ts';
import {
  DEFAULT_VERIFICATION_SETTINGS,
  loadVerificationSettings,
  saveVerificationSettings,
} from './qualityGateClient.ts';

function makeSample21Questions(): CauHoi[] {
  const letters = ['A', 'B', 'C', 'D'];
  const out: CauHoi[] = [];
  for (let i = 0; i < 21; i++) {
    const ansLetter = letters[i % 4];
    const idx = letters.indexOf(ansLetter);
    const val = 10 + i * 2;
    const opts = [
      `A. ${idx === 0 ? val : val + 3} m`,
      `B. ${idx === 1 ? val : val + 6} m`,
      `C. ${idx === 2 ? val : val + 9} m`,
      `D. ${idx === 3 ? val : val + 12} m`,
    ];
    out.push({
      id: `q_${i + 1}`,
      dang: 'nhieu_lua_chon',
      mucDo: 'Thông hiểu',
      noiDung: `Một vật chuyển động thẳng đều với quãng đường $s = ${val}\\text{ m}$ (câu ${i + 1}).`,
      phuongAn: opts,
      dapAn: ansLetter,
      loiGiai: `Tại t = 0, vật bắt đầu chuyển động. Quãng đường tính được là s = ${val} m.`,
      finalValue: val,
      finalUnit: 'm',
      hinh: null,
    });
  }
  return out;
}

test('NGHIỆM THU 1: Đề 21 câu với gói 5 RPM hoàn tất <= 6 lượt Gemini trong 1-3 phút, gặp 429 tự chờ và không đánh đỏ', async () => {
  const questions = makeSample21Questions();
  const batches = chunk(chonCauCanKiemDinhAI(questions), 4);
  assert.equal(batches.length, 6);

  let fakeNow = 0;
  const waitEvents: Array<{ waitMs: number; reason: string }> = [];
  const queue = new GeminiQueue({
    maxPerMinute: 5 - 1, // 4 lượt/phút cho gói 5 RPM
    onWait: (waitMs, reason) => waitEvents.push({ waitMs, reason }),
    now: () => fakeNow,
    sleep: async (ms) => {
      fakeNow += ms;
    },
  });

  let callSeq = 0;
  const verifiedQuestions = [...questions];

  for (const batch of batches) {
    try {
      const batchResult = await queue.run(async () => {
        callSeq++;
        // Giả lập lượt gọi thứ 2 gặp 429 retryDelay = 12s từ API
        if (callSeq === 2) {
          throw {
            status: 429,
            error: {
              code: 429,
              message: 'Resource exhausted, retry in 12s',
              details: [{ retryDelay: '12s' }],
            },
          };
        }
        return batch.map((q) => ({
          id: q.id,
          dapAn: q.dapAn,
          hasNumericValue: true,
          finalValue: q.finalValue,
          finalUnit: q.finalUnit,
          conclusion: `Đáp án ${q.dapAn}.`,
          duKienHopLe: true,
          lyDoThieuHoacMauThuan: '',
        }));
      });

      const resMap = chuanHoaKetQuaNhomGiaiDocLap(batchResult, batch);
      for (const q of batch) {
        const res = resMap.get(q.id)!;
        const cmp = soSanhKiemDinhDocLap(q, res);
        const idx = verifiedQuestions.findIndex((item) => item.id === q.id);
        verifiedQuestions[idx] = {
          ...q,
          kiemDinh: {
            trangThai: cmp.trangThai,
            dapAnKiemDinh: res.dapAn,
            loiGiaiKiemDinh: res.conclusion,
            finalValue: res.finalValue,
            finalUnit: res.finalUnit,
            conclusion: res.conclusion,
            lyDo: cmp.lyDo,
            hash: tinhMaBamKiemDinh(q),
            thoiGian: new Date().toISOString(),
          },
        };
      }
    } catch {
      assert.fail('429 có retryDelay phải được chờ và thử lại thành công, không văng lỗi');
    }
  }

  // Số lượt gọi thành công đúng = 6 (ceil(21/4) = 6) + 1 retry sau 429
  assert.equal(batches.length, 6);
  // Tổng thời gian ảo nằm gọn trong 1–3 phút (60_000 ms .. 180_000 ms)
  assert.ok(fakeNow >= 60_000 && fakeNow <= 180_000, `Thời gian phải trong 1-3 phút, thực tế ${fakeNow}ms`);
  // Có ghi nhận cả wait do 429 và rate_limit để UI hiện "Đang chờ X giây..."
  assert.ok(waitEvents.some((w) => w.reason === '429' && w.waitMs === 13_000));
  assert.ok(waitEvents.some((w) => w.reason === 'rate_limit'));

  const report = danhGiaCongChatLuongDe(verifiedQuestions);
  assert.equal(report.soDo, 0);
  assert.equal(report.soXanh, 21);
  assert.equal(report.datChuanXuat, true);
});

test('NGHIỆM THU 2: Hết hạn mức NGÀY (PerDay) dừng ngay, các câu còn lại Vàng "Chưa kiểm định", không báo đỏ', async () => {
  const questions = makeSample21Questions().slice(0, 8);
  const batches = chunk(chonCauCanKiemDinhAI(questions), 4);
  const queue = new GeminiQueue({ maxPerMinute: 4 });

  let dailyExhausted = false;
  const working = [...questions];
  let actualCalls = 0;

  for (let bIdx = 0; bIdx < batches.length; bIdx++) {
    if (dailyExhausted) break;
    const batch = batches[bIdx];
    try {
      const resArr = await queue.run(async () => {
        actualCalls++;
        if (bIdx === 1) {
          throw {
            status: 429,
            error: {
              code: 429,
              message: 'GenerateRequestsPerDayPerProjectPerModel exceeded',
              details: [{ '@type': 'type.googleapis.com/google.rpc.QuotaFailure', quotaId: 'PerDay' }],
            },
          };
        }
        return batch.map((q) => ({
          id: q.id,
          dapAn: q.dapAn,
          hasNumericValue: true,
          finalValue: q.finalValue,
          finalUnit: q.finalUnit,
          conclusion: `Đáp án ${q.dapAn}.`,
          duKienHopLe: true,
          lyDoThieuHoacMauThuan: '',
        }));
      });
      const resMap = chuanHoaKetQuaNhomGiaiDocLap(resArr, batch);
      for (const q of batch) {
        const res = resMap.get(q.id)!;
        const idx = working.findIndex((w) => w.id === q.id);
        working[idx] = {
          ...q,
          kiemDinh: {
            trangThai: 'khop',
            dapAnKiemDinh: res.dapAn,
            loiGiaiKiemDinh: res.conclusion,
            finalValue: res.finalValue,
            finalUnit: res.finalUnit,
            conclusion: res.conclusion,
            hash: tinhMaBamKiemDinh(q),
            thoiGian: new Date().toISOString(),
          },
        };
      }
    } catch (err) {
      assert.ok(err instanceof DailyQuotaError);
      dailyExhausted = true;
      for (const rem of batches.slice(bIdx).flat()) {
        const idx = working.findIndex((w) => w.id === rem.id);
        working[idx] = {
          ...rem,
          kiemDinh: {
            trangThai: 'chua_kiem_dinh',
            dapAnKiemDinh: '',
            loiGiaiKiemDinh: '',
            lyDo: 'Đã hết hạn mức trong ngày',
            hash: tinhMaBamKiemDinh(rem),
            thoiGian: new Date().toISOString(),
          },
        };
      }
    }
  }

  assert.equal(dailyExhausted, true);
  assert.equal(actualCalls, 2);
  // Gọi tiếp trên queue sẽ throw DailyQuotaError ngay lập tức (0 call thừa)
  await assert.rejects(() => queue.run(async () => 'should-not-run'), DailyQuotaError);
  assert.equal(queue.callCount, 2);

  const report = danhGiaCongChatLuongDe(working);
  assert.equal(report.soDo, 0);
  assert.equal(report.soXanh, 4);
  assert.equal(report.soVang, 4);
  assert.equal(report.soChuaKiemDinh, 4);
  assert.equal(report.chiTiet[4].nhanTrangThai, 'chua_kiem_dinh');
  // Các câu chưa kiểm định phải được chọn lại khi bấm "Kiểm định lại các câu chưa kiểm định"
  assert.equal(chonCauCanKiemDinhAI(working, { onlyUnverified: true }).length, 4);
});

test('NGHIỆM THU 3: Lời giải có "Tại t = 0..." và nghiệm t = 8 không bị báo lỗi "không thỏa phương trình"', () => {
  const cauHoi: CauHoi = {
    id: 'q_t0_t8',
    dang: 'tra_loi_ngan',
    mucDo: 'Vận dụng',
    noiDung: 'Một chất điểm chuyển động với vận tốc ban đầu $v_0 = 4\\text{ m/s}$, gia tốc $a = 2\\text{ m/s}^2$. Tìm thời điểm $t$ để vật đi được $96\\text{ m}$.',
    phuongAn: [],
    dapAn: '8 s',
    loiGiai: 'Tại t = 0, vật xuất phát tại gốc tọa độ. Thay số vào $4t + t^2 = 96$, giải ra nghiệm dương t = 8 s.',
    equations: ['4*t + t^2 = 96'],
    roots: [{ variable: 't', value: 8 }],
    finalValue: 8,
    finalUnit: 's',
    hinh: null,
  };

  const localOnly = danhGiaChatLuongMotCau(cauHoi, 0);
  assert.notEqual(localOnly.trangThai, 'do');
  assert.equal(localOnly.loi.length, 0);
  assert.equal(localOnly.daKiemTraMathJS, true);

  const verifiedRes = danhGiaChatLuongMotCau(
    {
      ...cauHoi,
      kiemDinh: {
        trangThai: 'khop',
        dapAnKiemDinh: '8 s',
        loiGiaiKiemDinh: 't = 8 s.',
        finalValue: 8,
        finalUnit: 's',
        hash: tinhMaBamKiemDinh(cauHoi),
        thoiGian: new Date().toISOString(),
      },
    },
    0,
  );
  assert.equal(verifiedRes.trangThai, 'xanh');
  assert.equal(verifiedRes.loi.length, 0);
  assert.equal(verifiedRes.daKiemTraMathJS, true);
  assert.ok(!verifiedRes.loi.some((m) => m.includes('không thỏa phương trình')));
});

test('NGHIỆM THU 4: Đáp án soạn 10 và kiểm định ra 100 báo Vàng "Nghi ngờ" nêu cả 10 và 100, không báo Đỏ', () => {
  const cauHoi: CauHoi = {
    id: 'q_10_vs_100',
    dang: 'tra_loi_ngan',
    mucDo: 'Thông hiểu',
    noiDung: 'Tính công suất tiêu thụ $P$ của một thiết bị điện.',
    phuongAn: [],
    dapAn: '10 W',
    loiGiai: 'Áp dụng công thức tính được công suất bằng 10 W.',
    finalValue: 10,
    finalUnit: 'W',
    hinh: null,
  };

  const cmp = soSanhKiemDinhDocLap(cauHoi, {
    dapAn: '100 W',
    finalValue: 100,
    finalUnit: 'W',
    conclusion: 'Tính được P = 100 W.',
    duKienHopLe: true,
    lyDoThieuHoacMauThuan: '',
  });

  assert.equal(cmp.trangThai, 'nghi_ngo');
  assert.ok((cmp.lyDo || '').includes('10'));
  assert.ok((cmp.lyDo || '').includes('100'));

  const suspectQuestion: CauHoi = {
    ...cauHoi,
    kiemDinh: {
      trangThai: cmp.trangThai,
      dapAnKiemDinh: '100 W',
      loiGiaiKiemDinh: 'Tính được P = 100 W.',
      finalValue: 100,
      finalUnit: 'W',
      conclusion: 'Tính được P = 100 W.',
      lyDo: cmp.lyDo,
      hash: tinhMaBamKiemDinh(cauHoi),
      thoiGian: new Date().toISOString(),
    },
  };

  const evalSuspect = danhGiaChatLuongMotCau(suspectQuestion, 0);
  assert.equal(evalSuspect.trangThai, 'vang');
  assert.equal(evalSuspect.nhanTrangThai, 'nghi_ngo');
  assert.equal(evalSuspect.giaTriGoc, '10 W');
  assert.equal(evalSuspect.giaTriDocLap, '100 W');

  // Nút "Giữ nguyên" chuyển sang xanh và không tự đánh đỏ
  const keptQuestion: CauHoi = {
    ...suspectQuestion,
    kiemDinh: {
      ...suspectQuestion.kiemDinh!,
      trangThai: 'khop',
      giuNguyenBoiGiaoVien: true,
    },
  };
  const evalKept = danhGiaChatLuongMotCau(keptQuestion, 0);
  assert.equal(evalKept.trangThai, 'xanh');
});

test('NGHIỆM THU 5: Bấm kiểm định lần 2 trên đề đã kiểm định không gọi lại Gemini (0 lượt gọi)', () => {
  const verifiedQuestions = makeSample21Questions().map((q) => ({
    ...q,
    kiemDinh: {
      trangThai: 'khop' as const,
      dapAnKiemDinh: q.dapAn,
      loiGiaiKiemDinh: `Đáp án ${q.dapAn}.`,
      finalValue: q.finalValue,
      finalUnit: q.finalUnit,
      hash: tinhMaBamKiemDinh(q),
      thoiGian: new Date().toISOString(),
    },
  }));

  const needAiCall = chonCauCanKiemDinhAI(verifiedQuestions);
  assert.equal(needAiCall.length, 0);

  // Sửa nội dung 1 câu -> chỉ đúng câu đó mất cache và cần kiểm định lại
  const edited = verifiedQuestions.map((q, idx) =>
    idx === 5 ? { ...q, noiDung: `${q.noiDung} (đã sửa)` } : q,
  );
  const needAiAfterEdit = chonCauCanKiemDinhAI(edited);
  assert.equal(needAiAfterEdit.length, 1);
  assert.equal(needAiAfterEdit[0].id, 'q_6');
});

test('NGHIỆM THU 6: Đổi cài đặt hạn mức lên 15 lượt/phút thì queue chạy 14 lượt/phút không bị kẹt ở mốc 5 RPM', async () => {
  const store = new Map<string, string>();
  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  (globalThis as { localStorage?: Storage }).localStorage = {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (k: string) => store.get(k) ?? null,
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    removeItem: (k: string) => {
      store.delete(k);
    },
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };

  try {
    saveVerificationSettings({
      ...DEFAULT_VERIFICATION_SETTINGS,
      rateLimitPerMinute: 15,
    });
    const loaded = loadVerificationSettings();
    assert.equal(loaded.rateLimitPerMinute, 15);

    let fakeNow = 0;
    const waits: number[] = [];
    const queue = new GeminiQueue({
      maxPerMinute: Math.max(1, loaded.rateLimitPerMinute - 1), // 14 lượt/phút
      onWait: (ms) => waits.push(ms),
      now: () => fakeNow,
      sleep: async (ms) => {
        fakeNow += ms;
      },
    });

    // Chạy 10 lượt liên tiếp trong cùng 1 phút -> KHÔNG phải chờ dù vượt quá mốc 5 RPM
    for (let i = 0; i < 10; i++) {
      await queue.run(async () => i);
    }
    assert.equal(waits.length, 0);
    assert.equal(fakeNow, 0);
  } finally {
    if (prevStorage === undefined) {
      delete (globalThis as { localStorage?: Storage }).localStorage;
    } else {
      (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    }
  }
});
