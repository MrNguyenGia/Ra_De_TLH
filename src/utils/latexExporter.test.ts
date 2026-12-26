import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { BO_CAU_HOI_MAU } from '../data/sampleQuestions.ts';
import type { CauHinhTronDe, CauHoi } from '../types/exam.ts';
import { taoCauHinhTronDeMacDinh, tronBoDeThi } from './examShuffler.ts';
import {
  OVERLEAF_DOCS_ACTION,
  chuanHoaTextLaTeX,
  phatHienGoiLaTeX,
  taoBoFileLaTeXChoCacMaDe,
  taoBoFileLaTeXChoDanhSach,
  taoDuLieuFormOverleaf,
  taoPhanMoDauLaTeX,
  taoZipDuAnLaTeX,
  xuatDanhSachCauHoiTexHoanChinh,
  xuatMaDeTexHoanChinh,
} from './latexExporter.ts';

test('phatHienGoiLaTeX chỉ nạp đúng gói cần dùng trong 8 gói được hỗ trợ', () => {
  // 1. Chỉ tiếng Việt thuần, không công thức, không hình: vẫn luôn nạp tikz + arrows.meta,calc,patterns
  const plain = phatHienGoiLaTeX(['Câu 1. Chọn phát biểu đúng về chuyển động thẳng đều.']);
  assert.deepEqual(plain.packages, ['vietnam', 'tikz']);
  assert.deepEqual(plain.tikzLibraries, ['arrows.meta', 'calc', 'patterns']);

  // 2. Chỉ Toán học + đồ thị tikzpicture
  const mathTikz = phatHienGoiLaTeX([
    'Tìm cực trị của hàm số $y = x^2 - 2x$',
    '\\begin{tikzpicture}\\draw (0,0) -- (1,1);\\end{tikzpicture}',
  ]);
  assert.deepEqual(mathTikz.packages, ['vietnam', 'amsmath', 'tikz']);

  // 3. Hóa học mhchem + chemfig (không nạp circuitikz, tkz-tab, pgfplots)
  const chem = phatHienGoiLaTeX([
    'Phản ứng $\\ce{HCl + NaOH -> NaCl + H2O}$',
    '\\chemfig{CH_3-COO-C_2H_5}',
  ]);
  assert.deepEqual(chem.packages, ['vietnam', 'amsmath', 'mhchem', 'tikz', 'chemfig']);

  // 4. Bảng biến thiên tkz-tab + pgfplots + circuitikz
  const mixed = phatHienGoiLaTeX([
    'Đồ thị và mạch RLC',
    '\\begin{tikzpicture}\\tkzTabInit{$x$/1,$y$/2}{$-\\infty$,$+\\infty$}\\end{tikzpicture}',
    '\\begin{tikzpicture}\\begin{axis}\\addplot{x^2};\\end{axis}\\end{tikzpicture}',
    '\\begin{circuitikz}\\draw (0,0) to[R] (2,0);\\end{circuitikz}',
  ]);
  assert.deepEqual(mixed.packages, [
    'vietnam',
    'amsmath',
    'tikz',
    'pgfplots',
    'circuitikz',
    'tkz-tab',
  ]);
});

test('chuanHoaTextLaTeX thoát ký tự đặc biệt ngoài chế độ toán nhưng giữ nguyên công thức $...$', () => {
  const input = 'Hiệu suất đạt 85% với $x_1 = \\frac{1}{2}$ và 100% $\\ce{H2SO4}$';
  const out = chuanHoaTextLaTeX(input);
  assert.equal(out, 'Hiệu suất đạt 85\\% với $x_1 = \\frac{1}{2}$ và 100\\% $\\ce{H2SO4}$');
  assert.equal(
    chuanHoaTextLaTeX('Lấy g = 10 m/s^2.\na) Tính gia tốc. Giá $5'),
    'Lấy g = 10 m/s$^{2}$. \\par\na) Tính gia tốc. Giá \\$5',
  );
});

