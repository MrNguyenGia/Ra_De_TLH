import test from 'node:test';
import assert from 'node:assert/strict';
import { SignJWT, generateKeyPair, createLocalJWKSet, exportJWK } from 'jose';
import {
  docCauHinhDangNhap,
  layBearer,
  taoMiddlewareDangNhap,
  xacThucIdToken,
  type CauHinhDangNhap,
} from './firebaseIdToken.ts';

const PID = 'ra-de-thay-nguyen';
const cfg = (o: Partial<CauHinhDangNhap> = {}): CauHinhDangNhap => ({ batBuoc: true, projectId: PID, emailChoPhep: [], jwksUrl: 'x', ...o });

async function dungKhoa() {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
  const khac = await generateKeyPair('RS256');
  return { privateKey, khac: khac.privateKey, boKhoa: createLocalJWKSet({ keys: [jwk] }) };
}
async function kyToken(key: CryptoKey, o: { iss?: string; aud?: string; sub?: string; exp?: string | number; email?: string; verified?: boolean; kid?: string } = {}) {
  const j = new SignJWT({ ...(o.email ? { email: o.email, email_verified: o.verified ?? true } : {}) })
    .setProtectedHeader({ alg: 'RS256', kid: o.kid ?? 'k1' })
    .setIssuedAt()
    .setIssuer(o.iss ?? `https://securetoken.google.com/${PID}`)
    .setAudience(o.aud ?? PID)
    .setExpirationTime(o.exp ?? '1h');
  if (o.sub !== '') j.setSubject(o.sub ?? 'uid-1');
  return j.sign(key);
}

test('docCauHinhDangNhap: đọc biến môi trường, danh sách email chuẩn hóa', () => {
  assert.equal(docCauHinhDangNhap({}).batBuoc, false);
  const c = docCauHinhDangNhap({ REQUIRE_LOGIN: '1', VITE_FIREBASE_PROJECT_ID: 'p1', ALLOWED_EMAILS: ' A@Gmail.com, b@gmail.com;  c@x.vn ' });
  assert.equal(c.batBuoc, true);
  assert.equal(c.projectId, 'p1');
  assert.deepEqual(c.emailChoPhep, ['a@gmail.com', 'b@gmail.com', 'c@x.vn']);
  assert.equal(docCauHinhDangNhap({ REQUIRE_LOGIN: 'true', FIREBASE_PROJECT_ID: 'p2', VITE_FIREBASE_PROJECT_ID: 'p1' }).projectId, 'p2');
  assert.equal(docCauHinhDangNhap({ REQUIRE_LOGIN: '0' }).batBuoc, false);
});

test('layBearer', () => {
  assert.equal(layBearer('Bearer abc.def.ghi'), 'abc.def.ghi');
  assert.equal(layBearer('bearer abc.def.ghi'), 'abc.def.ghi');
  assert.equal(layBearer('Basic abc'), null);
  assert.equal(layBearer(undefined), null);
  assert.equal(layBearer('Bearer '), null);
});

test('token hợp lệ được chấp nhận; trả uid và email chữ thường', async () => {
  const { privateKey, boKhoa } = await dungKhoa();
  const t = await kyToken(privateKey, { email: 'Thay.Nguyen@Gmail.com' });
  const kq = await xacThucIdToken(t, cfg(), boKhoa);
  assert.deepEqual(kq, { ok: true, uid: 'uid-1', email: 'thay.nguyen@gmail.com' });
});

test('từ chối: không có token, sai chữ ký, hết hạn, sai dự án, sai nơi cấp, thiếu sub', async () => {
  const { privateKey, khac, boKhoa } = await dungKhoa();
  const loi = async (t: string | null, c = cfg()) => {
    const k = await xacThucIdToken(t, c, boKhoa);
    assert.equal(k.ok, false);
    return k as Extract<typeof k, { ok: false }>;
  };
  assert.equal((await loi(null)).trangThai, 401);
  assert.equal((await loi('khong.phai.token')).trangThai, 401);
  assert.equal((await loi(await kyToken(khac))).trangThai, 401, 'ký bằng khóa lạ');
  const hetHan = await loi(await kyToken(privateKey, { exp: Math.floor(Date.now() / 1000) - 3600 }));
  assert.equal(hetHan.ma, 'het_han');
  assert.equal((await loi(await kyToken(privateKey, { aud: 'du-an-khac' }))).trangThai, 401);
  assert.equal((await loi(await kyToken(privateKey, { iss: 'https://securetoken.google.com/du-an-khac' }))).trangThai, 401);
  assert.equal((await loi(await kyToken(privateKey, { iss: 'https://evil.example.com' }))).trangThai, 401);
  assert.equal((await loi(await kyToken(privateKey, { sub: '' }))).trangThai, 401);
  assert.equal((await loi(await kyToken(privateKey), cfg({ projectId: '' }))).trangThai, 503, 'thiếu FIREBASE_PROJECT_ID thì khóa chặt');
});

