import type { ParametricTemplate } from '../utils/paramVariants.ts';

export type MonHoc = 'Toán' | 'Vật lí' | 'Hóa học';

export type LopHoc =
  | 'Lớp 6'
  | 'Lớp 7'
  | 'Lớp 8'
  | 'Lớp 9'
  | 'Lớp 10'
  | 'Lớp 11'
  | 'Lớp 12';

export type DangCauHoi =
  | 'nhieu_lua_chon'
  | 'dung_sai'
  | 'tra_loi_ngan'
  | 'tu_luan';

export type MucDo =
  | 'Nhận biết'
  | 'Thông hiểu'
  | 'Vận dụng'
  | 'Vận dụng cao';

export type ThongSoGiaTri = Record<string, unknown>;

export const CUSTOM_TIKZ_CODE = 'CUSTOM_TIKZ';

export type ViTriHinh = 'right' | 'below';

export interface CauHoiFigure {
  template_id: string;
  params: Record<string, unknown>;
  placement: ViTriHinh;
}

export interface HinhCauHoi {
  maMau: string;
  thongSo: ThongSoGiaTri;
  placement?: ViTriHinh;
  maTikZTuViet?: string;
  texPackages?: string | Record<string, string>;
  tikzLibraries?: string;
  tkzTabOptions?: Record<string, unknown>;
  canDuyet?: boolean;
  moTaHinh?: string;
}

export interface MauHinhLuuTru {
  ma: string;
  ten: string;
  mon: MonHoc;
  linhVuc: string;
  moTa: string;
  maTikZ: string;
  texPackages?: string | Record<string, string>;
  tikzLibraries?: string;
  ngayTao: string;
}

export type TrangThaiKiemDinh = 'khop' | 'lech' | 'nghi_ngo' | 'chua_kiem_dinh';

export interface KetQuaKiemDinh {
  trangThai: TrangThaiKiemDinh;
  dapAnKiemDinh: string;
  loiGiaiKiemDinh: string;
  thoiGian: string;
  finalValue?: number | null;
  finalUnit?: string;
  conclusion?: string;
  hash?: string;
  lyDo?: string;
  giuNguyenBoiGiaoVien?: boolean;
}

export type MucChatLuong = 'xanh' | 'vang' | 'do';

export type NhanTrangThaiChatLuong =
  | 'xanh'
  | 'canh_bao'
  | 'nghi_ngo'
  | 'chua_kiem_dinh'
  | 'do';

export interface BaoCaoChatLuongCau {
  cauHoiId: string;
  trangThai: MucChatLuong;
  nhanTrangThai?: NhanTrangThaiChatLuong;
  loi: string[];
  canhBao: string[];
  daGiaiDocLap: boolean;
  daKiemTraMathJS: boolean;
  soLanSuaTuDong?: number;
  daThayMoi?: boolean;
  giaTriGoc?: string;
  giaTriDocLap?: string;
}

export interface KetQuaCongChatLuong {
  datChuanXuat: boolean;
  tongCau: number;
  soXanh: number;
  soVang: number;
  soDo: number;
  soChuaKiemDinh?: number;
  soNghiNgo?: number;
  chiTiet: BaoCaoChatLuongCau[];
  phanBoDapAnMC: {
    tongMC: number;
    phanTram: Record<'A' | 'B' | 'C' | 'D', number>;
    canBang: boolean;
  };
}

export type MucTinCayDapAnAI = 'cao' | 'trung_binh' | 'thap';

/** Đáp án do AI đề xuất cho câu đề nhập thiếu đáp án (Bước 9). Nếu dapAn hiện tại khác giaTri thì thầy cô đã sửa. */
export interface DapAnDoAIDeXuat {
  /** Giá trị AI đề xuất (hoặc giá trị thầy cô chọn giữa hai ứng viên). */
  giaTri: string;
  mucTinCay: MucTinCayDapAnAI;
  /** Số lượt AI đã giải độc lập. */
  soLuotGiai: 1 | 2;
  /** true: hai lượt khớp; false: lệch (thầy cô đã chọn); null: chỉ một lượt hoặc không đối chiếu được. */
  khop: boolean | null;
  ghiChu?: string;
  /** Thầy cô đã duyệt hoặc tự chọn. */
  duyet: boolean;
  thoiGian: string;
}

