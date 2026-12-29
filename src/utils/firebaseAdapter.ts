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
}

export interface DichVuFirebase {
  kho: KhoDamMay;
  dangNhapGoogle(): Promise<NguoiDung>;
  dangXuat(): Promise<void>;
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
  const chuyen = (u: { uid: string; email: string | null; displayName: string | null } | null): NguoiDung | null =>
    u ? { uid: u.uid, email: u.email, ten: u.displayName } : null;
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
    async dangXuat() {
      await auth.signOut(xacThuc);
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
  if (ma === 'auth/operation-not-allowed') return 'Chưa bật đăng nhập Google. Vào Firebase > Authentication > Sign-in method > Google > Enable.';
  if (ma === 'auth/network-request-failed' || ma === 'unavailable') return 'Mất kết nối mạng. Thầy kiểm tra Wi-Fi/4G rồi thử lại.';
  if (ma === 'permission-denied')
    return 'Firestore từ chối quyền ghi/đọc. Kiểm tra: (1) đã dán đúng Rules và bấm Publish; (2) đã tạo Firestore Database; (3) đang đăng nhập đúng tài khoản.';
  if (ma === 'resource-exhausted') return 'Đã dùng hết hạn mức miễn phí trong ngày của Firebase (sẽ được làm mới hôm sau). Thử lại sau.';
  if (ma === 'failed-precondition' || /database.*(not found|does not exist)/i.test(msg))
    return 'Chưa tạo cơ sở dữ liệu Firestore. Vào Firebase > Build > Firestore Database > Create database.';
  return `Lỗi Firebase${ma ? ` (${ma})` : ''}: ${msg}`;
}
