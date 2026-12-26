import {
  hopNhatVaKiemTraThongSo,
  taoThongSoMacDinh,
  timMauHinhTheoMa,
} from '../data/diagramBank.ts';
import {
  coChuoiNhacDenHinh,
  coTiengVietCoDau,
  kiemTraTinhDongNhatSoLieu,
} from '../data/physicsFigureBank.ts';
import {
  CUSTOM_TIKZ_CODE,
  type CauHinhTaoDe,
  type CauHoi,
  type CauHoiFigure,
  type DangCauHoi,
  type HinhCauHoi,
  type MauHinh,
  type MucDo,
  type ThongSoGiaTri,
  type ViTriHinh,
} from '../types/exam.ts';
import { chuanHoaTexPackages, lamSachMaTikZ } from './tikzHelpers.ts';
import { findLessonById } from './curriculumCatalog.ts';
import {
  validateTemplate,
  type ParametricTemplate,
  type ParamSpec,
} from './paramVariants.ts';
import { chuanHoaSaiLam } from './misconceptions.ts';

export const NHAN_DANG_CAU_HO: Record<DangCauHoi, string> = {
  nhieu_lua_chon: 'Nhiều lựa chọn',
  dung_sai: 'Đúng / Sai',
  tra_loi_ngan: 'Trả lời ngắn',
  tu_luan: 'Tự luận',
};

export const DANH_SACH_DANG_CAU_HO: DangCauHoi[] = [
  'nhieu_lua_chon',
  'dung_sai',
  'tra_loi_ngan',
  'tu_luan',
];

export const DANH_SACH_MUC_DO: MucDo[] = [
  'Nhận biết',
  'Thông hiểu',
  'Vận dụng',
  'Vận dụng cao',
];

export interface MauCongThucNhanh {
  id: string;
  nhan: string;
  viDu: string;
  chen: string;
  nhom: 'chung' | 'toan' | 'hoa';
}

export const CONG_THUC_NHANH: MauCongThucNhanh[] = [
  { id: 'phan_so', nhan: 'Phân số', viDu: 'a/b', chen: '$\\frac{a}{b}$', nhom: 'chung' },
  { id: 'so_mu', nhan: 'Số mũ', viDu: 'x²', chen: '$x^{2}$', nhom: 'chung' },
  { id: 'chi_so', nhan: 'Chỉ số dưới', viDu: 'x₁', chen: '$x_{1}$', nhom: 'chung' },
  { id: 'can_bac_2', nhan: 'Căn bậc 2', viDu: '√x', chen: '$\\sqrt{x}$', nhom: 'toan' },
  { id: 'tich_phan', nhan: 'Tích phân', viDu: '∫f(x)dx', chen: '$\\int_{a}^{b} f(x)\\,dx$', nhom: 'toan' },
  { id: 'vector', nhan: 'Vectơ', viDu: '→AB', chen: '$\\vec{AB}$', nhom: 'toan' },
  { id: 'goc_do', nhan: 'Độ / Góc', viDu: '30°', chen: '$30^\\circ$', nhom: 'chung' },
  { id: 'cong_thuc_hoa', nhan: 'Chất hóa học', viDu: 'H₂SO₄', chen: '$\\ce{H2SO4}$', nhom: 'hoa' },
  { id: 'pt_hoa_hoc', nhan: 'PT Hóa học', viDu: 'A + B → C', chen: '$\\ce{Fe + 2HCl -> FeCl2 + H2 ^}$', nhom: 'hoa' },
  { id: 'thuan_nghich', nhan: 'Thuận nghịch', viDu: 'A ⇌ B', chen: '$\\ce{N2 + 3H2 <=> 2NH3}$', nhom: 'hoa' },
];

const WIDE_TEMPLATES = new Set([
  'vt_graph',
  'two_vehicles',
  'TOAN_BANG_BIEN_THIEN_BAC_3',
  'LI_MACH_RLC_NOI_TIEP',
  'HOA_CHUOI_PHAN_UNG',
]);

