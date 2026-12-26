import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import type {
  CauHoi,
  ChuDeTaiLieu,
  DangCauHoi,
  DongBangDacTa,
  DongMaTran,
  KetQuaKiemTraMaTran,
  MucDo,
  PhanCauTrucDe,
  SoLuongMucDo,
} from '../types/exam.ts';
import {
  DANH_SACH_DANG_CAU_HO,
  NHAN_DANG_CAU_HO,
} from './questionSchema.ts';
import {
  kiemTraMaTranDeThi,
  layDanhSachMucDoTheoSoLuong,
  MA_DANG_NGAN,
  taoBangDacTa,
  taoOMaTranRong,
  taoTaiLieuWordHoanChinh,
} from './matrixExam.ts';
import { TY_LE_DUNG_SAI_THEO_SO_Y } from './gradingStats.ts';

export const HEADER_TEMPLATE_STORAGE_KEY = 'rade_toan_li_hoa_header_v1';

export interface ThongTinDauTrang {
  soGD: string;
  truong: string;
  tenDe: string;
  namHoc: string;
  monLop: string;
  thoiGian: string;
  ghiChu: string;
}

export const MAU_DAU_TRANG_MAC_DINH: ThongTinDauTrang = {
  soGD: 'SỞ GD&ĐT',
  truong: 'TRƯỜNG THPT ...',
  tenDe: 'KIỂM TRA ĐỊNH KÌ',
  namHoc: '2026 - 2027',
  monLop: 'Vật lí - Lớp 10',
  thoiGian: '45 phút (không kể thời gian phát đề)',
  ghiChu: 'Thí sinh không được sử dụng tài liệu. Giám thị không giải thích gì thêm.',
};

export function docMauDauTrang(): ThongTinDauTrang {
  try {
    const raw = localStorage.getItem(HEADER_TEMPLATE_STORAGE_KEY);
    if (!raw) return { ...MAU_DAU_TRANG_MAC_DINH };
    const parsed = JSON.parse(raw) as Partial<ThongTinDauTrang>;
    return {
      soGD: typeof parsed.soGD === 'string' ? parsed.soGD : MAU_DAU_TRANG_MAC_DINH.soGD,
      truong: typeof parsed.truong === 'string' ? parsed.truong : MAU_DAU_TRANG_MAC_DINH.truong,
      tenDe: typeof parsed.tenDe === 'string' ? parsed.tenDe : MAU_DAU_TRANG_MAC_DINH.tenDe,
      namHoc: typeof parsed.namHoc === 'string' ? parsed.namHoc : MAU_DAU_TRANG_MAC_DINH.namHoc,
      monLop: typeof parsed.monLop === 'string' ? parsed.monLop : MAU_DAU_TRANG_MAC_DINH.monLop,
      thoiGian: typeof parsed.thoiGian === 'string' ? parsed.thoiGian : MAU_DAU_TRANG_MAC_DINH.thoiGian,
      ghiChu: typeof parsed.ghiChu === 'string' ? parsed.ghiChu : MAU_DAU_TRANG_MAC_DINH.ghiChu,
    };
  } catch {
    return { ...MAU_DAU_TRANG_MAC_DINH };
  }
}

export function luuMauDauTrang(mau: ThongTinDauTrang): void {
  try {
    localStorage.setItem(HEADER_TEMPLATE_STORAGE_KEY, JSON.stringify(mau));
  } catch {
    // ignore storage errors
  }
}

