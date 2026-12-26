// Đọc tệp .docx thành văn bản có LaTeX: giữ công thức Word (OMML) dưới dạng $...$, số thứ tự tự động
// ("Câu 1.", "A.", "a)"), chỉ số trên/dưới, bảng, và đánh dấu vị trí hình. Mammoth bỏ mất công thức nên
// không đủ cho đề Toán, Lí, Hóa.

import { docXml, thuocTinh, timCon, timTatCaCon, vanBanCua, type XNode } from './miniXml.ts';

// ---------- OMML → LaTeX ----------

const KY_HIEU: Record<string, string> = {
  α: '\\alpha', β: '\\beta', γ: '\\gamma', δ: '\\delta', ε: '\\varepsilon', ϵ: '\\epsilon', ζ: '\\zeta', η: '\\eta',
  θ: '\\theta', ϑ: '\\vartheta', ι: '\\iota', κ: '\\kappa', λ: '\\lambda', μ: '\\mu', ν: '\\nu', ξ: '\\xi', π: '\\pi',
  ρ: '\\rho', σ: '\\sigma', τ: '\\tau', υ: '\\upsilon', φ: '\\varphi', ϕ: '\\phi', χ: '\\chi', ψ: '\\psi', ω: '\\omega',
  Γ: '\\Gamma', Δ: '\\Delta', Θ: '\\Theta', Λ: '\\Lambda', Ξ: '\\Xi', Π: '\\Pi', Σ: '\\Sigma', Φ: '\\Phi', Ψ: '\\Psi', Ω: '\\Omega',
  '∞': '\\infty', '±': '\\pm', '∓': '\\mp', '×': '\\times', '÷': '\\div', '·': '\\cdot', '⋅': '\\cdot', '∙': '\\cdot',
  '≤': '\\leq', '≥': '\\geq', '⩽': '\\leq', '⩾': '\\geq', '≠': '\\neq', '≈': '\\approx', '≡': '\\equiv', '∼': '\\sim', '∝': '\\propto',
  '→': '\\to', '←': '\\leftarrow', '↔': '\\leftrightarrow', '⇒': '\\Rightarrow', '⇔': '\\Leftrightarrow', '⇐': '\\Leftarrow',
  '∈': '\\in', '∉': '\\notin', '⊂': '\\subset', '⊃': '\\supset', '⊆': '\\subseteq', '∪': '\\cup', '∩': '\\cap', '∅': '\\emptyset',
  '∀': '\\forall', '∃': '\\exists', '∂': '\\partial', '∇': '\\nabla', '√': '\\surd', '∠': '\\angle', '⊥': '\\perp', '∥': '\\parallel',
  '°': '^\\circ', '′': "'", '″': "''", '−': '-', '–': '-', '—': '-', ℓ: '\\ell', ħ: '\\hbar', '…': '\\ldots', '⋯': '\\cdots',
  '△': '\\triangle', '∴': '\\therefore', '∵': '\\because', '‰': '\\permil{}', '²': '^{2}', '³': '^{3}', '¹': '^{1}', '⁻': '^{-}',
  '½': '\\frac{1}{2}', '¼': '\\frac{1}{4}', '¾': '\\frac{3}{4}', '∑': '\\sum', '∏': '\\prod', '∫': '\\int', '∮': '\\oint',
  '\u00a0': '~', '\u2009': '\\,', '\u202f': '\\,',
};

