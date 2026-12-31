// Bộ nối Firebase (Đăng nhập Google + Firestore) cho cloudStore.ts.
// Thư viện firebase được nạp theo yêu cầu (import động) nên không làm nặng trang khi chưa dùng.
// Cấu hình lấy từ biến môi trường VITE_FIREBASE_* (đặt trong Vercel > Settings > Environment Variables).
import type { KhoDamMay } from './cloudStore.ts';

export interface CauHinhFirebase {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
}

export function docCauHinhFirebase(env: Record<string, string | undefined>): CauHinhFirebase | null {
  const ch = {
    apiKey: (env.VITE_FIREBASE_API_KEY ?? '').trim(),
    authDomain: (env.VITE_FIREBASE_AUTH_DOMAIN ?? '').trim(),
    projectId: (env.VITE_FIREBASE_PROJECT_ID ?? '').trim(),
    appId: (env.VITE_FIREBASE_APP_ID ?? '').trim(),
  };
  if (!ch.apiKey || !ch.authDomain || !ch.projectId || !ch.appId) return null;
  return ch;
}

export interface NguoiDung {
  uid: string;
  email: string | null;
  ten: string | null;
  /** Email đã được xác minh (đăng nhập Google luôn là true; email/mật khẩu phải bấm link trong thư). */
  daXacMinh: boolean;
}

export interface DichVuFirebase {
  kho: KhoDamMay;
  dangNhapGoogle(): Promise<NguoiDung>;
  /** Tạo tài khoản bằng email + mật khẩu và gửi thư xác minh. Người dùng đăng nhập luôn nhưng chưa được dùng AI cho tới khi xác minh. */
  dangKyEmail(email: string, matKhau: string): Promise<NguoiDung>;
  dangNhapEmail(email: string, matKhau: string): Promise<NguoiDung>;
  /** Gửi lại thư xác minh cho người đang đăng nhập. */
  guiLaiXacMinh(): Promise<void>;
  /** Gửi thư đặt lại mật khẩu (Firebase không báo email có tồn tại hay không). */
  datLaiMatKhau(email: string): Promise<void>;
  /** Tải lại hồ sơ + làm mới vé đăng nhập sau khi người dùng bấm link xác minh. Trả hồ sơ mới. */
  lamMoiXacMinh(): Promise<NguoiDung | null>;
  dangXuat(): Promise<void>;
  /** Vé đăng nhập (ID token) để gửi cho máy chủ; null nếu chưa đăng nhập. Tự làm mới khi sắp hết hạn. */
  layToken(): Promise<string | null>;
  /** Gọi ngay khi biết trạng thái đăng nhập, và mỗi khi thay đổi. Trả hàm hủy theo dõi. */
  theoDoi(cb: (u: NguoiDung | null) => void): () => void;
}

export async function khoiTaoFirebase(cfg: CauHinhFirebase): Promise<DichVuFirebase> {
  const [{ initializeApp, getApps, getApp }, auth, fs] = await Promise.all([
    import('firebase/app'),
    import('firebase/auth'),
    import('firebase/firestore'),
  ]);
  const app = getApps().length ? getApp() : initializeApp(cfg);
  const xacThuc = auth.getAuth(app);
  const db = fs.getFirestore(app);
  const chuyen = (
    u: { uid: string; email: string | null; displayName: string | null; emailVerified: boolean } | null,
  ): NguoiDung | null => (u ? { uid: u.uid, email: u.email, ten: u.displayName, daXacMinh: u.emailVerified } : null);
  // users/{uid}/backup/{ten}
  const tham = (uid: string, ten: string) => fs.doc(db, 'users', uid, 'backup', ten);

  return {
    kho: {
      async ghi(uid, ten, duLieu) {
        await fs.setDoc(tham(uid, ten), duLieu);
      },
      async doc(uid, ten) {
        const s = await fs.getDoc(tham(uid, ten));
        return s.exists() ? (s.data() as Record<string, unknown>) : null;
      },
      async xoa(uid, ten) {
        await fs.deleteDoc(tham(uid, ten));
      },
    },
    async dangNhapGoogle() {
      const kq = await auth.signInWithPopup(xacThuc, new auth.GoogleAuthProvider());
      return chuyen(kq.user)!;
    },
    async dangKyEmail(email, matKhau) {
      const kq = await auth.createUserWithEmailAndPassword(xacThuc, email, matKhau);
      try {
        await auth.sendEmailVerification(kq.user);
      } catch {
        // tài khoản đã tạo; người dùng có thể bấm "Gửi lại thư xác minh"
      }
      return chuyen(kq.user)!;
    },
    async dangNhapEmail(email, matKhau) {
      const kq = await auth.signInWithEmailAndPassword(xacThuc, email, matKhau);
      return chuyen(kq.user)!;
    },
    async guiLaiXacMinh() {
      const u = xacThuc.currentUser;
      if (!u) throw Object.assign(new Error('Chưa đăng nhập'), { code: 'auth/no-current-user' });
      await auth.sendEmailVerification(u);
    },
    async datLaiMatKhau(email) {
      await auth.sendPasswordResetEmail(xacThuc, email);
    },
    async lamMoiXacMinh() {
      const u = xacThuc.currentUser;
      if (!u) return null;
      await u.reload();
      await u.getIdToken(true); // lấy vé mới để có dấu email_verified
      return chuyen(xacThuc.currentUser);
    },
    async dangXuat() {
      await auth.signOut(xacThuc);
    },
    async layToken() {
      const u = xacThuc.currentUser;
      return u ? await u.getIdToken() : null;
    },
    theoDoi(cb) {
      return auth.onAuthStateChanged(xacThuc, (u) => cb(chuyen(u)));
    },
  };
}

