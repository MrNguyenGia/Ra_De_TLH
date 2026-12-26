// Vẽ lại hình của cả đề ở phía trình duyệt, từng hình một (Bước 10).
// Lý do: gom 12 hình vào một yêu cầu nhập đề rất dài làm cả đề bị Timeout. Ở đây mỗi hình là một yêu cầu riêng
// tới /api/figure-redraw: hình nào lỗi chỉ ảnh hưởng hình đó, có tiến độ, có Dừng, và thử lại được.

import type { CauHoi, HinhCauHoi, MonHoc } from '../types/exam.ts';
import type { AnhNhap } from './examImport.ts';
import { guiVeLaiHinh, type BaoCaoCauNhap, type KetQuaNapHinh, type YeuCauNapHinh } from './examImportClient.ts';

export const TOI_DA_ANH_MOI_HINH = 2;
/** Gặp chừng này lỗi liên tiếp thì dừng (Gemini đang quá tải); các hình còn lại để thầy cô thử lại sau. */
export const TOI_DA_LOI_HINH_LIEN_TIEP = 3;

export interface ViecVeHinh {
  /** Chỉ số câu trong danh sách của màn nhập đề. */
  chiSo: number;
  yeuCau: YeuCauNapHinh;
}

/** Các câu có ảnh hình gốc mà chưa có hình vẽ. */
export function taoViecVeHinh(
  ds: ReadonlyArray<CauHoi>,
  bao: ReadonlyArray<Partial<Pick<BaoCaoCauNhap, 'hinhGoc' | 'coHinh' | 'so'>> | undefined>,
  anhCuaCau: (chiSo: number) => AnhNhap[],
  tuyChon: { mon: MonHoc; rateLimitPerMinute?: number },
): ViecVeHinh[] {
  const viec: ViecVeHinh[] = [];
  ds.forEach((q, i) => {
    if (q.hinh) return;
    const coHinhGoc = (bao[i]?.hinhGoc?.length ?? 0) > 0;
    // Đề đọc từ ảnh không có ảnh hình riêng: dùng ảnh cả trang đề, nên chỉ cần câu được đánh dấu có hình.
    if (!coHinhGoc && !bao[i]?.coHinh) return;
    const anh = anhCuaCau(i).slice(0, TOI_DA_ANH_MOI_HINH);
    if (anh.length === 0) return;
    viec.push({
      chiSo: i,
      yeuCau: {
        mon: tuyChon.mon,
        anh,
        noiDungCau: q.noiDung,
        phuongAn: q.phuongAn,
        ...(!coHinhGoc ? { goiY: `Vẽ hình của câu số ${bao[i]?.so ?? i + 1} (hình nằm trong ảnh trang đề).` } : {}),
        rateLimitPerMinute: tuyChon.rateLimitPerMinute,
      },
    });
  });
  return viec;
}

export type KetThucVeHinh = 'xong' | 'huy' | 'dung_vi_loi' | 'het_han_muc';

export interface KetQuaChayVeHinh {
  trangThai: KetThucVeHinh;
  xong: Map<number, KetQuaNapHinh>;
  loi: Map<number, string>;
  /** Số hình chưa được thử vì đã dừng. */
  chuaThu: number;
}

function laLoiHuy(e: unknown): boolean {
  return !!e && typeof e === 'object' && (e as { name?: string }).name === 'AbortError';
}

export function laHetHanMucNgay(e: unknown): boolean {
  const m = e instanceof Error ? e.message : String(e ?? '');
  return /hết hạn mức gọi Gemini trong ngày|PerDay/i.test(m);
}

/** Thông điệp ngắn, đúng ngữ cảnh "một hình" (thông điệp gốc của Timeout khuyên giảm dung lượng tài liệu, không hợp ở đây). */
export function tinLoiMotHinh(e: unknown): string {
  const m = e instanceof Error ? e.message : '';
  if (/Timeout|quá nhiều thời gian/i.test(m)) {
    return 'Gemini phản hồi quá chậm với hình này. Bấm “Thử vẽ nốt” sau ít phút, hoặc dùng “Nạp hình” ở câu này.';
  }
  return m || 'AI chưa vẽ lại được hình này.';
}

export async function chayVeHinhTheoDanhSach(
  viec: ViecVeHinh[],
  opts: {
    signal?: AbortSignal;
    gui?: (yc: YeuCauNapHinh, signal?: AbortSignal) => Promise<KetQuaNapHinh>;
    onXong?: (chiSo: number, kq: KetQuaNapHinh) => void;
    onLoi?: (chiSo: number, thongDiep: string) => void;
    onTienDo?: (daThu: number, tong: number) => void;
  } = {},
): Promise<KetQuaChayVeHinh> {
  const gui = opts.gui ?? ((yc, s) => guiVeLaiHinh(yc, s));
  const xong = new Map<number, KetQuaNapHinh>();
  const loi = new Map<number, string>();
  let lienTiep = 0;
  for (let k = 0; k < viec.length; k++) {
    if (opts.signal?.aborted) return { trangThai: 'huy', xong, loi, chuaThu: viec.length - k };
    opts.onTienDo?.(k, viec.length);
    const v = viec[k];
    try {
      const kq = await gui(v.yeuCau, opts.signal);
      if (opts.signal?.aborted) return { trangThai: 'huy', xong, loi, chuaThu: viec.length - k };
      xong.set(v.chiSo, kq);
      lienTiep = 0;
      opts.onXong?.(v.chiSo, kq);
    } catch (e) {
      if (opts.signal?.aborted || laLoiHuy(e)) return { trangThai: 'huy', xong, loi, chuaThu: viec.length - k };
      const tin = tinLoiMotHinh(e);
      loi.set(v.chiSo, tin);
      opts.onLoi?.(v.chiSo, tin);
      if (laHetHanMucNgay(e)) return { trangThai: 'het_han_muc', xong, loi, chuaThu: viec.length - k - 1 };
      lienTiep++;
      if (lienTiep >= TOI_DA_LOI_HINH_LIEN_TIEP && k < viec.length - 1) {
        return { trangThai: 'dung_vi_loi', xong, loi, chuaThu: viec.length - k - 1 };
      }
    }
  }
  opts.onTienDo?.(viec.length, viec.length);
  return { trangThai: 'xong', xong, loi, chuaThu: 0 };
}

export function hinhTuKetQua(kq: KetQuaNapHinh): HinhCauHoi {
  return kq.hinh;
}
