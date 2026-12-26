// Đọc đề từ ẢNH ở phía trình duyệt, từng trang một (Bước 11).
// Lý do: gửi 4–5 trang ảnh trong một yêu cầu để Gemini chép chữ mất rất lâu (đầu ra là cả đề) nên hay bị Timeout và
// mất hết các trang đã đọc. Ở đây mỗi trang là một yêu cầu riêng tới /api/exam-import: trang nào lỗi chỉ ảnh hưởng
// trang đó, có tiến độ, có Dừng, tự thử lại 1 lần khi Gemini chậm/quá tải, và "Đọc nốt" được các trang còn thiếu.

import type { CauHoi } from '../types/exam.ts';
import type { AnhNhap, MetaTuDe } from './examImport.ts';
import { guiNhapDe, type BaoCaoCauNhap, type PhanHoiNhapDe } from './examImportClient.ts';
import { laHetHanMucNgay } from './figureBatchClient.ts';

/** Gặp chừng này trang lỗi liên tiếp (sau khi đã tự thử lại) thì dừng; các trang còn lại để thầy cô đọc nốt sau. */
export const TOI_DA_TRANG_LOI_LIEN_TIEP = 2;
export const SO_LAN_THU_MOT_TRANG = 2;

export type KetThucDocTrang = 'xong' | 'huy' | 'dung_vi_loi' | 'het_han_muc';

export interface KetQuaDocTrang {
  trangThai: KetThucDocTrang;
  /** Chỉ số trang (từ 0) -> kết quả đọc trang đó (gồm cả các trang đã đọc từ trước). */
  theoTrang: Map<number, PhanHoiNhapDe>;
  /** Trang lỗi -> lý do ngắn. */
  loi: Map<number, string>;
  /** Trang đọc được nhưng không có câu hỏi nào (trang bìa, trang trống). */
  trong: Set<number>;
  chuaThu: number;
}

function laLoiHuy(e: unknown): boolean {
  return !!e && typeof e === 'object' && (e as { name?: string }).name === 'AbortError';
}

export function laTrangKhongCoCau(e: unknown): boolean {
  return /không đọc được câu hỏi nào/i.test(e instanceof Error ? e.message : '');
}

function nenThuLai(e: unknown): boolean {
  const m = e instanceof Error ? e.message : '';
  return /Timeout|quá nhiều thời gian|quá tải|đang bận|503|UNAVAILABLE|overload/i.test(m) && !laHetHanMucNgay(e);
}

/** Thông điệp ngắn, đúng ngữ cảnh "một trang ảnh". */
export function tinLoiMotTrang(e: unknown): string {
  const m = e instanceof Error ? e.message : '';
  if (/Timeout|quá nhiều thời gian/i.test(m)) {
    return 'Gemini phản hồi quá chậm khi đọc trang này. Bấm “Đọc nốt các trang còn thiếu” sau ít phút (hoặc chụp lại trang cho nhẹ hơn).';
  }
  if (laTrangKhongCoCau(e)) return 'Không thấy câu hỏi nào trong trang này (trang bìa/trang trống hoặc ảnh quá mờ).';
  return m || 'AI chưa đọc được trang này.';
}

/** Body cho đúng một trang: máy chủ chỉ phải đọc một ảnh, không vẽ hình trong cùng yêu cầu. */
export function taoBodyMotTrang(bodyCoSo: Record<string, unknown>, trang: AnhNhap, chiSo = 0, lanThu = 0): Record<string, unknown> {
  // Lần thử lại dùng model nhẹ hơn (nhanh hơn) vì lần đầu đã chậm/quá tải
  return { ...bodyCoSo, text: '', trangAnh: [trang], anhHinh: [], toiDaLanGoi: 1, veLaiHinh: false, trangBatDau: chiSo, ...(lanThu > 0 ? { modelDuPhong: true } : {}) };
}

