// Nhập đề có sẵn (Bước 7), phía trình duyệt: đọc tệp thành dữ liệu gửi lên /api/exam-import,
// rồi ghép kết quả vào danh sách câu hỏi và đầu đề của app. Không gọi Gemini trực tiếp.

import type { CauHoi, HinhCauHoi, MonHoc } from '../types/exam.ts';
import type { ExamMeta } from '../lib/examTemplate.d.ts';
import { docTepDocx } from './docxExtract.ts';
import { xacDinhLoaiTep, xuLyTepTaiLieu } from './documentExtract.ts';
import type { AnhNhap, CachXuLy, CheDoNhap, MetaTuDe } from './examImport.ts';
import { hinhTuMaTikZ } from './figureRedraw.ts';
import { docChuTrangPdf } from './pdfPageImages.ts';

export const TOI_DA_TEP_ANH = 12;
export const TOI_DA_BYTE_TEP = 40 * 1024 * 1024;
export const DUOI_TEP_CHAP_NHAN = '.docx,.pdf,.png,.jpg,.jpeg,.webp,.txt,.md';

export interface NguonDeNhap {
  tenFile: string;
  loai: 'word' | 'pdf' | 'anh' | 'van_ban';
  text: string;
  anhHinh: Array<AnhNhap | null>;
  trangAnh: AnhNhap[];
  canhBao: string[];
  /** Ảnh để hiển thị xem trước (data URL) theo chỉ số hình gốc, bắt đầu từ 1 → phần tử 0. */
  xemTruocHinh: Array<string | null>;
  /** Bước 12: chữ từng trang PDF để biết câu nào ở trang nào khi Word/PDF không có ảnh hình dùng được. */
  trangVanBan: string[];
  /** Ảnh trang (chỉ số = số trang - 1); từ Bước 14 chỉ vẽ khi cần nên luôn bắt đầu rỗng. */
  trangHinh: AnhNhap[];
  /** Bước 14: bản PDF gốc để vẽ ảnh đúng những trang cần quét hình. */
  pdfBuf?: ArrayBuffer;
}

export class LoiNhapDe extends Error {}

const ngan = (s: string, n = 60) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

