// Quét hình trong PDF có chữ (Bước 12, tối ưu ở Bước 14).
// Bước 1 (nhẹ): lấy CHỮ của từng trang để biết câu nào nằm ở trang nào.
// Bước 2 (chỉ khi cần): vẽ thành ảnh JPEG đúng những trang có câu nhắc tới hình, không vẽ cả đề.
// Chạy trong trình duyệt; không gọi Gemini. Ảnh trang chỉ gửi lên máy chủ khi vẽ lại hình của đúng câu đó.
// Dùng bản "legacy" của pdf.js như phần đọc PDF chính, để chạy được trên trình duyệt điện thoại cũ.

import type { AnhNhap } from './examImport.ts';
import { ghepChuPdf } from './pdfText.ts';

export const TOI_DA_TRANG_QUET = 24;
const CANH_DAI_NHAT = 1400;
const CHAT_LUONG_JPEG = 0.78;

async function moPdf(buf: ArrayBuffer) {
  const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const worker = await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url');
  if (pdfjsLib.GlobalWorkerOptions && worker?.default) pdfjsLib.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfjsLib.getDocument({ data: new Uint8Array(buf.slice(0)) }).promise;
}

async function dongPdf(pdf: unknown) {
  const d = pdf as { destroy?: () => Promise<void>; cleanup?: () => Promise<void> };
  await (d.destroy?.() ?? d.cleanup?.());
}

/** Chữ của từng trang (tối đa TOI_DA_TRANG_QUET trang đầu). Không vẽ ảnh nên rất nhẹ. */
export async function docChuTrangPdf(buf: ArrayBuffer): Promise<{ trangVanBan: string[]; tongTrang: number; biCat: boolean }> {
  const pdf = await moPdf(buf);
  const tongTrang = pdf.numPages || 0;
  const so = Math.min(tongTrang, TOI_DA_TRANG_QUET);
  const trangVanBan: string[] = [];
  try {
    for (let n = 1; n <= so; n++) {
      const page = await pdf.getPage(n);
      const tc = await page.getTextContent();
      trangVanBan.push(ghepChuPdf((tc.items || []) as Array<Record<string, unknown>>));
      page.cleanup?.();
    }
  } finally {
    await dongPdf(pdf);
  }
  return { trangVanBan, tongTrang, biCat: tongTrang > so };
}

/** Vẽ ảnh JPEG nhẹ cho đúng các trang được chọn (chỉ số bắt đầu từ 0). */
export async function veAnhCacTrangPdf(buf: ArrayBuffer, cacTrang: Iterable<number>): Promise<Map<number, AnhNhap>> {
  const can = [...new Set([...cacTrang].filter((x) => Number.isInteger(x) && x >= 0 && x < TOI_DA_TRANG_QUET))].sort((a, b) => a - b);
  const kq = new Map<number, AnhNhap>();
  if (can.length === 0) return kq;
  const pdf = await moPdf(buf);
  try {
    for (const i of can) {
      if (i + 1 > (pdf.numPages || 0)) continue;
      const page = await pdf.getPage(i + 1);
      const vp1 = page.getViewport({ scale: 1 });
      const dai = Math.max(vp1.width || 1, vp1.height || 1);
      const viewport = page.getViewport({ scale: Math.min(2, CANH_DAI_NHAT / dai) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        const url = canvas.toDataURL('image/jpeg', CHAT_LUONG_JPEG);
        const data = url.slice(url.indexOf(',') + 1);
        if (data) kq.set(i, { mimeType: 'image/jpeg', data });
      }
      canvas.width = 1;
      canvas.height = 1;
      page.cleanup?.();
    }
  } finally {
    await dongPdf(pdf);
  }
  return kq;
}
