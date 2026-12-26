// "Đổi câu hỏi" phía trình duyệt: gọi máy chủ soạn 1 câu mới theo lựa chọn của thầy cô.
// Hai cách soạn: theo danh mục SGK/chủ đề (/api/generate-questions) và theo tài liệu đã tải (/api/doc-generate-questions).

import type { CauHoi, ChuDeTaiLieu, LopHoc, MonHoc } from '../types/exam.ts';
import { taoMaOMaTran, type KeHoachSinhCauHoi } from './matrixExam.ts';
import { kiemTraYeuCauDoiCau, taoCauHinhDoiCau, tinhMaOMaTranMoi, type YeuCauDoiCau } from './swapQuestion.ts';
import { NHAN_DANG_CAU_HO } from './questionSchema.ts';

export class LoiDoiCau extends Error {}

type FetchFn = typeof fetch;

async function doiPhanHoi(res: Response, macDinh: string): Promise<Record<string, unknown>> {
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  const d = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  if (!res.ok) throw new LoiDoiCau(typeof d.error === 'string' && d.error ? d.error : `${macDinh} (máy chủ trả lỗi ${res.status}).`);
  return d;
}

function layCauDauTien(d: Record<string, unknown>, yc: YeuCauDoiCau): CauHoi {
  const ds = d.questions;
  const q = Array.isArray(ds) ? (ds[0] as CauHoi | undefined) : undefined;
  if (!q || typeof q.noiDung !== 'string' || !q.noiDung.trim()) throw new LoiDoiCau('AI chưa trả về câu hỏi hợp lệ. Vui lòng bấm soạn lại.');
  if (q.dang !== yc.dang) {
    throw new LoiDoiCau(`AI soạn nhầm dạng (nhận được "${NHAN_DANG_CAU_HO[q.dang] ?? q.dang}", cần "${NHAN_DANG_CAU_HO[yc.dang]}"). Vui lòng bấm soạn lại.`);
  }
  return q;
}

export interface NguCanhDoiCauMacDinh {
  mon: MonHoc;
  lop: LopHoc;
  customRecords?: unknown;
  tuDongGanHinh?: boolean;
}

/** Soạn câu mới theo danh mục bài SGK / chủ đề gợi ý / chủ đề tự gõ. */
export async function sinhCauMoiMacDinh(
  ctx: NguCanhDoiCauMacDinh,
  yc: YeuCauDoiCau,
  signal?: AbortSignal,
  fetchFn: FetchFn = fetch,
): Promise<CauHoi> {
  const loi = kiemTraYeuCauDoiCau(yc);
  if (loi) throw new LoiDoiCau(loi);
  const res = await fetchFn('/api/generate-questions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...taoCauHinhDoiCau(yc, ctx.mon, ctx.lop, ctx.tuDongGanHinh ?? true), mauTuyChinh: ctx.customRecords }),
    signal,
  });
  return layCauDauTien(await doiPhanHoi(res, 'Không soạn được câu mới'), yc);
}

/** Kế hoạch 1 câu cho /api/doc-generate-questions theo chủ đề tài liệu đã chọn. */
export function taoKeHoachDoiCauTaiLieu(yc: YeuCauDoiCau, topics: ChuDeTaiLieu[]): KeHoachSinhCauHoi {
  const theoMa = yc.chuDe?.maChuDe ? topics.find((t) => t.maChuDe === yc.chuDe!.maChuDe) : undefined;
  const maCu = tinhMaOMaTranMoi(yc.cauCu, yc.dang, yc.mucDo);
  const theoCu = !theoMa && maCu ? topics.find((t) => maCu.startsWith(t.maChuDe + '-')) : undefined;
  const t = theoMa ?? theoCu ?? topics[0];
  const maChuDe = t?.maChuDe || 'CD1';
  const ghi = [yc.chuDeTuDo.trim(), yc.goiY.trim()].filter(Boolean).join('. ');
  return {
    maOMaTran: taoMaOMaTran(maChuDe, yc.mucDo, yc.dang),
    maChuDe,
    tenChuDe: t?.tenChuDe || 'Theo tài liệu đã tải lên',
    yeuCauCanDat: [t?.yeuCauCanDat || '', ghi ? `Yêu cầu thêm của giáo viên: ${ghi}` : ''].filter(Boolean).join('\n'),
    congThuc: t?.congThuc || '',
    mucDo: yc.mucDo,
    dang: yc.dang,
    soCau: 1,
    ...(t?.lessonId ? { lessonId: t.lessonId } : {}),
    ...(t?.isOutOfTextbook ? { isOutOfTextbook: true } : {}),
  };
}

export interface NguCanhDoiCauTaiLieu {
  mon: MonHoc;
  lop: LopHoc;
  selectedLessonIds?: string[];
  sources: unknown;
  vanBanThem: string;
  yeuCauThem: string;
  topics: ChuDeTaiLieu[];
  tuDongGanHinh?: boolean;
  customRecords?: unknown;
}

/** Soạn câu mới bám tài liệu đã tải (chế độ "chỉ bám tài liệu"). */
export async function sinhCauMoiTaiLieu(
  ctx: NguCanhDoiCauTaiLieu,
  yc: YeuCauDoiCau,
  signal?: AbortSignal,
  fetchFn: FetchFn = fetch,
): Promise<CauHoi> {
  if (!yc.chuDe && yc.chuDeTuDo.trim().length < 2) throw new LoiDoiCau('Hãy chọn chủ đề hoặc gõ chủ đề (ít nhất 2 ký tự).');
  const plan = taoKeHoachDoiCauTaiLieu(yc, ctx.topics);
  const res = await fetchFn('/api/doc-generate-questions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mon: ctx.mon,
      lop: ctx.lop,
      selectedLessonIds: ctx.selectedLessonIds,
      sources: ctx.sources,
      vanBanThem: ctx.vanBanThem,
      yeuCauThem: ctx.yeuCauThem,
      topics: ctx.topics,
      plan: [plan],
      cheDoBamTaiLieu: 'chi_bam_tai_lieu',
      tuDongGanHinh: ctx.tuDongGanHinh ?? true,
      mauTuyChinh: ctx.customRecords,
    }),
    signal,
  });
  const q = layCauDauTien(await doiPhanHoi(res, 'Không soạn được câu mới từ tài liệu'), yc);
  return { ...q, maOMaTran: plan.maOMaTran };
}
