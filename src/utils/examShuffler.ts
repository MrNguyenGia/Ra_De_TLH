import type {
  CauHinhTronDe,
  CauHoi,
  CauHoiTrongMaDe,
  DangCauHoi,
  DongBangDapAn,
  HinhCauHoi,
  MaDeDaTron,
  MaMauCauTrucDe,
  MauCauTrucDe,
  MucDo,
  PhanCauTrucDe,
  PhanDeDaTron,
} from '../types/exam.ts';
import {
  DANH_SACH_DANG_CAU_HO,
  DANH_SACH_MUC_DO,
  taoFigureTuHinh,
} from './questionSchema.ts';
import { phanTichDungSai, chuanHoaDapAnTracNghiem } from './questionVerification.ts';
import {
  apDungBienThe,
  makeVariants,
  type ParamInstance,
} from './paramVariants.ts';

export const TEN_PHAN_DE_THI: Record<DangCauHoi, string> = {
  nhieu_lua_chon: 'Phần I. Trắc nghiệm nhiều lựa chọn',
  dung_sai: 'Phần II. Trắc nghiệm Đúng / Sai',
  tra_loi_ngan: 'Phần III. Trả lời ngắn',
  tu_luan: 'Phần IV. Tự luận',
};

export const TEN_PHAN_NGAN: Record<DangCauHoi, string> = {
  nhieu_lua_chon: 'I. TNKQ',
  dung_sai: 'II. Đ/S',
  tra_loi_ngan: 'III. TLN',
  tu_luan: 'IV. Tự luận',
};

export const TY_LE_CHAM_DUNG_SAI = [
  { soY: 1, phanTram: 10, tyLe: 0.1 },
  { soY: 2, phanTram: 25, tyLe: 0.25 },
  { soY: 3, phanTram: 50, tyLe: 0.5 },
  { soY: 4, phanTram: 100, tyLe: 1.0 },
] as const;

export const MAU_CAU_TRUC_DE: MauCauTrucDe[] = [
  {
    ma: 'tn_toan_12_4_6',
    ten: 'TN Toán (12/4/6)',
    moTa: '12 câu nhiều lựa chọn (3đ) · 4 câu Đúng/Sai (4đ) · 6 câu trả lời ngắn (3đ)',
    phan: {
      nhieu_lua_chon: { dang: 'nhieu_lua_chon', soCau: 12, diemPhan: 3 },
      dung_sai: { dang: 'dung_sai', soCau: 4, diemPhan: 4 },
      tra_loi_ngan: { dang: 'tra_loi_ngan', soCau: 6, diemPhan: 3 },
      tu_luan: { dang: 'tu_luan', soCau: 0, diemPhan: 0 },
    },
  },
  {
    ma: 'tn_li_hoa_18_4_6',
    ten: 'TN Lí-Hóa (18/4/6)',
    moTa: '18 câu nhiều lựa chọn (4,5đ) · 4 câu Đúng/Sai (4đ) · 6 câu trả lời ngắn (1,5đ)',
    phan: {
      nhieu_lua_chon: { dang: 'nhieu_lua_chon', soCau: 18, diemPhan: 4.5 },
      dung_sai: { dang: 'dung_sai', soCau: 4, diemPhan: 4 },
      tra_loi_ngan: { dang: 'tra_loi_ngan', soCau: 6, diemPhan: 1.5 },
      tu_luan: { dang: 'tu_luan', soCau: 0, diemPhan: 0 },
    },
  },
  {
    ma: 'ty_le_3_2_2_3',
    ten: '3-2-2-3',
    moTa: 'Nhiều lựa chọn 3đ · Đúng/Sai 2đ · Trả lời ngắn 2đ · Tự luận 3đ',
    phan: {
      nhieu_lua_chon: { dang: 'nhieu_lua_chon', soCau: 12, diemPhan: 3 },
      dung_sai: { dang: 'dung_sai', soCau: 2, diemPhan: 2 },
      tra_loi_ngan: { dang: 'tra_loi_ngan', soCau: 4, diemPhan: 2 },
      tu_luan: { dang: 'tu_luan', soCau: 3, diemPhan: 3 },
    },
  },
  {
    ma: 'ty_le_7_3',
    ten: '7-3',
    moTa: '7 điểm trắc nghiệm (28 câu) · 3 điểm tự luận (3 câu)',
    phan: {
      nhieu_lua_chon: { dang: 'nhieu_lua_chon', soCau: 28, diemPhan: 7 },
      dung_sai: { dang: 'dung_sai', soCau: 0, diemPhan: 0 },
      tra_loi_ngan: { dang: 'tra_loi_ngan', soCau: 0, diemPhan: 0 },
      tu_luan: { dang: 'tu_luan', soCau: 3, diemPhan: 3 },
    },
  },
  {
    ma: 'trac_nghiem_100',
    ten: '100% trắc nghiệm',
    moTa: '40 câu trắc nghiệm nhiều lựa chọn (10 điểm)',
    phan: {
      nhieu_lua_chon: { dang: 'nhieu_lua_chon', soCau: 40, diemPhan: 10 },
      dung_sai: { dang: 'dung_sai', soCau: 0, diemPhan: 0 },
      tra_loi_ngan: { dang: 'tra_loi_ngan', soCau: 0, diemPhan: 0 },
      tu_luan: { dang: 'tu_luan', soCau: 0, diemPhan: 0 },
    },
  },
  {
    ma: 'tuy_chinh',
    ten: 'Tùy chỉnh',
    moTa: 'Tự điều chỉnh số câu và điểm từng phần (tổng điểm bằng 10)',
    phan: {
      nhieu_lua_chon: { dang: 'nhieu_lua_chon', soCau: 1, diemPhan: 2.5 },
      dung_sai: { dang: 'dung_sai', soCau: 1, diemPhan: 2.5 },
      tra_loi_ngan: { dang: 'tra_loi_ngan', soCau: 1, diemPhan: 2.5 },
      tu_luan: { dang: 'tu_luan', soCau: 1, diemPhan: 2.5 },
    },
  },
];