export async function docNguonDe(files: File[]): Promise<NguonDeNhap> {
  if (files.length === 0) throw new LoiNhapDe('Chưa chọn tệp nào.');
  for (const f of files) {
    if (f.size > TOI_DA_BYTE_TEP) throw new LoiNhapDe(`Tệp "${ngan(f.name)}" lớn hơn 40 MB; hãy chia nhỏ tệp.`);
    if (/\.doc$/i.test(f.name)) {
      throw new LoiNhapDe(`Tệp "${ngan(f.name)}" là Word cũ (.doc). Hãy mở bằng Word, chọn Lưu thành (Save as) .docx hoặc PDF rồi tải lại.`);
    }
  }
  const loai = files.map((f) => xacDinhLoaiTep(f.name, f.type));
  if (loai.some((l) => l === null)) {
    throw new LoiNhapDe('Chỉ nhận Word (.docx), PDF, ảnh (PNG/JPG/WebP) hoặc văn bản (.txt).');
  }
  // Word + PDF của cùng một đề: chữ lấy từ Word (chính xác), hình quét từ ảnh trang của PDF
  if (files.length === 2 && loai.includes('word') && loai.includes('pdf')) {
    const fw = files[loai.indexOf('word')];
    const fp = files[loai.indexOf('pdf')];
    const kw = await docNguonDe([fw]);
    const canhBao = [...kw.canhBao];
    try {
      const bufP = await fp.arrayBuffer();
      const q = await docChuTrangPdf(bufP);
      if (q.trangVanBan.join('').replace(/\s/g, '').length < 100) canhBao.push(`PDF "${ngan(fp.name)}" không có chữ nên chưa quét được hình; hãy xuất PDF từ Word (Lưu thành PDF).`);
      else {
        canhBao.push(`Đã đọc chữ ${q.trangVanBan.length} trang của PDF "${ngan(fp.name)}" để tìm hình.${q.biCat ? ` PDF có ${q.tongTrang} trang, chỉ quét ${q.trangVanBan.length} trang đầu.` : ''}`);
        return { ...kw, canhBao, trangVanBan: q.trangVanBan, trangHinh: [], pdfBuf: bufP };
      }
    } catch (e) {
      canhBao.push(`Không quét được PDF "${ngan(fp.name)}": ${e instanceof Error ? e.message : 'lỗi không rõ'}.`);
    }
    return { ...kw, canhBao };
  }
  if (files.length > 1) {
    if (loai.some((l) => l !== 'anh')) throw new LoiNhapDe('Tải nhiều tệp cùng lúc chỉ dành cho ảnh chụp các trang của một đề. Riêng một tệp Word kèm bản PDF của chính đề đó thì tải cùng lúc được (để quét hình). Với các trường hợp khác hãy tải từng tệp.');
    if (files.length > TOI_DA_TEP_ANH) throw new LoiNhapDe(`Tối đa ${TOI_DA_TEP_ANH} ảnh cho một đề.`);
    const trang: AnhNhap[] = [];
    for (const f of [...files].sort((a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true }))) {
      const n = await xuLyTepTaiLieu(f);
      if (n.base64Data) trang.push({ mimeType: n.mimeType, data: n.base64Data });
    }
    return {
      tenFile: `${files.length} ảnh`, loai: 'anh', text: '', anhHinh: [], trangAnh: trang,
      canhBao: ['Các ảnh được đọc theo thứ tự tên tệp. Hãy đặt tên 1, 2, 3... để đúng thứ tự trang.'],
      xemTruocHinh: [], trangVanBan: [], trangHinh: [],
    };
  }

  const f = files[0];
  const l = loai[0];
  if (l === 'word') {
    const k = await docTepDocx(await f.arrayBuffer());
    if (!k.text.trim()) throw new LoiNhapDe(`Không đọc được chữ nào trong "${ngan(f.name)}". Nếu đề là ảnh dán trong Word, hãy xuất PDF hoặc chụp ảnh rồi tải lên.`);
    const dai = k.anh.reduce((m, a) => Math.max(m, a.stt), k.hinh.length);
    const anhHinh: Array<AnhNhap | null> = Array.from({ length: dai }, () => null);
    const xem: Array<string | null> = Array.from({ length: dai }, () => null);
    for (const a of k.anh) {
      anhHinh[a.stt - 1] = { mimeType: a.mimeType, data: a.data };
      xem[a.stt - 1] = `data:${a.mimeType};base64,${a.data}`;
    }
    return { tenFile: f.name, loai: 'word', text: k.text, anhHinh, trangAnh: [], canhBao: k.canhBao, xemTruocHinh: xem, trangVanBan: [], trangHinh: [] };
  }
  const n = await xuLyTepTaiLieu(f);
  if (l === 'anh') {
    return { tenFile: f.name, loai: 'anh', text: '', anhHinh: [], trangAnh: n.base64Data ? [{ mimeType: n.mimeType, data: n.base64Data }] : [], canhBao: [], xemTruocHinh: [], trangVanBan: [], trangHinh: [] };
  }
  if (l === 'pdf') {
    // Bỏ nhãn "[Trang n]" do bộ đọc PDF chèn, tránh lọt vào phương án của câu cuối trang
    const text = (n.extractedText ?? '').replace(/^\s*\[Trang \d+\]\s*$/gm, '').trim();
    const scan = (n.scanPages ?? []).map((p) => ({ mimeType: p.mimeType, data: p.data }));
    const canhBao: string[] = [];
    if (text.replace(/\s/g, '').length >= 200) {
      if (scan.length) canhBao.push(`PDF có ${scan.length} trang là ảnh (không có chữ) nên chưa được đọc. Nếu các trang đó có câu hỏi, hãy chụp/xuất riêng rồi nhập thêm.`);
      canhBao.push('PDF thường làm mất công thức (phân số, căn, chỉ số). Nếu có bản Word (.docx), nhập bằng Word sẽ chính xác hơn (có thể tải Word kèm PDF cùng lúc để quét hình).');
      // Bước 12: PDF có chữ không có ảnh hình riêng → quét ảnh từng trang để tìm hình của các câu
      let trangVanBan: string[] = [];
      let pdfBuf: ArrayBuffer | undefined;
      try {
        const bufP = await f.arrayBuffer();
        const q = await docChuTrangPdf(bufP);
        trangVanBan = q.trangVanBan;
        pdfBuf = bufP;
        if (q.biCat) canhBao.push(`PDF có ${q.tongTrang} trang; chỉ quét hình ở ${q.trangVanBan.length} trang đầu.`);
      } catch (e) {
        canhBao.push(`Không quét được các trang PDF để tìm hình (${e instanceof Error ? e.message : 'lỗi không rõ'}); dùng "Nạp hình" ở từng câu.`);
      }
      return { tenFile: f.name, loai: 'pdf', text, anhHinh: [], trangAnh: [], canhBao, xemTruocHinh: [], trangVanBan, trangHinh: [], pdfBuf };
    }
    if (scan.length === 0) throw new LoiNhapDe(`Không đọc được nội dung của "${ngan(f.name)}".`);
    return { tenFile: f.name, loai: 'pdf', text: '', anhHinh: [], trangAnh: scan, canhBao: ['PDF là bản scan: AI sẽ đọc từ ảnh các trang nên cần soát lại từng câu.'], xemTruocHinh: [], trangVanBan: [], trangHinh: [] };
  }
  const text = (n.extractedText ?? '').trim();
  return { tenFile: f.name, loai: 'van_ban', text, anhHinh: [], trangAnh: [], canhBao: [], xemTruocHinh: [], trangVanBan: [], trangHinh: [] };
}

