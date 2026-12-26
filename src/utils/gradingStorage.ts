import { TY_LE_CHAM_DUNG_SAI } from './examShuffler.ts';
import {
  NGUONG_XEP_LOAI_MAC_DINH,
  chamLop,
  type BaiLamHocSinh,
  type HocSinhDaCham,
  type KhoaMaDe,
  type NguongXepLoai,
  type SoCauTheoDang,
  type TraLoiHocSinh,
} from './gradingStats.ts';
import { phanTichDungSai } from './questionVerification.ts';

// Lưu trữ cục bộ dữ liệu học sinh CHỈ bằng IndexedDB trên máy giáo viên.
// Tuyệt đối không gửi lên máy chủ, Gemini hay ghi console.

export interface DongHocSinh {
  id: string;
  stt: number;
  hoTen: string;
  maDe: string;
  nhapNhanh: string;
  /** Điểm tự luận nhập tay cho từng câu tự luận (chuỗi chấp nhận dấu phẩy/chấm). */
  diemTuLuan: string[];
}

export interface CaiDatChamDiem {
  nguongXepLoai: NguongXepLoai;
  /** Tỉ lệ điểm câu Đúng/Sai ứng với số ý đúng 1, 2, 3, 4. Mặc định từ TY_LE_CHAM_DUNG_SAI. */
  tyLeDungSai: { 1: number; 2: number; 3: number; 4: number };
  /** Sai số cho phép khi so khớp số ở câu trả lời ngắn (mặc định 0). */
  dungSaiTraLoiNgan: number;
  /** Tỉ lệ tối thiểu học sinh chọn cùng một đáp án sai để gắn nhãn "Nhiều em nhầm chung" (0–1). */
  nguongNhamChung: number;
  /** Ngưỡng tỉ lệ đúng của bài để coi là yếu khi đề xuất đề ôn bù (0–1). */
  nguongBaiYeu: number;
}

export interface TrangThaiChamDiem {
  tenLop: string;
  danhSach: DongHocSinh[];
  caiDat: CaiDatChamDiem;
}

export function taoTyLeDungSaiMacDinh(): { 1: number; 2: number; 3: number; 4: number } {
  const byKey = new Map<number, number>(TY_LE_CHAM_DUNG_SAI.map((r) => [r.soY, r.tyLe]));
  return {
    1: byKey.get(1) ?? 0.1,
    2: byKey.get(2) ?? 0.25,
    3: byKey.get(3) ?? 0.5,
    4: byKey.get(4) ?? 1.0,
  };
}

export function taoCaiDatChamDiemMacDinh(): CaiDatChamDiem {
  return {
    nguongXepLoai: { ...NGUONG_XEP_LOAI_MAC_DINH },
    tyLeDungSai: taoTyLeDungSaiMacDinh(),
    dungSaiTraLoiNgan: 0,
    nguongNhamChung: 0.3,
    nguongBaiYeu: 0.5,
  };
}

export function taoTrangThaiChamDiemMacDinh(): TrangThaiChamDiem {
  return {
    tenLop: '',
    danhSach: [],
    caiDat: taoCaiDatChamDiemMacDinh(),
  };
}

const DB_NAME = 'rade_grading_local_v1';
const DB_VERSION = 1;
const STORE_NAME = 'grading_state';
const RECORD_KEY = 'current_class';

function openGradingDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB không khả dụng trên trình duyệt này.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Không mở được IndexedDB.'));
  });
}