export function taoPhanTuMau(ma: MaMauCauTrucDe): Record<DangCauHoi, PhanCauTrucDe> {
  const found =
    MAU_CAU_TRUC_DE.find((m) => m.ma === ma) || MAU_CAU_TRUC_DE[0];
  return {
    nhieu_lua_chon: { ...found.phan.nhieu_lua_chon },
    dung_sai: { ...found.phan.dung_sai },
    tra_loi_ngan: { ...found.phan.tra_loi_ngan },
    tu_luan: { ...found.phan.tu_luan },
  };
}

/**
 * Builds a valid 10-point structure matching the counts currently present in the question bank.
 */
export function taoCauTrucKhopNganHang(
  questions: CauHoi[],
): Record<DangCauHoi, PhanCauTrucDe> {
  const counts: Record<DangCauHoi, number> = {
    nhieu_lua_chon: 0,
    dung_sai: 0,
    tra_loi_ngan: 0,
    tu_luan: 0,
  };
  for (const q of questions) {
    counts[q.dang] = (counts[q.dang] || 0) + 1;
  }

  const activeTypes = DANH_SACH_DANG_CAU_HO.filter((d) => counts[d] > 0);
  if (activeTypes.length === 0) {
    return taoPhanTuMau('tuy_chinh');
  }

  // Distribute 10 points cleanly across active parts so sum === 10
  const basePoints = Math.floor((1000 / activeTypes.length)) / 100;
  const result = taoPhanTuMau('tuy_chinh');
  let allocated = 0;

  DANH_SACH_DANG_CAU_HO.forEach((dang) => {
    result[dang] = { dang, soCau: counts[dang], diemPhan: 0 };
  });

  activeTypes.forEach((dang, idx) => {
    if (idx === activeTypes.length - 1) {
      const rem = Math.round((10 - allocated) * 1000) / 1000;
      result[dang].diemPhan = rem;
    } else {
      result[dang].diemPhan = basePoints;
      allocated = Math.round((allocated + basePoints) * 1000) / 1000;
    }
  });

  return result;
}

export function taoCauHinhTronDeMacDinh(questions: CauHoi[] = []): CauHinhTronDe {
  const hasQuestions = questions.length > 0;
  return {
    maMauCauTruc: hasQuestions ? 'tuy_chinh' : 'tn_toan_12_4_6',
    phan: hasQuestions
      ? taoCauTrucKhopNganHang(questions)
      : taoPhanTuMau('tn_toan_12_4_6'),
    soMaDe: 4,
    maDeBatDau: 101,
    hatGiong: 'DE2026',
    tronCau: true,
    tronPhuongAn: true,
    tronYDungSai: true,
    giuTheoMucDo: false,
    giuNhomChungHinh: true,
    cauGhimIds: [],
    dungBienTheSoLieu: false,
  };
}

/**
 * True/False partial scoring rule:
 * 1 correct statement -> 10%
 * 2 correct statements -> 25%
 * 3 correct statements -> 50%
 * 4 correct statements -> 100%
 */
