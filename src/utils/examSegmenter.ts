// Tách một đề thi (văn bản thô từ Word, PDF hoặc ảnh đã đọc chữ) thành các câu hỏi theo form của app.
// Hoàn toàn bằng quy tắc, không gọi AI: đề Word/PDF có chữ thường tách được mà không tốn lượt Gemini.
// Câu nào tách chưa chắc (độ tin cậy thấp) sẽ được đánh dấu để bước sau nhờ AI xử lý.

import type { DangCauHoi, LopHoc, MonHoc, MucDo } from '../types/exam.ts';

export interface ThongTinDau {
  soGD?: string;
  truong?: string;
  tenDe?: string;
  namHoc?: string;
  monLop?: string;
  thoiGian?: string;
  loaiDe?: string;
  maDe?: string;
  mon?: MonHoc;
  lop?: LopHoc;
}

export interface CauTho {
  /** Số câu ghi trong đề gốc. */
  so: number;
  dang: DangCauHoi;
  /** true nếu dạng câu suy ra từ tiêu đề phần (chắc chắn hơn suy từ hình thức). */
  dangTuPhan: boolean;
  noiDung: string;
  /** Trắc nghiệm: 4 phương án không nhãn. Đúng/Sai: "a) ...". Còn lại: rỗng. */
  phuongAn: string[];
  /** Theo quy ước app: "A"; "a: Đúng, b: Sai, c: Đúng, d: Đúng"; "12,5". Rỗng nếu đề không có đáp án. */
  dapAn: string;
  loiGiai: string;
  mucDo?: MucDo;
  diem?: number;
  /** Số thứ tự các hình (⟦HÌNH k⟧) thuộc câu này. */
  hinhSo: number[];
  /** Có chữ nhắc tới hình nhưng không có hình đính kèm. */
  nghiCoHinh: boolean;
  doTinCay: number;
  ghiChu: string[];
  /** Đoạn gốc của câu (cắt tối đa 4000 ký tự) để đối chiếu và để gửi AI. */
  nguon: string;
}

export interface KetQuaTach {
  dau: ThongTinDau;
  cau: CauTho[];
  canhBao: string[];
  coBangDapAn: boolean;
}

export const NGUONG_TIN_CAY = 0.75;
export const TOI_DA_KY_TU_NGUON = 4000;

// ---------- tiện ích ----------

