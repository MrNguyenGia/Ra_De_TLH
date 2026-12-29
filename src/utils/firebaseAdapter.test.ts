import test from 'node:test';
import assert from 'node:assert/strict';
import { dichLoiFirebase, docCauHinhFirebase } from './firebaseAdapter.ts';

test('docCauHinhFirebase: đủ 4 biến thì trả cấu hình, thiếu một biến thì null', () => {
  const env = { VITE_FIREBASE_API_KEY: ' k ', VITE_FIREBASE_AUTH_DOMAIN: 'a.firebaseapp.com', VITE_FIREBASE_PROJECT_ID: 'a', VITE_FIREBASE_APP_ID: '1:2:web:3' };
  assert.deepEqual(docCauHinhFirebase(env), { apiKey: 'k', authDomain: 'a.firebaseapp.com', projectId: 'a', appId: '1:2:web:3' });
  assert.equal(docCauHinhFirebase({ ...env, VITE_FIREBASE_APP_ID: '' }), null);
  assert.equal(docCauHinhFirebase({}), null);
});

test('dichLoiFirebase: các lỗi thường gặp có hướng dẫn tiếng Việt', () => {
  assert.match(dichLoiFirebase({ code: 'auth/unauthorized-domain' }), /Authorized domains/);
  assert.match(dichLoiFirebase({ code: 'permission-denied' }), /Rules/);
  assert.match(dichLoiFirebase({ code: 'auth/operation-not-allowed' }), /Google/);
  assert.match(dichLoiFirebase(new Error('boom')), /boom/);
});
