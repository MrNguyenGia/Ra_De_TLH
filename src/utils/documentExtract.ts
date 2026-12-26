import mammoth from 'mammoth';
import type {
  LoaiNguonTaiLieu,
  NguonTaiLieu,
  ScanPageImage,
} from '../types/exam.ts';

export const MAX_IMAGE_LONG_EDGE = 1600;
export const JPEG_COMPRESSION_QUALITY = 0.8;
const MAX_EXTRACTED_CHARS = 1_500_000;
const MIN_TEXT_CHARS_FOR_TEXT_PAGE = 20;

export function computeScaledDimensions(
  width: number,
  height: number,
  maxLongEdge = MAX_IMAGE_LONG_EDGE,
): { width: number; height: number } {
  const safeW = Number.isFinite(width) && width > 0 ? width : 1;
  const safeH = Number.isFinite(height) && height > 0 ? height : 1;
  const longest = Math.max(safeW, safeH);
  if (longest <= maxLongEdge) {
    return { width: Math.round(safeW), height: Math.round(safeH) };
  }
  const scale = maxLongEdge / longest;
  return {
    width: Math.max(1, Math.round(safeW * scale)),
    height: Math.max(1, Math.round(safeH * scale)),
  };
}

function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Không thể đọc dữ liệu tệp.'));
    reader.readAsDataURL(file);
  });
}

function readFileAsArrayBuffer(file: File): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(reader.result);
      } else {
        reject(new Error(`Không thể đọc dữ liệu nhị phân của tệp ${file.name}.`));
      }
    };
    reader.onerror = () => reject(new Error(`Không thể đọc tệp ${file.name}.`));
    reader.readAsArrayBuffer(file);
  });
}