export function chuanHoaVanBanDe(t: string): string {
  return String(t ?? '')
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[\u200b\u200c\u200d\ufeff]/g, '')
    .replace(/[ ]{2,}/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function suyRaDangTuTieuDe(s: string): DangCauHoi | null {
  const t = s.toLowerCase();
  const kq = (x: string): DangCauHoi | null => {
    if (/đúng\s*[\/\-–]?\s*sai|đúng hoặc sai|đ\s*\/\s*s\b/.test(x)) return 'dung_sai';
    if (/trả lời ngắn|điền (đáp )?số|điền khuyết/.test(x)) return 'tra_loi_ngan';
    if (/tự luận/.test(x)) return 'tu_luan';
    if (/trắc nghiệm|nhiều (phương án|lựa chọn)|chọn (một )?(đáp án|phương án)/.test(x)) return 'nhieu_lua_chon';
    return null;
  };
  const a = kq(t);
  if (a) return a;
  // PDF cũ có thể làm chữ bị tách ("tr ắc nghi ệm"): thử lại sau khi bỏ hết dấu cách
  const g = t.replace(/\s+/g, '');
  if (/đúng[\/\-–]?sai|đúnghoặcsai/.test(g)) return 'dung_sai';
  if (/trảlờingắn|điền(đáp)?số|điềnkhuyết/.test(g)) return 'tra_loi_ngan';
  if (/tựluận/.test(g)) return 'tu_luan';
  if (/trắcnghiệm|nhiều(phươngán|lựachọn)|chọn(một)?(đápán|phươngán)/.test(g)) return 'nhieu_lua_chon';
  return null;
}

function mucDoTuNhan(s: string): MucDo | undefined {
  const m = /[(\[]\s*(NB|TH|VDC|VD|nhận biết|thông hiểu|vận dụng cao|vận dụng)\s*[)\]]/i.exec(s);
  if (!m) return undefined;
  const k = m[1].toLowerCase();
  if (k === 'nb' || k === 'nhận biết') return 'Nhận biết';
  if (k === 'th' || k === 'thông hiểu') return 'Thông hiểu';
  if (k === 'vdc' || k === 'vận dụng cao') return 'Vận dụng cao';
  return 'Vận dụng';
}

function diemTuNhan(s: string): number | undefined {
  const m = /[(\[]\s*(\d+(?:[.,]\d+)?)\s*(?:điểm|đ)\s*[)\]]/i.exec(s);
  if (!m) return undefined;
  const v = parseFloat(m[1].replace(',', '.'));
  return Number.isFinite(v) ? v : undefined;
}

function bo(s: string, re: RegExp): string {
  return s.replace(re, '').replace(/\s{2,}/g, ' ').trim();
}

const RE_DANH_DAU_DUNG = '⟦ĐÚNG⟧';

// ---------- đầu đề ----------

export function trichThongTinDau(dong: string[]): ThongTinDau {
  const d: ThongTinDau = {};
  const gop: string[] = [];
  for (const raw of dong) {
    const l = raw.replace(/\t+/g, '  ').trim();
    if (!l) continue;
    gop.push(l);
    if (!d.soGD && /^\s*(SỞ|SO)\s+(GD|GIÁO)/i.test(l)) d.soGD = l.split(/\s{2,}/)[0];
    if (!d.truong && /(TRƯỜNG|THPT|THCS)/.test(l) && !/^Câu/i.test(l) && l.length < 90) d.truong = l.split(/\s{2,}/).find((x) => /(TRƯỜNG|THPT|THCS)/.test(x)) ?? l;
    if (!d.maDe) {
      const m = /Mã\s*đề(?:\s*thi)?\s*[:.]?\s*([0-9A-Za-z]{2,6})/i.exec(l);
      if (m) d.maDe = m[1];
    }
    if (!d.namHoc) {
      const m = /(?:Năm\s*học|NĂM\s*HỌC)\s*[:.]?\s*(\d{4}\s*[-–]\s*\d{4})/i.exec(l);
      if (m) d.namHoc = `Năm học ${m[1].replace(/\s*[-–]\s*/, ' – ')}`;
    }
    if (!d.thoiGian) {
      const m = /Thời\s*gian[^.\n]*?(\d{2,3})\s*phút[^\n]*/i.exec(l);
      if (m) d.thoiGian = m[0].trim().replace(/^thời/, 'Thời');
    }
    if (!d.tenDe && !/^Câu/i.test(l)) {
      const phan = l
        .split(/\s{2,}/)
        .map((x) => x.trim())
        .find(
          (x) =>
            /(?<![\p{L}])(ĐỀ|KIỂM TRA|THI|ÔN TẬP)(?![\p{L}])/u.test(x) &&
            !/^(SỞ|TRƯỜNG|Mã|Thời gian|Năm học|Môn|Họ)/i.test(x) &&
            x.length < 120,
        );
      if (phan) d.tenDe = phan;
    }
    if (!d.loaiDe && /ĐỀ\s*(CHÍNH\s*THỨC|THAM\s*KHẢO|MINH\s*HỌA|DỰ\s*BỊ)/i.test(l)) d.loaiDe = (/ĐỀ\s*(CHÍNH\s*THỨC|THAM\s*KHẢO|MINH\s*HỌA|DỰ\s*BỊ)/i.exec(l) as RegExpExecArray)[0].toUpperCase();
    if (!d.mon) {
      const m = /Môn(?:\s*thi)?\s*[:.]?\s*(Toán|Vật\s*lí|Vật\s*lý|Hóa\s*học|Hoá\s*học|Hóa|Hoá)/i.exec(l);
      if (m) {
        const k = m[1].toLowerCase().replace(/\s+/g, ' ');
        d.mon = k.startsWith('toán') ? 'Toán' : k.startsWith('vật') ? 'Vật lí' : 'Hóa học';
        d.monLop = l.match(/Môn[^\n]*/i)?.[0].trim();
      }
    }
    if (!d.lop) {
      const m = /Lớp\s*(\d{1,2})\b/i.exec(l);
      if (m && +m[1] >= 6 && +m[1] <= 12) d.lop = `Lớp ${m[1]}` as LopHoc;
    }
  }
  if (d.mon && d.lop && d.monLop && !/Lớp/i.test(d.monLop)) d.monLop = `${d.monLop} – ${d.lop}`;
  if (!d.mon) {
    const t = gop.join(' ').toLowerCase();
    if (/vật\s*l[ií]/.test(t)) d.mon = 'Vật lí';
    else if (/hóa|hoá/.test(t)) d.mon = 'Hóa học';
    else if (/toán/.test(t)) d.mon = 'Toán';
  }
  return d;
}

// ---------- phương án ----------

interface DauPhuongAn {
  chi: number; // vị trí bắt đầu của nhãn
  het: number; // vị trí bắt đầu nội dung
  dung: boolean;
}

export interface KetQuaPhuongAn {
  than: string;
  phuongAn: string[];
  dungChi: number[];
  daTimDuBon: boolean;
}

export function tachPhuongAn(noiDung: string, kieu: 'ABCD' | 'abcd'): KetQuaPhuongAn {
  const hoa = kieu === 'ABCD';
  const chu = hoa ? 'A-D' : 'a-d';
  const re = new RegExp(`(^|[\\s\\t])(\\*?)([${chu}])\\s*[.)](⟦ĐÚNG⟧)?\\s*`, 'g');
  const ds: Array<DauPhuongAn & { ch: string }> = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(noiDung))) {
    const chi = m.index + m[1].length;
    ds.push({ chi, het: m.index + m[0].length, dung: !!m[2] || !!m[4], ch: m[3] });
    if (m[0].length === 0) re.lastIndex++;
  }
  const batDau = hoa ? 'A' : 'a';
  // chọn bộ A,B,C,D cuối cùng đủ thứ tự
  const gan = (chuoi: string[]): Array<DauPhuongAn & { ch: string }> | null => {
    for (let a = ds.length - 1; a >= 0; a--) {
      if (ds[a].ch !== batDau) continue;
      const bo: Array<DauPhuongAn & { ch: string }> = [ds[a]];
      let vt = a;
      let ok = true;
      for (let k = 1; k < chuoi.length; k++) {
        let tim = -1;
        for (let j = vt + 1; j < ds.length; j++) if (ds[j].ch === chuoi[k]) { tim = j; break; }
        if (tim < 0) { ok = false; break; }
        bo.push(ds[tim]);
        vt = tim;
      }
      if (ok) return bo;
    }
    return null;
  };
  const bon = hoa ? ['A', 'B', 'C', 'D'] : ['a', 'b', 'c', 'd'];
  let chon = gan(bon);
  let duBon = true;
  if (!chon) {
    duBon = false;
    chon = gan(bon.slice(0, 3)) ?? gan(bon.slice(0, 2));
    if (!chon) return { than: noiDung.trim(), phuongAn: [], dungChi: [], daTimDuBon: false };
  }
  const than = noiDung.slice(0, chon[0].chi).trim();
  const phuongAn: string[] = [];
  const dungChi: number[] = [];
  chon.forEach((c, i) => {
    const het = i + 1 < chon!.length ? chon![i + 1].chi : noiDung.length;
    let t = noiDung.slice(c.het, het).replace(/\s*\n\s*/g, ' ').replace(/\t+/g, ' ').trim();
    t = t.replace(/⟦ĐÚNG⟧/g, '').trim();
    phuongAn.push(t);
    if (c.dung) dungChi.push(i);
  });
  return { than, phuongAn, dungChi, daTimDuBon: duBon };
}

