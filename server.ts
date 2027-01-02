import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { taoMoTaKhoMauChoAI } from './src/data/diagramBank.ts';
import {
  CUSTOM_TIKZ_CODE,
  type CauHinhTaoDe,
  type CauHoi,
  type CheDoBamTaiLieu,
  type ChuDeTaiLieu,
  type DangCauHoi,
  type DongMaTran,
  type MauHinh,
  type MauHinhLuuTru,
  type MonHoc,
  type MucChatLuong,
  type NguonTaiLieu,
  type PhanCauTrucDe,
  type SoLuongMucDo,
} from './src/types/exam.ts';
import { chuyenMauLuuTruThanhMauHinh } from './src/utils/customDiagramBank.ts';
import { docCauHinhDangNhap, taoMiddlewareDangNhap } from './src/utils/firebaseIdToken.ts';
import { docHanChotMs, taoMiddlewareHanChot } from './src/utils/hanChotVercel.ts';
import {
  docCauHinhKhoaRieng,
  KhoNganTheoKhoa,
  nguCanhGemini,
  taoMiddlewareKhoaRieng,
  trangThaiKhoaChoGiaoDien,
} from './src/utils/khoaGeminiRieng.ts';
import { canBangDapAnTracNghiem } from './src/utils/examShuffler.ts';
import {
  chiaKeHoachThanhNhom,
  chuanHoaBangChuDe,
  chuanHoaMaTranTuAI,
  kiemTraVaChuanHoaTrongSoAI,
  layDanhSachMucDoTheoSoLuong,
  THONG_BAO_AI_TRONG_SO_LOI,
  type KeHoachSinhCauHoi,
} from './src/utils/matrixExam.ts';
import {
  danhGiaChatLuongMotCau,
  danhGiaCongChatLuongDe,
  kiemTraKetQuaMathJSVoiDapAn,
  kiemTraLoiGiaiSach,
  kiemTraPhuongAnTracNghiem,
  kiemTraTinhToanMathJS,
  soSanhKiemDinhDocLap,
  tinhPhanBoDapAnMC,
} from './src/utils/qualityGate.ts';
import {
  chuanHoaDanhSachCauHoi,
  chuanHoaHinh,
  DANH_SACH_DANG_CAU_HO,
  dongBoHinhVaFigure,
  kiemTraCauHinhTaoDe,
  kiemTraDanhSachCauHoiSauSinh,
  NHAN_DANG_CAU_HO,
  taoFigureTuHinh,
  tongSoCauHoi,
} from './src/utils/questionSchema.ts';
import {
  chuanHoaDapAnTracNghiem,
  phanTichDungSai,
  soSanhDapAn,
  taoDuLieuGuiKiemDinh,
} from './src/utils/questionVerification.ts';
import {
  chunk,
  DailyQuotaError,
  formatGeminiErrorResponse,
  GeminiQueue,
  isDailyQuota,
  isQuotaError,
  isTransientOverloadError,
  parseRetryDelayMs,
  type WaitReason,
} from './src/utils/geminiQueue.ts';
import {
  chonCauCanKiemDinhAI,
  chuanHoaKetQuaNhomGiaiDocLap,
  taoPromptGiaiDocLapTheoNhom,
  tinhMaBamKiemDinh,
  type BatchIndependentItemResult,
} from './src/utils/verifyBatch.ts';
import { chuanHoaTexPackages, lamSachMaTikZ } from './src/utils/tikzHelpers.ts';
import { lamSachVanBanPrompt, STYLE_MAX_PROMPT_CHARS } from './src/utils/styleProfile.ts';
import {
  chuanHoaKetQuaRedTeam,
  LOAI_PHAT_HIEN_RED_TEAM,
  RED_TEAM_MAX_QUESTIONS,
  RED_TEAM_SYSTEM_INSTRUCTION,
  taoPromptRedTeam,
  type CauGuiRedTeam,
} from './src/utils/redTeam.ts';
import {
  buildScopePromptBlock,
  findLessonById,
  getAllLessonsForGrade,
  getAllowedTagsForLessons,
  resolveSelectedLessons,
} from './src/utils/curriculumCatalog.ts';
import {
  applyQuestionFigurePolicy,
  checkQuestionFigure,
  getFigureLibraryCheckTemplates,
  renderFigureSafe,
} from './src/utils/figureCheckAdapter.ts';
import { REG as figureLibraryREG, forLesson as figureLibraryForLesson } from './src/lib/figureLibrary.js';
import { dongBoVaoKho, type MauHinhNguoiDung, type RegEntry } from './src/utils/customFigure.ts';
import { napHinh, type GoiGemini, type YeuCauNap } from './src/utils/figureImport.ts';
import { metaTuDauDe, nhapDe, type AnhNhap, type GoiGeminiNhieuAnh } from './src/utils/examImport.ts';
import { kiemTraYeuCauVeLai, veLaiHinh as veLaiHinhTuAnh } from './src/utils/figureRedraw.ts';
import { deXuatDapAn, kiemTraYeuCauDeXuat, TOI_DA_ANH_MOI_CAU, type CauCanDapAn } from './src/utils/answerSuggest.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getGeminiClient(timeoutMs = 22000): GoogleGenAI {
  // Khóa riêng của người dùng (header x-gemini-key) được middleware đặt vào ngữ cảnh của lượt xử lý; không có thì dùng khóa máy chủ.
  const nc = nguCanhGemini.getStore();
  if (nc?.nguon === 'thieu') {
    throw new Error(
      'Ứng dụng này yêu cầu dùng khóa Gemini của chính bạn. Hãy bấm nút "Khóa Gemini" để dán khóa (lấy miễn phí tại aistudio.google.com/apikey).',
    );
  }
  const apiKey = nc?.khoa ?? process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'Chưa cấu hình GEMINI_API_KEY hợp lệ. Vui lòng thiết lập khóa API trong phần Settings > Secrets.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: timeoutMs,
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const waitListeners = new Set<(waitMs: number, reason: WaitReason) => void>();
const exhaustedModels = new Set<string>();

export const geminiQueue = new GeminiQueue({
  maxPerMinute: 4,
  maxRetries: 4,
  onWait: (waitMs, reason) => {
    for (const listener of waitListeners) {
      listener(waitMs, reason);
    }
  },
});

const khoNganTheoKhoa = new KhoNganTheoKhoa(
  () =>
    new GeminiQueue({
      maxPerMinute: 4,
      maxRetries: 4,
      onWait: (waitMs, reason) => {
        for (const listener of waitListeners) {
          listener(waitMs, reason);
        }
      },
    }),
);

/** Hàng đợi của lượt xử lý hiện tại: riêng theo khóa của người dùng, hoặc hàng đợi chung của máy chủ. */
function hangDoiHienTai(): GeminiQueue {
  return nguCanhGemini.getStore()?.queue ?? geminiQueue;
}

/** Danh sách model đã hết hạn mức ngày của lượt hiện tại (riêng theo khóa, hoặc chung của máy chủ). */
function modelDaHetHienTai(): Set<string> {
  return nguCanhGemini.getStore()?.daHetModel ?? exhaustedModels;
}

export function updateGeminiQueueRateLimit(planLimitPerMinute?: number): number {
  const num = Number(planLimitPerMinute);
  const effective =
    Number.isFinite(num) && num >= 1
      ? Math.max(1, Math.floor(num) - 1)
      : 4;
  hangDoiHienTai().maxPerMinute = effective;
  return effective;
}

function isTransientGeminiError(err: unknown): boolean {
  return isTransientOverloadError(err);
}

type GeminiContentPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } };

type GeminiContentsInput = string | { parts: GeminiContentPart[] };

async function generateJsonWithGemini(
  ai: GoogleGenAI,
  contents: GeminiContentsInput,
  systemInstruction: string,
  responseSchema: Record<string, unknown>,
  options?: {
    model?: string;
    signal?: AbortSignal;
    useFallbackOnTransient?: boolean;
    /** Số lần thử lại khi quá tải/Timeout trên mỗi model (mặc định 2). */
    maxTransientRetries?: number;
    stream?: boolean;
  },
): Promise<string> {
  const exhaustedModels = modelDaHetHienTai();
  const geminiQueue = hangDoiHienTai();
  const primaryModel = options?.model?.trim() || 'gemini-4-hydrogen';
  const fallbackModel = 'gemini-3.5-flash-lite';
  const canUseFallback =
    options?.useFallbackOnTransient !== false &&
    primaryModel !== fallbackModel &&
    !exhaustedModels.has(fallbackModel);

  const runOnModel = async (modelName: string): Promise<string> => {
    if (exhaustedModels.has(modelName)) {
      throw new DailyQuotaError('Đã hết hạn mức trong ngày');
    }
    if (geminiQueue.dayExhausted && !exhaustedModels.has(modelName)) {
      geminiQueue.dayExhausted = false;
    }
    return geminiQueue.run(async () => {
      const config: Record<string, unknown> = {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema,
      };
      if (modelName === 'gemini-4-hydrogen') {
        config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
      } else if (modelName === 'gemini-3.5-flash-lite' && options?.stream) {
        config.thinkingConfig = { thinkingLevel: ThinkingLevel.MINIMAL };
      }
      if (options?.signal) {
        config.abortSignal = options.signal;
      }
      if (options?.stream) {
        const stream = await ai.models.generateContentStream({
          model: modelName,
          contents,
          config,
        });
        let fullText = '';
        for await (const chunkItem of stream) {
          if (options?.signal?.aborted) {
            throw new DOMException('Aborted', 'AbortError');
          }
          const piece = typeof chunkItem?.text === 'string' ? chunkItem.text : '';
          if (piece) fullText += piece;
        }
        return fullText.trim();
      }
      const response = await ai.models.generateContent({
        model: modelName,
        contents,
        config,
      });
      return (response.text ?? '').trim();
    }, options?.signal, { maxTransientRetries: options?.maxTransientRetries });
  };

  try {
    return await runOnModel(primaryModel);
  } catch (err) {
    if (options?.signal?.aborted) throw err;
    if (err instanceof DailyQuotaError || isDailyQuota(err)) {
      exhaustedModels.add(primaryModel);
      if (!canUseFallback) {
        throw err instanceof DailyQuotaError
          ? err
          : new DailyQuotaError('Đã hết hạn mức trong ngày');
      }
    } else if (!isTransientGeminiError(err) && !isQuotaError(err)) {
      throw err;
    }

    if (!canUseFallback) {
      throw err;
    }

    try {
      return await runOnModel(fallbackModel);
    } catch (fbErr) {
      if (fbErr instanceof DailyQuotaError || isDailyQuota(fbErr)) {
        exhaustedModels.add(fallbackModel);
        throw fbErr instanceof DailyQuotaError
          ? fbErr
          : new DailyQuotaError('Đã hết hạn mức trong ngày');
      }
      throw fbErr;
    }
  }
}

/**
 * Single-shot streaming Gemini call (>= 120s HTTP timeout, fast flash-lite model,
 * minimal thinking) used by /api/doc-analyze-chunk and /api/doc-merge-topics.
 * Retries & 12.5s pacing are strictly driven by the browser RobustGemini runner
 * so no request ever enters an opaque multi-minute retry loop on the server.
 */
async function generateJsonSingleStreamFast(
  ai: GoogleGenAI,
  contents: GeminiContentsInput,
  systemInstruction: string,
  responseSchema: Record<string, unknown>,
  options?: {
    signal?: AbortSignal;
    maxOutputTokens?: number;
    onTextDelta?: (delta: string) => void;
  },
): Promise<string> {
  const modelName = 'gemini-3.5-flash-lite';
  const config: Record<string, unknown> = {
    systemInstruction,
    responseMimeType: 'application/json',
    responseSchema,
    thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
  };
  if (typeof options?.maxOutputTokens === 'number' && options.maxOutputTokens > 0) {
    config.maxOutputTokens = options.maxOutputTokens;
  }
  if (options?.signal) {
    config.abortSignal = options.signal;
  }

  const stream = await ai.models.generateContentStream({
    model: modelName,
    contents,
    config,
  });

  let fullText = '';
  for await (const chunkItem of stream) {
    if (options?.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const piece = typeof chunkItem?.text === 'string' ? chunkItem.text : '';
    if (piece) {
      fullText += piece;
      options?.onTextDelta?.(piece);
    }
  }
  return fullText.trim();
}

function buildMultimodalDocumentParts(
  sources: NguonTaiLieu[],
  vanBanThem: string,
  instructionText: string,
): { parts: GeminiContentPart[] } {
  const parts: GeminiContentPart[] = [];
  let docIdx = 1;

  for (const src of sources) {
    if (!src) continue;
    if (src.extractedText && src.extractedText.trim()) {
      const clipped = src.extractedText.trim().slice(0, 60000);
      parts.push({
        text: `[Nguồn ${docIdx} - ${src.loai === 'word' ? 'Word đã trích văn bản' : src.loai === 'pdf' ? 'PDF đã trích văn bản' : 'Văn bản'}: ${src.tenFile}]\n${clipped}`,
      });
      docIdx++;
    }
    if (Array.isArray(src.scanPages) && src.scanPages.length > 0) {
      const limitedScans = src.scanPages.slice(0, 6);
      for (const sp of limitedScans) {
        if (!sp?.data) continue;
        parts.push({
          text: `[Nguồn ${docIdx} - Trang scan ${sp.pageNumber}: ${src.tenFile}]`,
        });
        parts.push({
          inlineData: {
            mimeType: sp.mimeType || 'image/jpeg',
            data: sp.data,
          },
        });
      }
      docIdx++;
    } else if ((src.loai === 'anh' || src.loai === 'pdf') && src.base64Data) {
      parts.push({
        text: `[Nguồn ${docIdx} - ${src.loai === 'pdf' ? 'Tệp PDF' : 'Hình ảnh'}: ${src.tenFile}]`,
      });
      parts.push({
        inlineData: {
          mimeType: src.mimeType || (src.loai === 'pdf' ? 'application/pdf' : 'image/jpeg'),
          data: src.base64Data,
        },
      });
      docIdx++;
    }
  }

  if (vanBanThem.trim()) {
    parts.push({
      text: `[Nguồn ${docIdx} - Văn bản giáo viên dán trực tiếp]\n${vanBanThem.trim().slice(0, 60000)}`,
    });
  }

  parts.push({ text: instructionText });
  return { parts };
}

// Mẫu hình do giáo viên nạp (Bước 4j) nằm ở trình duyệt; mỗi yêu cầu gửi kèm mauNguoiDung để kho phía máy chủ khớp với kho phía trình duyệt.
function dongBoMauNguoiDungTuBody(body: unknown): void {
  const raw = (body as { mauNguoiDung?: unknown } | null | undefined)?.mauNguoiDung;
  if (!Array.isArray(raw)) return;
  dongBoVaoKho(figureLibraryREG as unknown as Record<string, RegEntry>, raw as MauHinhNguoiDung[]);
}

function parseExtraTemplates(raw: unknown): MauHinh[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (m): m is MauHinhLuuTru =>
        Boolean(m) &&
        typeof m.ma === 'string' &&
        typeof m.ten === 'string' &&
        typeof m.maTikZ === 'string',
    )
    .map(chuyenMauLuuTruThanhMauHinh);
}

function taoHuongDanHinhChoAI(
  mon: MonHoc,
  extraTemplates: MauHinh[],
  tuDongGanHinh: boolean,
  allowedTemplateIds?: string[],
  lessonIds?: string[],
): string {
  if (!tuDongGanHinh) {
    return [
      'Người dùng tắt tự động gắn hình:',
      '- Đặt hinh.maMau = "NONE", hinh.thongSoJson = "{}", hinh.placement = "below", hinh.maTikZTuViet = "", hinh.texPackages = "", hinh.moTaHinh = "" và figure.template_id = "NONE", figure.paramsJson = "{}", figure_note = "" cho tất cả câu hỏi.',
      '- KHÔNG dùng các cụm "hình vẽ", "hình bên", "như hình", "đồ thị", "sơ đồ", "bảng biến thiên", "mạch điện" trong noiDung; đề bài phải tự đủ dữ kiện bằng chữ/số.',
    ].join('\n');
  }

  const khoMauMoTa = taoMoTaKhoMauChoAI(mon, extraTemplates, lessonIds);
  const libIdsForLessons =
    mon === 'Vật lí' && Array.isArray(lessonIds) && lessonIds.length > 0
      ? Array.from(new Set(lessonIds.flatMap((id) => figureLibraryForLesson(id))))
      : [];
  const effectiveAllowed =
    libIdsForLessons.length > 0 ? libIdsForLessons : allowedTemplateIds;

  const restrictionNote =
    Array.isArray(effectiveAllowed)
      ? effectiveAllowed.length > 0
        ? `RÀNG BUỘC MẪU HÌNH THEO BÀI SGK: CHỈ được chọn template_id / maMau trong danh sách hợp lệ của đúng bài học (tập hợp: [${effectiveAllowed.join(', ')}], hoặc "NONE" nếu không cần hình). TUYỆT ĐỐI không chọn mẫu của bài khác.`
        : 'RÀNG BUỘC MẪU HÌNH THEO BÀI SGK: Các bài học đã chọn chủ yếu là lý thuyết/không dùng mẫu hình có sẵn (forLesson=[]). Đặt figure.template_id = "NONE", maMau = "NONE" cho câu hỏi lý thuyết; không tự bịa cụm "như hình".'
      : '';

  return [
    'Quy tắc BẮT BUỘC: CHỈ CHỌN MẪU HÌNH TRONG KHO, KHÔNG TỰ VẼ LẠI KHI ĐÃ CÓ MẪU & ĐỒNG NHẤT 100% SỐ LIỆU:',
    restrictionNote,
    '1. Nếu noiDung có nhắc đến bất kỳ cụm "hình vẽ", "hình bên", "như hình", "đồ thị", "sơ đồ", "bảng biến thiên", "mạch điện" thì BẮT BUỘC phải chọn đúng 1 template_id hợp lệ của bài học đó (hoặc chỉ dùng "CUSTOM_TIKZ" nếu hoàn toàn không có mẫu phù hợp). TUYỆT ĐỐI không để thiếu hình.',
    '2. Khi đã có mẫu phù hợp trong KHO MẪU HÌNH: CHỈ chọn `figure = { template_id, paramsJson, placement }` (và đồng bộ vào `hinh = { maMau: template_id, thongSoJson: paramsJson, placement, maTikZTuViet: "", texPackages: "", moTaHinh: "" }`). Hệ thống tự gọi FigureLibrary.render(template_id, params). KHÔNG thêm tham số lạ không có trong danh sách params của mẫu.',
    '3. Mọi giá trị trong `paramsJson` / `thongSoJson` PHẢI lấy ĐÚNG số liệu và đơn vị có trong đề bài (ví dụ đề nói khối lượng 2,5 kg thì param khối lượng = "2,5 kg" hoặc 2.5 theo đơn vị mặc định của mẫu; góc nghiêng 30° thì angle = 30). KHÔNG bịa số khác với đề.',
    '4. Nếu KHÔNG có mẫu nào trong danh sách bài học phù hợp: đặt `figure.template_id = "NONE"`, `hinh.maMau = "NONE"`, và viết `figure_note` mô tả ngắn hình cần vẽ. Chỉ trong trường hợp thực sự bắt buộc phải có hình mà kho không có mẫu thì mới đặt `maMau = "CUSTOM_TIKZ"` (câu đó sẽ được đánh dấu "Cần duyệt").',
    '5. placement: đặt "right" với hình gọn/cao (free_fall, incline, spring_oscillator, spring_hooke, capacitor, pendulum, hình học, nguyên tử); đặt "below" với đồ thị rộng hoặc sơ đồ ngang (vt_graph, two_vehicles, gas_graph, gas_work_area, mạch điện RLC, bảng biến thiên, chuỗi phản ứng).',
    '6. Khi bất khả kháng phải dùng "CUSTOM_TIKZ": đặt thongSoJson = "{}", viết thân TikZ vào maTikZTuViet (chỉ \\begin{tikzpicture}...\\end{tikzpicture}, \\begin{circuitikz}...\\end{circuitikz} hoặc \\chemfig{...}), phong cách >=Stealth, font=\\small. TRONG HÌNH CHỈ DÙNG KÝ HIỆU VÀ SỐ, TUYỆT ĐỐI KHÔNG DÙNG CHỮ TIẾNG VIỆT CÓ DẤU; không dùng \\text{...} (thay bằng \\mathrm{...}), không dùng tkz-euclide.',
    '7. Nếu câu hỏi lý thuyết thuần túy không cần hình: đặt template_id = "NONE", maMau = "NONE", thongSoJson = "{}", maTikZTuViet = "", figure_note = "".',
    `Danh sách KHO MẪU HÌNH hợp lệ (${mon}):`,
    khoMauMoTa,
  ]
    .filter(Boolean)
    .join('\n');
}

