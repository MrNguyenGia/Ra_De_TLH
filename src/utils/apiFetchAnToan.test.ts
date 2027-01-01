import test from 'node:test';
import assert from 'node:assert/strict';
import { caiFetchAnToan, dichLoiKhongPhaiJson } from './apiFetchAnToan.ts';

function moi(tra: () => Response) {
  const o = { fetch: (async () => tra()) as typeof fetch, location: { href: 'https://radethi.vercel.app/' } };
  return o;
}

test('dichLoiKhongPhaiJson: nhận ra hết giờ, quá lớn, lỗi máy chủ', () => {
  assert.equal(dichLoiKhongPhaiJson(504, 'An error occurred with your deployment\n\nFUNCTION_INVOCATION_TIMEOUT').code, 'het_gio_may_chu');
  assert.equal(dichLoiKhongPhaiJson(413, 'Request Entity Too Large').code, 'qua_lon');
  assert.equal(dichLoiKhongPhaiJson(500, 'A server error has occurred\n\nFUNCTION_INVOCATION_FAILED').code, 'may_chu_loi');
  assert.equal(dichLoiKhongPhaiJson(404, 'The page could not be found').code, 'khong_thay');
});

test('caiFetchAnToan: trang lỗi chữ thường của /api -> JSON cùng mã trạng thái; JSON và thành công giữ nguyên', async () => {
  const o = moi(() => new Response('An error occurred with your deployment\n\nFUNCTION_INVOCATION_TIMEOUT', { status: 504, headers: { 'content-type': 'text/plain' } }));
  caiFetchAnToan(o);
  const r = await o.fetch('/api/generate-questions', { method: 'POST' });
  assert.equal(r.status, 504);
  const j = await r.json() as { error: string; code: string };
  assert.equal(j.code, 'het_gio_may_chu');
  assert.ok(j.error.length > 20);

  const o2 = moi(() => new Response('{"error":"x"}', { status: 400, headers: { 'content-type': 'application/json' } }));
  caiFetchAnToan(o2);
  const r2 = await o2.fetch('/api/x');
  assert.equal((await r2.json() as { error: string }).error, 'x');

  const o3 = moi(() => new Response('hello', { status: 200, headers: { 'content-type': 'text/plain' } }));
  caiFetchAnToan(o3);
  assert.equal(await (await o3.fetch('/api/y')).text(), 'hello');

  const o4 = moi(() => new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain' } }));
  caiFetchAnToan(o4);
  assert.equal(await (await o4.fetch('https://khac.example.com/api/y')).text(), 'Not found');
  assert.equal(await (await o4.fetch('/trang-khac')).text(), 'Not found');
});

test('caiFetchAnToan: cài chồng không bọc hai lần; gỡ được', async () => {
  const o = moi(() => new Response('oops', { status: 500, headers: { 'content-type': 'text/plain' } }));
  const goc = o.fetch;
  const go = caiFetchAnToan(o);
  const sauLan1 = o.fetch;
  caiFetchAnToan(o);
  assert.equal(o.fetch, sauLan1);
  go();
  assert.equal(o.fetch, goc);
});

test('caiFetchAnToan: chạy an toàn khi fetch chỉ có getter (own configurable, prototype, non-configurable)', async () => {
  // 1. Own getter-only, configurable: true
  const goc1 = (async () => new Response('FUNCTION_INVOCATION_TIMEOUT', { status: 504, headers: { 'content-type': 'text/plain' } })) as typeof fetch;
  const o1 = { location: { href: 'https://radethi.vercel.app/' } } as { fetch: typeof fetch; location: { href: string } };
  Object.defineProperty(o1, 'fetch', { get: () => goc1, configurable: true, enumerable: true });
  const go1 = caiFetchAnToan(o1);
  const r1 = await o1.fetch('/api/generate-questions', { method: 'POST' });
  assert.equal(r1.status, 504);
  assert.equal((await r1.json() as { code: string }).code, 'het_gio_may_chu');
  go1();
  assert.equal(o1.fetch, goc1);
  assert.equal(typeof Object.getOwnPropertyDescriptor(o1, 'fetch')?.get, 'function');

  // 2. Prototype getter-only
  const goc2 = (async () => new Response('oops', { status: 500, headers: { 'content-type': 'text/plain' } })) as typeof fetch;
  const proto = {};
  Object.defineProperty(proto, 'fetch', { get: () => goc2, configurable: true });
  const o2 = Object.create(proto) as { fetch: typeof fetch; location: { href: string } };
  o2.location = { href: 'https://radethi.vercel.app/' };
  const go2 = caiFetchAnToan(o2);
  const r2 = await o2.fetch('/api/x');
  assert.equal(r2.status, 500);
  assert.equal((await r2.json() as { code: string }).code, 'may_chu_loi');
  go2();
  assert.equal(Object.prototype.hasOwnProperty.call(o2, 'fetch'), false);
  assert.equal(o2.fetch, goc2);

  // 3. Own getter-only, configurable: false -> không ném lỗi, giữ nguyên fetch gốc
  const goc3 = (async () => new Response('ok', { status: 200 })) as typeof fetch;
  const o3 = { location: { href: 'https://radethi.vercel.app/' } } as { fetch: typeof fetch; location: { href: string } };
  Object.defineProperty(o3, 'fetch', { get: () => goc3, configurable: false, enumerable: true });
  const go3 = caiFetchAnToan(o3);
  assert.equal(o3.fetch, goc3);
  assert.equal(await (await o3.fetch('/api/ok')).text(), 'ok');
  go3();
});