test('token "alg none" hoặc HS256 không qua được', async () => {
  const { boKhoa } = await dungKhoa();
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const payload = { iss: `https://securetoken.google.com/${PID}`, aud: PID, sub: 'x', exp: Math.floor(Date.now() / 1000) + 3600 };
  const none = `${b64({ alg: 'none', typ: 'JWT' })}.${b64(payload)}.`;
  assert.equal((await xacThucIdToken(none, cfg(), boKhoa)).ok, false);
  const hs = await new SignJWT(payload).setProtectedHeader({ alg: 'HS256', kid: 'k1' }).sign(new TextEncoder().encode('secret-secret-secret-secret-1234'));
  assert.equal((await xacThucIdToken(hs, cfg(), boKhoa)).ok, false);
});

test('danh sách email: chỉ email có trong danh sách và đã xác minh', async () => {
  const { privateKey, boKhoa } = await dungKhoa();
  const c = cfg({ emailChoPhep: ['thay@gmail.com'] });
  assert.equal((await xacThucIdToken(await kyToken(privateKey, { email: 'THAY@gmail.com' }), c, boKhoa)).ok, true);
  const la = await xacThucIdToken(await kyToken(privateKey, { email: 'la@gmail.com' }), c, boKhoa);
  assert.equal(la.ok, false);
  assert.equal((la as { trangThai: number }).trangThai, 403);
  const chuaXm = await xacThucIdToken(await kyToken(privateKey, { email: 'thay@gmail.com', verified: false }), c, boKhoa);
  assert.equal(chuaXm.ok, false);
  assert.equal((await xacThucIdToken(await kyToken(privateKey), c, boKhoa)).ok, false, 'token không có email');
});

test('luôn yêu cầu email đã xác minh, kể cả khi không đặt ALLOWED_EMAILS (chặn ẩn danh và email tự đăng ký chưa xác minh)', async () => {
  const { privateKey, boKhoa } = await dungKhoa();
  const c = cfg();
  const an = await xacThucIdToken(await kyToken(privateKey), c, boKhoa);
  assert.equal(an.ok, false);
  assert.equal((an as { ma: string }).ma, 'khong_co_email');
  const chua = await xacThucIdToken(await kyToken(privateKey, { email: 'ai.do@gmail.com', verified: false }), c, boKhoa);
  assert.equal(chua.ok, false);
  assert.equal((chua as { ma: string; trangThai: number }).ma, 'email_chua_xac_minh');
  assert.equal((chua as { trangThai: number }).trangThai, 403);
  assert.equal((await xacThucIdToken(await kyToken(privateKey, { email: 'ai.do@gmail.com', verified: true }), c, boKhoa)).ok, true);
});

test('middleware: tắt thì cho qua; bật thì chặn /api/* trừ đường dẫn mở', async () => {
  const { privateKey, boKhoa } = await dungKhoa();
  const chay = async (c: CauHinhDangNhap, method: string, path: string, auth?: string) => {
    let next = false;
    let status = 200;
    let body: unknown = null;
    const res = { status(n: number) { status = n; return res; }, json(b: unknown) { body = b; return res; }, setHeader() { return res; } };
    await taoMiddlewareDangNhap(c, boKhoa)({ method, path, headers: auth ? { authorization: auth } : {} }, res, () => { next = true; });
    return { next, status, body };
  };
  assert.equal((await chay(cfg({ batBuoc: false }), 'POST', '/generate-questions')).next, true);
  const chan = await chay(cfg(), 'POST', '/generate-questions');
  assert.equal(chan.next, false);
  assert.equal(chan.status, 401);
  assert.equal((await chay(cfg(), 'GET', '/health')).next, true);
  assert.equal((await chay(cfg(), 'GET', '/queue-status')).next, true);
  assert.equal((await chay(cfg(), 'GET', '/auth-config')).next, true);
  assert.equal((await chay(cfg(), 'OPTIONS', '/generate-questions')).next, true);
  const t = await kyToken(privateKey, { email: 'a@gmail.com' });
  assert.equal((await chay(cfg(), 'POST', '/generate-questions', `Bearer ${t}`)).next, true);
  assert.equal((await chay(cfg(), 'POST', '/generate-questions', `Bearer ${t}x`)).next, false);
  const lo = await chay(cfg({ emailChoPhep: ['khac@gmail.com'] }), 'GET', '/auth-check', `Bearer ${t}`);
  assert.equal(lo.status, 403);
  assert.equal((await chay(cfg(), 'GET', '/auth-check')).next, false, 'auth-check phải đăng nhập');
});

test('middleware đăng nhập: đã xác thực thì ghi email vào req.emailDaXacThuc cho các bước sau', async () => {
  const { privateKey, boKhoa } = await dungKhoa();
  const c = cfg();
  const token = await kyToken(privateKey, { email: 'Thay@Gmail.com' });
  const req: { method: string; path: string; headers: Record<string, string>; emailDaXacThuc?: string | null } = { method: 'POST', path: '/x', headers: { authorization: `Bearer ${token}` } };
  let next = false;
  const res = { status() { return res; }, json() { return res; }, setHeader() { return res; } };
  await taoMiddlewareDangNhap(c, boKhoa)(req, res, () => { next = true; });
  assert.equal(next, true);
  assert.equal(req.emailDaXacThuc, 'thay@gmail.com');
});
