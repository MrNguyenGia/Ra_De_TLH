import type { MauHinh, MauHinhLuuTru, MonHoc } from '../types/exam.ts';
import { apDungTyLeVaoTikZ } from './tikzHelpers.ts';

export const CUSTOM_TEMPLATES_STORAGE_KEY = 'rade_toan_li_hoa_custom_templates_v1';

export function taoMaMauTuyChinh(ten: string, existingCodes: string[] = []): string {
  const ascii = ten
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  const base = `TU_TAO_${ascii || 'HINH'}`;
  const set = new Set(existingCodes);
  if (!set.has(base)) return base;
  let counter = 2;
  while (set.has(`${base}_${counter}`)) {
    counter += 1;
  }
  return `${base}_${counter}`;
}

export function chuyenMauLuuTruThanhMauHinh(rec: MauHinhLuuTru): MauHinh {
  return {
    ma: rec.ma,
    ten: rec.ten,
    mon: rec.mon,
    linhVuc: rec.linhVuc || 'Hình tự tạo',
    moTa: rec.moTa || 'Mẫu hình TikZ được lưu từ trình soạn thảo.',
    texPackages: rec.texPackages,
    tikzLibraries: rec.tikzLibraries,
    suDungTikZJax: true,
    laMauTuyChinh: true,
    thongSo: [
      {
        key: 'tyLe',
        ten: 'Tỉ lệ hiển thị',
        kieu: 'number',
        macDinh: 1,
        moTa: 'Hệ số phóng to / thu nhỏ hình (0.4 đến 2.5)',
        min: 0.4,
        max: 2.5,
        step: 0.1,
      },
    ],
    moTaDieuKien: 'Tỉ lệ hiển thị phải nằm trong khoảng [0.4, 2.5].',
    dieuKienHopLe: (p) => {
      const tyLe = typeof p.tyLe === 'number' ? p.tyLe : Number(p.tyLe);
      if (!Number.isFinite(tyLe) || tyLe < 0.4 || tyLe > 2.5) {
        return { hopLe: false, loi: 'Tỉ lệ hiển thị phải nằm trong khoảng [0.4, 2.5].' };
      }
      return { hopLe: true };
    },
    sinhMaTikZ: (p) => {
      const tyLe = typeof p.tyLe === 'number' ? p.tyLe : Number(p.tyLe);
      return apDungTyLeVaoTikZ(rec.maTikZ, Number.isFinite(tyLe) ? tyLe : 1);
    },
  };
}

export function docKhoMauTuyChinh(): MauHinhLuuTru[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CUSTOM_TEMPLATES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is MauHinhLuuTru =>
        Boolean(item) &&
        typeof item.ma === 'string' &&
        typeof item.ten === 'string' &&
        typeof item.maTikZ === 'string',
    );
  } catch {
    return [];
  }
}

export function ghiKhoMauTuyChinh(records: MauHinhLuuTru[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(CUSTOM_TEMPLATES_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors
  }
}

export function taoBanGhiLuuKho(params: {
  ten: string;
  mon: MonHoc;
  linhVuc: string;
  maTikZ: string;
  texPackages?: string | Record<string, string>;
  tikzLibraries?: string;
  moTa?: string;
  existingCodes?: string[];
}): MauHinhLuuTru {
  const ten = params.ten.trim() || 'Mẫu hình tự tạo';
  return {
    ma: taoMaMauTuyChinh(ten, params.existingCodes),
    ten,
    mon: params.mon,
    linhVuc: params.linhVuc.trim() || 'Hình tự tạo',
    moTa: params.moTa?.trim() || `Mẫu hình TikZ do giáo viên lưu (${ten}).`,
    maTikZ: params.maTikZ.trim(),
    texPackages: params.texPackages,
    tikzLibraries: params.tikzLibraries,
    ngayTao: new Date().toISOString(),
  };
}
