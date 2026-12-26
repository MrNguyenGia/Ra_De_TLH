// "Đổi câu hỏi": thay một câu bằng câu mới do thầy cô chọn chủ đề/bài học, dạng câu và mức độ.
// Module thuần (không gọi mạng): dựng danh sách lựa chọn, cấu hình gửi máy chủ, ghép câu mới vào chỗ câu cũ.

import type {
  CauHinhTaoDe,
  CauHoi,
  ChuDeTaiLieu,
  DangCauHoi,
  LopHoc,
  MonHoc,
  MucDo,
} from '../types/exam.ts';
import { CHU_DE_GOI_Y } from '../data/curriculum.ts';
import { getCatalogForSubjectGrade, lessonId as taoLessonId } from './curriculumCatalog.ts';
import { MA_DANG_NGAN, MA_MUC_DO_NGAN, taoMaOMaTran } from './matrixExam.ts';
import { DANH_SACH_DANG_CAU_HO } from './questionSchema.ts';

export interface LuaChonChuDe {
  /** Khóa duy nhất trong danh sách (dùng cho <option value>). */
  id: string;
  nhan: string;
  /** Mã bài SGK (vd "L10-B09") nếu là bài trong danh mục. */
  lessonId?: string;
  /** Mã chủ đề của ma trận (vd "CD2") nếu là chủ đề trích từ tài liệu. */
  maChuDe?: string;
  /** Chủ đề dạng chữ gửi cho AI khi không có mã bài. */
  chuDeChu?: string;
}

export interface NhomChuDe {
  nhan: string;
  muc: LuaChonChuDe[];
}

export interface YeuCauDoiCau {
  cauCu: CauHoi;
  dang: DangCauHoi;
  mucDo: MucDo;
  chuDe: LuaChonChuDe | null;
  /** Chủ đề thầy cô tự gõ (bổ sung hoặc thay thế khi không chọn). */
  chuDeTuDo: string;
  goiY: string;
}

const MAX_TRICH_CAU_CU = 280;
const MAX_TEXT = 300;

