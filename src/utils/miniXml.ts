// Bộ đọc XML nhỏ, không phụ thuộc thư viện, chạy được cả trình duyệt lẫn Node.
// Dùng để đọc word/document.xml của tệp .docx. Không hỗ trợ DTD (bỏ qua <!DOCTYPE>), không giải entity ngoài.

export interface XNode {
  name: string; // "w:p", "m:oMath"... ; nút chữ có name = "#text"
  attrs: Record<string, string>;
  children: XNode[];
  text?: string;
}

export const GIOI_HAN_XML_KY_TU = 30_000_000;
const GIOI_HAN_DO_SAU = 256;

const ENTITY: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

export function giaiEntity(s: string): string {
  if (!s.includes('&')) return s;
  return s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return '';
      try {
        return String.fromCodePoint(code);
      } catch {
        return '';
      }
    }
    return ENTITY[e] ?? m;
  });
}

export function docXml(xml: string): XNode {
  if (typeof xml !== 'string') throw new Error('XML không hợp lệ.');
  if (xml.length > GIOI_HAN_XML_KY_TU) throw new Error('Tệp XML quá lớn.');
  const goc: XNode = { name: '#root', attrs: {}, children: [] };
  const nganXep: XNode[] = [goc];
  let i = 0;
  const n = xml.length;
  while (i < n) {
    const lt = xml.indexOf('<', i);
    if (lt < 0) {
      const t = xml.slice(i);
      if (t.trim()) nganXep[nganXep.length - 1].children.push({ name: '#text', attrs: {}, children: [], text: giaiEntity(t) });
      break;
    }
    if (lt > i) {
      const t = xml.slice(i, lt);
      // giữ khoảng trắng: w:t xml:space="preserve" cần nguyên văn
      nganXep[nganXep.length - 1].children.push({ name: '#text', attrs: {}, children: [], text: giaiEntity(t) });
    }
    if (xml.startsWith('<!--', lt)) {
      const e = xml.indexOf('-->', lt + 4);
      i = e < 0 ? n : e + 3;
      continue;
    }
    if (xml.startsWith('<![CDATA[', lt)) {
      const e = xml.indexOf(']]>', lt + 9);
      const t = xml.slice(lt + 9, e < 0 ? n : e);
      nganXep[nganXep.length - 1].children.push({ name: '#text', attrs: {}, children: [], text: t });
      i = e < 0 ? n : e + 3;
      continue;
    }
    if (xml.startsWith('<?', lt)) {
      const e = xml.indexOf('?>', lt + 2);
      i = e < 0 ? n : e + 2;
      continue;
    }
    if (xml.startsWith('<!', lt)) {
      const e = xml.indexOf('>', lt + 2);
      i = e < 0 ? n : e + 1;
      continue;
    }
    // thẻ đóng
    if (xml[lt + 1] === '/') {
      const e = xml.indexOf('>', lt + 2);
      const ten = xml.slice(lt + 2, e < 0 ? n : e).trim();
      if (nganXep.length > 1 && nganXep[nganXep.length - 1].name === ten) nganXep.pop();
      else {
        // thẻ đóng lạc: tìm lên trên, nếu không có thì bỏ qua
        const k = nganXep.map((x) => x.name).lastIndexOf(ten);
        if (k > 0) nganXep.length = k;
      }
      i = e < 0 ? n : e + 1;
      continue;
    }
    // thẻ mở: tìm dấu > không nằm trong chuỗi thuộc tính
    let j = lt + 1;
    let trich: string | null = null;
    while (j < n) {
      const c = xml[j];
      if (trich) {
        if (c === trich) trich = null;
      } else if (c === '"' || c === "'") trich = c;
      else if (c === '>') break;
      j++;
    }
    let ben = xml.slice(lt + 1, j);
    const tuDong = ben.endsWith('/');
    if (tuDong) ben = ben.slice(0, -1);
    const m = /^([^\s/>]+)/.exec(ben);
    if (!m) {
      i = j + 1;
      continue;
    }
    const nut: XNode = { name: m[1], attrs: {}, children: [] };
    const reAttr = /([^\s=]+)\s*=\s*("([^"]*)"|'([^']*)')/g;
    let ma: RegExpExecArray | null;
    const phanThuocTinh = ben.slice(m[0].length);
    while ((ma = reAttr.exec(phanThuocTinh))) nut.attrs[ma[1]] = giaiEntity(ma[3] ?? ma[4] ?? '');
    nganXep[nganXep.length - 1].children.push(nut);
    if (!tuDong) {
      if (nganXep.length >= GIOI_HAN_DO_SAU) throw new Error('XML lồng quá sâu.');
      nganXep.push(nut);
    }
    i = j + 1;
  }
  return goc;
}

export function timCon(nut: XNode | undefined, ten: string): XNode | undefined {
  return nut?.children.find((c) => c.name === ten);
}

export function timTatCaCon(nut: XNode | undefined, ten: string): XNode[] {
  return nut ? nut.children.filter((c) => c.name === ten) : [];
}

export function vanBanCua(nut: XNode): string {
  if (nut.name === '#text') return nut.text ?? '';
  return nut.children.map(vanBanCua).join('');
}

export function thuocTinh(nut: XNode | undefined, ten: string): string | undefined {
  return nut?.attrs[ten];
}
