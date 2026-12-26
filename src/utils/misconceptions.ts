import type { CauHoi } from '../types/exam.ts';
import type { CauDapAn, HocSinhDaCham, KhoaMaDe } from './gradingStats.ts';

export const SAI_LAM_MAX_LEN = 80;

/** Chuẩn hóa saiLam từ object `{ "1": "..." }` hoặc mảng `[{ chiSo: 1, moTa: "..." }]`. */
export function chuanHoaSaiLam(raw: unknown): Record<string, string> | undefined {
  if (!raw) return undefined;
  const out: Record<string, string> = {};

  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const idx = obj.chiSo ?? obj.index ?? obj.idx;
      const text = typeof obj.moTa === 'string'
        ? obj.moTa
        : typeof obj.text === 'string'
          ? obj.text
          : '';
      const keyNum = Number(idx);
      if (Number.isInteger(keyNum) && keyNum >= 0 && keyNum <= 3) {
        const clean = text.trim().slice(0, SAI_LAM_MAX_LEN);
        if (clean) out[String(keyNum)] = clean;
      }
    }
  } else if (typeof raw === 'object') {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (!/^[0-3]$/.test(k.trim())) continue;
      if (typeof v !== 'string') continue;
      const clean = v.trim().slice(0, SAI_LAM_MAX_LEN);
      if (clean) out[k.trim()] = clean;
    }
  }

  return Object.keys(out).length > 0 ? out : undefined;
}

/** Chuẩn hóa nhãn sai lầm để gộp: chữ thường, bỏ dấu câu thừa, gom khoảng trắng. */
export function chuanHoaKhoaSaiLam(nhan: string): string {
  return String(nhan || '')
    .toLowerCase()
    .replace(/[.,;:!?'"()\[\]{}–—\-/\\]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface ThongKeLuaChonPhuongAn {
  chiSo: number;
  nhanChu: string;
  soHS: number;
  tyLe: number;
  laDapAnDung: boolean;
  saiLam?: string;
}

export interface TongHopSaiLamItem {
  khoa: string;
  nhanHienThi: string;
  soLuotMac: number;
  soCauLienQuan: number;
  cauGocIds: string[];
}

export interface KetQuaPhanTichSaiLamLop {
  theoCau: Record<string, ThongKeLuaChonPhuongAn[]>;
  phoBienNhat: TongHopSaiLamItem[];
}

const CHU_CAI = ['A', 'B', 'C', 'D'];

function mapLetterToIndex(letter: string | undefined): number {
  if (!letter) return -1;
  const ch = letter.trim().toUpperCase()[0];
  return CHU_CAI.indexOf(ch);
}

/**
 * Thống kê tỉ lệ học sinh chọn từng phương án và gộp nhóm các "sai lầm điển hình"
 * giống nhau trên toàn lớp (ưu tiên saiLam từ câu hỏi gốc nếu mã đề chưa gắn).
 */
export function tongHopSaiLamLop(
  daCham: readonly HocSinhDaCham[],
  khoaList: readonly KhoaMaDe[],
  cauHoiGoc: readonly CauHoi[] = [],
): KetQuaPhanTichSaiLamLop {
  const byCode = new Map(khoaList.map((k) => [k.maDe, k]));
  const gocById = new Map(cauHoiGoc.map((q) => [q.id, q]));

  const optionCounts = new Map<string, { counts: number[]; total: number; correctIdx: number; saiLam: Record<string, string> }>();
  const mistakeAcc = new Map<string, { nhan: string; count: number; cauIds: Set<string> }>();

  for (const hs of daCham) {
    const khoa = byCode.get(hs.maDe);
    if (!khoa) continue;

    hs.chiTiet.forEach((r, qi) => {
      const q: (CauDapAn & { saiLam?: Record<string, string> }) | undefined = khoa.cauHoi[qi];
      if (!q || q.dang !== 'nhieu_lua_chon') return;

      const goc = gocById.get(r.cauHoiGocId);
      const saiLamMap = q.saiLam ?? goc?.saiLam ?? {};
      const correctIdx = mapLetterToIndex(q.dapAn);

      let entry = optionCounts.get(r.cauHoiGocId);
      if (!entry) {
        entry = {
          counts: [0, 0, 0, 0],
          total: 0,
          correctIdx,
          saiLam: { ...saiLamMap },
        };
        optionCounts.set(r.cauHoiGocId, entry);
      }

      entry.total++;
      const chosenIdx = mapLetterToIndex(r.chon);
      if (chosenIdx >= 0 && chosenIdx < 4) {
        entry.counts[chosenIdx]++;
        if (r.trangThai === 'sai') {
          const rawLabel = entry.saiLam[String(chosenIdx)]?.trim();
          if (rawLabel) {
            const normKey = chuanHoaKhoaSaiLam(rawLabel);
            if (normKey) {
              const cur = mistakeAcc.get(normKey) ?? {
                nhan: rawLabel,
                count: 0,
                cauIds: new Set<string>(),
              };
              cur.count++;
              cur.cauIds.add(r.cauHoiGocId);
              mistakeAcc.set(normKey, cur);
            }
          }
        }
      }
    });
  }

  const theoCau: Record<string, ThongKeLuaChonPhuongAn[]> = {};
  for (const [id, entry] of optionCounts.entries()) {
    theoCau[id] = [0, 1, 2, 3].map((idx) => ({
      chiSo: idx,
      nhanChu: CHU_CAI[idx],
      soHS: entry.counts[idx],
      tyLe: entry.total > 0 ? Math.round((entry.counts[idx] / entry.total) * 1000) / 10 : 0,
      laDapAnDung: idx === entry.correctIdx,
      ...(entry.saiLam[String(idx)] ? { saiLam: entry.saiLam[String(idx)] } : {}),
    }));
  }

  const phoBienNhat: TongHopSaiLamItem[] = [...mistakeAcc.entries()]
    .map(([khoa, v]) => ({
      khoa,
      nhanHienThi: v.nhan,
      soLuotMac: v.count,
      soCauLienQuan: v.cauIds.size,
      cauGocIds: [...v.cauIds],
    }))
    .sort((a, b) => b.soLuotMac - a.soLuotMac || a.nhanHienThi.localeCompare(b.nhanHienThi, 'vi'))
    .slice(0, 5);

  return { theoCau, phoBienNhat };
}

function escapeCsvCell(v: string | number, delimiter = ';'): string {
  let s = typeof v === 'number' ? String(v) : v;
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (s.includes(delimiter) || /["\r\n]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

/** Xuất CSV top sai lầm phổ biến nhất của lớp (có chống chèn công thức CSV). */
export function xuatSaiLamCsv(items: readonly TongHopSaiLamItem[]): string {
  const delimiter = ';';
  const header = ['Hạng', 'Sai lầm điển hình', 'Số lượt học sinh mắc', 'Số câu liên quan']
    .map((h) => escapeCsvCell(h, delimiter))
    .join(delimiter);
  const rows = items.map((item, idx) =>
    [idx + 1, item.nhanHienThi, item.soLuotMac, item.soCauLienQuan]
      .map((c) => escapeCsvCell(c, delimiter))
      .join(delimiter),
  );
  return '\uFEFF' + [header, ...rows].join('\r\n') + '\r\n';
}