export function tinhDiemDungSai(
  soYChinhXac: number,
  diemToiDaCau: number,
): number {
  const safeMax = Math.max(0, diemToiDaCau);
  const rounded = Math.floor(soYChinhXac);
  let factor = 0;
  if (rounded === 1) factor = 0.1;
  else if (rounded === 2) factor = 0.25;
  else if (rounded === 3) factor = 0.5;
  else if (rounded >= 4) factor = 1;
  return Math.round(safeMax * factor * 10000) / 10000;
}

export function tinhTongDiemCauTruc(
  phan: Record<DangCauHoi, PhanCauTrucDe>,
): number {
  const sum = DANH_SACH_DANG_CAU_HO.reduce((acc, dang) => {
    const val = Number(phan[dang]?.diemPhan || 0);
    return acc + (Number.isFinite(val) ? val : 0);
  }, 0);
  return Math.round(sum * 1000) / 1000;
}

export function tinhTongSoCauCauTruc(
  phan: Record<DangCauHoi, PhanCauTrucDe>,
): number {
  return DANH_SACH_DANG_CAU_HO.reduce((acc, dang) => {
    const val = Math.max(0, Math.floor(Number(phan[dang]?.soCau || 0)));
    return acc + val;
  }, 0);
}

export function kiemTraCauHinhTronDe(
  config: CauHinhTronDe,
  questions: CauHoi[],
): { hopLe: boolean; loi?: string; tongDiem: number; tongCau: number } {
  const tongDiem = tinhTongDiemCauTruc(config.phan);
  const tongCau = tinhTongSoCauCauTruc(config.phan);

  if (!config.hatGiong || !config.hatGiong.trim()) {
    return {
      hopLe: false,
      loi: 'Vui lòng nhập mã hạt giống (Seed) để trộn đề có thể tái lập.',
      tongDiem,
      tongCau,
    };
  }

  if (config.soMaDe < 1 || config.soMaDe > 24 || !Number.isFinite(config.soMaDe)) {
    return {
      hopLe: false,
      loi: 'Số mã đề phải nằm trong khoảng từ 1 đến 24.',
      tongDiem,
      tongCau,
    };
  }

  if (tongCau <= 0) {
    return {
      hopLe: false,
      loi: 'Tổng số câu trong cấu trúc đề phải lớn hơn 0.',
      tongDiem,
      tongCau,
    };
  }

  if (Math.abs(tongDiem - 10) > 1e-6) {
    return {
      hopLe: false,
      loi: `Tổng điểm các phần phải bằng 10 (hiện tại là ${tongDiem}).`,
      tongDiem,
      tongCau,
    };
  }

  const availableByType: Record<DangCauHoi, number> = {
    nhieu_lua_chon: 0,
    dung_sai: 0,
    tra_loi_ngan: 0,
    tu_luan: 0,
  };
  for (const q of questions) {
    availableByType[q.dang] = (availableByType[q.dang] || 0) + 1;
  }

  for (const dang of DANH_SACH_DANG_CAU_HO) {
    const part = config.phan[dang];
    const soCau = Math.max(0, Math.floor(Number(part?.soCau || 0)));
    const diem = Number(part?.diemPhan || 0);
    if (diem < 0 || !Number.isFinite(diem)) {
      return {
        hopLe: false,
        loi: `Điểm của ${TEN_PHAN_DE_THI[dang]} không được âm.`,
        tongDiem,
        tongCau,
      };
    }
    if (soCau === 0 && diem > 0) {
      return {
        hopLe: false,
        loi: `${TEN_PHAN_DE_THI[dang]} đang có ${diem} điểm nhưng số câu bằng 0.`,
        tongDiem,
        tongCau,
      };
    }
    if (soCau > 0 && diem <= 0) {
      return {
        hopLe: false,
        loi: `${TEN_PHAN_DE_THI[dang]} có ${soCau} câu nhưng chưa có điểm (> 0).`,
        tongDiem,
        tongCau,
      };
    }
    if (soCau > availableByType[dang]) {
      return {
        hopLe: false,
        loi: `${TEN_PHAN_DE_THI[dang]} cần ${soCau} câu nhưng danh sách hiện chỉ có ${availableByType[dang]} câu.`,
        tongDiem,
        tongCau,
      };
    }
  }

  return { hopLe: true, tongDiem, tongCau };
}

// ==================== DETERMINISTIC SEEDED PRNG ====================

/**
 * xmur3 string hash -> 32-bit seed state
 */