// ---------- đáp án ----------

export function chuanHoaDungSai(raw: string): string {
  const s = String(raw ?? '').trim();
  const kq: Record<string, boolean> = {};
  const re = /\b([a-d])\s*[:\-)=.]?\s*(đúng|sai|true|false|Đ|S|T|F)(?![\p{L}])/giu;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) kq[m[1].toLowerCase()] = /^(đ|t)/i.test(m[2]);
  if (Object.keys(kq).length < 4) {
    const gon = s.replace(/[\s,;\-–.|/]/g, '');
    if (/^[ĐSĐs]{4}$/i.test(gon) && /^[ĐS]{4}$/i.test(gon.toUpperCase().replace(/Đ/g, 'Đ'))) {
      const up = gon.toUpperCase();
      return ['a', 'b', 'c', 'd'].map((l, i) => `${l}: ${up[i] === 'Đ' ? 'Đúng' : 'Sai'}`).join(', ');
    }
    return '';
  }
  return ['a', 'b', 'c', 'd'].map((l) => `${l}: ${kq[l] ? 'Đúng' : 'Sai'}`).join(', ');
}

export function chuanHoaTraLoiNgan(raw: string): string {
  return String(raw ?? '')
    .replace(/^[\s:=]+/, '')
    .replace(/^[.–]\s+/, '')
    .replace(/\*+/g, '')
    .trim()
    .slice(0, 60);
}

export interface BangDapAn {
  nhieu_lua_chon: Map<number, string>;
  dung_sai: Map<number, string>;
  tra_loi_ngan: Map<number, string>;
  loiGiai: Map<number, string>;
  tong: number;
}