// ---------- gửi lên máy chủ ----------

export interface BaoCaoCauNhap {
  so: number;
  doTinCay: number;
  ghiChu: string[];
  xuLy: CachXuLy;
  trungThanh: boolean | null;
  hinhGoc: number[];
  canXem: boolean;
  /** Câu có hình (đã vẽ lại hoặc chưa). */
  coHinh?: boolean;
}

export interface PhanHoiNhapDe {
  questions: CauHoi[];
  bao: BaoCaoCauNhap[];
  meta: MetaTuDe;
  canhBao: string[];
  soLanGoi: number;
  thongKe: { tong: number; bangMa: number; bangAI: number; canXem: number; khongDoiChieuDuoc: number };
  cheDo: 'van_ban' | 'anh';
}

export function taoBodyNhapDe(
  nguon: NguonDeNhap,
  opts: { mon: MonHoc; cheDo: CheDoNhap; veLaiHinh: boolean; mauTuyChinh?: unknown; rateLimitPerMinute?: number },
): Record<string, unknown> {
  return {
    mon: opts.mon,
    text: nguon.text,
    tenFile: nguon.tenFile,
    cheDo: opts.cheDo,
    veLaiHinh: opts.veLaiHinh,
    // Vẽ hình ở trình duyệt (từng hình một) thì không cần gửi cả chục ảnh hình lên: chỉ gửi chỉ báo ảnh nào dùng được,
    // tránh yêu cầu quá nặng (giới hạn 30 MB) làm lỗi cả lần nhập.
    ...(opts.veLaiHinh ? { anhHinh: nguon.anhHinh } : { maAnhHinh: nguon.anhHinh.map((a) => !!a) }),
    trangAnh: nguon.trangAnh,
    mauTuyChinh: opts.mauTuyChinh,
    rateLimitPerMinute: opts.rateLimitPerMinute,
  };
}

export async function guiNhapDe(
  body: Record<string, unknown>,
  signal?: AbortSignal,
  fetchFn: typeof fetch = fetch,
): Promise<PhanHoiNhapDe> {
  const res = await fetchFn('/api/exam-import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  const d = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  if (!res.ok) {
    throw new LoiNhapDe(typeof d.error === 'string' && d.error ? d.error : `Máy chủ trả lỗi ${res.status}. Vui lòng thử lại.`);
  }
  if (!Array.isArray(d.questions) || d.questions.length === 0 || !Array.isArray(d.bao)) {
    throw new LoiNhapDe('Không nhận được câu hỏi hợp lệ từ máy chủ.');
  }
  return d as unknown as PhanHoiNhapDe;
}

// ---------- "Nạp hình" cho từng câu (Bước 7b) ----------

export interface KetQuaNapHinh {
  hinh: HinhCauHoi;
  phanTich?: string;
  doTinCay?: number;
  canhBao: string[];
}

export interface YeuCauNapHinh {
  mon: MonHoc;
  anh: AnhNhap[];
  noiDungCau?: string;
  phuongAn?: string[];
  goiY?: string;
  maHienTai?: string;
  rateLimitPerMinute?: number;
}

/** Nhờ AI đọc ảnh (ảnh gốc của câu hoặc ảnh thầy cô chọn) và viết mã TikZ cho một câu. */
export async function guiVeLaiHinh(
  yc: YeuCauNapHinh,
  signal?: AbortSignal,
  fetchFn: typeof fetch = fetch,
): Promise<KetQuaNapHinh> {
  const res = await fetchFn('/api/figure-redraw', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(yc),
    signal,
  });
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  const d = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  if (!res.ok) {
    throw new LoiNhapDe(typeof d.error === 'string' && d.error ? d.error : `Máy chủ trả lỗi ${res.status}. Vui lòng thử lại.`);
  }
  const h = d.hinh as HinhCauHoi | undefined;
  if (!h || typeof h.maTikZTuViet !== 'string' || !h.maTikZTuViet.trim()) {
    throw new LoiNhapDe('Không nhận được mã hình hợp lệ từ máy chủ.');
  }
  return {
    hinh: h,
    phanTich: typeof d.phanTich === 'string' ? d.phanTich : undefined,
    doTinCay: typeof d.doTinCay === 'number' ? d.doTinCay : undefined,
    canhBao: Array.isArray(d.canhBao) ? d.canhBao.filter((x): x is string => typeof x === 'string') : [],
  };
}

