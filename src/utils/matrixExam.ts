import type {
  ChuDeTaiLieu,
  DangCauHoi,
  DongBangDacTa,
  DongMaTran,
  KetQuaKiemTraMaTran,
  MucDo,
  PhanCauTrucDe,
  SoCauOMaTran,
  SoLuongMucDo,
  CauHoi,
  ThongKeDangCauHoi,
  ThongKeMucDo,
} from '../types/exam.ts';
import {
  tinhTongDiemCauTruc,
  tinhTongSoCauCauTruc,
} from './examShuffler.ts';
import {
  DANH_SACH_DANG_CAU_HO,
  DANH_SACH_MUC_DO,
  NHAN_DANG_CAU_HO,
} from './questionSchema.ts';

export const MA_MUC_DO_NGAN: Record<MucDo, string> = {
  'Nhận biết': 'NB',
  'Thông hiểu': 'TH',
  'Vận dụng': 'VD',
  'Vận dụng cao': 'VDC',
};

export const MA_DANG_NGAN: Record<DangCauHoi, string> = {
  nhieu_lua_chon: 'NL',
  dung_sai: 'ĐS',
  tra_loi_ngan: 'TLN',
  tu_luan: 'TL',
};

export function layDanhSachMucDoTheoSoLuong(soMucDo: SoLuongMucDo): MucDo[] {
  return soMucDo === 3
    ? ['Nhận biết', 'Thông hiểu', 'Vận dụng']
    : [...DANH_SACH_MUC_DO];
}

export function taoOMaTranRong(): SoCauOMaTran {
  return {
    nhieu_lua_chon: 0,
    dung_sai: 0,
    tra_loi_ngan: 0,
    tu_luan: 0,
  };
}

export function taoDongMaTranRong(chuDe: ChuDeTaiLieu): DongMaTran {
  return {
    chuDeId: chuDe.id,
    maChuDe: chuDe.maChuDe,
    tenChuDe: chuDe.tenChuDe,
    oTheoMucDo: {
      'Nhận biết': taoOMaTranRong(),
      'Thông hiểu': taoOMaTranRong(),
      'Vận dụng': taoOMaTranRong(),
      'Vận dụng cao': taoOMaTranRong(),
    },
  };
}

export function taoMaOMaTran(
  maChuDe: string,
  mucDo: MucDo,
  dang?: DangCauHoi,
): string {
  const base = `${maChuDe.trim() || 'CD'}-${MA_MUC_DO_NGAN[mucDo]}`;
  return dang ? `${base}-${MA_DANG_NGAN[dang]}` : base;
}

/**
 * Keeps matrix rows synced with the teacher's edited topic list without wiping
 * counts already entered for matching topics.
 */
export function dongBoMaTranVoiChuDe(
  chuDeList: ChuDeTaiLieu[],
  existingRows: DongMaTran[],
): DongMaTran[] {
  const byId = new Map(existingRows.map((r) => [r.chuDeId, r]));
  const byCode = new Map(existingRows.map((r) => [r.maChuDe, r]));

  return chuDeList.map((cd) => {
    const prev = byId.get(cd.id) || byCode.get(cd.maChuDe);
    if (!prev) {
      return taoDongMaTranRong(cd);
    }
    return {
      chuDeId: cd.id,
      maChuDe: cd.maChuDe,
      tenChuDe: cd.tenChuDe,
      oTheoMucDo: {
        'Nhận biết': { ...taoOMaTranRong(), ...prev.oTheoMucDo['Nhận biết'] },
        'Thông hiểu': { ...taoOMaTranRong(), ...prev.oTheoMucDo['Thông hiểu'] },
        'Vận dụng': { ...taoOMaTranRong(), ...prev.oTheoMucDo['Vận dụng'] },
        'Vận dụng cao': { ...taoOMaTranRong(), ...prev.oTheoMucDo['Vận dụng cao'] },
      },
    };
  });
}

