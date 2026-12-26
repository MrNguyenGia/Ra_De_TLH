// Bước 5b: "kiểm lỗi đề" bằng code, không cần AI. Bắt những lỗi mà mắt người dễ bỏ sót
// và làm PDF hỏng / đề thiếu nhất quán: ký tự đặc biệt của LaTeX, dấu $ lệch, dấu thập phân
// lẫn lộn, giá trị g khác nhau giữa các câu, đơn vị viết sai, phương án bị gắn nhãn 2 lần...
// Mọi hàm là hàm thuần, chạy được cả ở trình duyệt lẫn server.

export type MucLoi = 'loi' | 'canh_bao' | 'goi_y';

export type MaLoi =
  | 'dollar_le'
  | 'ngoac_nhon_lech'
  | 'left_right_lech'
  | 'ky_tu_dac_biet'
  | 'phan_tram_chua_thoat'
  | 'thap_phan_lan_lon'
  | 'thap_phan_phay_trong_cong_thuc'
  | 'g_khong_nhat_quan'
  | 'don_vi_viet_sai'
  | 'don_vi_chua_mathrm'
  | 'khoang_trang'
  | 'phuong_an_co_nhan'
  | 'dap_an_dai_nhat'
  | 'ky_tu_unicode_ngoai_cong_thuc';

export interface CauKiem {
  id: string;
  dang?: string;
  noiDung: string;
  phuongAn?: string[];
  dapAn?: string;
  loiGiai?: string;
}

export type TruongKiem = 'noiDung' | 'phuongAn' | 'loiGiai' | 'de';

export interface LoiDe {
  ma: MaLoi;
  muc: MucLoi;
  /** null nếu lỗi thuộc cả đề (ví dụ giá trị g khác nhau). */
  cauId: string | null;
  truong: TruongKiem;
  thongDiep: string;
  /** Đoạn văn bản có lỗi (cắt ngắn) để thầy tìm nhanh. */
  trich?: string;
  /** true nếu tuSuaVanBan có thể sửa tự động mà không đổi nghĩa. */
  coTheTuSua: boolean;
}

export interface KetQuaKiem {
  loi: LoiDe[];
  tomTat: { loi: number; canhBao: number; goiY: number };
}

// ---------- tách văn bản / công thức ----------

export interface DoanVanBan {
  toan: boolean;
  text: string;
  /** vị trí bắt đầu trong chuỗi gốc */
  batDau: number;
}

/**
 * Tách chuỗi thành các đoạn văn bản thường và công thức ($..$, $$..$$, \(..\), \[..\]).
 * Nếu dấu mở không có dấu đóng, phần còn lại được coi là công thức (đồng thời trả `doLe`).
 */
export function tachToanHoc(s: string): { doan: DoanVanBan[]; doLe: boolean } {
  const doan: DoanVanBan[] = [];
  let i = 0;
  let cur = '';
  let curStart = 0;
  let doLe = false;
  const flush = (toan: boolean) => {
    if (cur.length) doan.push({ toan, text: cur, batDau: curStart });
    cur = '';
  };
  const n = s.length;
  while (i < n) {
    const ch = s[i];
    if (ch === '\\' && i + 1 < n) {
      const nx = s[i + 1];
      if (nx === '(' || nx === '[') {
        flush(false);
        const dong = nx === '(' ? '\\)' : '\\]';
        const j = s.indexOf(dong, i + 2);
        curStart = i + 2;
        if (j < 0) {
          doLe = true;
          cur = s.slice(i + 2);
          flush(true);
          i = n;
        } else {
          cur = s.slice(i + 2, j);
          flush(true);
          i = j + 2;
        }
        curStart = i;
        continue;
      }
      if (!cur.length) curStart = i;
      cur += ch + nx; // \$, \%, \\ ... giữ nguyên cặp ký tự
      i += 2;
      continue;
    }
    if (ch === '$') {
      flush(false);
      const kep = s[i + 1] === '$';
      const dong = kep ? '$$' : '$';
      const j = findDong(s, i + (kep ? 2 : 1), dong);
      const start = i + dong.length;
      curStart = start;
      if (j < 0) {
        doLe = true;
        cur = s.slice(start);
        flush(true);
        i = n;
      } else {
        cur = s.slice(start, j);
        flush(true);
        i = j + dong.length;
      }
      curStart = i;
      continue;
    }
    if (!cur.length) curStart = i;
    cur += ch;
    i++;
  }
  flush(false);
  return { doan, doLe };
}

