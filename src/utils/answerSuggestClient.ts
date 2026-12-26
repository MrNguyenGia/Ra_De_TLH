// Bước 9, phía trình duyệt: gửi các câu thiếu đáp án lên /api/answer-suggest theo từng lô nhỏ,
// ghép đáp án AI đề xuất vào câu (không bao giờ ghi đè đáp án có sẵn) và quản lý duyệt/sửa/chọn ứng viên.

import type { CauHoi, DapAnDoAIDeXuat, MonHoc } from '../types/exam.ts';
import {
  canDeXuatDapAn,
  chiaLoDeXuat,
  chuanHoaDapAnAI,
  type CauCanDapAn,
  type DeXuatMotCau,
  type KetLuanDeXuat,
  type UngVienDapAn,
} from './answerSuggest.ts';
import { chayTheoLo, type DieuKhienChayLo, type KetThucChayLo } from './wizardRun.ts';
import { LoiNhapDe } from './examImportClient.ts';
import type { AnhNhap } from './examImport.ts';
import { chuanHoaDungSai } from './examSegmenter.ts';

export interface TuyChonDeXuat {
  mon: MonHoc;
  kiemChung: boolean;
  vietLoiGiai: boolean;
  rateLimitPerMinute?: number;
}

/** Dựng dữ liệu gửi đi cho một câu. so = vị trí trong danh sách (bắt đầu từ 1) để luôn duy nhất. */
export function taoCauCanDapAn(q: CauHoi, so: number, anhGoc: AnhNhap[] = []): CauCanDapAn {
  return {
    so,
    dang: q.dang,
    noiDung: q.noiDung,
    phuongAn: q.phuongAn,
    ...(q.hinh?.moTaHinh ? { moTaHinh: q.hinh.moTaHinh } : {}),
    ...(q.hinh?.maTikZTuViet ? { maTikZ: q.hinh.maTikZTuViet } : {}),
    ...(anhGoc.length ? { anh: anhGoc } : {}),
  };
}

export function taoBodyDeXuat(cau: CauCanDapAn[], o: TuyChonDeXuat): Record<string, unknown> {
  return {
    mon: o.mon,
    kiemChung: o.kiemChung,
    vietLoiGiai: o.vietLoiGiai,
    rateLimitPerMinute: o.rateLimitPerMinute,
    cau,
  };
}

export interface PhanHoiDeXuat {
  cau: DeXuatMotCau[];
  canhBao: string[];
  soLanGoi: number;
}

