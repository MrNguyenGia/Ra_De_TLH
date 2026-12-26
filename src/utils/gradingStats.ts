import type { DangCauHoi, MaDeDaTron } from '../types/exam.ts';
import { chuanHoaDapAnTracNghiem, phanTichDungSai } from './questionVerification.ts';
import { TY_LE_CHAM_DUNG_SAI } from './examShuffler.ts';

// Bước 4i: chấm điểm nhanh, thống kê lớp, đề xuất đề ôn bù. Toàn bộ chạy trên trình duyệt,
// không gửi dữ liệu học sinh lên máy chủ hay Gemini.

export type TraLoiHocSinh = string | number | null;

export interface CauDapAn {
  cauHoiGocId: string;
  dang: DangCauHoi;
  dapAn: string;
  diemToiDa: number;
  lessonId?: string;
  lessonTitle?: string;
  /** Phương án của câu trong mã đề này (đã trộn), để thống kê chọn nhầm theo nội dung. */
  phuongAn?: string[];
}

export interface KhoaMaDe {
  maDe: string;
  cauHoi: CauDapAn[];
}

export interface BaiLamHocSinh {
  stt?: number;
  hoTen: string;
  maDe: string;
  traLoi: TraLoiHocSinh[];
}

export type TrangThaiCau = 'dung' | 'mot_phan' | 'sai' | 'bo_trong';

export interface KetQuaCau {
  cauHoiGocId: string;
  diem: number;
  diemToiDa: number;
  trangThai: TrangThaiCau;
  /** Trắc nghiệm: chữ cái học sinh chọn (nếu có). */
  chon?: string;
}

export interface HocSinhDaCham {
  stt?: number;
  hoTen: string;
  maDe: string;
  tong: number;
  diemToiDa: number;
  theoDang: Record<DangCauHoi, number>;
  chiTiet: KetQuaCau[];
}

const round2 = (x: number) => Math.round(x * 100) / 100;
const round4 = (x: number) => Math.round(x * 10000) / 10000;

export const TY_LE_DUNG_SAI_THEO_SO_Y: Record<number, number> = Object.fromEntries(
  [[0, 0], ...TY_LE_CHAM_DUNG_SAI.map((r) => [r.soY, r.tyLe])],
);

export function khoaTuMaDe(m: MaDeDaTron): KhoaMaDe {
  return {
    maDe: m.maDe,
    cauHoi: m.tatCaCauHoi.map((q) => ({
      cauHoiGocId: q.cauHoiGocId,
      dang: q.dang,
      dapAn: q.dapAn,
      diemToiDa: q.diemToiDa,
      lessonId: q.lessonId,
      lessonTitle: q.lessonTitle,
      phuongAn: q.phuongAn,
    })),
  };
}

function parseDungSaiHocSinh(raw: string): Array<boolean | null> {
  const compact = raw.replace(/[\s,;]/g, '').toUpperCase();
  if (/^[ĐDSTF10\-?]{4}$/.test(compact)) {
    return [...compact].map((c) => (c === 'Đ' || c === 'D' || c === 'T' || c === '1' ? true : c === 'S' || c === 'F' || c === '0' ? false : null));
  }
  return phanTichDungSai(raw);
}

function chuanHoaSo(raw: string): { so: number | null; chuoi: string } {
  const chuoi = raw.trim().replace(/\s+/g, '').replace(',', '.').toLowerCase();
  if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(chuoi)) return { so: Number(chuoi), chuoi };
  return { so: null, chuoi };
}

export function soKhopTraLoiNgan(dapAn: string, traLoi: string, dungSai = 0): boolean {
  const a = chuanHoaSo(dapAn);
  const b = chuanHoaSo(traLoi);
  if (a.so !== null && b.so !== null) return Math.abs(a.so - b.so) <= dungSai + 1e-12;
  return a.chuoi !== '' && a.chuoi === b.chuoi;
}