function findDong(s: string, from: number, dong: string): number {
  for (let i = from; i < s.length; i++) {
    if (s[i] === '\\') {
      i++;
      continue;
    }
    if (s.startsWith(dong, i)) return i;
  }
  return -1;
}

function catNgan(s: string, vt: number, dai = 24): string {
  const a = Math.max(0, vt - 8);
  const t = s.slice(a, a + dai).replace(/\s+/g, ' ').trim();
  return (a > 0 ? '…' : '') + t + (a + dai < s.length ? '…' : '');
}

// ---------- kiểm từng trường ----------

const MOI_TRUONG_CAN_CO_BAN_DO = /\\begin\{(tabular|array|align\*?|aligned|cases|matrix|pmatrix|bmatrix|vmatrix|eqnarray\*?|split|gathered|dcases|longtable)\}/;

const DON_VI_SAI: Array<[RegExp, string]> = [
  [/(?<![A-Za-z])Km(?![A-Za-z])/g, 'km'],
  [/(?<![A-Za-z])KM(?![A-Za-z])/g, 'km'],
  [/(?<![A-Za-z])KG(?![A-Za-z])/g, 'kg'],
  [/(?<![A-Za-z])Kg(?![A-Za-z])/g, 'kg'],
  [/(?<![A-Za-z])hz(?![A-Za-z])/g, 'Hz'],
  [/(?<![A-Za-z])HZ(?![A-Za-z])/g, 'Hz'],
  [/(?<![A-Za-z])kw(?![A-Za-z])/g, 'kW'],
  [/(?<![A-Za-z])KW(?![A-Za-z])/g, 'kW'],
  [/(?<![A-Za-z])mhz(?![A-Za-z])/gi, 'MHz'],
  [/(?<![A-Za-z])kj(?![A-Za-z])/g, 'kJ'],
  [/(?<![A-Za-z])KJ(?![A-Za-z])/g, 'kJ'],
  [/(?<![A-Za-z])ev(?![A-Za-z])/g, 'eV'],
  [/(?<![A-Za-z])EV(?![A-Za-z])/g, 'eV'],
  [/(?<![A-Za-z])pa(?![A-Za-z])/g, 'Pa'],
  [/(?<![A-Za-z])(?:ohm|Ohm|OHM)(?![A-Za-z])/g, 'Ω'],
];

