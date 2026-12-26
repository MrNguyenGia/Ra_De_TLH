import type { DangCauHoi, MucDo } from '../types/exam.ts';
import { chuanHoaDapAnTracNghiem, phanTichDungSai } from './questionVerification.ts';

// Bước 4h: phân tích chất lượng đề bằng code, không cần AI.
// Các số mặc định (thời gian mỗi câu, ngưỡng cảnh báo) có thể chỉnh qua tham số.

export interface CauPhanTich {
  id: string;
  dang: DangCauHoi;
  mucDo: MucDo;
  noiDung: string;
  phuongAn?: string[];
  dapAn: string;
  loiGiai?: string;
  lessonId?: string;
  lessonTitle?: string;
  /** Điểm tối đa của câu (nếu có) để kiểm tổng điểm và ước tính thời gian tự luận. */
  diem?: number;
  needsReview?: boolean;
  figureCheck?: { status: 'ok' | 'warn' | 'error' } | null;
  kiemDinh?: { trangThai?: string } | null;
}

export interface BaiHoc {
  id: string;
  title: string;
}

export type MucNghiemTrong = 'loi' | 'canh_bao' | 'goi_y';

export type MaCanhBao =
  | 'dap_an_khong_hop_le'
  | 'dap_an_lech'
  | 'dap_an_dai_bat_thuong'
  | 'phuong_an_trung'
  | 'cau_trung_lap'
  | 'thieu_loi_giai'
  | 'can_duyet'
  | 'hinh_chua_khop'
  | 'tong_diem_lech'
  | 'vuot_thoi_gian'
  | 'chua_phu_bai'
  | 'lech_muc_do';

export interface CanhBao {
  ma: MaCanhBao;
  muc: MucNghiemTrong;
  cauIds: string[];
  thongDiep: string;
}

export interface CauHinhPhanTich {
  /** Thời gian quy định (phút). Bỏ trống thì không so sánh. */
  thoiGianPhut?: number;
  /** Tổng điểm mong đợi, mặc định 10. */
  tongDiem?: number;
  /** Tỉ lệ mục tiêu theo mức độ (tổng ~1), ví dụ {NB: .4, TH: .3, VD: .3}. Khóa là tên mức độ. */
  mucTieuMucDo?: Partial<Record<MucDo, number>>;
  /** Danh sách bài/chương thầy muốn phủ, để tìm bài chưa có câu nào. */
  baiCanPhu?: BaiHoc[];
  phutMoiCau?: Partial<Record<'tn_nhan_biet' | 'tn_thong_hieu' | 'tn_van_dung' | 'tn_van_dung_cao' | 'dung_sai' | 'tra_loi_ngan', number>>;
  phutMoiDiemTuLuan?: number;
  nguongDapAnLech?: number;
  nguongTrungLap?: number;
  dungSaiThoiGian?: number;
}

export const PHUT_MOI_CAU_MAC_DINH = {
  tn_nhan_biet: 1,
  tn_thong_hieu: 1.5,
  tn_van_dung: 2.5,
  tn_van_dung_cao: 3,
  dung_sai: 3,
  tra_loi_ngan: 3,
} as const;

export interface KetQuaPhanTich {
  tongCau: number;
  theoMucDo: Array<{ mucDo: MucDo; soCau: number; phanTram: number; mucTieu?: number }>;
  theoDang: Array<{ dang: DangCauHoi; soCau: number; phanTram: number }>;
  theoBai: Array<{ lessonId: string; lessonTitle: string; soCau: number }>;
  baiChuaPhu: BaiHoc[];
  phanBoDapAnTN: { tong: number; dem: Record<'A' | 'B' | 'C' | 'D', number>; phanTram: Record<'A' | 'B' | 'C' | 'D', number> };
  thoiGian: { uocTinhPhut: number; quyDinhPhut: number | null; chenhLechPhanTram: number | null; theoDang: Record<string, number> };
  tongDiem: number | null;
  canhBao: CanhBao[];
  tomTat: 'tot' | 'can_xem' | 'can_sua';
}

const round1 = (x: number) => Math.round(x * 10) / 10;
const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 1000) / 10 : 0);

function plain(s: string): string {
  return s.replace(/\$/g, '').replace(/\\[a-zA-Z]+/g, ' ').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
}

