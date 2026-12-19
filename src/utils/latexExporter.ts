import JSZip from 'jszip';
import { hopNhatVaKiemTraThongSo } from '../data/diagramBank.ts';
import {
  CUSTOM_TIKZ_CODE,
  type CauHinhTronDe,
  type CauHoi,
  type CauHoiTrongMaDe,
  type DangCauHoi,
  type HinhCauHoi,
  type MaDeDaTron,
  type MauHinh,
  type MonHoc,
  type MucDo,
  type PhanCauTrucDe,
} from '../types/exam.ts';
import {
  TEN_PHAN_DE_THI,
  TEN_PHAN_NGAN,
  TY_LE_CHAM_DUNG_SAI,
  taoBangDapAn,
  taoCauTrucKhopNganHang,
  tinhDiemDungSai,
  xuatBangDapAnCSV,
} from './examShuffler.ts';
import {
  DANH_SACH_DANG_CAU_HO,
  DANH_SACH_MUC_DO,
  NHAN_DANG_CAU_HO,
  chuanHoaHinh,
  chuanHoaViTriHinh,
} from './questionSchema.ts';
import {
  FIGURE_LIBRARY_TIKZSET,
  apDungTyLeVaoTikZ,
  lamSachMaTikZ,
} from './tikzHelpers.ts';
import { findLessonById } from './curriculumCatalog.ts';
import {
  DEFAULT_EXAM_STYLE_PREFS,
  buildExamPreambleFromPrefs,
  buildExamTexFromTemplate,
  convertQuestionsToExamData,
  convertShuffledExamToExamData,
  type ExamExportStylePrefs,
} from './examTemplateAdapter.ts';

export type SupportedLatexPackage =
  | 'vietnam'
  | 'amsmath'
  | 'mhchem'
  | 'tikz'
  | 'pgfplots'
  | 'circuitikz'
  | 'chemfig'
  | 'tkz-tab';

export interface LatexFileEntry {
  name: string;
  content: string;
}

export interface DetectedPackagesResult {
  packages: SupportedLatexPackage[];
  tikzLibraries: string[];
  needsSlateColor: boolean;
  needsEmeraldColor: boolean;
}

const VIETNAMESE_CHARS_RE =
  /[ÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚĂĐĨŨƠàáâãèéêìíòóôõùúăđĩũơƯĂẠẢẤẦẨẪẬẮẰẲẴẶẸẺẼẾỀỂỄỆỈỊỌỎỐỒỔỖỘỚỜỞỠỢỤỦỨỪỬỮỰỲỴÝỶỸưăạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵýỷỹ]/;

/**
 * Resolves the renderable TikZ/LaTeX snippet for a question's diagram.
 */
export function layMaTikZChoCauHoi(
  hinh: HinhCauHoi | null | undefined,
  extraTemplates: MauHinh[] = [],
): { code: string; texPackages?: string | Record<string, string>; tikzLibraries?: string } | null {
  if (!hinh) return null;
  if (hinh.maMau === CUSTOM_TIKZ_CODE) {
    const code = lamSachMaTikZ(hinh.maTikZTuViet || '');
    if (!code) return null;
    return {
      code,
      texPackages: hinh.texPackages,
      tikzLibraries: hinh.tikzLibraries,
    };
  }

  const checked = hopNhatVaKiemTraThongSo(hinh.maMau, hinh.thongSo, extraTemplates);
  if (!checked.mau) return null;
  const code = lamSachMaTikZ(checked.mau.sinhMaTikZ(checked.thongSo));
  if (!code) return null;
  return {
    code,
    texPackages: checked.mau.texPackages || hinh.texPackages,
    tikzLibraries: checked.mau.tikzLibraries || hinh.tikzLibraries,
  };
}