export interface TuyChonCham {
  /** Sai số cho phép khi so khớp số ở câu trả lời ngắn (mặc định 0: phải đúng quy ước làm tròn). */
  dungSaiTraLoiNgan?: number;
}

export function chamMotCau(q: CauDapAn, traLoi: TraLoiHocSinh, opts: TuyChonCham = {}): KetQuaCau {
  const base = { cauHoiGocId: q.cauHoiGocId, diemToiDa: q.diemToiDa };
  const blank = traLoi === null || traLoi === undefined || String(traLoi).trim() === '';
  if (q.dang === 'tu_luan') {
    const v = blank ? 0 : Number(String(traLoi).replace(',', '.'));
    const diem = Number.isFinite(v) ? Math.min(q.diemToiDa, Math.max(0, v)) : 0;
    return { ...base, diem: round2(diem), trangThai: blank ? 'bo_trong' : diem >= q.diemToiDa ? 'dung' : diem > 0 ? 'mot_phan' : 'sai' };
  }
  if (blank) return { ...base, diem: 0, trangThai: 'bo_trong' };
  const s = String(traLoi);
  if (q.dang === 'nhieu_lua_chon') {
    const chon = chuanHoaDapAnTracNghiem(s);
    const hopLe = /^[ABCD]$/.test(chon);
    const dung = hopLe && chon === chuanHoaDapAnTracNghiem(q.dapAn);
    return { ...base, diem: dung ? q.diemToiDa : 0, trangThai: dung ? 'dung' : 'sai', chon: hopLe ? chon : undefined };
  }
  if (q.dang === 'dung_sai') {
    const key = phanTichDungSai(q.dapAn);
    const got = parseDungSaiHocSinh(s);
    const dung = key.filter((k, i) => k !== null && got[i] === k).length;
    const diem = round2(q.diemToiDa * (TY_LE_DUNG_SAI_THEO_SO_Y[dung] ?? 0));
    return { ...base, diem, trangThai: dung === 4 ? 'dung' : dung === 0 ? 'sai' : 'mot_phan' };
  }
  const dung = soKhopTraLoiNgan(q.dapAn, s, opts.dungSaiTraLoiNgan ?? 0);
  return { ...base, diem: dung ? q.diemToiDa : 0, trangThai: dung ? 'dung' : 'sai' };
}

export function chamBai(khoa: KhoaMaDe, hs: BaiLamHocSinh, opts: TuyChonCham = {}): HocSinhDaCham {
  const theoDang: Record<DangCauHoi, number> = { nhieu_lua_chon: 0, dung_sai: 0, tra_loi_ngan: 0, tu_luan: 0 };
  const chiTiet = khoa.cauHoi.map((q, i) => {
    const r = chamMotCau(q, hs.traLoi[i] ?? null, opts);
    theoDang[q.dang] = round2(theoDang[q.dang] + r.diem);
    return r;
  });
  return {
    stt: hs.stt,
    hoTen: hs.hoTen,
    maDe: hs.maDe,
    tong: round2(chiTiet.reduce((s, r) => s + r.diem, 0)),
    diemToiDa: round2(khoa.cauHoi.reduce((s, q) => s + q.diemToiDa, 0)),
    theoDang,
    chiTiet,
  };
}

export function chamLop(
  khoaList: readonly KhoaMaDe[],
  danhSach: readonly BaiLamHocSinh[],
  opts: TuyChonCham = {},
): { daCham: HocSinhDaCham[]; loi: string[] } {
  const byCode = new Map(khoaList.map((k) => [k.maDe, k]));
  const daCham: HocSinhDaCham[] = [];
  const loi: string[] = [];
  for (const hs of danhSach) {
    const khoa = byCode.get(hs.maDe);
    if (!khoa) {
      loi.push(`${hs.hoTen}: không có mã đề "${hs.maDe}".`);
      continue;
    }
    daCham.push(chamBai(khoa, hs, opts));
  }
  return { daCham, loi };
}