function base64ByteLength(base64: string): number {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

export async function compressImageToJpeg(
  file: Blob,
  maxLongEdge = MAX_IMAGE_LONG_EDGE,
  quality = JPEG_COMPRESSION_QUALITY,
): Promise<{
  base64Data: string;
  mimeType: string;
  width: number;
  height: number;
  byteLength: number;
}> {
  if (typeof document === 'undefined') {
    const raw = await readFileAsDataUrl(file);
    const comma = raw.indexOf(',');
    const b64 = comma >= 0 ? raw.slice(comma + 1) : raw;
    return {
      base64Data: b64,
      mimeType: file.type || 'image/jpeg',
      width: maxLongEdge,
      height: maxLongEdge,
      byteLength: base64ByteLength(b64),
    };
  }

  let bitmap: ImageBitmap | null = null;
  let imgEl: HTMLImageElement | null = null;
  let objectUrl: string | null = null;

  try {
    let srcWidth = 0;
    let srcHeight = 0;

    if (typeof createImageBitmap === 'function') {
      bitmap = await createImageBitmap(file);
      srcWidth = bitmap.width;
      srcHeight = bitmap.height;
    } else {
      objectUrl = URL.createObjectURL(file);
      imgEl = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Không thể giải mã ảnh.'));
        img.src = objectUrl!;
      });
      srcWidth = imgEl.naturalWidth || imgEl.width;
      srcHeight = imgEl.naturalHeight || imgEl.height;
    }

    const target = computeScaledDimensions(srcWidth, srcHeight, maxLongEdge);
    const canvas = document.createElement('canvas');
    canvas.width = target.width;
    canvas.height = target.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Trình duyệt không hỗ trợ Canvas 2D để nén ảnh.');
    }

    // Paint white backdrop before exporting JPEG so transparent PNGs remain crisp
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, target.width, target.height);

    if (bitmap) {
      ctx.drawImage(bitmap, 0, 0, target.width, target.height);
    } else if (imgEl) {
      ctx.drawImage(imgEl, 0, 0, target.width, target.height);
    }

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const commaIdx = dataUrl.indexOf(',');
    const base64Data = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
    return {
      base64Data,
      mimeType: 'image/jpeg',
      width: target.width,
      height: target.height,
      byteLength: base64ByteLength(base64Data),
    };
  } finally {
    if (bitmap && typeof bitmap.close === 'function') {
      bitmap.close();
    }
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

export function xacDinhLoaiTep(fileName: string, mimeType: string): LoaiNguonTaiLieu | null {
  const lower = fileName.toLowerCase();
  if (mimeType.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(lower)) {
    return 'anh';
  }
  if (mimeType === 'application/pdf' || lower.endsWith('.pdf')) {
    return 'pdf';
  }
  if (
    lower.endsWith('.docx') ||
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return 'word';
  }
  if (lower.endsWith('.doc') || mimeType === 'application/msword') {
    return 'word';
  }
  if (
    mimeType.startsWith('text/') ||
    /\.(txt|md|csv|tsv)$/i.test(lower)
  ) {
    return 'van_ban';
  }
  return null;
}

function joinPdfTextContent(items: Array<Record<string, unknown>>): string {
  let out = '';
  for (const item of items) {
    const str = typeof item.str === 'string' ? item.str : '';
    const hasEOL = Boolean(item.hasEOL);
    if (str) {
      out += str;
    }
    out += hasEOL ? '\n' : ' ';
  }
  return out
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

async function extractPdfClientSide(
  arrayBuffer: ArrayBuffer,
  fileName: string,
  fileSize: number,
  id: string,
): Promise<NguonTaiLieu> {
  const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const workerModule = await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url');
  if (pdfjsLib.GlobalWorkerOptions && workerModule?.default) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;
  }

  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(arrayBuffer),
  });
  const pdfDoc = await loadingTask.promise;
  const pageCount = pdfDoc.numPages || 0;
  const textPages: string[] = [];
  const scanPages: ScanPageImage[] = [];
  let textPagesCount = 0;

  try {
    for (let pageNo = 1; pageNo <= pageCount; pageNo++) {
      const page = await pdfDoc.getPage(pageNo);
      const textContent = await page.getTextContent();
      const pageText = joinPdfTextContent(
        (textContent.items || []) as Array<Record<string, unknown>>,
      );

      if (pageText.length >= MIN_TEXT_CHARS_FOR_TEXT_PAGE) {
        textPagesCount++;
        textPages.push(`[Trang ${pageNo}]\n${pageText}`);
      } else if (typeof document !== 'undefined') {
        // Page has no text layer (scanned/image page): render & compress to JPEG <= 1600px
        const vp1 = page.getViewport({ scale: 1 });
        const longest = Math.max(vp1.width || 1, vp1.height || 1);
        const renderScale = Math.min(2, MAX_IMAGE_LONG_EDGE / longest);
        const viewport = page.getViewport({ scale: renderScale });

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({
            canvasContext: ctx,
            viewport,
            canvas,
          }).promise;
          const dataUrl = canvas.toDataURL('image/jpeg', JPEG_COMPRESSION_QUALITY);
          const commaIdx = dataUrl.indexOf(',');
          const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
          if (b64) {
            scanPages.push({
              pageNumber: pageNo,
              mimeType: 'image/jpeg',
              data: b64,
            });
          }
        }
      }
      page.cleanup?.();
    }
  } finally {
    const docCleanup = pdfDoc as unknown as {
      destroy?: () => Promise<void>;
      cleanup?: () => Promise<void>;
    };
    await (docCleanup.destroy?.() ?? docCleanup.cleanup?.());
  }

  const extractedText = textPages.join('\n\n').slice(0, MAX_EXTRACTED_CHARS);
  if (!extractedText && scanPages.length === 0) {
    throw new Error(
      `Không đọc được nội dung chữ hoặc trang ảnh từ tệp PDF "${fileName}".`,
    );
  }

  const partsDesc: string[] = [];
  if (textPagesCount > 0) {
    partsDesc.push(`trích chữ ${textPagesCount}/${pageCount} trang`);
  }
  if (scanPages.length > 0) {
    partsDesc.push(`${scanPages.length} trang scan (nén JPEG ≤1600px)`);
  }

  return {
    id,
    tenFile: fileName,
    loai: 'pdf',
    mimeType: 'application/pdf',
    kichThuoc: fileSize,
    extractedText: extractedText || undefined,
    scanPages: scanPages.length > 0 ? scanPages : undefined,
    pageCount,
    textPagesCount,
    ghiChu: `PDF ${pageCount} trang (${partsDesc.join(', ')})`,
  };
}