export function phanTichBangDapAn(text: string): BangDapAn {
  const kq: BangDapAn = {
    nhieu_lua_chon: new Map(),
    dung_sai: new Map(),
    tra_loi_ngan: new Map(),
    loiGiai: new Map(),
    tong: 0,
  };
  const dong = text.split('\n');
  let dangPhan: DangCauHoi | null = null;
  let hang: string[] = [];
  const ghi = (d: DangCauHoi, so: number, v: string) => {
    if (!v) return;
    const m = kq[d as 'nhieu_lua_chon'] as Map<number, string>;
    if (!m.has(so)) {
      m.set(so, v);
      kq.tong++;
    }
  };
  for (let i = 0; i < dong.length; i++) {
    const l = dong[i].trim();
    if (!l) continue;
    const t = suyRaDangTuTieuDe(l);
    if (t && /^(PHẦN|Phần|[IV]+[.)])/.test(l) && l.length < 160) {
      dangPhan = t;
      continue;
    }
    // bảng 2 hàng: hàng số câu rồi hàng đáp án
    const tokens = l.split(/[\t ]+/).filter(Boolean);
    const soHang = tokens.filter((x) => /^\d{1,3}$/.test(x));
    if (soHang.length >= 3 && soHang.length >= tokens.length - 1 && i + 1 < dong.length) {
      const ke = dong[i + 1].trim().split(/[\t ]+/).filter(Boolean);
      const chuHang = ke.filter((x) => /^[A-D]$/i.test(x));
      if (chuHang.length >= soHang.length) {
        soHang.forEach((n, k) => ghi(dangPhan ?? 'nhieu_lua_chon', +n, chuHang[k].toUpperCase()));
        i++;
        continue;
      }
      const dsHang = ke.filter((x) => /^[ĐS]{4}$/i.test(x));
      if (dsHang.length >= soHang.length) {
        soHang.forEach((n, k) => ghi('dung_sai', +n, chuanHoaDungSai(dsHang[k])));
        i++;
        continue;
      }
    }
    hang.push(l);
    // cặp 1.A 2.B 3.C (một hoặc nhiều cặp trên dòng)
    const reMc = /(?:^|[\s,;|])(?:Câu\s*)?(\d{1,3})\s*[.\-:)]\s*([A-D])(?=[\s,;|.]|$)/g;
    let m: RegExpExecArray | null;
    let soCap = 0;
    while ((m = reMc.exec(l))) {
      ghi(dangPhan && dangPhan !== 'dung_sai' ? dangPhan : 'nhieu_lua_chon', +m[1], m[2]);
      soCap++;
    }
    if (soCap > 0) continue;
    // Đúng/Sai: "Câu 3: a) Đ b) S c) Đ d) S" hoặc "3. ĐSĐS"
    const mDs = /^(?:Câu\s*)?(\d{1,3})\s*[.:\-)]\s*(.+)$/i.exec(l);
    if (mDs) {
      const v = chuanHoaDungSai(mDs[2]);
      if (v) {
        ghi('dung_sai', +mDs[1], v);
        continue;
      }
      // trả lời ngắn: "Câu 20: 12,5"
      const so = /^(-?\d+(?:[.,]\d+)?(?:\s*[-–]\s*\d+(?:[.,]\d+)?)?)\s*(?:[A-Za-zμΩ°/%^²³.\s-]{0,14})?$/.exec(mDs[2].trim());
      if (so && dangPhan !== 'nhieu_lua_chon') ghi('tra_loi_ngan', +mDs[1], chuanHoaTraLoiNgan(so[1]));
    }
  }
  void hang;
  return kq;
}

// Tách phần lời giải chi tiết trong khu đáp án: "Câu 1. ... Lời giải ... Chọn B"
export function tachLoiGiaiChiTiet(text: string): Map<number, { chon?: string; loiGiai: string }> {
  const ra = new Map<number, { chon?: string; loiGiai: string }>();
  const re = /(?:^|\n)\s*(?:Câu|Bài)\s*(\d{1,3})\s*[.:)]?\s*/gi;
  const vt: Array<{ so: number; at: number; het: number }> = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) vt.push({ so: +m[1], at: m.index, het: m.index + m[0].length });
  vt.forEach((c, i) => {
    const khoi = text.slice(c.het, i + 1 < vt.length ? vt[i + 1].at : text.length).trim();
    if (khoi.length < 40 && !/(Chọn|Đáp án)/i.test(khoi)) return;
    const chon = /(?:Chọn|Đáp án)\s*[:.\-]?\s*\**\s*([A-D])\b/i.exec(khoi)?.[1]?.toUpperCase();
    const loiGiai = khoi.replace(/^(?:Lời giải|Giải|Hướng dẫn giải|HDG)\s*[:.\-]?\s*/i, '').trim();
    if (!ra.has(c.so)) ra.set(c.so, { chon, loiGiai });
  });
  return ra;
}