/** Đơn vị sau một số, viết trần trong công thức (sẽ bị in nghiêng). */
const DON_VI_TRAN = /(\d(?:\{,\}\d+)?)(\s|\\,|\\;|~|\\ )+(km|cm|mm|kg|g|mg|ms|m|s|N|J|kJ|W|kW|V|A|mA|Hz|kHz|MHz|Pa|K|mol|C|F|H|T|Wb|eV|MeV|rad)(?![A-Za-z\\{(^_])/g;

const UNICODE_TOAN = /[ΩμπαβγδλθφωερστΔΣ→≈≤≥≠±×÷−°²³·∆]/;

const KY_TU_DAC_BIET_NGOAI_CT: Array<[RegExp, string]> = [
  [/(?<!\\)#/, '#'],
  [/(?<!\\)_/, '_'],
  [/(?<![\\^])\^/, '^'],
];

function kiemMotTruong(
  cauId: string,
  truong: TruongKiem,
  s: string,
  ra: LoiDe[],
  opts: { chiPhanDonVi?: boolean } = {},
): void {
  if (!s) return;
  const day = (l: Omit<LoiDe, 'cauId' | 'truong'>) => ra.push({ ...l, cauId, truong });
  const { doan, doLe } = tachToanHoc(s);
  const coBanDo = MOI_TRUONG_CAN_CO_BAN_DO.test(s);

  if (doLe) {
    day({
      ma: 'dollar_le',
      muc: 'loi',
      thongDiep: 'Dấu $ hoặc \\( \\[ mở công thức nhưng không có dấu đóng: Overleaf sẽ báo lỗi biên dịch.',
      trich: catNgan(s, Math.max(0, s.search(/\$|\\\(|\\\[/))),
      coTheTuSua: false,
    });
  }

  // dấu ngoặc nhọn và \left \right (tính trên toàn trường, bỏ qua \{ \})
  const khongThoat = s.replace(/\\[{}]/g, '').replace(/\\\\/g, '');
  let d = 0;
  let am = false;
  for (const c of khongThoat) {
    if (c === '{') d++;
    else if (c === '}') {
      d--;
      if (d < 0) am = true;
    }
  }
  if (d !== 0 || am) {
    day({
      ma: 'ngoac_nhon_lech',
      muc: 'loi',
      thongDiep: `Số dấu { và } không khớp (${d > 0 ? `thiếu ${d} dấu }` : d < 0 ? `thừa ${-d} dấu }` : 'đóng trước khi mở'}).`,
      trich: catNgan(s, 0, 40),
      coTheTuSua: false,
    });
  }
  const soLeft = (s.match(/\\left(?![A-Za-z])/g) ?? []).length;
  const soRight = (s.match(/\\right(?![A-Za-z])/g) ?? []).length;
  if (soLeft !== soRight) {
    day({
      ma: 'left_right_lech',
      muc: 'loi',
      thongDiep: `Có ${soLeft} \\left nhưng ${soRight} \\right: hai vế phải đi cặp.`,
      trich: catNgan(s, Math.max(0, s.search(/\\left|\\right/))),
      coTheTuSua: false,
    });
  }

  // % chưa thoát: ăn mất phần còn lại của dòng
  const rePct = /(?<!\\)%/g;
  let m: RegExpExecArray | null;
  while ((m = rePct.exec(s))) {
    const truocLaSo = /\d\s*$/.test(s.slice(0, m.index));
    day({
      ma: truocLaSo ? 'phan_tram_chua_thoat' : 'ky_tu_dac_biet',
      muc: 'loi',
      thongDiep: 'Dấu % chưa có \\ phía trước: LaTeX coi là ghi chú và bỏ mất phần còn lại của dòng. Viết \\%.',
      trich: catNgan(s, m.index),
      coTheTuSua: truocLaSo,
    });
    break;
  }

  for (const dn of doan) {
    if (dn.toan) {
      // dấu phẩy thập phân trong công thức: in ra "9, 8"
      const rePhay = /(?<![\d,])(\d+),(\d+)(?![\d,])(?!\s*\\right)/g;
      let mm: RegExpExecArray | null;
      while ((mm = rePhay.exec(dn.text))) {
        // bỏ qua nhóm nghìn kiểu 1,000 (đúng 3 chữ số sau phẩy và phần trước 1-3 chữ số)
        if (mm[2].length === 3 && mm[1].length <= 3) continue;
        day({
          ma: 'thap_phan_phay_trong_cong_thuc',
          muc: 'goi_y',
          thongDiep: 'Trong công thức, dấu phẩy thập phân sẽ bị chèn khoảng trắng ("9, 8"). Viết 9{,}8.',
          trich: catNgan(s, dn.batDau + mm.index),
          coTheTuSua: true,
        });
        break;
      }
      if (!opts.chiPhanDonVi) {
        DON_VI_TRAN.lastIndex = 0;
        const dv = DON_VI_TRAN.exec(dn.text);
        if (dv) {
          day({
            ma: 'don_vi_chua_mathrm',
            muc: 'goi_y',
            thongDiep: `Đơn vị "${dv[3]}" trong công thức đang bị in nghiêng như biến số. Viết \\,\\mathrm{${dv[3]}}.`,
            trich: catNgan(s, dn.batDau + dv.index),
            coTheTuSua: true,
          });
        }
      }
    } else {
      for (const [re, ky] of KY_TU_DAC_BIET_NGOAI_CT) {
        const r = new RegExp(re.source, 'g');
        const mt = r.exec(dn.text);
        if (mt) {
          if (ky === '_' && /\\(verb|texttt|url|href)/.test(s)) continue;
          day({
            ma: 'ky_tu_dac_biet',
            muc: 'loi',
            thongDiep: `Ký tự ${ky} nằm ngoài công thức làm LaTeX báo lỗi. Viết \\${ky === '^' ? 'textasciicircum{}' : ky} hoặc đặt trong $...$.`,
            trich: catNgan(s, dn.batDau + mt.index),
            coTheTuSua: false,
          });
        }
      }
      if (!coBanDo) {
        const mt = /(?<!\\)&/.exec(dn.text);
        if (mt) {
          day({
            ma: 'ky_tu_dac_biet',
            muc: 'loi',
            thongDiep: 'Ký tự & ngoài bảng làm LaTeX báo lỗi. Viết \\&.',
            trich: catNgan(s, dn.batDau + mt.index),
            coTheTuSua: true,
          });
        }
      }
      const u = UNICODE_TOAN.exec(dn.text);
      if (u) {
        day({
          ma: 'ky_tu_unicode_ngoai_cong_thuc',
          muc: 'goi_y',
          thongDiep: `Ký tự "${u[0]}" gõ trực tiếp có thể không hiện hoặc báo lỗi ở một số trình biên dịch. Đặt trong công thức, ví dụ $\\Omega$, $\\mu$, $^\\circ$.`,
          trich: catNgan(s, dn.batDau + u.index),
          coTheTuSua: false,
        });
      }
      for (const [re, dung] of DON_VI_SAI) {
        const r = new RegExp(re.source, re.flags);
        const mt = r.exec(dn.text);
        if (mt && /\d\s*$/.test(dn.text.slice(0, mt.index))) {
          day({
            ma: 'don_vi_viet_sai',
            muc: 'canh_bao',
            thongDiep: `Đơn vị "${mt[0]}" sai ký hiệu quy ước; phải viết "${dung}".`,
            trich: catNgan(s, dn.batDau + mt.index),
            coTheTuSua: true,
          });
        }
      }
      // khoảng trắng
      if (/ {2,}/.test(dn.text) || /\s+[,.;:?!](?!\d)/.test(dn.text)) {
        day({
          ma: 'khoang_trang',
          muc: 'goi_y',
          thongDiep: 'Có khoảng trắng thừa (hai dấu cách liền nhau hoặc dấu cách trước dấu câu).',
          trich: catNgan(s, dn.batDau + Math.max(0, dn.text.search(/ {2,}|\s+[,.;:?!]/))),
          coTheTuSua: true,
        });
      }
    }
  }
}

// ---------- giá trị g, dấu thập phân (cấp đề) ----------

const RE_G = /(?<![A-Za-z\\])g\s*=\s*(\d+(?:(?:\{,\}|[.,])\d+)?)/g;
const RE_THAP_PHAN_CHAM = /(?<![\w.,])(\d+)\.(\d+)(?![\d.])/g;
const RE_THAP_PHAN_PHAY = /(?<![\w.,])(\d+)(?:\{,\}|,)(\d+)(?![\d,])/g;

function chuanSo(raw: string): string {
  return raw.replace('{,}', '.').replace(',', '.');
}

function gomToanBo(c: CauKiem): Array<[TruongKiem, string]> {
  const r: Array<[TruongKiem, string]> = [['noiDung', c.noiDung]];
  if (Array.isArray(c.phuongAn)) c.phuongAn.forEach((p) => r.push(['phuongAn', p]));
  if (c.loiGiai) r.push(['loiGiai', c.loiGiai]);
  return r;
}

export interface TuyChonKiem {
  /** Kiểm đơn vị trần trong công thức. Mặc định bật. */
  kiemDonVi?: boolean;
  /** Nếu đề dùng cả dấu chấm và phẩy, ưu tiên coi dấu nào là chuẩn. Mặc định phẩy (chuẩn SGK Việt Nam). */
  dauThapPhanChuan?: 'phay' | 'cham';
}

export function kiemLoiDe(cau: CauKiem[], opts: TuyChonKiem = {}): KetQuaKiem {
  const loi: LoiDe[] = [];
  const chuan = opts.dauThapPhanChuan ?? 'phay';
  const g = new Map<string, string[]>();
  const cham: string[] = [];
  const phay: string[] = [];

  for (const c of cau ?? []) {
    if (!c || typeof c.noiDung !== 'string') continue;
    for (const [truong, txt] of gomToanBo(c)) {
      if (typeof txt !== 'string') continue;
      kiemMotTruong(c.id, truong, txt, loi, { chiPhanDonVi: opts.kiemDonVi === false });
    }

    // nhãn A. B. bị lặp: exporter đã tự thêm nhãn
    const pa = Array.isArray(c.phuongAn) ? c.phuongAn : [];
    if (pa.length && pa.filter((p) => /^\s*(?:\(?[A-Da-d][.)]\s+|\(?[A-D]\)\s*)/.test(String(p))).length >= Math.min(2, pa.length)) {
      loi.push({
        ma: 'phuong_an_co_nhan',
        muc: 'canh_bao',
        cauId: c.id,
        truong: 'phuongAn',
        thongDiep: 'Phương án đã có sẵn nhãn "A.", "B."...: khi xuất sẽ bị in nhãn 2 lần ("A. A. ...").',
        trich: catNgan(String(pa[0]), 0, 30),
        coTheTuSua: true,
      });
    }

    // đáp án đúng dài bất thường
    if (c.dang === 'nhieu_lua_chon' && pa.length === 4 && c.dapAn) {
      const kyHieu = /^\s*\(?([A-Da-d])\b/.exec(c.dapAn);
      if (kyHieu) {
        const idx = kyHieu[1].toUpperCase().charCodeAt(0) - 65;
        const doDai = pa.map((p) => String(p).replace(/^\s*\(?[A-Da-d][.)]\s*/, '').replace(/\s+/g, ' ').trim().length);
        const kia = doDai.filter((_, k) => k !== idx);
        const tb = kia.reduce((a, b) => a + b, 0) / 3;
        if (doDai[idx] >= 28 && doDai[idx] >= tb * 1.7 && doDai[idx] > Math.max(...kia)) {
          loi.push({
            ma: 'dap_an_dai_nhat',
            muc: 'goi_y',
            cauId: c.id,
            truong: 'phuongAn',
            thongDiep: 'Đáp án đúng dài hơn hẳn các phương án còn lại: học sinh có thể đoán đúng mà không cần biết bài.',
            coTheTuSua: false,
          });
        }
      }
    }

    // thu thập g và dấu thập phân (bỏ phần lời giải để đề không bị gắt)
    const vanDe = [c.noiDung, ...pa].filter((x): x is string => typeof x === 'string');
    for (const t of vanDe) {
      RE_G.lastIndex = 0;
      let mg: RegExpExecArray | null;
      while ((mg = RE_G.exec(t))) {
        const k = chuanSo(mg[1]);
        const arr = g.get(k) ?? [];
        if (!arr.includes(c.id)) arr.push(c.id);
        g.set(k, arr);
      }
      // thập phân: bỏ các đoạn $...$ chứa lệnh, chỉ đếm số "trần"
      const bo = t.replace(/\\[A-Za-z]+\{[^}]*\}/g, ' ');
      RE_THAP_PHAN_CHAM.lastIndex = 0;
      if (RE_THAP_PHAN_CHAM.test(bo)) cham.push(c.id);
      RE_THAP_PHAN_PHAY.lastIndex = 0;
      if (RE_THAP_PHAN_PHAY.test(bo)) {
        // chuỗi "1,2,3" là danh sách, không phải thập phân
        const ds = bo.replace(/\d+(?:,\d+){2,}/g, ' ');
        RE_THAP_PHAN_PHAY.lastIndex = 0;
        if (RE_THAP_PHAN_PHAY.test(ds)) phay.push(c.id);
      }
    }
  }

  if (g.size > 1) {
    const ds = [...g.entries()].map(([v, ids]) => `${v.replace('.', ',')} (câu ${ids.join(', ')})`).join(' · ');
    loi.push({
      ma: 'g_khong_nhat_quan',
      muc: 'canh_bao',
      cauId: null,
      truong: 'de',
      thongDiep: `Gia tốc trọng trường g được cho nhiều giá trị khác nhau trong cùng đề: ${ds}. Nên thống nhất một giá trị (hoặc ghi rõ trong đề).`,
      coTheTuSua: false,
    });
  }

  const dungCham = new Set(cham);
  const dungPhay = new Set(phay);
  if (dungCham.size && dungPhay.size) {
    const thieuSo = chuan === 'phay' ? [...dungCham] : [...dungPhay];
    loi.push({
      ma: 'thap_phan_lan_lon',
      muc: 'canh_bao',
      cauId: null,
      truong: 'de',
      thongDiep: `Đề dùng lẫn dấu chấm và dấu phẩy thập phân. Theo quy ước chọn (${chuan === 'phay' ? 'dấu phẩy' : 'dấu chấm'}), cần sửa ở câu: ${thieuSo.join(', ')}.`,
      coTheTuSua: false,
    });
  }

  const tomTat = {
    loi: loi.filter((l) => l.muc === 'loi').length,
    canhBao: loi.filter((l) => l.muc === 'canh_bao').length,
    goiY: loi.filter((l) => l.muc === 'goi_y').length,
  };
  return { loi, tomTat };
}

// ---------- tự sửa an toàn ----------

export interface TuyChonTuSua {
  /** Đổi 9,8 trong công thức thành 9{,}8. Mặc định true. */
  phayThapPhan?: boolean;
  /** Bọc đơn vị trần trong \mathrm. Mặc định true. */
  donVi?: boolean;
}

export function tuSuaVanBan(s: string, opts: TuyChonTuSua = {}): { text: string; doiGi: string[] } {
  if (typeof s !== 'string') return { text: '', doiGi: [] };
  const doiGi: string[] = [];
  const { doan, doLe } = tachToanHoc(s);
  if (doLe) return { text: s, doiGi }; // văn bản đã hỏng cấu trúc: không tự đoán
  // dựng lại từ đoạn, nhưng cần giữ nguyên dấu phân cách: dùng vị trí
  let out = '';
  let con = 0;
  const lay = (a: number, b: number) => s.slice(a, b);
  for (const dn of doan) {
    // khoảng giữa các đoạn là dấu mở/đóng công thức, giữ nguyên
    out += lay(con, dn.batDau);
    let t = dn.text;
    if (dn.toan) {
      if (opts.phayThapPhan !== false) {
        const moi = t.replace(/(?<![\d,])(\d+),(\d+)(?![\d,])/g, (m0, a, b) =>
          b.length === 3 && a.length <= 3 ? m0 : `${a}{,}${b}`,
        );
        if (moi !== t) doiGi.push('Đổi dấu phẩy thập phân trong công thức thành {,}');
        t = moi;
      }
      if (opts.donVi !== false) {
        const moi = t.replace(DON_VI_TRAN, (_m, so, _kt, dv) => `${so}\\,\\mathrm{${dv}}`);
        if (moi !== t) doiGi.push('Bọc đơn vị trong \\mathrm');
        t = moi;
      }
    } else {
      const moi = t.replace(/(\d)\s*(?<!\\)%/g, '$1\\%');
      if (moi !== t) doiGi.push('Thoát dấu %');
      t = moi;
      if (!MOI_TRUONG_CAN_CO_BAN_DO.test(s)) {
        const m2 = t.replace(/(?<!\\)&/g, '\\&');
        if (m2 !== t) doiGi.push('Thoát dấu &');
        t = m2;
      }
      for (const [re, dung] of DON_VI_SAI) {
        const r = new RegExp(re.source, re.flags);
        const moi2 = t.replace(r, (m0, off: number) => (/\d\s*$/.test(t.slice(0, off)) ? dung : m0));
        if (moi2 !== t) doiGi.push(`Sửa ký hiệu đơn vị thành ${dung}`);
        t = moi2;
      }
      const moi3 = t.replace(/ {2,}/g, ' ').replace(/ +([,.;:?!])(?!\d)/g, '$1');
      if (moi3 !== t) doiGi.push('Bỏ khoảng trắng thừa');
      t = moi3;
    }
    out += t;
    con = dn.batDau + dn.text.length;
  }
  out += s.slice(con);
  return { text: out, doiGi: [...new Set(doiGi)] };
}

export function tuSuaPhuongAn(p: string): { text: string; doiGi: string[] } {
  const bo = String(p ?? '').replace(/^\s*\(?[A-Da-d][.)]\s+/, '');
  const r = tuSuaVanBan(bo);
  const doiGi = bo !== p ? ['Bỏ nhãn A./B. bị lặp', ...r.doiGi] : r.doiGi;
  return { text: r.text, doiGi };
}

export function tuSuaCau<T extends CauKiem>(c: T, opts: TuyChonTuSua = {}): { cau: T; doiGi: string[] } {
  const doiGi: string[] = [];
  const nd = tuSuaVanBan(c.noiDung, opts);
  doiGi.push(...nd.doiGi);
  const pa = Array.isArray(c.phuongAn)
    ? c.phuongAn.map((p) => {
        const r = tuSuaPhuongAn(p);
        doiGi.push(...r.doiGi);
        return r.text;
      })
    : c.phuongAn;
  let loiGiai = c.loiGiai;
  if (typeof loiGiai === 'string') {
    const r = tuSuaVanBan(loiGiai, opts);
    doiGi.push(...r.doiGi);
    loiGiai = r.text;
  }
  return { cau: { ...c, noiDung: nd.text, phuongAn: pa, loiGiai }, doiGi: [...new Set(doiGi)] };
}
