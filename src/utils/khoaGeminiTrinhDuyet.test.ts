import test from 'node:test';
import assert from 'node:assert/strict';
import { caiFetchCoKhoaGemini, docKhoaDaLuu, KHOA_LUU_TRU, luuKhoa, xoaKhoa } from './khoaGeminiTrinhDuyet.ts';

const KHOA = 'AIzaSyAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

function khoGia(truoc: Record<string, string> = {}) {
  const m = new Map(Object.entries(truoc));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
}

test('luuKhoa / docKhoaDaLuu / xoaKhoa: lưu đúng dạng, từ chối sai dạng, xóa sạch', () => {
  const k = khoGia();
  assert.equal(luuKhoa('ngan', k), false);
  assert.equal(docKhoaDaLuu(k), null);
  assert.equal(luuKhoa(`  "${KHOA}"\n`, k), true);
  assert.equal(k.m.get(KHOA_LUU_TRU), KHOA);
  assert.equal(docKhoaDaLuu(k), KHOA);
  xoaKhoa(k);
  assert.equal(k.m.has(KHOA_LUU_TRU), false);
  assert.equal(docKhoaDaLuu(k), null);
});

test('docKhoaDaLuu: bỏ qua giá trị hỏng trong localStorage', () => {
  assert.equal(docKhoaDaLuu(khoGia({ [KHOA_LUU_TRU]: 'xx' })), null);
});

function moiTruong(tra: (url: string, init: RequestInit) => Response) {
  const goi: Array<{ url: string; headers: Headers }> = [];
  const moi = {
    location: { href: 'https://ra.example/' },
    fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      goi.push({ url, headers: new Headers(init?.headers) });
      return tra(url, init ?? {});
    }) as typeof fetch,
  };
  return { moi, goi };
}

test('caiFetchCoKhoaGemini: gắn header x-gemini-key cho /api cùng nguồn, không gắn cho nơi khác', async () => {
  const { moi, goi } = moiTruong(() => new Response('{}', { headers: { 'content-type': 'application/json' } }));
  const go = caiFetchCoKhoaGemini(() => KHOA, moi);
  await moi.fetch('/api/generate-questions', { method: 'POST' });
  await moi.fetch('https://khac.example/api/x');
  await moi.fetch('/tikzjax/x.js');
  assert.equal(goi[0].headers.get('x-gemini-key'), KHOA);
  assert.equal(goi[1].headers.get('x-gemini-key'), null);
  assert.equal(goi[2].headers.get('x-gemini-key'), null);
  go();
});

test('caiFetchCoKhoaGemini: chưa có khóa thì không gắn; header có sẵn được giữ; cài hai lần không chồng', async () => {
  const { moi, goi } = moiTruong(() => new Response('{}', { headers: { 'content-type': 'application/json' } }));
  let khoa: string | null = null;
  caiFetchCoKhoaGemini(() => khoa, moi);
  const bao = moi.fetch;
  caiFetchCoKhoaGemini(() => khoa, moi);
  assert.equal(moi.fetch, bao);
  await moi.fetch('/api/a');
  assert.equal(goi[0].headers.get('x-gemini-key'), null);
  khoa = KHOA;
  await moi.fetch('/api/a', { headers: { 'x-gemini-key': 'KHOA_THU' } });
  assert.equal(goi[1].headers.get('x-gemini-key'), 'KHOA_THU');
  await moi.fetch('/api/a');
  assert.equal(goi[2].headers.get('x-gemini-key'), KHOA);
});

test('caiFetchCoKhoaGemini: lỗi "API key not valid" của Google -> lời nhắn tiếng Việt, các lỗi khác giữ nguyên', async () => {
  const { moi } = moiTruong((url) =>
    url.endsWith('/sai')
      ? new Response(JSON.stringify({ error: '{"error":{"code":400,"message":"API key not valid. Please pass a valid API key."}}' }), { status: 500, headers: { 'content-type': 'application/json' } })
      : new Response(JSON.stringify({ error: 'Hết hạn mức', code: 'x' }), { status: 429, headers: { 'content-type': 'application/json' } }),
  );
  caiFetchCoKhoaGemini(() => KHOA, moi);
  const r = await moi.fetch('/api/sai');
  assert.equal(r.status, 500);
  const j = (await r.json()) as { code: string; error: string };
  assert.equal(j.code, 'khoa_gemini_sai');
  assert.match(j.error, /Khóa Gemini/);
  const r2 = await moi.fetch('/api/khac');
  assert.equal(r2.status, 429);
  assert.equal(((await r2.json()) as { error: string }).error, 'Hết hạn mức');
});