// ----------------------------------------------------------------------------
// Nhập nhanh bằng bàn phím
// ----------------------------------------------------------------------------

export type SoCauTheoDang = Record<DangCauHoi, number>;

const THU_TU_DANG: DangCauHoi[] = ['nhieu_lua_chon', 'dung_sai', 'tra_loi_ngan', 'tu_luan'];
const TRONG = new Set(['', '-', '?', '_', '.', '*']);

/**
 * Định dạng: các phần ngăn bằng "|", "/" hoặc xuống dòng, theo thứ tự I, II, III, IV (bỏ phần không có câu).
 *  - Trắc nghiệm: chuỗi chữ cái, ví dụ "ABCDDABC" (dấu - hoặc ? là bỏ trống).
 *  - Đúng/Sai: mỗi câu 4 ký tự Đ/S (hoặc D/S, T/F, 1/0), ví dụ "ĐSĐS SSĐĐ".
 *  - Trả lời ngắn và tự luận: các giá trị cách nhau bằng khoảng trắng hoặc dấu ";" (số dùng dấu phẩy hoặc chấm).
 */
export function parseNhapNhanh(
  text: string,
  soCau: SoCauTheoDang,
): { traLoi: TraLoiHocSinh[]; canhBao: string[] } {
  const canhBao: string[] = [];
  const sections = THU_TU_DANG.filter((d) => soCau[d] > 0);
  let parts = text.split(/[|/\n]/).map((p) => p.trim());
  if (parts.length > 1 && parts[parts.length - 1] === '') parts = parts.slice(0, -1);
  if (sections.length === 1) parts = [parts.join(' ')];
  if (parts.length !== sections.length) {
    canhBao.push(`Có ${parts.length} phần nhưng đề cần ${sections.length} phần.`);
  }
  const out: TraLoiHocSinh[] = [];
  sections.forEach((dang, idx) => {
    const raw = parts[idx] ?? '';
    const n = soCau[dang];
    let items: TraLoiHocSinh[] = [];
    if (dang === 'nhieu_lua_chon') {
      const chars = [...raw.replace(/\s+/g, '').toUpperCase()];
      items = chars.map((c) => (/^[ABCD]$/.test(c) ? c : null));
      chars.forEach((c, i) => {
        if (!/^[ABCD]$/.test(c) && !TRONG.has(c)) canhBao.push(`Phần trắc nghiệm, vị trí ${i + 1}: ký tự "${c}" không hợp lệ, coi như bỏ trống.`);
      });
    } else if (dang === 'dung_sai') {
      const groups = raw.includes(' ') ? raw.split(/\s+/).filter(Boolean) : raw.match(/.{1,4}/gu) ?? [];
      items = groups.map((g, i) => {
        const compact = g.replace(/[,;]/g, '');
        if (TRONG.has(compact)) return null;
        if (!/^[ĐDSTF10\-?_.]{4}$/iu.test(compact)) {
          canhBao.push(`Câu Đúng/Sai thứ ${i + 1}: "${g}" cần đúng 4 ký tự Đ/S.`);
          return null;
        }
        return compact.toUpperCase();
      });
    } else {
      items = raw.split(/[\s;]+/).filter((t) => t !== '').map((t) => (TRONG.has(t) ? null : t));
    }
    if (items.length > n) {
      canhBao.push(`Phần ${dang}: nhập ${items.length} câu, đề chỉ có ${n}; bỏ phần dư.`);
      items = items.slice(0, n);
    }
    while (items.length < n) items.push(null);
    out.push(...items);
  });
  return { traLoi: out, canhBao };
}

