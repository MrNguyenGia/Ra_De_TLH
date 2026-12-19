import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chunk,
  DailyQuotaError,
  formatGeminiErrorResponse,
  GeminiQueue,
  isDailyQuota,
  isQuotaError,
  isTransientOverloadError,
  parseRetryDelayMs,
} from './geminiQueue.ts';

test('parseRetryDelayMs & quota helpers parse Google 429 & PerDay payloads cleanly', () => {
  const errWithDetail = {
    status: 429,
    error: {
      code: 429,
      message: 'Quota exceeded for quota metric',
      status: 'RESOURCE_EXHAUSTED',
      details: [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '18.2s' }],
    },
  };
  assert.equal(isQuotaError(errWithDetail), true);
  assert.equal(isDailyQuota(errWithDetail), false);
  assert.equal(parseRetryDelayMs(errWithDetail), 18200);

  const errWithMsg = new Error('429 RESOURCE_EXHAUSTED. Please retry in 12.4s.');
  assert.equal(isQuotaError(errWithMsg), true);
  assert.equal(parseRetryDelayMs(errWithMsg), 12400);

  const dailyErr = {
    status: 429,
    message: 'Quota exceeded for metric: GenerateRequestsPerDayPerProjectPerModel',
  };
  assert.equal(isQuotaError(dailyErr), true);
  assert.equal(isDailyQuota(dailyErr), true);
});

test('GeminiQueue paces calls at maxPerMinute = 4 and waits cleanly without 429', async () => {
  let fakeNow = 100_000;
  const waits: Array<{ waitMs: number; reason: string }> = [];

  const queue = new GeminiQueue({
    maxPerMinute: 4,
    maxRetries: 4,
    onWait: (waitMs, reason) => waits.push({ waitMs, reason }),
    now: () => fakeNow,
    sleep: async (ms) => {
      fakeNow += ms;
    },
  });

  const results: number[] = [];
  for (let i = 1; i <= 6; i++) {
    const val = await queue.run(async () => {
      fakeNow += 200; // simulated call duration
      return i * 10;
    });
    results.push(val);
  }

  assert.deepEqual(results, [10, 20, 30, 40, 50, 60]);
  assert.equal(queue.callCount, 6);
  // 5th call triggers rate_limit wait because 4 calls already occurred within 60s
  assert.equal(waits.length, 1);
  assert.equal(waits[0].reason, 'rate_limit');
  assert.ok(waits[0].waitMs > 50_000);
});

test('GeminiQueue retries 429 with RetryInfo delay and resumes; DailyQuotaError stops immediately', async () => {
  let fakeNow = 1_000_000;
  const waits: Array<{ waitMs: number; reason: string }> = [];
  const queue = new GeminiQueue({
    maxPerMinute: 4,
    maxRetries: 4,
    onWait: (waitMs, reason) => waits.push({ waitMs, reason }),
    now: () => fakeNow,
    sleep: async (ms) => {
      fakeNow += ms;
    },
  });

  let attempts = 0;
  const recovered = await queue.run(async () => {
    attempts++;
    if (attempts === 1) {
      throw {
        status: 429,
        error: {
          code: 429,
          status: 'RESOURCE_EXHAUSTED',
          details: [{ retryDelay: '9s' }],
        },
      };
    }
    return 'ok';
  });

  assert.equal(recovered, 'ok');
  assert.equal(attempts, 2);
  assert.equal(waits.length, 1);
  assert.equal(waits[0].reason, '429');
  assert.equal(waits[0].waitMs, 10_000);

  // Now hit PerDay quota error
  await assert.rejects(
    queue.run(async () => {
      throw new Error('RESOURCE_EXHAUSTED: GenerateRequestsPerDayPerProjectPerModel');
    }),
    (err: unknown) => err instanceof DailyQuotaError,
  );
  assert.equal(queue.dayExhausted, true);

  const callsBeforeSecondRun = queue.callCount;
  await assert.rejects(
    queue.run(async () => 'should-not-run'),
    (err: unknown) => err instanceof DailyQuotaError,
  );
  assert.equal(queue.callCount, callsBeforeSecondRun);
});

test('GeminiQueue retries 503 UNAVAILABLE overload spikes and formatGeminiErrorResponse never leaks raw JSON', async () => {
  const raw503Err = new Error(
    '{"error":{"code":503,"message":"This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.","status":"UNAVAILABLE"}}',
  );
  assert.equal(isTransientOverloadError(raw503Err), true);
  assert.equal(isQuotaError(raw503Err), false);

  const formatted = formatGeminiErrorResponse(raw503Err);
  assert.equal(formatted.httpStatus, 503);
  assert.ok(!formatted.message.startsWith('{'));
  assert.ok(formatted.message.includes('503'));

  let fakeNow = 2_000_000;
  const waits: Array<{ waitMs: number; reason: string }> = [];
  const queue = new GeminiQueue({
    maxPerMinute: 4,
    maxRetries: 4,
    transientRetryDelayMs: 2_000,
    onWait: (waitMs, reason) => waits.push({ waitMs, reason }),
    now: () => fakeNow,
    sleep: async (ms) => {
      fakeNow += ms;
    },
  });

  let attempts = 0;
  const recovered = await queue.run(async () => {
    attempts++;
    if (attempts <= 2) {
      throw raw503Err;
    }
    return 'recovered-from-503';
  });

  assert.equal(recovered, 'recovered-from-503');
  assert.equal(attempts, 3);
  assert.equal(waits.length, 2);
  assert.equal(waits[0].reason, 'overload');
  assert.equal(waits[0].waitMs, 2_000);
  assert.equal(waits[1].waitMs, 4_000);
});

test('chunk splits 21 questions into 6 batches of <= 4 items', () => {
  const items = Array.from({ length: 21 }, (_, i) => i + 1);
  const batches = chunk(items, 4);
  assert.equal(batches.length, 6);
  assert.deepEqual(
    batches.map((b) => b.length),
    [4, 4, 4, 4, 4, 1],
  );
});