function gramsOf(text: string): Set<string> {
  const t = plain(text)
    .toLowerCase()
    .replace(/[0-9]+([.,][0-9]+)?/g, '#')
    .replace(/[^\p{L}#\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = t.split(' ').filter(Boolean);
  const out = new Set<string>();
  for (let i = 0; i + 2 < words.length; i++) out.add(words.slice(i, i + 3).join(' '));
  if (out.size === 0) words.forEach((w) => out.add(w));
  return out;
}

export function doTuongTu(a: string, b: string): number {
  const A = gramsOf(a);
  const B = gramsOf(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter);
}

function phutCho(q: CauPhanTich, cfg: Required<Pick<CauHinhPhanTich, 'phutMoiDiemTuLuan'>> & CauHinhPhanTich): number {
  const m = { ...PHUT_MOI_CAU_MAC_DINH, ...(cfg.phutMoiCau ?? {}) };
  switch (q.dang) {
    case 'nhieu_lua_chon':
      if (q.mucDo === 'Nhận biết') return m.tn_nhan_biet;
      if (q.mucDo === 'Thông hiểu') return m.tn_thong_hieu;
      if (q.mucDo === 'Vận dụng') return m.tn_van_dung;
      return m.tn_van_dung_cao;
    case 'dung_sai':
      return m.dung_sai;
    case 'tra_loi_ngan':
      return m.tra_loi_ngan;
    case 'tu_luan':
      return (q.diem ?? 1) * cfg.phutMoiDiemTuLuan;
  }
}

function cleanOption(s: string): string {
  return plain(s).replace(/^[A-Da-d][.)]\s*/, '').toLowerCase();
}

export function phanTichDe(
  cauHoi: readonly CauPhanTich[],
  cauHinh: CauHinhPhanTich = {},
): KetQuaPhanTich {
  const cfg = { phutMoiDiemTuLuan: 5, nguongDapAnLech: 0.4, nguongTrungLap: 0.8, dungSaiThoiGian: 0.1, tongDiem: 10, ...cauHinh };
  const n = cauHoi.length;
  const canhBao: CanhBao[] = [];
  const add = (ma: MaCanhBao, muc: MucNghiemTrong, cauIds: string[], thongDiep: string) =>
    canhBao.push({ ma, muc, cauIds, thongDiep });

  const mucDoThuTu: MucDo[] = ['Nhận biết', 'Thông hiểu', 'Vận dụng', 'Vận dụng cao'];
  const theoMucDo = mucDoThuTu.map((mucDo) => {
    const soCau = cauHoi.filter((q) => q.mucDo === mucDo).length;
    return { mucDo, soCau, phanTram: pct(soCau, n), mucTieu: cfg.mucTieuMucDo?.[mucDo] };
  });
  if (cfg.mucTieuMucDo && n > 0) {
    for (const r of theoMucDo) {
      if (r.mucTieu === undefined) continue;
      const lech = r.phanTram - r.mucTieu * 100;
      if (Math.abs(lech) > 10) {
        add('lech_muc_do', 'canh_bao', [], `${r.mucDo}: ${r.phanTram}% so với mục tiêu ${Math.round(r.mucTieu * 100)}% (lệch ${round1(lech)} điểm %).`);
      }
    }
  }

  const dangList: DangCauHoi[] = ['nhieu_lua_chon', 'dung_sai', 'tra_loi_ngan', 'tu_luan'];
  const theoDang = dangList.map((dang) => {
    const soCau = cauHoi.filter((q) => q.dang === dang).length;
    return { dang, soCau, phanTram: pct(soCau, n) };
  });

  const baiMap = new Map<string, { lessonTitle: string; soCau: number }>();
  for (const q of cauHoi) {
    if (!q.lessonId) continue;
    const cur = baiMap.get(q.lessonId) ?? { lessonTitle: q.lessonTitle ?? q.lessonId, soCau: 0 };
    cur.soCau++;
    baiMap.set(q.lessonId, cur);
  }
  const theoBai = [...baiMap.entries()].map(([lessonId, v]) => ({ lessonId, ...v })).sort((a, b) => b.soCau - a.soCau);
  const baiChuaPhu = (cfg.baiCanPhu ?? []).filter((b) => !baiMap.has(b.id));
  if (baiChuaPhu.length) {
    add('chua_phu_bai', 'canh_bao', [], `Chưa có câu nào cho: ${baiChuaPhu.map((b) => b.title).join('; ')}.`);
  }

  // Đáp án trắc nghiệm: hợp lệ, phân bố, độ dài.
  const dem = { A: 0, B: 0, C: 0, D: 0 };
  const tn = cauHoi.filter((q) => q.dang === 'nhieu_lua_chon');
  for (const q of tn) {
    const letter = chuanHoaDapAnTracNghiem(q.dapAn ?? '');
    if (!/^[ABCD]$/.test(letter)) {
      add('dap_an_khong_hop_le', 'loi', [q.id], `Câu ${q.id}: đáp án "${q.dapAn}" không phải A, B, C hoặc D.`);
      continue;
    }
    dem[letter as 'A' | 'B' | 'C' | 'D']++;
    const opts = q.phuongAn ?? [];
    if (opts.length !== 4) {
      add('dap_an_khong_hop_le', 'loi', [q.id], `Câu ${q.id}: cần đúng 4 phương án (đang có ${opts.length}).`);
      continue;
    }
    const cleaned = opts.map(cleanOption);
    if (new Set(cleaned).size < 4) add('phuong_an_trung', 'loi', [q.id], `Câu ${q.id}: có phương án trùng nhau.`);
    const idx = letter.charCodeAt(0) - 65;
    const others = cleaned.filter((_, i) => i !== idx);
    const avg = others.reduce((s, o) => s + o.length, 0) / 3;
    if (cleaned[idx].length >= avg * 1.5 && cleaned[idx].length - avg >= 12) {
      add('dap_an_dai_bat_thuong', 'goi_y', [q.id], `Câu ${q.id}: phương án đúng dài hơn hẳn các phương án còn lại, học sinh dễ đoán.`);
    }
  }
  const tongTN = tn.length;
  const hopLe = dem.A + dem.B + dem.C + dem.D;
  const phanTram = {
    A: pct(dem.A, hopLe), B: pct(dem.B, hopLe), C: pct(dem.C, hopLe), D: pct(dem.D, hopLe),
  };
  if (hopLe >= 5) {
    for (const k of ['A', 'B', 'C', 'D'] as const) {
      if (dem[k] / hopLe > cfg.nguongDapAnLech) {
        add('dap_an_lech', 'canh_bao', [], `Đáp án ${k} chiếm ${phanTram[k]}% số câu trắc nghiệm (${dem[k]}/${hopLe}).`);
      }
    }
  }

  // Đúng/Sai và trả lời ngắn: kiểm tra định dạng đáp án.
  for (const q of cauHoi) {
    if (q.dang === 'dung_sai') {
      const flags = phanTichDungSai(q.dapAn ?? '');
      if (flags.some((f) => f === null)) add('dap_an_khong_hop_le', 'loi', [q.id], `Câu ${q.id}: đáp án Đúng/Sai chưa đủ 4 ý a, b, c, d.`);
    } else if (q.dang === 'tra_loi_ngan' && !String(q.dapAn ?? '').trim()) {
      add('dap_an_khong_hop_le', 'loi', [q.id], `Câu ${q.id}: thiếu đáp án trả lời ngắn.`);
    }
  }

  // Câu trùng lặp.
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (cauHoi[i].dang !== cauHoi[j].dang) continue;
      if (doTuongTu(cauHoi[i].noiDung, cauHoi[j].noiDung) >= cfg.nguongTrungLap) {
        add('cau_trung_lap', 'canh_bao', [cauHoi[i].id, cauHoi[j].id], `Câu ${cauHoi[i].id} và ${cauHoi[j].id} có nội dung rất giống nhau.`);
      }
    }
  }

  const thieuLG = cauHoi.filter((q) => !String(q.loiGiai ?? '').trim()).map((q) => q.id);
  if (thieuLG.length) add('thieu_loi_giai', 'goi_y', thieuLG, `${thieuLG.length} câu chưa có lời giải.`);

  const canDuyet = cauHoi
    .filter((q) => q.needsReview || q.figureCheck?.status === 'warn' || q.kiemDinh?.trangThai === 'lech' || q.kiemDinh?.trangThai === 'nghi_ngo')
    .map((q) => q.id);
  if (canDuyet.length) add('can_duyet', 'canh_bao', canDuyet, `${canDuyet.length} câu còn cờ "Cần duyệt" hoặc kiểm định nghi ngờ.`);
  const hinhLoi = cauHoi.filter((q) => q.figureCheck?.status === 'error').map((q) => q.id);
  if (hinhLoi.length) add('hinh_chua_khop', 'loi', hinhLoi, `${hinhLoi.length} câu có hình chưa khớp đề.`);

  // Thời gian.
  const theoDangPhut: Record<string, number> = {};
  let tong = 0;
  for (const q of cauHoi) {
    const p = phutCho(q, cfg);
    tong += p;
    theoDangPhut[q.dang] = round1((theoDangPhut[q.dang] ?? 0) + p);
  }
  tong = round1(tong);
  const quyDinh = cfg.thoiGianPhut ?? null;
  const chenh = quyDinh ? round1(((tong - quyDinh) / quyDinh) * 100) : null;
  if (quyDinh && tong > quyDinh * (1 + cfg.dungSaiThoiGian)) {
    add('vuot_thoi_gian', 'canh_bao', [], `Ước tính ${tong} phút, vượt thời gian quy định ${quyDinh} phút (${chenh}%).`);
  }

  // Tổng điểm.
  const coDiem = cauHoi.length > 0 && cauHoi.every((q) => typeof q.diem === 'number');
  const tongDiem = coDiem ? Math.round(cauHoi.reduce((s, q) => s + (q.diem ?? 0), 0) * 1000) / 1000 : null;
  if (tongDiem !== null && Math.abs(tongDiem - cfg.tongDiem) > 1e-6) {
    add('tong_diem_lech', 'loi', [], `Tổng điểm là ${tongDiem}, cần ${cfg.tongDiem}.`);
  }

  const coLoi = canhBao.some((c) => c.muc === 'loi');
  const coCB = canhBao.some((c) => c.muc === 'canh_bao');
  return {
    tongCau: n,
    theoMucDo,
    theoDang,
    theoBai,
    baiChuaPhu,
    phanBoDapAnTN: { tong: tongTN, dem, phanTram },
    thoiGian: { uocTinhPhut: tong, quyDinhPhut: quyDinh, chenhLechPhanTram: chenh, theoDang: theoDangPhut },
    tongDiem,
    canhBao,
    tomTat: coLoi ? 'can_sua' : coCB ? 'can_xem' : 'tot',
  };
}