export function chuanHoaViTriHinh(raw: unknown, maMau?: string): ViTriHinh {
  if (raw === 'right' || raw === 'below') return raw;
  if (maMau && WIDE_TEMPLATES.has(maMau)) return 'below';
  return 'right';
}

export function taoFigureTuHinh(hinh: HinhCauHoi | null | undefined): CauHoiFigure | null {
  if (!hinh) return null;
  const placement = chuanHoaViTriHinh(hinh.placement, hinh.maMau);
  if (hinh.maMau === CUSTOM_TIKZ_CODE) {
    return {
      template_id: CUSTOM_TIKZ_CODE,
      params: {
        tikz: hinh.maTikZTuViet || '',
        texPackages: hinh.texPackages || '',
        moTaHinh: hinh.moTaHinh || '',
      },
      placement,
    };
  }
  return {
    template_id: hinh.maMau,
    params: { ...hinh.thongSo },
    placement,
  };
}

export function dongBoHinhVaFigure(cauHoi: CauHoi): CauHoi {
  const hinh = cauHoi.hinh
    ? {
        ...cauHoi.hinh,
        placement: chuanHoaViTriHinh(
          cauHoi.hinh.placement ?? cauHoi.figure?.placement,
          cauHoi.hinh.maMau,
        ),
        thongSo: { ...cauHoi.hinh.thongSo },
      }
    : null;
  return {
    ...cauHoi,
    hinh,
    figure: taoFigureTuHinh(hinh),
  };
}

export function tongSoCauHoi(soCauTheoDang: Record<DangCauHoi, number>): number {
  return DANH_SACH_DANG_CAU_HO.reduce(
    (sum, dang) => sum + Math.max(0, Math.floor(soCauTheoDang[dang] || 0)),
    0,
  );
}

export function kiemTraCauHinhTaoDe(config: CauHinhTaoDe): {
  hopLe: boolean;
  loi?: string;
} {
  const hasSelectedLessons =
    Array.isArray(config.selectedLessonIds) && config.selectedLessonIds.length > 0;
  const hasCustomTopic = Boolean(config.chuDe && config.chuDe.trim().length >= 2);
  if (!hasSelectedLessons && !hasCustomTopic) {
    return {
      hopLe: false,
      loi:
        config.mon === 'Vật lí' && ['Lớp 10', 'Lớp 11', 'Lớp 12'].includes(config.lop)
          ? 'Vui lòng chọn ít nhất 1 bài trong danh mục SGK hoặc nhập chủ đề bổ sung.'
          : 'Vui lòng nhập hoặc chọn chủ đề kiến thức (ít nhất 2 ký tự).',
    };
  }
  const tong = tongSoCauHoi(config.soCauTheoDang);
  if (tong <= 0) {
    return { hopLe: false, loi: 'Tổng số câu hỏi của 4 dạng phải lớn hơn 0.' };
  }
  if (tong > 25) {
    return { hopLe: false, loi: 'Mỗi lần tạo tối đa 25 câu hỏi để đảm bảo chất lượng lời giải.' };
  }
  if (!config.mucDoDuocChon || config.mucDoDuocChon.length === 0) {
    return { hopLe: false, loi: 'Vui lòng chọn ít nhất 1 mức độ nhận thức.' };
  }
  return { hopLe: true };
}

function chuanHoaDang(raw: unknown): DangCauHoi {
  const s = String(raw || '').toLowerCase().trim();
  if (s === 'nhieu_lua_chon' || s.includes('nhiều') || s.includes('trắc nghiệm')) return 'nhieu_lua_chon';
  if (s === 'dung_sai' || s.includes('đúng')) return 'dung_sai';
  if (s === 'tra_loi_ngan' || s.includes('ngắn')) return 'tra_loi_ngan';
  if (s === 'tu_luan' || s.includes('tự luận')) return 'tu_luan';
  return 'nhieu_lua_chon';
}

function chuanHoaMucDo(raw: unknown): MucDo {
  const s = String(raw || '').toLowerCase().trim();
  if (s.includes('vận dụng cao')) return 'Vận dụng cao';
  if (s.includes('vận dụng')) return 'Vận dụng';
  if (s.includes('thông hiểu')) return 'Thông hiểu';
  return 'Nhận biết';
}