export function parseDanhSachLop(text: string): { hocSinh: Array<{ stt: number; hoTen: string }>; canhBao: string[] } {
  const hocSinh: Array<{ stt: number; hoTen: string }> = [];
  const canhBao: string[] = [];
  const seen = new Set<string>();
  let next = 1;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    let stt: number | null = null;
    let ten = '';
    const cols = line.split('\t').map((c) => c.trim()).filter((c) => c !== '');
    if (cols.length >= 2 && /^\d+$/.test(cols[0])) {
      stt = Number(cols[0]);
      ten = cols[1];
    } else if (cols.length >= 2) {
      ten = cols[0];
    } else {
      const m = line.match(/^(\d+)[.)\s-]+(.+)$/u);
      if (m) {
        stt = Number(m[1]);
        ten = m[2];
      } else {
        ten = line;
      }
    }
    ten = ten.normalize('NFC').replace(/\s+/g, ' ').trim();
    if (!ten) continue;
    if (stt === null && /^(stt|số\s*tt|tt)\b|họ\s*(và)?\s*tên/i.test(ten)) continue;
    if (stt !== null && /họ\s*(và)?\s*tên/i.test(ten)) continue;
    const key = ten.toLowerCase();
    if (seen.has(key)) canhBao.push(`Trùng tên: ${ten}`);
    seen.add(key);
    hocSinh.push({ stt: stt ?? next, hoTen: ten });
    next = (stt ?? next) + 1;
  }
  return { hocSinh, canhBao };
}

// ----------------------------------------------------------------------------
// Thống kê
// ----------------------------------------------------------------------------

export interface NguongXepLoai {
  gioi: number;
  kha: number;
  trungBinh: number;
}
export const NGUONG_XEP_LOAI_MAC_DINH: NguongXepLoai = { gioi: 8, kha: 6.5, trungBinh: 5 };

export interface ThongKeCau {
  cauHoiGocId: string;
  soHS: number;
  tiLeDung: number;
  doPhanBiet: number | null;
  phoBienSai: { nhan: string; soHS: number; tyLe: number } | null;
  nghiNhamChung: boolean;
}

export interface ThongKeBai {
  lessonId: string;
  lessonTitle: string;
  tiLeDung: number;
  soCau: number;
}

export interface ThongKeLop {
  soHS: number;
  trungBinh: number;
  trungVi: number;
  doLechChuan: number;
  cao: number;
  thap: number;
  phoDiem: Array<{ tu: number; den: number; soHS: number }>;
  xepLoai: Record<'gioi' | 'kha' | 'trungBinh' | 'yeu', { soHS: number; phanTram: number }>;
  theoCau: ThongKeCau[];
  theoBai: ThongKeBai[];
}

function nhanPhuongAn(q: CauDapAn, chon: string): string {
  const idx = chon.charCodeAt(0) - 65;
  const text = q.phuongAn?.[idx];
  return text ? text.replace(/^[A-D][.)]\s*/, '').trim() : chon;
}

