import type {
  ChuDeTaiLieu,
  DangCauHoi,
  DongMaTran,
  MucDo,
  PhanCauTrucDe,
  SoLuongMucDo,
} from '../types/exam.ts';

// Phân bổ số câu hỏi vào ma trận: chủ đề x mức độ x dạng câu.
// Chạy bằng code, không phụ thuộc AI. Tổng theo từng dạng câu luôn bằng đúng số câu của cấu trúc.
export const TYPES = ['NL', 'DS', 'TLN', 'TL'] as const;
export type MatrixTypeKey = (typeof TYPES)[number];

export interface StructurePartAllocation {
  n: number;
  points: number;
}

export type MatrixStructure = Record<MatrixTypeKey, StructurePartAllocation>;

export type LevelWeightsMap = Record<MatrixTypeKey, number[]>;

export interface TopicAllocationInput {
  id: string;
  weight?: number | null;
}

export interface MatrixTotals {
  byType: Record<MatrixTypeKey, number>;
  byLevel: number[];
  byTopic: Record<string, number>;
  pointByLevel: number[];
  points: number;
}

export interface MatrixAllocationResult {
  cells: Record<string, Record<MatrixTypeKey, number[]>>;
  totals: MatrixTotals;
}

// Tỉ lệ mức độ mặc định theo từng dạng câu (người dùng chỉnh được). Mỗi hàng tổng = 1.
export const DEFAULT_LEVEL_WEIGHTS: Record<SoLuongMucDo, LevelWeightsMap> = {
  3: {
    // NB, TH, VD
    NL: [0.4, 0.35, 0.25],
    DS: [0.2, 0.4, 0.4],
    TLN: [0.1, 0.4, 0.5],
    TL: [0.0, 0.4, 0.6],
  },
  4: {
    // NB, TH, VD, VDC
    NL: [0.35, 0.35, 0.2, 0.1],
    DS: [0.15, 0.35, 0.35, 0.15],
    TLN: [0.1, 0.3, 0.4, 0.2],
    TL: [0.0, 0.2, 0.45, 0.35],
  },
};

// Tỉ lệ ĐIỂM mục tiêu theo mức độ (người dùng chỉnh được). Tổng = 1.
export const DEFAULT_LEVEL_TARGETS: Record<SoLuongMucDo, number[]> = {
  3: [0.4, 0.3, 0.3],
  4: [0.4, 0.3, 0.2, 0.1],
};

// Điều chỉnh tỉ lệ mức độ của từng dạng câu để tổng ĐIỂM theo mức độ sát tỉ lệ mục tiêu
// (iterative proportional fitting). Ô có trọng số 0 luôn giữ 0.
export function fitLevelWeights(
  structure: MatrixStructure,
  levels: SoLuongMucDo,
  targets: number[],
  seeds: LevelWeightsMap,
): LevelWeightsMap {
  const rows = TYPES.filter(
    (k) => (structure[k]?.n || 0) > 0 && (structure[k]?.points || 0) > 0,
  );
  const total = rows.reduce((s, k) => s + structure[k].points, 0);
  const m = {} as Record<MatrixTypeKey, number[]>;
  rows.forEach((k) => {
    m[k] = seeds[k].map((x) => x * structure[k].points);
  });
  for (let it = 0; it < 300; it++) {
    // khớp cột (mức độ)
    for (let j = 0; j < levels; j++) {
      const col = rows.reduce((s, k) => s + m[k][j], 0);
      if (col > 0) {
        rows.forEach((k) => {
          m[k][j] *= (targets[j] * total) / col;
        });
      }
    }
    // khớp hàng (dạng câu)
    rows.forEach((k) => {
      const r = m[k].reduce((a, b) => a + b, 0);
      if (r > 0) {
        m[k] = m[k].map((x) => (x * structure[k].points) / r);
      }
    });
  }
  const out = {} as LevelWeightsMap;
  TYPES.forEach((k) => {
    out[k] =
      rows.includes(k) && m[k].some((x) => x > 0) ? m[k] : seeds[k];
  });
  return out;
}

// Chia n phần nguyên theo trọng số w (phương pháp phần dư lớn nhất). Tổng kết quả = n đúng.
// Hòa phần dư thì ưu tiên trọng số lớn hơn, rồi chỉ số nhỏ hơn.
export function largestRemainder(n: number, w: number[]): number[] {
  const sum = w.reduce((a, b) => a + b, 0);
  if (n === 0) return w.map(() => 0);
  if (!(sum > 0)) throw new Error('Tổng trọng số bằng 0');
  const exact = w.map((x) => (n * x) / sum);
  const base = exact.map(Math.floor);
  let left = n - base.reduce((a, b) => a + b, 0);
  const order = exact
    .map((v, i) => ({ i, r: v - Math.floor(v), w: w[i] }))
    .filter((o) => o.w > 0)
    .sort((a, b) => b.r - a.r || b.w - a.w || a.i - b.i);
  for (let k = 0; left > 0; k++, left--) {
    base[order[k % order.length].i]++;
  }
  return base;
}