export function chuanHoaBangChuDe(raw: unknown): ChuDeTaiLieu[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item, idx) => {
    const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const maChuDe =
      typeof obj.maChuDe === 'string' && obj.maChuDe.trim()
        ? obj.maChuDe.trim()
        : `CD${idx + 1}`;
    const rawWeight = Number(obj.trongSo);
    const trongSo =
      Number.isFinite(rawWeight) && rawWeight >= 0 ? rawWeight : 1;
    return {
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `cd_${Date.now()}_${idx + 1}`,
      maChuDe,
      tenChuDe:
        typeof obj.tenChuDe === 'string' && obj.tenChuDe.trim()
          ? obj.tenChuDe.trim()
          : `Chủ đề ${idx + 1}`,
      yeuCauCanDat: typeof obj.yeuCauCanDat === 'string' ? obj.yeuCauCanDat.trim() : '',
      congThuc: typeof obj.congThuc === 'string' ? obj.congThuc.trim() : '',
      daiLuong: typeof obj.daiLuong === 'string' ? obj.daiLuong.trim() : '',
      dangBaiThuongGap:
        typeof obj.dangBaiThuongGap === 'string' ? obj.dangBaiThuongGap.trim() : '',
      nguonThamChieu:
        typeof obj.nguonThamChieu === 'string' ? obj.nguonThamChieu.trim() : '',
      trongSo,
      lyDoTrongSo:
        typeof obj.lyDoTrongSo === 'string' ? obj.lyDoTrongSo.trim() : '',
      ...(typeof obj.lessonId === 'string' && obj.lessonId.trim()
        ? { lessonId: obj.lessonId.trim() }
        : {}),
      ...(typeof obj.isOutOfTextbook === 'boolean'
        ? { isOutOfTextbook: obj.isOutOfTextbook }
        : {}),
    };
  });
}

export interface TrongSoChuDeItem {
  topicId: string;
  weight: number;
  reason: string;
}

export interface KetQuaTrongSoAI {
  hopLe: boolean;
  thongBaoVang?: string;
  weights: TrongSoChuDeItem[];
}

export const THONG_BAO_AI_TRONG_SO_LOI =
  'AI không trả về dữ liệu hợp lệ, đã phân bổ đều';

/**
 * Strictly validates AI-suggested topic weights (0..5) against the exact topic IDs.
 * If invalid JSON, missing topics, duplicate or unknown topicId, falls back to weight 1 for all topics.
 */
export function kiemTraVaChuanHoaTrongSoAI(
  raw: unknown,
  topics: ChuDeTaiLieu[],
): KetQuaTrongSoAI {
  const fallback = (): KetQuaTrongSoAI => ({
    hopLe: false,
    thongBaoVang: THONG_BAO_AI_TRONG_SO_LOI,
    weights: topics.map((t) => ({
      topicId: t.id,
      weight: 1,
      reason: '',
    })),
  });

  if (!Array.isArray(raw) || topics.length === 0) {
    return fallback();
  }

  const validIds = new Set(topics.map((t) => t.id));
  const map = new Map<string, TrongSoChuDeItem>();

  for (const item of raw) {
    if (!item || typeof item !== 'object') {
      return fallback();
    }
    const obj = item as Record<string, unknown>;
    const topicId = typeof obj.topicId === 'string' ? obj.topicId.trim() : '';
    if (!topicId || !validIds.has(topicId) || map.has(topicId)) {
      return fallback();
    }
    const weightNum = Number(obj.weight);
    if (!Number.isFinite(weightNum) || weightNum < 0 || weightNum > 5) {
      return fallback();
    }
    const reason = typeof obj.reason === 'string' ? obj.reason.trim() : '';
    map.set(topicId, {
      topicId,
      weight: Math.round(weightNum * 100) / 100,
      reason,
    });
  }

  if (map.size !== validIds.size) {
    return fallback();
  }

  return {
    hopLe: true,
    weights: topics.map((t) => map.get(t.id)!),
  };
}