export async function docDuLieuChamDiem(): Promise<TrangThaiChamDiem> {
  try {
    const db = await openGradingDb();
    return await new Promise<TrangThaiChamDiem>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(RECORD_KEY);
      req.onsuccess = () => {
        const raw = req.result as Partial<TrangThaiChamDiem> | undefined;
        db.close();
        if (!raw || typeof raw !== 'object') {
          resolve(taoTrangThaiChamDiemMacDinh());
          return;
        }
        const defaults = taoCaiDatChamDiemMacDinh();
        resolve({
          tenLop: typeof raw.tenLop === 'string' ? raw.tenLop : '',
          danhSach: Array.isArray(raw.danhSach) ? raw.danhSach : [],
          caiDat: {
            nguongXepLoai: {
              ...defaults.nguongXepLoai,
              ...(raw.caiDat?.nguongXepLoai ?? {}),
            },
            tyLeDungSai: {
              ...defaults.tyLeDungSai,
              ...(raw.caiDat?.tyLeDungSai ?? {}),
            },
            dungSaiTraLoiNgan:
              typeof raw.caiDat?.dungSaiTraLoiNgan === 'number'
                ? raw.caiDat.dungSaiTraLoiNgan
                : defaults.dungSaiTraLoiNgan,
            nguongNhamChung:
              typeof raw.caiDat?.nguongNhamChung === 'number'
                ? raw.caiDat.nguongNhamChung
                : defaults.nguongNhamChung,
            nguongBaiYeu:
              typeof raw.caiDat?.nguongBaiYeu === 'number'
                ? raw.caiDat.nguongBaiYeu
                : defaults.nguongBaiYeu,
          },
        });
      };
      req.onerror = () => {
        db.close();
        resolve(taoTrangThaiChamDiemMacDinh());
      };
    });
  } catch {
    return taoTrangThaiChamDiemMacDinh();
  }
}

export async function luuDuLieuChamDiem(state: TrangThaiChamDiem): Promise<boolean> {
  try {
    const db = await openGradingDb();
    return await new Promise<boolean>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(state, RECORD_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    });
  } catch {
    return false;
  }
}

export async function xoaDuLieuChamDiem(): Promise<boolean> {
  try {
    const db = await openGradingDb();
    return await new Promise<boolean>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(RECORD_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    });
  } catch {
    return false;
  }
}

// ----------------------------------------------------------------------------
// Tiện ích định dạng & chấm với tỉ lệ Đúng/Sai tùy chỉnh (giữ nguyên gradingStats.ts)
// ----------------------------------------------------------------------------

const round2 = (x: number) => Math.round(x * 100) / 100;

export function laTyLeDungSaiMacDinh(tyLe: { 1: number; 2: number; 3: number; 4: number }): boolean {
  const def = taoTyLeDungSaiMacDinh();
  return (
    Math.abs(tyLe[1] - def[1]) < 1e-9 &&
    Math.abs(tyLe[2] - def[2]) < 1e-9 &&
    Math.abs(tyLe[3] - def[3]) < 1e-9 &&
    Math.abs(tyLe[4] - def[4]) < 1e-9
  );
}

function parseDungSaiRaw(raw: string): Array<boolean | null> {
  const compact = raw.replace(/[\s,;]/g, '').toUpperCase();
  if (/^[ĐDSTF10\-?]{4}$/.test(compact)) {
    return [...compact].map((c) =>
      c === 'Đ' || c === 'D' || c === 'T' || c === '1'
        ? true
        : c === 'S' || c === 'F' || c === '0'
          ? false
          : null,
    );
  }
  return phanTichDungSai(raw);
}