export function thongKeLop(
  daCham: readonly HocSinhDaCham[],
  khoaList: readonly KhoaMaDe[],
  opts: { nguong?: NguongXepLoai; nguongNhamChung?: number } = {},
): ThongKeLop {
  const n = daCham.length;
  const nguong = opts.nguong ?? NGUONG_XEP_LOAI_MAC_DINH;
  const nguongNham = opts.nguongNhamChung ?? 0.3;
  const byCode = new Map(khoaList.map((k) => [k.maDe, k]));
  const scale = (h: HocSinhDaCham) => (h.diemToiDa > 0 ? (h.tong / h.diemToiDa) * 10 : 0);
  const diem10 = daCham.map(scale);
  const tb = n ? diem10.reduce((a, b) => a + b, 0) / n : 0;
  const sorted = [...diem10].sort((a, b) => a - b);
  const trungVi = n ? (n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2) : 0;
  const sd = n ? Math.sqrt(diem10.reduce((s, x) => s + (x - tb) ** 2, 0) / n) : 0;

  const phoDiem = Array.from({ length: 10 }, (_, i) => ({ tu: i, den: i + 1, soHS: 0 }));
  for (const d of diem10) phoDiem[Math.min(9, Math.max(0, Math.floor(d + 1e-9)))].soHS++;

  const xl = { gioi: 0, kha: 0, trungBinh: 0, yeu: 0 };
  for (const d of diem10) {
    if (d + 1e-9 >= nguong.gioi) xl.gioi++;
    else if (d + 1e-9 >= nguong.kha) xl.kha++;
    else if (d + 1e-9 >= nguong.trungBinh) xl.trungBinh++;
    else xl.yeu++;
  }
  const xepLoai = Object.fromEntries(
    Object.entries(xl).map(([k, v]) => [k, { soHS: v, phanTram: n ? Math.round((v / n) * 1000) / 10 : 0 }]),
  ) as ThongKeLop['xepLoai'];

  // Theo câu, gộp theo cauHoiGocId qua các mã đề.
  const order = [...daCham.keys()].sort((a, b) => diem10[b] - diem10[a]);
  const nhom = Math.max(1, Math.round(n * 0.27));
  const top = new Set(order.slice(0, nhom));
  const bottom = new Set(order.slice(n - nhom));
  interface Acc {
    got: number; max: number; topGot: number; topMax: number; botGot: number; botMax: number; soHS: number;
    sai: Map<string, number>;
  }
  const acc = new Map<string, Acc>();
  const baiAcc = new Map<string, { title: string; got: number; max: number; ids: Set<string> }>();
  daCham.forEach((h, hi) => {
    const khoa = byCode.get(h.maDe);
    h.chiTiet.forEach((r, qi) => {
      const q = khoa?.cauHoi[qi];
      const a = acc.get(r.cauHoiGocId) ?? { got: 0, max: 0, topGot: 0, topMax: 0, botGot: 0, botMax: 0, soHS: 0, sai: new Map() };
      a.got += r.diem; a.max += r.diemToiDa; a.soHS++;
      if (top.has(hi)) { a.topGot += r.diem; a.topMax += r.diemToiDa; }
      if (bottom.has(hi)) { a.botGot += r.diem; a.botMax += r.diemToiDa; }
      if (q && q.dang === 'nhieu_lua_chon' && r.trangThai === 'sai' && r.chon) {
        const label = nhanPhuongAn(q, r.chon);
        a.sai.set(label, (a.sai.get(label) ?? 0) + 1);
      }
      acc.set(r.cauHoiGocId, a);
      if (q?.lessonId) {
        const b = baiAcc.get(q.lessonId) ?? { title: q.lessonTitle ?? q.lessonId, got: 0, max: 0, ids: new Set<string>() };
        b.got += r.diem; b.max += r.diemToiDa; b.ids.add(r.cauHoiGocId);
        baiAcc.set(q.lessonId, b);
      }
    });
  });

  const theoCau: ThongKeCau[] = [...acc.entries()].map(([id, a]) => {
    const worst = [...a.sai.entries()].sort((x, y) => y[1] - x[1])[0];
    const phoBienSai = worst ? { nhan: worst[0], soHS: worst[1], tyLe: round4(worst[1] / a.soHS) } : null;
    return {
      cauHoiGocId: id,
      soHS: a.soHS,
      tiLeDung: a.max ? round4(a.got / a.max) : 0,
      doPhanBiet: n >= 6 && a.topMax && a.botMax ? round4(a.topGot / a.topMax - a.botGot / a.botMax) : null,
      phoBienSai,
      nghiNhamChung: !!phoBienSai && phoBienSai.tyLe >= nguongNham,
    };
  });
  const theoBai: ThongKeBai[] = [...baiAcc.entries()]
    .map(([lessonId, b]) => ({ lessonId, lessonTitle: b.title, tiLeDung: b.max ? round4(b.got / b.max) : 0, soCau: b.ids.size }))
    .sort((a, b) => a.tiLeDung - b.tiLeDung);

  return {
    soHS: n,
    trungBinh: round2(tb),
    trungVi: round2(trungVi),
    doLechChuan: round2(sd),
    cao: n ? round2(sorted[n - 1]) : 0,
    thap: n ? round2(sorted[0]) : 0,
    phoDiem,
    xepLoai,
    theoCau,
    theoBai,
  };
}

