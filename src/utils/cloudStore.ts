// Lưu / khôi phục dữ liệu soạn đề của giáo viên lên "đám mây" (Firestore), KHÔNG phụ thuộc Firebase.
// Mô-đun này chỉ gồm logic thuần (đóng gói, chia mảnh, kiểm tra, khôi phục) và làm việc qua một
// "bộ nối" (KhoDamMay). Bộ nối thật (Firebase) nằm ở firebaseAdapter.ts; test dùng bộ nối giả.
//
// Nguyên tắc an toàn:
//  - Chỉ sao lưu các khóa trong DANH_SACH_KHOA (đề đang soạn, cấu hình, kho mẫu, mẫu đầu đề, ...).
//  - KHÔNG BAO GIỜ đụng tới dữ liệu chấm điểm / học sinh (IndexedDB 'rade_grading_local_v1').
//  - Khi khôi phục chỉ ghi lại đúng các khóa trong danh sách, bỏ qua mọi khóa lạ.

export interface KhoaDuLieu {
  khoa: string; // khóa trong localStorage
  nhan: string; // tên hiển thị tiếng Việt
}

export const DANH_SACH_KHOA: readonly KhoaDuLieu[] = [
  { khoa: 'rade_toan_li_hoa_questions_v1', nhan: 'Các câu hỏi đang soạn' },
  { khoa: 'rade_toan_li_hoa_config_v1', nhan: 'Cấu hình đề (môn, lớp, ma trận...)' },
  { khoa: 'rade_toan_li_hoa_custom_templates_v1', nhan: 'Kho mẫu hình của thầy' },
  { khoa: 'rade_toan_li_hoa_user_figures_v1', nhan: 'Hình đã nạp vào kho' },
  { khoa: 'rade_toan_li_hoa_header_v1', nhan: 'Mẫu đầu đề / tiêu đề' },
  { khoa: 'rade_toan_li_hoa_style_v1', nhan: 'Phong cách ra đề' },
  { khoa: 'rade_verify_settings_v1', nhan: 'Cài đặt kiểm tra đề' },
  { khoa: 'rade_template_overrides_v1', nhan: 'Mẫu hình đã chỉnh' },
  { khoa: 'exam_template_style_prefs_v1', nhan: 'Tùy chọn kiểu trình bày' },
  { khoa: 'rade_physics_selected_lessons_v1', nhan: 'Bài Vật lí đã chọn' },
];

const KHOA_HOP_LE = new Set(DANH_SACH_KHOA.map((k) => k.khoa));

/** Giới hạn Firestore: 1 MiB/tài liệu. Mỗi mảnh ≤ 250 000 ký tự (≤ ~750 KB kể cả chữ Việt 3 byte/ký tự). */
export const KICH_THUOC_MANH = 250_000;
/** Tổng dung lượng tối đa cho một lần sao lưu (bảo vệ hạn mức 1 GiB miễn phí). */
export const TOI_DA_KY_TU_MOT_KHOA = 5_000_000;

/** Bộ nối tối thiểu tới nơi lưu. Mọi đường dẫn đều nằm dưới thư mục riêng của người dùng. */
export interface KhoDamMay {
  /** Ghi (hoặc ghi đè) một tài liệu `ten` của người dùng `uid`. */
  ghi(uid: string, ten: string, duLieu: Record<string, unknown>): Promise<void>;
  /** Đọc tài liệu, trả null nếu chưa có. */
  doc(uid: string, ten: string): Promise<Record<string, unknown> | null>;
  /** Xóa tài liệu (không lỗi nếu không có). */
  xoa(uid: string, ten: string): Promise<void>;
}