/**
 * structure: { NL:{n,points}, DS:{n,points}, TLN:{n,points}, TL:{n,points} }
 * topics: [{ id, weight }]  weight >= 0 (mặc định 1; 0 = không ra câu)
 * levels: 3 hoặc 4
 * levelWeights: tùy chọn, cùng dạng DEFAULT_LEVEL_WEIGHTS[levels]
 * return: { cells: { [topicId]: { [typeKey]: number[] theo mức độ } }, totals }
 */
export function allocateMatrix(
  structure: MatrixStructure,
  topics: TopicAllocationInput[],
  levels: SoLuongMucDo,
  levelWeights?: LevelWeightsMap,
  levelTargets?: number[],
): MatrixAllocationResult {
  const seeds = levelWeights || DEFAULT_LEVEL_WEIGHTS[levels];
  if (!seeds) throw new Error('levels phải là 3 hoặc 4');
  const lw = fitLevelWeights(
    structure,
    levels,
    levelTargets || DEFAULT_LEVEL_TARGETS[levels],
    seeds,
  );
  // trọng số 0 = không ra câu ở chủ đề đó; nếu mọi chủ đề đều 0 thì chia đều
  let tw = topics.map((t) => (t.weight == null ? 1 : Math.max(t.weight, 0)));
  if (!tw.some((x) => x > 0)) tw = topics.map(() => 1);
  const totalQ = TYPES.reduce((s, t) => s + (structure[t]?.n || 0), 0);

  // Hạn mức câu cho từng chủ đề trên toàn đề (số thực).
  const wsum = tw.reduce((a, b) => a + b, 0);
  const quota = wsum > 0 ? tw.map((w) => (totalQ * w) / wsum) : topics.map(() => 0);
  const used = topics.map(() => 0);

  const cells: Record<string, Record<MatrixTypeKey, number[]>> = {};
  topics.forEach((t) => {
    cells[t.id] = {} as Record<MatrixTypeKey, number[]>;
    TYPES.forEach((k) => {
      cells[t.id][k] = new Array<number>(levels).fill(0);
    });
  });

  if (topics.length > 0) {
    // Dạng ít câu xử lý trước để các chủ đề lớn được chia đều các dạng khó.
    const typeOrder = TYPES.filter((t) => (structure[t]?.n || 0) > 0).sort(
      (a, b) => structure[a].n - structure[b].n,
    );

    for (const type of typeOrder) {
      const n = structure[type].n;
      // 1) số câu của dạng này cho từng chủ đề, theo hạn mức còn lại
      const residual = topics.map((_, i) => Math.max(quota[i] - used[i], 0));
      const w = residual.some((x) => x > 0) ? residual : tw;
      const perTopic = largestRemainder(n, w);
      perTopic.forEach((c, i) => {
        used[i] += c;
      });

      // 2) số câu của dạng này cho từng mức độ
      const perLevel = largestRemainder(n, lw[type]);

      // 3) rải mức độ cho từng chủ đề: xếp các "thẻ mức độ" xen kẽ rồi chia lần lượt
      const left = perLevel.slice();
      const tokens: number[] = [];
      while (tokens.length < n) {
        for (let j = levels - 1; j >= 0; j--) {
          // luân phiên từ mức cao xuống thấp
          if (left[j] > 0) {
            tokens.push(j);
            left[j]--;
          }
        }
      }
      let p = 0;
      perTopic.forEach((c, i) => {
        for (let k = 0; k < c; k++) {
          cells[topics[i].id][type][tokens[p++]]++;
        }
      });
    }
  }

  // Tổng hợp để hiển thị và kiểm tra
  const byType: Record<MatrixTypeKey, number> = { NL: 0, DS: 0, TLN: 0, TL: 0 };
  const byLevel = new Array<number>(levels).fill(0);
  const byTopic: Record<string, number> = {};
  const pointByLevel = new Array<number>(levels).fill(0);
  for (const t of topics) {
    byTopic[t.id] = 0;
    for (const k of TYPES) {
      cells[t.id][k].forEach((c, j) => {
        byType[k] = (byType[k] || 0) + c;
        byLevel[j] += c;
        byTopic[t.id] += c;
        if (structure[k]?.n) {
          pointByLevel[j] += c * (structure[k].points / structure[k].n);
        }
      });
    }
  }
  return {
    cells,
    totals: {
      byType,
      byLevel,
      byTopic,
      pointByLevel,
      points: TYPES.reduce((s, k) => s + (structure[k]?.points || 0), 0),
    },
  };
}

// Kiểm tra bắt buộc trước khi cho bấm "Tạo đề": trả về danh sách lỗi (rỗng = hợp lệ)
export function validateMatrix(
  structure: MatrixStructure,
  matrix: MatrixAllocationResult,
): string[] {
  const errs: string[] = [];
  for (const k of TYPES) {
    const want = structure[k]?.n || 0;
    const got = matrix.totals.byType[k] || 0;
    if (got !== want) {
      errs.push(`${k}: ma trận có ${got} câu, cấu trúc yêu cầu ${want}`);
    }
  }
  const pts = TYPES.reduce((s, k) => s + (structure[k]?.points || 0), 0);
  if (Math.abs(pts - 10) > 1e-9) {
    errs.push(`Tổng điểm cấu trúc là ${pts}, phải bằng 10`);
  }
  return errs;
}