test('xuatDanhSachCauHoiTexHoanChinh tạo file .tex hoàn chỉnh dùng ExamTemplate XeLaTeX', () => {
  const mathOnly: CauHoi[] = [BO_CAU_HOI_MAU[0]];
  const tex = xuatDanhSachCauHoiTexHoanChinh(mathOnly, 'ĐỀ KIỂM TRA TOÁN');
  assert.ok(tex.startsWith('% !TEX program = xelatex'));
  assert.match(tex, /\\documentclass\[12pt,a4paper\]\{article\}/);
  assert.match(tex, /\\usepackage\{fontspec\}/);
  assert.match(tex, /\\usepackage\{amsmath,amssymb\}/);
  assert.match(tex, /\\usepackage\{tikz\}/);
  assert.match(tex, /\\MakeTitle/);
  assert.match(tex, /\\begin\{tikzpicture\}/);
  assert.match(tex, /\\end\{document\}/);
});

test('taoBoFileLaTeXChoCacMaDe gói nhiều mã đề thành nhiều file kèm dapan.tex và matran.tex', () => {
  const cfg: CauHinhTronDe = {
    ...taoCauHinhTronDeMacDinh(BO_CAU_HOI_MAU),
    soMaDe: 3,
    maDeBatDau: 101,
    hatGiong: 'TEX-SEED',
  };
  const variants = tronBoDeThi(BO_CAU_HOI_MAU, cfg);
  const files = taoBoFileLaTeXChoCacMaDe(variants, cfg, 'Tổng hợp');

  assert.deepEqual(
    files.map((f) => f.name),
    ['main.tex', 'de-101.tex', 'de-102.tex', 'de-103.tex', 'dapan.tex', 'matran.tex'],
  );

  const mainContent = files[0].content;
  assert.ok(mainContent.startsWith('% !TEX program = xelatex'));
  assert.match(mainContent, /\\input\{de-101\.tex\}/);
  assert.match(mainContent, /\\input\{de-102\.tex\}/);
  assert.match(mainContent, /\\input\{de-103\.tex\}/);
  assert.match(mainContent, /\\input\{dapan\.tex\}/);
  assert.match(mainContent, /\\input\{matran\.tex\}/);
  assert.match(mainContent, /\\usepackage\{tikz\}/);

  const matrixContent = files.find((f) => f.name === 'matran.tex')?.content || '';
  assert.match(matrixContent, /MA TRẬN ĐỀ KIỂM TRA/);
  assert.match(matrixContent, /BẢNG ĐÁP ÁN TẤT CẢ MÃ ĐỀ/);
  assert.match(matrixContent, /Mã 101/);
  assert.match(matrixContent, /Mã 102/);
  assert.match(matrixContent, /Mã 103/);

  const singleVariantTex = xuatMaDeTexHoanChinh(variants[0], 'Tổng hợp');
  assert.ok(singleVariantTex.startsWith('% !TEX program = xelatex'));
  assert.match(singleVariantTex, /\\newcommand\{\\MaDe\}\{101\}/);
  assert.match(singleVariantTex, /\\begin\{document\}/);
});

