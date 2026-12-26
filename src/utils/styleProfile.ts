import type { CauHoi, DangCauHoi, MonHoc } from '../types/exam.ts';

export const STYLE_PROFILE_STORAGE_KEY = 'rade_toan_li_hoa_style_v1';
export const STYLE_MAX_SAMPLES = 12;
export const STYLE_MAX_RULES = 20;
export const STYLE_MAX_RULE_LEN = 200;
export const STYLE_MAX_FILE_BYTES = 200 * 1024; // 200 KB
export const STYLE_MAX_PROMPT_CHARS = 2500;
export const STYLE_MAX_PROMPT_SAMPLES = 3;

export interface LuatPhongCach {
  id: string;
  noiDung: string;
  bat: boolean;
}

export interface CauMauPhongCach {
  id: string;
  mon: MonHoc;
  dang: DangCauHoi;
  noiDung: string;
  phuongAn?: string[];
  dapAn: string;
  loiGiai: string;
}

export interface HoSoPhongCach {
  version: 1;
  luat: LuatPhongCach[];
  cauMau: CauMauPhongCach[];
}

export const GOI_Y_LUAT_PHONG_CACH: string[] = [
  'Dùng g = 10 m/s²',
  'Dùng dấu phẩy thập phân (ví dụ: 4,5 s)',
  'Phương án nhiễu phải là lỗi sai điển hình của học sinh',
  'Lời giải tối đa 5 dòng, đi thẳng vào bước tính',
  "Không dùng cụm 'hãy cho biết'",
  'Ưu tiên bối cảnh thực tế gần gũi với học sinh Việt Nam',
];

export function taoHoSoPhongCachMacDinh(): HoSoPhongCach {
  return {
    version: 1,
    luat: [],
    cauMau: [],
  };
}

/** Loại bỏ chuỗi phân tách "<<<" và ">>>" để không phá cấu trúc prompt. */
export function lamSachVanBanPrompt(raw: string): string {
  return String(raw || '')
    .replace(/<<<+/g, '')
    .replace(/>>>+/g, '')
    .trim();
}

export function docHoSoPhongCach(): HoSoPhongCach {
  try {
    const raw = localStorage.getItem(STYLE_PROFILE_STORAGE_KEY);
    if (!raw) return taoHoSoPhongCachMacDinh();
    const res = nhapHoSoPhongCachJson(raw);
    return res.ok && res.hoSo ? res.hoSo : taoHoSoPhongCachMacDinh();
  } catch {
    return taoHoSoPhongCachMacDinh();
  }
}

export function luuHoSoPhongCach(hoSo: HoSoPhongCach): void {
  try {
    localStorage.setItem(STYLE_PROFILE_STORAGE_KEY, JSON.stringify(hoSo));
  } catch {
    // ignore storage errors
  }
}

const VALID_MON = new Set<string>(['Toán', 'Vật lí', 'Hóa học']);
const VALID_DANG = new Set<string>(['nhieu_lua_chon', 'dung_sai', 'tra_loi_ngan', 'tu_luan']);

