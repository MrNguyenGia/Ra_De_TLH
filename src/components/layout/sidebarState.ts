// Trạng thái đóng/mở các nhóm trong thanh bên, lưu ở trình duyệt để lần sau mở lại đúng như cũ.

export const SIDEBAR_KEY = 'rade_toan_li_hoa_sidebar_v1';

export type TrangThaiNhom = Record<string, boolean>;

/** Đọc trạng thái đã lưu. Dữ liệu hỏng thì bỏ qua, nhóm chưa có trong dữ liệu dùng giá trị mặc định. */
export function docTrangThaiNhom(
  macDinh: TrangThaiNhom,
  luu: Pick<Storage, 'getItem'> | null | undefined,
): TrangThaiNhom {
  const kq: TrangThaiNhom = { ...macDinh };
  try {
    const raw = luu?.getItem(SIDEBAR_KEY);
    if (!raw) return kq;
    const obj: unknown = JSON.parse(raw);
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return kq;
    for (const id of Object.keys(macDinh)) {
      const v = (obj as Record<string, unknown>)[id];
      if (typeof v === 'boolean') kq[id] = v;
    }
  } catch {
    // dữ liệu hỏng: dùng mặc định
  }
  return kq;
}

export function ghiTrangThaiNhom(tt: TrangThaiNhom, luu: Pick<Storage, 'setItem'> | null | undefined): void {
  try {
    luu?.setItem(SIDEBAR_KEY, JSON.stringify(tt));
  } catch {
    // bộ nhớ đầy hoặc bị chặn: bỏ qua
  }
}

export function batTatNhom(tt: TrangThaiNhom, id: string): TrangThaiNhom {
  return { ...tt, [id]: !tt[id] };
}

/** Nhóm chứa mục đang chọn luôn được mở để người dùng thấy mình đang ở đâu. */
export function moNhomChuaMuc(tt: TrangThaiNhom, nhom: Array<{ id: string; muc: Array<{ dangChon?: boolean }> }>): TrangThaiNhom {
  const kq = { ...tt };
  for (const n of nhom) if (n.muc.some((m) => m.dangChon)) kq[n.id] = true;
  return kq;
}