export function chuanHoaMaTranTuAI(
  rawRows: unknown,
  chuDeList: ChuDeTaiLieu[],
): DongMaTran[] {
  const baseRows = chuDeList.map(taoDongMaTranRong);
  if (!Array.isArray(rawRows)) return baseRows;

  rawRows.forEach((item, idx) => {
    const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const ma = typeof obj.maChuDe === 'string' ? obj.maChuDe.trim().toLowerCase() : '';
    const ten = typeof obj.tenChuDe === 'string' ? obj.tenChuDe.trim().toLowerCase() : '';

    const matchedRow =
      baseRows.find((r) => ma && r.maChuDe.toLowerCase() === ma) ||
      baseRows.find((r) => ten && r.tenChuDe.toLowerCase() === ten) ||
      baseRows[idx];
    if (!matchedRow) return;

    const rawLevels =
      obj.oTheoMucDo && typeof obj.oTheoMucDo === 'object'
        ? (obj.oTheoMucDo as Record<string, unknown>)
        : {};

    for (const mucDo of DANH_SACH_MUC_DO) {
      const cell = rawLevels[mucDo];
      if (!cell || typeof cell !== 'object') continue;
      const cellObj = cell as Record<string, unknown>;
      for (const dang of DANH_SACH_DANG_CAU_HO) {
        const val = Math.max(0, Math.floor(Number(cellObj[dang] || 0)));
        matchedRow.oTheoMucDo[mucDo][dang] = Number.isFinite(val) ? val : 0;
      }
    }
  });

  return baseRows;
}

export interface KeHoachSinhCauHoi {
  maOMaTran: string;
  maChuDe: string;
  tenChuDe: string;
  yeuCauCanDat: string;
  congThuc: string;
  mucDo: MucDo;
  dang: DangCauHoi;
  soCau: number;
  lessonId?: string;
  isOutOfTextbook?: boolean;
}

export function taoKeHoachSinhTuMaTran(
  rows: DongMaTran[],
  chuDeList: ChuDeTaiLieu[],
  soMucDo: SoLuongMucDo,
): KeHoachSinhCauHoi[] {
  const activeLevels = layDanhSachMucDoTheoSoLuong(soMucDo);
  const chuDeMap = new Map(chuDeList.map((cd) => [cd.id, cd]));
  const plan: KeHoachSinhCauHoi[] = [];

  for (const row of rows) {
    const cd = chuDeMap.get(row.chuDeId);
    for (const mucDo of activeLevels) {
      const cell = row.oTheoMucDo[mucDo] || taoOMaTranRong();
      for (const dang of DANH_SACH_DANG_CAU_HO) {
        const count = Math.max(0, Math.floor(Number(cell[dang] || 0)));
        if (count > 0) {
          plan.push({
            maOMaTran: taoMaOMaTran(row.maChuDe, mucDo, dang),
            maChuDe: row.maChuDe,
            tenChuDe: row.tenChuDe,
            yeuCauCanDat: cd?.yeuCauCanDat || '',
            congThuc: cd?.congThuc || '',
            mucDo,
            dang,
            soCau: count,
            ...(cd?.lessonId ? { lessonId: cd.lessonId } : {}),
            ...(typeof cd?.isOutOfTextbook === 'boolean'
              ? { isOutOfTextbook: cd.isOutOfTextbook }
              : {}),
          });
        }
      }
    }
  }

  return plan;
}

export function chiaKeHoachThanhNhom(
  plan: KeHoachSinhCauHoi[],
  maxPerBatch = 7,
): KeHoachSinhCauHoi[][] {
  const safeMax = Math.max(1, Math.floor(maxPerBatch) || 7);
  const total = plan.reduce((s, item) => s + Math.max(0, Number(item.soCau || 0)), 0);
  if (total === 0) return [];
  if (total <= safeMax) return [plan.filter((p) => Number(p.soCau || 0) > 0)];

  const batches: KeHoachSinhCauHoi[][] = [];
  let current: KeHoachSinhCauHoi[] = [];
  let currentCount = 0;

  for (const item of plan) {
    let remaining = Math.max(0, Math.floor(Number(item.soCau || 0)));
    while (remaining > 0) {
      const space = safeMax - currentCount;
      if (space <= 0) {
        batches.push(current);
        current = [];
        currentCount = 0;
        continue;
      }
      const take = Math.min(remaining, space);
      current.push({
        ...item,
        soCau: take,
      });
      currentCount += take;
      remaining -= take;
      if (currentCount >= safeMax) {
        batches.push(current);
        current = [];
        currentCount = 0;
      }
    }
  }

  if (current.length > 0) {
    batches.push(current);
  }
  return batches;
}