// ==================== BRIDGE HELPERS FOR UI STATE ====================

export const TYPE_TO_DANG: Record<MatrixTypeKey, DangCauHoi> = {
  NL: 'nhieu_lua_chon',
  DS: 'dung_sai',
  TLN: 'tra_loi_ngan',
  TL: 'tu_luan',
};

export const DANG_TO_TYPE: Record<DangCauHoi, MatrixTypeKey> = {
  nhieu_lua_chon: 'NL',
  dung_sai: 'DS',
  tra_loi_ngan: 'TLN',
  tu_luan: 'TL',
};

const LEVEL_NAMES_4: MucDo[] = [
  'Nhận biết',
  'Thông hiểu',
  'Vận dụng',
  'Vận dụng cao',
];

export function phanCauTrucToStructure(
  phan: Record<DangCauHoi, PhanCauTrucDe>,
): MatrixStructure {
  return {
    NL: {
      n: Math.max(0, Math.floor(Number(phan.nhieu_lua_chon?.soCau || 0))),
      points: Math.max(0, Number(phan.nhieu_lua_chon?.diemPhan || 0)),
    },
    DS: {
      n: Math.max(0, Math.floor(Number(phan.dung_sai?.soCau || 0))),
      points: Math.max(0, Number(phan.dung_sai?.diemPhan || 0)),
    },
    TLN: {
      n: Math.max(0, Math.floor(Number(phan.tra_loi_ngan?.soCau || 0))),
      points: Math.max(0, Number(phan.tra_loi_ngan?.diemPhan || 0)),
    },
    TL: {
      n: Math.max(0, Math.floor(Number(phan.tu_luan?.soCau || 0))),
      points: Math.max(0, Number(phan.tu_luan?.diemPhan || 0)),
    },
  };
}

export function matrixResultToDongMaTran(
  topics: ChuDeTaiLieu[],
  result: MatrixAllocationResult,
  levels: SoLuongMucDo,
): DongMaTran[] {
  return topics.map((t) => {
    const topicCells = result.cells[t.id];
    const makeEmptyCell = () => ({
      nhieu_lua_chon: 0,
      dung_sai: 0,
      tra_loi_ngan: 0,
      tu_luan: 0,
    });
    const oTheoMucDo: DongMaTran['oTheoMucDo'] = {
      'Nhận biết': makeEmptyCell(),
      'Thông hiểu': makeEmptyCell(),
      'Vận dụng': makeEmptyCell(),
      'Vận dụng cao': makeEmptyCell(),
    };
    for (let j = 0; j < levels; j++) {
      const lv = LEVEL_NAMES_4[j];
      for (const k of TYPES) {
        const dang = TYPE_TO_DANG[k];
        oTheoMucDo[lv][dang] = Math.max(
          0,
          Math.floor(Number(topicCells?.[k]?.[j] || 0)),
        );
      }
    }
    return {
      chuDeId: t.id,
      maChuDe: t.maChuDe,
      tenChuDe: t.tenChuDe,
      oTheoMucDo,
    };
  });
}

export function dongMaTranToMatrixResult(
  rows: DongMaTran[],
  structure: MatrixStructure,
  levels: SoLuongMucDo,
): MatrixAllocationResult {
  const cells: Record<string, Record<MatrixTypeKey, number[]>> = {};
  const byType: Record<MatrixTypeKey, number> = { NL: 0, DS: 0, TLN: 0, TL: 0 };
  const byLevel = new Array<number>(levels).fill(0);
  const byTopic: Record<string, number> = {};
  const pointByLevel = new Array<number>(levels).fill(0);

  for (const row of rows) {
    cells[row.chuDeId] = {
      NL: new Array<number>(levels).fill(0),
      DS: new Array<number>(levels).fill(0),
      TLN: new Array<number>(levels).fill(0),
      TL: new Array<number>(levels).fill(0),
    };
    byTopic[row.chuDeId] = 0;

    for (let j = 0; j < levels; j++) {
      const lv = LEVEL_NAMES_4[j];
      const cell = row.oTheoMucDo[lv];
      if (!cell) continue;
      for (const k of TYPES) {
        const dang = TYPE_TO_DANG[k];
        const count = Math.max(0, Math.floor(Number(cell[dang] || 0)));
        cells[row.chuDeId][k][j] = count;
        byType[k] += count;
        byLevel[j] += count;
        byTopic[row.chuDeId] += count;
        if (structure[k]?.n > 0) {
          pointByLevel[j] += count * (structure[k].points / structure[k].n);
        }
      }
    }
  }

  return {
    cells,
    totals: {
      byType,
      byLevel,
      byTopic,
      pointByLevel,
      points: TYPES.reduce((s, k) => s + (structure[k]?.points || 0), 0),
    },
  };
}
