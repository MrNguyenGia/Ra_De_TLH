import test from 'node:test';
import assert from 'node:assert/strict';
import { caiFetchCoToken } from './authFetch.ts';

function gia() {
  const goi: { url: string; auth: string | null; body?: unknown }[] = [];
  const moi = {
    location: { href: 'https://ra-de.vercel.app/trang' },
    fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      goi.push({ url, auth: new Headers(init?.headers).get('Authorization'), body: init?.body });
      return new Response('{}');
    }) as typeof fetch,
  };
  return { goi, moi };
}

test('gắn Bearer cho /api/ cùng tên miền, giữ nguyên body và header khác', async () => {
  const { goi, moi } = gia();
  const goc = moi.fetch;
  const go = caiFetchCoToken(async () => 'tok1', moi);
  await moi.fetch('/api/generate-questions', { method: 'POST', body: '{"a":1}', headers: { 'Content-Type': 'application/json' } });
  assert.equal(goi[0].auth, 'Bearer tok1');
  assert.equal(goi[0].body, '{"a":1}');
  await moi.fetch(new URL('https://ra-de.vercel.app/api/x'));
  assert.equal(goi[1].auth, 'Bearer tok1');
  go();
  assert.equal(moi.fetch, goc, 'gỡ ra trả lại fetch gốc');
});

test('không gắn cho đường dẫn mở, tên miền khác, hoặc không phải /api/', async () => {
  const { goi, moi } = gia();
  caiFetchCoToken(async () => 'tok1', moi);
  await moi.fetch('/api/queue-status');
  await moi.fetch('/api/health');
  await moi.fetch('https://khac.example.com/api/x');
  await moi.fetch('/tikzjax/core.js');
  await moi.fetch('/apix/y');
  assert.deepEqual(goi.map((g) => g.auth), [null, null, null, null, null]);
});

test('không ghi đè Authorization có sẵn; chưa đăng nhập thì gửi không token; lỗi lấy token vẫn gọi tiếp', async () => {
  const { goi, moi } = gia();
  caiFetchCoToken(async () => 'tok1', moi);
  await moi.fetch('/api/a', { headers: { Authorization: 'Bearer cua-toi' } });
  assert.equal(goi[0].auth, 'Bearer cua-toi');
  const g2 = gia();
  caiFetchCoToken(async () => null, g2.moi);
  await g2.moi.fetch('/api/a');
  assert.equal(g2.goi[0].auth, null);
  const g3 = gia();
  caiFetchCoToken(async () => { throw new Error('mạng'); }, g3.moi);
  await g3.moi.fetch('/api/a');
  assert.equal(g3.goi.length, 1);
});