test('taoDuLieuFormOverleaf và taoZipDuAnLaTeX đóng gói đúng nhiều file và file .zip hợp lệ', async () => {
  const files = taoBoFileLaTeXChoDanhSach(BO_CAU_HOI_MAU, 'ĐỀ MẪU TOÁN LÍ HÓA');
  assert.equal(OVERLEAF_DOCS_ACTION, 'https://www.overleaf.com/docs');

  const fields = taoDuLieuFormOverleaf(files);
  const names = fields.filter((f) => f.name === 'snip_name[]').map((f) => f.value);
  const uris = fields.filter((f) => f.name === 'snip_uri[]').map((f) => f.value);
  assert.deepEqual(names, ['main.tex', 'de-thi.tex', 'dapan.tex', 'matran.tex']);
  assert.equal(uris.length, 4);
  for (const uri of uris) {
    assert.ok(uri.startsWith('data:application/x-tex;base64,'));
  }

  const zipBytes = await taoZipDuAnLaTeX(files, {
    name: 'bang-dap-an.csv',
    content: '\uFEFFCâu,Đáp án\nCâu 1,A',
  });
  const loaded = await JSZip.loadAsync(zipBytes);
  const zipFiles = Object.keys(loaded.files).sort();
  assert.deepEqual(zipFiles, [
    'bang-dap-an.csv',
    'dapan.tex',
    'de-thi.tex',
    'main.tex',
    'matran.tex',
  ]);
  const extractedMain = await loaded.file('main.tex')?.async('string');
  assert.ok(extractedMain?.includes('\\input{matran.tex}'));

  const draftMatrix = files.find((f) => f.name === 'matran.tex')?.content || '';
  assert.match(draftMatrix, /\\textbf\{Tổng cộng\}.*\\textbf\{10\} \\\\/);
  assert.equal(draftMatrix.includes('Xem dapan.tex'), false);

  const longEssay: CauHoi = {
    ...BO_CAU_HOI_MAU[3],
    dapAn:
      'Một lời giải tự luận rất dài vượt quá bảy mươi lăm ký tự để kiểm tra bảng đáp án nhanh không bao giờ sinh ra liên kết tới file không tồn tại.',
  };
  const filesWithLongEssay = taoBoFileLaTeXChoDanhSach([longEssay], 'ĐỀ TỰ LUẬN');
  const essayMatrix = filesWithLongEssay.find((f) => f.name === 'matran.tex')?.content || '';
  assert.equal(essayMatrix.includes('Xem dapan.tex'), false);
  assert.ok(
    essayMatrix.includes('...') || essayMatrix.includes('Xem phần Đáp án và lời giải'),
  );

  const formulaLongEssay: CauHoi = {
    ...BO_CAU_HOI_MAU[3],
    dapAn:
      '$x_1 = 10t + t^2;\\ x_2 = 100 - t^2;\\ v_1 = 10 + 2t\\ (\\text{m/s});\\ v_2 = -2t\\ (\\text{m/s});\\ t = 5\\text{ s}$',
  };
  const filesWithFormulaEssay = taoBoFileLaTeXChoDanhSach(
    [formulaLongEssay],
    'ĐỀ TỰ LUẬN CÔNG THỨC',
  );
  const formulaMatrix =
    filesWithFormulaEssay.find((f) => f.name === 'matran.tex')?.content || '';
  assert.equal(formulaMatrix.includes('Xem dapan.tex'), false);
  assert.match(formulaMatrix, /Xem phần Đáp án và lời giải/);

  void taoPhanMoDauLaTeX;
});