const TEN_HAM = new Set(['sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'log', 'ln', 'lg', 'exp', 'lim', 'max', 'min', 'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh', 'det', 'dim', 'ker', 'gcd']);
const TEN_HAM_LATEX: Record<string, string> = { lg: '\\lg', tg: '\\tan', cotg: '\\cot' };

function thoatToan(ch: string): string {
  if (ch in KY_HIEU) return KY_HIEU[ch];
  switch (ch) {
    case '%': return '\\%';
    case '&': return '\\&';
    case '#': return '\\#';
    case '_': return '\\_';
    case '$': return '\\$';
    case '{': return '\\{';
    case '}': return '\\}';
    case '\\': return '\\backslash ';
    case '^': return '\\hat{}';
    case '~': return '\\sim ';
    default: return ch;
  }
}

function chuoiToan(s: string): string {
  // tên hàm đứng riêng thì thêm dấu \
  const trim = s.trim();
  if (TEN_HAM.has(trim) || trim in TEN_HAM_LATEX) return TEN_HAM_LATEX[trim] ?? `\\${trim}`;
  let out = '';
  for (const ch of s) {
    const k = thoatToan(ch);
    // lệnh LaTeX kết thúc bằng chữ cái cần dấu cách trước chữ hoặc số liền sau
    if (/\\[A-Za-z]+$/.test(out) && /^[A-Za-z0-9]/.test(k)) out += ' ';
    out += k;
  }
  return out;
}

function val(nut: XNode | undefined, ten: string): string | undefined {
  const c = timCon(nut, ten);
  return c ? c.attrs['m:val'] ?? '' : undefined;
}

function chuanDau(c: string | undefined, macDinh: string): string {
  const x = c === undefined ? macDinh : c;
  switch (x) {
    case '': return '.';
    case '{': return '\\{';
    case '}': return '\\}';
    case '‖': return '\\|';
    case '⟨': case '〈': return '\\langle ';
    case '⟩': case '〉': return '\\rangle ';
    case '⌊': return '\\lfloor ';
    case '⌋': return '\\rfloor ';
    case '⌈': return '\\lceil ';
    case '⌉': return '\\rceil ';
    default: return x;
  }
}

function bao(s: string): string {
  return `{${s}}`;
}

function conCuaE(nut: XNode | undefined, ten: string): string {
  const c = timCon(nut, ten);
  return c ? ommlCon(c.children) : '';
}

function ommlCon(ds: XNode[]): string {
  let out = '';
  for (const c of ds) out += ommlNut(c);
  return out;
}

function ommlNut(nut: XNode): string {
  switch (nut.name) {
    case '#text':
      return '';
    case 'm:r': {
      const t = timTatCaCon(nut, 'm:t').map(vanBanCua).join('');
      if (!t) return '';
      const phang = val(timCon(nut, 'm:rPr'), 'm:sty') === 'p';
      const k = chuoiToan(t);
      if (phang && /^[A-Za-z]{2,}$/.test(t.trim()) && !TEN_HAM.has(t.trim())) return `\\mathrm{${t}}`;
      return k;
    }
    case 'm:f': {
      const kieu = val(timCon(nut, 'm:fPr'), 'm:type');
      const tu = conCuaE(nut, 'm:num');
      const mau = conCuaE(nut, 'm:den');
      if (kieu === 'lin') return `${tu}/${mau}`;
      if (kieu === 'noBar') return `\\binom${bao(tu)}${bao(mau)}`;
      return `\\frac${bao(tu)}${bao(mau)}`;
    }
    case 'm:sSup':
      return `${bao(conCuaE(nut, 'm:e'))}^${bao(conCuaE(nut, 'm:sup'))}`;
    case 'm:sSub':
      return `${bao(conCuaE(nut, 'm:e'))}_${bao(conCuaE(nut, 'm:sub'))}`;
    case 'm:sSubSup':
      return `${bao(conCuaE(nut, 'm:e'))}_${bao(conCuaE(nut, 'm:sub'))}^${bao(conCuaE(nut, 'm:sup'))}`;
    case 'm:sPre':
      return `{}_${bao(conCuaE(nut, 'm:sub'))}^${bao(conCuaE(nut, 'm:sup'))}${conCuaE(nut, 'm:e')}`;
    case 'm:rad': {
      const an = val(timCon(nut, 'm:radPr'), 'm:degHide');
      const bac = conCuaE(nut, 'm:deg');
      const e = conCuaE(nut, 'm:e');
      return an === '1' || an === 'on' || !bac ? `\\sqrt${bao(e)}` : `\\sqrt[${bac}]${bao(e)}`;
    }
    case 'm:d': {
      const pr = timCon(nut, 'm:dPr');
      const dau = chuanDau(val(pr, 'm:begChr'), '(');
      const cuoi = chuanDau(val(pr, 'm:endChr'), ')');
      const phanCach = val(pr, 'm:sepChr') ?? '|';
      const es = timTatCaCon(nut, 'm:e');
      const mot = es.length === 1 ? timCon(es[0], 'm:eqArr') : undefined;
      if (mot && dau === '\\{' && cuoi === '.') {
        return `\\begin{cases} ${eqArrDong(mot).join(' \\\\ ')} \\end{cases}`;
      }
      const trong = es.map((e) => ommlCon(e.children)).join(phanCach === '' ? ' ' : ` ${phanCach} `);
      return `\\left${dau} ${trong} \\right${cuoi}`;
    }
    case 'm:nary': {
      const pr = timCon(nut, 'm:naryPr');
      const chr = val(pr, 'm:chr') ?? '∫';
      const lenh = chr === '∑' ? '\\sum' : chr === '∏' ? '\\prod' : chr === '∮' ? '\\oint' : chr === '∬' ? '\\iint' : '\\int';
      const subAn = val(pr, 'm:subHide');
      const supAn = val(pr, 'm:supHide');
      const sub = conCuaE(nut, 'm:sub');
      const sup = conCuaE(nut, 'm:sup');
      let s = lenh;
      if (subAn !== '1' && sub) s += `_${bao(sub)}`;
      if (supAn !== '1' && sup) s += `^${bao(sup)}`;
      return `${s} ${conCuaE(nut, 'm:e')}`;
    }
    case 'm:func': {
      const ten = vanBanCua(timCon(nut, 'm:fName') ?? { name: '#text', attrs: {}, children: [] }).trim();
      const e = conCuaE(nut, 'm:e');
      const fn = TEN_HAM_LATEX[ten] ?? (TEN_HAM.has(ten) ? `\\${ten}` : conCuaE(nut, 'm:fName'));
      return `${fn} ${e}`;
    }
    case 'm:limLow': {
      const e = conCuaE(nut, 'm:e');
      const lim = conCuaE(nut, 'm:lim');
      if (/^\\?(lim|max|min)$/.test(e.trim())) return `${e.trim().startsWith('\\') ? e.trim() : `\\${e.trim()}`}_${bao(lim)}`;
      return `\\underset${bao(lim)}${bao(e)}`;
    }
    case 'm:limUpp':
      return `\\overset${bao(conCuaE(nut, 'm:lim'))}${bao(conCuaE(nut, 'm:e'))}`;
    case 'm:acc': {
      const chr = val(timCon(nut, 'm:accPr'), 'm:chr') ?? '̂';
      const e = conCuaE(nut, 'm:e');
      const map: Record<string, string> = {
        '⃗': 'vec', '→': 'vec', '̅': 'overline', '¯': 'overline', '̇': 'dot', '̈': 'ddot', '˙': 'dot', '~': 'tilde', '̃': 'tilde', '̂': 'hat', '^': 'hat', '̌': 'check', '˘': 'breve',
      };
      return `\\${map[chr] ?? 'hat'}${bao(e)}`;
    }
    case 'm:bar': {
      const pos = val(timCon(nut, 'm:barPr'), 'm:pos');
      return pos === 'bot' ? `\\underline${bao(conCuaE(nut, 'm:e'))}` : `\\overline${bao(conCuaE(nut, 'm:e'))}`;
    }
    case 'm:borderBox':
      return `\\boxed${bao(conCuaE(nut, 'm:e'))}`;
    case 'm:eqArr':
      return `\\begin{aligned} ${eqArrDong(nut).join(' \\\\ ')} \\end{aligned}`;
    case 'm:m': {
      const hang = timTatCaCon(nut, 'm:mr').map((mr) => timTatCaCon(mr, 'm:e').map((e) => ommlCon(e.children)).join(' & '));
      return `\\begin{matrix} ${hang.join(' \\\\ ')} \\end{matrix}`;
    }
    case 'm:groupChr':
    case 'm:box':
    case 'm:phant':
    case 'm:e':
    case 'm:oMath':
    case 'm:oMathPara':
      return ommlCon(nut.children);
    case 'm:ctrlPr':
    case 'm:rPr':
      return '';
    default:
      return ommlCon(nut.children);
  }
}

function eqArrDong(eqArr: XNode): string[] {
  return timTatCaCon(eqArr, 'm:e').map((e) => ommlCon(e.children).replace(/&/g, ' & '));
}

/** Chuyển một nút m:oMath / m:oMathPara thành chuỗi LaTeX (không có dấu $). */
export function ommlSangLatex(nut: XNode): string {
  const s = ommlNut(nut)
    .replace(/\s{2,}/g, ' ')
    .trim();
  return s;
}

// ---------- đánh số tự động ----------

export interface CapDanhSo {
  dinhDang: string; // decimal, upperLetter, lowerLetter, upperRoman, lowerRoman, bullet, none
  mau: string; // "Câu %1." ...
  batDau: number;
}

export type BangDanhSo = Map<string, CapDanhSo[]>; // numId -> các cấp

function laMa(n: number, hoa: boolean): string {
  const ds: Array<[number, string]> = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
  let s = '';
  let k = n;
  for (const [v, t] of ds) while (k >= v) { s += t; k -= v; }
  return hoa ? s.toUpperCase() : s;
}

function chuCai(n: number, hoa: boolean): string {
  let s = '';
  let k = n;
  while (k > 0) {
    k -= 1;
    s = String.fromCharCode((hoa ? 65 : 97) + (k % 26)) + s;
    k = Math.floor(k / 26);
  }
  return s;
}

export function dinhDangSo(n: number, kieu: string): string {
  switch (kieu) {
    case 'upperLetter': return chuCai(n, true);
    case 'lowerLetter': return chuCai(n, false);
    case 'upperRoman': return laMa(n, true);
    case 'lowerRoman': return laMa(n, false);
    case 'bullet': return '•';
    case 'none': return '';
    default: return String(n);
  }
}

export function docNumbering(xml: string | undefined): BangDanhSo {
  const ra: BangDanhSo = new Map();
  if (!xml) return ra;
  let goc: XNode;
  try {
    goc = docXml(xml);
  } catch {
    return ra;
  }
  const numbering = timCon(goc, 'w:numbering');
  if (!numbering) return ra;
  const truuTuong = new Map<string, CapDanhSo[]>();
  for (const an of timTatCaCon(numbering, 'w:abstractNum')) {
    const id = thuocTinh(an, 'w:abstractNumId') ?? '';
    const cap: CapDanhSo[] = [];
    for (const lvl of timTatCaCon(an, 'w:lvl')) {
      const i = parseInt(thuocTinh(lvl, 'w:ilvl') ?? '0', 10) || 0;
      cap[i] = {
        dinhDang: thuocTinh(timCon(lvl, 'w:numFmt'), 'w:val') ?? 'decimal',
        mau: thuocTinh(timCon(lvl, 'w:lvlText'), 'w:val') ?? `%${i + 1}.`,
        batDau: parseInt(thuocTinh(timCon(lvl, 'w:start'), 'w:val') ?? '1', 10) || 1,
      };
    }
    truuTuong.set(id, cap);
  }
  for (const num of timTatCaCon(numbering, 'w:num')) {
    const numId = thuocTinh(num, 'w:numId') ?? '';
    const ab = thuocTinh(timCon(num, 'w:abstractNumId'), 'w:val') ?? '';
    const cap = truuTuong.get(ab);
    if (cap) ra.set(numId, cap.map((c) => ({ ...c })));
  }
  return ra;
}

// ---------- đọc document.xml ----------

export interface HinhDocx {
  stt: number;
  /** id quan hệ (rId) trong word/_rels/document.xml.rels */
  rId: string;
  /** đường dẫn trong gói, ví dụ word/media/image1.png (điền khi có rels) */
  duongDan?: string;
  loai: 'hinh' | 'cong_thuc_anh';
}

export interface KetQuaDocx {
  text: string;
  hinh: HinhDocx[];
  soCongThuc: number;
  soCongThucAnh: number;
  canhBao: string[];
}

export interface DauVaoDocx {
  documentXml: string;
  numberingXml?: string;
  relsXml?: string;
}

export function docRels(xml: string | undefined): Map<string, string> {
  const ra = new Map<string, string>();
  if (!xml) return ra;
  try {
    const goc = docXml(xml);
    const rs = timCon(goc, 'Relationships');
    for (const r of timTatCaCon(rs, 'Relationship')) {
      const id = r.attrs['Id'];
      const tg = r.attrs['Target'];
      if (id && tg && r.attrs['TargetMode'] !== 'External') ra.set(id, tg.startsWith('/') ? tg.slice(1) : `word/${tg}`.replace(/\/\.\//g, '/'));
    }
  } catch {
    // bỏ qua
  }
  return ra;
}

const TOI_DA_DOAN = 200_000;

export function docxXmlSangVanBan(vao: DauVaoDocx): KetQuaDocx {
  const canhBao: string[] = [];
  const hinh: HinhDocx[] = [];
  let soCongThuc = 0;
  let soCongThucAnh = 0;
  const rels = docRels(vao.relsXml);
  const danhSo = docNumbering(vao.numberingXml);
  const dem = new Map<string, number[]>(); // numId -> bộ đếm theo cấp

  let goc: XNode;
  try {
    goc = docXml(vao.documentXml);
  } catch (e) {
    return { text: '', hinh, soCongThuc, soCongThucAnh, canhBao: [`Không đọc được nội dung Word: ${(e as Error).message}`] };
  }
  const body = timCon(timCon(goc, 'w:document'), 'w:body');
  if (!body) return { text: '', hinh, soCongThuc, soCongThucAnh, canhBao: ['Tệp Word không có phần nội dung.'] };

  const themHinh = (rId: string, loai: HinhDocx['loai']): string => {
    const stt = hinh.length + 1;
    hinh.push({ stt, rId, duongDan: rels.get(rId), loai });
    if (loai === 'cong_thuc_anh') soCongThucAnh++;
    return loai === 'hinh' ? `⟦HÌNH ${stt}⟧` : `⟦CÔNG THỨC ẢNH ${stt}⟧`;
  };

  /** Hình vẽ bằng công cụ Shape/Canvas/Nhóm của Word: không có tệp ảnh, nhưng vẫn là một hình trong đề. */
  let soHinhShape = 0;
  const themHinhShape = (): string => {
    const stt = hinh.length + 1;
    hinh.push({ stt, rId: '', duongDan: undefined, loai: 'hinh' });
    soHinhShape++;
    return `⟦HÌNH ${stt}⟧`;
  };
  const laHinhVeBangShape = (nut: XNode): boolean => {
    if (timKiem(nut, (n) => n.name === 'wpg:wgp' || n.name === 'wpc:wpc' || n.name === 'v:group')) return true;
    const coHinhDon = timKiem(nut, (n) => /^(wps:wsp|v:shape|v:line|v:oval|v:rect|v:roundrect|v:polyline|v:curve|v:arc)$/.test(n.name));
    if (!coHinhDon) return false;
    // khung chữ (text box) bọc cả câu hỏi không phải là hình
    return !timKiem(nut, (n) => n.name === 'w:txbxContent' || n.name === 'v:textbox');
  };

  function nhanDanhSo(p: XNode): string {
    const numPr = timCon(timCon(p, 'w:pPr'), 'w:numPr');
    if (!numPr) return '';
    const numId = thuocTinh(timCon(numPr, 'w:numId'), 'w:val') ?? '';
    const ilvl = parseInt(thuocTinh(timCon(numPr, 'w:ilvl'), 'w:val') ?? '0', 10) || 0;
    const cap = danhSo.get(numId);
    if (!cap || numId === '0') return '';
    const bo = dem.get(numId) ?? [];
    for (let i = 0; i < ilvl; i++) if (bo[i] === undefined) bo[i] = (cap[i]?.batDau ?? 1);
    bo[ilvl] = bo[ilvl] === undefined ? (cap[ilvl]?.batDau ?? 1) : bo[ilvl] + 1;
    bo.length = ilvl + 1;
    dem.set(numId, bo);
    const c = cap[ilvl];
    if (!c || c.dinhDang === 'none') return '';
    if (c.dinhDang === 'bullet') return '';
    return c.mau.replace(/%([1-9])/g, (_m, d: string) => {
      const k = parseInt(d, 10) - 1;
      return dinhDangSo(bo[k] ?? cap[k]?.batDau ?? 1, cap[k]?.dinhDang ?? 'decimal');
    });
  }

  function chayRun(r: XNode): string {
    const rPr = timCon(r, 'w:rPr');
    const va = thuocTinh(timCon(rPr, 'w:vertAlign'), 'w:val');
    let s = '';
    for (const c of r.children) {
      switch (c.name) {
        case 'w:t':
        case 'w:delText':
          s += vanBanCua(c);
          break;
        case 'w:tab':
          s += '\t';
          break;
        case 'w:br':
        case 'w:cr':
          if (c.attrs['w:type'] !== 'page') s += '\n';
          break;
        case 'w:sym': {
          const ch = parseInt(c.attrs['w:char'] ?? '', 16);
          if (Number.isFinite(ch)) s += String.fromCodePoint(ch > 0xf000 ? ch - 0xf000 : ch);
          break;
        }
        case 'w:drawing':
        case 'w:pict': {
          const blip = timKiem(c, (n) => n.name === 'a:blip' && !!n.attrs['r:embed']) ?? timKiem(c, (n) => n.name === 'v:imagedata' && !!n.attrs['r:id']);
          const rid = blip?.attrs['r:embed'] ?? blip?.attrs['r:id'];
          if (rid) s += ' ' + themHinh(rid, 'hinh') + ' ';
          else if (laHinhVeBangShape(c)) s += ' ' + themHinhShape() + ' ';
          break;
        }
        case 'w:object': {
          const ole = timKiem(c, (n) => n.name === 'o:OLEObject');
          const prog = ole?.attrs['ProgID'] ?? '';
          const img = timKiem(c, (n) => n.name === 'v:imagedata' && !!n.attrs['r:id']);
          const rid = img?.attrs['r:id'];
          if (/equation|mathtype|dsmt/i.test(prog) && rid) s += ' ' + themHinh(rid, 'cong_thuc_anh') + ' ';
          else if (rid) s += ' ' + themHinh(rid, 'hinh') + ' ';
          break;
        }
        default:
          break;
      }
    }
    if (!s) return '';
    // chữ cái phương án A-D được gạch chân: thầy cô thường dùng để đánh dấu đáp án đúng
    const u = thuocTinh(timCon(rPr, 'w:u'), 'w:val');
    if (u && u !== 'none' && !va) {
      const m = /^(\s*)([A-D])(\s*[.)])?(\s|$)/.exec(s);
      if (m && (m[3] || s.trim().length <= 1)) return `${m[1]}${m[2]}${m[3] ?? ''}⟦ĐÚNG⟧${s.slice(m[0].length - m[4].length)}`;
    }
    if (va === 'superscript' && s.trim()) return `$^{${s}}$`;
    if (va === 'subscript' && s.trim()) return `$_{${s}}$`;
    return s;
  }

  function chayAlt(ac: XNode): string {
    const choice = timCon(ac, 'mc:Choice');
    return chayCon(choice ? choice.children : []);
  }

  function chayCon(ds: XNode[]): string {
    let s = '';
    for (const c of ds) s += chayNut(c);
    return s;
  }

  function chayNut(c: XNode): string {
    switch (c.name) {
      case 'w:r':
        return chayRun(c);
      case 'w:hyperlink':
      case 'w:ins':
      case 'w:smartTag':
      case 'w:sdt':
      case 'w:sdtContent':
      case 'w:fldSimple':
      case 'w:customXml':
        return chayCon(c.children);
      case 'w:del':
        return '';
      case 'mc:AlternateContent':
        return chayAlt(c);
      case 'm:oMath':
      case 'm:oMathPara': {
        const caNhieu = c.name === 'm:oMathPara' ? timTatCaCon(c, 'm:oMath') : [c];
        const phan = caNhieu.map((x) => ommlSangLatex(x)).filter(Boolean);
        soCongThuc += phan.length;
        return phan.map((x) => `$${x}$`).join(' ');
      }
      default:
        return '';
    }
  }

  function chayDoan(p: XNode): string {
    const nhan = nhanDanhSo(p);
    const noi = chayCon(p.children.filter((x) => x.name !== 'w:pPr'));
    // ghép công thức liền nhau: "$a$$b$" -> "$a b$" tránh đứt công thức
    const gon = noi.replace(/\$\s*\$/g, ' ').replace(/⟦ĐÚNG⟧(\s*[.)])/g, '$1⟦ĐÚNG⟧');
    const kq = (nhan ? nhan + ' ' : '') + gon;
    return kq.replace(/[ \u00a0]+$/g, '');
  }

  function chayKhoi(ds: XNode[], dong: string[]): void {
    for (const c of ds) {
      if (dong.length > TOI_DA_DOAN) return;
      if (c.name === 'w:p') dong.push(chayDoan(c));
      else if (c.name === 'w:tbl') {
        for (const tr of timTatCaCon(c, 'w:tr')) {
          const o = timTatCaCon(tr, 'w:tc').map((tc) => {
            const d: string[] = [];
            chayKhoi(tc.children, d);
            return d.join(' ').replace(/\s+/g, ' ').trim();
          });
          dong.push(o.join('\t'));
        }
      } else if (c.name === 'w:sdt') {
        const nd = timCon(c, 'w:sdtContent');
        if (nd) chayKhoi(nd.children, dong);
      }
    }
  }

  const dong: string[] = [];
  chayKhoi(body.children, dong);
  if (dong.length > TOI_DA_DOAN) canhBao.push('Tệp Word rất dài, chỉ đọc phần đầu.');
  if (soCongThucAnh > 0) {
    canhBao.push(
      `Có ${soCongThucAnh} công thức MathType dạng ảnh. App không đọc được loại này từ Word; hãy lưu tệp thành PDF hoặc chụp ảnh trang để Gemini đọc công thức.`,
    );
  }
  if (soHinhShape > 0) {
    canhBao.push(
      `Có ${soHinhShape} hình vẽ bằng công cụ Shape/Canvas của Word (không có tệp ảnh). Hãy tải kèm bản PDF của đề (Word: Lưu thành PDF) để app quét hình từ ảnh trang.`,
    );
  }
  const text = dong
    .join('\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { text, hinh, soCongThuc, soCongThucAnh, canhBao };
}

function timKiem(nut: XNode, dk: (n: XNode) => boolean): XNode | undefined {
  if (dk(nut)) return nut;
  for (const c of nut.children) {
    const r = timKiem(c, dk);
    if (r) return r;
  }
  return undefined;
}

// ---------- đọc cả tệp .docx (zip) ----------

export interface AnhDocx {
  stt: number;
  ten: string;
  mimeType: string;
  /** base64 không có tiền tố data: */
  data: string;
}

export interface KetQuaTepDocx extends KetQuaDocx {
  anh: AnhDocx[];
}

const MIME_ANH: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };
export const TOI_DA_ANH_DOCX = 30;
export const TOI_DA_BYTE_ANH_DOCX = 4_000_000;

export async function docTepDocx(buf: ArrayBuffer | Uint8Array): Promise<KetQuaTepDocx> {
  const JSZip = (await import('jszip')).default;
  let zip: Awaited<ReturnType<typeof JSZip.loadAsync>>;
  try {
    zip = await JSZip.loadAsync(buf);
  } catch {
    throw new Error('Tệp không phải Word (.docx) hợp lệ. Nếu là .doc cũ, hãy mở bằng Word và lưu lại thành .docx hoặc PDF.');
  }
  const doc = zip.file('word/document.xml');
  if (!doc) throw new Error('Tệp không phải Word (.docx) hợp lệ: thiếu word/document.xml.');
  const documentXml = await doc.async('string');
  const numberingXml = (await zip.file('word/numbering.xml')?.async('string')) ?? undefined;
  const relsXml = (await zip.file('word/_rels/document.xml.rels')?.async('string')) ?? undefined;
  const kq = docxXmlSangVanBan({ documentXml, numberingXml, relsXml });
  const anh: AnhDocx[] = [];
  let boQua = 0;
  for (const h of kq.hinh) {
    if (!h.duongDan) continue;
    const ext = h.duongDan.split('.').pop()?.toLowerCase() ?? '';
    const mime = MIME_ANH[ext];
    if (!mime) {
      boQua++;
      continue;
    }
    if (anh.length >= TOI_DA_ANH_DOCX) {
      boQua++;
      continue;
    }
    const f = zip.file(h.duongDan);
    if (!f) continue;
    const data = await f.async('base64');
    if (data.length * 0.75 > TOI_DA_BYTE_ANH_DOCX) {
      boQua++;
      continue;
    }
    anh.push({ stt: h.stt, ten: h.duongDan.split('/').pop() ?? `hinh${h.stt}`, mimeType: mime, data });
  }
  const canhBao = [...kq.canhBao];
  if (boQua > 0) canhBao.push(`${boQua} hình trong Word không đính kèm được (định dạng EMF/WMF, quá lớn hoặc quá nhiều). Vị trí hình vẫn được đánh dấu trong đề; hãy tải kèm bản PDF của đề để app quét hình từ ảnh trang.`);
  return { ...kq, anh, canhBao };
}