function chuanHoaVaApDungChinhSachHinh(
  questions: CauHoi[],
  selectedLessonIds?: string[],
): CauHoi[] {
  const defaultTags =
    Array.isArray(selectedLessonIds) && selectedLessonIds.length > 0
      ? getAllowedTagsForLessons(selectedLessonIds, 'Vật lí')
      : undefined;
  const figLibTemplates = getFigureLibraryCheckTemplates();

  return questions.map((q) => {
    const resolved = q.lessonId ? findLessonById(q.lessonId, 'Vật lí') : null;
    const lessonTags = resolved ? resolved.lesson.tags : defaultTags;
    const useLibOnly = Boolean(resolved || (defaultTags && defaultTags.length > 0));
    const applied = applyQuestionFigurePolicy(
      q,
      lessonTags,
      [],
      useLibOnly ? figLibTemplates : undefined,
    );

    const isCustom = applied.hinh?.maMau === CUSTOM_TIKZ_CODE;
    const nextHinh =
      applied.figure === null
        ? null
        : applied.hinh
          ? {
              ...applied.hinh,
              canDuyet: isCustom ? true : Boolean(applied.hinh.canDuyet),
            }
          : null;

    const synced = dongBoHinhVaFigure({
      ...(applied as CauHoi),
      hinh: nextHinh,
      needsReview: isCustom ? true : applied.needsReview,
    });
    return synced;
  });
}

async function kiemTraVaSuaPhamViBaiHoc(
  ai: GoogleGenAI,
  rawList: unknown,
  ctx: {
    mon: MonHoc;
    lop?: string;
    selectedLessonIds?: string[];
    customTopic?: string;
    extraTemplates: MauHinh[];
    tuDongGanHinh: boolean;
    signal?: AbortSignal;
    maxRetries?: number;
    stream?: boolean;
  },
): Promise<unknown> {
  if (!Array.isArray(rawList) || rawList.length === 0) return rawList;
  const selectedIds = Array.isArray(ctx.selectedLessonIds)
    ? ctx.selectedLessonIds.filter(Boolean)
    : [];
  if (selectedIds.length === 0 || ctx.mon !== 'Vật lí') return rawList;

  const allowedSet = new Set(selectedIds.map((id) => id.trim().toUpperCase()));
  const workingList = rawList.map((item) =>
    item && typeof item === 'object' ? { ...(item as Record<string, unknown>) } : item,
  );
  const scopeBlock = buildScopePromptBlock(
    selectedIds,
    ctx.mon,
    ctx.lop,
    ctx.customTopic,
  );
  const allowedTags = getAllowedTagsForLessons(selectedIds, ctx.mon);

  const MAX_SCOPE_RETRIES = Math.max(0, ctx.maxRetries ?? 2);
  for (let attempt = 0; attempt < MAX_SCOPE_RETRIES; attempt++) {
    if (ctx.signal?.aborted) break;
    const outOfScopeIndices: number[] = [];
    workingList.forEach((item, idx) => {
      const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const rawId = typeof obj.lessonId === 'string' ? obj.lessonId.trim().toUpperCase() : '';
      if (!rawId || !allowedSet.has(rawId)) {
        outOfScopeIndices.push(idx);
      }
    });

    if (outOfScopeIndices.length === 0) break;

    const retryItems = outOfScopeIndices.map((idx) => {
      const q = (workingList[idx] || {}) as Record<string, unknown>;
      return {
        index: idx,
        dang: q.dang || 'nhieu_lua_chon',
        mucDo: q.mucDo || 'Nhận biết',
        maOMaTran: q.maOMaTran || '',
        lyDo: `lessonId "${String(q.lessonId || 'trống')}" không nằm trong phạm vi [${selectedIds.join(', ')}]`,
      };
    });

    const regenPrompt = [
      `Có ${retryItems.length} câu hỏi bị lệch khỏi phạm vi bài học SGK đã chọn (lần sửa ${attempt + 1}/${MAX_SCOPE_RETRIES}).`,
      'Hãy SOẠN LẠI hoàn toàn các câu hỏi tại đúng các index sau (giữ nguyên index, dang, mucDo, maOMaTran) sao cho bám sát ĐÚNG một bài trong PHẠM VI BẮT BUỘC:',
      '',
      scopeBlock,
      '',
      taoHuongDanHinhChoAI(ctx.mon, ctx.extraTemplates, ctx.tuDongGanHinh, allowedTags, selectedIds),
      '',
      'Danh sách vị trí cần soạn lại:',
      JSON.stringify(retryItems, null, 2),
    ].join('\n');

    try {
      const rawRegen =
        (await generateJsonWithGemini(
          ai,
          regenPrompt,
          'Bạn là chuyên gia soạn đề Vật lí GDPT 2018. Hãy soạn lại đúng các câu bị lệch phạm vi, bắt buộc gắn lessonId, lessonTitle, source chuẩn theo bài học đã chọn.',
          {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                index: { type: Type.INTEGER },
                dang: { type: Type.STRING },
                mucDo: { type: Type.STRING },
                noiDung: { type: Type.STRING },
                phuongAn: { type: Type.ARRAY, items: { type: Type.STRING } },
                dapAn: { type: Type.STRING },
                loiGiai: { type: Type.STRING },
                lessonId: { type: Type.STRING },
                lessonTitle: { type: Type.STRING },
                source: { type: Type.STRING },
                figure_note: { type: Type.STRING },
                figure: {
                  type: Type.OBJECT,
                  properties: {
                    template_id: { type: Type.STRING },
                    paramsJson: { type: Type.STRING },
                    placement: { type: Type.STRING },
                  },
                  required: ['template_id', 'paramsJson', 'placement'],
                },
                hinh: {
                  type: Type.OBJECT,
                  properties: {
                    maMau: { type: Type.STRING },
                    thongSoJson: { type: Type.STRING },
                    placement: { type: Type.STRING },
                    maTikZTuViet: { type: Type.STRING },
                    texPackages: { type: Type.STRING },
                    moTaHinh: { type: Type.STRING },
                  },
                  required: [
                    'maMau',
                    'thongSoJson',
                    'placement',
                    'maTikZTuViet',
                    'texPackages',
                    'moTaHinh',
                  ],
                },
              },
              required: [
                'index',
                'dang',
                'mucDo',
                'noiDung',
                'phuongAn',
                'dapAn',
                'loiGiai',
                'lessonId',
                'lessonTitle',
                'source',
                'hinh',
              ],
            },
          },
          { signal: ctx.signal, stream: ctx.stream },
        )) || '[]';

      const parsed = JSON.parse(rawRegen);
      if (Array.isArray(parsed)) {
        for (const r of parsed) {
          if (!r || typeof r !== 'object') continue;
          const obj = r as Record<string, unknown>;
          const idx = Number(obj.index);
          if (!Number.isInteger(idx) || idx < 0 || idx >= workingList.length) continue;
          const prev = (workingList[idx] || {}) as Record<string, unknown>;
          workingList[idx] = {
            ...prev,
            ...obj,
            dang: prev.dang || obj.dang,
            mucDo: prev.mucDo || obj.mucDo,
            maOMaTran: prev.maOMaTran || obj.maOMaTran,
          };
        }
      }
    } catch {
      break;
    }
  }

  return workingList;
}

async function kiemTraVaSuaHinhSauKhiSinh(
  ai: GoogleGenAI,
  rawList: unknown,
  mon: MonHoc,
  extraTemplates: MauHinh[],
  tuDongGanHinh: boolean,
  selectedLessonIds?: string[],
  options?: {
    signal?: AbortSignal;
    maxRetries?: number;
    stream?: boolean;
  },
): Promise<unknown> {
  if (!Array.isArray(rawList) || rawList.length === 0) return rawList;

  const workingList = rawList.map((item) =>
    item && typeof item === 'object' ? { ...(item as Record<string, unknown>) } : item,
  );
  const allowedTags =
    Array.isArray(selectedLessonIds) && selectedLessonIds.length > 0
      ? getAllowedTagsForLessons(selectedLessonIds, mon)
      : undefined;
  const khoMauMoTa = taoMoTaKhoMauChoAI(mon, extraTemplates, selectedLessonIds);
  const figLibTemplates = getFigureLibraryCheckTemplates();
  const MAX_REPAIRS = Math.max(0, options?.maxRetries ?? 2);
  const missingFigureRetried = new Set<number>();

  for (let attempt = 0; attempt < MAX_REPAIRS; attempt++) {
    if (options?.signal?.aborted) break;
    const errors = kiemTraDanhSachCauHoiSauSinh(
      workingList,
      extraTemplates,
      tuDongGanHinh,
    );

    const errorByIdx = new Map<number, string>();
    for (const err of errors) {
      errorByIdx.set(err.index, err.lyDo);
    }

    // Validate FigureLibrary.render(template_id, params) + checkFigure so render throws,
    // MISSING_FIGURE, KEYWORD_MISMATCH, OUT_OF_LESSON, or PARAM_MISMATCH trigger targeted repair
    workingList.forEach((item, idx) => {
      if (errorByIdx.has(idx)) return;
      if (!tuDongGanHinh) return;
      const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const qLessonId = typeof obj.lessonId === 'string' ? obj.lessonId : undefined;
      const lessonInfo = qLessonId ? findLessonById(qLessonId, 'Vật lí') : null;
      const lessonTags = lessonInfo ? lessonInfo.lesson.tags : allowedTags;
      const normalizedHinh = chuanHoaHinh(obj.hinh, extraTemplates, obj.figure);
      const fig = taoFigureTuHinh(normalizedHinh);

      if (fig && fig.template_id !== CUSTOM_TIKZ_CODE && figLibTemplates[fig.template_id]) {
        const rendered = renderFigureSafe(fig.template_id, fig.params);
        if (!rendered.ok) {
          errorByIdx.set(idx, `Lỗi kết xuất FigureLibrary (${fig.template_id}): ${rendered.error}`);
          return;
        }
      }

      const res = checkQuestionFigure(
        {
          noiDung: typeof obj.noiDung === 'string' ? obj.noiDung : '',
          phuongAn: Array.isArray(obj.phuongAn) ? obj.phuongAn.map(String) : [],
          loiGiai: typeof obj.loiGiai === 'string' ? obj.loiGiai : '',
          lessonId: qLessonId,
          figure: fig ?? undefined,
        },
        lessonTags,
        extraTemplates,
        lessonInfo ? figLibTemplates : undefined,
      );

      if (res.code === 'MISSING_FIGURE') {
        if (!missingFigureRetried.has(idx)) {
          missingFigureRetried.add(idx);
          errorByIdx.set(idx, res.reasons.join(' '));
        }
      } else if (
        res.status === 'error' &&
        !(Array.isArray(lessonTags) && lessonTags.length === 0)
      ) {
        const suggestHint = res.suggest ? ` Gợi ý dùng mẫu: "${res.suggest}".` : '';
        errorByIdx.set(idx, `${res.reasons.join(' ')}${suggestHint}`);
      }
    });

    if (errorByIdx.size === 0) break;

    const failedItems = Array.from(errorByIdx.entries()).map(([idx, lyDo]) => {
      const q = workingList[idx] as Record<string, unknown> | undefined;
      return {
        index: idx,
        lessonId: q?.lessonId ?? '',
        noiDung: q?.noiDung ?? '',
        figure: q?.figure ?? null,
        hinh: q?.hinh ?? null,
        lyDoLoi: lyDo,
      };
    });

    const repairPrompt = [
      `Có ${failedItems.length} câu hỏi bị lỗi ở phần hình minh họa hoặc thiếu hình bắt buộc (lần sửa ${attempt + 1}/${MAX_REPAIRS}). Hãy sửa ĐÚNG các câu này và trả về mảng JSON theo schema:`,
      '- Nếu FigureLibrary.render báo lỗi tham số hoặc PARAM_MISMATCH: kiểm tra đúng tên tham số của mẫu trong danh sách, sửa paramsJson/thongSoJson cho khớp 100% số liệu & đơn vị trong đề bài.',
      '- Nếu câu hỏi nhắc đến hình vẽ/đồ thị/sơ đồ/mạch điện (MISSING_FIGURE): chọn mẫu hợp lệ trong danh sách bài học hoặc viết figure_note ngắn nếu không có mẫu.',
      '- Nếu mẫu hình sai từ khóa (KEYWORD_MISMATCH) hoặc sai bài học (OUT_OF_LESSON): đổi sang mẫu gợi ý hoặc mẫu hợp lệ của đúng lessonId.',
      '- Nếu CUSTOM_TIKZ có tiếng Việt có dấu hoặc dùng tkz-euclide: sửa lại mã TikZ sạch.',
      '',
      allowedTags && allowedTags.length > 0
        ? `CÁC MẪU ĐƯỢC PHÉP THEO BÀI SGK: [${allowedTags.join(', ')}]\n`
        : '',
      tuDongGanHinh ? `KHO MẪU HÌNH (${mon}):\n${khoMauMoTa}\n` : '',
      'Danh sách câu cần sửa:',
      JSON.stringify(failedItems, null, 2),
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const repairText =
        (await generateJsonWithGemini(
          ai,
          repairPrompt,
          'Bạn là bộ kiểm tra và sửa lỗi hình minh họa TikZ + tham số FigureLibrary cho câu hỏi Toán - Lí - Hóa. Trả về đúng mảng JSON gồm index, noiDung, figure, figure_note, hinh đã được sửa hoàn chỉnh.',
          {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                index: { type: Type.INTEGER },
                noiDung: { type: Type.STRING },
                figure_note: { type: Type.STRING },
                figure: {
                  type: Type.OBJECT,
                  properties: {
                    template_id: { type: Type.STRING },
                    paramsJson: { type: Type.STRING },
                    placement: { type: Type.STRING },
                  },
                  required: ['template_id', 'paramsJson', 'placement'],
                },
                hinh: {
                  type: Type.OBJECT,
                  properties: {
                    maMau: { type: Type.STRING },
                    thongSoJson: { type: Type.STRING },
                    placement: { type: Type.STRING },
                    maTikZTuViet: { type: Type.STRING },
                    texPackages: { type: Type.STRING },
                    moTaHinh: { type: Type.STRING },
                  },
                  required: [
                    'maMau',
                    'thongSoJson',
                    'placement',
                    'maTikZTuViet',
                    'texPackages',
                    'moTaHinh',
                  ],
                },
              },
              required: ['index', 'noiDung', 'hinh'],
            },
          },
          { signal: options?.signal, stream: options?.stream },
        )) || '[]';

      const repaired = JSON.parse(repairText);
      if (Array.isArray(repaired)) {
        for (const r of repaired) {
          if (!r || typeof r !== 'object') continue;
          const obj = r as Record<string, unknown>;
          const idx = Number(obj.index);
          if (!Number.isInteger(idx) || idx < 0 || idx >= workingList.length) continue;
          const target = workingList[idx] as Record<string, unknown>;
          if (typeof obj.noiDung === 'string' && obj.noiDung.trim()) {
            target.noiDung = obj.noiDung.trim();
          }
          if (typeof obj.figure_note === 'string') {
            target.figure_note = obj.figure_note.trim();
          }
          if (obj.figure && typeof obj.figure === 'object') {
            target.figure = obj.figure;
          }
          if (obj.hinh && typeof obj.hinh === 'object') {
            target.hinh = obj.hinh;
          }
        }
      }
    } catch {
      break;
    }
  }

  return workingList;
}

const PARAM_TEMPLATE_PROMPT_BLOCK =
  'Với câu bài tập định lượng, ngoài nội dung câu hãy trả thêm paramTemplate để máy tự đổi số liệu: dang; stemTemplate (đề bài có chỗ trống {ten_tham_so}, tên tham số chỉ gồm chữ cái, chữ số và dấu _); params [{name,min,max,step,decimals}]; constraints (danh sách biểu thức điều kiện, ví dụ "v0 < v"); answerExpr (biểu thức đáp án chỉ dùng + - * / ^ %, sqrt, abs, sin, cos, tan, sind, cosd, tand, log, log10, exp, pow, min, max, round, floor, ceil, hằng pi, e và tên tham số); answerDecimals; unit; distractors (ít nhất 3 biểu thức mô phỏng lỗi sai thường gặp: quên đổi đơn vị, nhầm công thức, thiếu hệ số 1/2...); solutionTemplate (lời giải, dùng {ten_tham_so}, {ketqua}, {unit}); figureBinding (ánh xạ tham số sang params của mẫu hình trong kho nếu câu có hình: "{h}" lấy số, "=2*h" biểu thức, "{h} m" chuỗi). Câu trả lời ngắn: đáp án tối đa 4 ký tự kể cả dấu - và dấu phẩy. KHÔNG dùng code JavaScript, KHÔNG dùng dấu chấm truy cập thuộc tính hay chỉ số mảng.';

const PARAM_TEMPLATE_SCHEMA = {
  type: Type.OBJECT,
  description:
    'Tùy chọn (chỉ trả cho câu bài tập định lượng nhieu_lua_chon hoặc tra_loi_ngan). Để máy tự đổi số liệu và tính đáp án bằng code.',
  properties: {
    dang: {
      type: Type.STRING,
      description: 'nhieu_lua_chon hoặc tra_loi_ngan',
    },
    stemTemplate: {
      type: Type.STRING,
      description: 'Đề bài có chỗ trống {ten_tham_so}',
    },
    params: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          min: { type: Type.NUMBER },
          max: { type: Type.NUMBER },
          step: { type: Type.NUMBER },
          decimals: { type: Type.NUMBER },
        },
        required: ['name', 'min', 'max'],
      },
    },
    constraints: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    answerExpr: { type: Type.STRING },
    answerDecimals: { type: Type.NUMBER },
    unit: { type: Type.STRING },
    distractors: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    optionTemplate: { type: Type.STRING },
    solutionTemplate: { type: Type.STRING },
    figureBindingJson: {
      type: Type.STRING,
      description:
        'Chuỗi JSON biểu diễn figureBinding (ánh xạ tên tham số mẫu hình sang "{h}", "=2*h" hoặc "{h} m"), để "{}" nếu không có hình.',
    },
    maxChars: { type: Type.NUMBER },
  },
  required: ['dang', 'stemTemplate', 'params', 'answerExpr'],
};