export function khoiPhucMauDauTrang(): ThongTinDauTrang {
  const macDinh = { ...MAU_DAU_TRANG_MAC_DINH };
  try {
    localStorage.removeItem(HEADER_TEMPLATE_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
  return macDinh;
}

export interface ThongTinDeHoSo {
  mon: string;
  lop: string;
  soMucDo?: SoLuongMucDo;
  phanCauTruc: Record<DangCauHoi, PhanCauTrucDe>;
  chuDeList?: ChuDeTaiLieu[];
  rows?: DongMaTran[];
}

export interface BacDiemDungSai {
  soYDung: number;
  diem: number;
}

export interface MucHuongDanCham {
  thuTu: number;
  dang: DangCauHoi;
  mucDo: MucDo;
  diemToiDa: number;
  dapAn: string;
  loiGiai: string;
  ghiChuCham: string;
}

export interface KetQuaKiemTraHoSo {
  hopLe: boolean;
  chanXuat: boolean;
  loi: string[];
  canhBao: string[];
  tongDiem: number;
  cauThieuDapAn: number[];
}

export interface HoSoDe {
  dauTrang: ThongTinDauTrang;
  mon: string;
  lop: string;
  soMucDo: SoLuongMucDo;
  phanCauTruc: Record<DangCauHoi, PhanCauTrucDe>;
  chuDeList: ChuDeTaiLieu[];
  rows: DongMaTran[];
  kiemTraMaTran: KetQuaKiemTraMaTran;
  banDacTa: DongBangDacTa[];
  deThi: Array<{ thuTu: number; cauHoi: CauHoi; diemToiDa: number }>;
  huongDanCham: MucHuongDanCham[];
  bangDiemDungSai: BacDiemDungSai[];
  tongDiem: number;
  kiemTraXuat: KetQuaKiemTraHoSo;
}

function round2(x: number): number {
  return Math.round(x * 100) / 100;
}

function sapXepCauTheoPhan(cauHoi: CauHoi[]): CauHoi[] {
  const out: CauHoi[] = [];
  for (const dang of DANH_SACH_DANG_CAU_HO) {
    for (const q of cauHoi) {
      if (q.dang === dang) out.push(q);
    }
  }
  return out;
}

/** Tự suy ra danh sách chủ đề + ma trận từ câu hỏi khi xuất từ luồng Soạn nhanh / Trộn đề. */
export function suyRaMaTranTuCauHoi(
  cauHoi: CauHoi[],
  soMucDo: SoLuongMucDo = 4,
): { chuDeList: ChuDeTaiLieu[]; rows: DongMaTran[] } {
  const activeLevels = layDanhSachMucDoTheoSoLuong(soMucDo);
  const byTopic = new Map<string, { title: string; cells: Record<MucDo, Record<DangCauHoi, number>> }>();

  for (const q of cauHoi) {
    const title = (q.lessonTitle || q.nguonTaiLieu || 'Nội dung tổng hợp').trim();
    const key = title.toLowerCase();
    let entry = byTopic.get(key);
    if (!entry) {
      const cells = {
        'Nhận biết': taoOMaTranRong(),
        'Thông hiểu': taoOMaTranRong(),
        'Vận dụng': taoOMaTranRong(),
        'Vận dụng cao': taoOMaTranRong(),
      };
      entry = { title, cells };
      byTopic.set(key, entry);
    }
    const targetLevel: MucDo = activeLevels.includes(q.mucDo)
      ? q.mucDo
      : activeLevels[activeLevels.length - 1];
    entry.cells[targetLevel][q.dang] = (entry.cells[targetLevel][q.dang] || 0) + 1;
  }

  const chuDeList: ChuDeTaiLieu[] = [];
  const rows: DongMaTran[] = [];
  let idx = 1;
  for (const entry of byTopic.values()) {
    const id = `auto_cd_${idx}`;
    const maChuDe = `CĐ${idx}`;
    chuDeList.push({
      id,
      maChuDe,
      tenChuDe: entry.title,
      yeuCauCanDat: `Hiểu và vận dụng kiến thức về ${entry.title}`,
      congThuc: '',
      daiLuong: '',
      dangBaiThuongGap: '',
    });
    rows.push({
      chuDeId: id,
      maChuDe,
      tenChuDe: entry.title,
      oTheoMucDo: entry.cells,
    });
    idx++;
  }

  return { chuDeList, rows };
}

/**
 * Kiểm tra trước khi xuất hồ sơ đề theo CV 7991:
 * - Tổng điểm phải bằng 10
 * - Số câu và điểm từng dạng khớp cấu trúc đã chọn
 * - Câu chưa có đáp án thì chặn xuất và chỉ rõ số thứ tự câu
 */
export function kiemTraTruocKhiXuatHoSo(
  cauHoi: CauHoi[],
  phanCauTruc: Record<DangCauHoi, PhanCauTrucDe>,
): KetQuaKiemTraHoSo {
  const loi: string[] = [];
  const canhBao: string[] = [];
  const ordered = sapXepCauTheoPhan(cauHoi);

  if (ordered.length === 0) {
    return {
      hopLe: false,
      chanXuat: true,
      loi: ['Chưa có câu hỏi nào để xuất hồ sơ đề.'],
      canhBao: [],
      tongDiem: 0,
      cauThieuDapAn: [],
    };
  }

  const tongDiem = round2(
    DANH_SACH_DANG_CAU_HO.reduce(
      (sum, dang) => sum + Number(phanCauTruc[dang]?.diemPhan || 0),
      0,
    ),
  );

  if (Math.abs(tongDiem - 10) > 0.01) {
    loi.push(`Tổng điểm cấu trúc hiện tại là ${String(tongDiem).replace('.', ',')} (cần đúng bằng 10 điểm).`);
  }

  for (const dang of DANH_SACH_DANG_CAU_HO) {
    const expected = Math.max(0, Math.floor(Number(phanCauTruc[dang]?.soCau || 0)));
    const actual = ordered.filter((q) => q.dang === dang).length;
    const diem = Number(phanCauTruc[dang]?.diemPhan || 0);
    if (expected !== actual) {
      loi.push(
        `${NHAN_DANG_CAU_HO[dang]}: đề có ${actual} câu nhưng cấu trúc đặt ${expected} câu.`,
      );
    }
    if (actual > 0 && diem <= 0) {
      canhBao.push(`${NHAN_DANG_CAU_HO[dang]} có ${actual} câu nhưng điểm phần đang là 0.`);
    }
  }

  const cauThieuDapAn: number[] = [];
  ordered.forEach((q, idx) => {
    const hasAns = Boolean((q.dapAn || '').trim());
    const hasEssaySol = q.dang === 'tu_luan' && Boolean((q.loiGiai || '').trim());
    if (!hasAns && !hasEssaySol) {
      cauThieuDapAn.push(idx + 1);
    }
  });

  if (cauThieuDapAn.length > 0) {
    loi.push(
      `Thiếu đáp án ở câu: ${cauThieuDapAn.map((n) => `Câu ${n}`).join(', ')}. Vui lòng bổ sung trước khi xuất hồ sơ.`,
    );
  }

  return {
    hopLe: loi.length === 0,
    chanXuat: cauThieuDapAn.length > 0 || ordered.length === 0 || loi.length > 0,
    loi,
    canhBao,
    tongDiem,
    cauThieuDapAn,
  };
}

/**
 * Hàm chung tạo đủ 5 phần hồ sơ đề kiểm tra theo Công văn 7991/BGDĐT-GDTrH:
 * (1) Ma trận, (2) Bản đặc tả, (3) Đề, (4) Đáp án, (5) Hướng dẫn chấm.
 */
export function taoHoSoDe(
  cauHoi: CauHoi[],
  thongTinDe: ThongTinDeHoSo,
  mauDauTrang: ThongTinDauTrang = MAU_DAU_TRANG_MAC_DINH,
): HoSoDe {
  const soMucDo: SoLuongMucDo = thongTinDe.soMucDo ?? 4;
  const ordered = sapXepCauTheoPhan(cauHoi);
  const autoMatrix =
    thongTinDe.rows && thongTinDe.rows.length > 0 && thongTinDe.chuDeList && thongTinDe.chuDeList.length > 0
      ? { chuDeList: thongTinDe.chuDeList, rows: thongTinDe.rows }
      : suyRaMaTranTuCauHoi(ordered, soMucDo);

  const kiemTraMaTran = kiemTraMaTranDeThi(
    autoMatrix.rows,
    soMucDo,
    thongTinDe.phanCauTruc,
  );

  const banDacTa = taoBangDacTa(
    autoMatrix.chuDeList,
    autoMatrix.rows,
    soMucDo,
    thongTinDe.phanCauTruc,
    ordered,
  );

  const perQPoints: Record<DangCauHoi, number> = {
    nhieu_lua_chon: 0,
    dung_sai: 0,
    tra_loi_ngan: 0,
    tu_luan: 0,
  };
  for (const dang of DANH_SACH_DANG_CAU_HO) {
    const part = thongTinDe.phanCauTruc[dang];
    const countInExam = ordered.filter((q) => q.dang === dang).length;
    const denom = part && part.soCau > 0 ? part.soCau : countInExam;
    perQPoints[dang] = denom > 0 ? round2(Number(part?.diemPhan || 0) / denom) : 0;
  }

  const deThi = ordered.map((q, idx) => ({
    thuTu: idx + 1,
    cauHoi: q,
    diemToiDa: perQPoints[q.dang],
  }));

  const bangDiemDungSai: BacDiemDungSai[] = [1, 2, 3, 4].map((soYDung) => ({
    soYDung,
    diem: TY_LE_DUNG_SAI_THEO_SO_Y[soYDung] ?? 0,
  }));

  const huongDanCham: MucHuongDanCham[] = deThi.map(({ thuTu, cauHoi: q, diemToiDa }) => {
    let ghiChuCham = `Đúng đạt ${String(diemToiDa).replace('.', ',')} điểm; sai hoặc bỏ trống 0 điểm.`;
    if (q.dang === 'dung_sai') {
      ghiChuCham = `Chấm theo bậc CV 7991 (mỗi câu tối đa ${String(diemToiDa).replace('.', ',')} điểm): 1 ý đúng = ${String(round2(diemToiDa * TY_LE_DUNG_SAI_THEO_SO_Y[1])).replace('.', ',')} đ; 2 ý = ${String(round2(diemToiDa * TY_LE_DUNG_SAI_THEO_SO_Y[2])).replace('.', ',')} đ; 3 ý = ${String(round2(diemToiDa * TY_LE_DUNG_SAI_THEO_SO_Y[3])).replace('.', ',')} đ; 4 ý = ${String(round2(diemToiDa * TY_LE_DUNG_SAI_THEO_SO_Y[4])).replace('.', ',')} đ.`;
    } else if (q.dang === 'tu_luan') {
      ghiChuCham = `Tối đa ${String(diemToiDa).replace('.', ',')} điểm. Chấm theo từng bước/ý đúng trong lời giải; cách giải khác đúng vẫn cho điểm tối đa.`;
    }
    return {
      thuTu,
      dang: q.dang,
      mucDo: q.mucDo,
      diemToiDa,
      dapAn: q.dapAn,
      loiGiai: q.loiGiai,
      ghiChuCham,
    };
  });

  const kiemTraXuat = kiemTraTruocKhiXuatHoSo(ordered, thongTinDe.phanCauTruc);

  return {
    dauTrang: { ...mauDauTrang },
    mon: thongTinDe.mon,
    lop: thongTinDe.lop,
    soMucDo,
    phanCauTruc: thongTinDe.phanCauTruc,
    chuDeList: autoMatrix.chuDeList,
    rows: autoMatrix.rows,
    kiemTraMaTran,
    banDacTa,
    deThi,
    huongDanCham,
    bangDiemDungSai,
    tongDiem: kiemTraXuat.tongDiem,
    kiemTraXuat,
  };
}

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Xuất HTML (.doc cũ) tái sử dụng taoTaiLieuWordHoanChinh và bổ sung đầu trang tùy chỉnh + Phần V Hướng dẫn chấm. */
export function xuatHoSoHtml(hoSo: HoSoDe): string {
  const baseHtml = taoTaiLieuWordHoanChinh({
    tieuDe: hoSo.dauTrang.tenDe || `ĐỀ KIỂM TRA MÔN ${hoSo.mon.toUpperCase()}`,
    mon: hoSo.mon,
    lop: hoSo.lop,
    chuDeList: hoSo.chuDeList,
    rows: hoSo.rows,
    soMucDo: hoSo.soMucDo,
    phanCauTruc: hoSo.phanCauTruc,
    kiemTra: hoSo.kiemTraMaTran,
    bangDacTa: hoSo.banDacTa,
    questions: hoSo.deThi.map((d) => d.cauHoi),
  });

  const headerHtml = `
    <table style="border:none; margin-bottom:12px;">
      <tr>
        <td style="border:none; width:45%; text-align:center;">
          <div>${escapeHtml(hoSo.dauTrang.soGD)}</div>
          <div><strong>${escapeHtml(hoSo.dauTrang.truong)}</strong></div>
        </td>
        <td style="border:none; width:55%; text-align:center;">
          <div><strong>${escapeHtml(hoSo.dauTrang.tenDe)}</strong></div>
          <div>Năm học: ${escapeHtml(hoSo.dauTrang.namHoc)}</div>
          <div>Môn/Lớp: ${escapeHtml(hoSo.dauTrang.monLop)}</div>
          <div><em>Thời gian làm bài: ${escapeHtml(hoSo.dauTrang.thoiGian)}</em></div>
        </td>
      </tr>
    </table>
    <p style="font-style:italic; font-size:12px;">${escapeHtml(hoSo.dauTrang.ghiChu)}</p>
  `;

  const tfTableHtml = `
    <h2>V. HƯỚNG DẪN CHẤM &amp; BIỂU ĐIỂM (Theo Công văn 7991/BGDĐT-GDTrH)</h2>
    <p><strong>Bảng quy đổi điểm câu Đúng / Sai (tỉ lệ trên điểm tối đa của mỗi câu):</strong></p>
    <table>
      <thead><tr><th>Số ý đúng</th><th>1 ý</th><th>2 ý</th><th>3 ý</th><th>4 ý</th></tr></thead>
      <tbody><tr>
        <td><strong>Điểm / tỉ lệ</strong></td>
        ${hoSo.bangDiemDungSai.map((b) => `<td>${String(b.diem).replace('.', ',')}</td>`).join('')}
      </tr></tbody>
    </table>
    <table>
      <thead><tr><th>Câu</th><th>Dạng</th><th>Điểm tối đa</th><th>Đáp án</th><th>Hướng dẫn chấm</th></tr></thead>
      <tbody>
        ${hoSo.huongDanCham
          .map(
            (m) => `<tr>
              <td>Câu ${m.thuTu}</td>
              <td>${escapeHtml(NHAN_DANG_CAU_HO[m.dang])}</td>
              <td>${String(m.diemToiDa).replace('.', ',')}</td>
              <td><strong>${escapeHtml(m.dapAn || 'Theo lời giải')}</strong></td>
              <td>${escapeHtml(m.ghiChuCham)}${m.dang === 'tu_luan' && m.loiGiai ? `<br/><em>Nội dung: ${escapeHtml(m.loiGiai)}</em>` : ''}</td>
            </tr>`,
          )
          .join('')}
      </tbody>
    </table>
  `;

  return baseHtml
    .replace('<body>', `<body>\n${headerHtml}`)
    .replace('</body>', `${tfTableHtml}\n</body>`);
}

function makeCell(text: string, opts: { bold?: boolean; bg?: string; align?: (typeof AlignmentType)[keyof typeof AlignmentType] } = {}): TableCell {
  return new TableCell({
    shading: opts.bg ? { fill: opts.bg } : undefined,
    margins: { top: 80, bottom: 80, left: 100, right: 100 },
    children: [
      new Paragraph({
        alignment: opts.align ?? AlignmentType.LEFT,
        children: [new TextRun({ text: text || ' ', bold: opts.bold, size: 20, font: 'Times New Roman' })],
      }),
    ],
  });
}

const THIN_BORDER = {
  style: BorderStyle.SINGLE,
  size: 4,
  color: '666666',
};

function makeTable(headers: string[], rows: string[][]): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: THIN_BORDER,
      bottom: THIN_BORDER,
      left: THIN_BORDER,
      right: THIN_BORDER,
      insideHorizontal: THIN_BORDER,
      insideVertical: THIN_BORDER,
    },
    rows: [
      new TableRow({
        tableHeader: true,
        children: headers.map((h) => makeCell(h, { bold: true, bg: 'E2E8F0' })),
      }),
      ...rows.map(
        (row) =>
          new TableRow({
            children: row.map((val) => makeCell(val)),
          }),
      ),
    ],
  });
}