/**
 * Extracts text client-side from PDF (via pdfjs-dist), Word (.docx via mammoth),
 * and plain-text files (.txt/.md/.csv). Compresses images and PDF scan-only pages
 * in browser (max long edge 1600px, JPEG 0.8) so oversized files are never sent raw.
 */
export async function xuLyTepTaiLieu(file: File): Promise<NguonTaiLieu> {
  const loai = xacDinhLoaiTep(file.name, file.type);
  if (!loai) {
    throw new Error(
      `Định dạng tệp "${file.name}" chưa được hỗ trợ. Hỗ trợ: Ảnh (PNG/JPG/WEBP), PDF, Word (.docx), và văn bản (.txt/.md/.csv).`,
    );
  }

  const id = `src_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  if (loai === 'word') {
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.doc') && !lower.endsWith('.docx')) {
      throw new Error(
        `Tệp "${file.name}" là định dạng .doc cũ. Vui lòng lưu lại dưới dạng .docx hoặc .pdf để trích xuất văn bản chính xác.`,
      );
    }
    const buffer = await readFileAsArrayBuffer(file);
    const result = await mammoth.extractRawText({ arrayBuffer: buffer });
    const extracted = (result.value || '').trim();
    if (!extracted) {
      throw new Error(`Không trích xuất được nội dung văn bản từ tệp Word "${file.name}".`);
    }
    const clipped = extracted.slice(0, MAX_EXTRACTED_CHARS);
    const estPages = Math.max(1, Math.ceil(clipped.length / 2800));
    return {
      id,
      tenFile: file.name,
      loai: 'word',
      mimeType: file.type || 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      kichThuoc: file.size,
      extractedText: clipped,
      pageCount: estPages,
      textPagesCount: estPages,
      ghiChu: `Word đã trích văn bản (${clipped.length.toLocaleString('vi-VN')} ký tự)`,
    };
  }

  if (loai === 'van_ban') {
    const text = (await file.text()).trim();
    if (!text) {
      throw new Error(`Tệp văn bản "${file.name}" đang trống.`);
    }
    const clipped = text.slice(0, MAX_EXTRACTED_CHARS);
    const estPages = Math.max(1, Math.ceil(clipped.length / 2800));
    return {
      id,
      tenFile: file.name,
      loai: 'van_ban',
      mimeType: file.type || 'text/plain',
      kichThuoc: file.size,
      extractedText: clipped,
      pageCount: estPages,
      textPagesCount: estPages,
      ghiChu: `Văn bản (${clipped.length.toLocaleString('vi-VN')} ký tự)`,
    };
  }

  if (loai === 'pdf') {
    if (file.size > 60 * 1024 * 1024) {
      throw new Error(
        `Tệp PDF "${file.name}" lớn hơn 60MB. Vui lòng chia nhỏ tệp trước khi tải lên.`,
      );
    }
    const buffer = await readFileAsArrayBuffer(file);
    return extractPdfClientSide(buffer, file.name, file.size, id);
  }

  // Image -> always compress on browser to max 1600px JPEG 0.8 before upload
  if (file.size > 40 * 1024 * 1024) {
    throw new Error(
      `Ảnh "${file.name}" lớn hơn 40MB. Vui lòng chọn ảnh dung lượng nhỏ hơn.`,
    );
  }

  const compressed = await compressImageToJpeg(
    file,
    MAX_IMAGE_LONG_EDGE,
    JPEG_COMPRESSION_QUALITY,
  );

  return {
    id,
    tenFile: file.name,
    loai: 'anh',
    mimeType: compressed.mimeType,
    kichThuoc: file.size,
    base64Data: compressed.base64Data,
    pageCount: 1,
    ghiChu: `Ảnh nén ${compressed.width}×${compressed.height} JPEG 80% (${dinhDangKichThuocTep(file.size)} → ${dinhDangKichThuocTep(compressed.byteLength)})`,
  };
}

export function dinhDangKichThuocTep(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