function buildPrompt(
  config: CauHinhTaoDe & { phongCach?: string },
  extraTemplates: MauHinh[] = [],
): string {
  const safeStyle =
    typeof config.phongCach === 'string' && config.phongCach.trim()
      ? lamSachVanBanPrompt(config.phongCach).slice(0, STYLE_MAX_PROMPT_CHARS)
      : '';
  const scopeBlock = buildScopePromptBlock(
    config.selectedLessonIds,
    config.mon,
    config.lop,
    config.chuDe,
  );
  const selectedLessons = resolveSelectedLessons(
    config.selectedLessonIds,
    config.mon,
    config.lop,
  );
  const allowedTags =
    selectedLessons.length > 0
      ? getAllowedTagsForLessons(config.selectedLessonIds, config.mon)
      : undefined;

  const topicHeading =
    selectedLessons.length > 0
      ? `Hãy soạn bộ câu hỏi kiểm tra môn ${config.mon} - ${config.lop}, BÁM SÁT các bài SGK đã chọn (${selectedLessons.map((l) => `Bài ${l.lesson.no}`).join(', ')})${config.chuDe.trim() ? `, yêu cầu bổ sung: "${config.chuDe.trim()}"` : ''}.`
      : `Hãy soạn bộ câu hỏi kiểm tra môn ${config.mon} - ${config.lop}, chủ đề: "${config.chuDe.trim()}".`;

  return [
    topicHeading,
    scopeBlock ? `\n${scopeBlock}` : '',
    '',
    'Số lượng câu hỏi BẮT BUỘC theo đúng 4 dạng sau:',
    `- Nhiều lựa chọn (dang = "nhieu_lua_chon"): ${config.soCauTheoDang.nhieu_lua_chon} câu. Mỗi câu có đúng 4 phương án sạch sẽ trong mảng phuongAn (chỉ ghi nội dung phương án, không thêm A./B./C./D., không ghi chú thích nháp) và dapAn là "A", "B", "C" hoặc "D".`,
    `- Đúng/Sai (dang = "dung_sai"): ${config.soCauTheoDang.dung_sai} câu. Mỗi câu có 4 mệnh đề trong mảng phuongAn theo định dạng "a) ...", "b) ...", "c) ...", "d) ..." và dapAn ghi rõ từng ý, ví dụ: "a: Đúng, b: Sai, c: Đúng, d: Sai".`,
    `- Trả lời ngắn (dang = "tra_loi_ngan"): ${config.soCauTheoDang.tra_loi_ngan} câu. Mảng phuongAn để rỗng [] và dapAn là giá trị kết quả ngắn gọn (số hoặc cụm ngắn).`,
    `- Tự luận (dang = "tu_luan"): ${config.soCauTheoDang.tu_luan} câu. Mảng phuongAn để rỗng [] và dapAn là tóm tắt đáp số/ý chính.`,
    '',
    `Phân bố câu hỏi vào các mức độ nhận thức được chọn: ${config.mucDoDuocChon.join(', ')}.`,
    '',
    'Quy tắc viết công thức (hiển thị bằng KaTeX + mhchem và xuất XeLaTeX):',
    '- MỌI công thức, ký hiệu vật lí/toán học có lệnh LaTeX (như \\vec, \\frac, \\mu, \\sqrt, chỉ số dưới, số mũ) ở CẢ đề bài (noiDung), TỪNG phương án (phuongAn), đáp án (dapAn) và lời giải (loiGiai) BẮT BUỘC đặt trong $...$ (inline) hoặc $$...$$ (display). Ví dụ đúng: "$\\vec{a} = \\frac{\\vec{F}}{m}$", "$F_{\\mathrm{ms}} = \\mu_t N$". TUYỆT ĐỐI không viết \\vec, \\frac, \\mu hay F_ms trần ngoài dấu $...$.',
    '- Với công thức hóa học hoặc phương trình hóa học, BẮT BUỘC dùng \\ce{...} bên trong $...$, ví dụ: $\\ce{H2SO4}$, $\\ce{Fe + 2HCl -> FeCl2 + H2 ^}$.',
    '- Lời giải (loiGiai) phải trình bày rõ ràng, từng bước, súc tích, đúng kiến thức GDPT 2018 Việt Nam. TUYỆT ĐỐI không viết lời nháp hay tự chỉnh sửa trong lời giải (không dùng các từ như "chờ đã", "khoan", "đợi chút", "xin lỗi", "kiểm tra lại", "hãy giả sử", "sửa lại đề").',
    '- Với câu nhieu_lua_chon và dung_sai: trong trường saiLam (tùy chọn), với mỗi phương án SAI (chỉ số 0..3), ghi một câu ngắn ≤ 80 ký tự nêu sai lầm điển hình của học sinh dẫn tới phương án đó.',
    safeStyle ? `\n${safeStyle}` : '',
    '',
    taoHuongDanHinhChoAI(
      config.mon,
      extraTemplates,
      config.tuDongGanHinh,
      allowedTags,
      config.selectedLessonIds,
    ),
    '',
    PARAM_TEMPLATE_PROMPT_BLOCK,
  ]
    .filter((s) => s !== undefined)
    .join('\n');
}

// ==================== SERVER QUALITY GATE PIPELINE ====================

async function chaySongSongCoGioiHan<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, idx: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIdx = 0;

  async function runWorker() {
    while (true) {
      const current = nextIdx++;
      if (current >= items.length) break;
      results[current] = await worker(items[current], current);
    }
  }

  const count = Math.max(1, Math.min(concurrency, items.length));
  await Promise.all(Array.from({ length: count }, () => runWorker()));
  return results;
}

async function giaiDocLapTheoNhomServer(
  ai: GoogleGenAI,
  batch: CauHoi[],
  mon: MonHoc | undefined,
  extraTemplates: MauHinh[],
  model?: string,
  signal?: AbortSignal,
): Promise<Map<string, BatchIndependentItemResult>> {
  const prompt = taoPromptGiaiDocLapTheoNhom(batch, mon, extraTemplates);
  const rawJson =
    (await generateJsonWithGemini(
      ai,
      prompt,
      'Bạn là giám khảo độc lập Toán - Lí - Hóa. Chỉ dựa vào đề bài và hình vẽ để giải chính xác từng câu trong danh sách, trả về MỘT mảng JSON đúng schema.',
      {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            dapAn: { type: Type.STRING },
            hasNumericValue: { type: Type.BOOLEAN },
            finalValue: { type: Type.NUMBER },
            finalUnit: { type: Type.STRING },
            conclusion: { type: Type.STRING },
            duKienHopLe: { type: Type.BOOLEAN },
            lyDoThieuHoacMauThuan: { type: Type.STRING },
          },
          required: [
            'id',
            'dapAn',
            'hasNumericValue',
            'finalValue',
            'finalUnit',
            'conclusion',
            'duKienHopLe',
            'lyDoThieuHoacMauThuan',
          ],
        },
      },
      { model, signal },
    )) || '[]';

  const parsed = JSON.parse(rawJson) as unknown;
  return chuanHoaKetQuaNhomGiaiDocLap(parsed, batch);
}

async function vietLaiLoiGiaiSachTheoNhomServer(
  ai: GoogleGenAI,
  batch: CauHoi[],
  mon?: MonHoc,
  model?: string,
  signal?: AbortSignal,
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (batch.length === 0) return map;

  const prompt = [
    `Hãy viết lại LỜI GIẢI CHI TIẾT sạch sẽ cho ${batch.length} câu hỏi ${mon ? `môn ${mon} ` : ''}sau (giữ nguyên id từng câu):`,
    'YÊU CẦU: Trình bày mạch lạc bằng KaTeX ($...$) và $\\ce{...}$ nếu là Hóa; TUYỆT ĐỐI KHÔNG chứa từ ngữ nháp ("chờ đã", "khoan", "đợi chút", "xin lỗi", "kiểm tra lại", "hãy giả sử", "sửa lại đề").',
    '',
    ...batch.map((q) =>
      JSON.stringify({
        id: q.id,
        noiDung: q.noiDung,
        phuongAn: q.phuongAn,
        dapAn: q.dapAn,
      }),
    ),
  ].join('\n');

  const raw =
    (await generateJsonWithGemini(
      ai,
      prompt,
      'Viết lại lời giải hoàn chỉnh, sạch sẽ, không nháp, trả về mảng JSON gồm id và loiGiai.',
      {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            loiGiai: { type: Type.STRING },
          },
          required: ['id', 'loiGiai'],
        },
      },
      { model, signal },
    )) || '[]';

  const parsed = JSON.parse(raw) as unknown;
  if (Array.isArray(parsed)) {
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const id = typeof obj.id === 'string' ? obj.id.trim() : '';
      const sol = typeof obj.loiGiai === 'string' ? obj.loiGiai.trim() : '';
      if (id && sol) map.set(id, sol);
    }
  }
  return map;
}

const BATCH_QUESTION_ITEM_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    id: { type: Type.STRING },
    dang: { type: Type.STRING },
    mucDo: { type: Type.STRING },
    noiDung: { type: Type.STRING },
    phuongAn: { type: Type.ARRAY, items: { type: Type.STRING } },
    dapAn: { type: Type.STRING },
    loiGiai: { type: Type.STRING },
    figure_note: { type: Type.STRING },
    figure: {
      type: Type.OBJECT,
      properties: {
        template_id: { type: Type.STRING },
        paramsJson: { type: Type.STRING },
        placement: { type: Type.STRING },
      },
      required: ['template_id', 'paramsJson', 'placement'],
    },
    hinh: {
      type: Type.OBJECT,
      properties: {
        maMau: { type: Type.STRING },
        thongSoJson: { type: Type.STRING },
        placement: { type: Type.STRING },
        maTikZTuViet: { type: Type.STRING },
        texPackages: { type: Type.STRING },
        moTaHinh: { type: Type.STRING },
      },
      required: [
        'maMau',
        'thongSoJson',
        'placement',
        'maTikZTuViet',
        'texPackages',
        'moTaHinh',
      ],
    },
  },
  required: ['id', 'dang', 'mucDo', 'noiDung', 'phuongAn', 'dapAn', 'loiGiai', 'hinh'],
};

async function suaHoacThayTheTheoNhomServer(
  ai: GoogleGenAI,
  brokenItems: Array<{ cauHoi: CauHoi; cacLoi: string[]; replaceBrandNew?: boolean }>,
  ctx: {
    mon: MonHoc;
    lop?: string;
    chuDe?: string;
    extraTemplates: MauHinh[];
    tuDongGanHinh: boolean;
  },
  model?: string,
  signal?: AbortSignal,
): Promise<Map<string, CauHoi>> {
  const result = new Map<string, CauHoi>();
  if (brokenItems.length === 0) return result;

  const itemLessonIds = Array.from(
    new Set(
      brokenItems
        .map((b) => b.cauHoi.lessonId)
        .filter((v): v is string => Boolean(v)),
    ),
  );
  const allowedTags =
    itemLessonIds.length > 0
      ? getAllowedTagsForLessons(itemLessonIds, ctx.mon)
      : undefined;
  const scopeHint =
    itemLessonIds.length > 0
      ? buildScopePromptBlock(itemLessonIds, ctx.mon, ctx.lop, ctx.chuDe)
      : '';

  const prompt = [
    `Có ${brokenItems.length} câu hỏi môn ${ctx.mon}${ctx.lop ? ` - ${ctx.lop}` : ''} cần được sửa triệt để hoặc soạn lại câu mới thay thế ở cùng ô ma trận.`,
    'Giữ nguyên đúng `id`, `dang`, `mucDo` của từng câu; trả về MỘT mảng JSON.',
    '- Đảm bảo đầy đủ dữ kiện, không tự mâu thuẫn, tính toán chính xác.',
    '- Nếu là nhieu_lua_chon: 4 phương án khác nhau về giá trị và đơn vị, đáp án đúng nằm trong A–D.',
    '- Lời giải sạch sẽ, tuyệt đối KHÔNG dùng "chờ đã", "khoan", "đợi chút", "xin lỗi", "kiểm tra lại", "hãy giả sử", "sửa lại đề".',
    scopeHint ? `\n${scopeHint}` : '',
    '',
    ...brokenItems.map(({ cauHoi, cacLoi, replaceBrandNew }, i) =>
      JSON.stringify({
        stt: i + 1,
        id: cauHoi.id,
        hanhDong: replaceBrandNew ? 'SOAN_CAU_MOI_CUNG_O_MA_TRAN' : 'SUA_TRUC_TIEP_HOAC_VIET_LAI',
        dang: cauHoi.dang,
        mucDo: cauHoi.mucDo,
        maOMaTran: cauHoi.maOMaTran || '',
        lessonId: cauHoi.lessonId || '',
        lessonTitle: cauHoi.lessonTitle || '',
        nguonTaiLieu: cauHoi.nguonTaiLieu || '',
        noiDung: cauHoi.noiDung,
        phuongAn: cauHoi.phuongAn,
        dapAn: cauHoi.dapAn,
        loiGiai: cauHoi.loiGiai,
        hinh: cauHoi.hinh,
        loiCanSua: cacLoi,
      }),
    ),
    '',
    taoHuongDanHinhChoAI(
      ctx.mon,
      ctx.extraTemplates,
      ctx.tuDongGanHinh,
      allowedTags,
      itemLessonIds,
    ),
  ]
    .filter(Boolean)
    .join('\n');

  const rawJson =
    (await generateJsonWithGemini(
      ai,
      prompt,
      'Bạn là chuyên gia thẩm định và sửa/thay thế câu hỏi Toán - Lí - Hóa chuẩn xác tuyệt đối. Trả về mảng JSON các câu hỏi hoàn chỉnh theo schema.',
      {
        type: Type.ARRAY,
        items: BATCH_QUESTION_ITEM_SCHEMA,
      },
      { model, signal },
    )) || '[]';

  const parsed = JSON.parse(rawJson) as unknown;
  if (!Array.isArray(parsed)) return result;

  const byId = new Map(brokenItems.map((b) => [b.cauHoi.id, b.cauHoi]));
  for (const rawItem of parsed) {
    if (!rawItem || typeof rawItem !== 'object') continue;
    const obj = rawItem as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim() : '';
    const orig = byId.get(id);
    if (!orig) continue;

    const normalized = chuanHoaDanhSachCauHoi(
      [
        {
          ...obj,
          id: orig.id,
          dang: orig.dang,
          mucDo: orig.mucDo,
          maOMaTran: orig.maOMaTran,
          nguonTaiLieu: orig.nguonTaiLieu,
          ngoaiTaiLieu: orig.ngoaiTaiLieu,
          ghiChuPhamVi: orig.ghiChuPhamVi,
          lessonId: orig.lessonId,
          lessonTitle: orig.lessonTitle,
          source: orig.source,
        },
      ],
      ctx.extraTemplates,
    );
    if (normalized[0]) {
      const checked = chuanHoaVaApDungChinhSachHinh(
        [dongBoHinhVaFigure(normalized[0])],
        orig.lessonId ? [orig.lessonId] : undefined,
      )[0];
      result.set(orig.id, checked || dongBoHinhVaFigure(normalized[0]));
    }
  }

  return result;
}

function kiemTraCucBoMotCau(
  cauHoi: CauHoi,
  extraTemplates: MauHinh[],
  tuDongGanHinh: boolean,
): string[] {
  const loi: string[] = [];
  if (!cauHoi.noiDung.trim()) loi.push('Nội dung câu hỏi bị trống.');
  if (!cauHoi.dapAn.trim()) loi.push('Chưa có đáp án.');

  const mc = kiemTraPhuongAnTracNghiem(cauHoi);
  if (!mc.hopLe) loi.push(...mc.loi);

  if (cauHoi.dang === 'dung_sai') {
    const flags = phanTichDungSai(cauHoi.dapAn);
    if (cauHoi.phuongAn.length !== 4 || flags.some((f) => f === null)) {
      loi.push('Câu Đúng/Sai thiếu đủ 4 mệnh đề hoặc đáp án a-d chưa rõ.');
    }
  }

  const cleanSol = kiemTraLoiGiaiSach(cauHoi.loiGiai);
  if (!cleanSol.sach) {
    loi.push(`Lời giải chứa cụm từ nháp: ${cleanSol.cumViPham.join(', ')}.`);
  }
  const cleanStem = kiemTraLoiGiaiSach(cauHoi.noiDung);
  if (!cleanStem.sach) {
    loi.push(`Đề bài chứa cụm từ nháp: ${cleanStem.cumViPham.join(', ')}.`);
  }

  const localMath = kiemTraTinhToanMathJS(cauHoi);
  if (!localMath.hopLe) {
    loi.push(...localMath.loi);
  }

  const figErrs = kiemTraDanhSachCauHoiSauSinh([cauHoi], extraTemplates, tuDongGanHinh);
  for (const fe of figErrs) {
    loi.push(fe.lyDo);
  }

  return loi;
}

function canBangDapAnVaCapNhatKiemDinh(questions: CauHoi[], seed: string): CauHoi[] {
  const balanced = canBangDapAnTracNghiem(questions, seed);
  return balanced.map((q, idx) => {
    const orig = questions[idx];
    if (
      q.dang === 'nhieu_lua_chon' &&
      orig?.kiemDinh?.trangThai === 'khop' &&
      q.dapAn !== orig.dapAn
    ) {
      return {
        ...q,
        kiemDinh: {
          ...orig.kiemDinh,
          dapAnKiemDinh: chuanHoaDapAnTracNghiem(q.dapAn),
          hash: tinhMaBamKiemDinh(q),
        },
      };
    }
    return q;
  });
}

function taoKetQuaChuaKiemDinh(cauHoi: CauHoi, lyDo: string): CauHoi {
  return {
    ...cauHoi,
    kiemDinh: {
      trangThai: 'chua_kiem_dinh',
      dapAnKiemDinh: '',
      loiGiaiKiemDinh: '',
      conclusion: '',
      finalValue: null,
      finalUnit: '',
      lyDo,
      hash: tinhMaBamKiemDinh(cauHoi),
      thoiGian: new Date().toISOString(),
    },
  };
}

export interface QualityGateProgressCallbacks {
  onProgress?: (done: number, total: number, questions: CauHoi[]) => void;
  onDailyQuotaExhausted?: (message: string) => void;
}