function extractRawParams(
  obj: Record<string, unknown>,
  rawFigureObj?: Record<string, unknown> | null,
): Record<string, unknown> {
  if (typeof obj.thongSoJson === 'string' && obj.thongSoJson.trim()) {
    try {
      const parsed = JSON.parse(obj.thongSoJson);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // fall through
    }
  }
  if (obj.thongSo && typeof obj.thongSo === 'object' && !Array.isArray(obj.thongSo)) {
    return obj.thongSo as Record<string, unknown>;
  }
  if (
    rawFigureObj &&
    typeof rawFigureObj.paramsJson === 'string' &&
    rawFigureObj.paramsJson.trim()
  ) {
    try {
      const parsed = JSON.parse(rawFigureObj.paramsJson);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // fall through
    }
  }
  if (
    rawFigureObj?.params &&
    typeof rawFigureObj.params === 'object' &&
    !Array.isArray(rawFigureObj.params)
  ) {
    return rawFigureObj.params as Record<string, unknown>;
  }
  return {};
}

export function chuanHoaHinh(
  rawHinh: unknown,
  extraTemplates: MauHinh[] = [],
  rawFigure?: unknown,
): HinhCauHoi | null {
  const figObj =
    rawFigure && typeof rawFigure === 'object' && !Array.isArray(rawFigure)
      ? (rawFigure as Record<string, unknown>)
      : null;
  const hinhObj =
    rawHinh && typeof rawHinh === 'object' && !Array.isArray(rawHinh)
      ? (rawHinh as Record<string, unknown>)
      : null;

  const obj = hinhObj ?? (figObj ? { maMau: figObj.template_id, placement: figObj.placement } : null);
  if (!obj) return null;

  const rawCode =
    typeof obj.maMau === 'string'
      ? obj.maMau.trim()
      : typeof figObj?.template_id === 'string'
        ? figObj.template_id.trim()
        : '';

  if (!rawCode || rawCode.toUpperCase() === 'NONE' || rawCode.toUpperCase() === 'NULL') {
    return null;
  }

  const rawPlacement = obj.placement ?? figObj?.placement;

  if (rawCode.toUpperCase() === CUSTOM_TIKZ_CODE) {
    const rawTikz =
      typeof obj.maTikZTuViet === 'string'
        ? obj.maTikZTuViet
        : typeof figObj?.params === 'object' &&
            figObj.params &&
            typeof (figObj.params as Record<string, unknown>).tikz === 'string'
          ? String((figObj.params as Record<string, unknown>).tikz)
          : '';
    const maTikZTuViet = lamSachMaTikZ(rawTikz);
    if (!maTikZTuViet) return null;
    const texPackages = chuanHoaTexPackages(obj.texPackages);
    const moTaHinh =
      typeof obj.moTaHinh === 'string' && obj.moTaHinh.trim()
        ? obj.moTaHinh.trim()
        : 'Hình TikZ AI tự viết';
    return {
      maMau: CUSTOM_TIKZ_CODE,
      thongSo: {},
      placement: chuanHoaViTriHinh(rawPlacement, CUSTOM_TIKZ_CODE),
      maTikZTuViet,
      texPackages,
      canDuyet: typeof obj.canDuyet === 'boolean' ? obj.canDuyet : true,
      moTaHinh,
    };
  }

  const mau = timMauHinhTheoMa(rawCode, extraTemplates);
  if (!mau) return null;

  const rawParams = extractRawParams(obj, figObj);
  const placement = chuanHoaViTriHinh(rawPlacement, mau.ma);
  const checked = hopNhatVaKiemTraThongSo(mau.ma, rawParams, extraTemplates);
  if (checked.ketQua.hopLe) {
    return {
      maMau: mau.ma,
      thongSo: checked.thongSo,
      placement,
    };
  }
  return {
    maMau: mau.ma,
    thongSo: taoThongSoMacDinh(mau),
    placement,
  };
}

export interface LoiKiemTraCauHoiHinh {
  index: number;
  lyDo: string;
}

