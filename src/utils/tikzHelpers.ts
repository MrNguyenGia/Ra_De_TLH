export const MAX_TIKZ_AUTO_FIX_ATTEMPTS = 2;

const ALLOWED_TEX_PACKAGES = new Set([
  'tkz-tab',
  'circuitikz',
  'chemfig',
  'physics',
  'amsmath',
  'amssymb',
  'mhchem',
  'yquant',
  'kinematikz',
  'braids',
]);

export function lamSachMaTikZ(raw: string): string {
  let text = String(raw || '').trim();
  // Restore accidental single-escaped JSON control chars before TeX keywords
  text = text
    .replace(/\t(?=(?:kz|imes|heta|ikz|op\b|o\b))/g, '\\t')
    .replace(/\f(?=(?:rac|ill|oreach|ont))/g, '\\f')
    .replace(/\u0008(?=(?:egin|elow|lue|lack|ox))/g, '\\b')
    .replace(/\r(?=(?:ight|ed|otate))/g, '\\r');
  // Strip markdown code fences if present
  text = text.replace(/^```(?:latex|tex|tikz)?\s*/i, '').replace(/\s*```$/i, '').trim();
  // Strip accidental \documentclass / \begin{document} wrappers
  const docMatch = text.match(/\\begin\{document\}([\s\S]*?)\\end\{document\}/i);
  if (docMatch) {
    text = docMatch[1].trim();
  }
  return text;
}

export function chuanHoaTexPackages(raw: unknown): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const cleaned = raw
    .split(/[,\s|]+/)
    .map((p) => p.trim())
    .filter((p) => ALLOWED_TEX_PACKAGES.has(p));
  if (cleaned.length === 0) return undefined;
  // TikZJax accepts JSON object or single package name
  if (cleaned.length === 1) return cleaned[0];
  const obj: Record<string, string> = {};
  for (const pkg of cleaned) {
    obj[pkg] = '';
  }
  return JSON.stringify(obj);
}

export function trichXuatLoiTeX(rawLog: string): string {
  const text = String(rawLog || '').trim();
  if (!text) {
    return 'Lỗi biên dịch TikZ/LaTeX không xác định từ TikZJax.';
  }
  const lines = text.split(/\r?\n/);
  const important: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (
      line.startsWith('!') ||
      /^l\.\d+/.test(line) ||
      line.includes('Undefined control sequence') ||
      line.includes('Runaway argument') ||
      line.includes('Missing $') ||
      line.includes('Package pgf Error') ||
      line.includes('Package tikz Error') ||
      line.includes('Package circuitikz Error') ||
      line.includes('Package chemfig Error') ||
      line.includes('TikZJax render timeout')
    ) {
      important.push(line);
      if (lines[i + 1]?.trim() && !lines[i + 1].trim().startsWith('(')) {
        important.push(lines[i + 1].trim());
      }
    }
  }

  if (important.length > 0) {
    return [...new Set(important)].join('\n').slice(0, 1000);
  }
  return text.slice(-900);
}