/** Bộ nhớ trình duyệt tối thiểu (localStorage hoặc bản giả khi test). */
export interface KhoCucBo {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export interface KetQuaSaoLuu {
  soKhoa: number; // số khóa đã lưu
  soManh: number; // tổng số mảnh đã ghi
  boQua: { khoa: string; lyDo: string }[];
  thoiDiem: string;
}

export interface KetQuaKhoiPhuc {
  soKhoa: number;
  khoaDaKhoiPhuc: string[];
  thoiDiemSaoLuu: string | null;
  /** true nếu trên mạng chưa có bản sao lưu nào */
  khongCoBan: boolean;
}

const TEN_META = 'meta';
const tenKhoa = (khoa: string) => `k_${khoa}`;
const tenManh = (khoa: string, i: number) => `k_${khoa}__${i}`;

export function chiaManh(chuoi: string, kichThuoc = KICH_THUOC_MANH): string[] {
  if (kichThuoc < 1) throw new Error('Kích thước mảnh phải ≥ 1');
  if (chuoi.length === 0) return [''];
  const ra: string[] = [];
  let i = 0;
  while (i < chuoi.length) {
    let cuoi = Math.min(i + kichThuoc, chuoi.length);
    // tránh cắt đôi một cặp thay thế (emoji/ký tự hiếm) ở biên mảnh
    if (cuoi < chuoi.length && cuoi - i > 1) {
      const ma = chuoi.charCodeAt(cuoi - 1);
      if (ma >= 0xd800 && ma <= 0xdbff) cuoi -= 1;
    }
    ra.push(chuoi.slice(i, cuoi));
    i = cuoi;
  }
  return ra;
}

interface MetaKhoa {
  soManh: number;
  doDai: number;
  capNhat: string;
}
interface MetaGoi {
  phienBan: 1;
  capNhat: string;
  khoa: Record<string, MetaKhoa>;
}

function laMetaHopLe(x: unknown): x is MetaGoi {
  if (!x || typeof x !== 'object') return false;
  const m = x as Partial<MetaGoi>;
  if (m.phienBan !== 1 || typeof m.capNhat !== 'string' || !m.khoa || typeof m.khoa !== 'object') return false;
  return Object.values(m.khoa).every(
    (k) =>
      k &&
      typeof k === 'object' &&
      Number.isInteger((k as MetaKhoa).soManh) &&
      (k as MetaKhoa).soManh >= 1 &&
      (k as MetaKhoa).soManh <= 100 &&
      Number.isInteger((k as MetaKhoa).doDai) &&
      (k as MetaKhoa).doDai >= 0,
  );
}

/** Sao lưu các khóa trong DANH_SACH_KHOA lên mây. Ghi mảnh trước, ghi `meta` SAU CÙNG (nên nếu đứt giữa chừng bản cũ vẫn dùng được). */
export async function saoLuuLenMay(
  kho: KhoDamMay,
  uid: string,
  cucBo: KhoCucBo,
  bay = () => new Date().toISOString(),
): Promise<KetQuaSaoLuu> {
  if (!uid) throw new Error('Chưa đăng nhập.');
  const thoiDiem = bay();
  const metaCu = await kho.doc(uid, TEN_META).catch(() => null);
  const khoaCu = laMetaHopLe(metaCu) ? metaCu.khoa : {};

  const metaMoi: MetaGoi = { phienBan: 1, capNhat: thoiDiem, khoa: {} };
  const boQua: KetQuaSaoLuu['boQua'] = [];
  let soManh = 0;

  for (const { khoa } of DANH_SACH_KHOA) {
    const giaTri = cucBo.getItem(khoa);
    if (giaTri === null) continue;
    if (giaTri.length > TOI_DA_KY_TU_MOT_KHOA) {
      boQua.push({ khoa, lyDo: 'Dữ liệu quá lớn để lưu miễn phí (trên 5 triệu ký tự).' });
      continue;
    }
    const manh = chiaManh(giaTri);
    for (let i = 0; i < manh.length; i++) {
      await kho.ghi(uid, tenManh(khoa, i), { noiDung: manh[i], i, capNhat: thoiDiem });
      soManh++;
    }
    metaMoi.khoa[khoa] = { soManh: manh.length, doDai: giaTri.length, capNhat: thoiDiem };
    // dọn các mảnh thừa của lần lưu trước (dữ liệu co lại)
    const truoc = khoaCu[khoa]?.soManh ?? 0;
    for (let i = manh.length; i < truoc; i++) await kho.xoa(uid, tenManh(khoa, i));
  }
  // khóa đã có trên mây nhưng nay không còn trong máy: để nguyên bản trên mây (không tự xóa dữ liệu của thầy).
  for (const [khoa, m] of Object.entries(khoaCu)) {
    if (!(khoa in metaMoi.khoa) && KHOA_HOP_LE.has(khoa) && !boQua.some((b) => b.khoa === khoa)) {
      metaMoi.khoa[khoa] = m;
    }
  }
  await kho.ghi(uid, TEN_META, metaMoi as unknown as Record<string, unknown>);
  return { soKhoa: Object.keys(metaMoi.khoa).length, soManh, boQua, thoiDiem };
}

/** Đọc `meta` để hiện "bản sao lưu gần nhất" mà chưa tải dữ liệu. */
export async function docThongTinSaoLuu(
  kho: KhoDamMay,
  uid: string,
): Promise<{ capNhat: string; soKhoa: number } | null> {
  const meta = await kho.doc(uid, TEN_META);
  if (!laMetaHopLe(meta)) return null;
  return { capNhat: meta.capNhat, soKhoa: Object.keys(meta.khoa).length };
}

/**
 * Khôi phục từ mây về máy. Tải VÀ KIỂM TRA toàn bộ trước, chỉ khi đủ và đúng độ dài mới ghi vào localStorage
 * (nếu thiếu một mảnh thì không đụng gì tới dữ liệu hiện có trong máy).
 */
export async function khoiPhucTuMay(
  kho: KhoDamMay,
  uid: string,
  cucBo: KhoCucBo,
): Promise<KetQuaKhoiPhuc> {
  if (!uid) throw new Error('Chưa đăng nhập.');
  const meta = await kho.doc(uid, TEN_META);
  if (!meta) return { soKhoa: 0, khoaDaKhoiPhuc: [], thoiDiemSaoLuu: null, khongCoBan: true };
  if (!laMetaHopLe(meta)) throw new Error('Bản sao lưu trên mạng bị hỏng hoặc thuộc phiên bản khác.');

  const choGhi: [string, string][] = [];
  for (const [khoa, m] of Object.entries(meta.khoa)) {
    if (!KHOA_HOP_LE.has(khoa)) continue; // bỏ qua khóa lạ
    let noiDung = '';
    for (let i = 0; i < m.soManh; i++) {
      const doc = await kho.doc(uid, tenManh(khoa, i));
      if (!doc || typeof doc.noiDung !== 'string') {
        throw new Error(`Thiếu dữ liệu trên mạng (mục "${khoa}", mảnh ${i + 1}/${m.soManh}). Máy của thầy chưa bị thay đổi.`);
      }
      noiDung += doc.noiDung;
    }
    if (noiDung.length !== m.doDai) {
      throw new Error(`Dữ liệu mục "${khoa}" tải về không đủ (${noiDung.length}/${m.doDai} ký tự). Máy của thầy chưa bị thay đổi.`);
    }
    choGhi.push([khoa, noiDung]);
  }
  for (const [khoa, noiDung] of choGhi) cucBo.setItem(khoa, noiDung);
  return {
    soKhoa: choGhi.length,
    khoaDaKhoiPhuc: choGhi.map(([k]) => k),
    thoiDiemSaoLuu: meta.capNhat,
    khongCoBan: false,
  };
}

/** Xóa toàn bộ bản sao lưu của người dùng trên mây (nút "Xóa bản trên mạng"). */
export async function xoaSaoLuuTrenMay(kho: KhoDamMay, uid: string): Promise<number> {
  if (!uid) throw new Error('Chưa đăng nhập.');
  const meta = await kho.doc(uid, TEN_META);
  let dem = 0;
  if (laMetaHopLe(meta)) {
    for (const [khoa, m] of Object.entries(meta.khoa)) {
      if (!KHOA_HOP_LE.has(khoa)) continue;
      for (let i = 0; i < m.soManh; i++) {
        await kho.xoa(uid, tenManh(khoa, i));
        dem++;
      }
    }
  }
  await kho.xoa(uid, TEN_META);
  return dem;
}

// tenKhoa dùng cho adapter/ghi chú; xuất để test kiểm tra quy ước đặt tên tài liệu
export const _tenTaiLieu = { meta: TEN_META, khoa: tenKhoa, manh: tenManh };