function parseTexPackageHints(raw: string | Record<string, string> | undefined): string[] {
  if (!raw) return [];
  if (typeof raw === 'object') {
    return Object.keys(raw).map((k) => k.trim().toLowerCase());
  }
  const s = raw.trim();
  if (s.startsWith('{')) {
    try {
      const obj = JSON.parse(s) as Record<string, unknown>;
      return Object.keys(obj).map((k) => k.trim().toLowerCase());
    } catch {
      // fall through to split
    }
  }
  return s
    .split(/[,\s|]+/)
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Inspects all LaTeX bodies & diagram hints and returns ONLY the required packages
 * from: vietnam, amsmath, mhchem, tikz, pgfplots, circuitikz, chemfig, tkz-tab.
 */
export function phatHienGoiLaTeX(
  sources: string[],
  packageHints: Array<string | Record<string, string> | undefined> = [],
  libraryHints: Array<string | undefined> = [],
): DetectedPackagesResult {
  const combined = sources.join('\n');
  const hints = new Set<string>();
  for (const h of packageHints) {
    for (const item of parseTexPackageHints(h)) {
      hints.add(item);
    }
  }

  const packages: SupportedLatexPackage[] = [];

  // 1. vietnam
  if (VIETNAMESE_CHARS_RE.test(combined) || hints.has('vietnam')) {
    packages.push('vietnam');
  }

  // 2. amsmath
  const hasMath =
    /\$[^$]+\$|\\\(|\\\[|\\begin\{(?:equation|align|aligned|gather|cases)\}|\\(?:frac|dfrac|sqrt|sum|int|lim|vec|text|mathrm|xrightarrow)\b/.test(
      combined,
    ) || hints.has('amsmath');
  if (hasMath) {
    packages.push('amsmath');
  }

  // 3. mhchem
  const hasMhchem = /\\(?:ce|pu)\s*\{/.test(combined) || hints.has('mhchem');
  if (hasMhchem) {
    packages.push('mhchem');
  }

  // 4. tikz / pgfplots / circuitikz / chemfig / tkz-tab
  // Requirement D: Preamble ALWAYS loads tikz + arrows.meta,calc,patterns;
  // only add pgfplots/circuitikz/chemfig/tkz-tab when actually used.
  const hasPgfplots =
    /\\begin\{axis\}|\\addplot\b/.test(combined) || hints.has('pgfplots');
  const hasCircuitikz =
    /\\begin\{circuitikz\}|\\ctikzset\b/.test(combined) || hints.has('circuitikz');
  const hasChemfig =
    /\\chemfig\s*\{|\\setchemfig\s*\{/.test(combined) || hints.has('chemfig');
  const hasTkzTab =
    /\\tkzTab(?:Init|Line|Var)\b/.test(combined) || hints.has('tkz-tab');

  packages.push('tikz');
  if (hasPgfplots) {
    packages.push('pgfplots');
  }
  if (hasCircuitikz) {
    packages.push('circuitikz');
  }
  if (hasChemfig) {
    packages.push('chemfig');
  }
  if (hasTkzTab) {
    packages.push('tkz-tab');
  }

  const libs = new Set<string>(['arrows.meta', 'calc', 'patterns']);
  for (const l of libraryHints) {
    if (!l) continue;
    for (const part of l.split(/[,\s]+/)) {
      const cleaned = part.trim();
      if (cleaned) libs.add(cleaned);
    }
  }
  if (/Stealth|Latex\b|arrows\.meta/.test(combined)) libs.add('arrows.meta');
  if (/\$\([^)]+\)![0-9.]+!\([^)]+\)\$/.test(combined)) libs.add('calc');
  if (/pic\s*(?:\[[^\]]*\])?\s*\{\s*(?:right )?angle/.test(combined)) {
    libs.add('angles');
    libs.add('quotes');
  }
  if (/pattern\s*=/.test(combined)) libs.add('patterns');
  if (/(?:above|below|left|right)\s*=\s*of\b|node distance\s*=/.test(combined)) {
    libs.add('positioning');
  }

  return {
    packages,
    tikzLibraries: Array.from(libs),
    needsSlateColor: /\bslate!/.test(combined),
    needsEmeraldColor: /\bemerald!/.test(combined),
  };
}

export function taoPhanMoDauLaTeX(detected: DetectedPackagesResult): string {
  const lines: string[] = [
    '\\documentclass[12pt,a4paper]{article}',
    '\\usepackage{iftex}',
    '\\ifPDFTeX',
    '  \\usepackage[utf8]{inputenc}',
    '  \\usepackage[T5]{fontenc}',
  ];

  if (detected.packages.includes('vietnam')) {
    lines.push('  \\usepackage{vietnam}');
  }

  lines.push(
    '\\else',
    '  \\usepackage{fontspec}',
    '  \\usepackage[vietnamese]{babel}',
    '\\fi',
  );

  for (const pkg of detected.packages) {
    if (pkg === 'vietnam') continue;
    if (pkg === 'mhchem') {
      lines.push('\\usepackage[version=4]{mhchem}');
    } else if (pkg === 'amsmath') {
      lines.push('\\usepackage{amsmath,amssymb}');
    } else {
      lines.push(`\\usepackage{${pkg}}`);
    }
  }

  lines.push('\\usepackage[top=2cm,bottom=2cm,left=2cm,right=2cm]{geometry}');

  if (detected.packages.includes('pgfplots')) {
    lines.push('\\pgfplotsset{compat=1.18}');
  }

  const usesTikz =
    detected.packages.includes('tikz') ||
    detected.packages.includes('circuitikz') ||
    detected.packages.includes('pgfplots');

  if (usesTikz) {
    const coreLibs = ['arrows.meta', 'calc', 'patterns'];
    lines.push(`\\usetikzlibrary{${coreLibs.join(',')}}`);
    const extraLibs = Array.from(
      new Set([
        ...detected.tikzLibraries.filter((lib) => !coreLibs.includes(lib)),
        'decorations.pathmorphing',
        'decorations.markings',
      ]),
    );
    if (extraLibs.length > 0) {
      lines.push(`\\usetikzlibrary{${extraLibs.join(',')}}`);
    }
    lines.push(FIGURE_LIBRARY_TIKZSET);
  }

  if (detected.needsSlateColor) {
    lines.push('\\definecolor{slate}{HTML}{64748B}');
  }
  if (detected.needsEmeraldColor) {
    lines.push('\\definecolor{emerald}{HTML}{059669}');
  }

  lines.push('\\setlength{\\parindent}{0pt}');
  lines.push('\\setlength{\\parskip}{4pt}');
  return lines.join('\n');
}

/**
 * Escapes prose-only LaTeX special chars (%, &, #, _) while preserving math mode
 * ($...$, $$...$$, \(...\), \[...\]) intact.
 */
export function chuanHoaTextLaTeX(raw: string): string {
  const text = String(raw || '').trim();
  if (!text) return '';

  const mathOrCmdRegex = /(\$\$[\s\S]*?\$\$|\$[^$]*\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\))/g;
  const parts = text.split(mathOrCmdRegex);

  return parts
    .map((part, idx) => {
      if (idx % 2 === 1) {
        // Inside math delimiters — keep verbatim
        return part;
      }
      return part
        .replace(/(?<!\\)%/g, '\\%')
        .replace(/(?<!\\)&/g, '\\&')
        .replace(/(?<!\\)#/g, '\\#')
        .replace(/(?<!\\)_/g, '\\_')
        .replace(/\r?\n/g, ' \\par\n');
    })
    .join('');
}

function xoaTienToPhuongAnChoLaTeX(text: string): string {
  return text.replace(/^[A-Da-d]\s*[\.\)\:\-]\s*/, '').trim();
}

function formatDiemVi(val: number): string {
  const rounded = Math.round(val * 1000) / 1000;
  return Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toString().replace('.', ',');
}

function rutGonDapAnTuLuanChoBang(dapAn: string): string {
  const cleaned = String(dapAn || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    return '\\textit{Xem phần Đáp án và lời giải}';
  }
  if (cleaned.length <= 75) {
    return chuanHoaTextLaTeX(cleaned);
  }
  // Cut safely without leaving an unclosed $...$ math block
  let cut = cleaned.slice(0, 68);
  const lastSpace = cut.lastIndexOf(' ');
  if (lastSpace > 24) {
    cut = cut.slice(0, lastSpace);
  }
  const dollarCount = (cut.match(/\$/g) || []).length;
  if (dollarCount % 2 !== 0) {
    const lastDollar = cut.lastIndexOf('$');
    cut = cut.slice(0, lastDollar).trim();
  }
  if (cut.length >= 15) {
    return `${chuanHoaTextLaTeX(cut)}...`;
  }
  return '\\textit{Xem phần Đáp án và lời giải}';
}

function taoCommentMauTikZ(hinh: HinhCauHoi): string {
  const safe = (v: string) => v.replace(/[\r\n%]+/g, ' ').trim();
  if (hinh.maMau === CUSTOM_TIKZ_CODE) {
    const desc = hinh.moTaHinh ? ` | ${safe(hinh.moTaHinh)}` : '';
    return `% --- MẪU: CUSTOM_TIKZ${desc} ---`;
  }
  const summaryParts: string[] = [];
  for (const [k, v] of Object.entries(hinh.thongSo || {})) {
    if (v === undefined) continue;
    const valStr = typeof v === 'string' ? v : JSON.stringify(v);
    summaryParts.push(`${k}=${safe(valStr).slice(0, 40)}`);
    if (summaryParts.length >= 3) break;
  }
  const detail = summaryParts.length > 0 ? ` | ${summaryParts.join(', ')}` : '';
  return `% --- MẪU: ${safe(hinh.maMau)}${detail} ---`;
}

function scaleCodeForRightMinipage(code: string, maMau: string): string {
  if (maMau === 'two_vehicles') return apDungTyLeVaoTikZ(code, 0.48);
  if (maMau === 'vt_graph') return apDungTyLeVaoTikZ(code, 0.72);
  if (maMau === 'incline') return apDungTyLeVaoTikZ(code, 0.92);
  if (maMau === 'LI_MACH_RLC_NOI_TIEP' || maMau === 'HOA_CHUOI_PHAN_UNG') {
    return apDungTyLeVaoTikZ(code, 0.75);
  }
  return code;
}

function buildOptionsLinesLaTeX(
  q: Pick<CauHoi, 'dang' | 'phuongAn'>,
  collectedSources: string[],
): string[] {
  const lines: string[] = [];
  if (q.dang === 'nhieu_lua_chon' && q.phuongAn.length > 0) {
    const letters = ['A', 'B', 'C', 'D'];
    lines.push('\\begin{itemize}');
    q.phuongAn.slice(0, 4).forEach((opt, idx) => {
      const optTex = chuanHoaTextLaTeX(xoaTienToPhuongAnChoLaTeX(opt));
      collectedSources.push(optTex);
      lines.push(`  \\item[\\textbf{${letters[idx]}.}] ${optTex}`);
    });
    lines.push('\\end{itemize}');
  } else if (q.dang === 'dung_sai' && q.phuongAn.length > 0) {
    const labels = ['a', 'b', 'c', 'd'];
    lines.push('\\begin{itemize}');
    q.phuongAn.slice(0, 4).forEach((stmt, idx) => {
      const stmtTex = chuanHoaTextLaTeX(xoaTienToPhuongAnChoLaTeX(stmt));
      collectedSources.push(stmtTex);
      lines.push(`  \\item[\\textbf{${labels[idx]})}] ${stmtTex}`);
    });
    lines.push('\\end{itemize}');
  }
  return lines;
}

function renderQuestionBlockLaTeX(
  label: string,
  q: Pick<CauHoi, 'dang' | 'noiDung' | 'phuongAn' | 'hinh' | 'figure' | 'needsReview'>,
  extraTemplates: MauHinh[],
  collectedSources: string[],
  collectedHints: Array<string | Record<string, string> | undefined>,
  collectedLibs: Array<string | undefined>,
  diemCau?: number,
): string {
  const scoreNote =
    typeof diemCau === 'number' && diemCau > 0
      ? ` \\textit{(${formatDiemVi(diemCau)} điểm)}`
      : '';

  const noiDungTex = chuanHoaTextLaTeX(q.noiDung);
  collectedSources.push(noiDungTex);
  const stemLine = `\\textbf{${label}.}${scoreNote} ${noiDungTex}`;
  const optionLines = buildOptionsLinesLaTeX(q, collectedSources);

  const resolvedHinh =
    q.hinh ?? (q.figure ? chuanHoaHinh(null, extraTemplates, q.figure) : null);
  const diagram = layMaTikZChoCauHoi(resolvedHinh, extraTemplates);

  if (diagram && resolvedHinh) {
    collectedSources.push(diagram.code);
    collectedHints.push(diagram.texPackages);
    collectedLibs.push(diagram.tikzLibraries);

    const needsReviewComment =
      resolvedHinh.maMau === CUSTOM_TIKZ_CODE ||
      Boolean(resolvedHinh.canDuyet) ||
      Boolean(q.needsReview);
    const commentLine = taoCommentMauTikZ(resolvedHinh);
    const figureHeaderLines = needsReviewComment
      ? ['%% CAN DUYET', commentLine]
      : [commentLine];
    const placement = chuanHoaViTriHinh(
      q.figure?.placement ?? resolvedHinh.placement,
      resolvedHinh.maMau,
    );

    if (placement === 'right') {
      const scaledCode = scaleCodeForRightMinipage(diagram.code, resolvedHinh.maMau);
      const lines: string[] = [
        '\\noindent\\begin{minipage}[t]{0.58\\textwidth}\\vspace{0pt}',
        stemLine,
      ];
      if (optionLines.length > 0) {
        lines.push('', ...optionLines);
      }
      lines.push(
        '\\end{minipage}\\hfill\\begin{minipage}[t]{0.38\\textwidth}\\vspace{0pt}\\centering',
        ...figureHeaderLines,
        scaledCode,
        '\\end{minipage}',
        '',
      );
      return lines.join('\n');
    }

    const lines: string[] = [
      stemLine,
      '',
      '\\begin{center}',
      ...figureHeaderLines,
      diagram.code,
      '\\end{center}',
    ];
    if (optionLines.length > 0) {
      lines.push('', ...optionLines);
    }
    lines.push('');
    return lines.join('\n');
  }

  const lines: string[] = [stemLine];
  if (optionLines.length > 0) {
    lines.push('', ...optionLines);
  }
  lines.push('');
  return lines.join('\n');
}

// ==================== MATRIX & ANSWER KEY LATEX FILES ====================

function buildDifficultyMatrixSection(
  rowsByPart: Array<{
    dang: DangCauHoi;
    counts: Record<MucDo, number>;
    totalCount: number;
    totalPoints: number;
  }>,
  collectedSources: string[],
): string {
  const lines: string[] = [
    '\\section*{MA TRẬN ĐỀ KIỂM TRA}',
    '',
    '\\begin{center}',
    '\\begin{tabular}{|l|c|c|c|c|c|c|}',
    '\\hline',
    '\\textbf{Dạng câu hỏi} & \\textbf{Nhận biết} & \\textbf{Thông hiểu} & \\textbf{Vận dụng} & \\textbf{VDC} & \\textbf{Số câu} & \\textbf{Điểm} \\\\',
    '\\hline',
  ];

  const totalByMucDo: Record<MucDo, number> = {
    'Nhận biết': 0,
    'Thông hiểu': 0,
    'Vận dụng': 0,
    'Vận dụng cao': 0,
  };
  let grandTotalQ = 0;
  let grandTotalPts = 0;

  for (const row of rowsByPart) {
    for (const md of DANH_SACH_MUC_DO) {
      totalByMucDo[md] += row.counts[md];
    }
    grandTotalQ += row.totalCount;
    grandTotalPts += row.totalPoints;

    lines.push(
      `${chuanHoaTextLaTeX(NHAN_DANG_CAU_HO[row.dang])} & ${row.counts['Nhận biết']} & ${row.counts['Thông hiểu']} & ${row.counts['Vận dụng']} & ${row.counts['Vận dụng cao']} & ${row.totalCount} & ${formatDiemVi(row.totalPoints)} \\\\`,
    );
    lines.push('\\hline');
  }

  lines.push(
    `\\textbf{Tổng cộng} & \\textbf{${totalByMucDo['Nhận biết']}} & \\textbf{${totalByMucDo['Thông hiểu']}} & \\textbf{${totalByMucDo['Vận dụng']}} & \\textbf{${totalByMucDo['Vận dụng cao']}} & \\textbf{${grandTotalQ}} & \\textbf{${formatDiemVi(grandTotalPts)}} \\\\`,
  );
  lines.push('\\hline');
  lines.push('\\end{tabular}');
  lines.push('\\end{center}');
  lines.push('');

  const body = lines.join('\n');
  collectedSources.push(body);
  return body;
}

function buildVariantsAnswerMatrixTex(
  variants: MaDeDaTron[],
  config: CauHinhTronDe,
  collectedSources: string[],
): string {
  const first = variants[0];
  const rowsByPart = DANH_SACH_DANG_CAU_HO.map((dang) => {
    const part = first?.phan.find((p) => p.dang === dang);
    const counts: Record<MucDo, number> = {
      'Nhận biết': 0,
      'Thông hiểu': 0,
      'Vận dụng': 0,
      'Vận dụng cao': 0,
    };
    if (part) {
      for (const q of part.cauHoi) {
        counts[q.mucDo] = (counts[q.mucDo] || 0) + 1;
      }
    }
    return {
      dang,
      counts,
      totalCount: part?.soCau || 0,
      totalPoints: part?.tongDiem || 0,
    };
  });

  const lines: string[] = [
    buildDifficultyMatrixSection(rowsByPart, collectedSources),
    '\\section*{BẢNG ĐÁP ÁN TẤT CẢ MÃ ĐỀ}',
    `Hạt giống trộn đề: \\texttt{${chuanHoaTextLaTeX(config.hatGiong)}}.`,
    '',
  ];

  const answerRows = taoBangDapAn(variants);
  const colSpec = `|l|l|c|${variants.map(() => 'c|').join('')}`;
  lines.push('\\begin{center}');
  lines.push(`\\begin{tabular}{${colSpec}}`);
  lines.push('\\hline');
  lines.push(
    `\\textbf{Câu} & \\textbf{Phần} & \\textbf{Điểm} & ${variants.map((v) => `\\textbf{Mã ${v.maDe}}`).join(' & ')} \\\\`,
  );
  lines.push('\\hline');

  for (const row of answerRows) {
    const cells = variants.map((v) => {
      const val = row.dapAnTheoMaDe[v.maDe] || '';
      if (row.dang === 'tu_luan') {
        const formatted = rutGonDapAnTuLuanChoBang(val);
        collectedSources.push(formatted);
        return formatted;
      }
      const formatted = chuanHoaTextLaTeX(val);
      collectedSources.push(formatted);
      return formatted;
    });
    lines.push(
      `Câu ${row.thuTu} & ${chuanHoaTextLaTeX(row.tenPhanNgan)} & ${formatDiemVi(row.diemToiDa)} & ${cells.join(' & ')} \\\\`,
    );
    lines.push('\\hline');
  }

  lines.push('\\end{tabular}');
  lines.push('\\end{center}');
  lines.push('');

  const tfPart = config.phan.dung_sai;
  if (tfPart.soCau > 0) {
    const perQ = tfPart.diemPhan / tfPart.soCau;
    const tiers = TY_LE_CHAM_DUNG_SAI.map(
      (t) => `${t.soY} ý: ${t.phanTram}\\% (${formatDiemVi(tinhDiemDungSai(t.soY, perQ))}đ)`,
    ).join('; ');
    lines.push(`\\textit{Thang chấm câu Đúng/Sai: ${tiers}.}`);
  }

  const out = lines.join('\n');
  collectedSources.push(out);
  return out;
}

function formatLessonSolutionNoteTex(
  q: { lessonId?: string; lessonTitle?: string; source?: string },
): string {
  const fromCatalog = q.lessonId ? findLessonById(q.lessonId, 'Vật lí') : null;
  const label =
    (q.lessonTitle || fromCatalog?.displayLabel || q.source || '').trim();
  if (!label) return '';
  return ` \\textit{[${chuanHoaTextLaTeX(label)}]}`;
}

function buildVariantsAnswerSolutionsTex(
  variants: MaDeDaTron[],
  collectedSources: string[],
  includeLessonLabels = false,
): string {
  const lines: string[] = [
    '\\section*{ĐÁP ÁN VÀ LỜI GIẢI CHI TIẾT CÁC MÃ ĐỀ}',
    '',
  ];

  for (const v of variants) {
    lines.push(`\\subsection*{Mã đề ${v.maDe}}`);
    lines.push('\\begin{enumerate}');
    for (const q of v.tatCaCauHoi) {
      const ansTex = chuanHoaTextLaTeX(q.dapAn);
      const solTex = chuanHoaTextLaTeX(q.loiGiai);
      const lessonNote = includeLessonLabels ? formatLessonSolutionNoteTex(q) : '';
      collectedSources.push(ansTex, solTex);
      lines.push(
        `  \\item[\\textbf{Câu ${q.thuTu}:}] \\textbf{Đáp án:} ${ansTex}${lessonNote}${
          solTex ? ` \\par\n  \\textit{Lời giải:} ${solTex}` : ''
        }`,
      );
    }
    lines.push('\\end{enumerate}');
    lines.push('');
  }

  const out = lines.join('\n');
  collectedSources.push(out);
  return out;
}

// ==================== VARIANT & QUESTION LIST DOCUMENT BUILDERS ====================

function buildVariantBodyTex(
  variant: MaDeDaTron,
  mon: MonHoc | string,
  extraTemplates: MauHinh[],
  collectedSources: string[],
  collectedHints: Array<string | Record<string, string> | undefined>,
  collectedLibs: Array<string | undefined>,
  includeAnswers = false,
  includeLessonLabels = false,
): string {
  const lines: string[] = [
    `\\begin{center}`,
    `  {\\Large\\bfseries ĐỀ KIỂM TRA MÔN ${chuanHoaTextLaTeX(mon.toUpperCase())}} \\\\[4pt]`,
    `  {\\large\\bfseries MÃ ĐỀ: ${variant.maDe}} \\\\[2pt]`,
    `  \\textit{Tổng số câu: ${variant.tongCau} câu --- Thang điểm: ${formatDiemVi(variant.tongDiem)} điểm}`,
    `\\end{center}`,
    '\\vspace{6pt}',
    '',
  ];

  for (const part of variant.phan) {
    lines.push(
      `\\subsection*{${chuanHoaTextLaTeX(part.tenPhan)} \\textnormal{\\small(${part.soCau} câu -- ${formatDiemVi(part.tongDiem)} điểm)}}`,
    );
    lines.push('');
    for (const q of part.cauHoi) {
      lines.push(
        renderQuestionBlockLaTeX(
          `Câu ${q.thuTu}`,
          q,
          extraTemplates,
          collectedSources,
          collectedHints,
          collectedLibs,
          q.diemToiDa,
        ),
      );
    }
  }

  if (includeAnswers) {
    lines.push('\\newpage');
    lines.push(`\\section*{ĐÁP ÁN VÀ LỜI GIẢI --- MÃ ĐỀ ${variant.maDe}}`);
    lines.push('\\begin{enumerate}');
    for (const q of variant.tatCaCauHoi) {
      const ansTex = chuanHoaTextLaTeX(q.dapAn);
      const solTex = chuanHoaTextLaTeX(q.loiGiai);
      const lessonNote = includeLessonLabels ? formatLessonSolutionNoteTex(q) : '';
      collectedSources.push(ansTex, solTex);
      lines.push(
        `  \\item[\\textbf{Câu ${q.thuTu}:}] \\textbf{Đáp án:} ${ansTex}${lessonNote}${
          solTex ? ` \\par\n  \\textit{Lời giải:} ${solTex}` : ''
        }`,
      );
    }
    lines.push('\\end{enumerate}');
  }

  const out = lines.join('\n');
  collectedSources.push(out);
  return out;
}

function renderBodyFromTemplateDoc(doc: string): string {
  const start = doc.indexOf('\\begin{document}');
  const end = doc.lastIndexOf('\\end{document}');
  if (start === -1 || end === -1 || end <= start) return doc;
  const inner = doc.slice(start + '\\begin{document}'.length, end);
  // Remove trailing \AnswerKeyBegin block if any (multi-file uses matran.tex / dapan.tex)
  const keyIdx = inner.indexOf('\\AnswerKeyBegin');
  return (keyIdx !== -1 ? inner.slice(0, keyIdx) : inner).trim();
}

function injectCustomTikzComment(
  snippet: string,
  questions: Array<Pick<CauHoi, 'hinh' | 'figure' | 'needsReview'>>,
): string {
  let out = snippet;
  const needsReview = questions.some((q) => {
    const h = q.hinh;
    if (!h) return false;
    return h.maMau === CUSTOM_TIKZ_CODE || Boolean(h.canDuyet) || Boolean(q.needsReview);
  });
  if (!needsReview || out.includes('%% CAN DUYET')) return out;

  // Keep % !TEX program = xelatex strictly on line 1 for Overleaf compiler auto-detection
  const docStart = out.indexOf('\\begin{document}');
  if (docStart !== -1) {
    const afterDoc = docStart + '\\begin{document}'.length;
    return `${out.slice(0, afterDoc)}\n%% CAN DUYET${out.slice(afterDoc)}`;
  }
  return `%% CAN DUYET\n${out}`;
}

/**
 * Generates a complete standalone .tex file for a single shuffled exam variant
 * using ExamTemplate.buildDocument (starts with % !TEX program = xelatex).
 */
export function xuatMaDeTexHoanChinh(
  variant: MaDeDaTron,
  mon: MonHoc | string,
  extraTemplates: MauHinh[] = [],
  includeAnswers = true,
  includeLessonLabels = false,
  stylePrefs?: ExamExportStylePrefs,
): string {
  const effectivePrefs: ExamExportStylePrefs = stylePrefs
    ? {
        ...stylePrefs,
        includeLessonLabels: stylePrefs.includeLessonLabels || includeLessonLabels,
      }
    : {
        ...DEFAULT_EXAM_STYLE_PREFS,
        mode: includeAnswers ? 'solution' : 'exam',
        includeLessonLabels,
        meta: {
          ...DEFAULT_EXAM_STYLE_PREFS.meta,
          monLop: `Môn: ${mon}`,
          maDe: variant.maDe,
        },
      };

  const examData = convertShuffledExamToExamData(variant, {
    meta: {
      ...effectivePrefs.meta,
      maDe: variant.maDe,
      monLop: effectivePrefs.meta.monLop?.trim() || `Môn: ${mon}`,
    },
    extraTemplates,
    globalCols: effectivePrefs.globalCols,
    includeLessonLabels: effectivePrefs.includeLessonLabels,
    mode: effectivePrefs.mode,
    monFallback: mon,
  });

  const tex = buildExamTexFromTemplate(examData, effectivePrefs, {
    maDe: variant.maDe,
  });
  return tex;
}

/**
 * Generates a complete multi-file LaTeX project for shuffled variants:
 * - main.tex (ExamTemplate XeLaTeX preamble, loads all variants + dapan.tex + matran.tex)
 * - de-<maDe>.tex for each variant (never includes lesson labels or answers)
 * - dapan.tex (solutions for all variants, optional SGK lesson labels)
 * - matran.tex (difficulty matrix + combined answer key table)
 */
export function taoBoFileLaTeXChoCacMaDe(
  variants: MaDeDaTron[],
  config: CauHinhTronDe,
  mon: MonHoc | string,
  extraTemplates: MauHinh[] = [],
  includeLessonLabels = false,
  stylePrefs?: ExamExportStylePrefs,
): LatexFileEntry[] {
  const sources: string[] = [];
  const effectivePrefs: ExamExportStylePrefs = stylePrefs
    ? {
        ...stylePrefs,
        includeLessonLabels: stylePrefs.includeLessonLabels || includeLessonLabels,
      }
    : {
        ...DEFAULT_EXAM_STYLE_PREFS,
        mode: 'exam',
        includeLessonLabels,
        meta: {
          ...DEFAULT_EXAM_STYLE_PREFS.meta,
          monLop: `Môn: ${mon}`,
          maDe: variants[0]?.maDe || '101',
        },
      };

  const variantFiles: LatexFileEntry[] = variants.map((v) => {
    const examData = convertShuffledExamToExamData(v, {
      meta: {
        ...effectivePrefs.meta,
        maDe: v.maDe,
        monLop: effectivePrefs.meta.monLop?.trim() || `Môn: ${mon}`,
      },
      extraTemplates,
      globalCols: effectivePrefs.globalCols,
      includeLessonLabels: false,
      mode: effectivePrefs.mode === 'practice' ? 'practice' : 'exam',
      monFallback: mon,
    });
    const doc = buildExamTexFromTemplate(examData, effectivePrefs, {
      mode: effectivePrefs.mode === 'practice' ? 'practice' : 'exam',
      maDe: v.maDe,
      answerKey: false,
    });
    const body = injectCustomTikzComment(
      `\\renewcommand{\\MaDe}{${v.maDe}}\n${renderBodyFromTemplateDoc(doc)}`,
      v.tatCaCauHoi,
    );
    sources.push(body);
    return {
      name: `de-${v.maDe}.tex`,
      content: body,
    };
  });

  const answerFile: LatexFileEntry = {
    name: 'dapan.tex',
    content: buildVariantsAnswerSolutionsTex(
      variants,
      sources,
      effectivePrefs.includeLessonLabels,
    ),
  };

  const matrixFile: LatexFileEntry = {
    name: 'matran.tex',
    content: buildVariantsAnswerMatrixTex(variants, config, sources),
  };

  const preamble = buildExamPreambleFromPrefs(
    effectivePrefs,
    {
      ...effectivePrefs.meta,
      monLop: effectivePrefs.meta.monLop?.trim() || `Môn: ${mon}`,
      maDe: variants[0]?.maDe || effectivePrefs.meta.maDe || '101',
    },
    effectivePrefs.mode === 'practice' ? 'practice' : 'exam',
  );

  const inputBlocks = [
    ...variantFiles.map((f) => `\\solfalse\n\\input{${f.name}}`),
    `\\soltrue\n\\input{${answerFile.name}}`,
    `\\input{${matrixFile.name}}`,
  ].join('\n\\clearpage\n');

  const mainFile: LatexFileEntry = {
    name: 'main.tex',
    content: `${preamble}\n\n\\begin{document}\n${inputBlocks}\n\\end{document}\n`,
  };

  return [mainFile, ...variantFiles, answerFile, matrixFile];
}

// ==================== DRAFT QUESTION LIST (.TEX / OVERLEAF / ZIP) ====================

function buildDraftQuestionsBodyTex(
  questions: CauHoi[],
  tieuDe: string,
  extraTemplates: MauHinh[],
  collectedSources: string[],
  collectedHints: Array<string | Record<string, string> | undefined>,
  collectedLibs: Array<string | undefined>,
): string {
  const lines: string[] = [
    '\\begin{center}',
    `  {\\Large\\bfseries ${chuanHoaTextLaTeX(tieuDe)}} \\\\[4pt]`,
    `  \\textit{Tổng số câu hỏi: ${questions.length} câu}`,
    '\\end{center}',
    '\\vspace{6pt}',
    '',
  ];

  questions.forEach((q, idx) => {
    lines.push(
      renderQuestionBlockLaTeX(
        `Câu ${idx + 1}`,
        q,
        extraTemplates,
        collectedSources,
        collectedHints,
        collectedLibs,
      ),
    );
  });

  const out = lines.join('\n');
  collectedSources.push(out);
  return out;
}

function buildDraftAnswersTex(
  questions: CauHoi[],
  collectedSources: string[],
  includeLessonLabels = false,
): string {
  const lines: string[] = [
    '\\section*{ĐÁP ÁN VÀ LỜI GIẢI CHI TIẾT}',
    '\\begin{enumerate}',
  ];
  questions.forEach((q, idx) => {
    const ansTex = chuanHoaTextLaTeX(q.dapAn);
    const solTex = chuanHoaTextLaTeX(q.loiGiai);
    const lessonNote = includeLessonLabels ? formatLessonSolutionNoteTex(q) : '';
    collectedSources.push(ansTex, solTex);
    lines.push(
      `  \\item[\\textbf{Câu ${idx + 1}:}] \\textbf{Đáp án:} ${ansTex}${lessonNote}${
        solTex ? ` \\par\n  \\textit{Lời giải:} ${solTex}` : ''
      }`,
    );
  });
  lines.push('\\end{enumerate}');
  const out = lines.join('\n');
  collectedSources.push(out);
  return out;
}

function buildDraftMatrixTex(
  questions: CauHoi[],
  collectedSources: string[],
  phanCauTruc?: Record<DangCauHoi, PhanCauTrucDe>,
): string {
  const fallbackPhan = taoCauTrucKhopNganHang(questions);
  const canUseProvided =
    phanCauTruc &&
    DANH_SACH_DANG_CAU_HO.every((d) => {
      const cnt = questions.filter((q) => q.dang === d).length;
      return cnt === 0 || (phanCauTruc[d]?.diemPhan || 0) > 0;
    });
  const effectivePhan = canUseProvided ? phanCauTruc : fallbackPhan;

  // Normalize so active parts sum strictly to 10
  const rawPointsByDang: Record<DangCauHoi, number> = {
    nhieu_lua_chon: 0,
    dung_sai: 0,
    tra_loi_ngan: 0,
    tu_luan: 0,
  };
  let rawSum = 0;
  for (const dang of DANH_SACH_DANG_CAU_HO) {
    const cnt = questions.filter((q) => q.dang === dang).length;
    const pts = cnt > 0 ? Math.max(0, Number(effectivePhan[dang]?.diemPhan || 0)) : 0;
    rawPointsByDang[dang] = pts;
    rawSum += pts;
  }
  if (Math.abs(rawSum - 10) > 1e-4) {
    for (const dang of DANH_SACH_DANG_CAU_HO) {
      rawPointsByDang[dang] = fallbackPhan[dang]?.diemPhan || 0;
    }
  }

  const rowsByPart = DANH_SACH_DANG_CAU_HO.map((dang) => {
    const items = questions.filter((q) => q.dang === dang);
    const counts: Record<MucDo, number> = {
      'Nhận biết': 0,
      'Thông hiểu': 0,
      'Vận dụng': 0,
      'Vận dụng cao': 0,
    };
    for (const q of items) {
      counts[q.mucDo] = (counts[q.mucDo] || 0) + 1;
    }
    return {
      dang,
      counts,
      totalCount: items.length,
      totalPoints: rawPointsByDang[dang],
    };
  });

  const lines: string[] = [
    buildDifficultyMatrixSection(rowsByPart, collectedSources),
    '\\section*{BẢNG ĐÁP ÁN NHANH}',
    '\\begin{center}',
    '\\begin{tabular}{|l|l|l|l|}',
    '\\hline',
    '\\textbf{Câu} & \\textbf{Dạng} & \\textbf{Mức độ} & \\textbf{Đáp án} \\\\',
    '\\hline',
  ];

  questions.forEach((q, idx) => {
    const ansTex =
      q.dang === 'tu_luan'
        ? rutGonDapAnTuLuanChoBang(q.dapAn)
        : chuanHoaTextLaTeX(q.dapAn);
    collectedSources.push(ansTex);
    lines.push(
      `Câu ${idx + 1} & ${chuanHoaTextLaTeX(NHAN_DANG_CAU_HO[q.dang])} & ${chuanHoaTextLaTeX(q.mucDo)} & ${ansTex} \\\\`,
    );
    lines.push('\\hline');
  });

  lines.push('\\end{tabular}');
  lines.push('\\end{center}');
  const out = lines.join('\n');
  collectedSources.push(out);
  return out;
}

export function xuatDanhSachCauHoiTexHoanChinh(
  questions: CauHoi[],
  tieuDe: string,
  extraTemplates: MauHinh[] = [],
  includeAnswers = true,
  includeLessonLabels = false,
  stylePrefs?: ExamExportStylePrefs,
  phanCauTruc?: Record<DangCauHoi, PhanCauTrucDe>,
): string {
  const effectivePrefs: ExamExportStylePrefs = stylePrefs
    ? {
        ...stylePrefs,
        includeLessonLabels: stylePrefs.includeLessonLabels || includeLessonLabels,
      }
    : {
        ...DEFAULT_EXAM_STYLE_PREFS,
        mode: includeAnswers ? 'solution' : 'exam',
        includeLessonLabels,
        meta: {
          ...DEFAULT_EXAM_STYLE_PREFS.meta,
          tenDe: tieuDe || DEFAULT_EXAM_STYLE_PREFS.meta.tenDe,
        },
      };

  const examData = convertQuestionsToExamData(questions, {
    meta: {
      ...effectivePrefs.meta,
      tenDe: effectivePrefs.meta.tenDe?.trim() || tieuDe,
    },
    phanCauTruc,
    extraTemplates,
    globalCols: effectivePrefs.globalCols,
    includeLessonLabels: effectivePrefs.includeLessonLabels,
    mode: effectivePrefs.mode,
    tieuDeFallback: tieuDe,
  });

  const tex = buildExamTexFromTemplate(examData, effectivePrefs);
  return injectCustomTikzComment(tex, questions);
}

export function taoBoFileLaTeXChoDanhSach(
  questions: CauHoi[],
  tieuDe: string,
  extraTemplates: MauHinh[] = [],
  phanCauTruc?: Record<DangCauHoi, PhanCauTrucDe>,
  includeLessonLabels = false,
  stylePrefs?: ExamExportStylePrefs,
): LatexFileEntry[] {
  const sources: string[] = [];
  const effectivePrefs: ExamExportStylePrefs = stylePrefs
    ? {
        ...stylePrefs,
        includeLessonLabels: stylePrefs.includeLessonLabels || includeLessonLabels,
      }
    : {
        ...DEFAULT_EXAM_STYLE_PREFS,
        mode: 'exam',
        includeLessonLabels,
        meta: {
          ...DEFAULT_EXAM_STYLE_PREFS.meta,
          tenDe: tieuDe || DEFAULT_EXAM_STYLE_PREFS.meta.tenDe,
        },
      };

  const draftExamData = convertQuestionsToExamData(questions, {
    meta: {
      ...effectivePrefs.meta,
      tenDe: effectivePrefs.meta.tenDe?.trim() || tieuDe,
    },
    phanCauTruc,
    extraTemplates,
    globalCols: effectivePrefs.globalCols,
    includeLessonLabels: false,
    mode: effectivePrefs.mode === 'practice' ? 'practice' : 'exam',
    tieuDeFallback: tieuDe,
  });
  const draftDoc = buildExamTexFromTemplate(draftExamData, effectivePrefs, {
    mode: effectivePrefs.mode === 'practice' ? 'practice' : 'exam',
    answerKey: false,
  });

  const deTex: LatexFileEntry = {
    name: 'de-thi.tex',
    content: injectCustomTikzComment(
      renderBodyFromTemplateDoc(draftDoc),
      questions,
    ),
  };
  sources.push(deTex.content);

  const dapanTex: LatexFileEntry = {
    name: 'dapan.tex',
    content: buildDraftAnswersTex(
      questions,
      sources,
      effectivePrefs.includeLessonLabels,
    ),
  };
  const matranTex: LatexFileEntry = {
    name: 'matran.tex',
    content: buildDraftMatrixTex(questions, sources, phanCauTruc),
  };

  const preamble = buildExamPreambleFromPrefs(
    effectivePrefs,
    {
      ...effectivePrefs.meta,
      tenDe: effectivePrefs.meta.tenDe?.trim() || tieuDe,
    },
    effectivePrefs.mode === 'practice' ? 'practice' : 'exam',
  );
  const mainTex: LatexFileEntry = {
    name: 'main.tex',
    content: `${preamble}\n\n\\begin{document}\n\\solfalse\n\\input{de-thi.tex}\n\\clearpage\n\\soltrue\n\\input{dapan.tex}\n\\clearpage\n\\input{matran.tex}\n\\end{document}\n`,
  };

  return [mainTex, deTex, dapanTex, matranTex];
}

// ==================== OVERLEAF POST & ZIP HELPERS ====================

export function maHoaUtf8Base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export interface OverleafFormField {
  name: 'snip_uri[]' | 'snip_name[]' | 'engine' | 'main_document';
  value: string;
}

export const OVERLEAF_DOCS_ACTION = 'https://www.overleaf.com/docs';

export function taoDuLieuFormOverleaf(files: LatexFileEntry[]): OverleafFormField[] {
  const fields: OverleafFormField[] = [];
  for (const file of files) {
    const mime = file.name.endsWith('.tex') ? 'application/x-tex' : 'text/plain';
    const b64 = maHoaUtf8Base64(file.content);
    fields.push({
      name: 'snip_uri[]',
      value: `data:${mime};base64,${b64}`,
    });
    fields.push({
      name: 'snip_name[]',
      value: file.name,
    });
  }
  fields.push({
    name: 'engine',
    value: 'xelatex',
  });
  fields.push({
    name: 'main_document',
    value: 'main.tex',
  });
  return fields;
}

/**
 * Dynamically creates and submits a POST form to https://www.overleaf.com/docs
 * with multi-file snip_uri[] and snip_name[] entries.
 */
export function moDuAnTrongOverleaf(files: LatexFileEntry[]): void {
  if (files.length === 0) return;
  const form = document.createElement('form');
  form.action = OVERLEAF_DOCS_ACTION;
  form.method = 'POST';
  form.target = '_blank';
  form.style.display = 'none';

  const fields = taoDuLieuFormOverleaf(files);
  for (const field of fields) {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = field.name;
    input.value = field.value;
    form.appendChild(input);
  }

  document.body.appendChild(form);
  form.submit();
  document.body.removeChild(form);
}

export async function taoZipDuAnLaTeX(
  files: LatexFileEntry[],
  extraCsv?: { name: string; content: string } | null,
): Promise<Uint8Array> {
  const zip = new JSZip();
  for (const file of files) {
    zip.file(file.name, file.content);
  }
  if (extraCsv && extraCsv.content) {
    zip.file(extraCsv.name, extraCsv.content);
  }
  return zip.generateAsync({ type: 'uint8array' });
}

export async function taiXuongZipLaTeX(
  files: LatexFileEntry[],
  zipFilename: string,
  variantsForCsv?: MaDeDaTron[],
): Promise<void> {
  const csvContent =
    variantsForCsv && variantsForCsv.length > 0
      ? xuatBangDapAnCSV(variantsForCsv)
      : '';
  const bytes = await taoZipDuAnLaTeX(
    files,
    csvContent ? { name: 'bang-dap-an.csv', content: csvContent } : null,
  );
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/zip' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = zipFilename.endsWith('.zip') ? zipFilename : `${zipFilename}.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function taiXuongFileTex(content: string, filename: string): void {
  const blob = new Blob([content], { type: 'application/x-tex;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.tex') ? filename : `${filename}.tex`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// Keep unused type reference clean if needed
export type _CauHoiTrongMaDeRef = CauHoiTrongMaDe;