/**
 * Validates raw AI output items strictly (without silently falling back to defaults)
 * so server-side auto-repair can ask Gemini to fix invalid parameters, missing
 * mandatory figures, number mismatches, or Vietnamese diacritics in custom TikZ.
 */
export function kiemTraDanhSachCauHoiSauSinh(
  rawList: unknown,
  extraTemplates: MauHinh[] = [],
  tuDongGanHinh = true,
): LoiKiemTraCauHoiHinh[] {
  if (!Array.isArray(rawList)) return [];
  const errors: LoiKiemTraCauHoiHinh[] = [];

  rawList.forEach((item, index) => {
    const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const noiDung = typeof obj.noiDung === 'string' ? obj.noiDung.trim() : '';
    const figObj =
      obj.figure && typeof obj.figure === 'object' && !Array.isArray(obj.figure)
        ? (obj.figure as Record<string, unknown>)
        : null;
    const hinhObj =
      obj.hinh && typeof obj.hinh === 'object' && !Array.isArray(obj.hinh)
        ? (obj.hinh as Record<string, unknown>)
        : null;

    const rawCode =
      (typeof hinhObj?.maMau === 'string' ? hinhObj.maMau.trim() : '') ||
      (typeof figObj?.template_id === 'string' ? figObj.template_id.trim() : '') ||
      'NONE';

    const hasFigure = Boolean(
      rawCode &&
        rawCode.toUpperCase() !== 'NONE' &&
        rawCode.toUpperCase() !== 'NULL',
    );

    if (coChuoiNhacDenHinh(noiDung) && !hasFigure) {
      errors.push({
        index,
        lyDo: 'Đề bài có nhắc đến hình vẽ/đồ thị/sơ đồ/mạch điện/bảng biến thiên nhưng chưa có figure hợp lệ. Hãy bổ sung mẫu hình hoặc CUSTOM_TIKZ phù hợp, hoặc viết lại đề bài cho tự đủ dữ kiện.',
      });
      return;
    }

    if (!tuDongGanHinh || !hasFigure) return;

    if (rawCode.toUpperCase() === CUSTOM_TIKZ_CODE) {
      const code = lamSachMaTikZ(String(hinhObj?.maTikZTuViet || ''));
      if (!code || (!code.includes('\\begin{') && !code.includes('\\chemfig'))) {
        errors.push({
          index,
          lyDo: 'maMau = CUSTOM_TIKZ nhưng thiếu đoạn mã TikZ/circuitikz/chemfig hợp lệ.',
        });
        return;
      }
      if (coTiengVietCoDau(code)) {
        errors.push({
          index,
          lyDo: 'Mã CUSTOM_TIKZ chứa chữ tiếng Việt có dấu (TikZJax không hỗ trợ). Hãy thay toàn bộ nhãn bằng ký hiệu, số hoặc \\mathrm{...}.',
        });
        return;
      }
      if (/\\tkz(?:DefPoint|DrawSegment|MarkRightAngle|LabelPoint)\b/.test(code)) {
        errors.push({
          index,
          lyDo: 'Mã CUSTOM_TIKZ dùng lệnh tkz-euclide không tương thích TikZJax. Hãy dùng lệnh TikZ thuần (\\coordinate, \\draw, \\fill, \\node).',
        });
        return;
      }
      return;
    }

    const mau = timMauHinhTheoMa(rawCode, extraTemplates);
    if (!mau) {
      errors.push({
        index,
        lyDo: `Mã mẫu hình "${rawCode}" không tồn tại trong kho mẫu hình.`,
      });
      return;
    }

    let rawParams: Record<string, unknown> = {};
    if (typeof hinhObj?.thongSoJson === 'string' && hinhObj.thongSoJson.trim()) {
      try {
        rawParams = JSON.parse(hinhObj.thongSoJson) as Record<string, unknown>;
      } catch {
        errors.push({
          index,
          lyDo: `thongSoJson cho mẫu "${mau.ma}" không phải JSON hợp lệ.`,
        });
        return;
      }
    } else if (
      figObj &&
      typeof figObj.paramsJson === 'string' &&
      figObj.paramsJson.trim()
    ) {
      try {
        rawParams = JSON.parse(figObj.paramsJson) as Record<string, unknown>;
      } catch {
        errors.push({
          index,
          lyDo: `figure.paramsJson cho mẫu "${mau.ma}" không phải JSON hợp lệ.`,
        });
        return;
      }
    } else {
      rawParams = extractRawParams(hinhObj ?? {}, figObj);
    }

    const checked = hopNhatVaKiemTraThongSo(mau.ma, rawParams, extraTemplates);
    if (!checked.ketQua.hopLe) {
      errors.push({
        index,
        lyDo: `Thông số mẫu "${mau.ma}" không hợp lệ: ${checked.ketQua.loi || 'Sai điều kiện mẫu.'}`,
      });
      return;
    }

    const consistencyParams: Record<string, unknown> = { ...checked.thongSo };
    if (mau.ma === 'incline' && consistencyParams.angle_deg === undefined && consistencyParams.angle !== undefined) {
      consistencyParams.angle_deg = Number(String(consistencyParams.angle).replace(',', '.')) || 25;
    }
    if (mau.ma === 'two_vehicles' && consistencyParams.distance_label === undefined && consistencyParams.gap !== undefined) {
      consistencyParams.distance_label = String(consistencyParams.gap);
    }

    const consistency = kiemTraTinhDongNhatSoLieu(noiDung, mau.ma, consistencyParams);
    if (!consistency.hopLe) {
      errors.push({
        index,
        lyDo: consistency.loi || 'Số liệu trong hình chưa khớp số liệu trong đề bài.',
      });
    }
  });

  return errors;
}