async function chayCongChatLuongServer(
  ai: GoogleGenAI,
  questions: CauHoi[],
  ctx: {
    mon: MonHoc;
    lop?: string;
    chuDe?: string;
    extraTemplates: MauHinh[];
    tuDongGanHinh: boolean;
    verifyModel?: string;
    onlyUnverified?: boolean;
    runAiTier?: boolean;
    signal?: AbortSignal;
  },
  callbacks?: QualityGateProgressCallbacks,
): Promise<{
  questions: CauHoi[];
  report: ReturnType<typeof danhGiaCongChatLuongDe>;
  dailyQuotaExhausted: boolean;
  geminiCallsUsed: number;
}> {
  const startCalls = hangDoiHienTai().callCount;
  let dailyQuotaExhausted = false;

  // Normalize & strip stale quality snapshot while preserving valid cached kiemDinh
  let working: CauHoi[] = questions.map((q) => dongBoHinhVaFigure({ ...q }));

  // Clean hesitant solutions in batches of 4 if needed (only when AI tier is active)
  const runAi = ctx.runAiTier !== false;
  if (runAi) {
    const dirtySolQuestions = working.filter((q) => !kiemTraLoiGiaiSach(q.loiGiai).sach);
    for (const solBatch of chunk(dirtySolQuestions, 4)) {
      if (dailyQuotaExhausted || ctx.signal?.aborted) break;
      try {
        const rewrittenMap = await vietLaiLoiGiaiSachTheoNhomServer(
          ai,
          solBatch,
          ctx.mon,
          ctx.verifyModel,
          ctx.signal,
        );
        working = working.map((q) => {
          const nextSol = rewrittenMap.get(q.id);
          return nextSol ? { ...q, loiGiai: nextSol } : q;
        });
      } catch (err) {
        if (err instanceof DailyQuotaError || isDailyQuota(err)) {
          dailyQuotaExhausted = true;
          callbacks?.onDailyQuotaExhausted?.(
            'Đã hết hạn mức trong ngày, các câu còn lại để ở trạng thái Chưa kiểm định',
          );
          break;
        }
      }
    }
  }

  // Filter out questions that already have a valid cached kiemDinh matching their hash
  const needVerify = runAi
    ? chonCauCanKiemDinhAI(working, { onlyUnverified: ctx.onlyUnverified })
    : [];
  const totalToVerify = needVerify.length;
  let verifiedDone = 0;

  if (runAi && totalToVerify > 0 && !dailyQuotaExhausted) {
    const batches = chunk(needVerify, 4);
    for (let bIdx = 0; bIdx < batches.length; bIdx++) {
      const batch = batches[bIdx];
      if (dailyQuotaExhausted || ctx.signal?.aborted) {
        const remainingIds = new Set(batches.slice(bIdx).flat().map((q) => q.id));
        working = working.map((q) =>
          remainingIds.has(q.id)
            ? taoKetQuaChuaKiemDinh(q, 'Đã hết hạn mức trong ngày')
            : q,
        );
        break;
      }

      try {
        const resultMap = await giaiDocLapTheoNhomServer(
          ai,
          batch,
          ctx.mon,
          ctx.extraTemplates,
          ctx.verifyModel,
          ctx.signal,
        );

        working = working.map((q) => {
          const resItem = resultMap.get(q.id);
          if (!resItem) {
            // If malformed/missing item in JSON array, keep yellow unverified (never red)
            if (batch.some((b) => b.id === q.id)) {
              return taoKetQuaChuaKiemDinh(
                q,
                'Phản hồi kiểm định chưa đủ dữ liệu cho câu này.',
              );
            }
            return q;
          }

          const cmp = soSanhKiemDinhDocLap(q, resItem);

          return {
            ...q,
            kiemDinh: {
              trangThai: cmp.trangThai,
              dapAnKiemDinh: resItem.dapAn,
              loiGiaiKiemDinh: resItem.conclusion,
              finalValue: resItem.finalValue,
              finalUnit: resItem.finalUnit,
              conclusion: resItem.conclusion,
              lyDo: cmp.lyDo,
              hash: tinhMaBamKiemDinh(q),
              thoiGian: new Date().toISOString(),
            },
          };
        });
      } catch (err) {
        if (err instanceof DailyQuotaError || isDailyQuota(err)) {
          dailyQuotaExhausted = true;
          const remainingIds = new Set(batches.slice(bIdx).flat().map((q) => q.id));
          working = working.map((q) =>
            remainingIds.has(q.id)
              ? taoKetQuaChuaKiemDinh(q, 'Đã hết hạn mức trong ngày')
              : q,
          );
          callbacks?.onDailyQuotaExhausted?.(
            'Đã hết hạn mức trong ngày, các câu còn lại để ở trạng thái Chưa kiểm định',
          );
          break;
        }

        // 429 exhaustion, network error, or malformed JSON -> NEVER mark Red, mark Yellow "Chưa kiểm định"
        const reason = isQuotaError(err)
          ? 'Tạm chạm giới hạn 429, chưa kiểm định xong.'
          : 'Lỗi kết nối hoặc phản hồi kiểm định AI chưa hợp lệ.';
        const batchIds = new Set(batch.map((b) => b.id));
        working = working.map((q) =>
          batchIds.has(q.id) ? taoKetQuaChuaKiemDinh(q, reason) : q,
        );
      }

      verifiedDone += batch.length;
      callbacks?.onProgress?.(verifiedDone, totalToVerify, working);
    }
  } else if (runAi && !dailyQuotaExhausted && totalToVerify === 0) {
    callbacks?.onProgress?.(0, 0, working);
  }

  // Batch repair / replace only definitely broken questions (<= 4 per call), and re-verify ONLY newly replaced questions
  if (runAi && !dailyQuotaExhausted && !ctx.signal?.aborted) {
    const brokenToFix: Array<{ cauHoi: CauHoi; cacLoi: string[] }> = [];
    for (const q of working) {
      const localErrs = kiemTraCucBoMotCau(q, ctx.extraTemplates, ctx.tuDongGanHinh);
      const kd = q.kiemDinh;
      const indBroken = kd?.trangThai === 'lech' && Boolean(kd.lyDo || kd.dapAnKiemDinh);
      if (localErrs.length > 0 || (indBroken && kd?.lyDo)) {
        const reasons = [...localErrs];
        if (kd?.lyDo) reasons.push(kd.lyDo);
        brokenToFix.push({ cauHoi: q, cacLoi: reasons });
      }
    }

    if (brokenToFix.length > 0) {
      const replacedQuestions: CauHoi[] = [];
      for (const repairBatch of chunk(brokenToFix, 4)) {
        if (dailyQuotaExhausted || ctx.signal?.aborted) break;
        try {
          const repairedMap = await suaHoacThayTheTheoNhomServer(
            ai,
            repairBatch.map((item) => ({
              ...item,
              replaceBrandNew: true,
            })),
            ctx,
            ctx.verifyModel,
            ctx.signal,
          );
          working = working.map((q) => {
            const rep = repairedMap.get(q.id);
            if (!rep) return q;
            const cleared: CauHoi = {
              ...rep,
              kiemDinh: undefined,
              chatLuong: {
                cauHoiId: rep.id,
                trangThai: 'vang',
                loi: [],
                canhBao: [],
                daGiaiDocLap: false,
                daKiemTraMathJS: false,
                daThayMoi: true,
              },
            };
            replacedQuestions.push(cleared);
            return cleared;
          });
        } catch (err) {
          if (err instanceof DailyQuotaError || isDailyQuota(err)) {
            dailyQuotaExhausted = true;
            callbacks?.onDailyQuotaExhausted?.(
              'Đã hết hạn mức trong ngày, các câu còn lại để ở trạng thái Chưa kiểm định',
            );
            break;
          }
        }
      }

      // Re-verify ONLY the newly replaced questions in batches of 4
      if (replacedQuestions.length > 0 && !dailyQuotaExhausted && !ctx.signal?.aborted) {
        for (const verifyBatch of chunk(replacedQuestions, 4)) {
          if (dailyQuotaExhausted || ctx.signal?.aborted) break;
          try {
            const repMap = await giaiDocLapTheoNhomServer(
              ai,
              verifyBatch,
              ctx.mon,
              ctx.extraTemplates,
              ctx.verifyModel,
              ctx.signal,
            );
            working = working.map((q) => {
              const r = repMap.get(q.id);
              if (!r) return q;
              const cmp = soSanhKiemDinhDocLap(q, r);
              return {
                ...q,
                kiemDinh: {
                  trangThai: cmp.trangThai,
                  dapAnKiemDinh: r.dapAn,
                  loiGiaiKiemDinh: r.conclusion,
                  finalValue: r.finalValue,
                  finalUnit: r.finalUnit,
                  conclusion: r.conclusion,
                  lyDo: cmp.lyDo,
                  hash: tinhMaBamKiemDinh(q),
                  thoiGian: new Date().toISOString(),
                },
              };
            });
          } catch (err) {
            if (err instanceof DailyQuotaError || isDailyQuota(err)) {
              dailyQuotaExhausted = true;
              const remIds = new Set(verifyBatch.map((v) => v.id));
              working = working.map((q) =>
                remIds.has(q.id)
                  ? taoKetQuaChuaKiemDinh(q, 'Đã hết hạn mức trong ngày')
                  : q,
              );
              callbacks?.onDailyQuotaExhausted?.(
                'Đã hết hạn mức trong ngày, các câu còn lại để ở trạng thái Chưa kiểm định',
              );
              break;
            }
            const bIds = new Set(verifyBatch.map((v) => v.id));
            working = working.map((q) =>
              bIds.has(q.id)
                ? taoKetQuaChuaKiemDinh(q, 'Chưa kiểm định lại được câu thay thế.')
                : q,
            );
          }
        }
      }
    }
  }

  // Ensure A/B/C/D options are balanced around 15-35%
  const distCheck = tinhPhanBoDapAnMC(working);
  const finalQuestions =
    distCheck.tongMC >= 4 && !distCheck.canBang
      ? canBangDapAnVaCapNhatKiemDinh(working, `GATE-${Date.now()}`)
      : working;

  const report = danhGiaCongChatLuongDe(finalQuestions, ctx.extraTemplates);
  const syncedQuestions = finalQuestions.map((q, idx) => ({
    ...q,
    chatLuong: report.chiTiet[idx] || q.chatLuong || null,
  }));

  return {
    questions: syncedQuestions,
    report,
    dailyQuotaExhausted,
    geminiCallsUsed: hangDoiHienTai().callCount - startCalls,
  };
}

function dongBoHinhVaCapNhatSauThayThe(
  q: CauHoi,
  _ctx: { extraTemplates: MauHinh[] },
): CauHoi {
  return dongBoHinhVaFigure(q);
}