export async function docAnhTungTrang(
  trang: ReadonlyArray<AnhNhap>,
  opts: {
    bodyCoSo: Record<string, unknown>;
    /** Các trang đã đọc xong từ lần trước (không đọc lại). */
    daCo?: ReadonlyMap<number, PhanHoiNhapDe>;
    signal?: AbortSignal;
    gui?: (body: Record<string, unknown>, signal?: AbortSignal) => Promise<PhanHoiNhapDe>;
    onXong?: (chiSo: number, kq: PhanHoiNhapDe, tatCa: ReadonlyMap<number, PhanHoiNhapDe>) => void;
    onLoi?: (chiSo: number, thongDiep: string) => void;
    onTienDo?: (daThu: number, tong: number) => void;
  },
): Promise<KetQuaDocTrang> {
  const gui = opts.gui ?? ((b, s) => guiNhapDe(b, s));
  const theoTrang = new Map<number, PhanHoiNhapDe>(opts.daCo ?? []);
  const loi = new Map<number, string>();
  const trong = new Set<number>();
  const viec = trang.map((_, i) => i).filter((i) => !theoTrang.has(i));
  let lienTiep = 0;
  const ketThuc = (trangThai: KetThucDocTrang, k: number): KetQuaDocTrang => ({ trangThai, theoTrang, loi, trong, chuaThu: viec.length - k });
  for (let k = 0; k < viec.length; k++) {
    if (opts.signal?.aborted) return ketThuc('huy', k);
    opts.onTienDo?.(k, viec.length);
    const i = viec[k];
    let lanCuoi: unknown = null;
    let docDuoc = false;
    for (let lan = 0; lan < SO_LAN_THU_MOT_TRANG; lan++) {
      try {
        const kq = await gui(taoBodyMotTrang(opts.bodyCoSo, trang[i], i, lan), opts.signal);
        if (opts.signal?.aborted) return ketThuc('huy', k);
        theoTrang.set(i, kq);
        docDuoc = true;
        opts.onXong?.(i, kq, theoTrang);
        break;
      } catch (e) {
        if (opts.signal?.aborted || laLoiHuy(e)) return ketThuc('huy', k);
        lanCuoi = e;
        if (!nenThuLai(e)) break;
      }
    }
    if (docDuoc) {
      lienTiep = 0;
      continue;
    }
    const tin = tinLoiMotTrang(lanCuoi);
    loi.set(i, tin);
    opts.onLoi?.(i, tin);
    if (laHetHanMucNgay(lanCuoi)) return ketThuc('het_han_muc', k + 1);
    if (laTrangKhongCoCau(lanCuoi)) {
      // trang trống không phải lỗi hệ thống: không tính vào số lỗi liên tiếp
      trong.add(i);
      continue;
    }
    lienTiep++;
    if (lienTiep >= TOI_DA_TRANG_LOI_LIEN_TIEP && k < viec.length - 1) return ketThuc('dung_vi_loi', k + 1);
  }
  opts.onTienDo?.(viec.length, viec.length);
  return ketThuc('xong', viec.length);
}

const KHOA_META = ['soGD', 'truong', 'tenDe', 'namHoc', 'monLop', 'thoiGian', 'loaiDe', 'maDe'] as const;

function doDay(q: CauHoi): number {
  return String(q.noiDung ?? '').length + (q.phuongAn ?? []).join('').length;
}

/** Ghép kết quả các trang đã đọc thành một đề: bỏ trùng câu bị cắt giữa hai trang, sắp theo số câu. */
export function ghepKetQuaTrang(theoTrang: ReadonlyMap<number, PhanHoiNhapDe>): { kq: PhanHoiNhapDe; trangCuaCau: number[] } | null {
  const cacTrang = [...theoTrang.keys()].sort((a, b) => a - b);
  if (cacTrang.length === 0) return null;
  const gom = new Map<string, { q: CauHoi; b: BaoCaoCauNhap; trang: number }>();
  const canhBao = new Set<string>();
  const meta: MetaTuDe = {};
  let soLanGoi = 0;
  for (const t of cacTrang) {
    const r = theoTrang.get(t)!;
    soLanGoi += r.soLanGoi ?? 0;
    for (const kk of KHOA_META) {
      const v = r.meta?.[kk];
      if (typeof v === 'string' && v.trim() && !meta[kk]) meta[kk] = v;
    }
    r.questions.forEach((q, i) => {
      const b = r.bao[i];
      if (!b) return;
      const khoa = `${q.dang}|${b.so}`;
      const cu = gom.get(khoa);
      if (!cu) gom.set(khoa, { q, b, trang: t });
      else if (doDay(q) > doDay(cu.q)) {
        gom.set(khoa, { q, b, trang: t });
        canhBao.add(`Câu ${b.so} xuất hiện ở hai trang; đã giữ bản đầy đủ hơn.`);
      } else canhBao.add(`Câu ${b.so} xuất hiện ở hai trang; đã giữ bản đầy đủ hơn.`);
    });
    for (const c of r.canhBao ?? []) canhBao.add(c);
  }
  const ds = [...gom.values()].sort((x, y) => x.b.so - y.b.so || x.trang - y.trang);
  const daDung = new Set<string>();
  const questions = ds.map(({ q, trang }) => {
    let id = q.id;
    while (daDung.has(id)) id = `${id}_t${trang + 1}`;
    daDung.add(id);
    return id === q.id ? q : { ...q, id };
  });
  const bao = ds.map((x) => x.b);
  return {
    kq: {
      questions,
      bao,
      meta,
      canhBao: [...canhBao],
      soLanGoi,
      thongKe: {
        tong: bao.length,
        bangMa: bao.filter((b) => b.xuLy !== 'ai').length,
        bangAI: bao.filter((b) => b.xuLy === 'ai').length,
        canXem: bao.filter((b) => b.canXem).length,
        khongDoiChieuDuoc: bao.filter((b) => b.trungThanh === null).length,
      },
      cheDo: 'anh',
    },
    trangCuaCau: ds.map((x) => x.trang),
  };
}