export function apDungTyLeVaoTikZ(tikzCode: string, tyLe: number): string {
  const trimmed = tikzCode.trim();
  if (!Number.isFinite(tyLe) || Math.abs(tyLe - 1) < 0.01) {
    return trimmed;
  }
  const factor = Number(tyLe.toFixed(2));

  if (trimmed.includes('\\chemfig')) {
    const atomSep = (2.0 * factor).toFixed(2);
    if (/\\setchemfig\{[^}]*\}/.test(trimmed)) {
      return trimmed.replace(
        /\\setchemfig\{[^}]*\}/,
        `\\setchemfig{atom sep=${atomSep}em}`,
      );
    }
    return `\\setchemfig{atom sep=${atomSep}em}\n${trimmed}`;
  }

  if (/\\begin\{tikzpicture\}\s*\[/.test(trimmed)) {
    return trimmed.replace(
      /\\begin\{tikzpicture\}\s*\[/,
      `\\begin{tikzpicture}[scale=${factor}, transform shape, `,
    );
  }
  if (trimmed.includes('\\begin{tikzpicture}')) {
    return trimmed.replace(
      '\\begin{tikzpicture}',
      `\\begin{tikzpicture}[scale=${factor}, transform shape]`,
    );
  }
  if (/\\begin\{circuitikz\}\s*\[/.test(trimmed)) {
    return trimmed.replace(
      /\\begin\{circuitikz\}\s*\[/,
      `\\begin{circuitikz}[scale=${factor}, transform shape, `,
    );
  }
  if (trimmed.includes('\\begin{circuitikz}')) {
    return trimmed.replace(
      '\\begin{circuitikz}',
      `\\begin{circuitikz}[scale=${factor}, transform shape]`,
    );
  }
  return trimmed;
}

export function coTheTuSuaLoiTikZ(
  soLanDaSua: number,
  dangSua: boolean,
  laMauTuViet: boolean,
): boolean {
  return laMauTuViet && !dangSua && soLanDaSua < MAX_TIKZ_AUTO_FIX_ATTEMPTS;
}

export const FIGURE_LIBRARY_TIKZ_LIBS = [
  'arrows.meta',
  'calc',
  'patterns',
  'decorations.pathmorphing',
  'decorations.markings',
];

export const FIGURE_LIBRARY_TIKZSET = String.raw`\tikzset{
 fv/.style={-{Stealth[length=2.2mm]},red!70!black,thick},
 vv/.style={-{Stealth[length=2.2mm]},blue!70!black,thick},
 av/.style={-{Stealth[length=2.2mm]},green!50!black,thick},
 ax/.style={-{Stealth[length=2mm]},thick},
 dim/.style={{Stealth[length=1.8mm]}-{Stealth[length=1.8mm]},thin},
 grd/.style={pattern=north east lines,draw=none},
 blk/.style={draw,thick,fill=blue!10},
 ball/.style={circle,draw,thick,fill=orange!30,inner sep=0pt,minimum size=5mm},
 gl/.style={gray!60,very thin,dashed},
 box/.style={draw,thick,rounded corners=1pt,fill=white,align=center,font=\small},
 wire/.style={thick},
}`;

export function sanitiseTikZForBrowserPreview(code: string): string {
  // TikZJax runs pdftex without full UTF-8 Vietnamese/Unicode inputenc mappings.
  // Normalize symbols & strip Vietnamese diacritics strictly for browser SVG preview.
  return code
    .replace(/°/g, '\\ensuremath{^\\circ}')
    .replace(/[µμ]/g, '\\ensuremath{\\mu}')
    .replace(/[ΩΩ]/g, '\\ensuremath{\\Omega}')
    .replace(/ℓ/g, '\\ensuremath{\\ell}')
    .replace(/[∆Δ]/g, '\\ensuremath{\\Delta}')
    .replace(/α/g, '\\ensuremath{\\alpha}')
    .replace(/β/g, '\\ensuremath{\\beta}')
    .replace(/γ/g, '\\ensuremath{\\gamma}')
    .replace(/φ/g, '\\ensuremath{\\varphi}')
    .replace(/λ/g, '\\ensuremath{\\lambda}')
    .replace(/ω/g, '\\ensuremath{\\omega}')
    .replace(/π/g, '\\ensuremath{\\pi}')
    .replace(/×/g, '\\ensuremath{\\times}')
    .replace(/−/g, '-')
    .replace(/[–—]/g, '-')
    .replace(/′/g, "'")
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x00-\x7F]/g, '');
}

export function injectFigureLibraryPreludeForTikZJax(rawCode: string): string {
  const cleaned = lamSachMaTikZ(rawCode);
  if (!cleaned) return cleaned;
  const code = sanitiseTikZForBrowserPreview(cleaned);
  if (!code.includes('\\begin{tikzpicture}')) return code;
  if (code.includes('\\tikzset{') && code.includes('fv/.style=')) {
    return code;
  }
  const idx = code.indexOf('\\begin{tikzpicture}');
  const before = code.slice(0, idx).trim();
  const rest = code.slice(idx);
  return before
    ? `${before}\n${FIGURE_LIBRARY_TIKZSET}\n${rest}`
    : `${FIGURE_LIBRARY_TIKZSET}\n${rest}`;
}