export function taoPhanMaTranKhopCauTrucHienCo(
  rows: DongMaTran[],
  soMucDo: SoLuongMucDo,
  basePhan: Record<DangCauHoi, PhanCauTrucDe>,
): Record<DangCauHoi, PhanCauTrucDe> {
  const activeLevels = layDanhSachMucDoTheoSoLuong(soMucDo);
  const counts: Record<DangCauHoi, number> = {
    nhieu_lua_chon: 0,
    dung_sai: 0,
    tra_loi_ngan: 0,
    tu_luan: 0,
  };

  for (const row of rows) {
    for (const level of activeLevels) {
      const cell = row.oTheoMucDo[level];
      if (!cell) continue;
      for (const dang of DANH_SACH_DANG_CAU_HO) {
        counts[dang] += Math.max(0, Math.floor(Number(cell[dang] || 0)));
      }
    }
  }

  const activeTypes = DANH_SACH_DANG_CAU_HO.filter((d) => counts[d] > 0);
  const next: Record<DangCauHoi, PhanCauTrucDe> = {
    nhieu_lua_chon: { dang: 'nhieu_lua_chon', soCau: counts.nhieu_lua_chon, diemPhan: 0 },
    dung_sai: { dang: 'dung_sai', soCau: counts.dung_sai, diemPhan: 0 },
    tra_loi_ngan: { dang: 'tra_loi_ngan', soCau: counts.tra_loi_ngan, diemPhan: 0 },
    tu_luan: { dang: 'tu_luan', soCau: counts.tu_luan, diemPhan: 0 },
  };

  if (activeTypes.length === 0) {
    return basePhan;
  }

  const currentActivePoints = activeTypes.reduce(
    (s, d) => s + Number(basePhan[d]?.diemPhan || 0),
    0,
  );

  if (Math.abs(currentActivePoints - 10) <= 1e-6) {
    for (const d of activeTypes) {
      next[d].diemPhan = basePhan[d].diemPhan;
    }
    return next;
  }

  // Re-distribute 10 points cleanly across active parts
  const basePt = Math.floor((1000 / activeTypes.length)) / 100;
  let allocated = 0;
  activeTypes.forEach((d, idx) => {
    if (idx === activeTypes.length - 1) {
      next[d].diemPhan = Math.round((10 - allocated) * 1000) / 1000;
    } else {
      next[d].diemPhan = basePt;
      allocated = Math.round((allocated + basePt) * 1000) / 1000;
    }
  });

  return next;
}

/**
 * Step 4 deterministic validation: verifies matrix totals & total points (10)
 * against the selected exam structure and computes difficulty percentages.
 */