// ---------- tách đề ----------

const RE_CAU = /^\s*(?:\*\*)?(Câu|CÂU|Bài|BÀI|Question)\s*(\d{1,3})\s*(?:\*\*)?\s*[.:)\]]?\s*(.*)$/;
const RE_PHAN = /^\s*(?:PHẦN|Phần)\s+(?:[IV]+|\d)\b/;
// Tiêu đề phần khi chữ bị tách bởi dấu cách thừa: "PH ẦN II." / "Ph ần 2:"
const RE_PHAN_RONG = /^\s*(?:P\s*H\s*Ầ\s*N|P\s*h\s*ầ\s*n)\s*(?:[IV]+|\d)\s*[.:)]/;
function laTieuDePhan(l: string): boolean {
  return RE_PHAN.test(l) || RE_PHAN_RONG.test(l);
}
const RE_PHAN_LA_MA = /^\s*(?:I{1,3}|IV)\s*[.)]\s+[A-ZÀ-Ỹ]/;
const RE_KHOA_DAP_AN = /^\s*(?:[IVX]+[.)]\s*)?(?:BẢNG\s+)?(?:ĐÁP\s*ÁN|HƯỚNG\s*DẪN\s*(?:CHẤM|GIẢI)|LỜI\s*GIẢI|ĐÁP\s*ÁN\s*VÀ\s*(?:LỜI\s*GIẢI|HƯỚNG\s*DẪN))\b/i;
// Dòng tiêu đề khu đáp án: chỉ có từ khóa (không kèm nội dung sau dấu hai chấm).
function dongLaKhoaDapAn(l: string): boolean {
  if (l.length >= 80 || !RE_KHOA_DAP_AN.test(l)) return false;
  if (/^\s*(?:ĐÁP\s*ÁN|LỜI\s*GIẢI|HƯỚNG\s*DẪN\s*(?:CHẤM|GIẢI))\s*[:\-–]\s*\S/i.test(l)) return false;
  // "Lời giải" viết thường là lời giải của một câu, không phải tiêu đề khu đáp án
  if (/^\s*Lời\s*giải\b/.test(l) && !/^\s*(?:[IVX]+[.)]\s*)?LỜI\s*GIẢI/.test(l)) return false;
  return true;
}

const RE_HET = /^\s*[-–—\s]*HẾT[-–—\s]*$/i;

function dongLaPhan(l: string): DangCauHoi | null {
  if (l.length > 320 || RE_CAU.test(l)) return null;
  if (!(laTieuDePhan(l) || RE_PHAN_LA_MA.test(l))) return null;
  return suyRaDangTuTieuDe(l);
}

const NHAC_HINH = /\b(hình\s*(vẽ|bên|dưới|sau|trên)|đồ\s*thị|sơ\s*đồ|bảng\s*(biến\s*thiên|số\s*liệu)|như\s*hình|trong\s*hình|hình\s*\d)/i;


// ---------- làm sạch dòng đề (PDF) ----------

// Mã đề / số trang in ở đầu-cuối mỗi trang hay bị dính vào giữa câu: "B. Hình vẽ 4. Mã đề thi HK1A C. ..."
const RE_MA_DE_TRONG_CAU = /\s*(?:[-–—|]\s*)?M[ãa]\s*đề(?:\s*thi)?\s*[:.]?\s*(?=[A-Z0-9]*\d)[A-Z0-9]{2,6}\b/g;
const RE_SO_TRANG = /\s*(?:[-–—|]\s*)?(?:Trang|Page)\s*\d{1,3}\s*(?:\/|of)\s*\d{1,3}\b/gi;
const RE_TIEU_DE_PHAN_GIUA_DONG = /^(.*?\S)\s+((?:PHẦN|Phần|P\s*H\s*Ầ\s*N|P\s*h\s*ầ\s*n)\s*(?:I{1,3}|IV|\d)\s*[.:].*)$/;
// Nhãn hình đứng riêng một dòng ("Hình 1", "Hình vẽ 2.") là chú thích của hình, không thuộc đề bài
const RE_NHAN_HINH_RIENG = /^\s*(?:Hình(?:\s*vẽ)?|Hinh)\s*\d{1,2}\s*[.:]?\s*$/i;