// Tạo ứng dụng Express (toàn bộ các route) nhưng CHƯA lắng nghe cổng.
// - Chạy trên máy / AI Studio / Cloud Run: startServer() bên dưới gọi hàm này rồi app.listen.
// - Chạy trên Vercel: api/index.js nạp bản server-dist/app.mjs (esbuild đóng gói từ file này) rồi gọi buildApp() và trao app cho Vercel.
export async function buildApp() {
  const app = express();
  // Hạn chót phía máy chủ (chỉ trên Vercel): quá ~280 giây thì tự trả JSON 504 thay vì trang lỗi chữ thường của Vercel.
  app.use('/api', taoMiddlewareHanChot(docHanChotMs(process.env)) as unknown as express.RequestHandler);
  // Chế độ "chỉ người đăng nhập mới dùng AI": bật bằng REQUIRE_LOGIN=1 (xem src/utils/firebaseIdToken.ts).
  // Đặt TRƯỚC express.json() để người chưa đăng nhập không bắt máy chủ đọc dữ liệu lớn.
  const cauHinhDangNhap = docCauHinhDangNhap(process.env);
  app.use('/api', taoMiddlewareDangNhap(cauHinhDangNhap) as unknown as express.RequestHandler);
  app.use(express.json({ limit: '30mb' }));
  // Chọn khóa Gemini cho từng lượt: khóa riêng của người dùng (header x-gemini-key) hoặc khóa máy chủ.
  // Đặt SAU express.json() để ngữ cảnh không bị mất khi đọc dữ liệu gửi lên.
  const cauHinhKhoaRieng = docCauHinhKhoaRieng(process.env);
  app.use('/api', taoMiddlewareKhoaRieng(cauHinhKhoaRieng, khoNganTheoKhoa) as unknown as express.RequestHandler);

  const tikzjaxDist = path.resolve(__dirname, 'node_modules/@rod2ik/tikzjax/dist');
  app.use('/tikzjax', express.static(tikzjaxDist, { maxAge: '1d' }));

  app.get('/api/auth-config', (_req, res) => {
    res.json({ batBuoc: cauHinhDangNhap.batBuoc, gioiHanEmail: cauHinhDangNhap.emailChoPhep.length > 0 });
  });

  // Giao diện gọi sau khi đăng nhập để biết tài khoản có được phép dùng không (đi qua middleware ở trên).
  app.get('/api/auth-check', (_req, res) => {
    res.json({ ok: true });
  });

  // Giao diện hỏi: tài khoản này có cần tự nhập khóa Gemini không? (dungKhoaChung=true: được dùng khóa của máy chủ)
  app.get('/api/khoa-trang-thai', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(trangThaiKhoaChoGiaoDien(cauHinhKhoaRieng, (req as unknown as { emailDaXacThuc?: string | null }).emailDaXacThuc));
  });

  // Kiểm tra nhanh một khóa Gemini (liệt kê 1 model, không tốn lượt tạo nội dung). Không lưu khóa.
  app.post('/api/kiem-tra-khoa', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const ai = getGeminiClient(15000);
      const trang = await ai.models.list({ config: { pageSize: 1 } });
      void trang;
      res.json({ ok: true });
    } catch (err) {
      const msg = String((err as { message?: unknown })?.message ?? err);
      if (/API key not valid|API_KEY_INVALID|invalid api key|PERMISSION_DENIED|\b(400|401|403)\b/i.test(msg)) {
        res.status(400).json({ error: 'Google không chấp nhận khóa này. Hãy tạo khóa mới tại aistudio.google.com/apikey rồi dán lại.', code: 'khoa_gemini_sai' });
        return;
      }
      res.status(502).json({ error: 'Chưa kiểm tra được khóa lúc này (không kết nối được Google). Bạn vẫn có thể lưu khóa và thử tạo đề.', code: 'khong_kiem_tra_duoc' });
    }
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/queue-status', (_req, res) => {
    res.json(hangDoiHienTai().getStatus());
  });

  app.post('/api/red-team', async (req, res) => {
    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableFinished) {
        abortController.abort();
      }
    });

    try {
      const body = req.body as { cauHoi?: unknown };
      if (!body || !Array.isArray(body.cauHoi) || body.cauHoi.length === 0) {
        res.status(400).json({ error: 'Danh sách câu hỏi cần đọc soát đang trống.' });
        return;
      }

      const rawItems = body.cauHoi.slice(0, RED_TEAM_MAX_QUESTIONS);
      const safeQuestions: CauGuiRedTeam[] = [];
      const validIds = new Set<string>();

      for (const item of rawItems) {
        if (!item || typeof item !== 'object') continue;
        const obj = item as Record<string, unknown>;
        const id = typeof obj.id === 'string' ? obj.id.trim() : '';
        const noiDung = typeof obj.noiDung === 'string' ? obj.noiDung.trim() : '';
        if (!id || !noiDung) continue;
        validIds.add(id);
        safeQuestions.push({
          id,
          dang: typeof obj.dang === 'string' ? obj.dang.trim() : 'nhieu_lua_chon',
          noiDung,
          phuongAn: Array.isArray(obj.phuongAn)
            ? obj.phuongAn.slice(0, 4).map((p) => String(p ?? ''))
            : [],
          dapAn: typeof obj.dapAn === 'string' ? obj.dapAn.trim() : '',
        });
      }

      if (safeQuestions.length === 0) {
        res.status(400).json({ error: 'Không có câu hỏi hợp lệ để đọc soát.' });
        return;
      }

      const ai = getGeminiClient(90000);
      const rawJson = (
        await generateJsonWithGemini(
          ai,
          taoPromptRedTeam(safeQuestions),
          RED_TEAM_SYSTEM_INSTRUCTION,
          {
            type: Type.OBJECT,
            properties: {
              phatHien: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    cauId: { type: Type.STRING },
                    loai: {
                      type: Type.STRING,
                      enum: [...LOAI_PHAT_HIEN_RED_TEAM],
                    },
                    moTa: { type: Type.STRING },
                  },
                  required: ['cauId', 'loai', 'moTa'],
                },
              },
            },
            required: ['phatHien'],
          },
          { signal: abortController.signal },
        )
      ) || '{"phatHien":[]}';

      let parsed: unknown = { phatHien: [] };
      try {
        parsed = JSON.parse(rawJson);
      } catch {
        parsed = { phatHien: [] };
      }

      res.json({
        phatHien: chuanHoaKetQuaRedTeam(parsed, validIds),
      });
    } catch (err) {
      if (abortController.signal.aborted) return;
      const { httpStatus, message } = formatGeminiErrorResponse(
        err,
        'Không thể chạy đọc soát đề lúc này. Vui lòng thử lại.',
      );
      res.status(httpStatus).json({ error: message });
    }
  });

  app.post('/api/generate-questions', async (req, res) => {
    try {
      const body = req.body as CauHinhTaoDe & {
        mauTuyChinh?: MauHinhLuuTru[];
        phongCach?: string;
      };
      const monHopLe: MonHoc[] = ['Toán', 'Vật lí', 'Hóa học'];
      if (!body || !monHopLe.includes(body.mon)) {
        res.status(400).json({ error: 'Môn học không hợp lệ.' });
        return;
      }

      const check = kiemTraCauHinhTaoDe(body);
      if (!check.hopLe) {
        res.status(400).json({ error: check.loi });
        return;
      }

      dongBoMauNguoiDungTuBody(body);
      const extraTemplates: MauHinh[] = Array.isArray(body.mauTuyChinh)
        ? body.mauTuyChinh
            .filter(
              (m) =>
                m &&
                typeof m.ma === 'string' &&
                typeof m.ten === 'string' &&
                typeof m.maTikZ === 'string',
            )
            .map(chuyenMauLuuTruThanhMauHinh)
        : [];

      const ai = getGeminiClient(90000);
      const prompt = buildPrompt(body, extraTemplates);
      const expectedTotal = tongSoCauHoi(body.soCauTheoDang);

      const rawText = (
        await generateJsonWithGemini(
          ai,
          prompt,
          'Bạn là chuyên gia ra đề kiểm tra môn Toán, Vật lí, Hóa học theo chương trình giáo dục phổ thông Việt Nam. Trả về đúng JSON hợp lệ theo schema, không thêm văn bản hay suy nghĩ nháp trong các trường chuỗi. Công thức dùng KaTeX/mhchem chuẩn xác. Khi tự viết TikZ, chỉ dùng ký hiệu và số (không tiếng Việt có dấu).',
          {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                dang: {
                  type: Type.STRING,
                  description:
                    'Một trong 4 giá trị: nhieu_lua_chon, dung_sai, tra_loi_ngan, tu_luan',
                },
                mucDo: {
                  type: Type.STRING,
                  description:
                    'Một trong 4 giá trị: Nhận biết, Thông hiểu, Vận dụng, Vận dụng cao',
                },
                noiDung: {
                  type: Type.STRING,
                  description: 'Nội dung câu hỏi (dùng $...$ cho công thức KaTeX và \\ce{...} cho hóa học)',
                },
                phuongAn: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description:
                    'Mảng 4 phương án cho nhieu_lua_chon hoặc dung_sai; mảng rỗng [] cho tra_loi_ngan và tu_luan',
                },
                dapAn: {
                  type: Type.STRING,
                  description: 'Đáp án đúng của câu hỏi',
                },
        loiGiai: {
          type: Type.STRING,
          description: 'Lời giải chi tiết từng bước',
        },
        saiLam: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              chiSo: { type: Type.INTEGER },
              moTa: { type: Type.STRING },
            },
            required: ['chiSo', 'moTa'],
          },
          description: 'Với mỗi phương án SAI (chiSo 0..3), ghi một câu ngắn ≤ 80 ký tự nêu sai lầm điển hình dẫn tới phương án đó; để [] nếu không áp dụng',
        },
        equations: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Các phương trình đại số tường minh cần giải trong bài (ví dụ "3*t^2 + 10*t - 100 = 0"), để [] nếu không có',
        },
        roots: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              variable: { type: Type.STRING },
              value: { type: Type.NUMBER },
            },
            required: ['variable', 'value'],
          },
          description: 'Nghiệm số tương ứng của phương trình (ví dụ [{"variable":"t","value":4.34}]), để [] nếu không có',
        },
        hasNumericValue: {
          type: Type.BOOLEAN,
          description: 'true nếu đáp án cuối là giá trị số cụ thể, false nếu không',
        },
        finalValue: {
          type: Type.NUMBER,
          description: 'Giá trị số cuối cùng của đáp án (đặt 0 nếu hasNumericValue=false)',
        },
        finalUnit: {
          type: Type.STRING,
          description: 'Đơn vị của giá trị cuối cùng (ví dụ "m", "m/s", "s", hoặc "")',
        },
        lamTron: {
          type: Type.BOOLEAN,
          description: 'true nếu đề bài có yêu cầu làm tròn kết quả',
        },
        lessonId: {
          type: Type.STRING,
          description:
            'Mã bài học SGK (ví dụ "L10-B09") nếu đã chọn danh mục bài SGK, ngược lại để ""',
        },
        lessonTitle: {
          type: Type.STRING,
          description: 'Tên đầy đủ của bài SGK (ví dụ "Bài 9. Chuyển động thẳng biến đổi đều (Chương II. Động học)") hoặc ""',
        },
        source: {
          type: Type.STRING,
          description: 'Nguồn chuẩn của câu hỏi (ví dụ "SGK Kết nối tri thức Vật lí 10, Bài 9")',
        },
        figure_note: {
          type: Type.STRING,
          description: 'Mô tả ngắn hình cần vẽ nếu không có mẫu phù hợp (template_id = "NONE"), ngược lại để ""',
        },
        figure: {
          type: Type.OBJECT,
          properties: {
            template_id: {
              type: Type.STRING,
              description: 'Mã template_id hợp lệ của bài học trong Kho mẫu hình, "CUSTOM_TIKZ" nếu bất khả kháng tự viết, hoặc "NONE" nếu không có hình',
            },
            paramsJson: {
              type: Type.STRING,
              description: 'Chuỗi JSON chứa tham số đúng với mẫu đã chọn và khớp số liệu trong đề bài, hoặc "{}"',
            },
            placement: {
              type: Type.STRING,
              description: '"right" hoặc "below"',
            },
          },
          required: ['template_id', 'paramsJson', 'placement'],
        },
        hinh: {
          type: Type.OBJECT,
          properties: {
            maMau: {
              type: Type.STRING,
              description:
                'Mã mẫu hình trong Kho mẫu hình, "CUSTOM_TIKZ" nếu tự viết TikZ mới, hoặc "NONE" nếu không cần hình',
            },
            thongSoJson: {
              type: Type.STRING,
              description:
                'Chuỗi JSON chứa đối tượng thông số khớp với mẫu hình đã chọn và khớp số liệu trong đề bài, hoặc "{}"',
            },
            placement: {
              type: Type.STRING,
              description:
                'Vị trí đặt hình trong đề thi: "right" (bên phải câu hỏi) hoặc "below" (bên dưới câu hỏi)',
            },
            maTikZTuViet: {
              type: Type.STRING,
              description:
                'Mã TikZ/circuitikz/chemfig/tkz-tab hoàn chỉnh (chỉ ký hiệu và số, không tiếng Việt có dấu) khi maMau="CUSTOM_TIKZ", ngược lại để ""',
            },
            texPackages: {
              type: Type.STRING,
              description:
                'Gói cần nạp thêm cho TikZJax khi maMau="CUSTOM_TIKZ": "", "tkz-tab", "circuitikz", "chemfig", hoặc "physics"',
            },
            moTaHinh: {
              type: Type.STRING,
              description:
                'Tên ngắn gọn bằng tiếng Việt mô tả hình vẽ khi maMau="CUSTOM_TIKZ", ngược lại để ""',
            },
          },
          required: [
            'maMau',
            'thongSoJson',
            'placement',
            'maTikZTuViet',
            'texPackages',
            'moTaHinh',
          ],
        },
        paramTemplate: PARAM_TEMPLATE_SCHEMA,
      },
      required: [
        'dang',
        'mucDo',
        'noiDung',
        'phuongAn',
        'dapAn',
        'loiGiai',
        'hinh',
      ],
    },
  },
)
) || '[]';
      let parsed: unknown = [];
      try {
        parsed = JSON.parse(rawText);
      } catch {
        res.status(502).json({
          error: 'Phản hồi từ Gemini không đúng định dạng JSON. Vui lòng thử tạo lại.',
        });
        return;
      }

      const scopeChecked = await kiemTraVaSuaPhamViBaiHoc(ai, parsed, {
        mon: body.mon,
        lop: body.lop,
        selectedLessonIds: body.selectedLessonIds,
        customTopic: body.chuDe,
        extraTemplates,
        tuDongGanHinh: body.tuDongGanHinh,
      });

      const repairedRaw = await kiemTraVaSuaHinhSauKhiSinh(
        ai,
        scopeChecked,
        body.mon,
        extraTemplates,
        body.tuDongGanHinh,
        body.selectedLessonIds,
      );
      const rawQuestions = chuanHoaVaApDungChinhSachHinh(
        chuanHoaDanhSachCauHoi(repairedRaw, extraTemplates),
        body.selectedLessonIds,
      );
      if (rawQuestions.length === 0) {
        res.status(502).json({
          error: `Gemini chưa trả về câu hỏi nào (yêu cầu ${expectedTotal} câu). Vui lòng thử lại.`,
        });
        return;
      }

      // Tier 1 + Tier 2 run immediately (0 Gemini calls) so user sees questions right away;
      // Tier 3 runs in the background on the client via /api/quality-gate
      const gated = await chayCongChatLuongServer(ai, rawQuestions, {
        mon: body.mon,
        lop: body.lop,
        chuDe: body.chuDe,
        extraTemplates,
        tuDongGanHinh: body.tuDongGanHinh,
        runAiTier: false,
      });

      res.json({
        questions: gated.questions,
        qualityReport: gated.report,
      });
    } catch (err) {
      const { httpStatus, message } = formatGeminiErrorResponse(
        err,
        'Đã xảy ra lỗi khi kết nối tới Gemini API.',
      );
      res.status(httpStatus).json({ error: message });
    }
  });

  app.post('/api/fix-tikz', async (req, res) => {
    try {
      const body = req.body as {
        tikzCode?: string;
        texPackages?: string;
        errorMessage?: string;
        questionText?: string;
      };
      const tikzCode = typeof body?.tikzCode === 'string' ? body.tikzCode.trim() : '';
      const errorMessage =
        typeof body?.errorMessage === 'string' ? body.errorMessage.trim() : '';
      if (!tikzCode) {
        res.status(400).json({ error: 'Thiếu mã TikZ cần sửa.' });
        return;
      }

      const ai = getGeminiClient();
      const prompt = [
        'Đoạn mã TikZ sau gặp lỗi khi biên dịch bằng TikZJax (e-TeX WebAssembly). Hãy sửa lỗi cú pháp để biên dịch thành công.',
        '',
        body.questionText ? `Ngữ cảnh câu hỏi: ${body.questionText}` : '',
        body.texPackages ? `Gói hiện tại: ${body.texPackages}` : '',
        'Mã TikZ bị lỗi:',
        tikzCode,
        '',
        'Thông báo lỗi từ TikZJax/TeX:',
        errorMessage || 'Undefined TeX compilation error.',
        '',
        'Yêu cầu BẮT BUỘC:',
        '- Chỉ trả về đoạn mã đồ họa (\\begin{tikzpicture}...\\end{tikzpicture}, \\begin{circuitikz}...\\end{circuitikz}, hoặc \\chemfig{...}), KHÔNG có \\documentclass hay \\begin{document}.',
        '- TRONG HÌNH CHỈ DÙNG KÝ HIỆU VÀ SỐ, TUYỆT ĐỐI KHÔNG DÙNG CHỮ TIẾNG VIỆT CÓ DẤU.',
        '- Không dùng \\text{...} (thay bằng \\mathrm{...}), chỉ dùng màu chuẩn xcolor (blue, red, green, orange, gray, black, cyan, magenta) và gói hợp lệ ("", "tkz-tab", "circuitikz", "chemfig", "physics").',
        '- Với hình học, dùng lệnh TikZ thuần (\\coordinate, \\draw, \\fill, \\node), TUYỆT ĐỐI KHÔNG dùng lệnh tkz-euclide (như \\tkzDefPoint, \\tkzDrawSegment, \\tkzMarkRightAngle, \\tkzLabelPoint). Chỉ dùng tkz-tab cho bảng biến thiên.',
      ]
        .filter(Boolean)
        .join('\n');

      const fixJsonText =
        (await generateJsonWithGemini(
          ai,
          prompt,
          'Bạn là chuyên gia sửa lỗi mã TikZ/LaTeX cho TikZJax. Trả về JSON đúng schema, mã TikZ phải biên dịch sạch sẽ và chỉ dùng ký hiệu và số.',
          {
            type: Type.OBJECT,
            properties: {
              maTikZTuViet: {
                type: Type.STRING,
                description: 'Mã TikZ đã được sửa lỗi hoàn chỉnh',
              },
              texPackages: {
                type: Type.STRING,
                description: 'Gói cần nạp: "", "tkz-tab", "circuitikz", "chemfig", hoặc "physics"',
              },
              moTaHinh: {
                type: Type.STRING,
                description: 'Mô tả ngắn bằng tiếng Việt về hình vẽ',
              },
            },
            required: ['maTikZTuViet', 'texPackages', 'moTaHinh'],
          },
        )) || '{}';

      const parsed = JSON.parse(fixJsonText) as Record<string, unknown>;
      const fixedCode = lamSachMaTikZ(String(parsed.maTikZTuViet || ''));
      if (!fixedCode) {
        res.status(502).json({ error: 'Gemini chưa trả về mã TikZ sửa lỗi hợp lệ.' });
        return;
      }

      res.json({
        maTikZTuViet: fixedCode,
        texPackages: chuanHoaTexPackages(parsed.texPackages),
        moTaHinh:
          typeof parsed.moTaHinh === 'string' && parsed.moTaHinh.trim()
            ? parsed.moTaHinh.trim()
            : undefined,
      });
    } catch (err) {
      const { httpStatus, message } = formatGeminiErrorResponse(
        err,
        'Không thể sửa lỗi TikZ qua Gemini API.',
      );
      res.status(httpStatus).json({ error: message });
    }
  });

  app.post('/api/edit-tikz', async (req, res) => {
    try {
      const body = req.body as {
        instruction?: string;
        currentTikz?: string;
        texPackages?: string;
        questionText?: string;
      };
      const instruction =
        typeof body?.instruction === 'string' ? body.instruction.trim() : '';
      const currentTikz =
        typeof body?.currentTikz === 'string' ? body.currentTikz.trim() : '';
      if (!instruction || instruction.length < 2) {
        res.status(400).json({ error: 'Vui lòng nhập yêu cầu sửa hình bằng lời.' });
        return;
      }

      const ai = getGeminiClient();
      const prompt = [
        `Hãy chỉnh sửa mã TikZ theo yêu cầu của giáo viên: "${instruction}".`,
        '',
        body.questionText ? `Ngữ cảnh câu hỏi: ${body.questionText}` : '',
        body.texPackages ? `Gói hiện tại: ${body.texPackages}` : '',
        currentTikz ? `Mã TikZ hiện tại:\n${currentTikz}` : 'Hãy tạo mã TikZ mới phù hợp với yêu cầu.',
        '',
        'Yêu cầu BẮT BUỘC:',
        '- Chỉ trả về đoạn mã đồ họa (\\begin{tikzpicture}...\\end{tikzpicture}, \\begin{circuitikz}...\\end{circuitikz}, hoặc \\chemfig{...}), KHÔNG có \\documentclass hay \\begin{document}.',
        '- TRONG HÌNH CHỈ DÙNG KÝ HIỆU VÀ SỐ, TUYỆT ĐỐI KHÔNG DÙNG CHỮ TIẾNG VIỆT CÓ DẤU.',
        '- Không dùng \\text{...} (thay bằng \\mathrm{...}), chỉ dùng màu cơ bản của xcolor và gói hợp lệ ("", "tkz-tab", "circuitikz", "chemfig", "physics").',
        '- Với hình học, chỉ dùng lệnh TikZ thuần (\\coordinate, \\draw, \\fill, \\node) và vẽ góc vuông bằng \\draw, TUYỆT ĐỐI KHÔNG dùng lệnh tkz-euclide (như \\tkzDefPoint, \\tkzDrawSegment, \\tkzMarkRightAngle, \\tkzLabelPoint), và giữ texPackages = "" nếu là hình TikZ thuần.',
      ]
        .filter(Boolean)
        .join('\n');

      const editJsonText =
        (await generateJsonWithGemini(
          ai,
          prompt,
          'Bạn là chuyên gia chỉnh sửa mã TikZ cho giáo viên Toán - Lí - Hóa. Trả về JSON đúng schema, giữ bố cục rõ đẹp và chỉ dùng ký hiệu và số trong hình.',
          {
            type: Type.OBJECT,
            properties: {
              maTikZTuViet: {
                type: Type.STRING,
                description: 'Mã TikZ sau khi chỉnh sửa theo yêu cầu',
              },
              texPackages: {
                type: Type.STRING,
                description: 'Gói cần nạp: "", "tkz-tab", "circuitikz", "chemfig", hoặc "physics"',
              },
              moTaHinh: {
                type: Type.STRING,
                description: 'Tên ngắn gọn bằng tiếng Việt mô tả hình vẽ',
              },
            },
            required: ['maTikZTuViet', 'texPackages', 'moTaHinh'],
          },
        )) || '{}';

      const parsed = JSON.parse(editJsonText) as Record<string, unknown>;
      const editedCode = lamSachMaTikZ(String(parsed.maTikZTuViet || ''));
      if (!editedCode) {
        res.status(502).json({ error: 'Gemini chưa trả về mã TikZ chỉnh sửa hợp lệ.' });
        return;
      }

      res.json({
        maTikZTuViet: editedCode,
        texPackages: chuanHoaTexPackages(parsed.texPackages),
        moTaHinh:
          typeof parsed.moTaHinh === 'string' && parsed.moTaHinh.trim()
            ? parsed.moTaHinh.trim()
            : undefined,
      });
    } catch (err) {
      const { httpStatus, message } = formatGeminiErrorResponse(
        err,
        'Không thể chỉnh sửa hình bằng Gemini API.',
      );
      res.status(httpStatus).json({ error: message });
    }
  });

  // Bước 4j: nạp hình vào kho mẫu từ mô tả, mã TikZ có sẵn hoặc ảnh. Không ghi nhật ký nội dung ảnh hay mô tả.
  app.post('/api/figure-import', async (req, res) => {
    try {
      const body = req.body as {
        che?: unknown;
        mon?: unknown;
        moTa?: unknown;
        maTikZ?: unknown;
        tenGoiY?: unknown;
        existingIds?: unknown;
        anh?: { mimeType?: unknown; data?: unknown };
      };
      const che = body?.che;
      if (che !== 'mo_ta' && che !== 'ma_tikz' && che !== 'hinh_anh') {
        res.status(400).json({ error: 'Chế độ nạp hình không hợp lệ.' });
        return;
      }
      const mon: MonHoc = body.mon === 'Toán' || body.mon === 'Hóa học' ? body.mon : 'Vật lí';
      const anh =
        che === 'hinh_anh' &&
        body.anh &&
        typeof body.anh.mimeType === 'string' &&
        typeof body.anh.data === 'string'
          ? { mimeType: body.anh.mimeType, data: body.anh.data }
          : undefined;
      const baiHopLe =
        mon === 'Vật lí'
          ? ['Lớp 10', 'Lớp 11', 'Lớp 12'].flatMap((lop) =>
              getAllLessonsForGrade('Vật lí', lop).map((l) => ({ id: l.id, title: l.lesson.title })),
            )
          : undefined;
      const existingIds = Array.isArray(body.existingIds)
        ? body.existingIds.filter((x): x is string => typeof x === 'string')
        : undefined;
      const yeuCau: YeuCauNap = {
        che,
        mon,
        moTa: typeof body.moTa === 'string' ? body.moTa : undefined,
        maTikZ: typeof body.maTikZ === 'string' ? body.maTikZ : undefined,
        tenGoiY: typeof body.tenGoiY === 'string' ? body.tenGoiY : undefined,
        anh,
        baiHopLe,
        existingIds,
      };
      const abortController = new AbortController();
      res.on('close', () => {
        if (!res.writableFinished) {
          abortController.abort();
        }
      });
      const ai = getGeminiClient(45000);
      const goi: GoiGemini = async ({ system, user, schema, anh: image }) => {
        const parts: GeminiContentPart[] = [{ text: user }];
        if (image) parts.push({ inlineData: { mimeType: image.mimeType, data: image.data } });
        return (
          (await generateJsonWithGemini(ai, { parts }, system, schema, {
            signal: abortController.signal,
          })) || '{}'
        );
      };
      const result = await napHinh(yeuCau, goi);
      res.json(result);
    } catch (err) {
      if (err instanceof DailyQuotaError || isDailyQuota(err)) {
        res.status(429).json({
          dailyQuotaExhausted: true,
          error: 'Đã hết hạn mức trong ngày. Vui lòng thử lại sau hoặc dùng "Lưu nguyên bản, không dùng AI" cho mã TikZ.',
        });
        return;
      }
      const { httpStatus, message } = formatGeminiErrorResponse(
        err,
        'Không thể nạp hình bằng Gemini API.',
      );
      res.status(httpStatus).json({ error: message });
    }
  });

  function createClientAbortController(res: express.Response): AbortController {
    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableFinished) {
        abortController.abort();
      }
    });
    return abortController;
  }

  // Bước 7: nhập đề có sẵn (Word/PDF có chữ đã được trình duyệt đọc thành văn bản; ảnh chụp gửi lên để AI chép lại).
  // Không ghi nhật ký nội dung đề. Không chạy bước kiểm định AI (tier 3) để không tốn thêm lượt Gemini.
  app.post('/api/exam-import', async (req, res) => {
    try {
      const body = req.body as {
        mon?: unknown;
        text?: unknown;
        tenFile?: unknown;
        cheDo?: unknown;
        toiDaLanGoi?: unknown;
        trangBatDau?: unknown;
        modelDuPhong?: unknown;
        veLaiHinh?: unknown;
        toiDaLanHinh?: unknown;
        rateLimitPerMinute?: number;
        anhHinh?: unknown;
        maAnhHinh?: unknown;
        trangAnh?: unknown;
        mauTuyChinh?: MauHinhLuuTru[];
      };
      const mon: MonHoc = body?.mon === 'Toán' || body?.mon === 'Hóa học' ? body.mon : 'Vật lí';
      // Giữ nguyên vị trí (null cho ảnh hỏng) vì chỉ số ảnh khớp với ⟦HÌNH k⟧ trong văn bản.
      const docAnh = (v: unknown, toiDa: number): Array<AnhNhap | null> =>
        Array.isArray(v)
          ? v.slice(0, toiDa).map((a) =>
              a &&
              typeof (a as AnhNhap).mimeType === 'string' &&
              typeof (a as AnhNhap).data === 'string'
                ? { mimeType: (a as AnhNhap).mimeType, data: (a as AnhNhap).data }
                : null,
            )
          : [];
      const text = typeof body?.text === 'string' ? body.text.slice(0, 400000) : '';
      const tenFile =
        typeof body?.tenFile === 'string'
          ? body.tenFile.replace(/[^\p{L}\p{N} ._-]/gu, '').slice(0, 80)
          : undefined;
      const extraTemplates: MauHinh[] = Array.isArray(body?.mauTuyChinh)
        ? body.mauTuyChinh
            .filter((m) => m && typeof m.ma === 'string' && typeof m.ten === 'string' && typeof m.maTikZ === 'string')
            .map(chuyenMauLuuTruThanhMauHinh)
        : [];

      updateGeminiQueueRateLimit(body?.rateLimitPerMinute);
      const abortController = createClientAbortController(res);
      // Nhập đề gồm nhiều lượt Gemini trong một yêu cầu: lượt chữ tối đa 70 giây và thử lại 1 lần;
      // nhapDe tự giữ bản máy đọc cho lô nào lỗi và có ngân sách thời gian tổng, nên yêu cầu luôn kết thúc.
      // Lượt đọc ẢNH (giao diện gửi từng trang một) cho tối đa 140 giây, không tự thử lại trong yêu cầu;
      // giao diện tự thử lại trang đó 1 lần với model nhẹ hơn (modelDuPhong).
      const aiChu = getGeminiClient(70000);
      const aiAnh = getGeminiClient(140000);
      const ai = aiChu;
      const goi: GoiGeminiNhieuAnh = async ({ system, user, schema, anh }) => {
        const parts: GeminiContentPart[] = [{ text: user }];
        for (const a of anh) parts.push({ inlineData: { mimeType: a.mimeType, data: a.data } });
        return (
          (await generateJsonWithGemini(anh.length > 0 ? aiAnh : aiChu, { parts }, system, schema, {
            signal: abortController.signal,
            maxTransientRetries: anh.length > 0 ? 0 : 1,
            // Đọc ảnh: không tự đổi model trong cùng một yêu cầu (sẽ kéo dài gấp đôi). Lần thử lại do giao diện gửi
            // (modelDuPhong) mới dùng model nhẹ hơn, nhanh hơn.
            ...(anh.length > 0 ? { useFallbackOnTransient: false, ...(body?.modelDuPhong === true ? { model: 'gemini-3.5-flash-lite' } : {}) } : {}),
          })) || '{}'
        );
      };
      const kq = await nhapDe(
        {
          mon,
          text,
          anhHinh: docAnh(body?.anhHinh, 30),
          maAnhHinh: Array.isArray(body?.maAnhHinh) ? body.maAnhHinh.slice(0, 60).map((x) => x === true) : undefined,
          trangAnh: docAnh(body?.trangAnh, 24).filter((a): a is AnhNhap => !!a),
          cheDo: body?.cheDo === 'chi_ma' ? 'chi_ma' : 'tu_dong',
          toiDaLanGoi: typeof body?.toiDaLanGoi === 'number' ? body.toiDaLanGoi : undefined,
          trangBatDau: typeof body?.trangBatDau === 'number' && body.trangBatDau >= 0 ? Math.floor(body.trangBatDau) : undefined,
          // Mặc định KHÔNG vẽ hình trong yêu cầu nhập đề: giao diện vẽ từng hình qua /api/figure-redraw (có tiến độ, Dừng, thử lại).
          veLaiHinh: body?.veLaiHinh === true,
          toiDaLanHinh: typeof body?.toiDaLanHinh === 'number' ? body.toiDaLanHinh : undefined,
        },
        goi,
        tenFile,
      );
      if (!kq.ok) {
        res.status(422).json({ error: kq.errors.join(' '), canhBao: kq.canhBao });
        return;
      }

      const rawQuestions = chuanHoaVaApDungChinhSachHinh(
        chuanHoaDanhSachCauHoi(
          kq.cau.map((c) => c.raw),
          extraTemplates,
        ),
        undefined,
      );
      const gated = await chayCongChatLuongServer(ai, rawQuestions, {
        mon,
        extraTemplates,
        tuDongGanHinh: false,
        runAiTier: false,
      });
      const bao = kq.cau.map((c) => ({
        so: c.so,
        doTinCay: c.doTinCay,
        ghiChu: c.ghiChu,
        xuLy: c.xuLy,
        trungThanh: c.trungThanh,
        hinhGoc: c.hinhGoc,
        canXem: c.canXem,
        coHinh: c.coHinh,
      }));
      res.json({
        questions: gated.questions,
        bao,
        dau: kq.dau,
        meta: metaTuDauDe(kq.dau),
        canhBao: kq.canhBao,
        soLanGoi: kq.soLanGoi,
        thongKe: kq.thongKe,
        cheDo: kq.cheDo,
        qualityReport: gated.report,
      });
    } catch (err) {
      const { httpStatus, message } = formatGeminiErrorResponse(
        err,
        'Không thể nhập đề bằng Gemini API.',
      );
      res.status(httpStatus).json({ error: message });
    }
  });

  // Bước 7b: "Nạp hình" cho một câu: AI đọc ảnh (ảnh gốc hoặc ảnh thầy cô chọn) rồi viết mã TikZ.
  // Không ghi nhật ký nội dung câu hỏi/ảnh; đi qua hàng đợi 429 của giao diện như các lệnh Gemini khác.
  app.post('/api/figure-redraw', async (req, res) => {
    try {
      const body = req.body as {
        mon?: unknown;
        anh?: unknown;
        noiDungCau?: unknown;
        phuongAn?: unknown;
        goiY?: unknown;
        maHienTai?: unknown;
        chiDan?: unknown;
        rateLimitPerMinute?: number;
      };
      const mon: MonHoc = body?.mon === 'Toán' || body?.mon === 'Hóa học' ? body.mon : 'Vật lí';
      const anh: AnhNhap[] = Array.isArray(body?.anh)
        ? body.anh
            .slice(0, 4)
            .filter(
              (a): a is AnhNhap =>
                !!a && typeof (a as AnhNhap).mimeType === 'string' && typeof (a as AnhNhap).data === 'string',
            )
            .map((a) => ({ mimeType: a.mimeType, data: a.data }))
        : [];
      const chuoi = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : undefined);
      const yeuCau = {
        mon,
        anh,
        noiDungCau: chuoi(body?.noiDungCau, 4000),
        phuongAn: Array.isArray(body?.phuongAn)
          ? body.phuongAn.filter((p): p is string => typeof p === 'string').slice(0, 8).map((p) => p.slice(0, 500))
          : undefined,
        goiY: chuoi(body?.goiY, 2000),
        maHienTai: chuoi(body?.maHienTai, 20000),
        chiDanViTri: chuoi(body?.chiDan, 500),
      };
      const loi = kiemTraYeuCauVeLai(yeuCau);
      if (loi.length) {
        res.status(422).json({ error: loi.join(' ') });
        return;
      }
      updateGeminiQueueRateLimit(body?.rateLimitPerMinute);
      const abortController = createClientAbortController(res);
      // Hình phức tạp có thể mất lâu: cho 100 giây mỗi lượt, tối đa 1 lần thử lại khi quá tải, không đổi sang model dự phòng
      // (tránh một yêu cầu kéo dài nhiều phút); lỗi thì trả về ngay để giao diện cho thầy cô thử lại từng hình.
      const ai = getGeminiClient(100000);
      const goi: GoiGeminiNhieuAnh = async ({ system, user, schema, anh: danhSachAnh }) => {
        const parts: GeminiContentPart[] = [{ text: user }];
        for (const a of danhSachAnh) parts.push({ inlineData: { mimeType: a.mimeType, data: a.data } });
        return (
          (await generateJsonWithGemini(ai, { parts }, system, schema, {
            signal: abortController.signal,
            maxTransientRetries: 1,
            useFallbackOnTransient: false,
          })) || '{}'
        );
      };
      const kq = await veLaiHinhTuAnh(yeuCau, goi, { toiDaSuaLoi: 1, nganSachMs: 100000 });
      if (!kq.ok || !kq.hinh) {
        res.status(422).json({ error: kq.errors.join(' ') || 'AI chưa vẽ lại được hình.', canhBao: kq.canhBao });
        return;
      }
      res.json({
        hinh: kq.hinh,
        phanTich: kq.phanTich,
        doTinCay: kq.doTinCay,
        canhBao: kq.canhBao,
        soLanGoi: kq.soLanGoi,
      });
    } catch (err) {
      const { httpStatus, message } = formatGeminiErrorResponse(err, 'Không thể vẽ lại hình bằng Gemini API.');
      res.status(httpStatus).json({ error: message });
    }
  });

  // Bước 9: AI đề xuất đáp án cho câu của đề nhập thiếu đáp án (một lô ≤ 5 câu, giải hai lượt độc lập).
  // Không ghi nhật ký nội dung câu hỏi/ảnh; đi qua hàng đợi 429 của giao diện như các lệnh Gemini khác.
  app.post('/api/answer-suggest', async (req, res) => {
    try {
      const body = req.body as {
        mon?: unknown;
        cau?: unknown;
        kiemChung?: unknown;
        vietLoiGiai?: unknown;
        rateLimitPerMinute?: number;
      };
      const mon: MonHoc = body?.mon === 'Toán' || body?.mon === 'Hóa học' ? body.mon : 'Vật lí';
      const chuoi = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');
      const cau: CauCanDapAn[] = Array.isArray(body?.cau)
        ? body.cau.slice(0, 12).map((c): CauCanDapAn => {
            const o = (c && typeof c === 'object' ? c : {}) as Record<string, unknown>;
            const dang =
              o.dang === 'dung_sai' || o.dang === 'tra_loi_ngan' || o.dang === 'tu_luan' ? o.dang : 'nhieu_lua_chon';
            const anh: AnhNhap[] = Array.isArray(o.anh)
              ? o.anh
                  .slice(0, TOI_DA_ANH_MOI_CAU)
                  .filter(
                    (a): a is AnhNhap =>
                      !!a && typeof (a as AnhNhap).mimeType === 'string' && typeof (a as AnhNhap).data === 'string',
                  )
                  .map((a) => ({ mimeType: a.mimeType, data: a.data }))
              : [];
            return {
              so: typeof o.so === 'number' && Number.isFinite(o.so) ? Math.round(o.so) : 0,
              dang,
              noiDung: chuoi(o.noiDung, 4000),
              phuongAn: Array.isArray(o.phuongAn)
                ? o.phuongAn.filter((p): p is string => typeof p === 'string').slice(0, 4).map((p) => p.slice(0, 500))
                : [],
              ...(chuoi(o.moTaHinh, 1200) ? { moTaHinh: chuoi(o.moTaHinh, 1200) } : {}),
              ...(chuoi(o.maTikZ, 3000) ? { maTikZ: chuoi(o.maTikZ, 3000) } : {}),
              ...(anh.length ? { anh } : {}),
            };
          })
        : [];
      const yeuCau = {
        mon,
        cau,
        kiemChung: body?.kiemChung !== false,
        vietLoiGiai: body?.vietLoiGiai !== false,
      };
      const loi = kiemTraYeuCauDeXuat(yeuCau);
      if (loi.length) {
        res.status(422).json({ error: loi.join(' ') });
        return;
      }
      updateGeminiQueueRateLimit(body?.rateLimitPerMinute);
      const abortController = createClientAbortController(res);
      // Hai lượt giải trong một yêu cầu: mỗi lượt tối đa 80 giây, không đổi model dự phòng; lượt 2 lỗi thì giữ lượt 1.
      const ai = getGeminiClient(80000);
      const goi: GoiGeminiNhieuAnh = async ({ system, user, schema, anh: danhSachAnh }) => {
        const parts: GeminiContentPart[] = [{ text: user }];
        for (const a of danhSachAnh) parts.push({ inlineData: { mimeType: a.mimeType, data: a.data } });
        return (
          (await generateJsonWithGemini(ai, { parts }, system, schema, {
            signal: abortController.signal,
            maxTransientRetries: 1,
            useFallbackOnTransient: false,
          })) || '{}'
        );
      };
      const kq = await deXuatDapAn(yeuCau, goi);
      if (!kq.ok) {
        res.status(422).json({ error: kq.errors.join(' ') });
        return;
      }
      res.json({ cau: kq.cau, canhBao: kq.canhBao, soLanGoi: kq.soLanGoi });
    } catch (err) {
      const { httpStatus, message } = formatGeminiErrorResponse(err, 'Không thể đề xuất đáp án bằng Gemini API.');
      res.status(httpStatus).json({ error: message });
    }
  });

  app.post('/api/verify-question', async (req, res) => {
    try {
      const body = req.body as {
        dang?: string;
        mon?: MonHoc;
        noiDung?: string;
        phuongAn?: string[];
        rateLimitPerMinute?: number;
        verifyModel?: string;
        hinh?: {
          maMau?: string;
          tenMau?: string;
          moTaHinh?: string;
          thongSo?: Record<string, unknown>;
          tikzCode?: string;
        } | null;
      };

      const noiDung =
        typeof body?.noiDung === 'string' ? body.noiDung.trim() : '';
      if (!noiDung) {
        res.status(400).json({ error: 'Thiếu nội dung câu hỏi để kiểm định.' });
        return;
      }

      updateGeminiQueueRateLimit(body?.rateLimitPerMinute);
      const verifyModel =
        typeof body?.verifyModel === 'string' && body.verifyModel.trim()
          ? body.verifyModel.trim()
          : 'gemini-4-hydrogen';

      const dang = typeof body.dang === 'string' ? body.dang : 'nhieu_lua_chon';
      const phuongAn = Array.isArray(body.phuongAn)
        ? body.phuongAn.map((p) => String(p ?? '').trim()).filter(Boolean)
        : [];

      const parts: string[] = [
        `Hãy giải độc lập từ đầu câu hỏi ${body.mon ? `môn ${body.mon} ` : ''}sau đây (không suy đoán, tính toán cẩn thận từng bước):`,
        '',
        `Dạng câu hỏi: ${dang}`,
        `Đề bài:\n${noiDung}`,
      ];

      if (dang === 'nhieu_lua_chon' && phuongAn.length > 0) {
        const letters = ['A', 'B', 'C', 'D'];
        parts.push(
          '',
          'Các phương án lựa chọn:',
          ...phuongAn.map((opt, idx) => `${letters[idx] || idx + 1}. ${opt}`),
          '',
          'Yêu cầu định dạng dapAn: CHỈ ghi 1 chữ cái đúng duy nhất: "A", "B", "C" hoặc "D".',
        );
      } else if (dang === 'dung_sai' && phuongAn.length > 0) {
        parts.push(
          '',
          'Các mệnh đề Đúng / Sai:',
          ...phuongAn,
          '',
          'Yêu cầu định dạng dapAn: ghi rõ từng ý theo đúng mẫu "a: Đúng, b: Sai, c: Đúng, d: Sai".',
        );
      } else if (dang === 'tra_loi_ngan') {
        parts.push(
          '',
          'Yêu cầu định dạng dapAn: CHỈ ghi kết quả cuối cùng ngắn gọn (số hoặc giá trị).',
        );
      } else {
        parts.push(
          '',
          'Yêu cầu định dạng dapAn: tóm tắt ngắn gọn đáp số cuối cùng hoặc kết luận chính.',
        );
      }

      if (body.hinh) {
        parts.push('', 'Thông tin hình minh họa đi kèm đề bài:');
        if (body.hinh.tenMau || body.hinh.moTaHinh) {
          parts.push(`- Mô tả hình: ${body.hinh.tenMau || body.hinh.moTaHinh}`);
        }
        if (body.hinh.thongSo && Object.keys(body.hinh.thongSo).length > 0) {
          parts.push(`- Thông số hình: ${JSON.stringify(body.hinh.thongSo)}`);
        }
        if (body.hinh.tikzCode) {
          parts.push(`- Mã hình TikZ:\n${body.hinh.tikzCode}`);
        }
      }

      parts.push(
        '',
        'Quy tắc trình bày lời giải (loiGiai): giải chi tiết, rõ ràng, dùng KaTeX ($...$) và \\ce{...} cho công thức hóa học. TUYỆT ĐỐI không dùng cụm từ nháp ("chờ đã", "khoan", "đợi chút", "xin lỗi", "kiểm tra lại", "hãy giả sử", "sửa lại đề").',
        'Trả thêm hasNumericValue, finalValue, finalUnit (đơn vị cuối hoặc ""), conclusion (1 câu ngắn).',
      );

      const ai = getGeminiClient();
      const verifyJsonText =
        (await generateJsonWithGemini(
          ai,
          parts.join('\n'),
          'Bạn là giám khảo độc lập môn Toán, Vật lí, Hóa học. Chỉ dựa vào đề bài và hình vẽ được cung cấp để giải lại từ đầu một cách chính xác nhất, không bị dẫn dắt.',
          {
            type: Type.OBJECT,
            properties: {
              dapAn: { type: Type.STRING },
              loiGiai: { type: Type.STRING },
              hasNumericValue: { type: Type.BOOLEAN },
              finalValue: { type: Type.NUMBER },
              finalUnit: { type: Type.STRING },
              conclusion: { type: Type.STRING },
            },
            required: [
              'dapAn',
              'loiGiai',
              'hasNumericValue',
              'finalValue',
              'finalUnit',
              'conclusion',
            ],
          },
          { model: verifyModel },
        )) || '{}';

      const parsed = JSON.parse(verifyJsonText) as Record<string, unknown>;
      const dapAnKiemDinh =
        typeof parsed.dapAn === 'string' ? parsed.dapAn.trim() : '';
      const loiGiaiKiemDinh =
        typeof parsed.loiGiai === 'string' ? parsed.loiGiai.trim() : '';
      const finalValue =
        parsed.hasNumericValue !== false &&
        typeof parsed.finalValue === 'number' &&
        Number.isFinite(parsed.finalValue)
          ? Number(parsed.finalValue)
          : null;
      const finalUnit =
        typeof parsed.finalUnit === 'string' ? parsed.finalUnit.trim() : '';
      const conclusion =
        typeof parsed.conclusion === 'string' ? parsed.conclusion.trim() : '';

      if (!dapAnKiemDinh) {
        res.json({
          unverified: true,
          reason: 'Phản hồi kiểm định chưa đầy đủ, giữ ở trạng thái Chưa kiểm định.',
        });
        return;
      }

      res.json({
        dapAnKiemDinh,
        loiGiaiKiemDinh,
        finalValue,
        finalUnit,
        conclusion,
      });
    } catch (err) {
      if (err instanceof DailyQuotaError || isDailyQuota(err)) {
        res.json({
          unverified: true,
          dailyQuotaExhausted: true,
          reason: 'Đã hết hạn mức trong ngày, câu hỏi để ở trạng thái Chưa kiểm định',
        });
        return;
      }
      if (isQuotaError(err)) {
        res.json({
          unverified: true,
          reason: 'Tạm chạm giới hạn 429, vui lòng bấm kiểm định lại sau.',
        });
        return;
      }
      const { message } = formatGeminiErrorResponse(
        err,
        'Lỗi kết nối khi kiểm định, câu hỏi để ở trạng thái Chưa kiểm định.',
      );
      res.json({
        unverified: true,
        reason: message,
      });
    }
  });

  app.post('/api/regenerate-question', async (req, res) => {
    try {
      const body = req.body as {
        question?: CauHoi;
        reason?: string;
        mon?: MonHoc;
        lop?: string;
        chuDe?: string;
        tuDongGanHinh?: boolean;
        mauTuyChinh?: MauHinhLuuTru[];
        rateLimitPerMinute?: number;
        verifyModel?: string;
      };
      if (!body?.question) {
        res.status(400).json({ error: 'Thiếu câu hỏi cần sinh lại.' });
        return;
      }
      const mon: MonHoc =
        body.mon && ['Toán', 'Vật lí', 'Hóa học'].includes(body.mon)
          ? body.mon
          : 'Toán';
      dongBoMauNguoiDungTuBody(body);
      const extraTemplates = parseExtraTemplates(body.mauTuyChinh);
      const tuDongGanHinh = body.tuDongGanHinh !== false;
      updateGeminiQueueRateLimit(body.rateLimitPerMinute);
      const verifyModel =
        typeof body.verifyModel === 'string' && body.verifyModel.trim()
          ? body.verifyModel.trim()
          : 'gemini-4-hydrogen';

      const ai = getGeminiClient(55000);
      const repMap = await suaHoacThayTheTheoNhomServer(
        ai,
        [
          {
            cauHoi: body.question,
            cacLoi: [
              body.reason ||
                'Sinh lại câu hỏi mới cùng ô ma trận, số liệu chính xác 100%, không mâu thuẫn.',
            ],
            replaceBrandNew: true,
          },
        ],
        {
          mon,
          lop: body.lop,
          chuDe: body.chuDe,
          extraTemplates,
          tuDongGanHinh,
        },
        verifyModel,
      );

      const newQ = repMap.get(body.question.id);
      if (!newQ) {
        res.status(502).json({ error: 'Chưa sinh lại được câu hỏi mới, vui lòng thử lại.' });
        return;
      }

      const gated = await chayCongChatLuongServer(ai, [newQ], {
        mon,
        lop: body.lop,
        chuDe: body.chuDe,
        extraTemplates,
        tuDongGanHinh,
        verifyModel,
        runAiTier: true,
      });

      res.json({
        question: gated.questions[0] || newQ,
      });
    } catch (err) {
      if (err instanceof DailyQuotaError || isDailyQuota(err)) {
        res.status(429).json({
          dailyQuotaExhausted: true,
          error: 'Đã hết hạn mức trong ngày, không thể sinh lại câu mới lúc này.',
        });
        return;
      }
      const { httpStatus, message } = formatGeminiErrorResponse(
        err,
        'Không thể sinh lại câu hỏi.',
      );
      res.status(httpStatus).json({ error: message });
    }
  });

  app.post('/api/quality-gate', async (req, res) => {
    const body = req.body as {
      questions?: CauHoi[];
      mon?: MonHoc;
      lop?: string;
      chuDe?: string;
      tuDongGanHinh?: boolean;
      mauTuyChinh?: MauHinhLuuTru[];
      rateLimitPerMinute?: number;
      verifyModel?: string;
      onlyUnverified?: boolean;
      runAiTier?: boolean;
      stream?: boolean;
    };
    const rawQuestions = Array.isArray(body?.questions) ? body.questions : [];
    if (rawQuestions.length === 0) {
      res.status(400).json({ error: 'Chưa có câu hỏi nào để kiểm tra chất lượng.' });
      return;
    }

    const mon: MonHoc =
      body?.mon && ['Toán', 'Vật lí', 'Hóa học'].includes(body.mon)
        ? body.mon
        : 'Toán';
    dongBoMauNguoiDungTuBody(body);
    const extraTemplates = parseExtraTemplates(body?.mauTuyChinh);
    const tuDongGanHinh = body?.tuDongGanHinh !== false;
    const verifyModel =
      typeof body?.verifyModel === 'string' && body.verifyModel.trim()
        ? body.verifyModel.trim()
        : 'gemini-4-hydrogen';

    updateGeminiQueueRateLimit(body?.rateLimitPerMinute);

    req.setTimeout(0);
    res.setTimeout(0);

    const wantsStream =
      body?.stream === true ||
      String(req.headers.accept || '').includes('text/event-stream');

    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableFinished) {
        abortController.abort();
      }
    });

    if (wantsStream) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      const sendSse = (event: string, data: unknown) => {
        if (res.writableEnded) return;
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      };

      const onWaitListener = (waitMs: number, reason: WaitReason) => {
        sendSse('wait', { waitMs, reason });
      };
      waitListeners.add(onWaitListener);

      try {
        const ai = getGeminiClient(55000);
        const gated = await chayCongChatLuongServer(
          ai,
          rawQuestions,
          {
            mon,
            lop: body?.lop,
            chuDe: body?.chuDe,
            extraTemplates,
            tuDongGanHinh,
            verifyModel,
            onlyUnverified: Boolean(body?.onlyUnverified),
            runAiTier: body?.runAiTier !== false,
            signal: abortController.signal,
          },
          {
            onProgress: (done, total, partialQuestions) => {
              sendSse('progress', { done, total, questions: partialQuestions });
            },
            onDailyQuotaExhausted: (message) => {
              sendSse('daily_quota', { message });
            },
          },
        );
        sendSse('done', gated);
      } catch (err) {
        if (err instanceof DailyQuotaError || isDailyQuota(err)) {
          sendSse('daily_quota', {
            message:
              'Đã hết hạn mức trong ngày, các câu còn lại để ở trạng thái Chưa kiểm định',
          });
          const fallbackQuestions = rawQuestions.map((q) =>
            q.kiemDinh ? q : taoKetQuaChuaKiemDinh(q, 'Đã hết hạn mức trong ngày'),
          );
          sendSse('done', {
            questions: fallbackQuestions,
            report: danhGiaCongChatLuongDe(fallbackQuestions, extraTemplates),
            dailyQuotaExhausted: true,
            geminiCallsUsed: 0,
          });
        } else {
          const { message } = formatGeminiErrorResponse(
            err,
            'Lỗi kiểm định AI, các câu chưa kiểm định được giữ ở trạng thái Vàng.',
          );
          sendSse('error_soft', { message });
          const fallbackQuestions = rawQuestions.map((q) =>
            q.kiemDinh
              ? q
              : taoKetQuaChuaKiemDinh(
                  q,
                  'Chưa hoàn tất kiểm định AI, vui lòng bấm kiểm định lại.',
                ),
          );
          sendSse('done', {
            questions: fallbackQuestions,
            report: danhGiaCongChatLuongDe(fallbackQuestions, extraTemplates),
            dailyQuotaExhausted: false,
            geminiCallsUsed: 0,
          });
        }
      } finally {
        waitListeners.delete(onWaitListener);
        if (!res.writableEnded) res.end();
      }
      return;
    }

    try {
      const ai = getGeminiClient(55000);
      const gated = await chayCongChatLuongServer(ai, rawQuestions, {
        mon,
        lop: body?.lop,
        chuDe: body?.chuDe,
        extraTemplates,
        tuDongGanHinh,
        verifyModel,
        onlyUnverified: Boolean(body?.onlyUnverified),
        runAiTier: body?.runAiTier !== false,
        signal: abortController.signal,
      });

      res.json(gated);
    } catch (err) {
      const { httpStatus, message } = formatGeminiErrorResponse(
        err,
        'Không thể chạy Cổng kiểm tra chất lượng.',
      );
      res.status(httpStatus).json({ error: message });
    }
  });

  // ==================== 7-STEP DOCUMENT & MATRIX ROUTES ====================

  const TOPIC_LIST_SCHEMA = {
    type: Type.ARRAY,
    items: {
      type: Type.OBJECT,
      properties: {
        maChuDe: { type: Type.STRING },
        tenChuDe: { type: Type.STRING },
        yeuCauCanDat: { type: Type.STRING },
        congThuc: { type: Type.STRING },
        daiLuong: { type: Type.STRING },
        dangBaiThuongGap: { type: Type.STRING },
        nguonThamChieu: { type: Type.STRING },
      },
      required: [
        'maChuDe',
        'tenChuDe',
        'yeuCauCanDat',
        'congThuc',
        'daiLuong',
        'dangBaiThuongGap',
        'nguonThamChieu',
      ],
    },
  };

  app.post('/api/doc-analyze-chunk', async (req, res) => {
    const body = req.body as {
      mon?: MonHoc;
      lop?: string;
      yeuCauThem?: string;
      partIndex?: number;
      totalParts?: number;
      partLabel?: string;
      kind?: 'text' | 'images';
      text?: string;
      images?: Array<{ label?: string; mimeType?: string; data?: string }>;
      reduceLoad?: boolean;
      compactMode?: boolean;
      maxOutputTokens?: number;
      attempt?: number;
      stream?: boolean;
    };

    const mon: MonHoc =
      body?.mon && ['Toán', 'Vật lí', 'Hóa học'].includes(body.mon) ? body.mon : 'Toán';
    const lop = typeof body?.lop === 'string' && body.lop.trim() ? body.lop.trim() : 'Lớp 12';
    const yeuCauThem = typeof body?.yeuCauThem === 'string' ? body.yeuCauThem.trim() : '';
    const partLabel =
      typeof body?.partLabel === 'string' && body.partLabel.trim()
        ? body.partLabel.trim()
        : `Phần ${Number(body?.partIndex || 0) + 1}`;
    const rawText = typeof body?.text === 'string' ? body.text.trim() : '';
    const rawImages = Array.isArray(body?.images)
      ? body.images.filter((img) => img && typeof img.data === 'string' && img.data.length > 0).slice(0, 3)
      : [];

    if (!rawText && rawImages.length === 0) {
      res.status(400).json({ error: 'Thiếu nội dung phần tài liệu cần phân tích.' });
      return;
    }

    const compact = Boolean(body?.compactMode || body?.reduceLoad);
    const maxOutputTokens =
      typeof body?.maxOutputTokens === 'number' && body.maxOutputTokens >= 512
        ? Math.min(8192, Math.floor(body.maxOutputTokens))
        : compact
          ? 2048
          : 4096;

    const promptText = [
      `Phân tích ${partLabel} (môn ${mon} - ${lop}) để trích danh sách bảng chủ đề kiến thức xuất hiện trong ĐÚNG phần này.`,
      yeuCauThem ? `Yêu cầu bổ sung của giáo viên: "${yeuCauThem}"` : '',
      compact
        ? 'CHẾ ĐỘ RÚT GỌN: Viết thật ngắn gọn, súc tích tối đa (mỗi trường 1 câu ngắn/gạch đầu dòng chính) để phản hồi nhanh.'
        : 'Trình bày rõ ràng, súc tích. Công thức viết bằng KaTeX ($...$) và hóa học dùng $\\ce{...}$.',
      'Mỗi dòng gồm: maChuDe ("CD1", "CD2"...), tenChuDe, yeuCauCanDat, congThuc, daiLuong, dangBaiThuongGap, nguonThamChieu.',
    ]
      .filter(Boolean)
      .join('\n');

    const parts: GeminiContentPart[] = [];
    if (rawText) {
      parts.push({ text: `[${partLabel}]\n${rawText}` });
    }
    rawImages.forEach((img, idx) => {
      parts.push({ text: `[Trang ảnh ${idx + 1}: ${img.label || partLabel}]` });
      parts.push({
        inlineData: {
          mimeType: img.mimeType || 'image/jpeg',
          data: img.data!,
        },
      });
    });
    parts.push({ text: promptText });

    req.setTimeout(0);
    res.setTimeout(0);

    const wantsStream =
      body?.stream === true ||
      String(req.headers.accept || '').includes('text/event-stream');

    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableFinished) {
        abortController.abort();
      }
    });

    if (wantsStream) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      const sendSse = (event: string, data: unknown) => {
        if (res.writableEnded) return;
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      };

      const pingTimer = setInterval(() => {
        sendSse('ping', { ts: Date.now() });
      }, 8000);

      try {
        const ai = getGeminiClient(130000);
        const rawJson =
          (await generateJsonSingleStreamFast(
            ai,
            { parts },
            'Bạn là chuyên gia phân tích tài liệu dạy học Toán, Vật lí, Hóa học Việt Nam. Trả về đúng mảng JSON bảng chủ đề theo schema.',
            TOPIC_LIST_SCHEMA,
            {
              signal: abortController.signal,
              maxOutputTokens,
            },
          )) || '[]';

        const parsed = JSON.parse(rawJson);
        const topics = chuanHoaBangChuDe(parsed);
        sendSse('done', { topics });
      } catch (err) {
        const { httpStatus, message } = formatGeminiErrorResponse(
          err,
          'Không thể phân tích phần tài liệu này.',
        );
        const retryAfterMs = parseRetryDelayMs(err) ?? undefined;
        sendSse('error', {
          error: message,
          status: httpStatus,
          retryAfterMs,
        });
      } finally {
        clearInterval(pingTimer);
        if (!res.writableEnded) res.end();
      }
      return;
    }

    try {
      const ai = getGeminiClient(130000);
      const rawJson =
        (await generateJsonSingleStreamFast(
          ai,
          { parts },
          'Bạn là chuyên gia phân tích tài liệu dạy học Toán, Vật lí, Hóa học Việt Nam. Trả về đúng mảng JSON bảng chủ đề theo schema.',
          TOPIC_LIST_SCHEMA,
          {
            signal: abortController.signal,
            maxOutputTokens,
          },
        )) || '[]';
      const parsed = JSON.parse(rawJson);
      const topics = chuanHoaBangChuDe(parsed);
      res.json({ topics });
    } catch (err) {
      const { httpStatus, message } = formatGeminiErrorResponse(
        err,
        'Không thể phân tích phần tài liệu này.',
      );
      const retryAfterMs = parseRetryDelayMs(err) ?? undefined;
      res.status(httpStatus).json({ error: message, retryAfterMs });
    }
  });

  app.post('/api/doc-merge-topics', async (req, res) => {
    const body = req.body as {
      mon?: MonHoc;
      lop?: string;
      topics?: Array<{ id?: string; maChuDe?: string; tenChuDe?: string }>;
    };
    const inputTopics = Array.isArray(body?.topics)
      ? body.topics.filter((t) => t && typeof t.id === 'string' && typeof t.tenChuDe === 'string')
      : [];

    if (inputTopics.length <= 1) {
      res.json({
        orderedIds: inputTopics.map((t) => t.id),
        renamedTitles: {},
      });
      return;
    }

    req.setTimeout(0);
    res.setTimeout(0);

    try {
      const ai = getGeminiClient(130000);
      const listText = inputTopics
        .map((t) => `- id: "${t.id}" | ${t.tenChuDe}`)
        .join('\n');

      const prompt = [
        `Hãy sắp xếp lại danh sách CHỈ CÁC TÊN CHỦ ĐỀ sau (môn ${body.mon || 'Vật lí'} - ${body.lop || 'Lớp 10'}) theo trình tự logic Chương/Bài học GDPT 2018 (lược bỏ số thứ tự trùng lặp nếu cần, giữ nguyên mọi id).`,
        'KHÔNG bịa thêm id mới.',
        listText,
      ].join('\n');

      const rawJson =
        (await generateJsonSingleStreamFast(
          ai,
          prompt,
          'Sắp xếp lại danh sách id chủ đề theo thứ tự Chương/Bài chuẩn SGK GDPT 2018. Trả về JSON.',
          {
            type: Type.OBJECT,
            properties: {
              orderedIds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['orderedIds'],
          },
          { maxOutputTokens: 1024 },
        )) || '{}';

      const parsed = JSON.parse(rawJson) as { orderedIds?: unknown };
      const validIds = new Set(inputTopics.map((t) => t.id));
      const orderedIds = Array.isArray(parsed?.orderedIds)
        ? parsed.orderedIds.filter((id): id is string => typeof id === 'string' && validIds.has(id))
        : inputTopics.map((t) => t.id);

      res.json({ orderedIds, renamedTitles: {} });
    } catch {
      res.json({
        orderedIds: inputTopics.map((t) => t.id),
        renamedTitles: {},
      });
    }
  });

  app.post('/api/doc-analyze-topics', async (req, res) => {
    try {
      const body = req.body as {
        mon?: MonHoc;
        lop?: string;
        sources?: NguonTaiLieu[];
        vanBanThem?: string;
        yeuCauThem?: string;
      };
      const mon: MonHoc = body?.mon && ['Toán', 'Vật lí', 'Hóa học'].includes(body.mon)
        ? body.mon
        : 'Toán';
      const lop = typeof body?.lop === 'string' && body.lop.trim() ? body.lop.trim() : 'Lớp 12';
      const sources = Array.isArray(body?.sources) ? body.sources : [];
      const vanBanThem = typeof body?.vanBanThem === 'string' ? body.vanBanThem : '';
      const yeuCauThem = typeof body?.yeuCauThem === 'string' ? body.yeuCauThem.trim() : '';

      if (sources.length === 0 && !vanBanThem.trim()) {
        res.status(400).json({ error: 'Vui lòng tải lên ít nhất một tài liệu hoặc nhập nội dung văn bản.' });
        return;
      }

      const promptText = [
        `Hãy phân tích toàn bộ các nguồn tài liệu vừa cung cấp cho môn ${mon} - ${lop}.`,
        yeuCauThem ? `Yêu cầu bổ sung của giáo viên: "${yeuCauThem}"` : '',
        '',
        'Nhiệm vụ: Trích xuất danh sách bảng chủ đề kiến thức trọng tâm trong tài liệu.',
        'Mỗi dòng gồm đầy đủ 6 trường:',
        '- maChuDe: Mã ngắn như "CD1", "CD2", "CD3"...',
        '- tenChuDe: Tên chủ đề / bài học cụ thể trong tài liệu.',
        '- yeuCauCanDat: Yêu cầu cần đạt (năng lực, kiến thức, kỹ năng học sinh cần nắm).',
        '- congThuc: Các công thức toán học/vật lí/hóa học quan trọng xuất hiện trong tài liệu (đặt trong $...$, hóa học dùng $\\ce{...}$).',
        '- daiLuong: Các đại lượng, ký hiệu, đơn vị hoặc khái niệm chính liên quan.',
        '- dangBaiThuongGap: Các dạng bài tập thường gặp tương ứng trong tài liệu.',
        '- nguonThamChieu: Vị trí nguồn cụ thể (ví dụ: "PDF trang 1-2", "Word mục 2.1", "Ảnh 1").',
        '',
        'Hãy tổng hợp sát với tài liệu thực tế đã cung cấp, rõ ràng và súc tích để giáo viên có thể chỉnh sửa trực tiếp trên bảng.',
      ]
        .filter(Boolean)
        .join('\n');

      const ai = getGeminiClient(130000);
      const rawJson =
        (await generateJsonWithGemini(
          ai,
          buildMultimodalDocumentParts(sources, vanBanThem, promptText),
          'Bạn là chuyên gia phân tích chương trình và tài liệu dạy học môn Toán, Vật lí, Hóa học Việt Nam. Trả về đúng mảng JSON bảng chủ đề theo schema. Công thức viết bằng KaTeX ($...$) và \\ce{...}.',
          TOPIC_LIST_SCHEMA,
          { model: 'gemini-3.5-flash-lite' },
        )) || '[]';

      const parsed = JSON.parse(rawJson);
      const topics = chuanHoaBangChuDe(parsed);
      if (topics.length === 0) {
        res.status(502).json({ error: 'Gemini chưa trích xuất được chủ đề nào từ tài liệu.' });
        return;
      }

      res.json({ topics });
    } catch (err) {
      const { httpStatus, message } = formatGeminiErrorResponse(
        err,
        'Không thể phân tích chủ đề từ tài liệu.',
      );
      res.status(httpStatus).json({ error: message });
    }
  });

  app.post('/api/doc-suggest-matrix', async (req, res) => {
    const body = req.body as {
      mon?: MonHoc;
      lop?: string;
      topics?: ChuDeTaiLieu[];
      sources?: NguonTaiLieu[];
      vanBanThem?: string;
      yeuCauThem?: string;
    };

    const topics = Array.isArray(body?.topics) ? body.topics : [];
    if (topics.length === 0) {
      res
        .status(400)
        .json({ error: 'Cần có ít nhất 1 chủ đề ở Bước 2 để AI đề xuất trọng số.' });
      return;
    }

    const sources = Array.isArray(body?.sources) ? body.sources : [];
    const vanBanThem = typeof body?.vanBanThem === 'string' ? body.vanBanThem : '';

    const fallbackPayload = () => ({
      valid: false,
      warning: THONG_BAO_AI_TRONG_SO_LOI,
      weights: topics.map((t) => ({
        topicId: t.id,
        weight: 1,
        reason: '',
      })),
    });

    try {
      const topicsText = topics
        .map(
          (t) =>
            `- topicId: "${t.id}" | ${t.maChuDe} | Tên: ${t.tenChuDe} | YCCĐ: ${t.yeuCauCanDat} | Dạng bài: ${t.dangBaiThuongGap}`,
        )
        .join('\n');

      const promptText = [
        `Hãy đánh giá trọng số (mức độ trọng tâm từ 0 đến 5) cho từng chủ đề môn ${body.mon || 'Toán'} - ${body.lop || 'Lớp 12'} dựa trên các nguồn tài liệu đã tải lên và tên chủ đề.`,
        'Quy ước trọng số weight (số từ 0 đến 5):',
        '- 0: Không ra câu hỏi ở chủ đề này (không xuất hiện hoặc ngoài phạm vi yêu cầu).',
        '- 1: Tỉ trọng ít / phụ.',
        '- 2–3: Tỉ trọng trung bình / chuẩn.',
        '- 4–5: Chủ đề trọng tâm chiếm dung lượng lớn trong tài liệu.',
        body?.yeuCauThem ? `Yêu cầu thêm của giáo viên: ${body.yeuCauThem}` : '',
        '',
        'Danh sách ĐÚNG các chủ đề cần đánh giá (BẮT BUỘC giữ nguyên chính xác từng topicId, trả về đủ tất cả topicId và KHÔNG thêm topicId lạ):',
        topicsText,
      ]
        .filter(Boolean)
        .join('\n');

      const contents =
        sources.length > 0 || vanBanThem.trim()
          ? buildMultimodalDocumentParts(sources, vanBanThem, promptText)
          : promptText;

      const ai = getGeminiClient(130000);
      const rawJson = await generateJsonWithGemini(
        ai,
        contents,
        'Bạn là chuyên gia phân tích chương trình GDPT 2018. CHỈ đánh giá trọng số (0 đến 5) và lý do ngắn gọn cho đúng danh sách topicId đã cho; KHÔNG tự chia số lượng câu hỏi.',
        {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              topicId: { type: Type.STRING },
              weight: { type: Type.NUMBER },
              reason: { type: Type.STRING },
            },
            required: ['topicId', 'weight', 'reason'],
          },
        },
        { model: 'gemini-3.5-flash-lite' },
      );

      let parsed: unknown;
      try {
        parsed = JSON.parse(rawJson || 'null');
      } catch {
        res.json(fallbackPayload());
        return;
      }

      const validation = kiemTraVaChuanHoaTrongSoAI(parsed, topics);
      if (!validation.hopLe) {
        res.json({
          valid: false,
          warning: validation.thongBaoVang || THONG_BAO_AI_TRONG_SO_LOI,
          weights: validation.weights,
        });
        return;
      }

      res.json({
        valid: true,
        weights: validation.weights,
      });
    } catch {
      res.json(fallbackPayload());
    }
  });

  app.post('/api/doc-parse-matrix', async (req, res) => {
    try {
      const body = req.body as {
        mon?: MonHoc;
        lop?: string;
        matrixSource?: NguonTaiLieu;
        topics?: ChuDeTaiLieu[];
        soMucDo?: SoLuongMucDo;
      };
      const matrixSource = body?.matrixSource;
      if (!matrixSource) {
        res.status(400).json({ error: 'Vui lòng tải lên tệp ma trận (ảnh, PDF, Word hoặc văn bản).' });
        return;
      }

      const topics = Array.isArray(body?.topics) ? body.topics : [];
      const soMucDo: SoLuongMucDo = body?.soMucDo === 4 ? 4 : 3;

      const promptText = [
        `Hãy đọc bảng ma trận đề kiểm tra trong tệp đính kèm cho môn ${body.mon || 'Toán'} - ${body.lop || 'Lớp 12'}.`,
        topics.length > 0
          ? `Nếu tên chủ đề trong ma trận khớp hoặc gần giống các chủ đề hiện có sau, hãy ánh xạ vào đúng maChuDe:\n${topics.map((t) => `- ${t.maChuDe}: ${t.tenChuDe}`).join('\n')}`
          : 'Trích xuất đầy đủ từng dòng chủ đề có trong ma trận (đặt maChuDe là CD1, CD2...).',
        `Số mức độ ưu tiên: ${soMucDo} mức.`,
        'Trả về số lượng câu ở từng ô theo 4 dạng: nhieu_lua_chon, dung_sai, tra_loi_ngan, tu_luan.',
      ].join('\n');

      const cellSchema = {
        type: Type.OBJECT,
        properties: {
          nhieu_lua_chon: { type: Type.INTEGER },
          dung_sai: { type: Type.INTEGER },
          tra_loi_ngan: { type: Type.INTEGER },
          tu_luan: { type: Type.INTEGER },
        },
        required: ['nhieu_lua_chon', 'dung_sai', 'tra_loi_ngan', 'tu_luan'],
      };

      const ai = getGeminiClient(130000);
      const rawJson =
        (await generateJsonWithGemini(
          ai,
          buildMultimodalDocumentParts([matrixSource], '', promptText),
          'Bạn là hệ thống OCR và chuẩn hóa ma trận đề thi Việt Nam. Hãy đọc chính xác từng ô số câu theo chủ đề, mức độ và 4 dạng câu hỏi.',
          {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                maChuDe: { type: Type.STRING },
                tenChuDe: { type: Type.STRING },
                oTheoMucDo: {
                  type: Type.OBJECT,
                  properties: {
                    'Nhận biết': cellSchema,
                    'Thông hiểu': cellSchema,
                    'Vận dụng': cellSchema,
                    'Vận dụng cao': cellSchema,
                  },
                  required: ['Nhận biết', 'Thông hiểu', 'Vận dụng', 'Vận dụng cao'],
                },
              },
              required: ['maChuDe', 'tenChuDe', 'oTheoMucDo'],
            },
          },
          { model: 'gemini-3.5-flash-lite' },
        )) || '[]';

      const parsed = JSON.parse(rawJson);
      let finalTopics = topics;
      let rows: DongMaTran[];

      if (finalTopics.length === 0 && Array.isArray(parsed)) {
        finalTopics = chuanHoaBangChuDe(
          parsed.map((r: Record<string, unknown>, i: number) => ({
            maChuDe: r.maChuDe || `CD${i + 1}`,
            tenChuDe: r.tenChuDe || `Chủ đề ${i + 1}`,
            yeuCauCanDat: '',
            congThuc: '',
            daiLuong: '',
            dangBaiThuongGap: '',
            nguonThamChieu: matrixSource.tenFile,
          })),
        );
      }
      rows = chuanHoaMaTranTuAI(parsed, finalTopics);

      res.json({ rows, topics: finalTopics });
    } catch (err) {
      const { httpStatus, message } = formatGeminiErrorResponse(
        err,
        'Không thể đọc ma trận từ tệp đã tải lên.',
      );
      res.status(httpStatus).json({ error: message });
    }
  });

  app.post('/api/review-figures', async (req, res) => {
    try {
      const body = req.body as {
        questions?: CauHoi[];
        mon?: MonHoc;
        rateLimitPerMinute?: number;
        verifyModel?: string;
      };
      const rawQuestions = Array.isArray(body?.questions) ? body.questions : [];
      const withFigures = rawQuestions.filter((q) => Boolean(q?.figure || q?.hinh));
      if (withFigures.length === 0) {
        res.json({ reviews: [] });
        return;
      }

      updateGeminiQueueRateLimit(body?.rateLimitPerMinute);
      const verifyModel =
        typeof body?.verifyModel === 'string' && body.verifyModel.trim()
          ? body.verifyModel.trim()
          : 'gemini-4-hydrogen';

      const ai = getGeminiClient(40000);
      const reviews: Array<{ id: string; match: boolean; reason: string }> = [];
      let skippedDueToQuota = false;

      for (const batch of chunk(withFigures, 4)) {
        if (hangDoiHienTai().dayExhausted) {
          skippedDueToQuota = true;
          break;
        }
        const prompt = [
          `Hãy nhìn lại mô tả và thông số hình minh họa so với đề bài cho ${batch.length} câu hỏi môn ${body?.mon || 'Vật lí'}:`,
          'Đánh giá xem mẫu hình và các thông số hình vẽ có khớp 100% với đề bài không.',
          '',
          ...batch.map((q) =>
            JSON.stringify({
              id: q.id,
              noiDung: q.noiDung,
              figure: q.figure || { template_id: q.hinh?.maMau, params: q.hinh?.thongSo },
            }),
          ),
        ].join('\n');

        try {
          const rawJson =
            (await generateJsonWithGemini(
              ai,
              prompt,
              'Bạn là chuyên gia kiểm tra sự khớp nhau giữa đề bài và thông số hình minh họa TikZ. Trả về mảng JSON gồm id, match (boolean), reason (tiếng Việt ngắn gọn).',
              {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    match: { type: Type.BOOLEAN },
                    reason: { type: Type.STRING },
                  },
                  required: ['id', 'match', 'reason'],
                },
              },
              { model: verifyModel },
            )) || '[]';
          const parsed = JSON.parse(rawJson);
          if (Array.isArray(parsed)) {
            for (const item of parsed) {
              if (!item || typeof item !== 'object') continue;
              const rec = item as Record<string, unknown>;
              if (typeof rec.id === 'string') {
                reviews.push({
                  id: rec.id,
                  match: rec.match !== false,
                  reason: typeof rec.reason === 'string' ? rec.reason : '',
                });
              }
            }
          }
        } catch (err) {
          if (err instanceof DailyQuotaError || isDailyQuota(err) || isQuotaError(err)) {
            skippedDueToQuota = true;
            break;
          }
        }
      }

      res.json({ reviews, skippedDueToQuota });
    } catch {
      res.json({ reviews: [], skippedDueToQuota: true });
    }
  });

  app.post('/api/doc-generate-questions', async (req, res) => {
    req.setTimeout(0);
    res.setTimeout(0);

    const body = req.body as {
      mon?: MonHoc;
      lop?: string;
      sources?: NguonTaiLieu[];
      vanBanThem?: string;
      yeuCauThem?: string;
      topics?: ChuDeTaiLieu[];
      plan?: KeHoachSinhCauHoi[];
      cheDoBamTaiLieu?: CheDoBamTaiLieu;
      tuDongGanHinh?: boolean;
      mauTuyChinh?: MauHinhLuuTru[];
      selectedLessonIds?: string[];
      phongCach?: string;
      preferFastModel?: boolean;
      skipAiRepair?: boolean;
      stream?: boolean;
    };

    const wantsStream =
      body?.stream === true ||
      String(req.headers.accept || '').includes('text/event-stream');

    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableFinished) {
        abortController.abort();
      }
    });

    let pingTimer: ReturnType<typeof setInterval> | null = null;
    const sendSse = (event: string, data: unknown) => {
      if (!wantsStream || res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };
    const onWaitListener = (waitMs: number, reason: WaitReason) => {
      sendSse('wait', { waitMs, reason });
    };

    if (wantsStream) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();
      pingTimer = setInterval(() => {
        sendSse('ping', { ts: Date.now() });
      }, 8_000);
      waitListeners.add(onWaitListener);
    }

    const sendError = (
      status: number,
      error: string,
      extra?: { retryAfterMs?: number; retryable?: boolean },
    ) => {
      if (wantsStream) {
        sendSse('error', {
          error,
          status,
          retryAfterMs: extra?.retryAfterMs,
          retryable: extra?.retryable,
        });
        if (!res.writableEnded) res.end();
      } else if (!res.headersSent) {
        res.status(status).json({ error, ...extra });
      }
    };

    try {
      const mon: MonHoc = body?.mon && ['Toán', 'Vật lí', 'Hóa học'].includes(body.mon)
        ? body.mon
        : 'Toán';
      const lop = typeof body?.lop === 'string' && body.lop.trim() ? body.lop.trim() : 'Lớp 12';
      const sources = Array.isArray(body?.sources) ? body.sources : [];
      const vanBanThem = typeof body?.vanBanThem === 'string' ? body.vanBanThem : '';
      const yeuCauThem = typeof body?.yeuCauThem === 'string' ? body.yeuCauThem.trim() : '';
      const safeDocStyle =
        typeof body?.phongCach === 'string' && body.phongCach.trim()
          ? lamSachVanBanPrompt(body.phongCach).slice(0, STYLE_MAX_PROMPT_CHARS)
          : '';
      const plan = Array.isArray(body?.plan) ? body.plan : [];
      const cheDo: CheDoBamTaiLieu =
        body?.cheDoBamTaiLieu === 'duoc_mo_rong' ? 'duoc_mo_rong' : 'chi_bam_tai_lieu';
      const tuDongGanHinh = Boolean(body?.tuDongGanHinh);
      const preferFastModel = Boolean(body?.preferFastModel);
      const skipAiRepair = Boolean(body?.skipAiRepair);
      dongBoMauNguoiDungTuBody(body);
      const extraTemplates = parseExtraTemplates(body?.mauTuyChinh);
      const topics = Array.isArray(body?.topics) ? body.topics : [];

      const activeLessonIds = Array.from(
        new Set([
          ...(Array.isArray(body?.selectedLessonIds) ? body.selectedLessonIds : []),
          ...plan.map((p) => p.lessonId).filter((v): v is string => Boolean(v)),
          ...topics.map((t) => t.lessonId).filter((v): v is string => Boolean(v)),
        ]),
      );

      if (plan.length === 0) {
        sendError(400, 'Ma trận chưa có ô nào có số câu > 0 để soạn đề.', { retryable: false });
        return;
      }

      const expectedTotal = plan.reduce((s, item) => s + Math.max(0, Number(item.soCau || 0)), 0);
      if (expectedTotal <= 0 || expectedTotal > 60) {
        sendError(400, 'Tổng số câu cần sinh phải từ 1 đến 60 câu.', { retryable: false });
        return;
      }

      const scopeBlock = buildScopePromptBlock(activeLessonIds, mon, lop, yeuCauThem);
      const allowedTags =
        activeLessonIds.length > 0 ? getAllowedTagsForLessons(activeLessonIds, mon) : undefined;

      const docQuestionSchema = {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            dang: { type: Type.STRING },
            mucDo: { type: Type.STRING },
            noiDung: { type: Type.STRING },
            phuongAn: { type: Type.ARRAY, items: { type: Type.STRING } },
            dapAn: { type: Type.STRING },
            loiGiai: { type: Type.STRING },
            equations: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            roots: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  variable: { type: Type.STRING },
                  value: { type: Type.NUMBER },
                },
                required: ['variable', 'value'],
              },
            },
            hasNumericValue: { type: Type.BOOLEAN },
            finalValue: { type: Type.NUMBER },
            finalUnit: { type: Type.STRING },
            lamTron: { type: Type.BOOLEAN },
            maOMaTran: { type: Type.STRING },
            nguonTaiLieu: { type: Type.STRING },
            ngoaiTaiLieu: { type: Type.BOOLEAN },
            ghiChuPhamVi: { type: Type.STRING },
            lessonId: { type: Type.STRING },
            lessonTitle: { type: Type.STRING },
            source: { type: Type.STRING },
            figure_note: { type: Type.STRING },
            figure: {
              type: Type.OBJECT,
              properties: {
                template_id: { type: Type.STRING },
                paramsJson: { type: Type.STRING },
                placement: { type: Type.STRING },
              },
              required: ['template_id', 'paramsJson', 'placement'],
            },
            hinh: {
              type: Type.OBJECT,
              properties: {
                maMau: { type: Type.STRING },
                thongSoJson: { type: Type.STRING },
                placement: { type: Type.STRING },
                maTikZTuViet: { type: Type.STRING },
                texPackages: { type: Type.STRING },
                moTaHinh: { type: Type.STRING },
              },
              required: [
                'maMau',
                'thongSoJson',
                'placement',
                'maTikZTuViet',
                'texPackages',
                'moTaHinh',
              ],
            },
            paramTemplate: PARAM_TEMPLATE_SCHEMA,
          },
          required: [
            'dang',
            'mucDo',
            'noiDung',
            'phuongAn',
            'dapAn',
            'loiGiai',
            'maOMaTran',
            'nguonTaiLieu',
            'ngoaiTaiLieu',
            'ghiChuPhamVi',
            'hinh',
          ],
        },
      };

      const ai = getGeminiClient(75_000);
      const planBatches = chiaKeHoachThanhNhom(plan, 5);
      const combinedParsed: unknown[] = [];
      const primaryModel = preferFastModel ? 'gemini-3.5-flash-lite' : 'gemini-4-hydrogen';

      for (let bIdx = 0; bIdx < planBatches.length; bIdx++) {
        if (abortController.signal.aborted) return;
        const batchPlan = planBatches[bIdx];
        const batchTotal = batchPlan.reduce(
          (s, item) => s + Math.max(0, Number(item.soCau || 0)),
          0,
        );
        sendSse('status', {
          phase: 'soan',
          message:
            planBatches.length > 1
              ? `Đang soạn phần ${bIdx + 1}/${planBatches.length} (${batchTotal} câu)...`
              : `Đang soạn ${batchTotal} câu hỏi mới...`,
        });

        const batchPlanLines = batchPlan
          .map(
            (p, i) =>
              `${i + 1}. Mã ô ma trận: "${p.maOMaTran}" | Chủ đề: "${p.tenChuDe}"${p.lessonId ? ` | lessonId: "${p.lessonId}"` : ''} | YCCĐ: "${p.yeuCauCanDat || 'Theo tài liệu'}" | Dạng: "${p.dang}" | Mức độ: "${p.mucDo}" | Số lượng: ${p.soCau} câu`,
          )
          .join('\n');

        const batchPromptText = [
          `Hãy soạn ĐÚNG ${batchTotal} câu hỏi mới môn ${mon} - ${lop} dựa trên các tài liệu đã cung cấp (nếu có) và KẾ HOẠCH MA TRẬN sau${planBatches.length > 1 ? ` (lượt ${bIdx + 1}/${planBatches.length} của bộ đề ${expectedTotal} câu)` : ''}.`,
          yeuCauThem ? `Yêu cầu bổ sung của giáo viên: "${yeuCauThem}"` : '',
          safeDocStyle ? `\n${safeDocStyle}` : '',
          scopeBlock ? `\n${scopeBlock}` : '',
          '',
          'KẾ HOẠCH MA TRẬN BẮT BUỘC (trả đúng số câu, dạng, mức độ, lessonId và maOMaTran cho từng ô):',
          batchPlanLines,
          '',
          'QUY TẮC QUAN TRỌNG VỀ TÀI LIỆU & NGUYÊN TẮC SÁNG TẠO:',
          '1. TUYỆT ĐỐI KHÔNG chép nguyên văn câu hỏi, số liệu hay đề bài có sẵn trong tài liệu gốc. Phải sáng tác/biến đổi số liệu, bối cảnh, chất hóa học hoặc hàm số để tạo câu hỏi MỚI tương đương về dạng và yêu cầu cần đạt.',
          '2. Tài liệu giáo viên tải lên (PDF/ảnh/Word) CHỈ là nguồn tham khảo, KHÔNG làm mở rộng phạm vi sang bài chưa chọn trong PHẠM VI BẮT BUỘC.',
          '3. Mỗi câu hỏi BẮT BUỘC điền:',
          '   - maOMaTran: khớp chính xác mã ô trong kế hoạch (ví dụ "B09-NB-NL").',
          '   - lessonId, lessonTitle, source: Nếu ô thuộc bài SGK có lessonId, BẮT BUỘC ghi đúng lessonId, lessonTitle và source chuẩn ("SGK Kết nối tri thức Vật lí <khối>, Bài <số>"), KHÔNG ghi nhãn giả như "PDF trang 4". Chỉ ghi nguồn tài liệu tải lên nếu chủ đề được đánh dấu Ngoài SGK.',
          '   - nguonTaiLieu: trùng với source.',
          cheDo === 'chi_bam_tai_lieu'
            ? '4. CHẾ ĐỘ "CHỈ BÁM TÀI LIỆU / BÀI ĐÃ CHỌN": Chỉ sử dụng khái niệm, định lý, công thức trong tài liệu và bài SGK đã chọn. Đặt ngoaiTaiLieu = false và ghiChuPhamVi = "".'
            : '4. CHẾ ĐỘ "ĐƯỢC MỞ RỘNG": Có thể bổ sung ngữ cảnh mở rộng trong phạm vi bài đã chọn. Nếu dùng kiến thức ngoài tài liệu gốc, đặt ngoaiTaiLieu = true và ghi chú vào ghiChuPhamVi.',
          '',
          'Quy tắc định dạng 4 dạng câu hỏi & công thức KaTeX:',
          '- nhieu_lua_chon: phuongAn có 4 phương án sạch (không ghi A./B./C./D.), dapAn là "A", "B", "C" hoặc "D".',
          '- dung_sai: phuongAn có 4 mệnh đề "a) ...", "b) ...", "c) ...", "d) ...", dapAn dạng "a: Đúng, b: Sai, c: Đúng, d: Sai".',
          '- tra_loi_ngan: phuongAn là [], dapAn là đáp số ngắn gọn.',
          '- tu_luan: phuongAn là [], dapAn là tóm tắt ý chính/đáp số.',
          '- MỌI công thức/ký hiệu toán-lí (\\vec, \\frac, \\mu, \\sqrt, chỉ số dưới, số mũ) ở CẢ noiDung, TỪNG phần tử phuongAn, dapAn và loiGiai BẮT BUỘC đặt trong $...$ (ví dụ "$\\vec{a} = \\frac{\\vec{F}}{m}$", "$F_{\\mathrm{ms}} = \\mu_t N$"), TUYỆT ĐỐI không viết trần ngoài $...$. Công thức Hóa dùng $\\ce{...}$.',
          '- Lời giải ngắn gọn, chính xác, súc tích.',
          '',
          taoHuongDanHinhChoAI(mon, extraTemplates, tuDongGanHinh, allowedTags, activeLessonIds),
          '',
          PARAM_TEMPLATE_PROMPT_BLOCK,
        ]
          .filter(Boolean)
          .join('\n');

        const rawJson =
          (await generateJsonWithGemini(
            ai,
            buildMultimodalDocumentParts(sources, vanBanThem, batchPromptText),
            'Bạn là chuyên gia soạn đề kiểm tra theo ma trận và đặc tả chuẩn GDPT 2018. Luôn sáng tác câu hỏi mới tương đương (không sao chép nguyên văn từ tài liệu), gắn đúng mã ô ma trận, đúng lessonId/lessonTitle/source SGK.',
            docQuestionSchema,
            {
              model: primaryModel,
              signal: abortController.signal,
              stream: true,
              useFallbackOnTransient: true,
            },
          )) || '[]';

        let batchParsed: unknown = [];
        try {
          batchParsed = JSON.parse(rawJson);
        } catch {
          sendError(
            502,
            `Phản hồi từ Gemini ở lượt ${bIdx + 1}/${planBatches.length} chưa đúng định dạng JSON. Vui lòng thử lại.`,
            { retryable: true },
          );
          return;
        }
        if (Array.isArray(batchParsed)) {
          combinedParsed.push(...batchParsed);
        }
      }

      if (abortController.signal.aborted) return;

      const parsed = combinedParsed;
      const strictLessonIds =
        activeLessonIds.length > 0 && !topics.some((t) => t.isOutOfTextbook)
          ? activeLessonIds
          : undefined;

      let scopeChecked: unknown = parsed;
      if (!skipAiRepair && strictLessonIds && mon === 'Vật lí') {
        sendSse('status', {
          phase: 'kiem_pham_vi',
          message: 'Đang kiểm tra phạm vi bài học SGK...',
        });
        scopeChecked = await kiemTraVaSuaPhamViBaiHoc(ai, parsed, {
          mon,
          lop,
          selectedLessonIds: strictLessonIds,
          customTopic: yeuCauThem,
          extraTemplates,
          tuDongGanHinh,
          signal: abortController.signal,
          maxRetries: 1,
          stream: true,
        });
      }

      let repairedRaw: unknown = scopeChecked;
      if (!skipAiRepair && !abortController.signal.aborted) {
        sendSse('status', {
          phase: 'kiem_hinh',
          message: 'Đang kiểm tra hình minh họa & tham số...',
        });
        repairedRaw = await kiemTraVaSuaHinhSauKhiSinh(
          ai,
          scopeChecked,
          mon,
          extraTemplates,
          tuDongGanHinh,
          activeLessonIds.length > 0 ? activeLessonIds : undefined,
          {
            signal: abortController.signal,
            maxRetries: 1,
            stream: true,
          },
        );
      }

      if (abortController.signal.aborted) return;

      const rawQuestions = chuanHoaVaApDungChinhSachHinh(
        chuanHoaDanhSachCauHoi(repairedRaw, extraTemplates),
        activeLessonIds.length > 0 ? activeLessonIds : undefined,
      );
      if (rawQuestions.length === 0) {
        sendError(
          502,
          'Gemini chưa sinh được câu hỏi hợp lệ từ ma trận. Vui lòng thử lại.',
          { retryable: true },
        );
        return;
      }

      // Tier 1 + Tier 2 run immediately (0 Gemini calls); Tier 3 runs in the background
      const gated = await chayCongChatLuongServer(ai, rawQuestions, {
        mon,
        lop,
        chuDe: Array.isArray(body?.topics)
          ? body.topics.map((t) => t.tenChuDe).join(', ')
          : '',
        extraTemplates,
        tuDongGanHinh,
        runAiTier: false,
      });

      const payload = {
        questions: gated.questions,
        qualityReport: gated.report,
      };
      if (wantsStream) {
        sendSse('done', payload);
        if (!res.writableEnded) res.end();
      } else {
        res.json(payload);
      }
    } catch (err) {
      if (abortController.signal.aborted) return;
      const { httpStatus, message } = formatGeminiErrorResponse(
        err,
        'Không thể soạn đề từ tài liệu và ma trận qua Gemini API.',
      );
      const retryAfterMs = parseRetryDelayMs(err) ?? undefined;
      sendError(httpStatus, message, {
        retryAfterMs,
        retryable: httpStatus === 429 || httpStatus === 502 || httpStatus === 503 || httpStatus === 504,
      });
    } finally {
      if (pingTimer) clearInterval(pingTimer);
      waitListeners.delete(onWaitListener);
      if (wantsStream && !res.writableEnded) res.end();
    }
  });

  if (process.env.VERCEL) {
    // Trên Vercel: giao diện (dist) và /tikzjax do CDN của Vercel phục vụ, hàm chỉ lo /api/*.
  } else if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  return app;
}

async function startServer() {
  const app = await buildApp();
  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
  server.requestTimeout = 0;
  server.headersTimeout = 0;
  server.keepAliveTimeout = 135_000;
}

// Trên Vercel không tự lắng nghe cổng (Vercel gọi thẳng vào app đã đóng gói).
if (!process.env.VERCEL && !process.env.RA_DE_NO_LISTEN) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