/** Kiểm tra và làm sạch hồ sơ phong cách khi nhập JSON (≤ 200 KB, ≤ 12 mẫu, ≤ 20 luật, bỏ trường lạ). */
export function nhapHoSoPhongCachJson(rawText: string): {
  ok: boolean;
  hoSo?: HoSoPhongCach;
  loi?: string;
} {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return { ok: false, loi: 'Tệp hồ sơ phong cách trống.' };
  }
  const byteSize = new TextEncoder().encode(rawText).length;
  if (byteSize > STYLE_MAX_FILE_BYTES) {
    return { ok: false, loi: 'Kích thước tệp vượt quá 200 KB.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, loi: 'Tệp không phải định dạng JSON hợp lệ.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, loi: 'Cấu trúc JSON hồ sơ phong cách không hợp lệ.' };
  }

  const obj = parsed as Record<string, unknown>;
  const rawRules = Array.isArray(obj.luat) ? obj.luat : [];
  const rawSamples = Array.isArray(obj.cauMau) ? obj.cauMau : [];

  if (rawRules.length > STYLE_MAX_RULES) {
    return { ok: false, loi: `Tối đa ${STYLE_MAX_RULES} luật phong cách.` };
  }
  if (rawSamples.length > STYLE_MAX_SAMPLES) {
    return { ok: false, loi: `Tối đa ${STYLE_MAX_SAMPLES} câu mẫu đã duyệt.` };
  }

  const luat: LuatPhongCach[] = [];
  for (let i = 0; i < rawRules.length; i++) {
    const r = rawRules[i];
    if (!r || typeof r !== 'object' || Array.isArray(r)) continue;
    const ro = r as Record<string, unknown>;
    const text = lamSachVanBanPrompt(typeof ro.noiDung === 'string' ? ro.noiDung : '').slice(0, STYLE_MAX_RULE_LEN);
    if (!text) continue;
    luat.push({
      id: typeof ro.id === 'string' && ro.id.trim() ? ro.id.trim().slice(0, 64) : `rule_${i + 1}`,
      noiDung: text,
      bat: typeof ro.bat === 'boolean' ? ro.bat : true,
    });
  }

  const cauMau: CauMauPhongCach[] = [];
  for (let i = 0; i < rawSamples.length; i++) {
    const s = rawSamples[i];
    if (!s || typeof s !== 'object' || Array.isArray(s)) continue;
    const so = s as Record<string, unknown>;
    const noiDung = lamSachVanBanPrompt(typeof so.noiDung === 'string' ? so.noiDung : '').slice(0, 800);
    if (!noiDung) continue;
    const mon = VALID_MON.has(String(so.mon)) ? (String(so.mon) as MonHoc) : 'Vật lí';
    const dang = VALID_DANG.has(String(so.dang)) ? (String(so.dang) as DangCauHoi) : 'nhieu_lua_chon';
    const phuongAn = Array.isArray(so.phuongAn)
      ? so.phuongAn.slice(0, 4).map((p) => lamSachVanBanPrompt(String(p ?? '')).slice(0, 200))
      : undefined;
    cauMau.push({
      id: typeof so.id === 'string' && so.id.trim() ? so.id.trim().slice(0, 64) : `sample_${i + 1}`,
      mon,
      dang,
      noiDung,
      ...(phuongAn && phuongAn.length > 0 ? { phuongAn } : {}),
      dapAn: lamSachVanBanPrompt(typeof so.dapAn === 'string' ? so.dapAn : '').slice(0, 200),
      loiGiai: lamSachVanBanPrompt(typeof so.loiGiai === 'string' ? so.loiGiai : '').slice(0, 800),
    });
  }

  return {
    ok: true,
    hoSo: {
      version: 1,
      luat,
      cauMau,
    },
  };
}

export function xuatHoSoPhongCachJson(hoSo: HoSoPhongCach): string {
  const clean: HoSoPhongCach = {
    version: 1,
    luat: hoSo.luat.slice(0, STYLE_MAX_RULES).map((r) => ({
      id: r.id,
      noiDung: lamSachVanBanPrompt(r.noiDung).slice(0, STYLE_MAX_RULE_LEN),
      bat: Boolean(r.bat),
    })),
    cauMau: hoSo.cauMau.slice(0, STYLE_MAX_SAMPLES).map((s) => ({
      id: s.id,
      mon: s.mon,
      dang: s.dang,
      noiDung: lamSachVanBanPrompt(s.noiDung).slice(0, 800),
      ...(s.phuongAn ? { phuongAn: s.phuongAn.slice(0, 4).map((p) => lamSachVanBanPrompt(p)) } : {}),
      dapAn: lamSachVanBanPrompt(s.dapAn).slice(0, 200),
      loiGiai: lamSachVanBanPrompt(s.loiGiai).slice(0, 800),
    })),
  };
  return JSON.stringify(clean, null, 2);
}

