// Ghép các mảnh chữ do pdf.js trả về thành văn bản. Thuần mã, không cần trình duyệt nên kiểm thử được.
// Lỗi cũ: luôn chèn dấu cách giữa hai mảnh, nên PDF xuất từ Word (chữ tiếng Việt bị chia thành nhiều mảnh
// theo phông) thành "bi ểu", "chiề u c ủ a", "PH ẦN". Nay dựa vào TỌA ĐỘ: chỉ thêm dấu cách khi có khoảng hở thật.

export interface MangChuPdf {
  str?: unknown;
  hasEOL?: unknown;
  transform?: unknown;
  width?: unknown;
  height?: unknown;
}

/** Khoảng hở (tính theo cỡ chữ) từ đó coi là có dấu cách. */
export const NGUONG_CACH = 0.15;

function so(x: unknown): number | null {
  return typeof x === 'number' && Number.isFinite(x) ? x : null;
}

export function ghepChuPdf(items: MangChuPdf[]): string {
  let out = '';
  let truoc: { x: number; y: number; r: number; co: number } | null = null;
  for (const it of items) {
    const str = typeof it.str === 'string' ? it.str : '';
    const tf = Array.isArray(it.transform) ? (it.transform as unknown[]) : null;
    const x = tf ? so(tf[4]) : null;
    const y = tf ? so(tf[5]) : null;
    const w = so(it.width) ?? 0;
    const hinh = so(it.height);
    const co = Math.max(1, Math.abs(hinh ?? 0) || Math.hypot(so(tf?.[0]) ?? 0, so(tf?.[1]) ?? 0) || 10);
    const coToaDo = x !== null && y !== null;
    if (str) {
      if (coToaDo && truoc) {
        const cungDong = Math.abs(y! - truoc.y) <= 0.6 * Math.max(co, truoc.co);
        const xuongDong = !cungDong && Math.abs(y! - truoc.y) > 1.2 * Math.min(co, truoc.co);
        if (cungDong) {
          const hoThat = x! - truoc.r;
          const daCoCach = /\s$/.test(out) || /^\s/.test(str);
          if (!daCoCach && hoThat > NGUONG_CACH * Math.max(co, truoc.co)) out += ' ';
        } else if (xuongDong && !/\n$/.test(out)) {
          out += '\n';
        } else if (!/[\s]$/.test(out) && !/^\s/.test(str)) {
          // lệch dòng nhẹ (chỉ số trên/dưới): không chèn cách
        }
      } else if (!coToaDo && out && !/\s$/.test(out) && !/^\s/.test(str)) {
        out += ' '; // không có tọa độ: giữ cách cũ
      }
      out += str;
      if (coToaDo) truoc = { x: x!, y: y!, r: x! + w, co };
    }
    if (it.hasEOL === true) {
      if (!/\n$/.test(out)) out += '\n';
      truoc = null;
    }
  }
  return out
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .normalize('NFC')
    .trim();
}