export interface CauHoi {
  id: string;
  dang: DangCauHoi;
  mucDo: MucDo;
  noiDung: string;
  phuongAn: string[];
  dapAn: string;
  loiGiai: string;
  hinh: HinhCauHoi | null;
  figure?: CauHoiFigure | null;
  equations?: string[];
  roots?:
    | Record<string, number>
    | Array<Record<string, number> | { variable: string; value: number }>
    | null;
  finalValue?: number | null;
  finalUnit?: string;
  lamTron?: boolean;
  kiemDinh?: KetQuaKiemDinh | null;
  chatLuong?: BaoCaoChatLuongCau | null;
  maOMaTran?: string;
  nguonTaiLieu?: string;
  ngoaiTaiLieu?: boolean;
  ghiChuPhamVi?: string;
  lessonId?: string;
  lessonTitle?: string;
  source?: string;
  figureRejected?: CauHoiFigure | null;
  figureCheck?: {
    status: 'ok' | 'warn' | 'error';
    code?: string;
    reasons?: string[];
    issues?: Array<{ level: 'warn' | 'error'; code: string; msg: string }>;
    suggest?: string | null;
  } | null;
  figure_note?: string;
  needsReview?: boolean;
  cols?: 1 | 2 | 4;
  /** Có khi đáp án do AI đề xuất (Bước 9). */
  dapAnAI?: DapAnDoAIDeXuat | null;
  saiLam?: Record<string, string>;
  paramTemplate?: ParametricTemplate;
  chuaThamSoHoa?: boolean;
  paramTemplateErrors?: string[];
}

export interface CauHinhTaoDe {
  mon: MonHoc;
  lop: LopHoc;
  chuDe: string;
  selectedLessonIds?: string[];
  soCauTheoDang: Record<DangCauHoi, number>;
  mucDoDuocChon: MucDo[];
  tuDongGanHinh: boolean;
}

export interface DinhNghiaThongSo {
  key: string;
  ten: string;
  kieu: 'number' | 'string' | 'boolean' | 'json';
  macDinh: unknown;
  donVi?: string;
  moTa: string;
  min?: number;
  max?: number;
  step?: number;
}

export interface KetQuaHopLe {
  hopLe: boolean;
  loi?: string;
}

export interface MauHinh {
  ma: string;
  ten: string;
  mon: MonHoc;
  linhVuc: string;
  moTa: string;
  thongSo: DinhNghiaThongSo[];
  moTaDieuKien: string;
  dieuKienHopLe: (thongSo: ThongSoGiaTri) => KetQuaHopLe;
  sinhMaTikZ: (thongSo: ThongSoGiaTri) => string;
  texPackages?: string | Record<string, string>;
  tikzLibraries?: string;
  tkzTabOptions?: Record<string, unknown>;
  suDungTikZJax?: boolean;
  laMauTuyChinh?: boolean;
}

export type MaMauCauTrucDe =
  | 'tn_toan_12_4_6'
  | 'tn_li_hoa_18_4_6'
  | 'ty_le_3_2_2_3'
  | 'ty_le_7_3'
  | 'trac_nghiem_100'
  | 'tuy_chinh';

export interface PhanCauTrucDe {
  dang: DangCauHoi;
  soCau: number;
  diemPhan: number;
}

export interface MauCauTrucDe {
  ma: MaMauCauTrucDe;
  ten: string;
  moTa: string;
  phan: Record<DangCauHoi, PhanCauTrucDe>;
}

export interface CauHinhTronDe {
  maMauCauTruc: MaMauCauTrucDe;
  phan: Record<DangCauHoi, PhanCauTrucDe>;
  soMaDe: number;
  maDeBatDau: number;
  hatGiong: string;
  tronCau: boolean;
  tronPhuongAn: boolean;
  tronYDungSai: boolean;
  giuTheoMucDo: boolean;
  giuNhomChungHinh: boolean;
  cauGhimIds: string[];
  dungBienTheSoLieu?: boolean;
}

