import type { CauHinhTaoDe, DangCauHoi } from '../types/exam.ts';
import type { GeminiQueueStatus } from './geminiQueue.ts';

/** Số câu tối đa mỗi lô gửi lên server (khớp chiaKeHoachThanhNhom(plan, 7) trong server.ts). */
export const SO_CAU_MOI_LO_MAC_DINH = 7;

export const GENERATION_PROGRESS_STORAGE_KEY = 'rade_toan_li_hoa_gen_progress_v1';

export interface LoTaoDe {
  soCauTheoDang: Record<DangCauHoi, number>;
  tongCau: number;
}

export interface UocLuongGemini {
  soLuot: number;
  choDuKienGiay: number;
  coTheCho: boolean;
  moTaNgan: string;
}

export interface TienDoTaoDe {
  version: 1;
  configSnapshot: CauHinhTaoDe;
  tongLo: number;
  loDaXong: number;
  cacLoConLai: LoTaoDe[];
  capNhatLuc: string;
}

const THU_TU_DANG: DangCauHoi[] = [
  'nhieu_lua_chon',
  'dung_sai',
  'tra_loi_ngan',
  'tu_luan',
];

/** Chia cấu hình số câu 4 dạng thành các lô ≤ maxPerBatch (mặc định 7, khớp server.ts). */
export function chiaCauHinhThanhLo(
  soCauTheoDang: Record<DangCauHoi, number>,
  maxPerBatch = SO_CAU_MOI_LO_MAC_DINH,
): LoTaoDe[] {
  const safeMax = Math.max(1, Math.floor(maxPerBatch) || SO_CAU_MOI_LO_MAC_DINH);
  const remaining: Record<DangCauHoi, number> = {
    nhieu_lua_chon: Math.max(0, Math.floor(soCauTheoDang.nhieu_lua_chon || 0)),
    dung_sai: Math.max(0, Math.floor(soCauTheoDang.dung_sai || 0)),
    tra_loi_ngan: Math.max(0, Math.floor(soCauTheoDang.tra_loi_ngan || 0)),
    tu_luan: Math.max(0, Math.floor(soCauTheoDang.tu_luan || 0)),
  };

  const batches: LoTaoDe[] = [];
  while (true) {
    const totalLeft = THU_TU_DANG.reduce((s, d) => s + remaining[d], 0);
    if (totalLeft <= 0) break;

    const batchCounts: Record<DangCauHoi, number> = {
      nhieu_lua_chon: 0,
      dung_sai: 0,
      tra_loi_ngan: 0,
      tu_luan: 0,
    };
    let space = safeMax;
    for (const dang of THU_TU_DANG) {
      if (space <= 0) break;
      const take = Math.min(remaining[dang], space);
      batchCounts[dang] = take;
      remaining[dang] -= take;
      space -= take;
    }
    const tongCau = safeMax - space;
    if (tongCau > 0) {
      batches.push({ soCauTheoDang: batchCounts, tongCau });
    } else {
      break;
    }
  }
  return batches;
}