export function kiemTraMaTranDeThi(
  rows: DongMaTran[],
  soMucDo: SoLuongMucDo,
  phanCauTruc: Record<DangCauHoi, PhanCauTrucDe>,
): KetQuaKiemTraMaTran {
  const activeLevels = layDanhSachMucDoTheoSoLuong(soMucDo);
  const loi: string[] = [];
  const canhBao: string[] = [];

  if (rows.length === 0) {
    loi.push('Chưa có chủ đề nào trong ma trận (vui lòng thêm ở Bước 2).');
  }

  const countsByType: Record<DangCauHoi, number> = {
    nhieu_lua_chon: 0,
    dung_sai: 0,
    tra_loi_ngan: 0,
    tu_luan: 0,
  };

  const countsByLevel: Record<MucDo, number> = {
    'Nhận biết': 0,
    'Thông hiểu': 0,
    'Vận dụng': 0,
    'Vận dụng cao': 0,
  };

  const pointsByLevel: Record<MucDo, number> = {
    'Nhận biết': 0,
    'Thông hiểu': 0,
    'Vận dụng': 0,
    'Vận dụng cao': 0,
  };

  // Count matrix cells on active difficulty levels
  for (const row of rows) {
    for (const level of activeLevels) {
      const cell = row.oTheoMucDo[level];
      if (!cell) continue;
      for (const dang of DANH_SACH_DANG_CAU_HO) {
        const c = Math.max(0, Math.floor(Number(cell[dang] || 0)));
        countsByType[dang] += c;
        countsByLevel[level] += c;
      }
    }
  }

  //Warn if 3-level mode hides non-zero Vận dụng cao cells
  if (soMucDo === 3) {
    let hiddenVdc = 0;
    for (const row of rows) {
      const vdcCell = row.oTheoMucDo['Vận dụng cao'];
      if (!vdcCell) continue;
      for (const dang of DANH_SACH_DANG_CAU_HO) {
        hiddenVdc += Math.max(0, Math.floor(Number(vdcCell[dang] || 0)));
      }
    }
    if (hiddenVdc > 0) {
      canhBao.push(
        `Đang chọn thang 3 mức độ nên ${hiddenVdc} câu ở cột "Vận dụng cao" sẽ không được tính vào đề.`,
      );
    }
  }

  const tongCauMaTran = DANH_SACH_DANG_CAU_HO.reduce(
    (s, d) => s + countsByType[d],
    0,
  );
  const tongCauCauTruc = tinhTongSoCauCauTruc(phanCauTruc);
  const tongDiemCauTruc = tinhTongDiemCauTruc(phanCauTruc);

  if (tongCauMaTran <= 0) {
    loi.push('Ma trận đang có 0 câu hỏi. Hãy nhập số câu hoặc dùng AI đề xuất.');
  }
  if (tongCauMaTran > 60) {
    loi.push('Tổng số câu trong ma trận vượt quá giới hạn 60 câu cho mỗi đề.');
  }

  if (Math.abs(tongDiemCauTruc - 10) > 1e-6) {
    loi.push(
      `Tổng điểm của cấu trúc đề đang là ${tongDiemCauTruc} điểm (bắt buộc phải bằng 10 điểm).`,
    );
  }

  const theoDang: ThongKeDangCauHoi[] = DANH_SACH_DANG_CAU_HO.map((dang) => {
    const part = phanCauTruc[dang];
    const soCauCauTruc = Math.max(0, Math.floor(Number(part?.soCau || 0)));
    const diemCauTruc = Number(part?.diemPhan || 0);
    const soCauMaTran = countsByType[dang];
    const chenhLech = soCauMaTran - soCauCauTruc;

    if (chenhLech !== 0) {
      const statusText =
        chenhLech > 0 ? `thừa ${chenhLech} câu` : `thiếu ${Math.abs(chenhLech)} câu`;
      loi.push(
        `${NHAN_DANG_CAU_HO[dang]}: ma trận có ${soCauMaTran} câu, cấu trúc yêu cầu ${soCauCauTruc} câu (${statusText}).`,
      );
    }
    if (soCauCauTruc > 0 && diemCauTruc <= 0) {
      loi.push(`${NHAN_DANG_CAU_HO[dang]} có ${soCauCauTruc} câu nhưng điểm phần đang bằng 0.`);
    }
    if (soCauCauTruc === 0 && diemCauTruc > 0) {
      loi.push(`${NHAN_DANG_CAU_HO[dang]} có 0 câu nhưng lại được gán ${diemCauTruc} điểm.`);
    }

    return {
      dang,
      soCauMaTran,
      soCauCauTruc,
      diemCauTruc,
      chenhLech,
    };
  });

  // Compute point contribution per difficulty level using the part's points-per-question
  for (const row of rows) {
    for (const level of activeLevels) {
      const cell = row.oTheoMucDo[level];
      if (!cell) continue;
      for (const dang of DANH_SACH_DANG_CAU_HO) {
        const c = Math.max(0, Math.floor(Number(cell[dang] || 0)));
        if (c <= 0) continue;
        const part = phanCauTruc[dang];
        const denom = countsByType[dang] > 0 ? countsByType[dang] : part?.soCau || 0;
        const perQ = denom > 0 ? Number(part?.diemPhan || 0) / denom : 0;
        pointsByLevel[level] += c * perQ;
      }
    }
  }

  const totalPointsComputed = activeLevels.reduce(
    (s, lv) => s + pointsByLevel[lv],
    0,
  );

  const theoMucDo: ThongKeMucDo[] = activeLevels.map((mucDo) => {
    const soCau = countsByLevel[mucDo];
    const diem = Math.round(pointsByLevel[mucDo] * 1000) / 1000;
    const phanTramCau =
      tongCauMaTran > 0 ? Math.round((soCau / tongCauMaTran) * 1000) / 10 : 0;
    const phanTramDiem =
      totalPointsComputed > 0
        ? Math.round((pointsByLevel[mucDo] / totalPointsComputed) * 1000) / 10
        : 0;
    return {
      mucDo,
      soCau,
      phanTramCau,
      diem,
      phanTramDiem,
    };
  });

  if (tongCauMaTran > 0) {
    const zeroLevels = theoMucDo.filter((m) => m.soCau === 0).map((m) => m.mucDo);
    if (zeroLevels.length > 0) {
      canhBao.push(
        `Chưa có câu hỏi nào ở mức độ: ${zeroLevels.join(', ')}.`,
      );
    }
  }

  return {
    hopLe: loi.length === 0,
    loi,
    canhBao,
    tongCauMaTran,
    tongCauCauTruc,
    tongDiemCauTruc,
    theoDang,
    theoMucDo,
  };
}

