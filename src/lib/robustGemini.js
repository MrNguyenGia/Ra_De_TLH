/* robustGemini.js – chống Timeout/429 khi gọi Gemini với tài liệu lớn.
   Chạy được cả trong trình duyệt (window.RobustGemini) lẫn Node (require). */
(function (root) {
  'use strict';

  // ---- 1. Ước lượng kích thước ----
  function estimateTokens(text) { return Math.ceil(String(text || '').length / 3); } // tiếng Việt ~3 ký tự/token

  // ---- 2. Cắt tài liệu thành các phần nhỏ, ưu tiên cắt tại tiêu đề / đoạn trống ----
  var HEAD_RE = /^\s*(chương|bài|chủ đề|phần|mục|câu|lesson|chapter)\s*[\dIVXivx]*[\s.:\-–]/i;
  function splitText(text, opt) {
    opt = opt || {};
    var maxChars = opt.maxChars || 12000, overlap = opt.overlap == null ? 300 : opt.overlap;
    text = String(text || '').replace(/\r\n?/g, '\n').trim();
    if (!text) return [];
    if (text.length <= maxChars) return [text];
    // tách thành đoạn; đoạn quá dài thì cắt cứng theo câu
    var paras = [];
    text.split(/\n{2,}/).forEach(function (p) {
      if (p.length <= maxChars) { paras.push(p); return; }
      var s = p.split(/(?<=[.!?;])\s+/), cur = '';
      s.forEach(function (x) {
        while (x.length > maxChars) { if (cur) { paras.push(cur); cur = ''; } paras.push(x.slice(0, maxChars)); x = x.slice(maxChars); }
        if (cur && (cur + ' ' + x).length > maxChars) { paras.push(cur); cur = x; } else cur = cur ? cur + ' ' + x : x;
      });
      if (cur) paras.push(cur);
    });
    var chunks = [], cur = '';
    paras.forEach(function (p) {
      var startsHead = HEAD_RE.test(p);
      var tooBig = (cur + '\n\n' + p).length > maxChars;
      // gặp tiêu đề mới khi phần hiện tại đã đủ dày (>60%) thì cắt tại đây
      if (cur && (tooBig || (startsHead && cur.length > maxChars * 0.6))) {
        chunks.push(cur);
        var tail = overlap > 0 && !startsHead && overlap + 2 + p.length <= maxChars ? cur.slice(-overlap) : '';
        cur = tail ? tail + '\n\n' + p : p;
      } else cur = cur ? cur + '\n\n' + p : p;
    });
    if (cur.trim()) chunks.push(cur);
    return chunks;
  }

  // ---- 3. Phân loại lỗi ----
  function classifyError(e) {
    var m = String((e && (e.message || e.error || e)) || '') + ' ' + String((e && e.status) || '') + ' ' + String((e && e.code) || '');
    if (e && e.name === 'TimeoutError') return 'TIMEOUT';
    if (/429|RESOURCE_EXHAUSTED|quota|rate/i.test(m)) return 'RATE_LIMIT';
    if (/timeout|timed out|DEADLINE_EXCEEDED|504|524|ETIMEDOUT/i.test(m)) return 'TIMEOUT';
    if (/\b(500|502|503)\b|UNAVAILABLE|overloaded|ECONNRESET|network|fetch failed|Failed to fetch/i.test(m)) return 'SERVER';
    if (e && e.name === 'AbortError') return 'ABORT';
    return 'OTHER';
  }
  function timeoutError(ms) { var e = new Error('Timeout sau ' + ms + ' ms'); e.name = 'TimeoutError'; return e; }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  // ---- 4. Gọi có hạn giờ + thử lại thông minh ----
  // fn(attempt, signal): attempt = 0,1,2…; nên dùng attempt để GIẢM tải (ít ký tự hơn, thinkingBudget thấp hơn).
  async function callWithRetry(fn, opt) {
    opt = opt || {};
    var timeoutMs = opt.timeoutMs || 90000, retries = opt.retries == null ? 2 : opt.retries, base = opt.baseDelayMs || 4000;
    var last;
    for (var attempt = 0; attempt <= retries; attempt++) {
      var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : { signal: undefined, abort: function () {} };
      var timer;
      try {
        var res = await Promise.race([
          fn(attempt, ctrl.signal),
          new Promise(function (_, rej) { timer = setTimeout(function () { ctrl.abort(); rej(timeoutError(timeoutMs)); }, timeoutMs); })
        ]);
        clearTimeout(timer);
        return res;
      } catch (e) {
        clearTimeout(timer);
        last = e;
        var kind = classifyError(e);
        e.kind = kind;
        if (kind === 'OTHER' || kind === 'ABORT' || attempt === retries) break;
        // 429: chờ lâu hơn (cửa sổ 1 phút); lỗi khác: lùi dần
        var wait = kind === 'RATE_LIMIT' ? Math.max(base * 3, e.retryAfterMs || 0) * (attempt + 1) : base * Math.pow(2, attempt);
        if (opt.onRetry) opt.onRetry({ attempt: attempt + 1, kind: kind, waitMs: wait, error: e });
        await sleep(wait);
      }
    }
    if (last && !last.kind) last.kind = classifyError(last);
    throw last;
  }

  // ---- 5. Chạy lần lượt từng phần, giãn cách theo RPM, lỗi một phần không làm hỏng cả mẻ ----
  async function runChunks(chunks, worker, opt) {
    opt = opt || {};
    var minGap = opt.minIntervalMs == null ? 12500 : opt.minIntervalMs; // 5 RPM => >= 12 giây/yêu cầu
    var results = new Array(chunks.length), failed = [], lastStart = 0;
    for (var i = 0; i < chunks.length; i++) {
      if (opt.signal && opt.signal.aborted) break;
      var wait = lastStart + minGap - Date.now();
      if (i > 0 && wait > 0) await sleep(wait);
      lastStart = Date.now();
      if (opt.onProgress) opt.onProgress({ done: i, total: chunks.length, failed: failed.length });
      try {
        results[i] = await callWithRetry(function (attempt, signal) { return worker(chunks[i], i, attempt, signal); }, opt.retry);
      } catch (e) { failed.push({ index: i, kind: e.kind || classifyError(e), message: String(e.message || e) }); }
    }
    if (opt.onProgress) opt.onProgress({ done: chunks.length, total: chunks.length, failed: failed.length });
    return { results: results, failed: failed };
  }

  // ---- 6. Gộp danh sách chủ đề từ nhiều phần, bỏ trùng ----
  function norm(s) { return String(s || '').toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); }
  function mergeTopics(lists) {
    var seen = {}, out = [];
    [].concat.apply([], lists.filter(Boolean)).forEach(function (t) {
      var k = norm(typeof t === 'string' ? t : t.title || t.name);
      if (k && !seen[k]) { seen[k] = 1; out.push(t); }
    });
    return out;
  }

  var api = { estimateTokens: estimateTokens, splitText: splitText, classifyError: classifyError, callWithRetry: callWithRetry, runChunks: runChunks, mergeTopics: mergeTopics };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.RobustGemini = api;
})(typeof window !== 'undefined' ? window : globalThis);