/** Tính số lượt Gemini cần dùng và thời gian chờ ước tính theo trạng thái hàng đợi hiện tại. */
export function uocLuongLuotVaCho(
  tongCau: number,
  queueStatus?: Partial<GeminiQueueStatus> | null,
  maxPerBatch = SO_CAU_MOI_LO_MAC_DINH,
): UocLuongGemini {
  const safeTotal = Math.max(0, Math.floor(tongCau || 0));
  const safeBatch = Math.max(1, Math.floor(maxPerBatch) || SO_CAU_MOI_LO_MAC_DINH);
  const soLuot = safeTotal === 0 ? 0 : Math.ceil(safeTotal / safeBatch);

  if (soLuot === 0) {
    return {
      soLuot: 0,
      choDuKienGiay: 0,
      coTheCho: false,
      moTaNgan: '0 lượt Gemini',
    };
  }

  const maxPerMin = Math.max(1, Math.floor(queueStatus?.maxPerMinute ?? 4));
  const used = Math.max(0, Math.floor(queueStatus?.dungTrongPhutNay ?? 0));
  const initialWaitMs = Math.max(0, queueStatus?.choDuKienMs ?? 0);
  const availableNow = Math.max(0, maxPerMin - used);

  let waitMs = 0;
  if (soLuot > availableNow) {
    const extraCalls = soLuot - availableNow;
    if (availableNow === 0 && initialWaitMs > 0) {
      const fullWindowsAfterFirst = Math.floor((extraCalls - 1) / maxPerMin);
      waitMs = initialWaitMs + fullWindowsAfterFirst * 60_000;
    } else {
      const windowsNeeded = Math.ceil(extraCalls / maxPerMin);
      waitMs = initialWaitMs > 0
        ? initialWaitMs + (windowsNeeded - 1) * 60_000
        : windowsNeeded * 60_000;
    }
  } else if (queueStatus && (queueStatus.dangChay ?? 0) > 0) {
    waitMs = 5_000;
  }

  const choDuKienGiay = Math.ceil(waitMs / 1000);
  const moTaNgan =
    choDuKienGiay > 0
      ? `~${soLuot} lượt Gemini, dự kiến chờ ${choDuKienGiay} giây`
      : `~${soLuot} lượt Gemini`;

  return {
    soLuot,
    choDuKienGiay,
    coTheCho: choDuKienGiay > 0,
    moTaNgan,
  };
}

export function luuTienDoTaoDe(progress: TienDoTaoDe): void {
  try {
    if (progress.cacLoConLai.length === 0) {
      localStorage.removeItem(GENERATION_PROGRESS_STORAGE_KEY);
      return;
    }
    localStorage.setItem(GENERATION_PROGRESS_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // ignore quota/private-mode storage errors
  }
}

export function docTienDoTaoDe(): TienDoTaoDe | null {
  try {
    const raw = localStorage.getItem(GENERATION_PROGRESS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TienDoTaoDe>;
    if (
      !parsed ||
      parsed.version !== 1 ||
      !parsed.configSnapshot ||
      !Array.isArray(parsed.cacLoConLai) ||
      parsed.cacLoConLai.length === 0
    ) {
      return null;
    }
    return parsed as TienDoTaoDe;
  } catch {
    return null;
  }
}

export function xoaTienDoTaoDe(): void {
  try {
    localStorage.removeItem(GENERATION_PROGRESS_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

/**
 * Chia đôi một lô tạo đề (dùng khi máy chủ báo quá giờ). Lô chỉ còn 1 câu thì trả null (không chia nhỏ hơn được).
 * Giữ nguyên thứ tự dạng câu; tổng số câu của hai nửa luôn bằng lô gốc.
 */
export function chiaDoiLoTaoDe(lo: LoTaoDe): [LoTaoDe, LoTaoDe] | null {
  const tong = THU_TU_DANG.reduce((s, d) => s + Math.max(0, Math.floor(lo.soCauTheoDang[d] || 0)), 0);
  if (tong <= 1) return null;
  const nuaDau = Math.ceil(tong / 2);
  const a: Record<DangCauHoi, number> = { nhieu_lua_chon: 0, dung_sai: 0, tra_loi_ngan: 0, tu_luan: 0 };
  const b: Record<DangCauHoi, number> = { nhieu_lua_chon: 0, dung_sai: 0, tra_loi_ngan: 0, tu_luan: 0 };
  let con = nuaDau;
  for (const d of THU_TU_DANG) {
    const n = Math.max(0, Math.floor(lo.soCauTheoDang[d] || 0));
    const lay = Math.min(n, con);
    a[d] = lay;
    b[d] = n - lay;
    con -= lay;
  }
  return [
    { soCauTheoDang: a, tongCau: nuaDau },
    { soCauTheoDang: b, tongCau: tong - nuaDau },
  ];
}