export interface KetQuaChuanHoaParamTemplate {
  template?: ParametricTemplate;
  errors?: string[];
  failed: boolean;
}

export function chuanHoaParamTemplate(raw: unknown): KetQuaChuanHoaParamTemplate {
  if (raw == null) return { failed: false };
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed || trimmed === 'null' || trimmed === '{}') {
      return { failed: false };
    }
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return { failed: true, errors: ['Chuỗi JSON của mẫu tham số hóa không hợp lệ'] };
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { failed: false };
  }
  const obj = parsed as Record<string, unknown>;
  const hasAnySignal =
    Boolean(obj.stemTemplate) ||
    Boolean(obj.answerExpr) ||
    (Array.isArray(obj.params) && obj.params.length > 0);
  if (!hasAnySignal) return { failed: false };

  const params: ParamSpec[] = Array.isArray(obj.params)
    ? obj.params
        .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object' && !Array.isArray(p)))
        .map((p) => {
          const spec: ParamSpec = {
            name: String(p.name ?? '').trim(),
            min: Number(p.min),
            max: Number(p.max),
          };
          if (p.step !== undefined && p.step !== null && p.step !== '') {
            spec.step = Number(p.step);
          }
          if (p.decimals !== undefined && p.decimals !== null && p.decimals !== '') {
            spec.decimals = Number(p.decimals);
          }
          return spec;
        })
    : [];

  let figureBinding: Record<string, string | number> | undefined;
  const rawBinding =
    obj.figureBinding && typeof obj.figureBinding === 'object' && !Array.isArray(obj.figureBinding)
      ? obj.figureBinding
      : typeof obj.figureBindingJson === 'string' && obj.figureBindingJson.trim()
        ? (() => {
            try {
              const b = JSON.parse(obj.figureBindingJson);
              return b && typeof b === 'object' && !Array.isArray(b) ? b : null;
            } catch {
              return 'INVALID_JSON';
            }
          })()
        : null;

  if (rawBinding === 'INVALID_JSON') {
    return { failed: true, errors: ['figureBindingJson không phải JSON hợp lệ'] };
  }
  if (rawBinding && typeof rawBinding === 'object') {
    const cleanedBinding: Record<string, string | number> = {};
    for (const [k, v] of Object.entries(rawBinding as Record<string, unknown>)) {
      const key = k.trim();
      if (!key) continue;
      if (typeof v === 'number' && Number.isFinite(v)) {
        cleanedBinding[key] = v;
      } else if (typeof v === 'string') {
        cleanedBinding[key] = v;
      }
    }
    if (Object.keys(cleanedBinding).length > 0) {
      figureBinding = cleanedBinding;
    }
  }

  const candidate: ParametricTemplate = {
    dang: String(obj.dang ?? '').trim() as ParametricTemplate['dang'],
    stemTemplate: typeof obj.stemTemplate === 'string' ? obj.stemTemplate : '',
    params,
    answerExpr: typeof obj.answerExpr === 'string' ? obj.answerExpr : '',
    ...(Array.isArray(obj.constraints)
      ? {
          constraints: obj.constraints
            .map((c) => String(c ?? '').trim())
            .filter(Boolean),
        }
      : {}),
    ...(obj.answerDecimals !== undefined &&
    obj.answerDecimals !== null &&
    obj.answerDecimals !== '' &&
    Number.isFinite(Number(obj.answerDecimals))
      ? { answerDecimals: Number(obj.answerDecimals) }
      : {}),
    ...(typeof obj.unit === 'string' && obj.unit.trim() ? { unit: obj.unit.trim() } : {}),
    ...(Array.isArray(obj.distractors)
      ? {
          distractors: obj.distractors
            .map((d) => String(d ?? '').trim())
            .filter(Boolean),
        }
      : {}),
    ...(typeof obj.optionTemplate === 'string' && obj.optionTemplate.trim()
      ? { optionTemplate: obj.optionTemplate }
      : {}),
    ...(typeof obj.solutionTemplate === 'string' && obj.solutionTemplate.trim()
      ? { solutionTemplate: obj.solutionTemplate }
      : {}),
    ...(figureBinding ? { figureBinding } : {}),
    ...(obj.maxChars !== undefined &&
    obj.maxChars !== null &&
    obj.maxChars !== '' &&
    Number.isFinite(Number(obj.maxChars))
      ? { maxChars: Number(obj.maxChars) }
      : {}),
  };

  const check = validateTemplate(candidate);
  if (check.ok) {
    return { template: candidate, failed: false };
  }
  return { failed: true, errors: check.errors };
}