export async function guiDeXuatDapAn(
  body: Record<string, unknown>,
  signal?: AbortSignal,
  fetchFn: typeof fetch = fetch,
): Promise<PhanHoiDeXuat> {
  const res = await fetchFn('/api/answer-suggest', {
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
  if (!Array.isArray(d.cau)) throw new LoiNhapDe('Không nhận được đáp án hợp lệ từ máy chủ.');
  return {
    cau: d.cau as DeXuatMotCau[],
    canhBao: Array.isArray(d.canhBao) ? d.canhBao.filter((x): x is string => typeof x === 'string') : [],
    soLanGoi: typeof d.soLanGoi === 'number' ? d.soLanGoi : 0,
  };
}

// ---------- ghép vào câu ----------

const NHAN_KHOP: Record<KetLuanDeXuat, boolean | null> = { khop: true, lech: false, mot_luot: null, khong_giai_duoc: null };

function ghiChuGon(d: Pick<DeXuatMotCau, 'ghiChu'>): string | undefined {
  const s = d.ghiChu.filter(Boolean).join(' ').slice(0, 400);
  return s || undefined;
}

/**
 * Điền đáp án AI đề xuất vào câu. Không đổi gì nếu câu đã có đáp án, hoặc AI chưa có đáp án để điền
 * (hai lượt lệch hoặc không giải được). Lời giải chỉ điền khi câu chưa có lời giải.
 */
export function apDungDeXuat(q: CauHoi, d: DeXuatMotCau, thoiGian: string): CauHoi {
  if (!canDeXuatDapAn(q)) return q;
  const dapAn = chuanHoaDapAnAI(q.dang, d.dapAn);
  if (!dapAn) return q;
  const loiGiai = q.loiGiai?.trim() ? q.loiGiai : d.loiGiai;
  const ai: DapAnDoAIDeXuat = {
    giaTri: dapAn,
    mucTinCay: d.mucTinCay,
    soLuotGiai: d.soLuotGiai,
    khop: NHAN_KHOP[d.ketLuan],
    ...(ghiChuGon(d) ? { ghiChu: ghiChuGon(d) } : {}),
    duyet: false,
    thoiGian,
  };
  return { ...q, dapAn, loiGiai, dapAnAI: ai };
}

/** Thầy cô chọn một trong hai ứng viên khi hai lượt giải lệch nhau. Chọn là duyệt. */
export function chonUngVienDapAn(q: CauHoi, uv: UngVienDapAn, d: Pick<DeXuatMotCau, 'ghiChu'>, thoiGian: string): CauHoi {
  const dapAn = chuanHoaDapAnAI(q.dang, uv.dapAn);
  if (!dapAn) return q;
  const loiGiai = q.loiGiai?.trim() ? q.loiGiai : uv.loiGiai;
  return {
    ...q,
    dapAn,
    loiGiai,
    dapAnAI: {
      giaTri: dapAn,
      mucTinCay: 'thap',
      soLuotGiai: 2,
      khop: false,
      ghiChu: 'Hai lượt AI giải lệch nhau; thầy cô đã chọn đáp án này.',
      duyet: true,
      thoiGian,
    },
  };
}

/** Thầy cô nhập tay đáp án: là đáp án của thầy cô, bỏ nhãn "AI đề xuất". Chuẩn hóa theo dạng câu. */
export function datDapAnThuCong(q: CauHoi, dapAn: string): CauHoi {
  const v = q.dang === 'dung_sai' ? chuanHoaDungSai(dapAn) || String(dapAn).trim() : String(dapAn ?? '').trim();
  const { dapAnAI: _bo, ...con } = q;
  return { ...con, dapAn: q.dang === 'nhieu_lua_chon' ? chuanHoaDapAnAI(q.dang, v) || v : v } as CauHoi;
}

export function boDapAnAI(q: CauHoi): CauHoi {
  const { dapAnAI: _bo, ...con } = q;
  return { ...con, dapAn: '', loiGiai: '' } as CauHoi;
}

export { demChoDuyet, duyetDapAnAI, trangThaiDapAnAI, type TrangThaiDapAnAI } from './answerSuggest.ts';

// ---------- chạy theo lô ----------

export interface MucDeXuat {
  /** Chỉ số câu trong danh sách của màn hình nhập đề. */
  chiSo: number;
  cau: CauCanDapAn;
}

export interface KetQuaChayDeXuat {
  trangThai: KetThucChayLo;
  /** Kết quả theo chỉ số câu, gồm cả các lô đã xong trước khi lỗi hoặc dừng. */
  ketQua: Map<number, DeXuatMotCau>;
  tiepTheo: number;
  tongLo: number;
  loi?: unknown;
  canhBao: string[];
  soLanGoi: number;
}

/** Dựng danh sách mục cần đề xuất từ danh sách câu và tập chỉ số được chọn. */
export function taoMucDeXuat(
  ds: ReadonlyArray<CauHoi>,
  chiSoCan: number[],
  anhCuaCau: (chiSo: number) => AnhNhap[],
): MucDeXuat[] {
  return chiSoCan
    .filter((i) => i >= 0 && i < ds.length && canDeXuatDapAn(ds[i]))
    .map((i) => ({ chiSo: i, cau: taoCauCanDapAn(ds[i], i + 1, anhCuaCau(i)) }));
}

export async function chayDeXuatTheoLo(
  muc: MucDeXuat[],
  tuyChon: TuyChonDeXuat,
  dk: DieuKhienChayLo,
  opts: {
    batDauTu?: number;
    signal?: AbortSignal;
    fetchFn?: typeof fetch;
    onLo?: (ketQuaLo: Map<number, DeXuatMotCau>, chiSoLo: number, tongLo: number) => void;
  } = {},
): Promise<KetQuaChayDeXuat> {
  const lo = chiaLoDeXuat(muc.map((m) => ({ ...m, anh: m.cau.anh })));
  const ketQua = new Map<number, DeXuatMotCau>();
  const canhBao: string[] = [];
  let soLanGoi = 0;
  const r = await chayTheoLo(
    lo,
    opts.batDauTu ?? 0,
    async (l) => {
      const body = taoBodyDeXuat(l.map((m) => m.cau), tuyChon);
      const ph = await guiDeXuatDapAn(body, opts.signal, opts.fetchFn);
      soLanGoi += ph.soLanGoi;
      canhBao.push(...ph.canhBao);
      const theoSo = new Map(ph.cau.map((c) => [c.so, c]));
      const m = new Map<number, DeXuatMotCau>();
      for (const it of l) {
        const c = theoSo.get(it.cau.so);
        if (c) m.set(it.chiSo, c);
      }
      return m;
    },
    dk,
    (m, i) => {
      for (const [k, v] of m) ketQua.set(k, v);
      opts.onLo?.(m, i, lo.length);
    },
  );
  return { trangThai: r.trangThai, ketQua, tiepTheo: r.tiepTheo, tongLo: lo.length, loi: r.loi, canhBao, soLanGoi };
}
