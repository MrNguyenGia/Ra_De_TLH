import type { CauHoi, MauHinh } from '../types/exam.ts';
import { timMauHinhTheoMa } from '../data/diagramBank.ts';

export type LoaiCanhBaoIn = 'mau_den_trang' | 'net_manh' | 'nhan_nho';

export interface CanhBaoIn {
  cauIndex: number; // 1-based
  cauId: string;
  loai: LoaiCanhBaoIn;
  thongDiep: string;
}

export interface KetQuaKiemTraIn {
  canhBao: CanhBaoIn[];
  soTrangUocTinh: number;
  nhanSoTrang: string;
}

const COLOR_RE = /\b(red|blue|green|orange|magenta|cyan|purple|violet|teal|brown|olive|pink|lime|yellow)\b/gi;
const STYLE_DIFF_RE = /\b(dashed|dotted|dash\s*dot|dashdot|densely\s+dashed|loosely\s+dashed|densely\s+dotted|loosely\s+dotted|double|ultra\s+thick|very\s+thick|thick)\b/gi;
const LINE_WIDTH_PT_RE = /line\s*width\s*=\s*([\d.]+)\s*pt/gi;
const THIN_STYLE_RE = /\b(ultra\s+thin|very\s+thin)\b/i;
const TINY_FONT_RE = /(?:font\s*=\s*\{\s*\\(?:tiny|scriptsize)|font\s*=\s*\\(?:tiny|scriptsize)|\\(?:tiny|scriptsize)\b)/i;

function layMaTikZTuCauHoi(q: CauHoi, extraTemplates: MauHinh[]): string {
  if (!q.hinh) return '';
  if (q.hinh.maTikZTuViet && q.hinh.maTikZTuViet.trim()) {
    return q.hinh.maTikZTuViet;
  }
  const mau = timMauHinhTheoMa(q.hinh.maMau, extraTemplates);
  if (!mau) return '';
  try {
    return mau.sinhMaTikZ(q.hinh.thongSo || {});
  } catch {
    return '';
  }
}

/**
 * Kiểm tra khả năng photocopy đen trắng và ước lượng số trang A4 (12pt).
 * Hoàn toàn thuần mã, không gọi Gemini.
 */
export function kiemTraIn(
  cauHoi: readonly CauHoi[],
  extraTemplates: MauHinh[] = [],
): KetQuaKiemTraIn {
  const canhBao: CanhBaoIn[] = [];
  let totalLines = cauHoi.length > 0 ? 8 : 0; // tiêu đề + header

  cauHoi.forEach((q, idx) => {
    const cauIndex = idx + 1;
    const stemLines = Math.max(1, Math.ceil((q.noiDung || '').length / 82));
    const optLines =
      q.dang === 'nhieu_lua_chon'
        ? Math.max(1, (q.phuongAn || []).join('  ').length > 90 ? 2 : 1)
        : q.dang === 'dung_sai'
          ? Math.max(4, (q.phuongAn || []).length)
          : q.dang === 'tu_luan'
            ? 5
            : 1;
    const hasFig = Boolean(q.hinh);
    const figLines = hasFig ? (q.hinh?.placement === 'below' ? 10 : 5) : 0;
    totalLines += stemLines + optLines + figLines + 1.5;

    const tikz = layMaTikZTuCauHoi(q, extraTemplates);
    if (!tikz) return;

    // 1. Phân biệt đối tượng chỉ bằng màu (≥ 2 màu khác nhau mà không có kiểu nét khác)
    const colors = new Set((tikz.match(COLOR_RE) || []).map((c) => c.toLowerCase()));
    const styles = new Set((tikz.match(STYLE_DIFF_RE) || []).map((s) => s.toLowerCase().replace(/\s+/g, ' ')));
    if (colors.size >= 2 && styles.size === 0) {
      canhBao.push({
        cauIndex,
        cauId: q.id,
        loai: 'mau_den_trang',
        thongDiep: `Khi photocopy đen trắng, các đường này sẽ khó phân biệt (dùng ${[...colors].slice(0, 3).join(', ')} cùng nét liền).`,
      });
    }

    // 2. Nét quá mảnh (< 0.4pt hoặc ultra thin / very thin)
    let hasThin = THIN_STYLE_RE.test(tikz);
    if (!hasThin) {
      let m: RegExpExecArray | null;
      LINE_WIDTH_PT_RE.lastIndex = 0;
      while ((m = LINE_WIDTH_PT_RE.exec(tikz)) !== null) {
        const w = Number(m[1]);
        if (Number.isFinite(w) && w > 0 && w < 0.4) {
          hasThin = true;
          break;
        }
      }
    }
    if (hasThin) {
      canhBao.push({
        cauIndex,
        cauId: q.id,
        loai: 'net_manh',
        thongDiep: 'Nét vẽ mảnh hơn 0,4pt (hoặc ultra/very thin), có thể mờ mất khi photocopy.',
      });
    }

    // 3. Nhãn quá nhỏ (\tiny hoặc \scriptsize)
    if (TINY_FONT_RE.test(tikz)) {
      canhBao.push({
        cauIndex,
        cauId: q.id,
        loai: 'nhan_nho',
        thongDiep: 'Có nhãn dùng cỡ chữ quá nhỏ (\\tiny hoặc \\scriptsize), khó đọc khi in nhỏ.',
      });
    }
  });

  const LINES_PER_A4_PAGE = 42;
  const soTrangUocTinh = totalLines <= 0 ? 0 : Math.max(1, Math.ceil(totalLines / LINES_PER_A4_PAGE));
  return {
    canhBao,
    soTrangUocTinh,
    nhanSoTrang: `~${soTrangUocTinh} trang A4 (cỡ chữ 12pt)`,
  };
}