function docDapAnAI(v: unknown): CauHoi['dapAnAI'] | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const o = v as Record<string, unknown>;
  if (typeof o.giaTri !== 'string' || !o.giaTri.trim()) return undefined;
  const muc = o.mucTinCay === 'cao' || o.mucTinCay === 'thap' ? o.mucTinCay : 'trung_binh';
  return {
    giaTri: o.giaTri.trim(),
    mucTinCay: muc,
    soLuotGiai: o.soLuotGiai === 2 ? 2 : 1,
    khop: typeof o.khop === 'boolean' ? o.khop : null,
    ...(typeof o.ghiChu === 'string' && o.ghiChu.trim() ? { ghiChu: o.ghiChu.trim().slice(0, 400) } : {}),
    duyet: o.duyet === true,
    thoiGian: typeof o.thoiGian === 'string' ? o.thoiGian : '',
  };
}

export function chuanHoaDanhSachCauHoi(
  rawList: unknown,
  extraTemplates: MauHinh[] = [],
): CauHoi[] {
  if (!Array.isArray(rawList)) return [];
  return rawList.map((item, idx) => {
    const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const dang = chuanHoaDang(obj.dang);
    const mucDo = chuanHoaMucDo(obj.mucDo);
    const noiDung = typeof obj.noiDung === 'string' ? obj.noiDung.trim() : '';

    let phuongAn: string[] = Array.isArray(obj.phuongAn)
      ? obj.phuongAn.map((p) => String(p ?? '').trim()).filter((p) => p.length > 0)
      : [];

    if (dang === 'nhieu_lua_chon') {
      while (phuongAn.length < 4) {
        phuongAn.push(`Phương án ${String.fromCharCode(65 + phuongAn.length)}`);
      }
      phuongAn = phuongAn.slice(0, 4);
    } else if (dang === 'dung_sai') {
      while (phuongAn.length < 4) {
        phuongAn.push(`Mệnh đề ${String.fromCharCode(97 + phuongAn.length)}`);
      }
      phuongAn = phuongAn.slice(0, 4);
    } else {
      phuongAn = [];
    }

    const dapAn = typeof obj.dapAn === 'string' ? obj.dapAn.trim() : '';
    const loiGiai = typeof obj.loiGiai === 'string' ? obj.loiGiai.trim() : '';
    const hinh = chuanHoaHinh(obj.hinh, extraTemplates, obj.figure);
    const figure = taoFigureTuHinh(hinh);
    const maOMaTran =
      typeof obj.maOMaTran === 'string' && obj.maOMaTran.trim()
        ? obj.maOMaTran.trim()
        : undefined;
    const rawLessonId =
      typeof obj.lessonId === 'string' && obj.lessonId.trim()
        ? obj.lessonId.trim()
        : undefined;
    const resolvedLesson = rawLessonId ? findLessonById(rawLessonId, 'Vật lí') : null;
    const lessonId = resolvedLesson ? resolvedLesson.id : rawLessonId;
    const lessonTitle =
      resolvedLesson?.displayLabel ||
      (typeof obj.lessonTitle === 'string' && obj.lessonTitle.trim()
        ? obj.lessonTitle.trim()
        : undefined);

    const rawSource =
      (typeof obj.source === 'string' && obj.source.trim() ? obj.source.trim() : '') ||
      (typeof obj.nguonTaiLieu === 'string' && obj.nguonTaiLieu.trim()
        ? obj.nguonTaiLieu.trim()
        : '');
    const isGenericDocRef = /^(?:pdf|tài liệu|ảnh|word)?\s*(?:trang|tr\.|mục|đoạn)?\s*\d*$/i.test(
      rawSource,
    );
    const source =
      resolvedLesson && (!rawSource || isGenericDocRef)
        ? resolvedLesson.sourceLabel
        : rawSource || (resolvedLesson ? resolvedLesson.sourceLabel : undefined);
    const nguonTaiLieu = source;

    const ngoaiTaiLieu =
      typeof obj.ngoaiTaiLieu === 'boolean' ? obj.ngoaiTaiLieu : undefined;
    const ghiChuPhamVi =
      typeof obj.ghiChuPhamVi === 'string' && obj.ghiChuPhamVi.trim()
        ? obj.ghiChuPhamVi.trim()
        : undefined;

    const figureRejected =
      obj.figureRejected &&
      typeof obj.figureRejected === 'object' &&
      !Array.isArray(obj.figureRejected)
        ? (obj.figureRejected as CauHoiFigure)
        : undefined;

    const figureCheck =
      obj.figureCheck &&
      typeof obj.figureCheck === 'object' &&
      !Array.isArray(obj.figureCheck)
        ? (obj.figureCheck as CauHoi['figureCheck'])
        : undefined;

    const figure_note =
      typeof obj.figure_note === 'string' && obj.figure_note.trim()
        ? obj.figure_note.trim()
        : undefined;

    const needsReview =
      typeof obj.needsReview === 'boolean'
        ? obj.needsReview
        : Boolean(hinh?.canDuyet);

    const equations = Array.isArray(obj.equations)
      ? obj.equations.map((s) => String(s ?? '').trim()).filter(Boolean)
      : undefined;

    let roots: Record<string, number> | Array<Record<string, number>> | null | undefined =
      undefined;
    if (Array.isArray(obj.roots)) {
      const parsedRoots: Record<string, number> = {};
      for (const entry of obj.roots) {
        if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
          const rec = entry as Record<string, unknown>;
          if (typeof rec.variable === 'string' && typeof rec.value === 'number' && Number.isFinite(rec.value)) {
            parsedRoots[rec.variable.trim()] = rec.value;
          } else {
            for (const [k, v] of Object.entries(rec)) {
              if (typeof v === 'number' && Number.isFinite(v)) {
                parsedRoots[k.trim()] = v;
              }
            }
          }
        }
      }
      if (Object.keys(parsedRoots).length > 0) roots = parsedRoots;
    } else if (obj.roots && typeof obj.roots === 'object' && !Array.isArray(obj.roots)) {
      const parsedRoots: Record<string, number> = {};
      for (const [k, v] of Object.entries(obj.roots as Record<string, unknown>)) {
        if (typeof v === 'number' && Number.isFinite(v)) {
          parsedRoots[k.trim()] = v;
        }
      }
      if (Object.keys(parsedRoots).length > 0) roots = parsedRoots;
    }

    const finalValue =
      obj.hasNumericValue !== false && typeof obj.finalValue === 'number' && Number.isFinite(obj.finalValue)
        ? obj.finalValue
        : undefined;
    const finalUnit =
      typeof obj.finalUnit === 'string' && obj.finalUnit.trim()
        ? obj.finalUnit.trim()
        : undefined;
    const lamTron = typeof obj.lamTron === 'boolean' ? obj.lamTron : undefined;

    const paramResult = chuanHoaParamTemplate(obj.paramTemplate ?? obj.paramTemplateJson);
    const chuaThamSoHoa =
      !paramResult.template &&
      (paramResult.failed || obj.chuaThamSoHoa === true);
    const paramTemplateErrors = !paramResult.template
      ? paramResult.errors ??
        (Array.isArray(obj.paramTemplateErrors)
          ? obj.paramTemplateErrors.map((e) => String(e ?? '').trim()).filter(Boolean)
          : undefined)
      : undefined;

    return {
      id: typeof obj.id === 'string' && obj.id ? obj.id : `q_${Date.now()}_${idx + 1}`,
      dang,
      mucDo,
      noiDung,
      phuongAn,
      dapAn,
      loiGiai,
      hinh,
      figure,
      ...(equations && equations.length > 0 ? { equations } : {}),
      ...(roots ? { roots } : {}),
      ...(finalValue !== undefined ? { finalValue } : {}),
      ...(finalUnit ? { finalUnit } : {}),
      ...(typeof lamTron === 'boolean' ? { lamTron } : {}),
      ...(maOMaTran ? { maOMaTran } : {}),
      ...(nguonTaiLieu ? { nguonTaiLieu } : {}),
      ...(typeof ngoaiTaiLieu === 'boolean' ? { ngoaiTaiLieu } : {}),
      ...(ghiChuPhamVi ? { ghiChuPhamVi } : {}),
      ...(lessonId ? { lessonId } : {}),
      ...(lessonTitle ? { lessonTitle } : {}),
      ...(source ? { source } : {}),
      ...(figureRejected ? { figureRejected } : {}),
      ...(figureCheck ? { figureCheck } : {}),
      ...(figure_note ? { figure_note } : {}),
      ...(typeof needsReview === 'boolean' ? { needsReview } : {}),
      ...(docDapAnAI(obj.dapAnAI) ? { dapAnAI: docDapAnAI(obj.dapAnAI) } : {}),
      ...(chuanHoaSaiLam(obj.saiLam) ? { saiLam: chuanHoaSaiLam(obj.saiLam) } : {}),
      ...(paramResult.template ? { paramTemplate: paramResult.template } : {}),
      ...(chuaThamSoHoa ? { chuaThamSoHoa: true } : {}),
      ...(paramTemplateErrors && paramTemplateErrors.length > 0
        ? { paramTemplateErrors }
        : {}),
    };
  });
}

export function chenCongThucVaoChuoi(
  original: string,
  snippet: string,
  selectionStart?: number | null,
  selectionEnd?: number | null,
): { text: string; nextCursor: number } {
  const start = typeof selectionStart === 'number' ? selectionStart : original.length;
  const end = typeof selectionEnd === 'number' ? selectionEnd : start;
  const prefix = original.slice(0, start);
  const suffix = original.slice(end);
  const needLeadingSpace = prefix.length > 0 && !/\s$/.test(prefix);
  const needTrailingSpace = suffix.length > 0 && !/^\s/.test(suffix);
  const inserted = `${needLeadingSpace ? ' ' : ''}${snippet}${needTrailingSpace ? ' ' : ''}`;
  const text = `${prefix}${inserted}${suffix}`;
  return {
    text,
    nextCursor: prefix.length + inserted.length,
  };
}

export function taoBanSaoThongSo(thongSo: ThongSoGiaTri): ThongSoGiaTri {
  return { ...thongSo };
}
