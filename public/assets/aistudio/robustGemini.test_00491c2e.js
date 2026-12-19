const R = require('./robustGemini.js'); const assert = require('assert');
let n = 0; const T = async (name, f) => { await f(); n++; console.log('ok', name); };
(async () => {
  await T('splitText: văn bản ngắn = 1 phần', () => assert.deepStrictEqual(R.splitText('abc', {maxChars: 100}), ['abc']));
  await T('splitText: rỗng', () => assert.deepStrictEqual(R.splitText('  '), []));
  await T('splitText: mọi phần <= maxChars + overlap + 2', () => {
    const t = Array.from({length: 200}, (_, i) => (i % 25 === 0 ? 'Bài ' + (i / 25 + 1) + '. Tiêu đề\n\n' : '') + 'Đoạn số ' + i + ' ' + 'chữ '.repeat(60)).join('\n\n');
    const c = R.splitText(t, {maxChars: 3000, overlap: 200});
    assert(c.length > 5); c.forEach(x => assert(x.length <= 3000, 'len ' + x.length));
  });
  await T('splitText: không mất nội dung (mọi đoạn đều xuất hiện)', () => {
    const paras = Array.from({length: 60}, (_, i) => 'ĐOẠN' + i + ' ' + 'x'.repeat(400));
    const c = R.splitText(paras.join('\n\n'), {maxChars: 2500, overlap: 0}).join('\n\n');
    paras.forEach(p => assert(c.includes(p)));
  });
  await T('splitText: một đoạn khổng lồ không dấu câu vẫn bị cắt', () => {
    const c = R.splitText('a'.repeat(50000), {maxChars: 10000}); assert(c.length === 5); c.forEach(x => assert(x.length <= 10000));
  });
  await T('splitText: cắt tại tiêu đề Bài', () => {
    const t = ('Bài 1. A\n\n' + 'x '.repeat(1800) + '\n\nBài 2. B\n\n' + 'y '.repeat(1800));
    const c = R.splitText(t, {maxChars: 5000, overlap: 0}); assert(c.length === 2 && c[1].startsWith('Bài 2'));
  });
  await T('classifyError', () => {
    assert.strictEqual(R.classifyError(new Error('429 RESOURCE_EXHAUSTED')), 'RATE_LIMIT');
    assert.strictEqual(R.classifyError(new Error('Request timed out')), 'TIMEOUT');
    assert.strictEqual(R.classifyError(new Error('503 UNAVAILABLE')), 'SERVER');
    assert.strictEqual(R.classifyError(new Error('JSON sai')), 'OTHER');
  });
  await T('callWithRetry: timeout rồi thành công, attempt tăng', async () => {
    const seen = [];
    const r = await R.callWithRetry(async (a) => { seen.push(a); if (a < 2) await new Promise(r => setTimeout(r, 200)); return 'ok' + a; }, {timeoutMs: 50, retries: 2, baseDelayMs: 1});
    assert.strictEqual(r, 'ok2'); assert.deepStrictEqual(seen, [0, 1, 2]);
  });
  await T('callWithRetry: timeout liên tiếp -> ném lỗi kind=TIMEOUT', async () => {
    await assert.rejects(R.callWithRetry(() => new Promise(() => {}), {timeoutMs: 20, retries: 1, baseDelayMs: 1}), e => e.kind === 'TIMEOUT');
  });
  await T('callWithRetry: lỗi OTHER không thử lại', async () => {
    let c = 0; await assert.rejects(R.callWithRetry(async () => { c++; throw new Error('JSON sai'); }, {retries: 3, baseDelayMs: 1}));
    assert.strictEqual(c, 1);
  });
  await T('callWithRetry: 429 thử lại', async () => {
    let c = 0; const r = await R.callWithRetry(async () => { if (++c < 2) throw new Error('429 RESOURCE_EXHAUSTED'); return 'ok'; }, {retries: 2, baseDelayMs: 1});
    assert.strictEqual(r, 'ok'); assert.strictEqual(c, 2);
  });
  await T('runChunks: một phần hỏng không làm hỏng cả mẻ + tiến độ', async () => {
    const prog = [];
    const out = await R.runChunks(['a', 'b', 'c'], async (ch) => { if (ch === 'b') throw new Error('JSON sai'); return ch.toUpperCase(); }, {minIntervalMs: 0, retry: {retries: 0}, onProgress: p => prog.push(p.done)});
    assert.deepStrictEqual(out.results.filter(Boolean), ['A', 'C']); assert.strictEqual(out.failed.length, 1); assert.strictEqual(out.failed[0].index, 1);
    assert.strictEqual(prog[prog.length - 1], 3);
  });
  await T('runChunks: giãn cách tối thiểu', async () => {
    const t0 = Date.now(); await R.runChunks(['a', 'b', 'c'], async () => 1, {minIntervalMs: 60}); assert(Date.now() - t0 >= 110);
  });
  await T('mergeTopics bỏ trùng không phân biệt hoa/thường/dấu câu', () => {
    const m = R.mergeTopics([[{title: 'Lực ma sát.'}, 'Động năng'], [{title: 'lực ma sát'}, 'động  năng!', 'Thế năng']]);
    assert.strictEqual(m.length, 3);
  });
  console.log(n + ' tests passed');
})().catch(e => { console.error('FAIL', e); process.exit(1); });