/**
 * Builds the populated Specification Table (Bảng đặc tả) for Step 7 from the
 * topic list, matrix, structure, and generated questions.
 */
export function taoBangDacTa(
  chuDeList: ChuDeTaiLieu[],
  rows: DongMaTran[],
  soMucDo: SoLuongMucDo,
  phanCauTruc: Record<DangCauHoi, PhanCauTrucDe>,
  questions: CauHoi[],
): DongBangDacTa[] {
  const activeLevels = layDanhSachMucDoTheoSoLuong(soMucDo);
  const chuDeMap = new Map(chuDeList.map((cd) => [cd.id, cd]));

  // Index questions in standard Part order (I -> II -> III -> IV)
  const orderedQuestions: Array<{ q: CauHoi; thuTu: number }> = [];
  let seq = 1;
  for (const dang of DANH_SACH_DANG_CAU_HO) {
    for (const q of questions) {
      if (q.dang === dang) {
        orderedQuestions.push({ q, thuTu: seq++ });
      }
    }
  }

  const perQPoints: Record<DangCauHoi, number> = {
    nhieu_lua_chon: 0,
    dung_sai: 0,
    tra_loi_ngan: 0,
    tu_luan: 0,
  };
  for (const dang of DANH_SACH_DANG_CAU_HO) {
    const part = phanCauTruc[dang];
    perQPoints[dang] =
      part && part.soCau > 0 ? Number(part.diemPhan || 0) / part.soCau : 0;
  }

  const result: DongBangDacTa[] = [];
  let rowIndex = 1;

  for (const row of rows) {
    const cd = chuDeMap.get(row.chuDeId);
    for (const mucDo of activeLevels) {
      const cell = row.oTheoMucDo[mucDo];
      if (!cell) continue;
      for (const dang of DANH_SACH_DANG_CAU_HO) {
        const count = Math.max(0, Math.floor(Number(cell[dang] || 0)));
        if (count <= 0) continue;

        const cellCode = taoMaOMaTran(row.maChuDe, mucDo, dang);
        const matchingQs = orderedQuestions.filter(
          (entry) =>
            entry.q.maOMaTran === cellCode ||
            (entry.q.maOMaTran?.startsWith(taoMaOMaTran(row.maChuDe, mucDo)) &&
              entry.q.dang === dang),
        );

        const viTriCauHoi =
          matchingQs.length > 0
            ? matchingQs.map((m) => `Câu ${m.thuTu}`).join(', ')
            : `(${count} câu chưa sinh)`;
        const nguonList = Array.from(
          new Set(
            matchingQs
              .map((m) => m.q.nguonTaiLieu?.trim())
              .filter((v): v is string => Boolean(v)),
          ),
        );
        const nguonTaiLieu =
          nguonList.join('; ') || cd?.nguonThamChieu || 'Theo tài liệu đã nạp';
        const ngoaiTaiLieu = matchingQs.some((m) => Boolean(m.q.ngoaiTaiLieu));

        result.push({
          thuTu: rowIndex++,
          maOMaTran: cellCode,
          maChuDe: row.maChuDe,
          tenChuDe: row.tenChuDe,
          yeuCauCanDat: cd?.yeuCauCanDat || '',
          mucDo,
          dang,
          soCau: count,
          viTriCauHoi,
          diemToiDa: Math.round(count * perQPoints[dang] * 1000) / 1000,
          nguonTaiLieu,
          ngoaiTaiLieu,
        });
      }
    }
  }

  return result;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates a full Word-compatible HTML document (.doc) containing all 4 artifacts
 * for Step 7: Đề thi, Đáp án, Ma trận, và Bảng đặc tả điền sẵn (no LaTeX output here).
 */
export function taoTaiLieuWordHoanChinh(params: {
  tieuDe: string;
  mon: string;
  lop: string;
  chuDeList: ChuDeTaiLieu[];
  rows: DongMaTran[];
  soMucDo: SoLuongMucDo;
  phanCauTruc: Record<DangCauHoi, PhanCauTrucDe>;
  kiemTra: KetQuaKiemTraMaTran;
  bangDacTa: DongBangDacTa[];
  questions: CauHoi[];
}): string {
  const {
    tieuDe,
    mon,
    lop,
    rows,
    soMucDo,
    phanCauTruc,
    kiemTra,
    bangDacTa,
    questions,
  } = params;
  const activeLevels = layDanhSachMucDoTheoSoLuong(soMucDo);

  const orderedByPart = DANH_SACH_DANG_CAU_HO.map((dang) => ({
    dang,
    items: questions.filter((q) => q.dang === dang),
  })).filter((g) => g.items.length > 0);

  let qNum = 1;
  const examHtml = orderedByPart
    .map((group) => {
      const part = phanCauTruc[group.dang];
      const partHtml = group.items
        .map((q) => {
          const cur = qNum++;
          const optHtml =
            q.dang === 'nhieu_lua_chon'
              ? `<p style="margin:4px 0 8px 16px;">${q.phuongAn
                  .map((o, idx) => `<strong>${['A', 'B', 'C', 'D'][idx]}.</strong> ${escapeHtml(o)}`)
                  .join('&nbsp;&nbsp;&nbsp;&nbsp;')}</p>`
              : q.dang === 'dung_sai'
                ? `<div style="margin:4px 0 8px 16px;">${q.phuongAn
                    .map((o) => `<div>${escapeHtml(o)}</div>`)
                    .join('')}</div>`
                : '';
          return `<div style="margin-bottom:10px;">
            <p><strong>Câu ${cur}</strong> <em>(${escapeHtml(q.mucDo)}${q.maOMaTran ? ` · ${escapeHtml(q.maOMaTran)}` : ''})</em>: ${escapeHtml(q.noiDung)}</p>
            ${optHtml}
          </div>`;
        })
        .join('');
      return `<h3>${escapeHtml(NHAN_DANG_CAU_HO[group.dang])} (${part?.diemPhan || 0} điểm)</h3>${partHtml}`;
    })
    .join('');

  let aNum = 1;
  const answerRowsHtml = orderedByPart
    .flatMap((group) =>
      group.items.map((q) => {
        const cur = aNum++;
        return `<tr>
          <td>Câu ${cur}</td>
          <td>${escapeHtml(NHAN_DANG_CAU_HO[q.dang])}</td>
          <td>${escapeHtml(q.maOMaTran || '—')}</td>
          <td><strong>${escapeHtml(q.dapAn)}</strong></td>
          <td>${escapeHtml(q.loiGiai)}</td>
        </tr>`;
      }),
    )
    .join('');

  const matrixRowsHtml = rows
    .map((r) => {
      const cells = activeLevels
        .map((lv) => {
          const c = r.oTheoMucDo[lv];
          const sum = DANH_SACH_DANG_CAU_HO.reduce((s, d) => s + (c?.[d] || 0), 0);
          const detail = DANH_SACH_DANG_CAU_HO.filter((d) => (c?.[d] || 0) > 0)
            .map((d) => `${c[d]} ${MA_DANG_NGAN[d]}`)
            .join(', ');
          return `<td>${sum > 0 ? escapeHtml(detail) : '0'}</td>`;
        })
        .join('');
      return `<tr><td>${escapeHtml(r.maChuDe)}</td><td>${escapeHtml(r.tenChuDe)}</td>${cells}</tr>`;
    })
    .join('');

  const specRowsHtml = bangDacTa
    .map(
      (d) => `<tr>
        <td>${d.thuTu}</td>
        <td>${escapeHtml(d.maOMaTran)}</td>
        <td>${escapeHtml(d.tenChuDe)}</td>
        <td>${escapeHtml(d.yeuCauCanDat)}</td>
        <td>${escapeHtml(d.mucDo)}</td>
        <td>${escapeHtml(NHAN_DANG_CAU_HO[d.dang])}</td>
        <td>${escapeHtml(d.viTriCauHoi)}</td>
        <td>${d.diemToiDa}</td>
        <td>${escapeHtml(d.nguonTaiLieu)}${d.ngoaiTaiLieu ? ' [Ngoài tài liệu]' : ''}</td>
      </tr>`,
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<title>${escapeHtml(tieuDe)}</title>
<style>
  body { font-family: "Times New Roman", serif; line-height: 1.5; color: #111; margin: 24px; }
  h1, h2, h3 { font-family: Arial, sans-serif; }
  table { width: 100%; border-collapse: collapse; margin: 12px 0 20px; font-size: 13px; }
  th, td { border: 1px solid #444; padding: 6px 8px; vertical-align: top; text-align: left; }
  th { background: #f1f5f9; }
</style>
</head>
<body>
  <h1>${escapeHtml(tieuDe)}</h1>
  <p><strong>Môn:</strong> ${escapeHtml(mon)} · <strong>Khối:</strong> ${escapeHtml(lop)} · <strong>Tổng câu:</strong> ${kiemTra.tongCauMaTran} · <strong>Tổng điểm:</strong> ${kiemTra.tongDiemCauTruc}</p>
  <hr />
  <h2>I. ĐỀ KIỂM TRA</h2>
  ${examHtml}
  <hr />
  <h2>II. ĐÁP ÁN &amp; LỜI GIẢI CHI TIẾT</h2>
  <table>
    <thead><tr><th>Câu</th><th>Dạng</th><th>Mã ô</th><th>Đáp án</th><th>Lời giải</th></tr></thead>
    <tbody>${answerRowsHtml}</tbody>
  </table>
  <h2>III. MA TRẬN ĐỀ KIỂM TRA</h2>
  <table>
    <thead><tr><th>Mã CĐ</th><th>Chủ đề</th>${activeLevels.map((lv) => `<th>${escapeHtml(lv)}</th>`).join('')}</tr></thead>
    <tbody>${matrixRowsHtml}</tbody>
  </table>
  <p>Tỉ lệ mức độ: ${kiemTra.theoMucDo.map((m) => `${m.mucDo}: ${m.phanTramCau}% (${m.phanTramDiem}% điểm)`).join(' · ')}</p>
  <h2>IV. BẢNG ĐẶC TẢ ĐỀ KIỂM TRA</h2>
  <table>
    <thead><tr><th>TT</th><th>Mã ô</th><th>Chủ đề</th><th>Yêu cầu cần đạt</th><th>Mức độ</th><th>Dạng</th><th>Câu hỏi</th><th>Điểm</th><th>Nguồn tài liệu</th></tr></thead>
    <tbody>${specRowsHtml}</tbody>
  </table>
</body>
</html>`;
}

export function taiXuongTaiLieuWord(htmlContent: string, tenFile = 'bo-de-ma-tran.doc'): void {
  const blob = new Blob(['\ufeff', htmlContent], {
    type: 'application/msword;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = tenFile;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function xuatBangDacTaCSV(bangDacTa: DongBangDacTa[]): string {
  const header = [
    'TT',
    'Mã ô ma trận',
    'Mã chủ đề',
    'Tên chủ đề',
    'Yêu cầu cần đạt',
    'Mức độ',
    'Dạng câu hỏi',
    'Số câu',
    'Vị trí câu',
    'Điểm tối đa',
    'Nguồn tài liệu',
    'Phạm vi',
  ];
  const esc = (v: string | number) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [
    header.map(esc).join(','),
    ...bangDacTa.map((d) =>
      [
        d.thuTu,
        d.maOMaTran,
        d.maChuDe,
        d.tenChuDe,
        d.yeuCauCanDat,
        d.mucDo,
        NHAN_DANG_CAU_HO[d.dang],
        d.soCau,
        d.viTriCauHoi,
        d.diemToiDa,
        d.nguonTaiLieu,
        d.ngoaiTaiLieu ? 'Ngoài tài liệu' : 'Bám tài liệu',
      ]
        .map(esc)
        .join(','),
    ),
  ];
  return `\ufeff${lines.join('\n')}`;
}