/** Xuất tệp .docx thật bằng thư viện `docx` (mở tốt trên Word, Google Docs và điện thoại). */
export async function xuatHoSoDocxBlob(hoSo: HoSoDe): Promise<Blob> {
  const activeLevels = layDanhSachMucDoTheoSoLuong(hoSo.soMucDo);
  const children: Array<Paragraph | Table> = [];

  // Đầu trang 2 cột không viền
  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: {
        top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 44, type: WidthType.PERCENTAGE },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [new TextRun({ text: hoSo.dauTrang.soGD, size: 22, font: 'Times New Roman' })],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [new TextRun({ text: hoSo.dauTrang.truong, bold: true, size: 22, font: 'Times New Roman' })],
                }),
              ],
            }),
            new TableCell({
              width: { size: 56, type: WidthType.PERCENTAGE },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [new TextRun({ text: hoSo.dauTrang.tenDe, bold: true, size: 24, font: 'Times New Roman' })],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [new TextRun({ text: `Năm học: ${hoSo.dauTrang.namHoc} · ${hoSo.dauTrang.monLop}`, size: 20, font: 'Times New Roman' })],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [new TextRun({ text: `Thời gian: ${hoSo.dauTrang.thoiGian}`, italics: true, size: 20, font: 'Times New Roman' })],
                }),
              ],
            }),
          ],
        }),
      ],
    }),
  );

  if (hoSo.dauTrang.ghiChu.trim()) {
    children.push(
      new Paragraph({
        spacing: { before: 120, after: 200 },
        children: [new TextRun({ text: hoSo.dauTrang.ghiChu, italics: true, size: 20, font: 'Times New Roman' })],
      }),
    );
  }

  // I. Ma trận
  children.push(new Paragraph({ text: 'I. MA TRẬN ĐỀ KIỂM TRA', heading: HeadingLevel.HEADING_2, spacing: { before: 180, after: 100 } }));
  children.push(
    makeTable(
      ['Mã CĐ', 'Chủ đề', ...activeLevels],
      hoSo.rows.map((r) => [
        r.maChuDe,
        r.tenChuDe,
        ...activeLevels.map((lv) => {
          const c = r.oTheoMucDo[lv];
          const detail = DANH_SACH_DANG_CAU_HO.filter((d) => (c?.[d] || 0) > 0)
            .map((d) => `${c[d]} ${MA_DANG_NGAN[d]}`)
            .join(', ');
          return detail || '0';
        }),
      ]),
    ),
  );

  // II. Bản đặc tả
  children.push(new Paragraph({ text: 'II. BẢN ĐẶC TẢ ĐỀ KIỂM TRA', heading: HeadingLevel.HEADING_2, spacing: { before: 240, after: 100 } }));
  children.push(
    makeTable(
      ['TT', 'Mã ô', 'Chủ đề', 'Mức độ', 'Dạng', 'Câu hỏi', 'Điểm'],
      hoSo.banDacTa.map((d) => [
        String(d.thuTu),
        d.maOMaTran,
        d.tenChuDe,
        d.mucDo,
        NHAN_DANG_CAU_HO[d.dang],
        d.viTriCauHoi,
        String(d.diemToiDa).replace('.', ','),
      ]),
    ),
  );

  // III. Đề kiểm tra
  children.push(new Paragraph({ text: 'III. ĐỀ KIỂM TRA', heading: HeadingLevel.HEADING_2, spacing: { before: 240, after: 100 } }));
  for (const dang of DANH_SACH_DANG_CAU_HO) {
    const group = hoSo.deThi.filter((d) => d.cauHoi.dang === dang);
    if (group.length === 0) continue;
    const diemPhan = hoSo.phanCauTruc[dang]?.diemPhan || 0;
    children.push(
      new Paragraph({
        spacing: { before: 140, after: 80 },
        children: [
          new TextRun({
            text: `${NHAN_DANG_CAU_HO[dang]} (${String(diemPhan).replace('.', ',')} điểm)`,
            bold: true,
            size: 22,
            font: 'Times New Roman',
          }),
        ],
      }),
    );
    for (const item of group) {
      children.push(
        new Paragraph({
          spacing: { before: 80, after: 40 },
          children: [
            new TextRun({ text: `Câu ${item.thuTu}: `, bold: true, size: 22, font: 'Times New Roman' }),
            new TextRun({ text: item.cauHoi.noiDung, size: 22, font: 'Times New Roman' }),
          ],
        }),
      );
      if (item.cauHoi.dang === 'nhieu_lua_chon') {
        item.cauHoi.phuongAn.forEach((opt, i) => {
          children.push(
            new Paragraph({
              indent: { left: 360 },
              children: [
                new TextRun({ text: `${['A', 'B', 'C', 'D'][i]}. `, bold: true, size: 21, font: 'Times New Roman' }),
                new TextRun({ text: opt, size: 21, font: 'Times New Roman' }),
              ],
            }),
          );
        });
      } else if (item.cauHoi.dang === 'dung_sai') {
        item.cauHoi.phuongAn.forEach((opt) => {
          children.push(
            new Paragraph({
              indent: { left: 360 },
              children: [new TextRun({ text: opt, size: 21, font: 'Times New Roman' })],
            }),
          );
        });
      }
    }
  }

  // IV. Đáp án & Lời giải
  children.push(new Paragraph({ text: 'IV. ĐÁP ÁN VÀ LỜI GIẢI CHI TIẾT', heading: HeadingLevel.HEADING_2, spacing: { before: 240, after: 100 } }));
  children.push(
    makeTable(
      ['Câu', 'Dạng', 'Đáp án', 'Lời giải'],
      hoSo.deThi.map((d) => [
        `Câu ${d.thuTu}`,
        NHAN_DANG_CAU_HO[d.cauHoi.dang],
        d.cauHoi.dapAn || '',
        d.cauHoi.loiGiai || '',
      ]),
    ),
  );

  // V. Hướng dẫn chấm (CV 7991)
  children.push(new Paragraph({ text: 'V. HƯỚNG DẪN CHẤM (Công văn 7991/BGDĐT-GDTrH)', heading: HeadingLevel.HEADING_2, spacing: { before: 240, after: 100 } }));
  children.push(
    new Paragraph({
      spacing: { after: 80 },
      children: [new TextRun({ text: 'Bảng tỉ lệ điểm câu Đúng / Sai theo số ý đúng:', bold: true, size: 21, font: 'Times New Roman' })],
    }),
  );
  children.push(
    makeTable(
      ['1 ý đúng', '2 ý đúng', '3 ý đúng', '4 ý đúng'],
      [hoSo.bangDiemDungSai.map((b) => String(b.diem).replace('.', ','))],
    ),
  );
  children.push(new Paragraph({ text: '', spacing: { after: 100 } }));
  children.push(
    makeTable(
      ['Câu', 'Dạng', 'Điểm tối đa', 'Hướng dẫn chấm'],
      hoSo.huongDanCham.map((m) => [
        `Câu ${m.thuTu}`,
        NHAN_DANG_CAU_HO[m.dang],
        String(m.diemToiDa).replace('.', ','),
        m.ghiChuCham,
      ]),
    ),
  );

  const doc = new Document({
    sections: [{ children }],
  });
  return Packer.toBlob(doc);
}

export function taiXuongBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
