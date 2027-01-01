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