export function lamSachDongDe(dong: string[], tuDong: number): string[] {
  const ra: string[] = [];
  dong.forEach((raw, i) => {
    if (i < tuDong) { ra.push(raw); return; }
    let l = raw.replace(RE_MA_DE_TRONG_CAU, ' ').replace(RE_SO_TRANG, ' ').replace(/[ ]{2,}/g, ' ').trim();
    if (!l) return;
    // tiêu đề phần bị dính cuối dòng trước đó: tách thành dòng riêng
    const m = RE_TIEU_DE_PHAN_GIUA_DONG.exec(l);
    if (m && !RE_CAU.test(l) && suyRaDangTuTieuDe(m[2])) {
      ra.push(m[1]);
      l = m[2];
    }
    ra.push(l);
  });
  return ra;
}

export function tachDe(textGoc: string): KetQuaTach {
  const text = chuanHoaVanBanDe(textGoc);
  const dongTho = text.split('\n');
  const dongDauTien = dongTho.findIndex((l) => RE_CAU.test(l));
  const dong = lamSachDongDe(dongTho, dongDauTien < 0 ? dongTho.length : dongDauTien);
  const canhBao: string[] = [];

  // 1. tìm điểm bắt đầu khu đáp án
  let chiSoKhoa = -1;
  let dauCauDauTien = -1;
  for (let i = 0; i < dong.length; i++) {
    if (dauCauDauTien < 0 && RE_CAU.test(dong[i])) dauCauDauTien = i;
    if (dauCauDauTien >= 0 && chiSoKhoa < 0 && dongLaKhoaDapAn(dong[i])) chiSoKhoa = i;
    if (chiSoKhoa >= 0 && dauCauDauTien >= 0) break;
  }
  let chiSoHet = dong.findIndex((l, i) => i > Math.max(dauCauDauTien, 0) && RE_HET.test(l));
  const cuoiDe = [chiSoKhoa, chiSoHet].filter((x) => x >= 0).reduce((a, b) => Math.min(a, b), dong.length);
  if (chiSoHet >= 0 && chiSoKhoa >= 0 && chiSoHet > chiSoKhoa) chiSoHet = -1;
  const phanDe = dong.slice(0, cuoiDe);
  const phanKhoa = chiSoKhoa >= 0 ? dong.slice(chiSoKhoa + 1).join('\n') : '';

  // 2. đầu đề
  const dauDong = dauCauDauTien >= 0 ? phanDe.slice(0, dauCauDauTien) : phanDe.slice(0, 15);
  const dau = trichThongTinDau(dauDong.filter((l) => !dongLaPhan(l)));

  // 3. chia câu theo "Câu N", gắn dạng từ tiêu đề phần
  interface Khoi { so: number; dong: string[]; dangPhan: DangCauHoi | null; nhan: string }
  const khoi: Khoi[] = [];
  let dangPhan: DangCauHoi | null = null;
  let hien: Khoi | null = null;
  for (let i = 0; i < phanDe.length && dauCauDauTien >= 0; i++) {
    const l = phanDe[i];
    const p = dongLaPhan(l);
    if (p) {
      dangPhan = p;
      hien = null;
      continue;
    }
    if (laTieuDePhan(l) && l.length < 320) {
      // tiêu đề phần không nhận ra dạng: giữ dạng cũ nhưng không gộp vào câu trước
      hien = null;
      continue;
    }
    const m = RE_CAU.exec(l);
    if (m) {
      hien = { so: +m[2], dong: [m[3]], dangPhan, nhan: l };
      khoi.push(hien);
    } else if (hien) {
      hien.dong.push(l);
    }
  }

  // đề đánh số kiểu "1." không có chữ Câu
  if (dauCauDauTien < 0) {
    let k = 1;
    let h: Khoi | null = null;
    for (const l of phanDe) {
      const p = dongLaPhan(l);
      if (p) { dangPhan = p; h = null; continue; }
      const m = new RegExp(`^\\s*${k}\\s*[.)]\\s+(.*)$`).exec(l);
      if (m) {
        h = { so: k, dong: [m[1]], dangPhan, nhan: l };
        khoi.push(h);
        k++;
      } else if (h) h.dong.push(l);
    }
    if (khoi.length >= 2) canhBao.push('Đề không có chữ "Câu"; đã nhận diện theo số thứ tự 1., 2., 3.');
  }

  // 4. khu đáp án
  const bang = phanTichBangDapAn(phanKhoa);
  const chiTiet = tachLoiGiaiChiTiet(phanKhoa);
  const coBangDapAn = bang.tong > 0 || chiTiet.size > 0;

  // 5. dựng từng câu
  const cau: CauTho[] = khoi.map((k) => {
    const ghiChu: string[] = [];
    // nhãn hình đứng riêng ("Hình 1") nằm trước các phương án: bỏ khỏi đề bài, nhớ là câu có hình
    const idxPhuongAn = k.dong.findIndex((l, i) => i > 0 && /^\s*\*?[A-Da-d]\s*[.)]/.test(l));
    const dongDeBai = k.dong.filter((l, i) => !(RE_NHAN_HINH_RIENG.test(l) && (idxPhuongAn < 0 || i < idxPhuongAn)));
    const soNhanHinh = k.dong.length - dongDeBai.length;
    let than = dongDeBai.join('\n').trim();
    const nguon = (k.nhan + '\n' + k.dong.slice(1).join('\n')).replace(/⟦ĐÚNG⟧/g, '').slice(0, TOI_DA_KY_TU_NGUON);
    const mucDo = mucDoTuNhan(k.nhan) ?? mucDoTuNhan(than);
    const diem = diemTuNhan(than);
    than = than.replace(/[(\[]\s*(NB|TH|VDC|VD)\s*[)\]]/gi, '').replace(/[(\[]\s*\d+(?:[.,]\d+)?\s*(?:điểm|đ)\s*[)\]]/gi, '').trim();

    // lời giải và đáp án ghi ngay trong câu
    let loiGiai = '';
    const mLg = /(?:^|\n)\s*(?:Lời giải|LỜI GIẢI|Giải|Hướng dẫn giải|HDG)\s*[:.\-]?\s*/.exec(than);
    if (mLg) {
      loiGiai = than.slice(mLg.index + mLg[0].length).trim();
      than = than.slice(0, mLg.index).trim();
    }
    let dapAnTrongCau = '';
    const mDa = /(?:^|\n)\s*(?:Đáp án|ĐÁP ÁN|ĐA|Chọn)\s*[:.\-]?\s*([^\n]+)\s*$/.exec(than);
    if (mDa) {
      dapAnTrongCau = mDa[1].trim();
      than = than.slice(0, mDa.index).trim();
    }

    const hinhSo: number[] = [];
    than = than.replace(/⟦HÌNH (\d+)⟧/g, (_m, n: string) => {
      hinhSo.push(+n);
      return ' ';
    });

    let dang: DangCauHoi = k.dangPhan ?? 'tu_luan';
    let dangTuPhan = !!k.dangPhan;
    let phuongAn: string[] = [];
    let dapAn = '';
    let doTinCay = 1;

    const thuABCD = tachPhuongAn(than, 'ABCD');
    const thuabcd = tachPhuongAn(than, 'abcd');

    const lamTN = () => {
      dang = 'nhieu_lua_chon';
      phuongAn = thuABCD.phuongAn;
      than = thuABCD.than;
      if (thuABCD.phuongAn.length < 4) {
        doTinCay -= 0.5;
        ghiChu.push(`Chỉ nhận ra ${thuABCD.phuongAn.length} phương án trắc nghiệm.`);
      }
      if (thuABCD.dungChi.length === 1) dapAn = 'ABCD'[thuABCD.dungChi[0]];
    };
    const lamDS = () => {
      dang = 'dung_sai';
      phuongAn = thuabcd.phuongAn.map((p, i) => `${'abcd'[i]}) ${p}`);
      than = thuabcd.than;
      if (thuabcd.phuongAn.length < 4) {
        doTinCay -= 0.5;
        ghiChu.push(`Chỉ nhận ra ${thuabcd.phuongAn.length} mệnh đề Đúng/Sai.`);
      }
      if (thuabcd.dungChi.length > 0) {
        dapAn = ['a', 'b', 'c', 'd'].map((l, i) => `${l}: ${thuabcd.dungChi.includes(i) ? 'Đúng' : 'Sai'}`).join(', ');
      }
    };

    if (k.dangPhan === 'nhieu_lua_chon') lamTN();
    else if (k.dangPhan === 'dung_sai') lamDS();
    else if (k.dangPhan === 'tra_loi_ngan' || k.dangPhan === 'tu_luan') {
      dang = k.dangPhan;
      if (thuABCD.daTimDuBon) ghiChu.push('Câu nằm trong phần tự luận/trả lời ngắn nhưng có 4 phương án A-D; kiểm tra lại dạng câu.');
      if (thuABCD.daTimDuBon) doTinCay -= 0.4;
    } else {
      // không có tiêu đề phần: đoán theo hình thức
      dangTuPhan = false;
      if (thuABCD.daTimDuBon) lamTN();
      else if (thuabcd.daTimDuBon) lamDS();
      else {
        const dapNgan = /^-?\d+(?:[.,]\d+)?$/.test(chuanHoaTraLoiNgan(dapAnTrongCau || ''));
        dang = dapNgan ? 'tra_loi_ngan' : 'tu_luan';
        doTinCay -= 0.3;
        ghiChu.push('Đề không có tiêu đề phần; dạng câu suy đoán theo hình thức.');
      }
    }

    // đáp án
    if (!dapAn && dapAnTrongCau) {
      if (dang === 'nhieu_lua_chon') dapAn = /\b([A-D])\b/i.exec(dapAnTrongCau)?.[1]?.toUpperCase() ?? '';
      else if (dang === 'dung_sai') dapAn = chuanHoaDungSai(dapAnTrongCau);
      else dapAn = chuanHoaTraLoiNgan(dapAnTrongCau);
    }
    if (!dapAn) {
      const m = bang[dang === 'tu_luan' ? 'tra_loi_ngan' : (dang as 'nhieu_lua_chon')]?.get(k.so);
      if (m && dang !== 'tu_luan') dapAn = m;
    }
    const ct = chiTiet.get(k.so);
    if (ct) {
      if (!dapAn && ct.chon && dang === 'nhieu_lua_chon') dapAn = ct.chon;
      if (!loiGiai) loiGiai = ct.loiGiai;
    }
    if (dang === 'nhieu_lua_chon' && dapAn) dapAn = dapAn.toUpperCase();
    if (!dapAn && dang !== 'tu_luan' && coBangDapAn) {
      ghiChu.push('Không tìm thấy đáp án của câu này trong bảng đáp án.');
      doTinCay -= 0.1;
    }

    // chất lượng
    if (than.replace(/\s/g, '').length < 12) {
      doTinCay -= 0.4;
      ghiChu.push('Phần đề bài rất ngắn hoặc trống.');
    }
    const phuongAnLaHinh = phuongAn.length >= 2 && phuongAn.every((p) => /^Hình(?:\s*vẽ)?\s*\d{1,2}\s*[.:]?$/i.test(p.replace(/^[a-d]\)\s*/, '').trim()));
    const nghiCoHinh = hinhSo.length === 0 && (NHAC_HINH.test(than) || soNhanHinh > 0 || phuongAnLaHinh);
    if (nghiCoHinh) ghiChu.push('Đề bài nhắc tới hình/đồ thị nhưng không thấy hình đính kèm.');

    return {
      so: k.so,
      dang,
      dangTuPhan,
      noiDung: than.replace(/⟦ĐÚNG⟧/g, '').replace(/[ \t]*\n[ \t]*/g, '\n').trim(),
      phuongAn,
      dapAn,
      loiGiai,
      mucDo,
      diem,
      hinhSo,
      nghiCoHinh,
      doTinCay: Math.max(0, Math.min(1, doTinCay)),
      ghiChu,
      nguon,
    };
  });

  // 6. kiểm tra tổng thể
  if (cau.length === 0) canhBao.push('Không nhận ra câu hỏi nào. Đề cần có chữ "Câu 1", "Câu 2"... ở đầu mỗi câu.');
  const dupe = new Map<string, number>();
  cau.forEach((c) => dupe.set(`${c.dang}|${c.so}`, (dupe.get(`${c.dang}|${c.so}`) ?? 0) + 1));
  const trung = [...dupe.entries()].filter(([, n]) => n > 1).map(([k]) => k.split('|')[1]);
  if (trung.length) canhBao.push(`Số câu bị trùng trong cùng một phần: ${[...new Set(trung)].join(', ')}.`);
  const theoPhan = new Map<string, number[]>();
  cau.forEach((c) => theoPhan.set(c.dang, [...(theoPhan.get(c.dang) ?? []), c.so]));
  for (const [d, ds] of theoPhan) {
    const s = [...ds].sort((a, b) => a - b);
    for (let i = 1; i < s.length; i++) {
      if (s[i] - s[i - 1] > 1) {
        canhBao.push(`Có thể thiếu câu giữa câu ${s[i - 1]} và câu ${s[i]} (phần ${d}).`);
        break;
      }
    }
  }
  if (cau.some((c) => c.hinhSo.length === 0 && c.nghiCoHinh)) canhBao.push('Một số câu nhắc tới hình nhưng không có hình đính kèm; hãy dùng PDF hoặc ảnh chụp để app nhìn thấy hình.');
  return { dau, cau, canhBao, coBangDapAn };
}