/** Thầy cô dán mã TikZ: kiểm ngay trong trình duyệt, không tốn lượt Gemini. */
export function napHinhTuMa(ma: string, moTaHinh?: string): { hinh?: HinhCauHoi; errors: string[]; warnings: string[] } {
  const r = hinhTuMaTikZ(ma, { moTaHinh });
  return { hinh: r.hinh as HinhCauHoi | undefined, errors: r.errors, warnings: r.warnings };
}

/** Gắn hoặc gỡ hình của một câu, giữ nguyên mọi phần khác. */
export function datHinhChoCau(q: CauHoi, hinh: HinhCauHoi | null): CauHoi {
  const { hinh: _bo, ...con } = q as CauHoi & { hinh?: HinhCauHoi };
  return (hinh ? { ...con, hinh } : con) as CauHoi;
}

/** Đọc một ảnh người dùng chọn thành AnhNhap + data URL xem trước. */
export async function docAnhNap(file: File): Promise<{ anh: AnhNhap; xem: string }> {
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) throw new LoiNhapDe('Chỉ nhận ảnh PNG, JPEG hoặc WebP.');
  if (file.size > 6 * 1024 * 1024) throw new LoiNhapDe('Ảnh lớn hơn 6 MB; hãy cắt riêng phần hình.');
  const buf = new Uint8Array(await file.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  const data = btoa(bin);
  return { anh: { mimeType: file.type, data }, xem: `data:${file.type};base64,${data}` };
}

// ---------- ghép vào danh sách và đầu đề ----------

export type CheDoGhep = 'them' | 'thay';

export function ghepCauNhap(daCo: CauHoi[], moi: CauHoi[], chon: ReadonlySet<number>, cheDo: CheDoGhep): CauHoi[] {
  const chonLai = moi.filter((_, i) => chon.has(i));
  const nen = cheDo === 'thay' ? [] : daCo;
  const dung = new Set(nen.map((q) => q.id));
  const them = chonLai.map((q, i) => {
    let id = q.id || `nhap_${Date.now().toString(36)}_${i}`;
    while (dung.has(id)) id = `${id}_n`;
    dung.add(id);
    return id === q.id ? q : { ...q, id };
  });
  return [...nen, ...them];
}

export const TRUONG_META: Array<{ khoa: keyof ExamMeta; nhan: string }> = [
  { khoa: 'soGD', nhan: 'Sở GD&ĐT' },
  { khoa: 'truong', nhan: 'Trường' },
  { khoa: 'tenDe', nhan: 'Tên đề' },
  { khoa: 'namHoc', nhan: 'Năm học' },
  { khoa: 'monLop', nhan: 'Môn – Lớp' },
  { khoa: 'thoiGian', nhan: 'Thời gian' },
  { khoa: 'loaiDe', nhan: 'Loại đề' },
  { khoa: 'maDe', nhan: 'Mã đề' },
];

/** Chỉ ghi đè những trường thầy cô tích chọn và đề thật sự có. */
export function apDungMeta(hienTai: ExamMeta, tuDe: MetaTuDe, chon: ReadonlySet<keyof ExamMeta>): ExamMeta {
  const kq: ExamMeta = { ...hienTai };
  for (const { khoa } of TRUONG_META) {
    const v = tuDe[khoa as keyof MetaTuDe];
    if (chon.has(khoa) && typeof v === 'string' && v.trim()) kq[khoa] = v.trim();
  }
  return kq;
}

export function nhanTinCay(doTinCay: number, trungThanh: boolean | null): { nhan: string; mau: 'ok' | 'warn' | 'bad' } {
  if (trungThanh === false || doTinCay < 0.5) return { nhan: 'Cần sửa', mau: 'bad' };
  if (doTinCay < 0.75 || trungThanh === null) return { nhan: 'Cần xem', mau: 'warn' };
  return { nhan: 'Đáng tin', mau: 'ok' };
}