export function chamLopVoiCaiDat(
  khoaList: readonly KhoaMaDe[],
  danhSach: readonly BaiLamHocSinh[],
  caiDat: CaiDatChamDiem,
): { daCham: HocSinhDaCham[]; loi: string[] } {
  const base = chamLop(khoaList, danhSach, {
    dungSaiTraLoiNgan: caiDat.dungSaiTraLoiNgan,
  });
  if (laTyLeDungSaiMacDinh(caiDat.tyLeDungSai)) return base;

  const byCode = new Map(khoaList.map((k) => [k.maDe, k]));
  const ratioByCount: Record<number, number> = {
    0: 0,
    1: caiDat.tyLeDungSai[1],
    2: caiDat.tyLeDungSai[2],
    3: caiDat.tyLeDungSai[3],
    4: caiDat.tyLeDungSai[4],
  };

  // Ghép lại bài làm hợp lệ tương ứng từng phần tử trong daCham
  const validSubmissions = danhSach.filter((hs) => byCode.has(hs.maDe));
  const adjusted = base.daCham.map((hsRes, idx) => {
    const khoa = byCode.get(hsRes.maDe);
    const rawSub = validSubmissions[idx];
    if (!khoa || !rawSub) return hsRes;
    const theoDang = { ...hsRes.theoDang, dung_sai: 0 };
    const chiTiet = hsRes.chiTiet.map((r, qi) => {
      const q = khoa.cauHoi[qi];
      if (!q || q.dang !== 'dung_sai') return r;
      const rawAns = rawSub.traLoi[qi] as TraLoiHocSinh;
      if (rawAns === null || rawAns === undefined || String(rawAns).trim() === '') {
        return r;
      }
      const key = phanTichDungSai(q.dapAn);
      const got = parseDungSaiRaw(String(rawAns));
      const dung = key.filter((k, i) => k !== null && got[i] === k).length;
      const diem = round2(q.diemToiDa * (ratioByCount[dung] ?? 0));
      theoDang.dung_sai = round2(theoDang.dung_sai + diem);
      return {
        ...r,
        diem,
        trangThai: dung === 4 ? ('dung' as const) : dung === 0 ? ('sai' as const) : ('mot_phan' as const),
      };
    });
    return {
      ...hsRes,
      theoDang,
      chiTiet,
      tong: round2(chiTiet.reduce((s, item) => s + item.diem, 0)),
    };
  });

  return { daCham: adjusted, loi: base.loi };
}

export function taoViDuNhapNhanh(soCau: SoCauTheoDang): string {
  const parts: string[] = [];
  if (soCau.nhieu_lua_chon > 0) {
    const cycle = 'ABCD';
    let s = '';
    for (let i = 0; i < soCau.nhieu_lua_chon; i++) s += cycle[i % 4];
    parts.push(s);
  }
  if (soCau.dung_sai > 0) {
    const samples = ['ĐSĐS', 'SSĐĐ', 'ĐĐSĐ', 'SĐĐS'];
    parts.push(
      Array.from({ length: soCau.dung_sai }, (_, i) => samples[i % samples.length]).join(' '),
    );
  }
  if (soCau.tra_loi_ngan > 0) {
    const nums = ['12,5', '-3', '0,25', '42', '1,8', '10'];
    parts.push(
      Array.from({ length: soCau.tra_loi_ngan }, (_, i) => nums[i % nums.length]).join(' '),
    );
  }
  if (soCau.tu_luan > 0) {
    parts.push(Array.from({ length: soCau.tu_luan }, () => '1,5').join(' '));
  }
  return parts.join(' | ');
}

export function tinhSoCauTuKhoa(khoa: KhoaMaDe | undefined): SoCauTheoDang {
  const out: SoCauTheoDang = {
    nhieu_lua_chon: 0,
    dung_sai: 0,
    tra_loi_ngan: 0,
    tu_luan: 0,
  };
  if (!khoa) return out;
  for (const q of khoa.cauHoi) out[q.dang] = (out[q.dang] || 0) + 1;
  return out;
}

export function layNhanXepLoai(
  diem10: number,
  nguong: NguongXepLoai,
): { key: 'gioi' | 'kha' | 'trungBinh' | 'yeu'; label: string; className: string } {
  if (diem10 + 1e-9 >= nguong.gioi) {
    return {
      key: 'gioi',
      label: 'Giỏi',
      className: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
    };
  }
  if (diem10 + 1e-9 >= nguong.kha) {
    return {
      key: 'kha',
      label: 'Khá',
      className: 'bg-blue-50 text-blue-800 border border-blue-200',
    };
  }
  if (diem10 + 1e-9 >= nguong.trungBinh) {
    return {
      key: 'trungBinh',
      label: 'Trung bình',
      className: 'bg-amber-50 text-amber-800 border border-amber-200',
    };
  }
  return {
    key: 'yeu',
    label: 'Yếu',
    className: 'bg-rose-50 text-rose-800 border border-rose-200',
  };
}

export function dinhDangSoVN(x: number, maxDecimals = 2): string {
  const factor = 10 ** maxDecimals;
  const rounded = Math.round(x * factor) / factor;
  return String(rounded).replace('.', ',');
}

export function taiXuongCsv(content: string, filename: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
