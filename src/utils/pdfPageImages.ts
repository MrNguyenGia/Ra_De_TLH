// Chuyển từng trang PDF có chữ thành ảnh JPEG nhẹ + chữ của trang đó, để quét hình (Bước 12).
// Chạy trong trình duyệt; không gọi Gemini. Chỉ gửi ảnh trang lên máy chủ khi vẽ lại hình của đúng câu đó.

import type { AnhNhap } from './examImport.ts';
import type { NguonQuetHinh } from './figureScan.ts';
import { ghepChuPdf } from './pdfText.ts';

export const TOI_DA_TRANG_QUET = 24;
const CANH_DAI_NHAT = 1400;
const CHAT_LUONG_JPEG = 0.78;

export async function docTrangPdf(buf: ArrayBuffer): Promise<NguonQuetHinh & { tongTrang: number; biCat: boolean }> {
  const pdfjsLib = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  if (pdfjsLib.GlobalWorkerOptions && worker?.default) pdfjsLib.GlobalWorkerOptions.workerSrc = worker.default;
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
  const tongTrang = pdf.numPages || 0;
  const so = Math.min(tongTrang, TOI_DA_TRANG_QUET);
  const trangVanBan: string[] = [];
  const trangHinh: AnhNhap[] = [];
  try {
    for (let n = 1; n <= so; n++) {
      const page = await pdf.getPage(n);
      const tc = await page.getTextContent();
      trangVanBan.push(ghepChuPdf((tc.items || []) as Array<Record<string, unknown>>));
      const vp1 = page.getViewport({ scale: 1 });
      const dai = Math.max(vp1.width || 1, vp1.height || 1);
      const viewport = page.getViewport({ scale: Math.min(2, CANH_DAI_NHAT / dai) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext('2d');
      let data = '';
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        const url = canvas.toDataURL('image/jpeg', CHAT_LUONG_JPEG);
        data = url.slice(url.indexOf(',') + 1);
      }
      trangHinh.push({ mimeType: 'image/jpeg', data });
      page.cleanup?.();
    }
  } finally {
    const d = pdf as unknown as { destroy?: () => Promise<void>; cleanup?: () => Promise<void> };
    await (d.destroy?.() ?? d.cleanup?.());
  }
  return { trangVanBan, trangHinh, tongTrang, biCat: tongTrang > so };
}