export interface DeXuatOnBuBai {
  lessonId: string;
  lessonTitle: string;
  tiLeDung: number;
  soCau: number;
}

/** Chia `soCau` câu ôn bù cho các bài có tỉ lệ đúng thấp (nhiều câu hơn cho bài yếu hơn), tổng luôn đúng bằng soCau. */
export function deXuatDeOnBu(
  theoBai: readonly ThongKeBai[],
  opts: { soCau: number; nguongYeu?: number },
): { baiYeu: DeXuatOnBuBai[]; khongCoBaiYeu: boolean } {
  const nguong = opts.nguongYeu ?? 0.5;
  const total = Math.max(0, Math.floor(opts.soCau));
  const weak = theoBai.filter((b) => b.tiLeDung < nguong).sort((a, b) => a.tiLeDung - b.tiLeDung);
  if (!weak.length || total === 0) return { baiYeu: [], khongCoBaiYeu: weak.length === 0 };
  const chosen = weak.slice(0, total);
  const weights = chosen.map((b) => Math.max(0.05, 1 - b.tiLeDung));
  const base = chosen.map(() => 1);
  let left = total - chosen.length;
  const sumW = weights.reduce((a, b) => a + b, 0);
  const quota = weights.map((w) => (w / sumW) * left);
  const floor = quota.map(Math.floor);
  floor.forEach((f, i) => { base[i] += f; });
  left -= floor.reduce((a, b) => a + b, 0);
  const rema = quota.map((q, i) => ({ i, r: q - Math.floor(q) })).sort((a, b) => b.r - a.r || a.i - b.i);
  for (let k = 0; k < left; k++) base[rema[k].i]++;
  return {
    baiYeu: chosen.map((b, i) => ({ lessonId: b.lessonId, lessonTitle: b.lessonTitle, tiLeDung: b.tiLeDung, soCau: base[i] })),
    khongCoBaiYeu: false,
  };
}

// ----------------------------------------------------------------------------
// Xuất bảng điểm
// ----------------------------------------------------------------------------

function csvCell(v: string | number, delimiter: string, decimalComma: boolean): string {
  let s = typeof v === 'number' ? String(v) : v;
  if (typeof v === 'number' && decimalComma) s = s.replace('.', ',');
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (s.includes(delimiter) || /["\r\n]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function bangDiemCsv(
  daCham: readonly HocSinhDaCham[],
  opts: { delimiter?: ';' | ',' | '\t'; decimalComma?: boolean; bom?: boolean; chiTietTungCau?: boolean } = {},
): string {
  const delimiter = opts.delimiter ?? ';';
  const decimalComma = opts.decimalComma ?? delimiter !== ',';
  const maxCau = Math.max(0, ...daCham.map((h) => h.chiTiet.length));
  const head = ['STT', 'Họ và tên', 'Mã đề', 'Tổng điểm', 'Phần I', 'Phần II', 'Phần III', 'Phần IV'];
  if (opts.chiTietTungCau) for (let i = 1; i <= maxCau; i++) head.push(`Câu ${i}`);
  const rows = [head.map((h) => csvCell(h, delimiter, decimalComma)).join(delimiter)];
  daCham.forEach((h, i) => {
    const cells: Array<string | number> = [
      h.stt ?? i + 1, h.hoTen, h.maDe, h.tong,
      h.theoDang.nhieu_lua_chon, h.theoDang.dung_sai, h.theoDang.tra_loi_ngan, h.theoDang.tu_luan,
    ];
    if (opts.chiTietTungCau) for (let k = 0; k < maxCau; k++) cells.push(h.chiTiet[k]?.diem ?? '');
    rows.push(cells.map((c) => csvCell(c, delimiter, decimalComma)).join(delimiter));
  });
  return (opts.bom === false ? '' : '\uFEFF') + rows.join('\r\n') + '\r\n';
}