export function hashStringToSeed(str: string): number {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * Mulberry32 deterministic PRNG returning values in [0, 1)
 */
export function taoBoSinhSoNgauNhien(seedText: string): () => number {
  let state = hashStringToSeed(seedText);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function tronMangCoHatGiong<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function taoHatGiongNgauNhien(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'MD-';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

// ==================== FIGURE GROUPING HELPERS ====================

function chuanHoaGiaTriSort(obj: Record<string, unknown>): string {
  const keys = Object.keys(obj).sort();
  const normalized: Record<string, unknown> = {};
  for (const k of keys) {
    normalized[k] = obj[k];
  }
  return JSON.stringify(normalized);
}

/**
 * Returns a canonical signature for a question's diagram so questions sharing the
 * exact same diagram (same template + params or identical custom TikZ) stay grouped.
 */
export function layKhoaNhomHinh(hinh: HinhCauHoi | null | undefined): string | null {
  if (!hinh) return null;
  if (hinh.maTikZTuViet && hinh.maTikZTuViet.trim()) {
    return `CUSTOM:${hinh.maTikZTuViet.replace(/\s+/g, ' ').trim()}`;
  }
  if (!hinh.maMau) return null;
  return `${hinh.maMau}:${chuanHoaGiaTriSort(hinh.thongSo || {})}`;
}

export function demNhomHinhTrongDanhSach(questions: CauHoi[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const q of questions) {
    const key = layKhoaNhomHinh(q.hinh);
    if (key) {
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }
  return counts;
}

// ==================== OPTION & STATEMENT SHUFFLING ====================

function xoaTienToPhuongAn(text: string): string {
  return text.replace(/^[A-Da-d]\s*[\.\)\:\-]\s*/, '').trim();
}

export function taoLichDapAnCanBang(
  soCauMC: number,
  rng: () => number,
): Array<'A' | 'B' | 'C' | 'D'> {
  if (soCauMC <= 0) return [];
  const letters: Array<'A' | 'B' | 'C' | 'D'> = ['A', 'B', 'C', 'D'];
  const startOffset = Math.floor(rng() * 4);
  const rotated = [...letters.slice(startOffset), ...letters.slice(0, startOffset)];
  const pool: Array<'A' | 'B' | 'C' | 'D'> = [];
  for (let i = 0; i < soCauMC; i++) {
    pool.push(rotated[i % 4]);
  }
  return tronMangCoHatGiong(pool, rng);
}

export function tronPhuongAnCauHoi(
  cauHoi: CauHoi,
  rng: () => number,
  options: {
    tronPhuongAn: boolean;
    tronYDungSai: boolean;
    targetLetter?: 'A' | 'B' | 'C' | 'D';
  },
): { phuongAn: string[]; dapAn: string; saiLam?: Record<string, string> } {
  if (cauHoi.dang === 'nhieu_lua_chon') {
    const opts = cauHoi.phuongAn.slice(0, 4);
    if (!options.tronPhuongAn || opts.length < 2) {
      return {
        phuongAn: [...opts],
        dapAn: chuanHoaDapAnTracNghiem(cauHoi.dapAn) || cauHoi.dapAn,
        ...(cauHoi.saiLam ? { saiLam: { ...cauHoi.saiLam } } : {}),
      };
    }

    const letters: Array<'A' | 'B' | 'C' | 'D'> = ['A', 'B', 'C', 'D'];
    const currentAnswerLetter = chuanHoaDapAnTracNghiem(cauHoi.dapAn);
    const tagged = opts.map((text, idx) => ({
      cleanText: xoaTienToPhuongAn(text),
      isCorrect: letters[idx] === currentAnswerLetter,
      saiLamText: cauHoi.saiLam?.[String(idx)],
    }));

    const buildSaiLamMap = (items: typeof tagged): Record<string, string> | undefined => {
      if (!cauHoi.saiLam) return undefined;
      const out: Record<string, string> = {};
      items.forEach((item, idx) => {
        if (item.saiLamText) out[String(idx)] = item.saiLamText;
      });
      return Object.keys(out).length > 0 ? out : undefined;
    };

    const correctItem = tagged.find((t) => t.isCorrect);
    if (options.targetLetter && correctItem && opts.length === 4) {
      const targetIdx = letters.indexOf(options.targetLetter);
      if (targetIdx >= 0) {
        const distractors = tronMangCoHatGiong(
          tagged.filter((t) => !t.isCorrect),
          rng,
        );
        const arrangedItems: typeof tagged = [];
        let dPtr = 0;
        for (let i = 0; i < 4; i++) {
          if (i === targetIdx) {
            arrangedItems.push(correctItem);
          } else {
            const d = distractors[dPtr++];
            if (d) arrangedItems.push(d);
            else arrangedItems.push({ cleanText: '', isCorrect: false, saiLamText: undefined });
          }
        }
        const remapped = buildSaiLamMap(arrangedItems);
        return {
          phuongAn: arrangedItems.map((it) => it.cleanText),
          dapAn: letters[targetIdx],
          ...(remapped ? { saiLam: remapped } : {}),
        };
      }
    }

    const shuffled = tronMangCoHatGiong(tagged, rng);
    const newAnswerIdx = shuffled.findIndex((item) => item.isCorrect);
    const remapped = buildSaiLamMap(shuffled);
    return {
      phuongAn: shuffled.map((item) => item.cleanText),
      dapAn: newAnswerIdx >= 0 ? letters[newAnswerIdx] : currentAnswerLetter,
      ...(remapped ? { saiLam: remapped } : {}),
    };
  }

  if (cauHoi.dang === 'dung_sai') {
    const opts = cauHoi.phuongAn.slice(0, 4);
    const parsedFlags = phanTichDungSai(cauHoi.dapAn);
    const labels = ['a', 'b', 'c', 'd'];

    if (!options.tronYDungSai || opts.length < 2) {
      const normalizedAns = labels
        .slice(0, opts.length)
        .map((lbl, idx) => `${lbl}: ${parsedFlags[idx] === false ? 'Sai' : 'Đúng'}`)
        .join(', ');
      return {
        phuongAn: opts.map((t, idx) => `${labels[idx]}) ${xoaTienToPhuongAn(t)}`),
        dapAn: parsedFlags.some((v) => v !== null) ? normalizedAns : cauHoi.dapAn,
      };
    }

    const tagged = opts.map((text, idx) => ({
      cleanText: xoaTienToPhuongAn(text),
      isTrue: parsedFlags[idx] ?? false,
    }));
    const shuffled = tronMangCoHatGiong(tagged, rng);
    return {
      phuongAn: shuffled.map((item, idx) => `${labels[idx]}) ${item.cleanText}`),
      dapAn: shuffled
        .map((item, idx) => `${labels[idx]}: ${item.isTrue ? 'Đúng' : 'Sai'}`)
        .join(', '),
    };
  }

  return {
    phuongAn: [...cauHoi.phuongAn],
    dapAn: cauHoi.dapAn,
  };
}

/**
 * Balances A/B/C/D correct-answer distribution (around 15-35% each)
 * across all multiple-choice questions in a question bank without reordering questions.
 */
export function canBangDapAnTracNghiem(
  questions: CauHoi[],
  seed = 'CANBANG-AD',
): CauHoi[] {
  const mcCount = questions.filter((q) => q.dang === 'nhieu_lua_chon').length;
  if (mcCount === 0) return questions;

  const scheduleRng = taoBoSinhSoNgauNhien(`${seed}::schedule::${mcCount}`);
  const schedule = taoLichDapAnCanBang(mcCount, scheduleRng);
  let mcPtr = 0;

  return questions.map((q) => {
    if (q.dang !== 'nhieu_lua_chon') return q;
    const targetLetter = schedule[mcPtr++];
    const optRng = taoBoSinhSoNgauNhien(`${seed}::q::${q.id}::${mcPtr}`);
    const { phuongAn, dapAn, saiLam } = tronPhuongAnCauHoi(q, optRng, {
      tronPhuongAn: true,
      tronYDungSai: false,
      targetLetter,
    });
    return {
      ...q,
      phuongAn,
      dapAn,
      ...(saiLam ? { saiLam } : {}),
    };
  });
}

// ==================== QUESTION ORDERING WITH CONSTRAINTS ====================

function mucDoRank(mucDo: MucDo): number {
  const idx = DANH_SACH_MUC_DO.indexOf(mucDo);
  return idx >= 0 ? idx : 0;
}

interface QuestionUnit {
  items: CauHoi[];
  rank: number;
}

function buildUnits(
  unpinned: CauHoi[],
  giuNhomChungHinh: boolean,
  rng: () => number,
  tronCau: boolean,
): QuestionUnit[] {
  if (!giuNhomChungHinh) {
    return unpinned.map((q) => ({ items: [q], rank: mucDoRank(q.mucDo) }));
  }

  const groupMap = new Map<string, CauHoi[]>();
  const units: QuestionUnit[] = [];

  for (const q of unpinned) {
    const key = layKhoaNhomHinh(q.hinh);
    if (key) {
      const existing = groupMap.get(key);
      if (existing) {
        existing.push(q);
      } else {
        const list = [q];
        groupMap.set(key, list);
        units.push({ items: list, rank: mucDoRank(q.mucDo) });
      }
    } else {
      units.push({ items: [q], rank: mucDoRank(q.mucDo) });
    }
  }

  // If difficulty ordering is active inside units too, keep unit rank as min difficulty in group
  for (const u of units) {
    if (u.items.length > 1) {
      u.rank = Math.min(...u.items.map((q) => mucDoRank(q.mucDo)));
      // Note: keep internal relative order of shared-figure questions intact, or leave deterministic
      if (!tronCau) {
        // already in original order
      }
    }
  }
  void rng;
  return units;
}

function sapXepCauHoiTrongPhan(
  poolInPart: CauHoi[],
  soCauCanLay: number,
  config: CauHinhTronDe,
  rng: () => number,
): CauHoi[] {
  if (soCauCanLay <= 0 || poolInPart.length === 0) return [];

  const pinnedSet = new Set(config.cauGhimIds);
  const pinnedOriginalPositions = new Map<string, number>();
  poolInPart.forEach((q, idx) => {
    if (pinnedSet.has(q.id)) {
      pinnedOriginalPositions.set(q.id, idx);
    }
  });

  // Select exactly soCauCanLay questions: pinned first (up to soCauCanLay), then unpinned
  const pinnedList = poolInPart.filter((q) => pinnedSet.has(q.id)).slice(0, soCauCanLay);
  const unpinnedPool = poolInPart.filter((q) => !pinnedSet.has(q.id));
  const neededUnpinned = Math.max(0, soCauCanLay - pinnedList.length);

  // If pool has more unpinned questions than needed and tronCau is true, select deterministically with rng
  let selectedUnpinned: CauHoi[];
  if (neededUnpinned >= unpinnedPool.length) {
    selectedUnpinned = [...unpinnedPool];
  } else if (config.tronCau) {
    // When giuNhomChungHinh is true, prefer selecting whole figure groups cleanly
    const allUnits = buildUnits(unpinnedPool, config.giuNhomChungHinh, rng, config.tronCau);
    const shuffledUnits = tronMangCoHatGiong(allUnits, rng);
    const picked: CauHoi[] = [];
    for (const unit of shuffledUnits) {
      if (picked.length + unit.items.length <= neededUnpinned) {
        picked.push(...unit.items);
      }
      if (picked.length >= neededUnpinned) break;
    }
    if (picked.length < neededUnpinned) {
      const pickedIds = new Set(picked.map((q) => q.id));
      for (const q of unpinnedPool) {
        if (!pickedIds.has(q.id)) {
          picked.push(q);
          pickedIds.add(q.id);
          if (picked.length >= neededUnpinned) break;
        }
      }
    }
    selectedUnpinned = picked;
  } else {
    selectedUnpinned = unpinnedPool.slice(0, neededUnpinned);
  }

  // Order unpinned units respecting giuNhomChungHinh, giuTheoMucDo, and tronCau
  const units = buildUnits(selectedUnpinned, config.giuNhomChungHinh, rng, config.tronCau);
  let orderedUnits: QuestionUnit[];

  if (config.giuTheoMucDo) {
    const byRank = new Map<number, QuestionUnit[]>();
    for (const u of units) {
      const list = byRank.get(u.rank) || [];
      list.push(u);
      byRank.set(u.rank, list);
    }
    orderedUnits = [];
    const sortedRanks = Array.from(byRank.keys()).sort((a, b) => a - b);
    for (const rank of sortedRanks) {
      const tierUnits = byRank.get(rank) || [];
      orderedUnits.push(
        ...(config.tronCau ? tronMangCoHatGiong(tierUnits, rng) : tierUnits),
      );
    }
  } else {
    orderedUnits = config.tronCau ? tronMangCoHatGiong(units, rng) : units;
  }

  const orderedUnpinned = orderedUnits.flatMap((u) => u.items);

  // Merge pinned questions back into their fixed slots (clamped to [0, totalCount - 1])
  const totalCount = pinnedList.length + orderedUnpinned.length;
  const slots: Array<CauHoi | null> = Array(totalCount).fill(null);

  for (const pinnedQ of pinnedList) {
    let targetIdx = Math.min(
      pinnedOriginalPositions.get(pinnedQ.id) ?? 0,
      totalCount - 1,
    );
    while (slots[targetIdx] !== null && targetIdx < totalCount - 1) {
      targetIdx++;
    }
    if (slots[targetIdx] !== null) {
      targetIdx = slots.findIndex((s) => s === null);
    }
    if (targetIdx >= 0) {
      slots[targetIdx] = pinnedQ;
    }
  }

  let uPtr = 0;
  for (let i = 0; i < totalCount; i++) {
    if (slots[i] === null && uPtr < orderedUnpinned.length) {
      slots[i] = orderedUnpinned[uPtr++];
    }
  }

  return slots.filter((q): q is CauHoi => q !== null);
}

// ==================== MAIN EXAM VARIANT GENERATOR ====================

export function tronBoDeThi(
  questions: CauHoi[],
  config: CauHinhTronDe,
): MaDeDaTron[] {
  const check = kiemTraCauHinhTronDe(config, questions);
  if (!check.hopLe) {
    throw new Error(check.loi || 'Cấu hình trộn đề chưa hợp lệ.');
  }

  const poolByType: Record<DangCauHoi, CauHoi[]> = {
    nhieu_lua_chon: [],
    dung_sai: [],
    tra_loi_ngan: [],
    tu_luan: [],
  };
  for (const q of questions) {
    poolByType[q.dang].push(q);
  }

  const pinnedSet = new Set(config.cauGhimIds);
  const figCounts = demNhomHinhTrongDanhSach(questions);
  const startCode = Number.isFinite(config.maDeBatDau)
    ? Math.floor(config.maDeBatDau)
    : 101;
  const seedBase = config.hatGiong.trim();
  const maDeList = Array.from({ length: config.soMaDe }, (_, i) =>
    String(startCode + i),
  );
  const variantsByQuestionId = new Map<
    string,
    Record<string, ParamInstance> | null
  >();
  if (config.dungBienTheSoLieu) {
    for (const q of questions) {
      if (q.paramTemplate) {
        variantsByQuestionId.set(
          q.id,
          makeVariants(q.paramTemplate, {
            seedBase,
            questionId: q.id,
            maDeList,
          }),
        );
      }
    }
  }

  const variants: MaDeDaTron[] = [];

  for (let vIdx = 0; vIdx < config.soMaDe; vIdx++) {
    const maDe = maDeList[vIdx];
    const rng = taoBoSinhSoNgauNhien(`${seedBase}::variant::${maDe}`);
    const phanList: PhanDeDaTron[] = [];
    const tatCaCauHoi: CauHoiTrongMaDe[] = [];
    let globalCounter = 1;

    for (const dang of DANH_SACH_DANG_CAU_HO) {
      const partCfg = config.phan[dang];
      const soCau = Math.max(0, Math.floor(Number(partCfg?.soCau || 0)));
      const tongDiemPhan = Number(partCfg?.diemPhan || 0);
      if (soCau <= 0) continue;

      const diemMoiCau = Math.round((tongDiemPhan / soCau) * 10000) / 10000;
      const orderedQuestions = sapXepCauHoiTrongPhan(
        poolByType[dang],
        soCau,
        config,
        rng,
      );

      const balancedMcTargets =
        dang === 'nhieu_lua_chon' && config.tronPhuongAn
          ? taoLichDapAnCanBang(
              orderedQuestions.length,
              taoBoSinhSoNgauNhien(`${seedBase}::variant::${maDe}::mc-balance`),
            )
          : [];

      const cauHoiDaTron: CauHoiTrongMaDe[] = orderedQuestions.map((q, idx) => {
        // Keep shared-figure group key anchored on the original question
        const hinhKey = layKhoaNhomHinh(q.hinh);

        let effectiveQ: CauHoi = q;
        let daThamSoHoa = false;
        let chuaThamSoHoa = Boolean(!q.paramTemplate && q.chuaThamSoHoa);
        let paramSignature: string | undefined;

        if (config.dungBienTheSoLieu && q.paramTemplate) {
          const variantMap = variantsByQuestionId.get(q.id);
          const inst = variantMap ? variantMap[maDe] : null;
          if (inst) {
            effectiveQ = apDungBienThe(q, inst);
            daThamSoHoa = true;
            chuaThamSoHoa = false;
            paramSignature = inst.signature;
          } else {
            chuaThamSoHoa = true;
          }
        }

        const optionRng = taoBoSinhSoNgauNhien(
          `${seedBase}::variant::${maDe}::q::${q.id}`,
        );
        const { phuongAn, dapAn, saiLam } = tronPhuongAnCauHoi(effectiveQ, optionRng, {
          tronPhuongAn: config.tronPhuongAn,
          tronYDungSai: config.tronYDungSai,
          targetLetter: balancedMcTargets[idx],
        });
        const clonedHinh: HinhCauHoi | null = effectiveQ.hinh
          ? {
              ...effectiveQ.hinh,
              placement: effectiveQ.hinh.placement ?? effectiveQ.figure?.placement,
              thongSo: { ...effectiveQ.hinh.thongSo },
            }
          : null;
        const clonedFigure = effectiveQ.figure
          ? {
              ...effectiveQ.figure,
              params: { ...effectiveQ.figure.params },
            }
          : taoFigureTuHinh(clonedHinh);
        const item: CauHoiTrongMaDe = {
          thuTu: globalCounter++,
          thuTuTrongPhan: idx + 1,
          cauHoiGocId: q.id,
          dang: effectiveQ.dang,
          mucDo: effectiveQ.mucDo,
          noiDung: effectiveQ.noiDung,
          phuongAn,
          dapAn,
          loiGiai: effectiveQ.loiGiai,
          hinh: clonedHinh,
          figure: clonedFigure,
          lessonId: q.lessonId,
          lessonTitle: q.lessonTitle,
          source: q.source,
          diemToiDa: diemMoiCau,
          duocGhim: pinnedSet.has(q.id),
          nhomHinhKey: hinhKey && (figCounts.get(hinhKey) || 0) > 1 ? hinhKey : null,
          ...(daThamSoHoa ? { daThamSoHoa: true } : {}),
          ...(chuaThamSoHoa ? { chuaThamSoHoa: true } : {}),
          ...(paramSignature ? { paramSignature } : {}),
          ...(saiLam ? { saiLam } : {}),
        };
        tatCaCauHoi.push(item);
        return item;
      });

      phanList.push({
        dang,
        tenPhan: TEN_PHAN_DE_THI[dang],
        soCau: cauHoiDaTron.length,
        tongDiem: tongDiemPhan,
        diemMoiCau,
        cauHoi: cauHoiDaTron,
      });
    }

    variants.push({
      maDe,
      phan: phanList,
      tatCaCauHoi,
      tongCau: tatCaCauHoi.length,
      tongDiem: check.tongDiem,
    });
  }

  return variants;
}

// ==================== ANSWER KEY TABLE & EXPORT ====================

export function rutGonDapAnChoBang(dang: DangCauHoi, dapAn: string): string {
  if (dang === 'nhieu_lua_chon') {
    return chuanHoaDapAnTracNghiem(dapAn) || dapAn.trim();
  }
  if (dang === 'dung_sai') {
    const flags = phanTichDungSai(dapAn);
    if (flags.every((v) => v !== null)) {
      return flags.map((v) => (v ? 'Đ' : 'S')).join('-');
    }
    return dapAn.trim();
  }
  return dapAn.trim();
}

export function taoBangDapAn(variants: MaDeDaTron[]): DongBangDapAn[] {
  if (variants.length === 0) return [];
  const first = variants[0];
  return first.tatCaCauHoi.map((q, rowIdx) => {
    const dapAnTheoMaDe: Record<string, string> = {};
    for (const v of variants) {
      const cellQ = v.tatCaCauHoi[rowIdx];
      dapAnTheoMaDe[v.maDe] = cellQ
        ? rutGonDapAnChoBang(cellQ.dang, cellQ.dapAn)
        : '';
    }
    return {
      thuTu: q.thuTu,
      dang: q.dang,
      tenPhanNgan: TEN_PHAN_NGAN[q.dang],
      diemToiDa: q.diemToiDa,
      dapAnTheoMaDe,
    };
  });
}

function escapeCsvCell(value: string): string {
  const s = value.replace(/\r?\n/g, ' ').trim();
  if (/[",\t]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function xuatBangDapAnCSV(variants: MaDeDaTron[]): string {
  const rows = taoBangDapAn(variants);
  if (rows.length === 0) return '';
  const header = [
    'Câu',
    'Phần',
    'Điểm',
    ...variants.map((v) => `Mã đề ${v.maDe}`),
  ];
  const lines = [header.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    const cells = [
      `Câu ${row.thuTu}`,
      row.tenPhanNgan,
      String(row.diemToiDa),
      ...variants.map((v) => row.dapAnTheoMaDe[v.maDe] || ''),
    ];
    lines.push(cells.map(escapeCsvCell).join(','));
  }
  // Prepend UTF-8 BOM for clean Excel opening with Vietnamese text
  return `\uFEFF${lines.join('\r\n')}`;
}

export function xuatBangDapAnTSV(variants: MaDeDaTron[]): string {
  const rows = taoBangDapAn(variants);
  if (rows.length === 0) return '';
  const header = ['Câu', 'Phần', 'Điểm', ...variants.map((v) => `Mã ${v.maDe}`)];
  const lines = [header.join('\t')];
  for (const row of rows) {
    lines.push(
      [
        `Câu ${row.thuTu}`,
        row.tenPhanNgan,
        String(row.diemToiDa),
        ...variants.map((v) =>
          (row.dapAnTheoMaDe[v.maDe] || '').replace(/\r?\n/g, ' '),
        ),
      ].join('\t'),
    );
  }
  return lines.join('\n');
}