/** Bỏ ký tự điều khiển, dấu <<< >>> và rút gọn để chữ của thầy cô/đề cũ không thể ra lệnh cho AI. */
export function lamSachChuoi(s: string, max: number): string {
  return String(s ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/<<<[A-Z_]*>>>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

/** Danh sách chủ đề/bài để chọn: bài SGK theo chương (Vật lí 10–12) hoặc chủ đề gợi ý của lớp. */
export function taoNhomChuDeMacDinh(mon: MonHoc, lop: LopHoc | string): NhomChuDe[] {
  const found = getCatalogForSubjectGrade(mon, lop);
  if (found) {
    return found.grade.chapters
      .map((ch) => ({
        nhan: `Chương ${ch.roman ?? ch.no}. ${ch.title}`,
        muc: ch.lessons.map((l) => {
          const id = taoLessonId(found.gradeKey, l.no);
          return { id, nhan: `Bài ${l.no}. ${l.title}`, lessonId: id };
        }),
      }))
      .filter((g) => g.muc.length > 0);
  }
  const goiY = CHU_DE_GOI_Y[mon]?.[lop as LopHoc] ?? [];
  return goiY.length
    ? [{ nhan: `Chủ đề gợi ý ${lop}`, muc: goiY.map((t, i) => ({ id: `gy${i}`, nhan: t, chuDeChu: t })) }]
    : [];
}

/** Chủ đề đã trích từ tài liệu ở Bước 2 của "Ra đề theo tài liệu". */
export function taoNhomChuDeTuTaiLieu(topics: ChuDeTaiLieu[]): NhomChuDe[] {
  const muc = topics
    .filter((t) => t.maChuDe && t.tenChuDe)
    .map((t) => ({
      id: `cd:${t.maChuDe}`,
      nhan: `${t.maChuDe} · ${t.tenChuDe}`,
      maChuDe: t.maChuDe,
      chuDeChu: t.tenChuDe,
      ...(t.lessonId ? { lessonId: t.lessonId } : {}),
    }));
  return muc.length ? [{ nhan: 'Chủ đề trong tài liệu', muc }] : [];
}

export function tatCaLuaChon(nhom: NhomChuDe[]): LuaChonChuDe[] {
  return nhom.flatMap((g) => g.muc);
}

/** Tìm lựa chọn khớp với câu hiện tại (theo bài SGK hoặc tiền tố mã ô ma trận). */
export function timChuDeHienTai(q: CauHoi, nhom: NhomChuDe[]): LuaChonChuDe | null {
  const all = tatCaLuaChon(nhom);
  if (q.lessonId) {
    const m = all.find((x) => x.lessonId && x.lessonId.toUpperCase() === q.lessonId!.toUpperCase());
    if (m) return m;
  }
  if (q.maOMaTran) {
    const m = all
      .filter((x) => x.maChuDe)
      .sort((a, b) => b.maChuDe!.length - a.maChuDe!.length)
      .find((x) => q.maOMaTran!.startsWith(x.maChuDe + '-'));
    if (m) return m;
  }
  return null;
}

export function kiemTraYeuCauDoiCau(yc: YeuCauDoiCau): string | null {
  if (!DANH_SACH_DANG_CAU_HO.includes(yc.dang)) return 'Dạng câu hỏi không hợp lệ.';
  if (!yc.chuDe && lamSachChuoi(yc.chuDeTuDo, MAX_TEXT).length < 2) {
    return 'Hãy chọn bài/chủ đề hoặc gõ chủ đề (ít nhất 2 ký tự).';
  }
  return null;
}

/** Cấu hình gửi /api/generate-questions để soạn đúng 1 câu mới. */
export function taoCauHinhDoiCau(yc: YeuCauDoiCau, mon: MonHoc, lop: LopHoc, tuDongGanHinh = true): CauHinhTaoDe {
  const soCauTheoDang: Record<DangCauHoi, number> = { nhieu_lua_chon: 0, dung_sai: 0, tra_loi_ngan: 0, tu_luan: 0 };
  soCauTheoDang[yc.dang] = 1;
  const phan: string[] = [];
  const tu = lamSachChuoi(yc.chuDeTuDo, MAX_TEXT);
  if (tu) phan.push(tu);
  else if (yc.chuDe && !yc.chuDe.lessonId && yc.chuDe.chuDeChu) phan.push(lamSachChuoi(yc.chuDe.chuDeChu, MAX_TEXT));
  const goiY = lamSachChuoi(yc.goiY, MAX_TEXT);
  if (goiY) phan.push(`Yêu cầu thêm: ${goiY}`);
  const cu = lamSachChuoi(yc.cauCu.noiDung, MAX_TRICH_CAU_CU);
  if (cu) phan.push(`Soạn câu MỚI, khác ý tưởng và số liệu với câu cũ sau (không lặp lại): "${cu}"`);
  const lessonIds = yc.chuDe?.lessonId ? [yc.chuDe.lessonId] : undefined;
  return {
    mon,
    lop,
    chuDe: phan.join('. '),
    ...(lessonIds ? { selectedLessonIds: lessonIds } : {}),
    soCauTheoDang,
    mucDoDuocChon: [yc.mucDo],
    tuDongGanHinh,
  };
}

/** Mã ô ma trận mới khi đổi dạng/mức độ/chủ đề; undefined nếu câu cũ không thuộc ô ma trận nào. */
export function tinhMaOMaTranMoi(
  cu: CauHoi,
  dang: DangCauHoi,
  mucDo: MucDo,
  maChuDeMoi?: string,
): string | undefined {
  if (!cu.maOMaTran) return undefined;
  let ma = maChuDeMoi;
  if (!ma) {
    const m = new RegExp(`^(.*)-(?:${Object.values(MA_MUC_DO_NGAN).join('|')})(?:-(?:${Object.values(MA_DANG_NGAN).join('|')}))?$`).exec(
      cu.maOMaTran,
    );
    ma = m ? m[1] : undefined;
  }
  if (!ma) return cu.maOMaTran;
  return taoMaOMaTran(ma, mucDo, dang);
}

/** Câu mới thay vào chỗ câu cũ: giữ id và cột bố cục, xóa kiểm định cũ, cập nhật mã ô ma trận. */
export function ghepCauSauDoi(cu: CauHoi, moi: CauHoi, yc: Pick<YeuCauDoiCau, 'dang' | 'mucDo' | 'chuDe'>): CauHoi {
  const dang = moi.dang ?? yc.dang;
  const mucDo = moi.mucDo ?? yc.mucDo;
  const ma = tinhMaOMaTranMoi(cu, dang, mucDo, yc.chuDe?.maChuDe);
  const kq: CauHoi = {
    ...moi,
    id: cu.id,
    kiemDinh: null,
    chatLuong: null,
    ...(ma ? { maOMaTran: ma } : {}),
    ...(cu.cols && dang === 'nhieu_lua_chon' && !moi.cols ? { cols: cu.cols } : {}),
  };
  if (!ma) delete kq.maOMaTran;
  return kq;
}

/** Mô tả ngắn những gì thay đổi, để hiện trong thông báo. */
export function moTaThayDoi(cu: CauHoi, yc: Pick<YeuCauDoiCau, 'dang' | 'mucDo' | 'chuDe'>): string[] {
  const ds: string[] = [];
  if (cu.dang !== yc.dang) ds.push('dạng câu');
  if (cu.mucDo !== yc.mucDo) ds.push('mức độ');
  if (yc.chuDe && ((yc.chuDe.lessonId && yc.chuDe.lessonId !== cu.lessonId) || yc.chuDe.maChuDe)) ds.push('bài/chủ đề');
  return ds;
}