export interface CauHoiTrongMaDe {
  thuTu: number;
  thuTuTrongPhan: number;
  cauHoiGocId: string;
  dang: DangCauHoi;
  mucDo: MucDo;
  noiDung: string;
  phuongAn: string[];
  dapAn: string;
  loiGiai: string;
  hinh: HinhCauHoi | null;
  figure?: CauHoiFigure | null;
  diemToiDa: number;
  duocGhim: boolean;
  nhomHinhKey?: string | null;
  lessonId?: string;
  lessonTitle?: string;
  source?: string;
  cols?: 1 | 2 | 4;
  daThamSoHoa?: boolean;
  chuaThamSoHoa?: boolean;
  paramSignature?: string;
  saiLam?: Record<string, string>;
}

export interface PhanDeDaTron {
  dang: DangCauHoi;
  tenPhan: string;
  soCau: number;
  tongDiem: number;
  diemMoiCau: number;
  cauHoi: CauHoiTrongMaDe[];
}

export interface MaDeDaTron {
  maDe: string;
  phan: PhanDeDaTron[];
  tatCaCauHoi: CauHoiTrongMaDe[];
  tongCau: number;
  tongDiem: number;
}

export interface DongBangDapAn {
  thuTu: number;
  dang: DangCauHoi;
  tenPhanNgan: string;
  diemToiDa: number;
  dapAnTheoMaDe: Record<string, string>;
}

export type LoaiNguonTaiLieu = 'anh' | 'pdf' | 'word' | 'van_ban';

export interface ScanPageImage {
  pageNumber: number;
  mimeType: string;
  data: string;
}

export interface NguonTaiLieu {
  id: string;
  tenFile: string;
  loai: LoaiNguonTaiLieu;
  mimeType: string;
  kichThuoc: number;
  base64Data?: string;
  extractedText?: string;
  ghiChu?: string;
  pageCount?: number;
  textPagesCount?: number;
  scanPages?: ScanPageImage[];
}

export interface ChuDeTaiLieu {
  id: string;
  maChuDe: string;
  tenChuDe: string;
  yeuCauCanDat: string;
  congThuc: string;
  daiLuong: string;
  dangBaiThuongGap: string;
  nguonThamChieu?: string;
  trongSo?: number;
  lyDoTrongSo?: string;
  lessonId?: string;
  isOutOfTextbook?: boolean;
}

export type SoCauOMaTran = Record<DangCauHoi, number>;

export interface DongMaTran {
  chuDeId: string;
  maChuDe: string;
  tenChuDe: string;
  oTheoMucDo: Record<MucDo, SoCauOMaTran>;
}

export type SoLuongMucDo = 3 | 4;

export type CheDoBamTaiLieu = 'chi_bam_tai_lieu' | 'duoc_mo_rong';

export type PhuongThucLapMaTran = 'nhap_tay' | 'ai_de_xuat' | 'tai_ma_tran';

export interface ThongKeMucDo {
  mucDo: MucDo;
  soCau: number;
  phanTramCau: number;
  diem: number;
  phanTramDiem: number;
}

export interface ThongKeDangCauHoi {
  dang: DangCauHoi;
  soCauMaTran: number;
  soCauCauTruc: number;
  diemCauTruc: number;
  chenhLech: number;
}

export interface KetQuaKiemTraMaTran {
  hopLe: boolean;
  loi: string[];
  canhBao: string[];
  tongCauMaTran: number;
  tongCauCauTruc: number;
  tongDiemCauTruc: number;
  theoDang: ThongKeDangCauHoi[];
  theoMucDo: ThongKeMucDo[];
}

export interface DongBangDacTa {
  thuTu: number;
  maOMaTran: string;
  maChuDe: string;
  tenChuDe: string;
  yeuCauCanDat: string;
  mucDo: MucDo;
  dang: DangCauHoi;
  soCau: number;
  viTriCauHoi: string;
  diemToiDa: number;
  nguonTaiLieu: string;
  ngoaiTaiLieu: boolean;
}