test('xuất LaTeX tự bọc $...$ cho công thức trần ở phương án Câu 9 và Câu 10 (chống mất \\vec, lệch \\frac, lộ \\_)', () => {
  // Câu 9: \vec và \frac thiếu $...$
  assert.equal(chuanHoaTextLaTeX('\\vec{a} = \\frac{\\vec{F}}{m}.'), '$\\vec{a} = \\frac{\\vec{F}}{m}$.');
  assert.equal(chuanHoaTextLaTeX('\\vec{a} = m\\vec{F}.'), '$\\vec{a} = m\\vec{F}$.');
  assert.equal(chuanHoaTextLaTeX('\\vec{F} = m\\vec{a}.'), '$\\vec{F} = m\\vec{a}$.');

  // Câu 10: F_ms và \mu_t / μ_t thiếu $...$
  assert.equal(chuanHoaTextLaTeX('F_ms = \\mu_t N.'), '$F_{\\mathrm{ms}} = \\mu_t N$.');
  assert.equal(chuanHoaTextLaTeX('F_ms = \\mu_t P.'), '$F_{\\mathrm{ms}} = \\mu_t P$.');
  assert.equal(chuanHoaTextLaTeX('F_ms = \\frac{N}{\\mu_t}.'), '$F_{\\mathrm{ms}} = \\frac{N}{\\mu_t}$.');
  assert.equal(chuanHoaTextLaTeX('F_ms = \\mu_t ma.'), '$F_{\\mathrm{ms}} = \\mu_t ma$.');
  assert.equal(chuanHoaTextLaTeX('F_ms = μ_t N.'), '$F_{\\mathrm{ms}} = \\mu_t N$.');
  assert.equal(chuanHoaTextLaTeX('F_ms = N/μ_t.'), '$F_{\\mathrm{ms}} = N/\\mu_t$.');

  const q9: CauHoi = {
    id: 'c9',
    dang: 'nhieu_lua_chon',
    mucDo: 'Nhận biết',
    noiDung:
      'Biểu thức của định luật II Newton liên hệ giữa gia tốc $\\vec{a}$ của vật, khối lượng $m$ và hợp lực $\\vec{F}$ tác dụng lên vật là',
    phuongAn: [
      '\\vec{a} = \\frac{\\vec{F}}{m}.',
      '\\vec{a} = m\\vec{F}.',
      '\\vec{F} = m\\vec{a}.',
      '\\vec{a} = -\\frac{\\vec{F}}{m}.',
    ],
    dapAn: 'A',
    loiGiai: 'Theo định luật II Newton: $\\vec{a} = \\frac{\\vec{F}}{m}$ hay $\\vec{F} = m\\vec{a}$.',
    hinh: null,
  };
  const q10: CauHoi = {
    id: 'c10',
    dang: 'nhieu_lua_chon',
    mucDo: 'Nhận biết',
    noiDung: 'Công thức xác định độ lớn của lực ma sát trượt tác dụng lên vật chuyển động trên mặt phẳng ngang là',
    phuongAn: [
      'F_ms = \\mu_t N.',
      'F_ms = \\mu_t P.',
      'F_ms = \\frac{N}{\\mu_t}.',
      'F_ms = \\mu_t ma.',
    ],
    dapAn: 'A',
    loiGiai: 'Độ lớn lực ma sát trượt: F_ms = \\mu_t N.',
    hinh: null,
  };

  const singleTex = xuatDanhSachCauHoiTexHoanChinh([q9, q10], 'ĐỀ VẬT LÍ 10');
  assert.ok(singleTex.includes('$\\vec{a} = \\frac{\\vec{F}}{m}$.'));
  assert.ok(singleTex.includes('$\\vec{a} = m\\vec{F}$.'));
  assert.ok(singleTex.includes('$\\vec{F} = m\\vec{a}$.'));
  assert.ok(singleTex.includes('$F_{\\mathrm{ms}} = \\mu_t N$.'));
  assert.ok(singleTex.includes('$F_{\\mathrm{ms}} = \\mu_t P$.'));
  assert.ok(singleTex.includes('$F_{\\mathrm{ms}} = \\frac{N}{\\mu_t}$.'));
  assert.ok(singleTex.includes('$F_{\\mathrm{ms}} = \\mu_t ma$.'));
  assert.ok(!singleTex.includes('F\\_ms'));
  assert.ok(!singleTex.includes('\\mu\\_t'));

  const bundle = taoBoFileLaTeXChoDanhSach([q9, q10], 'ĐỀ VẬT LÍ 10');
  const deThi = bundle.find((f) => f.name === 'de-thi.tex')?.content || '';
  const dapan = bundle.find((f) => f.name === 'dapan.tex')?.content || '';
  assert.ok(deThi.includes('$\\vec{a} = \\frac{\\vec{F}}{m}$.'));
  assert.ok(deThi.includes('$F_{\\mathrm{ms}} = \\frac{N}{\\mu_t}$.'));
  assert.ok(!deThi.includes('F\\_ms'));
  assert.ok(dapan.includes('$F_{\\mathrm{ms}} = \\mu_t N$.'));
  assert.ok(!dapan.includes('F\\_ms'));
});