export function themCauMauPhongCach(
  hoSo: HoSoPhongCach,
  cauHoi: CauHoi,
  mon: MonHoc,
): { hoSo: HoSoPhongCach; daCo: boolean; dayKho: boolean } {
  const exists = hoSo.cauMau.some((m) => m.id === cauHoi.id);
  if (exists) return { hoSo, daCo: true, dayKho: false };
  if (hoSo.cauMau.length >= STYLE_MAX_SAMPLES) {
    return { hoSo, daCo: false, dayKho: true };
  }
  const mau: CauMauPhongCach = {
    id: cauHoi.id,
    mon,
    dang: cauHoi.dang,
    noiDung: lamSachVanBanPrompt(cauHoi.noiDung).slice(0, 800),
    ...(cauHoi.phuongAn.length > 0
      ? { phuongAn: cauHoi.phuongAn.slice(0, 4).map((p) => lamSachVanBanPrompt(p).slice(0, 200)) }
      : {}),
    dapAn: lamSachVanBanPrompt(cauHoi.dapAn).slice(0, 200),
    loiGiai: lamSachVanBanPrompt(cauHoi.loiGiai).slice(0, 800),
  };
  return {
    hoSo: {
      ...hoSo,
      cauMau: [...hoSo.cauMau, mau],
    },
    daCo: false,
    dayKho: false,
  };
}

/**
 * Tạo khối "PHONG CÁCH CỦA TỔ" để gắn vào prompt tạo câu hỏi.
 * Giữ tổng ≤ 2.500 ký tự; ưu tiên giữ toàn bộ luật đang bật, cắt câu mẫu trước nếu vượt.
 */
export function xayDungKhoiPhongCachPrompt(
  hoSo: HoSoPhongCach,
  mon: MonHoc,
  cacDangYeuCau: readonly DangCauHoi[] = [],
  maxChars = STYLE_MAX_PROMPT_CHARS,
): string {
  const activeRules = hoSo.luat
    .filter((r) => r.bat && r.noiDung.trim())
    .map((r) => `- ${lamSachVanBanPrompt(r.noiDung).slice(0, STYLE_MAX_RULE_LEN)}`);

  const targetTypes = new Set(cacDangYeuCau);
  const rankedSamples = [...hoSo.cauMau]
    .map((s) => {
      let score = 0;
      if (s.mon === mon) score += 2;
      if (targetTypes.has(s.dang)) score += 1;
      return { s, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, STYLE_MAX_PROMPT_SAMPLES)
    .map((x) => x.s);

  if (activeRules.length === 0 && rankedSamples.length === 0) return '';

  const header = 'PHONG CÁCH CỦA TỔ (tuân thủ khi soạn câu hỏi):';
  const rulesBlock = activeRules.length > 0 ? ['Quy tắc:', ...activeRules].join('\n') : '';

  let base = [header, rulesBlock].filter(Boolean).join('\n');
  if (base.length > maxChars) {
    return base.slice(0, maxChars);
  }

  const sampleBlocks: string[] = [];
  for (let i = 0; i < rankedSamples.length; i++) {
    const s = rankedSamples[i];
    const parts = [
      `Mẫu ${i + 1} (${s.mon}, ${s.dang}): ${lamSachVanBanPrompt(s.noiDung)}`,
      s.phuongAn?.length ? `PA: ${s.phuongAn.map((p) => lamSachVanBanPrompt(p)).join(' | ')}` : '',
      s.dapAn ? `ĐA: ${lamSachVanBanPrompt(s.dapAn)}` : '',
      s.loiGiai ? `LG: ${lamSachVanBanPrompt(s.loiGiai)}` : '',
    ].filter(Boolean);
    const block = parts.join(' — ');
    const candidate = `${base}${sampleBlocks.length === 0 ? '\nCâu mẫu tham khảo:\n' : '\n'}${block}`;
    if (candidate.length <= maxChars) {
      base = candidate;
      sampleBlocks.push(block);
    } else {
      break;
    }
  }

  return base;
}