/** Dịch mã lỗi Firebase thường gặp sang tiếng Việt kèm cách xử lý. */
export function dichLoiFirebase(e: unknown): string {
  const ma = (e as { code?: string } | null)?.code ?? '';
  const msg = e instanceof Error ? e.message : String(e);
  if (ma === 'auth/unauthorized-domain')
    return 'Tên miền của trang web chưa được cho phép đăng nhập. Vào Firebase > Authentication > Settings > Authorized domains, bấm "Add domain" và thêm tên miền (ví dụ ten-app.vercel.app).';
  if (ma === 'auth/popup-blocked') return 'Trình duyệt đã chặn cửa sổ đăng nhập. Hãy cho phép cửa sổ bật lên (pop-up) cho trang này rồi bấm lại.';
  if (ma === 'auth/popup-closed-by-user' || ma === 'auth/cancelled-popup-request') return 'Thầy đã đóng cửa sổ đăng nhập trước khi hoàn tất.';
  if (ma === 'auth/operation-not-allowed')
    return 'Cách đăng nhập này chưa được bật. Vào Firebase > Authentication > Sign-in method, bật Google hoặc Email/Password (Enable) rồi Save.';
  if (ma === 'auth/email-already-in-use') return 'Email này đã có tài khoản. Hãy chuyển sang "Đăng nhập" (hoặc dùng "Quên mật khẩu").';
  if (ma === 'auth/invalid-email') return 'Địa chỉ email chưa đúng.';
  if (ma === 'auth/weak-password') return 'Mật khẩu quá yếu. Dùng ít nhất 8 ký tự, có cả chữ và số.';
  if (ma === 'auth/wrong-password' || ma === 'auth/invalid-credential' || ma === 'auth/user-not-found' || ma === 'auth/invalid-login-credentials')
    return 'Email hoặc mật khẩu chưa đúng. Nếu chưa có tài khoản, hãy chọn "Tạo tài khoản"; nếu quên mật khẩu, bấm "Quên mật khẩu?".';
  if (ma === 'auth/user-disabled') return 'Tài khoản này đã bị khóa trong Firebase.';
  if (ma === 'auth/too-many-requests') return 'Thử quá nhiều lần. Vui lòng đợi vài phút rồi thử lại.';
  if (ma === 'auth/missing-password') return 'Chưa nhập mật khẩu.';
  if (ma === 'auth/requires-recent-login') return 'Cần đăng nhập lại để thực hiện thao tác này.';
  if (ma === 'auth/network-request-failed' || ma === 'unavailable') return 'Mất kết nối mạng. Thầy kiểm tra Wi-Fi/4G rồi thử lại.';
  if (ma === 'permission-denied')
    return 'Firestore từ chối quyền ghi/đọc. Kiểm tra: (1) đã dán đúng Rules và bấm Publish; (2) đã tạo Firestore Database; (3) đang đăng nhập đúng tài khoản.';
  if (ma === 'resource-exhausted') return 'Đã dùng hết hạn mức miễn phí trong ngày của Firebase (sẽ được làm mới hôm sau). Thử lại sau.';
  if (ma === 'failed-precondition' || /database.*(not found|does not exist)/i.test(msg))
    return 'Chưa tạo cơ sở dữ liệu Firestore. Vào Firebase > Build > Firestore Database > Create database.';
  return `Lỗi Firebase${ma ? ` (${ma})` : ''}: ${msg}`;
}
