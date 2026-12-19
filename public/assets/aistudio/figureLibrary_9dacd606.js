// figureLibrary.js - KHO MẪU HÌNH Vật lí 10, 11, 12 (SGK Kết nối tri thức). Sinh mã TikZ bằng code, không nhờ AI vẽ.
// API: render(id, params) | forLesson('L10-B09') | toCheckTemplates() | list() | PRELUDE
// File này được gộp tự động từ nhiều module; sửa trong figlib/*.js rồi chạy lại bundle.js.
'use strict';
(function () {
const __defs = {}, __cache = {};
function __req(n) { n = n.replace('./', ''); if (__cache[n]) return __cache[n].exports; const m = { exports: {} }; __cache[n] = m; __defs[n](m, m.exports, __req); return m.exports; }
__defs['core'] = function (module, exports, require) {
// figureLibrary.js - Kho mẫu hình Vật lí 10, 11, 12 (SGK Kết nối tri thức) sinh mã TikZ bằng code (không nhờ AI vẽ).
// Mỗi mẫu: { id, name, lessons:['L10-B09',...], kw:[từ khóa trong đề], params:{tên:{def, u?, note?}}, tikz(p) -> chuỗi TikZ }
// Dùng: render(id, params) -> \begin{tikzpicture}...\end{tikzpicture}
// Chỉ dùng thư viện TikZ cơ bản để xem trước được bằng TikZJax: arrows.meta, calc, patterns, decorations.pathmorphing, decorations.markings.
'use strict';

const PRELUDE = String.raw`\usepackage{tikz}
\usetikzlibrary{arrows.meta,calc,patterns,decorations.pathmorphing,decorations.markings}
\tikzset{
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

const REG = {};
const reg = t => { if (REG[t.id]) throw new Error('trùng id ' + t.id); REG[t.id] = t; };

// ---- tiện ích định dạng ----
const f2 = x => { const s = (Math.round(x * 1000) / 1000).toString(); return s === '-0' ? '0' : s; };
const P = (x, y) => `(${f2(x)},${f2(y)})`;
const rad = d => d * Math.PI / 180;
const num = s => { const m = String(s == null ? '' : s).match(/-?\d+(?:[.,]\d+)?/); return m ? parseFloat(m[0].replace(',', '.')) : NaN; };
const UN = { 'Ω': '\\Omega', 'μ': '\\mu ', 'µ': '\\mu ', '°C': '^\\circ\\mathrm{C}', '°': '^\\circ' };
// lab("2,5 kg") -> $2{,}5\,\mathrm{kg}$ ; lab("h") -> $h$ ; chuỗi có $ giữ nguyên
function lab(s) {
  s = String(s == null ? '' : s).trim();
  if (s === '') return '';
  if (s.includes('$')) return s;
  const m = s.match(/^(-?\d+(?:[.,]\d+)?)\s*(.*)$/);
  if (!m) return `$${s}$`;
  const n = m[1].replace(',', '{,}');
  let u = m[2];
  if (!u) return `$${n}$`;
  if (u === '°') return `$${n}^\\circ$`;
  if (u.includes('Ω')) { const [a, b] = u.split('Ω'); return `$${n}\\,${a ? '\\mathrm{' + a + '}' : ''}\\Omega${b ? '\\mathrm{' + b + '}' : ''}$`; }
  for (const k of Object.keys(UN)) u = u.split(k).join(UN[k]);
  if (/^[A-Za-z/^0-9²³.\s-]+$/.test(m[2])) u = m[2].replace('²', '^2').replace('³', '^3');
  return `$${n}\\,\\mathrm{${u}}$`;
}
// nhãn vectơ lực: có giá trị -> $F = 20\,\mathrm{N}$ ; không có -> $\vec F$
const vl = (sym, val) => (val === undefined || val === null || String(val).trim() === '' || /^[a-zA-Z_{}]+$/.test(String(val).trim())) ? `$\\vec ${sym}$` : `$${sym}=${lab(val).replace(/^\$|\$$/g, '')}$`;
const txt = s => String(s).replace(/([#%&_$^~{}\\])/g, '\\$1');   // chữ thường trong node (tiếng Việt)
const list = (s, sep = ';') => String(s).split(sep).map(x => x.trim()).filter(x => x !== '');
const pairs = s => list(s).map(r => r.split(',').map(x => parseFloat(x.trim().replace(',', '.'))));
const bool = v => v === true || v === 'true' || v === 1 || v === '1';

// đường cong từ hàm: trả "plot[smooth] coordinates {...}"
function curve(fn, a, b, n = 60) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const t = a + (b - a) * i / n; pts.push(P(...fn(t))); }
  return `plot[smooth] coordinates {${pts.join(' ')}}`;
}
const ground = (x1, x2, y = 0, d = 0.22) => `\\draw[thick] ${P(x1, y)}--${P(x2, y)}; \\fill[grd] ${P(x1, y - d)} rectangle ${P(x2, y)};\n`;
const ceiling = (x1, x2, y = 0, d = 0.22) => `\\draw[thick] ${P(x1, y)}--${P(x2, y)}; \\fill[grd] ${P(x1, y)} rectangle ${P(x2, y + d)};\n`;
const spring = (a, b, n = 'pre length=2.5mm,post length=2.5mm') => `\\draw[decorate,decoration={coil,aspect=0.5,segment length=2.2mm,amplitude=2mm,${n}}] ${a} -- ${b};\n`;
const vec = (style, a, b, label = '', pos = 'above', extra = '') => `\\draw[${style}] ${a} -- ${b}${label ? ` node[${pos}${extra ? ',' + extra : ''}] {${label}}` : ''};\n`;
const car = (x, y, fill = 'blue!20', label = '', w = 1.1) => `\\draw[thick,fill=${fill},rounded corners=2pt] ${P(x, y + 0.18)} rectangle ${P(x + w, y + 0.62)}; \\draw[thick,fill=white] ${P(x + 0.25, y + 0.18)} circle (0.14) ${P(x + w - 0.25, y + 0.18)} circle (0.14);${label ? ` \\node at ${P(x + w / 2, y + 0.4)} {\\scriptsize ${label}};` : ''}\n`;
const block = (x, y, w, h, label = '', fill = 'blue!10') => `\\draw[thick,fill=${fill}] ${P(x, y)} rectangle ${P(x + w, y + h)};${label ? ` \\node at ${P(x + w / 2, y + h / 2)} {${label}};` : ''}\n`;

// khung vẽ đồ thị: gốc (0,0), trục dài w, h
function axes(w, h, xl, yl, ymin = 0, extra = '') {
  return `\\draw[ax] ${P(0, ymin)}--${P(w + 0.35, ymin)} node[right]{${xl}}; \\draw[ax] ${P(0, ymin ? ymin : 0)}--${P(0, h + 0.35)} node[above]{${yl}}; \\node[below left] at (0,0) {$O$};\n` + extra;
}
// đồ thị gấp khúc từ chuỗi điểm "t,v;t,v" , tự co về khung w x h; chiếu đứt nét lên trục
function polyGraph(points, w, h, xl, yl, opt = {}) {
  const ps = pairs(points);
  const xmax = Math.max(...ps.map(p => p[0])) || 1;
  const ymax = Math.max(0, ...ps.map(p => p[1])), ymin = Math.min(0, ...ps.map(p => p[1]));
  const sy = h / ((ymax - ymin) || 1), sx = w / xmax;
  const X = x => x * sx, Y = y => (y) * sy;
  let s = `\\draw[ax] ${P(0, Y(ymin) - 0.1)}--${P(0, Y(ymax) + 0.5)} node[above]{${yl}}; \\draw[ax] ${P(-0.1, 0)}--${P(w + 0.5, 0)} node[right]{${xl}}; \\node[below left] at (0,0) {$O$};\n`;
  if (bool(opt.shade)) s += `\\fill[blue!15] ${P(0, 0)} -- ${ps.map(p => P(X(p[0]), Y(p[1]))).join(' -- ')} -- ${P(X(ps[ps.length - 1][0]), 0)} -- cycle;\n`;
  s += `\\draw[thick,blue!70!black] ${ps.map(p => P(X(p[0]), Y(p[1]))).join(' -- ')};\n`;
  if (opt.grid !== false) for (const p of ps) {
    if (p[0] === 0 && p[1] === 0) continue;
    if (p[1] !== 0) s += `\\draw[gl] ${P(X(p[0]), 0)} -- ${P(X(p[0]), Y(p[1]))} -- ${P(0, Y(p[1]))};\n\\node[left,font=\\scriptsize] at ${P(0, Y(p[1]))} {${f2(p[1]).replace('.', '{,}')}};\n`;
    if (p[0] !== 0) s += `\\node[${p[1] < 0 ? 'above' : 'below'},font=\\scriptsize] at ${P(X(p[0]), 0)} {${f2(p[0]).replace('.', '{,}')}};\n`;
    if (p[1] === 0) s += `\\fill ${P(X(p[0]), 0)} circle (0.04);\n`;
  }
  return s;
}

function render(id, params = {}, opts = {}) {
  const t = REG[id];
  if (!t) throw new Error('Không có mẫu hình: ' + id);
  const p = {};
  for (const [k, v] of Object.entries(t.params || {})) p[k] = v.def;
  for (const [k, v] of Object.entries(params || {})) {
    if (!(k in (t.params || {}))) throw new Error(`Mẫu ${id} không có tham số "${k}"`);
    p[k] = v;
  }
  return `\\begin{tikzpicture}[scale=${opts.scale || 1},line cap=round,line join=round,>=Stealth]\n${t.tikz(p)}\\end{tikzpicture}`;
}

module.exports = { REG, reg, PRELUDE, render, vl, f2, P, rad, num, lab, txt, list, pairs, bool, curve, ground, ceiling, spring, vec, car, block, axes, polyGraph };

};
__defs['l10a'] = function (module, exports, require) {
const { reg, f2, P, rad, num, lab, txt, list, pairs, bool, curve, ground, ceiling, spring, vec, car, block, polyGraph } = require('./core');
const S = Math.sin, C = Math.cos;

// ===== Chương I. Mở đầu =====
reg({ id: 'method_flow', name: 'Sơ đồ phương pháp nghiên cứu vật lí', lessons: ['L10-B01'],
  kw: ['phương pháp thực nghiệm', 'phương pháp lí thuyết', 'quan sát', 'giả thuyết', 'kết luận', 'đối tượng nghiên cứu'],
  params: { steps: { def: 'Quan sát hiện tượng;Đề xuất giả thuyết;Thiết kế thí nghiệm;Rút ra kết luận' } },
  tikz(p) { const s = list(p.steps); let o = ''; s.forEach((t, i) => { const x = i * 2.6; o += `\\node[box,text width=2cm,minimum height=1.1cm] (n${i}) at ${P(x, 0)} {${txt(t)}};\n`; if (i) o += `\\draw[ax] (n${i - 1}) -- (n${i});\n`; }); return o; } });

reg({ id: 'safety_signs', name: 'Biển báo an toàn phòng thực hành', lessons: ['L10-B02'],
  kw: ['an toàn', 'biển báo', 'điện cao áp', 'cháy nổ', 'nhiệt độ cao', 'tia laser', 'phòng thực hành'],
  params: { kinds: { def: 'electric;fire;hot;laser' } },
  tikz(p) {
    const cap = { electric: 'Nguy hiểm điện', fire: 'Chất dễ cháy', hot: 'Nhiệt độ cao', laser: 'Tia laser' };
    let o = '';
    list(p.kinds).forEach((k, i) => {
      const x = i * 2.1;
      o += `\\begin{scope}[shift={(${f2(x)},0)}]\\draw[thick,fill=yellow!80,rounded corners=1pt] (0,0)--(1.7,0)--(0.85,1.5)--cycle;\n`;
      if (k === 'electric') o += `\\fill (0.95,1.0)--(0.65,0.58)--(0.83,0.58)--(0.72,0.2)--(1.07,0.72)--(0.87,0.72)--cycle;\n`;
      else if (k === 'fire') o += `\\fill (0.85,0.2) .. controls (0.4,0.3) and (0.5,0.7) .. (0.68,0.88) .. controls (0.72,0.7) and (0.85,0.75) .. (0.9,1.0) .. controls (1.2,0.75) and (1.3,0.3) .. (0.85,0.2);\n`;
      else if (k === 'hot') o += [0.6, 0.85, 1.1].map(x0 => `\\draw[thick] ${curve(y => [x0 + 0.06 * S(rad(y * 900)), y], 0.25, 0.9, 16)};`).join('\n') + '\n';
      else o += `\\draw[thick] (0.85,0.55) circle (0.12); ` + [0, 60, 120, 180, 240, 300].map(a => `\\draw[thick] ${P(0.85 + 0.16 * C(rad(a)), 0.55 + 0.16 * S(rad(a)))}--${P(0.85 + 0.34 * C(rad(a)), 0.55 + 0.34 * S(rad(a)))};`).join(' ') + '\n';
      o += `\\node[below,font=\\scriptsize,text width=1.9cm,align=center] at (0.85,0) {${cap[k] || txt(k)}};\\end{scope}\n`;
    });
    return o;
  } });

reg({ id: 'data_table', name: 'Bảng số liệu', lessons: ['L10-B03', 'L10-B06', 'L10-B11', 'L10-B22', 'L10-B30', 'L11-B10', 'L11-B15', 'L11-B26', 'L12-B04'],
  kw: ['bảng số liệu', 'bảng', 'kết quả đo', 'lần đo', 'sai số'],
  params: { cols: { def: 'Lần đo;$s$ (m);$t$ (s)' }, rows: { def: '1;0,50;0,32|2;0,50;0,31|3;0,50;0,33' }, cw: { def: '2' } },
  tikz(p) {
    const cols = list(p.cols), rows = String(p.rows).split('|').map(r => list(r)), w = parseFloat(p.cw) || 2, h = 0.62;
    const n = rows.length + 1; let o = '';
    for (let r = 0; r <= n; r++) o += `\\draw ${P(0, -r * h)}--${P(cols.length * w, -r * h)};\n`;
    for (let c = 0; c <= cols.length; c++) o += `\\draw ${P(c * w, 0)}--${P(c * w, -n * h)};\n`;
    cols.forEach((t, c) => o += `\\node[font=\\small\\bfseries] at ${P(c * w + w / 2, -h / 2)} {${/\$/.test(t) ? t : txt(t)}};\n`);
    rows.forEach((r, i) => r.forEach((t, c) => o += `\\node[font=\\small] at ${P(c * w + w / 2, -(i + 1.5) * h)} {${/^-?[\d.,]+$/.test(t) ? '$' + t.replace(',', '{,}') + '$' : (/\$/.test(t) ? t : txt(t))}};\n`));
    return o;
  } });

reg({ id: 'ruler_reading', name: 'Đọc số đo trên thước', lessons: ['L10-B03'],
  kw: ['thước', 'độ chia nhỏ nhất', 'đọc kết quả', 'chiều dài đo được', 'vạch'],
  params: { length: { def: '6,4 cm', u: 'cm' }, len_max: { def: '10' } },
  tikz(p) {
    const L = num(p.length), M = parseInt(p.len_max) || 10; let o = '';
    o += `\\draw[thick,fill=yellow!25] (-0.3,-0.9) rectangle (${M + 0.3},0);\n`;
    for (let i = 0; i <= M * 10; i++) { const x = i / 10, l = i % 10 === 0 ? 0.35 : i % 5 === 0 ? 0.25 : 0.15; o += `\\draw[thin] ${P(x, 0)}--${P(x, -l)};\n`; }
    for (let i = 0; i <= M; i++) o += `\\node[font=\\scriptsize] at ${P(i, -0.55)} {${i}};\n`;
    o += `\\node[font=\\scriptsize] at ${P(M + 0.1, -0.78)} {cm};\n`;
    o += `\\draw[thick,fill=blue!20] (0,0.1) rectangle ${P(L, 0.6)}; \\draw[gl] ${P(L, 0.6)}--${P(L, -0.9)};\n`;
    o += `\\draw[fv] ${P(L, 1.4)}--${P(L, 0.65)} node[pos=0,above,black]{${lab('?')}};\n`;
    return o;
  } });

// ===== Chương II. Động học =====
reg({ id: 'displacement_path', name: 'Độ dịch chuyển và quãng đường (một chiều)', lessons: ['L10-B04'],
  kw: ['độ dịch chuyển', 'quãng đường', 'đi được', 'quay lại', 'vị trí ban đầu', 'chiều dương'],
  params: { legs: { def: '4;-1,5', u: 'm' }, scale: { def: '1' } },
  tikz(p) {
    const legs = list(p.legs).map(s => parseFloat(s.replace(',', '.'))); const k = parseFloat(p.scale) || 1;
    let x = 0, o = ''; const xs = [0];
    legs.forEach(l => { x += l; xs.push(x); });
    const lo = Math.min(...xs, 0), hi = Math.max(...xs, 0);
    o += `\\draw[ax] ${P(lo * k - 0.6, 0)}--${P(hi * k + 0.8, 0)} node[right]{$x$}; \\fill (0,0) circle (0.05);\n`;
    for (let i = 0; i < legs.length; i++) {
      const a = xs[i] * k, b = xs[i + 1] * k, y = 0.55 + 0.55 * i;
      o += `\\draw[gl] ${P(a, 0)}--${P(a, y)}; \\draw[vv] ${P(a, y)}--${P(b, y)} node[midway,above,black,font=\\small]{${lab(f2(Math.abs(legs[i])).replace('.', ',') + ' m')}};\n`;
      o += `\\draw[gl] ${P(b, 0)}--${P(b, y)}; \\node[below,font=\\small] at ${P(b, -0.05)} {${'$' + 'ABCDEF'[i + 1] + '$'}};\n`;
    }
    const d = xs[xs.length - 1], s = legs.reduce((a, b) => a + Math.abs(b), 0);
    o += `\\node[below,font=\\small] at ${P(0, -0.05)} {$A$};\n`;
    o += `\\draw[fv] ${P(0, -0.95)}--${P(d * k, -0.95)} node[midway,below,black,font=\\small]{$d=${f2(d).replace('.', '{,}')}\\,\\mathrm{m}$};\n`;
    o += `\\node[font=\\small] at ${P((lo + hi) * k / 2, -1.9)} {$s=${f2(s).replace('.', '{,}')}\\,\\mathrm{m}$};\n`;
    return o;
  } });

reg({ id: 'two_vehicles', name: 'Hai xe chuyển động trên đường', lessons: ['L10-B05', 'L10-B09'],
  kw: ['hai xe', 'hai ô tô', 'xe a', 'xe b', 'đuổi kịp', 'gặp nhau', 'cùng chiều', 'ngược chiều', 'cách nhau'],
  params: { vA: { def: '15 m/s', u: 'm/s' }, vB: { def: '-10 m/s', u: 'm/s' }, gap: { def: '200 m', u: 'm' } },
  tikz(p) {
    let o = ground(-0.5, 8.5, 0) + car(0.3, 0, 'blue!25', '$A$') + car(6.3, 0, 'red!25', '$B$');
    const va = num(p.vA), vb = num(p.vB), la = Math.min(1.6, Math.max(0.5, Math.abs(va) / 10)), lb = Math.min(1.6, Math.max(0.5, Math.abs(vb) / 10));
    if (va) o += vec('vv', P(0.85, 0.9), P(0.85 + Math.sign(va) * la, 0.9), `$\\vec v_A$`, 'above');
    if (vb) o += vec('vv', P(6.85, 0.9), P(6.85 + Math.sign(vb) * lb, 0.9), `$\\vec v_B$`, 'above');
    o += `\\draw[dim] ${P(0.85, -0.55)}--${P(6.85, -0.55)} node[midway,below]{${lab(p.gap)}};\n\\draw[ax] ${P(-0.4, -1.3)}--${P(1.2, -1.3)} node[right]{$x$};\n`;
    return o;
  } });

reg({ id: 'boat_river', name: 'Tổng hợp vận tốc (thuyền qua sông)', lessons: ['L10-B05'],
  kw: ['thuyền', 'dòng nước', 'sông', 'vận tốc của thuyền so với nước', 'so với bờ', 'ca nô', 'tổng hợp vận tốc'],
  params: { vb: { def: '3 m/s', u: 'm/s' }, vr: { def: '4 m/s', u: 'm/s' } },
  tikz(p) {
    const a = Math.max(0.8, num(p.vr) * 0.6), b = Math.max(0.8, num(p.vb) * 0.6); let o = '';
    o += `\\draw[thick] (-1,-0.9)--(${f2(a + 1.5)},-0.9); \\draw[thick] (-1,${f2(b + 0.9)})--(${f2(a + 1.5)},${f2(b + 0.9)});\n\\node[font=\\scriptsize] at (${f2(a + 0.9)},${f2(b + 1.2)}) {bờ}; \\node[font=\\scriptsize] at (${f2(a + 0.9)},-1.2) {bờ};\n`;
    o += `\\foreach \\y in {0.2,${f2(b / 2 + 0.2)}} {\\draw[blue!40,->] (-0.8,\\y) -- (-0.1,\\y);}\n`;
    o += vec('vv', '(0,0)', P(0, b), `$\\vec v_{tn}$`, 'left') + vec('av', '(0,0)', P(a, 0), `$\\vec v_{nb}$`, 'below') + vec('fv', '(0,0)', P(a, b), `$\\vec v_{tb}$`, 'above right');
    o += `\\draw[gl] ${P(0, b)}--${P(a, b)}--${P(a, 0)};\n`;
    return o;
  } });

reg({ id: 'photogate_track', name: 'Thí nghiệm đo tốc độ (máng, cổng quang điện)', lessons: ['L10-B06', 'L10-B11'],
  kw: ['cổng quang điện', 'đồng hồ đo thời gian', 'thí nghiệm đo tốc độ', 'máng', 'tấm chắn sáng', 'xe', 'đo tốc độ'],
  params: { s: { def: '30 cm', u: 'cm' }, angle: { def: '8', u: 'deg' } },
  tikz(p) {
    const a = num(p.angle) || 0; let o = '';
    o += `\\begin{scope}[rotate=${-a}]\n\\draw[thick,fill=gray!15] (0,-0.12) rectangle (7.5,0);\n${car(0.4, 0, 'blue!20', '', 1.1)}\\draw[thick,fill=black] (1.3,0.62) rectangle (1.38,0.95);\n`;
    for (const x of [3, 6]) o += `\\draw[thick,fill=gray!30] ${P(x - 0.22, 0)} -- ${P(x - 0.22, 1.1)} -- ${P(x + 0.22, 1.1)} -- ${P(x + 0.22, 0)}; \\draw[gl] ${P(x, 0.6)}--${P(x, 0.9)};\n`;
    o += `\\draw[dim] (3,-0.45)--(6,-0.45) node[midway,below]{${lab(p.s)}};\\end{scope}\n`;
    o += `\\node[box,minimum width=2cm,minimum height=0.9cm,font=\\ttfamily\\small] at (8.5,2.2) {0.000};\\node[font=\\scriptsize] at (8.5,1.55) {đồng hồ đo thời gian};\n\\draw[thick] (3,1.1)..controls (3.5,2.3) .. (7.5,2.2); \\draw[thick] (6,1.1)..controls (6.2,1.8) .. (7.5,2.1);\n`;
    return o;
  } });

const graphT = (id, name, lessons, kw, xl, yl, pts, extra = {}) => reg({ id, name, lessons, kw,
  params: Object.assign({ points: { def: pts }, shade: { def: false }, xl: { def: xl }, yl: { def: yl } }, extra),
  tikz(p) { return polyGraph(p.points, 6, 3.4, p.xl, p.yl, { shade: p.shade }); } });
graphT('dx_t_graph', 'Đồ thị độ dịch chuyển – thời gian', ['L10-B07', 'L10-B05'], ['đồ thị độ dịch chuyển', 'đồ thị d - t', 'd - t', 'đồ thị tọa độ', 'x - t', 'độ dốc'], '$t\\,(\\mathrm{s})$', '$d\\,(\\mathrm{m})$', '0,0;2,4;4,4;6,0;8,-4');
graphT('vt_graph', 'Đồ thị vận tốc – thời gian', ['L10-B08', 'L10-B09', 'L10-B10'], ['đồ thị v', 'đồ thị vận tốc', 'v - t', 'v-t', 'diện tích', 'gia tốc'], '$t\\,(\\mathrm{s})$', '$v\\,(\\mathrm{m/s})$', '0,0;4,8;10,8;14,0');
graphT('at_graph', 'Đồ thị gia tốc – thời gian', ['L10-B08', 'L10-B09'], ['đồ thị gia tốc', 'a - t', 'a-t'], '$t\\,(\\mathrm{s})$', '$a\\,(\\mathrm{m/s^2})$', '0,2;4,2;4,-1;8,-1');
graphT('xt_graph', 'Đồ thị tọa độ – thời gian (hai chuyển động)', ['L10-B09', 'L10-B05'], ['phương trình chuyển động', 'tọa độ', 'x - t', 'gặp nhau'], '$t\\,(\\mathrm{s})$', '$x\\,(\\mathrm{m})$', '0,2;5,12');

reg({ id: 'xt_parabola', name: 'Đồ thị x – t của chuyển động biến đổi đều', lessons: ['L10-B09'],
  kw: ['parabol', 'x = x_0', 'phương trình chuyển động thẳng biến đổi đều', 'đồ thị tọa độ'],
  params: { x0: { def: '2' }, v0: { def: '1' }, a: { def: '2' }, tmax: { def: '4' } },
  tikz(p) {
    const x0 = num(p.x0), v0 = num(p.v0), a = num(p.a), T = num(p.tmax); const X = t => x0 + v0 * t + a * t * t / 2, ym = Math.max(X(T), X(0), 1), sx = 5 / T, sy = 3.2 / ym;
    return `\\draw[ax] (0,0)--(5.5,0) node[right]{$t$}; \\draw[ax] (0,0)--(0,3.8) node[above]{$x$}; \\node[below left] at (0,0) {$O$};\n\\draw[thick,blue!70!black] ${curve(t => [t * sx, X(t) * sy], 0, T)};\n\\draw[gl] (0,${f2(X(0) * sy)}) -- (0.3,${f2(X(0) * sy)}); \\node[left,font=\\scriptsize] at (0,${f2(X(0) * sy)}) {$x_0$};\n`;
  } });

reg({ id: 'free_fall', name: 'Vật rơi tự do', lessons: ['L10-B10', 'L10-B25', 'L10-B26'],
  kw: ['rơi tự do', 'thả rơi', 'thả vật', 'buông', 'độ cao h', 'chạm đất'],
  params: { h_label: { def: '45 m', u: 'm' }, v0_label: { def: '0', u: 'm/s' }, show_g: { def: true } },
  tikz(p) {
    let o = ground(-1.2, 1.5, 0) + `\\node[ball] at (0,4.1) {};\n\\draw[dim] (-0.9,0)--(-0.9,3.85) node[midway,left]{${lab(p.h_label)}};\n\\draw[gl] (-0.9,3.85)--(-0.3,3.85);\n`;
    o += `\\node[right,font=\\small] at (0.45,4.1) {$v_0=${String(p.v0_label).replace(/\s*m\/s/, '').replace('.', '{,}')}$};\n`;
    if (bool(p.show_g)) o += vec('fv', '(0.9,3.4)', '(0.9,2.3)', '$\\vec g$', 'right');
    return o;
  } });

reg({ id: 'free_fall_strobe', name: 'Ảnh hoạt nghiệm vật rơi', lessons: ['L10-B10', 'L10-B11'],
  kw: ['ảnh hoạt nghiệm', 'chụp ảnh liên tiếp', 'khoảng thời gian bằng nhau', 'vị trí liên tiếp', 'quãng đường tăng dần'],
  params: { n: { def: '6' } },
  tikz(p) { const n = parseInt(p.n) || 6; const Y = i => 0.18 * (i + 1) * (i + 1) - 0.18; let o = `\\draw[thick] (1,0)--(1,${f2(Y(n - 1))});\n`; for (let i = 0; i < n; i++) { const y = Y(i); o += `\\node[ball,minimum size=3mm] at (0,${f2(y)}) {};\\draw[thin] (0.9,${f2(y)})--(1.1,${f2(y)});\\node[right,font=\\scriptsize] at (1.1,${f2(y)}) {$${i}$};\n`; } return o + `\\node[font=\\scriptsize] at (0,-0.5) {vật rơi}; \\node[font=\\scriptsize] at (1.4,-0.5) {vị trí};\n`; } });

reg({ id: 'exp_free_fall', name: 'Thí nghiệm đo gia tốc rơi tự do', lessons: ['L10-B11'],
  kw: ['nam châm điện', 'cổng quang điện', 'đo gia tốc rơi tự do', 'viên bi', 'thước', 'đồng hồ'],
  params: { s: { def: '0,5 m', u: 'm' } },
  tikz(p) {
    return `\\draw[thick,fill=gray!30] (-1,-3.6) rectangle (2.2,-3.4); \\draw[thick] (0,-3.4)--(0,2); \\draw[thick,fill=gray!40] (0,1.8) rectangle (0.9,2.1); \\node[ball,minimum size=4mm] at (0.45,1.6) {};
\\node[font=\\scriptsize,right] at (1,1.95) {nam châm điện};
\\draw[thick,fill=gray!20] (0.15,-1.6) rectangle (0.85,-1.1); \\node[font=\\scriptsize,below] at (0.5,-1.65) {cổng quang điện};
\\draw[dim] (-0.5,1.6)--(-0.5,-1.35) node[midway,left]{${lab(p.s)}}; \\draw[gl] (-0.5,1.6)--(0.2,1.6); \\draw[gl] (-0.5,-1.35)--(0.15,-1.35);
\\node[box,minimum width=1.7cm,font=\\ttfamily\\small] at (3.6,-0.2) {0.000}; \\node[font=\\scriptsize] at (3.6,-0.75) {đồng hồ}; \\draw[thick] (0.85,-1.35) to[bend right=20] (3.6,-0.8);
`;
  } });

reg({ id: 'projectile', name: 'Chuyển động ném (xiên / ngang)', lessons: ['L10-B12'],
  kw: ['ném xiên', 'ném ngang', 'ném lên', 'quỹ đạo', 'tầm xa', 'tầm bay cao', 'chuyển động ném', 'góc ném', 'độ cao cực đại'],
  params: { v0: { def: '20 m/s', u: 'm/s' }, angle: { def: '45', u: 'deg' }, h: { def: '0 m', u: 'm' }, show_comp: { def: true } },
  tikz(p) {
    const v0 = num(p.v0), th = num(p.angle) || 0, h0 = Math.max(0, num(p.h) || 0), g = 10;
    const vx = v0 * C(rad(th)), vy = v0 * S(rad(th));
    const T = (vy + Math.sqrt(vy * vy + 2 * g * h0)) / g, Y = t => h0 + vy * t - g * t * t / 2, Lx = vx * T, Hm = h0 + (vy > 0 ? vy * vy / (2 * g) : 0);
    const k = Math.min(6 / (Lx || 1), 3.6 / (Hm || 1)); let o = ground(-0.5, Lx * k + 0.8, 0);
    o += `\\draw[thick,blue!70!black] ${curve(t => [vx * t * k, Y(t) * k], 0, T)};\n\\node[ball,minimum size=3.5mm] at ${P(0, h0 * k)} {};\n`;
    if (bool(p.show_comp)) { const s = 0.07 * k; const l = Math.max(1, Math.min(1.8, v0 / 14)); o += vec('vv', P(0, h0 * k), P(l * C(rad(th)), h0 * k + l * S(rad(th))), '$\\vec v_0$', 'above left'); if (th > 0) o += `\\draw[gl] ${P(0, h0 * k)}--${P(l * C(rad(th)), h0 * k)}; \\draw[gl] ${P(l * C(rad(th)), h0 * k)}--${P(l * C(rad(th)), h0 * k + l * S(rad(th)))};\n\\draw ${P(0.7, h0 * k)} arc (0:${th}:0.7) ; \\node[font=\\scriptsize] at ${P(0.95, h0 * k + 0.25)} {$\\alpha$};\n`; }
    if (th > 0) o += `\\draw[gl] ${P(vx * vy / g * k, 0)}--${P(vx * vy / g * k, Hm * k)}; \\draw[dim] ${P(vx * vy / g * k + 0.25, 0)}--${P(vx * vy / g * k + 0.25, Hm * k)} node[midway,right,font=\\small]{$H$};\n`;
    if (h0 > 0) o += `\\draw[dim] ${P(-0.45, 0)}--${P(-0.45, h0 * k)} node[midway,left,font=\\small]{$h$};\n`;
    o += `\\draw[dim] ${P(0, -0.45)}--${P(Lx * k, -0.45)} node[midway,below,font=\\small]{$L$};\n`;
    return o;
  } });
reg({ id: 'projectile_horizontal', name: 'Ném ngang từ độ cao h', lessons: ['L10-B12'],
  kw: ['ném ngang', 'theo phương ngang', 'từ độ cao', 'tầm xa', 'thời gian rơi'],
  params: { v0: { def: '10 m/s', u: 'm/s' }, h: { def: '20 m', u: 'm' } },
  tikz(p) {
    const v0 = num(p.v0), h0 = num(p.h), g = 10, T = Math.sqrt(2 * h0 / g), Lx = v0 * T, k = Math.min(5.5 / Lx, 3.4 / h0); let o = ground(-1, Lx * k + 0.6, 0);
    o += `\\draw[thick,fill=gray!20] (-1,${f2(h0 * k)}) rectangle (0,${f2(h0 * k - 0.25)}); \\draw[thick] (-1,${f2(h0 * k - 0.25)})--(-1,0);\n`;
    o += `\\draw[thick,blue!70!black] ${curve(t => [v0 * t * k, (h0 - g * t * t / 2) * k], 0, T)};\n\\node[ball,minimum size=3.5mm] at ${P(0.05, h0 * k + 0.1)} {};\n` + vec('vv', P(0.3, h0 * k + 0.1), P(1.3, h0 * k + 0.1), '$\\vec v_0$', 'above');
    const ex = Lx * k, ang = Math.atan2(g * T, v0), dx = 1.1 * C(ang), dy = 1.1 * S(ang); o += vec('fv', P(ex - dx, dy), P(ex, 0), '', 'right') + `\\node[font=\\small,right] at ${P(ex - dx / 2 + 0.05, dy / 2 + 0.1)} {$\\vec v$}; \\draw[gl] ${P(ex - dx, dy)}--${P(ex, dy)}--${P(ex, 0)};\n`;
    o += `\\draw[dim] ${P(-1.4, 0)}--${P(-1.4, h0 * k)} node[midway,left]{${lab(p.h)}}; \\draw[dim] ${P(0, -0.45)}--${P(ex, -0.45)} node[midway,below]{$L$};\n`;
    return o;
  } });

};
__defs['l10b'] = function (module, exports, require) {
const { vl, reg, f2, P, rad, num, lab, txt, list, pairs, bool, curve, ground, ceiling, spring, vec, car, block, polyGraph } = require('./core');
const S = Math.sin, C = Math.cos;

// ===== Chương III. Động lực học =====
reg({ id: 'force_vectors', name: 'Tổng hợp hai lực (quy tắc hình bình hành)', lessons: ['L10-B13', 'L10-B14'],
  kw: ['hợp lực', 'tổng hợp lực', 'hình bình hành', 'hai lực đồng quy', 'góc giữa hai lực', 'đồng quy'],
  params: { F1: { def: '3 N', u: 'N' }, F2: { def: '4 N', u: 'N' }, angle: { def: '90', u: 'deg' } },
  tikz(p) {
    const f1 = num(p.F1), f2v = num(p.F2), th = num(p.angle), k = 3.2 / Math.max(f1, f2v, 1);
    const a = [f1 * k, 0], b = [f2v * k * C(rad(th)), f2v * k * S(rad(th))], r = [a[0] + b[0], a[1] + b[1]];
    return vec('fv', '(0,0)', P(...a), vl('F_1', p.F1), 'below') + vec('fv', '(0,0)', P(...b), vl('F_2', p.F2), 'above left') + vec('vv', '(0,0)', P(...r), '$\\vec F$', 'above') +
      `\\draw[gl] ${P(...a)}--${P(...r)}--${P(...b)};\n\\draw ${P(0.6, 0)} arc (0:${th}:0.6); \\node[font=\\scriptsize] at ${P(0.85 * C(rad(th / 2)), 0.85 * S(rad(th / 2)))} {$\\alpha$};\n\\fill (0,0) circle (0.05); \\node[below left] at (0,0) {$O$};\n`;
  } });

reg({ id: 'force_decompose', name: 'Phân tích lực theo hai phương', lessons: ['L10-B13', 'L10-B23'],
  kw: ['phân tích lực', 'thành phần', 'hai phương vuông góc', 'hợp với phương ngang', 'lực thành phần'],
  params: { F: { def: '10 N', u: 'N' }, angle: { def: '30', u: 'deg' } },
  tikz(p) {
    const th = num(p.angle), L = 3.4, x = L * C(rad(th)), y = L * S(rad(th));
    return `\\draw[ax] (-0.3,0)--(4.4,0) node[right]{$x$}; \\draw[ax] (0,-0.3)--(0,3.4) node[above]{$y$};\n` + vec('fv', '(0,0)', P(x, y), vl('F', p.F), 'above right') + vec('av', '(0,0)', P(x, 0), '$\\vec F_x$', 'below') + vec('av', '(0,0)', P(0, y), '$\\vec F_y$', 'left') +
      `\\draw[gl] ${P(x, 0)}--${P(x, y)}--${P(0, y)}; \\draw ${P(0.9, 0)} arc (0:${th}:0.9); \\node[font=\\small] at ${P(1.15, 0.28)} {$${f2(th)}^\\circ$};\n`;
  } });

reg({ id: 'hanging_two_strings', name: 'Vật treo bằng hai dây', lessons: ['L10-B14', 'L10-B13', 'L10-B17'],
  kw: ['treo', 'hai sợi dây', 'sợi dây', 'cân bằng', 'lực căng', 'trần', 'điểm treo'],
  params: { alpha: { def: '30', u: 'deg' }, beta: { def: '60', u: 'deg' }, m: { def: '2 kg', u: 'kg' }, show_forces: { def: true } },
  tikz(p) {
    const a = num(p.alpha), b = num(p.beta), h = 2.4; const xl = -h / Math.tan(rad(a)), xr = h / Math.tan(rad(b));
    let o = ceiling(Math.min(xl, -1) - 0.6, Math.max(xr, 1) + 0.6, h) + `\\draw[thick] ${P(xl, h)}--(0,0)--${P(xr, h)};\n\\fill (0,0) circle (0.06); \\draw[thick] (0,0)--(0,-0.8); ` + block(-0.4, -1.5, 0.8, 0.7, lab(p.m)) + `\\draw[gl] (0,0)--(0,${h});\n`;
    o += `\\draw ${P(-0.9, 0)} arc (180:${180 - a}:0.9); \\node[font=\\scriptsize] at ${P(-1.25, 0.28)} {$\\alpha$}; \\draw ${P(0.9, 0)} arc (0:${b}:0.9); \\node[font=\\scriptsize] at ${P(1.2, 0.35)} {$\\beta$};\n`;
    if (bool(p.show_forces)) { o += vec('fv', '(0,0)', P(-C(rad(a)) * 1.5, S(rad(a)) * 1.5), '$\\vec T_1$', 'above left') + vec('fv', '(0,0)', P(C(rad(b)) * 1.5, S(rad(b)) * 1.5), '$\\vec T_2$', 'above right'); }
    return o.replace(`\\draw ${P(-0.9, 0)} arc (180:${180 - a}:0.9)`, `\\draw ${P(-0.9, 0)} arc (180:${180 - a}:0.9)`);
  } });

reg({ id: 'string_hang', name: 'Vật treo bằng dây (lực căng)', lessons: ['L10-B17', 'L10-B14'],
  kw: ['lực căng', 'treo vật', 'sợi dây', 'trọng lực', 'đứng yên', 'trần'],
  params: { m: { def: '3 kg', u: 'kg' } },
  tikz(p) { return ceiling(-1, 1, 3) + `\\draw[thick] (0,3)--(0,1.2);\n` + block(-0.5, 0.4, 1, 0.8, lab(p.m)) + vec('fv', '(0,1.2)', '(0,2.4)', '', 'right') + `\\node[right,font=\\small] at (0.1,1.9) {$\\vec T$};\n` + vec('fv', '(0,0.4)', '(0,-0.7)', '$\\vec P$', 'right'); } });

reg({ id: 'block_horizontal', name: 'Vật trên mặt ngang chịu lực kéo (ma sát)', lessons: ['L10-B15', 'L10-B16', 'L10-B18', 'L10-B20', 'L10-B23', 'L10-B24'],
  kw: ['mặt ngang', 'lực kéo', 'ma sát', 'hợp với phương ngang', 'trượt', 'hệ số ma sát', 'kéo vật', 'mặt phẳng ngang'],
  params: { F: { def: '20 N', u: 'N' }, angle: { def: '30', u: 'deg' }, m: { def: '5 kg', u: 'kg' }, show_forces: { def: true }, friction: { def: true } },
  tikz(p) {
    const th = num(p.angle) || 0; let o = ground(-1.5, 4.8, 0) + block(0.8, 0, 1.6, 1, '');
    o += `\\node[font=\\small] at (1.2,0.5) {${lab(p.m)}};\n`;
    if (bool(p.show_forces)) {
      o += vec('fv', '(1.6,0)', '(1.6,-1.0)', '$\\vec P$', 'right') + vec('fv', '(1.6,1)', '(1.6,2.0)', '$\\vec N$', 'right');
      const L = 2.0; o += vec('fv', '(2.4,0.5)', P(2.4 + L * C(rad(th)), 0.5 + L * S(rad(th))), vl('F', p.F), 'above');
      if (th) o += `\\draw[gl] ${P(2.4, 0.5)}--${P(4.8, 0.5)}; \\draw ${P(3.1, 0.5)} arc (0:${th}:0.7); \\node[font=\\scriptsize] at ${P(3.4, 0.64)} {$\\alpha$};\n`;
      if (bool(p.friction)) o += vec('fv', '(0.8,0.12)', '(-0.6,0.12)', '$\\vec F_{ms}$', 'above');
    }
    return o;
  } });

reg({ id: 'action_reaction', name: 'Lực và phản lực (định luật 3 Newton)', lessons: ['L10-B16'],
  kw: ['phản lực', 'lực tương tác', 'định luật 3', 'tác dụng và phản tác dụng', 'hai vật tương tác', 'đẩy nhau', 'hút nhau'],
  params: { m1: { def: '2 kg', u: 'kg' }, m2: { def: '3 kg', u: 'kg' } },
  tikz(p) { return ground(-1, 6, 0) + block(0.3, 0, 1.6, 1, '', 'blue!15') + block(1.9, 0, 1.8, 1, '', 'orange!20') + `\\node[font=\\small] at (1.1,0.25) {${lab(p.m1)}}; \\node[font=\\small] at (2.8,0.25) {${lab(p.m2)}};\n` + vec('fv', '(1.9,0.65)', '(0.75,0.65)', '', 'above') + vec('vv', '(1.9,0.65)', '(3.05,0.65)', '', 'above') + `\\node[font=\\small,above] at (1.3,1.05) {$\\vec F_{21}$}; \\node[font=\\small,above] at (2.5,1.05) {$\\vec F_{12}$};\n`; } });

reg({ id: 'pulley', name: 'Máy Atwood (ròng rọc cố định)', lessons: ['L10-B17', 'L10-B20'],
  kw: ['ròng rọc', 'hai vật nối bằng dây', 'máy atwood', 'sợi dây vắt qua', 'lực căng dây'],
  params: { m1: { def: '2 kg', u: 'kg' }, m2: { def: '3 kg', u: 'kg' }, show_forces: { def: true } },
  tikz(p) {
    let o = ceiling(-1.3, 1.3, 3.6) + `\\draw[thick] (0,3.6)--(0,3.2); \\draw[thick,fill=gray!20] (0,2.7) circle (0.6); \\fill (0,2.7) circle (0.05);\n\\draw[thick] (-0.6,2.7)--(-0.6,1.2) (0.6,2.7)--(0.6,0.7);\n` + block(-1.0, 0.4, 0.8, 0.8, lab(p.m1), 'blue!15') + block(0.2, -0.1, 0.8, 0.8, lab(p.m2), 'orange!20');
    if (bool(p.show_forces)) o += vec('fv', '(-0.6,1.2)', '(-0.6,2.1)', '', 'left') + `\\node[left,font=\\scriptsize] at (-0.6,1.75) {$\\vec T$};\n` + vec('fv', '(0.6,0.7)', '(0.6,1.6)', '', 'right') + `\\node[right,font=\\scriptsize] at (0.6,1.2) {$\\vec T$};\n` + vec('fv', '(-0.6,0.4)', '(-0.6,-0.6)', '$\\vec P_1$', 'left') + vec('fv', '(0.6,-0.1)', '(0.6,-1.1)', '$\\vec P_2$', 'right');
    return o;
  } });

reg({ id: 'connected_blocks', name: 'Hai vật nối dây qua ròng rọc (một vật trên bàn)', lessons: ['L10-B20', 'L10-B17', 'L10-B18'],
  kw: ['trên bàn', 'ròng rọc', 'nối bằng sợi dây', 'treo', 'gia tốc của hệ', 'hệ hai vật', 'mép bàn'],
  params: { m1: { def: '2 kg', u: 'kg' }, m2: { def: '1 kg', u: 'kg' }, show_forces: { def: true } },
  tikz(p) {
    let o = `\\draw[thick] (-0.5,0)--(4,0)--(4,-2.8); \\fill[grd] (-0.5,-0.25) rectangle (4,0); \\fill[grd] (4,-2.8) rectangle (4.25,0);\n\\draw[thick,fill=gray!20] (4.35,0.3) circle (0.3); \\fill (4.35,0.3) circle (0.04);\n\\draw[thick] (2.8,0.5)--(4.35,0.6) (4.65,0.3)--(4.65,-1.2);\n` + block(1.6, 0, 1.2, 0.8, lab(p.m1), 'blue!15') + block(4.25, -2.2, 0.8, 1, lab(p.m2), 'orange!20');
    if (bool(p.show_forces)) o += vec('fv', '(2.8,0.4)', '(3.7,0.4)', '$\\vec T$', 'above') + vec('fv', '(1.6,0.2)', '(0.7,0.2)', '$\\vec F_{ms}$', 'above') + vec('fv', '(4.65,-1.2)', '(4.65,-0.4)', '', 'right') + `\\node[right,font=\\scriptsize] at (4.65,-0.8) {$\\vec T$};\n` + vec('fv', '(4.65,-2.2)', '(4.65,-3.1)', '$\\vec P_2$', 'right');
    return o;
  } });

reg({ id: 'incline', name: 'Vật trên mặt phẳng nghiêng', lessons: ['L10-B15', 'L10-B18', 'L10-B20', 'L10-B23', 'L10-B25', 'L10-B26'],
  kw: ['mặt phẳng nghiêng', 'dốc', 'trượt xuống', 'góc nghiêng', 'hệ số ma sát', 'lên dốc', 'xuống dốc'],
  params: { angle: { def: '30', u: 'deg' }, mass: { def: '2 kg', u: 'kg' }, show_forces: { def: true }, friction: { def: true }, pull: { def: false } },
  tikz(p) {
    const th = num(p.angle), a = rad(th), Lh = 4.6, h = Lh * Math.tan(a); const k = Math.min(1, 3.2 / h); const H = h * k;
    let o = `\\draw[thick,fill=gray!10] (0,0)--(${f2(Lh)},0)--(0,${f2(H)})--cycle;\n`; o = o.replace(`(0,0)--(${f2(Lh)},0)--(0,${f2(H)})`, `(0,0)--(${f2(Lh)},0)--(0,${f2(H)})`);
    // mặt nghiêng đi từ (0,H) xuống (Lh*?,0): dùng tam giác với góc tại (Lh,0)
    const Lx = H / Math.tan(a); o = `\\draw[thick,fill=gray!10] (0,0)--(${f2(Lx)},0)--(0,${f2(H)})--cycle; \\fill[grd] (-0.01,-0.22) rectangle (${f2(Lx + 0.6)},0);\\draw[thick] (-0.6,0)--(${f2(Lx + 0.6)},0);\n`;
    o += `\\draw ${P(Lx - 0.9, 0)} arc (180:${180 - th}:0.9); \\node[font=\\small] at ${P(Lx - 1.25, 0.2)} {$\\alpha$};\n`;
    const s0 = 0.38 * Math.hypot(Lx, H), ux = C(a), uy = -S(a), nx = S(a), ny = C(a); // u: xuống dốc, n: pháp tuyến ra ngoài
    const px = 0 + s0 * ux, py = H + s0 * uy; const cx = px + 0.33 * nx, cy = py + 0.33 * ny;
    o += `\\begin{scope}[shift={${P(px, py)}},rotate=${-th}]\\draw[thick,fill=blue!15] (-0.45,0) rectangle (0.45,0.66); \\end{scope}\n\\node[font=\\scriptsize] at ${P(px + 0.33 * nx + 0.95 * ux + 0.5 * nx, py + 0.33 * ny + 0.95 * uy + 0.5 * ny)} {${lab(p.mass)}};\n`;
    if (bool(p.show_forces)) {
      o += vec('fv', P(cx, cy), P(cx, cy - 1.3), '$\\vec P$', 'right') + vec('fv', P(cx, cy), P(cx + 1.3 * nx, cy + 1.3 * ny), '$\\vec N$', 'above');
      if (bool(p.friction)) o += vec('fv', P(cx, cy), P(cx - 1.2 * ux, cy - 1.2 * uy), '$\\vec F_{ms}$', 'above left');
      if (bool(p.pull)) o += vec('fv', P(cx, cy), P(cx - 1.4 * ux, cy - 1.4 * uy), '$\\vec F$', 'left');
    }
    return o;
  } });

reg({ id: 'drag_lift', name: 'Lực cản và lực nâng', lessons: ['L10-B19'],
  kw: ['lực cản', 'lực nâng', 'chất lưu', 'dù', 'cánh máy bay', 'vận tốc giới hạn', 'rơi trong không khí', 'nhảy dù'],
  params: { kind: { def: 'parachute' } },
  tikz(p) {
    if (p.kind === 'wing') return `\\draw[thick,fill=blue!10] (-2,0) .. controls (-1,0.5) and (0.8,0.45) .. (2,0) .. controls (0.8,-0.08) and (-1,-0.08) .. (-2,0);\n` + vec('vv', '(-3,0.1)', '(-2.2,0.1)', '', 'above') + `\\node[font=\\small] at (-2.6,0.4) {$\\vec v$};\n` + vec('fv', '(0,0.2)', '(0,1.5)', '$\\vec F_n$', 'right') + vec('fv', '(0,-0.05)', '(0,-1.3)', '$\\vec P$', 'right') + vec('fv', '(0.5,0.1)', '(1.6,0.1)', '$\\vec F_c$', 'above');
    return `\\draw[thick,fill=red!15] (-1.3,2.2) .. controls (-1,3.3) and (1,3.3) .. (1.3,2.2) -- cycle; \\draw[thick] (-1.3,2.2)--(0,0.6) (1.3,2.2)--(0,0.6) (0,2.2)--(0,0.6);\n\\draw[thick] (0,0.6) circle (0.12); \\draw[thick] (0,0.48)--(0,-0.2) (-0.25,0.2)--(0.25,0.2) (0,-0.2)--(-0.15,-0.7) (0,-0.2)--(0.15,-0.7);\n` + vec('fv', '(0,0.1)', '(0,-1.6)', '$\\vec P$', 'right') + vec('fv', '(1.9,1.2)', '(1.9,2.9)', '$\\vec F_c$', 'right') + vec('vv', '(-1.8,2)', '(-1.8,0.8)', '$\\vec v$', 'left');
  } });

reg({ id: 'lever', name: 'Đòn bẩy / moment lực', lessons: ['L10-B21'],
  kw: ['moment', 'đòn bẩy', 'cánh tay đòn', 'trục quay', 'điểm tựa', 'cân bằng của vật rắn', 'thanh'],
  params: { d1: { def: '0,4 m', u: 'm' }, d2: { def: '0,6 m', u: 'm' }, F1: { def: '30 N', u: 'N' }, F2: { def: '20 N', u: 'N' } },
  tikz(p) {
    const d1 = num(p.d1), d2 = num(p.d2), k = 5 / (d1 + d2), x1 = -d1 * k, x2 = d2 * k;
    return `\\draw[thick,fill=gray!15] ${P(x1 - 0.3, 0.12)} rectangle ${P(x2 + 0.3, 0.32)}; \\draw[thick,fill=gray!30] (0,0.12)--(-0.35,-0.6)--(0.35,-0.6)--cycle; ${ground(-1, 1, -0.6, 0.15)}\\node[font=\\small,right] at (0.1,-0.2) {$O$};\n` +
      vec('fv', P(x1, 0.32), P(x1, 1.7), vl('F_1', p.F1), 'above') + vec('fv', P(x2, 0.32), P(x2, 1.7), vl('F_2', p.F2), 'above') + `\\draw[dim] ${P(x1, -1.0)}--(0,-1.0) node[midway,below,font=\\small]{${lab(p.d1)}}; \\draw[dim] (0,-1.0)--${P(x2, -1.0)} node[midway,below,font=\\small]{${lab(p.d2)}};\n`;
  } });

reg({ id: 'beam_wall', name: 'Thanh gắn tường bằng bản lề, giữ bởi dây', lessons: ['L10-B21'],
  kw: ['thanh', 'bản lề', 'tường', 'dây', 'treo vật ở đầu', 'cân bằng', 'moment'],
  params: { angle: { def: '30', u: 'deg' }, m: { def: '4 kg', u: 'kg' } },
  tikz(p) {
    const th = num(p.angle), L = 3.2, yc = L * Math.tan(rad(th));
    return `\\draw[thick] (0,-0.6)--(0,${f2(yc + 1)}); \\fill[grd] (-0.25,-0.6) rectangle (0,${f2(yc + 1)});\n\\draw[thick,fill=gray!20] (0,-0.1) rectangle (${L},0.1); \\draw[thick,fill=white] (0,0) circle (0.1);\n\\draw[thick] (${L},0.1)--(0,${f2(yc + 0.1)}); \\fill (0,${f2(yc + 0.1)}) circle (0.05);\n\\draw[thick] (${L},-0.1)--(${L},-0.9);` + block(L - 0.4, -1.6, 0.8, 0.7, lab(p.m)) + `\\draw ${P(L - 0.9, 0.1)} arc (180:${180 - th}:0.9)`.replace('180:' + (180 - th), '180:' + (180 - th)) + `; \\node[font=\\scriptsize] at ${P(L - 1.15, 0.3)} {$\\alpha$};\n`;
  } });

reg({ id: 'couple_forces', name: 'Ngẫu lực', lessons: ['L10-B21'],
  kw: ['ngẫu lực', 'hai lực song song ngược chiều', 'cùng độ lớn', 'moment của ngẫu lực', 'vô lăng', 'tay quay'],
  params: { F: { def: '10 N', u: 'N' }, d: { def: '0,2 m', u: 'm' } },
  tikz(p) { return `\\draw[thick,fill=gray!10] (0,0) circle (1.4); \\fill (0,0) circle (0.05); \\node[below left,font=\\small] at (0,0) {$O$};\n\\draw[thin] (-1.4,0)--(1.4,0); ` + vec('fv', '(-1.4,0)', '(-1.4,-1.4)', vl('F', p.F), 'left') + vec('fv', '(1.4,0)', '(1.4,1.4)', '$\\vec F\'$', 'right') + `\\draw[dim] (-1.4,0.5)--(1.4,0.5) node[midway,above,font=\\small]{${lab(p.d)}};\n`; } });

reg({ id: 'exp_force_composition', name: 'Thí nghiệm tổng hợp lực (hai lực kế)', lessons: ['L10-B22'],
  kw: ['lực kế', 'tổng hợp hai lực', 'vòng dây', 'bảng gỗ', 'tổng hợp lực', 'thực hành'],
  params: { a1: { def: '60', u: 'deg' }, a2: { def: '120', u: 'deg' } },
  tikz(p) {
    const a1 = num(p.a1), a2 = num(p.a2); let o = `\\draw[thick,fill=yellow!15] (-3.4,-2.2) rectangle (3.4,2.6); \\fill (0,0) circle (0.07); \\node[below right,font=\\small] at (0,0) {$O$};\n`;
    const sc = (a, name) => { const x = 2.6 * C(rad(a)), y = 2.6 * S(rad(a)); return `\\draw[thick] (0,0)--${P(0.5 * x, 0.5 * y)}; \\begin{scope}[shift={${P(0.5 * x, 0.5 * y)}},rotate=${a}]\\draw[thick,fill=gray!15] (0,-0.17) rectangle (1.3,0.17); \\foreach \\i in {1,...,5} \\draw (0.15+0.2*\\i,0.17)--(0.15+0.2*\\i,0.08);\\end{scope} \\node[font=\\small] at ${P(1.15 * x / 2.6 * 1.05 + 0.1 + 0.5 * C(rad(a + 90)), 1.15 * y / 2.6 * 1.05 + 0.5 * S(rad(a + 90)))} {${name}};\n`; };
    o += sc(a1, '$\\vec F_1$') + sc(a2, '$\\vec F_2$');
    o += `\\draw[thick] (0,0)--(0,-0.7); \\begin{scope}[shift={(0,-0.7)},rotate=-90]\\draw[thick,fill=gray!15] (0,-0.17) rectangle (1.3,0.17); \\foreach \\i in {1,...,5} \\draw (0.15+0.2*\\i,0.17)--(0.15+0.2*\\i,0.08);\\end{scope}\\node[font=\\small] at (0.45,-1.7) {$\\vec F_3$};\n`;
    return o;
  } });

};
__defs['l10c'] = function (module, exports, require) {
const { vl, reg, f2, P, rad, num, lab, txt, list, pairs, bool, curve, ground, ceiling, spring, vec, car, block, polyGraph } = require('./core');
const S = Math.sin, C = Math.cos;

// ===== Chương IV. Năng lượng, công, công suất =====
reg({ id: 'work_force', name: 'Công của lực (lực hợp góc với độ dịch chuyển)', lessons: ['L10-B23', 'L10-B24'],
  kw: ['công của lực', 'công cơ học', 'độ dịch chuyển', 'lực kéo', 'hợp với phương', 'quãng đường s', 'a = f.s'],
  params: { F: { def: '50 N', u: 'N' }, angle: { def: '30', u: 'deg' }, s: { def: '5 m', u: 'm' } },
  tikz(p) { const th = num(p.angle); return ground(-0.5, 6.5, 0) + block(0.5, 0, 1.4, 0.9, '') + vec('fv', '(1.9,0.45)', P(1.9 + 2 * C(rad(th)), 0.45 + 2 * S(rad(th))), vl('F', p.F), 'above') + `\\draw[gl] (1.9,0.45)--(4.4,0.45); \\draw ${P(2.6, 0.45)} arc (0:${th}:0.7); \\node[font=\\scriptsize] at ${P(3.0, 0.6)} {$\\alpha$};\n\\draw[dim] (1.2,-0.5)--(5.6,-0.5) node[midway,below]{$s=${lab(p.s).replace(/\$/g, '')}$};\n\\draw[gl] (1.2,0)--(1.2,-0.5); \\draw[gl] (5.6,0)--(5.6,-0.5);\n`; } });

reg({ id: 'power_lift', name: 'Cần cẩu nâng vật (công suất)', lessons: ['L10-B24', 'L10-B27'],
  kw: ['cần cẩu', 'nâng vật', 'công suất', 'động cơ', 'thang máy', 'nâng đều', 'độ cao h'],
  params: { m: { def: '200 kg', u: 'kg' }, h: { def: '10 m', u: 'm' } },
  tikz(p) { return `\\draw[thick,fill=gray!30] (-0.3,0) rectangle (0.3,4.2); \\draw[thick,fill=gray!30] (-0.3,3.8) rectangle (4.2,4.2); \\draw[thick] (3.8,3.8)--(3.8,1.6);\n` + block(3.3, 0.9, 1, 0.7, lab(p.m), 'orange!20') + ground(-1, 5.4, 0) + `\\draw[dim] (5.0,0)--(5.0,0.9) node[midway,right]{${lab(p.h)}}; \\draw[gl] (4.3,0.9)--(5.0,0.9);\n` + vec('vv', '(3.0,1.2)', '(3.0,2.2)', '$\\vec v$', 'left'); } });

reg({ id: 'roller_coaster', name: 'Quỹ đạo trượt (đường dốc / tàu lượn) – bảo toàn cơ năng', lessons: ['L10-B25', 'L10-B26', 'L10-B27'],
  kw: ['tàu lượn', 'đường trượt', 'bảo toàn cơ năng', 'điểm cao nhất', 'điểm thấp nhất', 'thế năng', 'động năng', 'độ cao'],
  params: { hA: { def: '5 m', u: 'm' }, hB: { def: '0 m', u: 'm' }, hC: { def: '3 m', u: 'm' } },
  tikz(p) {
    const a = num(p.hA), b = Math.max(0, num(p.hB)), c = num(p.hC), m = Math.max(a, c), k = 3.2 / m; const Ha = a * k, Hb = b * k, Hc = c * k;
    let o = ground(-0.5, 8.6, 0) + `\\draw[thick] ${P(0, Ha)} .. controls ${P(1.5, Ha)} and ${P(1.8, Hb)} .. ${P(3.6, Hb)} .. controls ${P(5.2, Hb)} and ${P(5.6, Hc)} .. ${P(7.6, Hc)};\n`;
    o += `\\node[ball,minimum size=4mm] at ${P(0.15, Ha + 0.2)} {}; \\node[above left] at ${P(0.15, Ha + 0.2)} {$A$}; \\node[above] at ${P(3.6, Hb + 0.05)} {$B$}; \\node[above] at ${P(7.6, Hc)} {$C$};\n`;
    o += `\\draw[dim] ${P(-0.35, 0)}--${P(-0.35, Ha)} node[midway,left]{${lab(p.hA)}}; \\draw[gl] ${P(-0.35, Ha)}--${P(0, Ha)};\n\\draw[dim] ${P(8.1, 0)}--${P(8.1, Hc)} node[midway,right]{${lab(p.hC)}}; \\draw[gl] ${P(7.6, Hc)}--${P(8.1, Hc)};\n`;
    return o; } });

reg({ id: 'pendulum', name: 'Con lắc đơn', lessons: ['L10-B26', 'L11-B01'],
  kw: ['con lắc đơn', 'quả cầu treo', 'sợi dây treo', 'vị trí cân bằng', 'góc lệch', 'biên', 'bảo toàn cơ năng'],
  params: { L: { def: '1 m', u: 'm' }, angle: { def: '60', u: 'deg' }, show_h: { def: true } },
  tikz(p) {
    const th = num(p.angle), L = 3.2, x = L * S(rad(th)), y = -L * C(rad(th));
    let o = ceiling(-1.6, 2.6, 0) + `\\draw[gl] (0,0)--(0,${-L - 0.3}); \\draw[thick] (0,0)--${P(x, y)}; \\node[ball] at ${P(x, y)} {}; \\node[ball] at (0,${-L}) {};\n`;
    o += `\\draw ${P(0, -0.9)} arc (-90:${-90 + th}:0.9); \\node[font=\\small] at ${P(0.4 * S(rad(th / 2)) + 0.1, -1.2)} {$\\alpha_0$};\n\\node[font=\\small,right] at ${P(x / 2 + 0.1, y / 2)} {${lab(p.L)}};\n\\node[above right,font=\\small] at ${P(x, y)} {$A$}; \\node[below,font=\\small] at (0,${-L - 0.3}) {$O$};\n`;
    if (bool(p.show_h)) o += `\\draw[gl] ${P(x, y)}--${P(x + 0.9, y)}; \\draw[gl] (0.2,${-L})--${P(x + 0.9, -L)}; \\draw[dim] ${P(x + 0.7, -L)}--${P(x + 0.7, y)} node[midway,right]{$h$};\n`;
    return o; } });

reg({ id: 'energy_bars', name: 'Biểu đồ cột động năng – thế năng – cơ năng', lessons: ['L10-B25', 'L10-B26', 'L11-B05', 'L11-B07'],
  kw: ['biểu đồ năng lượng', 'động năng', 'thế năng', 'cơ năng', 'chuyển hóa năng lượng', 'sự chuyển hóa'],
  params: { labels: { def: 'A;B;C' }, Wd: { def: '0;6;10' }, Wt: { def: '10;4;0' }, unit: { def: 'J' } },
  tikz(p) {
    const lb = list(p.labels), wd = list(p.Wd).map(parseFloat), wt = list(p.Wt).map(parseFloat), W = Math.max(...wd.map((x, i) => x + wt[i])), k = 3 / W; let o = `\\draw[ax] (0,0)--(${lb.length * 1.8 + 0.4},0); \\draw[ax] (0,0)--(0,3.6) node[above]{$W\\,(\\mathrm{${p.unit}})$};\n`;
    lb.forEach((t, i) => { const x = 0.4 + i * 1.8; o += `\\draw[fill=blue!25] ${P(x, 0)} rectangle ${P(x + 0.5, wd[i] * k)}; \\draw[fill=orange!35] ${P(x + 0.55, 0)} rectangle ${P(x + 1.05, wt[i] * k)}; \\node[below] at ${P(x + 0.52, 0)} {${txt(t)}};\n`; });
    o += `\\draw[dashed,red!70!black] (0,${f2(W * k)})--(${lb.length * 1.8},${f2(W * k)}) node[right,font=\\small]{$W$};\n\\fill[blue!25] (0.1,-1.0) rectangle (0.4,-0.8); \\node[right,font=\\scriptsize] at (0.4,-0.9) {$W_{\\mbox{đ}}$}; \\fill[orange!35] (1.6,-1.0) rectangle (1.9,-0.8); \\node[right,font=\\scriptsize] at (1.9,-0.9) {$W_{\\mbox{t}}$};\n`;
    return o; } });

reg({ id: 'energy_flow', name: 'Sơ đồ năng lượng và hiệu suất', lessons: ['L10-B27', 'L10-B23'],
  kw: ['hiệu suất', 'năng lượng có ích', 'năng lượng hao phí', 'năng lượng toàn phần', 'sơ đồ năng lượng', 'động cơ'],
  params: { total: { def: '100 J', u: 'J' }, useful: { def: '60 J', u: 'J' }, name: { def: 'Thiết bị' } },
  tikz(p) {
    const T = num(p.total), U = num(p.useful), Wh = T - U, h = 1.6, hu = h * U / T, hw = h - hu;
    return `\\draw[fill=gray!15,thick] (2,-1) rectangle (4.2,1); \\node at (3.1,0) {${txt(p.name)}};\n\\fill[blue!30] (0,${f2(-h / 2)}) rectangle (2,${f2(h / 2)}); \\node at (1,0) {${lab(p.total)}};\n\\fill[green!35] (4.2,${f2(h / 2 - hu)}) rectangle (6.2,${f2(h / 2)}); \\node[font=\\small] at (5.2,${f2(h / 2 - hu / 2)}) {${lab(p.useful)}};\n\\fill[red!30] (4.2,${f2(-h / 2)}) rectangle (6.2,${f2(-h / 2 + hw)}); \\node[font=\\small] at (5.2,${f2(-h / 2 + hw / 2)}) {${lab(f2(Wh).replace('.', ',') + ' J')}};\n\\node[font=\\scriptsize,above] at (1,${f2(h / 2)}) {toàn phần}; \\node[font=\\scriptsize,above] at (5.2,${f2(h / 2)}) {có ích}; \\node[font=\\scriptsize,below] at (5.2,${f2(-h / 2)}) {hao phí};\n`; } });

// ===== Chương V. Động lượng =====
reg({ id: 'collision', name: 'Va chạm của hai vật (trước và sau)', lessons: ['L10-B28', 'L10-B29'],
  kw: ['va chạm', 'sau va chạm', 'trước va chạm', 'va chạm mềm', 'va chạm đàn hồi', 'động lượng', 'bảo toàn động lượng', 'hai xe', 'xe lăn'],
  params: { m1: { def: '2 kg', u: 'kg' }, m2: { def: '1 kg', u: 'kg' }, v1: { def: '3 m/s', u: 'm/s' }, v2: { def: '0 m/s', u: 'm/s' }, v1p: { def: '1 m/s', u: 'm/s' }, v2p: { def: '4 m/s', u: 'm/s' }, soft: { def: false } },
  tikz(p) {
    const a = (x, y, m, v, c, who) => { const vv = num(v); return car(x, y, c, '', 1.2) + `\\node[font=\\scriptsize] at ${P(x + 0.6, y + 0.4)} {${lab(m)}};\n` + (vv ? vec('vv', P(x + 0.6, y + 0.95), P(x + 0.6 + Math.sign(vv) * Math.min(1.4, 0.35 + Math.abs(vv) * 0.3), y + 0.95), `${lab(v)}`, 'above', 'font=\\scriptsize') : `\\node[font=\\scriptsize] at ${P(x + 0.6, y + 1.05)} {$v=0$};\n`); };
    let o = `\\node[font=\\small,left] at (-0.2,1.6) {Trước}; \\node[font=\\small,left] at (-0.2,-0.5) {Sau};\n` + ground(-0.2, 7.4, 1.2) + a(0.4, 1.2, p.m1, p.v1, 'blue!25') + a(4.4, 1.2, p.m2, p.v2, 'red!25');
    if (bool(p.soft)) o += ground(-0.2, 7.4, -0.8) + car(2.8, -0.8, 'purple!20', '', 2.4) + `\\node[font=\\scriptsize] at (4,-0.4) {$m_1+m_2$};\n` + vec('vv', '(4,0.15)', '(5.2,0.15)', lab(p.v1p), 'above', 'font=\\scriptsize');
    else o += ground(-0.2, 7.4, -0.8) + a(0.4, -0.8, p.m1, p.v1p, 'blue!25') + a(4.4, -0.8, p.m2, p.v2p, 'red!25');
    return o; } });

reg({ id: 'recoil', name: 'Súng bắn đạn (giật lùi)', lessons: ['L10-B29', 'L10-B28'],
  kw: ['súng', 'đạn', 'giật lùi', 'nổ', 'vỡ thành hai mảnh', 'tên lửa', 'bắn', 'chuyển động bằng phản lực'],
  params: { M: { def: '3 kg', u: 'kg' }, m: { def: '20 g', u: 'g' }, v: { def: '300 m/s', u: 'm/s' }, V: { def: '', u: 'm/s' } },
  tikz(p) { return `\\node[font=\\small,left] at (0,1.9) {Trước}; \\node[font=\\small,left] at (0,0) {Sau};\n` + ground(0, 7, 1.0) + block(2.4, 1.0, 2.0, 0.6, `$M$`, 'gray!20') + `\\node[font=\\scriptsize,above] at (3.4,1.65) {$\\vec v=\\vec 0$};\n` + ground(0, 7, -0.9) + block(1.2, -0.9, 2.0, 0.6, `\\scriptsize ${lab(p.M)}`, 'gray!20') + `\\node[ball,minimum size=3mm] at (4.4,-0.6) {};\n` + vec('vv', '(4.6,-0.6)', '(6.6,-0.6)', `${lab(p.v)}`, 'above', 'font=\\scriptsize') + vec('vv', '(1.2,-0.6)', '(0.2,-0.6)', p.V ? lab(p.V) : '$\\vec V$', 'above', 'font=\\scriptsize'); } });

reg({ id: 'exp_air_track', name: 'Thí nghiệm va chạm trên đệm khí', lessons: ['L10-B30'],
  kw: ['đệm khí', 'cổng quang điện', 'xe trượt', 'va chạm', 'tấm chắn sáng', 'đồng hồ', 'động lượng trước và sau'],
  params: { m1: { def: '200 g', u: 'g' }, m2: { def: '200 g', u: 'g' } },
  tikz(p) { let o = `\\draw[thick,fill=gray!15] (0,-0.25) rectangle (8.5,0); \\fill[gray!60] (0,-0.25) rectangle (0.6,-0.8); \\node[font=\\scriptsize,below] at (0.3,-0.8) {máy thổi khí};\n`;
    o += block(1.6, 0.05, 1.3, 0.55, lab(p.m1), 'blue!15') + block(5.2, 0.05, 1.3, 0.55, lab(p.m2), 'red!15') + `\\draw[thick,fill=black] (2.8,0.6) rectangle (2.88,0.95); \\draw[thick,fill=black] (5.2,0.6) rectangle (5.28,0.95);\n`;
    for (const x of [4.0, 7.4]) o += `\\draw[thick,fill=gray!30] ${P(x - 0.2, 0)}--${P(x - 0.2, 1.1)}--${P(x + 0.2, 1.1)}--${P(x + 0.2, 0)}; `;
    o += `\\node[box,minimum width=1.6cm,font=\\ttfamily\\small] at (6.2,2.5) {0.000}; \\draw[thick] (4.0,1.1) to[bend left=20] (5.4,2.5); \\draw[thick] (7.4,1.1) to[bend right=20] (7.0,2.5);\n` + vec('vv', '(1.6,0.95)', '(2.6,0.95)', '$\\vec v$', 'above'); return o; } });

// ===== Chương VI. Chuyển động tròn =====
reg({ id: 'circular', name: 'Chuyển động tròn đều', lessons: ['L10-B31', 'L10-B32'],
  kw: ['chuyển động tròn', 'quỹ đạo tròn', 'bán kính', 'tốc độ góc', 'hướng tâm', 'chu kì', 'tần số', 'gia tốc hướng tâm', 'đĩa', 'kim đồng hồ'],
  params: { r: { def: '0,5 m', u: 'm' }, phi: { def: '40', u: 'deg' }, show_a: { def: true } },
  tikz(p) {
    const R = 2, ph = num(p.phi) || 40, x = R * C(rad(35)), y = R * S(rad(35)); let o = `\\draw[thick] (0,0) circle (${R}); \\fill (0,0) circle (0.05); \\node[below left,font=\\small] at (0,0) {$O$};\n`;
    o += `\\draw[thick] (0,0)--${P(x, y)} node[midway,above left,font=\\small]{${lab(p.r)}}; \\node[ball,minimum size=4mm] at ${P(x, y)} {}; \\node[above right,font=\\small] at ${P(x, y)} {$M$};\n`;
    o += vec('vv', P(x, y), P(x - 1.4 * S(rad(35)), y + 1.4 * C(rad(35))), '$\\vec v$', 'above');
    if (bool(p.show_a)) o += vec('av', P(x, y), P(x - 1.2 * C(rad(35)), y - 1.2 * S(rad(35))), '$\\vec a_{ht}$', 'below');
    o += `\\draw[thin] (1.0,0) arc (0:35:1.0) ; \\draw[gl] (0,0)--(${R + 0.3},0); \\node[font=\\scriptsize] at (1.3,0.33) {$\\varphi$};\n`;
    return o; } });

reg({ id: 'conical_pendulum', name: 'Con lắc nón (chuyển động tròn trong mặt phẳng ngang)', lessons: ['L10-B32'],
  kw: ['con lắc nón', 'con lắc conic', 'quay trong mặt phẳng nằm ngang', 'sợi dây hợp với phương thẳng đứng', 'lực hướng tâm', 'quả cầu quay'],
  params: { angle: { def: '30', u: 'deg' }, L: { def: '1 m', u: 'm' } },
  tikz(p) { const th = num(p.angle), L = 3.2, x = L * S(rad(th)), y = -L * C(rad(th)); return ceiling(-0.7, 0.7, 0) + `\\draw[gl] (0,0)--(0,${f2(y - 0.4)}); \\draw[thick] (0,0)--${P(x, y)}; \\draw[dashed] ${P(0, y)} ellipse (${f2(x)} and 0.45);\n\\node[ball] at ${P(x, y)} {}; \\draw ${P(0, -0.9)} arc (-90:${-90 + th}:0.9); \\node[font=\\scriptsize] at ${P(0.25, -1.15)} {$\\alpha$};\n` + vec('fv', P(x, y), P(x, y + 1.1), '$\\vec T$', 'right').replace(`${P(x, y + 1.1)}`, P(x - 1.1 * S(rad(th)), y + 1.1 * C(rad(th)))) + vec('fv', P(x, y), P(x, y - 1.2), '$\\vec P$', 'right') + vec('av', P(x, y), P(x - 1.3, y), '$\\vec F_{ht}$', 'above') + `\\node[font=\\small,right] at ${P(x / 2, y / 2 + 0.2)} {${lab(p.L)}};\n`; } });

reg({ id: 'car_bridge', name: 'Xe qua cầu cong', lessons: ['L10-B32'],
  kw: ['cầu cong', 'cầu vồng', 'điểm cao nhất của cầu', 'điểm thấp nhất', 'bán kính cong', 'áp lực của xe lên mặt cầu', 'lõm', 'lồi'],
  params: { r: { def: '50 m', u: 'm' }, kind: { def: 'convex' } },
  tikz(p) { if (p.kind === 'concave') return `\\draw[thick] (-3,2) .. controls (-1.5,-0.3) and (1.5,-0.3) .. (3,2); ` + car(-0.55, -0.05, 'blue!20', '', 1.1) + vec('fv', '(0,0.55)', '(0,-0.7)', '$\\vec P$', 'right') + vec('fv', '(0,0.2)', '(0,1.4)', '$\\vec N$', 'right') + `\\draw[gl] (0,0)--(0,2.6); \\node[font=\\small,right] at (0,2.0) {${lab(p.r)}};\\fill (0,2.6) circle (0.05); \\node[above,font=\\small] at (0,2.6) {$O$};\n`;
    return `\\draw[thick] (-3,0) .. controls (-1.5,1.9) and (1.5,1.9) .. (3,0); ` + car(-0.55, 1.0, 'blue!20', '', 1.1) + vec('fv', '(0,1.5)', '(0,0.3)', '$\\vec P$', 'right') + vec('fv', '(0,1.1)', '(0,2.2)', '$\\vec N$', 'right').replace('(0,1.1)', '(0,1.1)') + `\\draw[gl] (0,0.95)--(0,-1.8); \\fill (0,-1.8) circle (0.05); \\node[below,font=\\small] at (0,-1.8) {$O$}; \\node[font=\\small,right] at (0.05,-0.6) {${lab(p.r)}};\n`; } });

// ===== Chương VII. Biến dạng của vật rắn. Áp suất chất lỏng =====
reg({ id: 'spring_hooke', name: 'Lò xo: chiều dài tự nhiên và khi treo vật', lessons: ['L10-B33'],
  kw: ['lò xo', 'độ cứng', 'biến dạng', 'độ dãn', 'chiều dài tự nhiên', 'định luật hooke', 'treo vật', 'lực đàn hồi'],
  params: { l0: { def: '10 cm', u: 'cm' }, dl: { def: '4 cm', u: 'cm' }, m: { def: '200 g', u: 'g' } },
  tikz(p) { const l0 = num(p.l0), dl = num(p.dl), k = 2.2 / l0, y0 = 4 - l0 * k, y1 = 4 - (l0 + dl) * k;
    return ceiling(-1, 3.5, 4) + `\\begin{scope}\n` + spring('(0,4)', `(0,${f2(y0)})`) + `\\draw[gl] (0.5,${f2(y0)})--(1.6,${f2(y0)});\\end{scope}\n` + spring('(2.4,4)', `(2.4,${f2(y1)})`) + block(1.9, y1 - 0.8, 1.0, 0.8, lab(p.m), 'orange!20') + vec('fv', P(2.4, y1 - 0.4), P(2.4, y1 - 1.5), '$\\vec P$', 'right') + `\\draw[dim] (-0.6,4)--(-0.6,${f2(y0)}) node[midway,left]{$\\ell_0=${lab(p.l0).replace(/\$/g, '')}$}; \\draw[dim] (3.5,${f2(y0)})--(3.5,${f2(y1)}) node[midway,right]{$\\Delta\\ell=${lab(p.dl).replace(/\$/g, '')}$}; \\draw[gl] (2.9,${f2(y0)})--(3.5,${f2(y0)}); \\draw[gl] (2.9,${f2(y1)})--(3.5,${f2(y1)});\n`; } });

reg({ id: 'fdl_graph', name: 'Đồ thị lực đàn hồi – độ dãn', lessons: ['L10-B33'],
  kw: ['đồ thị lực đàn hồi', 'f - δl', 'độ dãn', 'đồ thị', 'độ cứng của lò xo', 'hệ số góc'],
  params: { points: { def: '0,0;2,4;4,8;6,12' }, xl: { def: '$\\Delta\\ell\\,(\\mathrm{cm})$' }, yl: { def: '$F\\,(\\mathrm{N})$' } },
  tikz(p) { return polyGraph(p.points, 5.5, 3.4, p.xl, p.yl); } });

reg({ id: 'u_tube', name: 'Ống chữ U chứa hai chất lỏng', lessons: ['L10-B34'],
  kw: ['ống chữ u', 'hai chất lỏng', 'không trộn lẫn', 'mặt phân cách', 'cột chất lỏng', 'nước và dầu', 'thủy ngân'],
  params: { h1: { def: '10 cm', u: 'cm' }, h2: { def: '12,5 cm', u: 'cm' } },
  tikz(p) { const h1 = num(p.h1), h2 = num(p.h2), k = 2.4 / Math.max(h1, h2), a = h1 * k, b = h2 * k; // nhánh trái nước cao a, nhánh phải dầu cao b tính từ mặt phân cách
    return `\\fill[blue!20] (0,0) rectangle (0.9,${f2(a)}); \\fill[blue!20] (0.9,0) rectangle (1.8,0.6); \\fill[blue!20] (0.9,-0.0) rectangle (2.7,0.0); \\fill[orange!35] (1.8,0) rectangle (2.7,${f2(b)});\n\\draw[thick] (-0.0,3.4)--(0,-0.8)--(2.7,-0.8)--(2.7,3.4); \\draw[thick] (0.9,3.4)--(0.9,0)--(1.8,0)--(1.8,3.4);\n` +
      `\\draw[gl] (0,0)--(2.9,0); \\draw[gl] (-0.4,${f2(a)})--(1.0,${f2(a)}); \\draw[gl] (1.8,${f2(b)})--(3.2,${f2(b)});\n\\draw[dim] (-0.3,0)--(-0.3,${f2(a)}) node[midway,left]{${lab(p.h1)}}; \\draw[dim] (3.1,0)--(3.1,${f2(b)}) node[midway,right]{${lab(p.h2)}};\n\\node[font=\\scriptsize] at (0.45,${f2(a / 2)}) {nước}; \\node[font=\\scriptsize] at (2.25,${f2(b / 2)}) {dầu};\n`; } });

reg({ id: 'pressure_depth', name: 'Áp suất chất lỏng theo độ sâu', lessons: ['L10-B34'],
  kw: ['áp suất chất lỏng', 'độ sâu', 'khối lượng riêng', 'bình chứa', 'áp suất khí quyển', 'điểm m', 'mặt thoáng', 'tàu ngầm'],
  params: { h: { def: '2 m', u: 'm' }, show_p0: { def: true } },
  tikz(p) { let o = `\\draw[thick] (0,3.4)--(0,0)--(3.6,0)--(3.6,3.4); \\fill[blue!20] (0.02,0.02) rectangle (3.58,2.7); \\draw[thick,blue!60!black] (0,2.7)--(3.6,2.7);\n\\fill (1.8,1.0) circle (0.06); \\node[right,font=\\small] at (1.85,1.0) {$M$}; \\draw[dim] (1.2,2.7)--(1.2,1.0) node[midway,left]{${lab(p.h)}};\n`;
    if (bool(p.show_p0)) for (const x of [0.6, 1.4, 2.2, 3.0]) o += vec('vv', P(x, 3.5), P(x, 2.8), '', 'above'); o += `\\node[font=\\small,above] at (1.8,3.5) {$p_0$};\n`; return o; } });

reg({ id: 'hydraulic_press', name: 'Máy nén thủy lực', lessons: ['L10-B34'],
  kw: ['máy nén thủy lực', 'pít-tông', 'pittong', 'tiết diện', 'nguyên lí pascal', 'định luật pascal', 'nâng ô tô'],
  params: { S1: { def: '5 cm^2', u: 'cm2' }, S2: { def: '100 cm^2', u: 'cm2' }, F1: { def: '20 N', u: 'N' } },
  tikz(p) { return `\\draw[thick] (0,2.2)--(0,0)--(5,0)--(5,2.2) (0.8,2.2)--(0.8,0.6)--(3.4,0.6)--(3.4,2.2); \\draw[thick] (0,0)--(0,0);\n\\fill[blue!20] (0.02,0.02) rectangle (0.78,1.5); \\fill[blue!20] (0.8,0.02) rectangle (3.4,0.58); \\fill[blue!20] (3.4,0.02) rectangle (4.98,1.5);\n\\draw[thick,fill=gray!40] (0.05,1.5) rectangle (0.75,1.7); \\draw[thick] (0.4,1.7)--(0.4,2.8); \\draw[thick,fill=gray!40] (3.45,1.5) rectangle (4.95,1.7); \\draw[thick,fill=orange!25] (3.6,1.7) rectangle (4.8,2.4);\n` + vec('fv', '(0.4,3.6)', '(0.4,2.8)', vl('F_1', p.F1), 'left') + `\\node[font=\\small] at (0.4,0.9) {$S_1$}; \\node[font=\\small] at (4.2,0.9) {$S_2$}; \\node[font=\\scriptsize] at (4.2,3.0) {$\\vec F_2$};\n` + vec('fv', '(4.2,2.5)', '(4.2,2.5)', '', '').replace(/\\draw.*\n/, '') + vec('fv', '(4.2,1.7)', '(4.2,1.7)', '', '').replace(/\\draw.*\n/, ''); } });

};
__defs['l11a'] = function (module, exports, require) {
const { vl, reg, f2, P, rad, num, lab, txt, list, pairs, bool, curve, ground, ceiling, spring, vec, car, block, polyGraph } = require('./core');
const S = Math.sin, C = Math.cos, PI = Math.PI;
const strip = s => lab(s).replace(/\$/g, '');
const W = sub => `$W_{\\mbox{${sub}}}$`;

// ===== Chương I. Dao động =====
reg({ id: 'spring_oscillator', name: 'Con lắc lò xo (ngang / thẳng đứng)', lessons: ['L11-B01', 'L11-B02', 'L11-B04'],
  kw: ['con lắc lò xo', 'lò xo', 'vật nặng', 'vị trí cân bằng', 'biên độ', 'dao động điều hòa', 'kéo vật', 'độ cứng'],
  params: { kind: { def: 'horizontal' }, A: { def: '5 cm', u: 'cm' }, k: { def: '100 N/m', u: 'N/m' }, m: { def: '100 g', u: 'g' } },
  tikz(p) {
    if (p.kind === 'vertical') return ceiling(-1, 2, 4) + spring('(0.5,4)', '(0.5,1.7)') + block(0, 0.9, 1, 0.8, lab(p.m), 'orange!20') + `\\draw[gl] (-0.5,1.3)--(2.4,1.3); \\node[right,font=\\small] at (2.4,1.3) {$O$};\n\\draw[gl] (-0.5,0.7)--(2.4,0.7); \\node[right,font=\\small] at (2.4,0.7) {$-A$}; \\draw[gl] (-0.5,1.9)--(2.4,1.9); \\node[right,font=\\small] at (2.4,1.9) {$A$};\n` + vec('ax', '(2.9,0.5)', '(2.9,2.4)', '$x$', 'above') + `\\node[font=\\scriptsize] at (0.5,-0.1) {${lab(p.k)}};\n`;
    return `\\draw[thick] (0,0)--(0,1.4); \\fill[grd] (-0.25,0) rectangle (0,1.4); ` + ground(0, 6.4, 0) + spring('(0,0.5)', '(2.6,0.5)') + block(2.6, 0, 1, 1, lab(p.m), 'orange!20') + `\\draw[gl] (3.1,-0.1)--(3.1,-0.8); \\draw[gl] (1.6,-0.1)--(1.6,-0.8); \\draw[gl] (4.6,-0.1)--(4.6,-0.8); \\node[font=\\small,below] at (3.1,-0.8) {$O$}; \\node[font=\\small,below] at (1.6,-0.8) {$-A$}; \\node[font=\\small,below] at (4.6,-0.8) {$A$};\n` + vec('ax', '(0.8,-1.5)', '(2.0,-1.5)', '$x$', 'right') + `\\node[font=\\scriptsize,above] at (0.9,0.9) {${lab(p.k)}};\n`;
  } });

reg({ id: 'sho_graph', name: 'Đồ thị dao động điều hòa (x, v hoặc a theo t)', lessons: ['L11-B01', 'L11-B02', 'L11-B03', 'L11-B04'],
  kw: ['đồ thị li độ', 'đồ thị dao động', 'đồ thị x - t', 'đồ thị vận tốc', 'đồ thị gia tốc', 'chu kì', 'biên độ', 'pha ban đầu', 'dao động điều hòa'],
  params: { A: { def: '4 cm', u: 'cm' }, T: { def: '2 s', u: 's' }, phi: { def: '0' }, func: { def: 'x' }, phi2: { def: '' } },
  tikz(p) {
    const A = num(p.A), T = num(p.T), ph = rad(num(p.phi) || 0), fn = p.func, sx = 5.6 / (2 * T), sy = 1.5;
    const f = (t, ph0) => fn === 'v' ? -S(2 * PI * t / T + ph0) : fn === 'a' ? -C(2 * PI * t / T + ph0) : C(2 * PI * t / T + ph0);
    // x = A cos(ωt+φ); v = -ωA sin ; a = -ω²A cos  (vẽ chuẩn hóa, biên độ 1)
    const g = (t, ph0) => fn === 'v' ? -S(2 * PI * t / T + ph0) : fn === 'a' ? -C(2 * PI * t / T + ph0) : C(2 * PI * t / T + ph0);
    const ylab = fn === 'v' ? '$v$' : fn === 'a' ? '$a$' : '$x$', top = fn === 'v' ? '$v_{\\max}$' : fn === 'a' ? '$a_{\\max}$' : `$A$`, bot = fn === 'v' ? '$-v_{\\max}$' : fn === 'a' ? '$-a_{\\max}$' : '$-A$';
    let o = `\\draw[ax] (-0.1,0)--(6.2,0) node[right]{$t$}; \\draw[ax] (0,-1.9)--(0,2.0) node[above]{${ylab}}; \\node[below left,font=\\small] at (0,0) {$O$};\n`;
    o += `\\draw[thick,blue!70!black] ${curve(t => [t * sx, sy * g(t, ph)], 0, 2 * T, 80)};\n`;
    if (p.phi2 !== '' && p.phi2 !== undefined) o += `\\draw[thick,red!70!black,dashed] ${curve(t => [t * sx, sy * g(t, rad(num(p.phi2)))], 0, 2 * T, 80)};\n`;
    o += `\\draw[gl] (0,${sy})--(6.0,${sy}); \\draw[gl] (0,${-sy})--(6.0,${-sy}); \\node[left,font=\\small] at (0,${sy}) {${top}}; \\node[left,font=\\small] at (0,${-sy}) {${bot}};\n`;
    o += `\\draw[dim] (0,-1.7)--(${f2(T * sx)},-1.7) node[midway,below,font=\\small]{$T=${strip(p.T)}$}; \\foreach \\i in {1,2} \\draw[gl] (${f2(T * sx)}*\\i,-1.7)--(${f2(T * sx)}*\\i,0);\n`;
    if (fn === 'x') o += `\\node[font=\\scriptsize,above right] at (0.1,${sy + 0.1}) {$A=${strip(p.A)}$};\n`;
    return o;
  } });

reg({ id: 'phase_circle', name: 'Đường tròn pha (hình chiếu chuyển động tròn đều)', lessons: ['L11-B02', 'L11-B03'],
  kw: ['đường tròn', 'vectơ quay', 'hình chiếu', 'pha ban đầu', 'chuyển động tròn đều', 'tốc độ góc', 'pha dao động'],
  params: { A: { def: '4 cm', u: 'cm' }, phi: { def: '60', u: 'deg' } },
  tikz(p) {
    const ph = num(p.phi), R = 2, x = R * C(rad(ph)), y = R * S(rad(ph));
    return `\\draw[ax] (-2.6,0)--(2.9,0) node[right]{$x$}; \\draw[ax] (0,-2.4)--(0,2.6); \\draw[thick] (0,0) circle (${R}); \\node[below left,font=\\small] at (0,0) {$O$};\n` + vec('vv', '(0,0)', P(x, y), '', 'above') + `\\node[ball,minimum size=3mm] at ${P(x, y)} {}; \\node[above right,font=\\small] at ${P(x, y)} {$M$}; \\draw[gl] ${P(x, y)}--${P(x, 0)}; \\fill ${P(x, 0)} circle (0.05); \\node[below,font=\\small] at ${P(x, -0.02)} {$P$};\n\\draw (0.7,0) arc (0:${ph}:0.7); \\node[font=\\scriptsize] at ${P(1.0 * C(rad(ph / 2)), 1.0 * S(rad(ph / 2)) + 0.05)} {$\\varphi$};\n\\node[font=\\small,below left] at ${P(-0.2, -2.0)} {}; \\node[font=\\scriptsize,above left] at ${P(x / 2, y / 2)} {$A=${strip(p.A)}$};\n`;
  } });

reg({ id: 'energy_sho_graph', name: 'Đồ thị động năng, thế năng theo li độ / thời gian', lessons: ['L11-B05', 'L11-B07'],
  kw: ['động năng', 'thế năng', 'cơ năng', 'đồ thị năng lượng', 'sự chuyển hóa năng lượng', 'dao động điều hòa'],
  params: { axis: { def: 'x' }, A: { def: '4 cm', u: 'cm' }, W: { def: '0,08 J', u: 'J' } },
  tikz(p) {
    const t = p.axis === 't'; let o = `\\draw[ax] (${t ? -0.1 : -2.8},0)--(${t ? 6.2 : 2.9},0) node[right]{$${t ? 't' : 'x'}$}; \\draw[ax] (${t ? 0 : 0},-0.1)--(0,3.1) node[above]{$W$}; \\node[below left,font=\\small] at (0,0) {$O$};\n`;
    const h = 2.4;
    if (t) { o += `\\draw[thick,blue!70!black] ${curve(x => [x, h * (0.5 + 0.5 * C(2 * PI * x / 3))], 0, 6, 60)};\n\\draw[thick,orange!80!black] ${curve(x => [x, h * (0.5 - 0.5 * C(2 * PI * x / 3))], 0, 6, 60)};\n`; }
    else { o += `\\draw[thick,orange!80!black] ${curve(x => [x, h * (x / 2.4) * (x / 2.4)], -2.4, 2.4, 40)};\n\\draw[thick,blue!70!black] ${curve(x => [x, h * (1 - (x / 2.4) * (x / 2.4))], -2.4, 2.4, 40)};\n\\draw[gl] (-2.4,0)--(-2.4,${h}); \\draw[gl] (2.4,0)--(2.4,${h}); \\node[below,font=\\small] at (-2.4,0) {$-A$}; \\node[below,font=\\small] at (2.4,0) {$A$};\n`; }
    o += `\\draw[dashed,red!70!black] (${t ? 0 : -2.6},${h})--(${t ? 6 : 2.6},${h}) node[right,font=\\small]{$W=${strip(p.W)}$};\n\\node[font=\\small,blue!70!black] at (${t ? 1.0 : -1.3},${t ? 2.7 : 2.0}) {${W('đ')}}; \\node[font=\\small,orange!80!black] at (${t ? 2.0 : 1.7},${t ? 2.7 : 2.0}) {${W('t')}};\n`;
    return o; } });

reg({ id: 'resonance_curve', name: 'Đường cộng hưởng (biên độ theo tần số)', lessons: ['L11-B06'],
  kw: ['cộng hưởng', 'dao động cưỡng bức', 'tần số riêng', 'tần số của lực cưỡng bức', 'biên độ', 'đường cong cộng hưởng', 'ma sát'],
  params: { f0: { def: '5 Hz', u: 'Hz' } },
  tikz(p) { let o = `\\draw[ax] (-0.1,0)--(6.2,0) node[right]{$f$}; \\draw[ax] (0,-0.1)--(0,3.6) node[above]{$A$}; \\node[below left,font=\\small] at (0,0) {$O$};\n`;
    [[0.5, 'red!70!black', '1'], [1.0, 'blue!70!black', '2']].forEach(([g, c, n]) => o += `\\draw[thick,${c}] ${curve(f => [f, 3.3 / Math.sqrt(Math.pow(1 - f * f / 9, 2) + Math.pow(g * f / 3 * 0.5, 2)) / 1.0 * 0.25 > 3.4 ? 3.4 : 3.3 / Math.sqrt(Math.pow(1 - f * f / 9, 2) + Math.pow(g * f / 3 * 0.5, 2)) * 0.25], 0.05, 5.8, 120)}; \\node[font=\\scriptsize,${c}] at (${g === 0.5 ? 3.7 : 4.3},${g === 0.5 ? 3.2 : 1.6}) {(${n})};\n`);
    o += `\\draw[gl] (3,0)--(3,3.5); \\node[below,font=\\small] at (3,0) {$f_0=${strip(p.f0)}$};\n`; return o; } });

reg({ id: 'damped_oscillation', name: 'Dao động tắt dần', lessons: ['L11-B06'],
  kw: ['dao động tắt dần', 'biên độ giảm dần', 'ma sát', 'lực cản', 'tắt dần', 'mất mát năng lượng'],
  params: { decay: { def: '0,25' } },
  tikz(p) { const d = parseFloat(String(p.decay).replace(',', '.')) || 0.25; return `\\draw[ax] (-0.1,0)--(6.6,0) node[right]{$t$}; \\draw[ax] (0,-2)--(0,2.2) node[above]{$x$}; \\node[below left,font=\\small] at (0,0) {$O$};\n\\draw[thick,blue!70!black] ${curve(t => [t, 1.8 * Math.exp(-d * t) * C(2 * PI * t / 1.5)], 0, 6.4, 160)};\n\\draw[gl] ${curve(t => [t, 1.8 * Math.exp(-d * t)], 0, 6.4, 30)}; \\draw[gl] ${curve(t => [t, -1.8 * Math.exp(-d * t)], 0, 6.4, 30)};\n`; } });

// ===== Chương II. Sóng =====
reg({ id: 'wave_graph_ux', name: 'Đồ thị sóng u – x (ảnh chụp sóng)', lessons: ['L11-B08', 'L11-B09', 'L11-B14'],
  kw: ['bước sóng', 'đồ thị sóng', 'đồ thị u - x', 'li độ', 'hình dạng sợi dây', 'sóng truyền', 'điểm m', 'điểm n', 'hai điểm gần nhất', 'cùng pha', 'ngược pha'],
  params: { lambda: { def: '4 cm', u: 'cm' }, A: { def: '2 cm', u: 'cm' }, show_v: { def: true } },
  tikz(p) { const k = 1.1; let o = `\\draw[ax] (-0.1,0)--(7.4,0) node[right]{$x$}; \\draw[ax] (0,-1.9)--(0,2.1) node[above]{$u$}; \\node[below left,font=\\small] at (0,0) {$O$};\n\\draw[thick,blue!70!black] ${curve(x => [x, 1.4 * S(2 * PI * x / (4 * k))], 0, 7, 120)};\n\\draw[gl] (0,1.4)--(7,1.4); \\draw[gl] (0,-1.4)--(7,-1.4); \\node[left,font=\\small] at (0,1.4) {$A$}; \\node[left,font=\\small] at (0,-1.4) {$-A$};\n`;
    o += `\\draw[dim] (0,-1.75)--(${4 * k},-1.75) node[midway,below,font=\\small]{$\\lambda=${strip(p.lambda)}$}; \\draw[gl] (${4 * k},-1.75)--(${4 * k},0);\n`;
    if (bool(p.show_v)) o += vec('vv', '(5.8,1.7)', '(6.9,1.7)', '$\\vec v$', 'above'); return o; } });

reg({ id: 'wave_graph_ut', name: 'Đồ thị sóng u – t (dao động của một điểm)', lessons: ['L11-B08', 'L11-B14'],
  kw: ['đồ thị u - t', 'dao động của phần tử', 'chu kì sóng', 'đồ thị li độ theo thời gian', 'phần tử môi trường', 'tần số sóng'],
  params: { T: { def: '0,2 s', u: 's' }, A: { def: '3 cm', u: 'cm' } },
  tikz(p) { return `\\draw[ax] (-0.1,0)--(6.6,0) node[right]{$t$}; \\draw[ax] (0,-1.9)--(0,2.1) node[above]{$u$}; \\node[below left,font=\\small] at (0,0) {$O$};\n\\draw[thick,blue!70!black] ${curve(t => [t, 1.4 * S(2 * PI * t / 3)], 0, 6, 100)};\n\\draw[gl] (0,1.4)--(6,1.4); \\node[left,font=\\small] at (0,1.4) {$A=${strip(p.A)}$}; \\draw[dim] (0,-1.7)--(3,-1.7) node[midway,below,font=\\small]{$T=${strip(p.T)}$};\n`; } });

reg({ id: 'transverse_longitudinal', name: 'Sóng ngang và sóng dọc', lessons: ['L11-B09'],
  kw: ['sóng ngang', 'sóng dọc', 'phương dao động', 'phương truyền sóng', 'lò xo', 'dây', 'vuông góc', 'trùng với phương truyền'],
  params: {},
  tikz() { let o = `\\node[font=\\small,left] at (-0.2,1.7) {Sóng ngang}; \\draw[thick,blue!70!black] ${curve(x => [x, 0.7 * S(2 * PI * x / 3.2) + 1.7], 0, 6.4, 80)};\n`;
    for (let x = 0; x <= 6.4; x += 0.4) o += `\\fill (${f2(x)},${f2(0.7 * S(2 * PI * x / 3.2) + 1.7)}) circle (0.04);\n`;
    o += vec('vv', '(0,0.8)', '(1.4,0.8)', '', 'above') + `\\node[font=\\scriptsize,above] at (0.7,0.85) {truyền sóng};\n\\node[font=\\small,left] at (-0.2,-0.7) {Sóng dọc};\n`;
    for (let x = 0; x <= 6.4; x += 0.2) { const px = x + 0.28 * S(2 * PI * x / 3.2); o += `\\draw[thick] (${f2(px)},-1.0)--(${f2(px)},-0.4);\n`; }
    o += vec('vv', '(0,-1.4)', '(1.4,-1.4)', '', 'above'); return o; } });

reg({ id: 'exp_sound_freq', name: 'Thí nghiệm đo tần số sóng âm (micro – dao động kí)', lessons: ['L11-B10', 'L11-B15'],
  kw: ['tần số', 'sóng âm', 'micro', 'dao động kí', 'máy phát tần số', 'loa', 'thực hành', 'đo tốc độ truyền âm'],
  params: { f: { def: '440 Hz', u: 'Hz' } },
  tikz(p) { return `\\node[box,minimum width=2cm,minimum height=1cm] (g) at (0,0) {Máy phát\\\\tần số}; \\node[box,minimum width=1.2cm,minimum height=1cm] (l) at (3,0) {Loa}; \\node[box,minimum width=1.4cm,minimum height=1cm] (m) at (5.6,0) {Micro};\n\\draw[thick,fill=white,rounded corners=2pt] (7.2,-1.1) rectangle (10,1.1); \\draw[thick,blue!70!black] ${curve(x => [7.4 + x, 0.55 * S(2 * PI * x / 1.1)], 0, 2.4, 60)}; \\node[font=\\scriptsize,above] at (8.6,1.1) {dao động kí};\n\\draw[ax] (g)--(l); \\draw[ax] (m)--(7.2,0); \\foreach \\i in {1,2,3} \\draw[thick] (3.7+0.3*\\i,0.5)..controls (3.9+0.3*\\i,0.2) and (3.9+0.3*\\i,-0.2) .. (3.7+0.3*\\i,-0.5);\n\\node[font=\\scriptsize,below] at (0,-0.6) {${lab(p.f)}};\n`; } });

reg({ id: 'em_wave', name: 'Sóng điện từ (E, B, c)', lessons: ['L11-B11', 'L12-B19'],
  kw: ['sóng điện từ', 'điện trường', 'từ trường', 'vuông góc', 'cảm ứng từ', 'tốc độ ánh sáng', 'lan truyền', 'cường độ điện trường'],
  params: {},
  tikz() { return `\\draw[ax] (0,0)--(6.8,0) node[right]{$\\vec c$}; \\draw[thick,red!70!black] ${curve(x => [x, 1.3 * S(2 * PI * x / 3.2)], 0, 6.4, 100)}; \\draw[thick,blue!70!black] ${curve(x => [x + 0.42 * 1.1 * S(2 * PI * x / 3.2), -0.6 * 1.1 * S(2 * PI * x / 3.2)], 0, 6.4, 100)};\n` + vec('fv', '(0.8,0)', '(0.8,1.3)', '', 'right') + `\\node[red!70!black,font=\\small,above] at (0.8,1.3) {$\\vec E$};\n` + vec('vv', '(0.8,0)', '(1.26,-0.66)', '', 'right') + `\\node[blue!70!black,font=\\small,below] at (1.3,-0.65) {$\\vec B$};\n`; } });

reg({ id: 'wave_interference', name: 'Giao thoa sóng hai nguồn', lessons: ['L11-B12'],
  kw: ['giao thoa', 'hai nguồn', 'cực đại', 'cực tiểu', 'cùng pha', 'hiệu đường đi', 'vân giao thoa', 'hai nguồn kết hợp', 'bước sóng'],
  params: { d: { def: '8 cm', u: 'cm' }, lambda: { def: '2 cm', u: 'cm' } },
  tikz(p) { const d = num(p.d), la = num(p.lambda), k = 3 / d * 1.0, c = d / 2 * k, lam = la * k; let o = '';
    for (let r = lam / 2; r < 4.2; r += lam) o += `\\draw[blue!35] ${P(-c, 0)} circle (${f2(r)}); \\draw[blue!35] ${P(c, 0)} circle (${f2(r)});\n`;
    for (let kk = -Math.floor(2 * c / lam - 1e-6); kk <= Math.floor(2 * c / lam - 1e-6); kk++) { const a = Math.abs(kk) * lam / 2; if (a >= c - 0.01) continue; if (kk === 0) { o += `\\draw[thick,red!70!black] (0,-3.4)--(0,3.4);\n`; continue; } const b = Math.sqrt(c * c - a * a), sg = Math.sign(kk); o += `\\draw[red!70!black,thick] ${curve(t => [sg * a * Math.cosh(t), b * Math.sinh(t)], -1.9, 1.9, 60)};\n`; }
    o += `\\fill ${P(-c, 0)} circle (0.07) ${P(c, 0)} circle (0.07); \\node[below left] at ${P(-c, 0)} {$S_1$}; \\node[below right] at ${P(c, 0)} {$S_2$};\n`; return o; } });

reg({ id: 'standing_wave', name: 'Sóng dừng trên dây', lessons: ['L11-B13', 'L11-B14'],
  kw: ['sóng dừng', 'nút', 'bụng', 'hai đầu cố định', 'một đầu tự do', 'số bụng', 'chiều dài dây', 'bó sóng', 'đầu tự do'],
  params: { n: { def: '3' }, L: { def: '1,2 m', u: 'm' }, end: { def: 'fixed' } },
  tikz(p) { const n = parseInt(p.n) || 3, free = p.end === 'free', L = 6; const lamq = free ? 4 * L / (2 * n - 1) : 2 * L / n; const fn = (x, s) => s * 1.2 * S(2 * PI * x / lamq) * (free ? -1 : 1);
    let o = `\\draw[thick] (0,-1.5) -- (0,1.5); \\fill[grd] (-0.25,-1.5) rectangle (0,1.5);\n`; o += free ? `\\draw[thick,blue!70!black] ${curve(x => [x, 1.2 * S(2 * PI * (L - x) / lamq + PI / 2) * -1 * -1 * C(0) ], 0, L, 100)};\n` : '';
    const g = x => free ? 1.2 * C(2 * PI * (L - x) / lamq) : 1.2 * S(2 * PI * x / lamq);
    const parts = [1, -1].map(s => `\\draw[thick,blue!70!black${s < 0 ? ',dashed' : ''}] ${curve(x => [x, s * g(x)], 0, L, 140)};`);
    o = `\\draw[thick] (0,-1.7)--(0,1.7); \\fill[grd] (-0.25,-1.7) rectangle (0,1.7);\n` + (free ? `\\draw[gl] (${L},-1.7)--(${L},1.7);\n` : `\\draw[thick] (${L},-1.7)--(${L},1.7); \\fill[grd] (${L},-1.7) rectangle (${L + 0.25},1.7);\n`) + parts.join('\n') + `\n\\draw[gl] (0,0)--(${L},0);\n`;
    for (let i = 0; i <= 2 * n; i++) { const x = free ? L - (2 * n - 1 - (i - 0)) * lamq / 4 : i * lamq / 2; }
    o += `\\draw[dim] (0,-2.1)--(${L},-2.1) node[midway,below]{$\\ell=${strip(p.L)}$};\n`;
    // đánh dấu nút/bụng
    const nodes = [], anti = []; if (!free) { for (let i = 0; i <= n; i++) nodes.push(i * lamq / 2); for (let i = 0; i < n; i++) anti.push(lamq / 4 + i * lamq / 2); } else { for (let i = 0; i < n; i++) nodes.push(L - lamq / 4 - i * lamq / 2); for (let i = 0; i < n; i++) anti.push(L - i * lamq / 2); }
    nodes.forEach(x => { if (x >= -0.01 && x <= L + 0.01) o += `\\fill[red!70!black] (${f2(x)},0) circle (0.06);\n`; }); anti.forEach((x, i) => { if (i < 1) o += `\\node[font=\\scriptsize,above] at (${f2(x)},1.25) {bụng}; `; });
    const nn = nodes.find(x => x > 0.05 && x < L - 0.05); if (nn !== undefined) o += `\\node[font=\\scriptsize,above,red!70!black] at (${f2(nn)},0.05) {nút};\n`; return o; } });

reg({ id: 'exp_sound_speed', name: 'Thí nghiệm đo tốc độ truyền âm (ống cộng hưởng)', lessons: ['L11-B15', 'L11-B10'],
  kw: ['ống cộng hưởng', 'âm thoa', 'cột không khí', 'mực nước', 'tốc độ truyền âm', 'thực hành', 'đo tốc độ âm'],
  params: { l1: { def: '17 cm', u: 'cm' }, l2: { def: '51 cm', u: 'cm' } },
  tikz(p) { return `\\draw[thick,fill=blue!15] (-0.9,-2.8) rectangle (0.9,0.6); \\fill[white] (-0.9,0.6) rectangle (0.9,3.0); \\draw[thick] (-0.9,-2.8)--(-0.9,0.6) (0.9,-2.8)--(0.9,0.6); \\draw[thick,fill=white,fill opacity=0.6] (-0.35,-2.6) rectangle (0.35,3.4); \\fill[blue!25] (-0.34,-2.59) rectangle (0.34,0.0); \\draw[thick] (-0.35,-2.6)--(-0.35,3.4) (0.35,-2.6)--(0.35,3.4);\n\\draw[thick] (-0.35,3.4)--(0.35,3.4); \\draw[thick,fill=gray!30] (-0.7,3.8) -- (-0.7,4.8) (-0.5,3.8)--(-0.5,4.8); \\draw[thick] (-0.7,4.8) arc (180:360:0.1) (-0.7,3.8) arc (180:360:0.1); \\node[font=\\scriptsize,right] at (-0.4,4.3) {âm thoa};\n\\draw[dim] (1.5,3.4)--(1.5,0) node[midway,right]{$\\ell_1=${strip(p.l1)}$}; \\draw[gl] (0.4,0)--(1.7,0);\n`; } });

};
__defs['l11b'] = function (module, exports, require) {
const { vl, reg, f2, P, rad, num, lab, txt, list, pairs, bool, curve, ground, ceiling, spring, vec, car, block, polyGraph } = require('./core');
const S = Math.sin, C = Math.cos, PI = Math.PI;
const strip = s => lab(s).replace(/\$/g, '');

// ---- ký hiệu mạch điện ----
const res = (x1, y1, x2, y2, label, pos = 'above') => { const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, hz = Math.abs(y1 - y2) < 1e-9, w = hz ? 0.9 : 0.34, h = hz ? 0.34 : 0.9; const d = Math.hypot(x2 - x1, y2 - y1);
  return `\\draw[wire] ${P(x1, y1)}--${P(hz ? mx - w / 2 : mx, hz ? my : my - h / 2)} ${P(hz ? mx + w / 2 : mx, hz ? my : my + h / 2)}--${P(x2, y2)}; \\draw[thick,fill=white] ${P(mx - w / 2, my - h / 2)} rectangle ${P(mx + w / 2, my + h / 2)};${label ? ` \\node[${hz ? pos : 'right'},font=\\small] at ${P(hz ? mx : mx + w / 2, hz ? my + h / 2 : my)} {${label}};` : ''}\n`.replace(/\\draw\[wire\] (\(.*?\))--(\(.*?\)) (\(.*?\))--(\(.*?\));/, (m, a, b, c, d2) => `\\draw[wire] ${a}--${b}; \\draw[wire] ${c}--${d2};`); };
const meter = (x, y, s) => `\\draw[thick,fill=white] ${P(x, y)} circle (0.3); \\node at ${P(x, y)} {$${s}$};\n`;
const battery = (x, y, vert, label = '') => vert
  ? `\\draw[wire] ${P(x, y + 0.6)}--${P(x, y + 0.12)}; \\draw[wire] ${P(x, y - 0.12)}--${P(x, y - 0.6)}; \\draw[very thick] ${P(x - 0.3, y + 0.12)}--${P(x + 0.3, y + 0.12)}; \\draw[thick] ${P(x - 0.17, y - 0.12)}--${P(x + 0.17, y - 0.12)}; \\node[font=\\scriptsize] at ${P(x + 0.18, y + 0.32)} {$+$};${label ? ` \\node[left,font=\\small] at ${P(x - 0.1, y)} {${label}};` : ''}\n`
  : `\\draw[wire] ${P(x - 0.6, y)}--${P(x - 0.12, y)}; \\draw[wire] ${P(x + 0.12, y)}--${P(x + 0.6, y)}; \\draw[thick] ${P(x - 0.12, y - 0.17)}--${P(x - 0.12, y + 0.17)}; \\draw[very thick] ${P(x + 0.12, y - 0.3)}--${P(x + 0.12, y + 0.3)};${label ? ` \\node[above,font=\\small] at ${P(x, y + 0.32)} {${label}};` : ''}\n`;
const lamp = (x, y, label = '') => `\\draw[thick,fill=white] ${P(x, y)} circle (0.3); \\draw[thick] ${P(x - 0.21, y - 0.21)}--${P(x + 0.21, y + 0.21)} ${P(x - 0.21, y + 0.21)}--${P(x + 0.21, y - 0.21)};${label ? ` \\node[above,font=\\small] at ${P(x, y + 0.32)} {${label}};` : ''}\n`;
const wire = (...pts) => `\\draw[wire] ${pts.map(q => P(...q)).join('--')};\n`;
const sw = (x, y, label = 'K') => `\\draw[wire] ${P(x - 0.5, y)}--${P(x - 0.25, y)}; \\draw[thick] ${P(x - 0.25, y)}--${P(x + 0.25, y + 0.28)}; \\draw[wire] ${P(x + 0.3, y)}--${P(x + 0.55, y)}; \\fill ${P(x - 0.25, y)} circle (0.04) ${P(x + 0.3, y)} circle (0.04); \\node[above,font=\\small] at ${P(x, y + 0.28)} {${label}};\n`;
const hres = (x, y, label) => { // điện trở nằm ngang tâm (x,y), dây nối tự lo
  return `\\draw[thick,fill=white] ${P(x - 0.45, y - 0.17)} rectangle ${P(x + 0.45, y + 0.17)}; ${label ? `\\node[above,font=\\small] at ${P(x, y + 0.2)} {${label}};` : ''}\n`; };
const vres = (x, y, label) => `\\draw[thick,fill=white] ${P(x - 0.17, y - 0.45)} rectangle ${P(x + 0.17, y + 0.45)}; ${label ? `\\node[right,font=\\small] at ${P(x + 0.2, y)} {${label}};` : ''}\n`;

// ===== Chương III. Điện trường =====
reg({ id: 'point_charges', name: 'Hai điện tích điểm (lực Coulomb)', lessons: ['L11-B16'],
  kw: ['điện tích', 'lực tĩnh điện', 'coulomb', 'hai điện tích điểm', 'lực tương tác giữa hai điện tích', 'đặt trong chân không', 'hút nhau', 'đẩy nhau', 'cách nhau'],
  params: { q1: { def: '+4 μC', u: 'C' }, q2: { def: '-2 μC', u: 'C' }, r: { def: '10 cm', u: 'cm' } },
  tikz(p) { const s1 = String(p.q1).includes('-') ? -1 : 1, s2 = String(p.q2).includes('-') ? -1 : 1, rep = s1 * s2 > 0; const sign = s => s > 0 ? '+' : '-';
    let o = `\\draw[thick,fill=${s1 > 0 ? 'red!25' : 'blue!25'}] (0,0) circle (0.38); \\node at (0,0) {$${sign(s1)}$}; \\draw[thick,fill=${s2 > 0 ? 'red!25' : 'blue!25'}] (5,0) circle (0.38); \\node at (5,0) {$${sign(s2)}$};\n\\node[above,font=\\small] at (0,0.5) {$q_1=${strip(String(p.q1).replace(/^[+-]\s*/, ''))}$}; \\node[above,font=\\small] at (5,0.5) {$q_2=${strip(String(p.q2).replace(/^[+-]\s*/, ''))}$};\n`;
    o += rep ? vec('fv', '(0.4,0)', '(-0.8,0)', '$\\vec F_{21}$', 'above') + vec('fv', '(4.6,0)', '(5.8,0)', '$\\vec F_{12}$', 'above') : vec('fv', '(0.4,0)', '(1.6,0)', '$\\vec F_{21}$', 'above') + vec('fv', '(4.6,0)', '(3.4,0)', '$\\vec F_{12}$', 'above');
    o += `\\draw[dim] (0,-0.85)--(5,-0.85) node[midway,below]{$r=${strip(p.r)}$};\n`; return o.replace(/\$q_1=([^$]*)\$/, `$q_1=${String(p.q1).trim().startsWith('-') ? '-' : '+'}$1$`).replace(/\$q_2=([^$]*)\$/, `$q_2=${String(p.q2).trim().startsWith('-') ? '-' : '+'}$1$`); } });

reg({ id: 'three_charges', name: 'Lực tổng hợp lên một điện tích (ba điện tích)', lessons: ['L11-B16', 'L11-B17'],
  kw: ['ba điện tích', 'đỉnh tam giác', 'lực tổng hợp', 'đặt tại ba đỉnh', 'tam giác vuông', 'điện tích q3', 'hợp lực điện'],
  params: { q1: { def: '+2 μC', u: 'C' }, q2: { def: '+2 μC', u: 'C' }, q3: { def: '+1 μC', u: 'C' }, a: { def: '3 cm', u: 'cm' } },
  tikz(p) { const sg = s => String(s).trim().startsWith('-') ? -1 : 1, s1 = sg(p.q1), s2 = sg(p.q2), s3 = sg(p.q3), A = [0, 0], B = [3.4, 0], Cc = [0, 3.0];
    const dir = (from, to, rep) => { const dx = to[0] - from[0], dy = to[1] - from[1], d = Math.hypot(dx, dy); return [(rep ? 1 : -1) * dx / d, (rep ? 1 : -1) * dy / d]; };
    const fa = dir(A, Cc, s1 * s3 > 0), fb = dir(B, Cc, s2 * s3 > 0); const la = 1.5, lb = 1.5 * 0.9; const va = [fa[0] * la * -1 * -1, fa[1] * la], vb = [fb[0] * lb, fb[1] * lb];
    const ch = (c, s, name, q) => `\\draw[thick,fill=${s > 0 ? 'red!25' : 'blue!25'}] ${P(...c)} circle (0.3); \\node at ${P(...c)} {$${s > 0 ? '+' : '-'}$};\n`;
    let o = `\\draw[gl] ${P(...A)}--${P(...B)} ${P(...A)}--${P(...Cc)} ${P(...B)}--${P(...Cc)};\n` + ch(A, s1) + ch(B, s2) + ch(Cc, s3) + `\\node[below left,font=\\small] at ${P(...A)} {$q_1$}; \\node[below right,font=\\small] at ${P(...B)} {$q_2$}; \\node[above left,font=\\small] at ${P(...Cc)} {$q_3$};\n`;
    o += vec('fv', P(...Cc), P(Cc[0] + va[0], Cc[1] + va[1]), '$\\vec F_{1}$', 'left') + vec('fv', P(...Cc), P(Cc[0] + vb[0], Cc[1] + vb[1]), '$\\vec F_{2}$', 'above right') + vec('vv', P(...Cc), P(Cc[0] + va[0] + vb[0], Cc[1] + va[1] + vb[1]), '$\\vec F$', 'above') + `\\draw[gl] ${P(Cc[0] + va[0], Cc[1] + va[1])}--${P(Cc[0] + va[0] + vb[0], Cc[1] + va[1] + vb[1])}--${P(Cc[0] + vb[0], Cc[1] + vb[1])};\n\\draw[dim] (0,-0.6)--(3.4,-0.6) node[midway,below,font=\\small]{$a=${strip(p.a)}$};\n`; return o; } });

// vết đường sức của hệ điện tích điểm
function fieldLines(charges, starts, n = 200, h = 0.04, bound = 3.3) {
  const E = (x, y) => { let ex = 0, ey = 0; for (const c of charges) { const dx = x - c.x, dy = y - c.y, r2 = dx * dx + dy * dy + 1e-6, r3 = Math.pow(r2, 1.5); ex += c.q * dx / r3; ey += c.q * dy / r3; } return [ex, ey]; };
  const out = [];
  for (const [sx, sy, sgn] of starts) { const pts = [[sx, sy]]; let x = sx, y = sy; for (let i = 0; i < n * 5; i++) { const [ex, ey] = E(x, y), m = Math.hypot(ex, ey) || 1; const k = h * sgn; const mx = x + 0.5 * k * ex / m, my = y + 0.5 * k * ey / m; const [e2x, e2y] = E(mx, my), m2 = Math.hypot(e2x, e2y) || 1; x += k * e2x / m2; y += k * e2y / m2; pts.push([x, y]); if (Math.abs(x) > bound || Math.abs(y) > bound * 0.8) break; if (charges.some(c => Math.hypot(x - c.x, y - c.y) < 0.28 && Math.sign(c.q) !== Math.sign(sgn) * 1 && false)) break; if (charges.some(c => Math.hypot(x - c.x, y - c.y) < 0.2)) break; } out.push(pts); }
  return out;
}
const lineStr = (pts, mid = true) => { const q = pts.filter((_, i) => i % 3 === 0); const m = Math.floor(q.length * 0.5), a = q[m], b = q[Math.min(m + 1, q.length - 1)]; return `\\draw[thick,blue!70!black${mid ? ',decoration={markings,mark=at position 0.5 with {\\arrow{Stealth}}},postaction={decorate}' : ''}] ${q.map(t => P(...t)).join('--')};\n`; };

reg({ id: 'field_lines', name: 'Đường sức điện của điện tích điểm / hệ điện tích', lessons: ['L11-B17', 'L11-B18'],
  kw: ['đường sức điện', 'điện trường', 'điện tích dương', 'điện tích âm', 'lưỡng cực', 'hai điện tích', 'chiều của đường sức', 'cường độ điện trường'],
  params: { kind: { def: 'dipole' } },
  tikz(p) {
    const k = p.kind, N = 10; let ch = [], st = [], o = '';
    const ring = (c, r, sgn, n = N, skip = 0) => { for (let i = 0; i < n; i++) { const a = 2 * PI * (i + 0.5) / n; st.push([c.x + r * C(a), c.y + r * S(a), sgn]); } };
    if (k === 'positive' || k === 'negative') { const q = k === 'positive' ? 1 : -1; for (let i = 0; i < 8; i++) { const a = PI / 4 * i; o += vec('vv', P(0.35 * C(a), 0.35 * S(a)), P(2.2 * C(a), 2.2 * S(a)), '', '').replace(/->|-\{Stealth\[length=2.2mm\]\}/, '-').replace('[vv]', '[thick,blue!70!black,decoration={markings,mark=at position 0.62 with {\\arrow{Stealth}}},postaction={decorate}]'); if (q < 0) o = o; } o = o.replace(/\\draw\[vv\]/g, '\\draw[thick,blue!70!black]'); if (q < 0) { o = ''; for (let i = 0; i < 8; i++) { const a = PI / 4 * i; o += `\\draw[thick,blue!70!black,decoration={markings,mark=at position 0.62 with {\\arrow{Stealth[reversed]}}},postaction={decorate}] ${P(0.35 * C(a), 0.35 * S(a))}--${P(2.2 * C(a), 2.2 * S(a))};\n`; } } return o + `\\draw[thick,fill=${q > 0 ? 'red!25' : 'blue!25'}] (0,0) circle (0.35); \\node at (0,0) {$${q > 0 ? '+' : '-'}$};\n`.replace(/\\draw\[thick,blue!70!black,decoration[^\n]*\n/, m => m); }
    if (k === 'two_positive') { ch = [{ x: -1.2, y: 0, q: 1 }, { x: 1.2, y: 0, q: 1 }]; ring(ch[0], 0.3, 1); ring(ch[1], 0.3, 1); }
    else if (k === 'two_negative') { ch = [{ x: -1.2, y: 0, q: -1 }, { x: 1.2, y: 0, q: -1 }]; ring(ch[0], 0.3, -1); ring(ch[1], 0.3, -1); }
    else { ch = [{ x: -1.5, y: 0, q: 1 }, { x: 1.5, y: 0, q: -1 }]; ring(ch[0], 0.3, 1, 12); }
    const lines = fieldLines(ch, st, 200, 0.05, 3.2); o = lines.map(l => lineStr(l)).join('');
    ch.forEach(c => o += `\\draw[thick,fill=${c.q > 0 ? 'red!25' : 'blue!25'}] ${P(c.x, c.y)} circle (0.3); \\node at ${P(c.x, c.y)} {$${c.q > 0 ? '+' : '-'}$};\n`); return o; } });

reg({ id: 'field_at_point', name: 'Vectơ cường độ điện trường tại một điểm', lessons: ['L11-B17'],
  kw: ['cường độ điện trường', 'điện trường tại điểm m', 'điện tích q gây ra', 'cách điện tích', 'vectơ cường độ điện trường', 'tại điểm', 'điện tích thử'],
  params: { Q: { def: '+4 μC', u: 'C' }, r: { def: '30 cm', u: 'cm' } },
  tikz(p) { const neg = String(p.Q).trim().startsWith('-'); return `\\draw[thick,fill=${neg ? 'blue!25' : 'red!25'}] (0,0) circle (0.35); \\node at (0,0) {$${neg ? '-' : '+'}$}; \\node[above,font=\\small] at (0,0.45) {$Q=${neg ? '-' : '+'}${strip(String(p.Q).replace(/^[+-]\s*/, ''))}$};\n\\fill (4,0) circle (0.06); \\node[below,font=\\small] at (4,-0.1) {$M$}; \\draw[gl] (0.4,0)--(3.95,0);\n` + vec('fv', '(4,0)', neg ? '(2.7,0)' : '(5.3,0)', '$\\vec E_M$', 'above') + `\\draw[dim] (0,-0.7)--(4,-0.7) node[midway,below]{$r=${strip(p.r)}$};\n`; } });

reg({ id: 'uniform_field_plates', name: 'Điện trường đều giữa hai bản kim loại', lessons: ['L11-B18', 'L11-B19', 'L11-B20'],
  kw: ['hai bản kim loại', 'điện trường đều', 'bản tụ', 'hiệu điện thế', 'khoảng cách giữa hai bản', 'electron', 'proton', 'hạt mang điện', 'đường sức điện song song'],
  params: { U: { def: '100 V', u: 'V' }, d: { def: '2 cm', u: 'cm' }, q: { def: '+', u: '' }, show_E: { def: true } },
  tikz(p) { const pos = !String(p.q).includes('-'); let o = `\\draw[very thick,red!70!black] (0,3.2)--(5,3.2); \\draw[very thick,blue!70!black] (0,0)--(5,0); \\node[left,font=\\small] at (0,3.2) {$+$}; \\node[left,font=\\small] at (0,0) {$-$};\n`;
    for (const x of [0.8, 1.8, 2.8, 3.8, 4.5]) o += vec('ax', P(x, 3.1), P(x, 0.1), '', '').replace('[ax]', '[thick,blue!70!black]'); o += `\\node[font=\\small,right,blue!70!black] at (5.1,1.6) {$\\vec E$};\n`;
    o += `\\draw[dim] (-0.6,0)--(-0.6,3.2) node[midway,left]{$d=${strip(p.d)}$}; \\node[font=\\small] at (2.6,3.6) {$U=${strip(p.U)}$};\n` + `\\node[ball,minimum size=4mm,fill=${pos ? 'red!30' : 'blue!30'}] at (2.3,1.6) {\\scriptsize ${pos ? '+' : '-'}}; ` + vec('fv', '(2.3,1.6)', pos ? '(2.3,0.7)' : '(2.3,2.5)', '$\\vec F$', 'right'); return o; } });

reg({ id: 'field_work', name: 'Điện tích dịch chuyển trong điện trường đều (công của lực điện)', lessons: ['L11-B19', 'L11-B20'],
  kw: ['công của lực điện', 'dịch chuyển điện tích', 'từ m đến n', 'điện trường đều', 'thế năng điện', 'hiệu điện thế giữa hai điểm', 'hình chiếu', 'đường sức'],
  params: { E: { def: '1000 V/m', u: 'V/m' }, d: { def: '5 cm', u: 'cm' }, angle: { def: '30', u: 'deg' } },
  tikz(p) { const th = num(p.angle), L = 3.4; let o = ''; for (const y of [-0.6, 0.4, 1.4, 2.4]) o += `\\draw[thick,blue!70!black,->] (-0.5,${y}) -- (5.6,${y});\n`; o += `\\node[blue!70!black,font=\\small] at (5.9,2.4) {$\\vec E$};\n`;
    const mx = 0.4, my = 0.1, nx = mx + L * C(rad(th)), ny = my - L * S(rad(th)); o += `\\fill (${mx},${my}) circle (0.06); \\fill ${P(nx, ny)} circle (0.06); \\node[above,font=\\small] at (${mx},${my + 0.05}) {$M$}; \\node[below,font=\\small] at ${P(nx, ny)} {$N$}; \\draw[thick,red!70!black,->] (${mx},${my})--${P(nx, ny)};\n\\draw[gl] (${mx},${my})--${P(nx, my)}; \\draw[gl] ${P(nx, my)}--${P(nx, ny)}; \\draw[dim] (${mx},${my + 0.5})--${P(nx, my + 0.5)} node[midway,above,font=\\small]{$d=${strip(p.d)}$}; \\draw[gl] (${mx},${my})--(${mx},${my + 0.6}); \\draw[gl] ${P(nx, my)}--${P(nx, my + 0.6)};\n\\draw (${mx + 0.8},${my}) arc (0:${-th}:0.8); \\node[font=\\scriptsize] at (${mx + 1.1},${my - 0.2}) {$\\alpha$};\n`; return o; } });

reg({ id: 'equipotential', name: 'Mặt đẳng thế quanh điện tích điểm', lessons: ['L11-B20', 'L11-B19'],
  kw: ['mặt đẳng thế', 'điện thế', 'đường đẳng thế', 'điện thế tại điểm', 'gốc điện thế', 'vô cực', 'đẳng thế'],
  params: { V1: { def: '30 V', u: 'V' }, V2: { def: '20 V', u: 'V' }, V3: { def: '10 V', u: 'V' } },
  tikz(p) { let o = ''; [[0.9, p.V1], [1.6, p.V2], [2.3, p.V3]].forEach(([r, v]) => o += `\\draw[dashed,thick,green!50!black] (0,0) circle (${r}); \\node[font=\\scriptsize,fill=white,inner sep=1pt] at ${P(r * C(rad(-40)), r * S(rad(-40)))} {${lab(v)}};\n`);
    for (let i = 0; i < 8; i++) { const a = PI / 4 * i; o += `\\draw[thick,blue!70!black,decoration={markings,mark=at position 0.6 with {\\arrow{Stealth}}},postaction={decorate}] ${P(0.3 * C(a), 0.3 * S(a))}--${P(2.8 * C(a), 2.8 * S(a))};\n`; }
    return o + `\\draw[thick,fill=red!25] (0,0) circle (0.3); \\node at (0,0) {$+$};\n`; } });

reg({ id: 'capacitor', name: 'Tụ điện (cấu tạo và kí hiệu)', lessons: ['L11-B21'],
  kw: ['tụ điện', 'điện dung', 'hai bản', 'điện môi', 'điện tích của tụ', 'năng lượng của tụ', 'tụ phẳng', 'kí hiệu tụ'],
  params: { d: { def: '1 mm', u: 'mm' }, S: { def: '10 cm^2', u: 'cm2' } },
  tikz(p) { return `\\draw[thick,fill=red!15] (0,1.5) rectangle (3,1.7); \\draw[thick,fill=blue!15] (0,0) rectangle (3,0.2); \\fill[yellow!25] (0.02,0.2) rectangle (2.98,1.5); \\node[font=\\small] at (1.5,0.85) {điện môi}; \\node[above,font=\\small] at (1.5,1.75) {$+Q$}; \\node[below,font=\\small] at (1.5,-0.05) {$-Q$};\n\\draw[dim] (3.3,0.2)--(3.3,1.5) node[midway,right]{$d=${strip(p.d)}$}; \\node[font=\\small] at (1.5,2.4) {diện tích $S=${strip(p.S)}$};\n\\draw[wire] (5.6,0.85)--(6.3,0.85); \\draw[very thick] (6.3,0.35)--(6.3,1.35); \\draw[very thick] (6.6,0.35)--(6.6,1.35); \\draw[wire] (6.6,0.85)--(7.3,0.85); \\node[font=\\small] at (6.45,1.7) {kí hiệu $C$};\n`; } });

reg({ id: 'capacitor_circuit', name: 'Mạch tụ điện (nạp/phóng, ghép tụ)', lessons: ['L11-B21'],
  kw: ['ghép tụ', 'tụ nối tiếp', 'tụ song song', 'nạp điện cho tụ', 'phóng điện', 'mạch có tụ', 'điện dung tương đương', 'bộ tụ'],
  params: { kind: { def: 'series' }, C1: { def: '2 μF', u: 'μF' }, C2: { def: '3 μF', u: 'μF' }, U: { def: '12 V', u: 'V' } },
  tikz(p) { const cap = (x, y, l) => `\\draw[very thick] ${P(x - 0.12, y - 0.4)}--${P(x - 0.12, y + 0.4)}; \\draw[very thick] ${P(x + 0.12, y - 0.4)}--${P(x + 0.12, y + 0.4)}; \\node[above,font=\\small] at ${P(x, y + 0.4)} {${l}};\n`; let o = battery(0, 1.2, true, `$U$`).replace('$U$', `${lab(p.U)}`);
    if (p.kind === 'parallel') o += wire([0, 1.8], [0, 2.6], [4, 2.6], [4, 0]) + `\\draw[wire] (0,0.6)--(0,-0.2)--(4,-0.2)--(4,0);\n` + wire([2, 2.6], [2, 1.3]) + wire([2, 0.0], [2, -0.2]) + wire([4, 2.6], [4, 1.3]) + wire([4, 0.0], [4, -0.2]) + `\\draw[wire] (2,1.3)--(2,1.0); \\draw[wire] (2,0.6)--(2,0);\\draw[very thick] (1.6,1.0)--(2.4,1.0); \\draw[very thick] (1.6,0.7)--(2.4,0.7); \\node[left,font=\\small] at (1.6,0.85) {${lab(p.C1)}}; \\draw[wire] (4,1.3)--(4,1.0); \\draw[wire] (4,0.6)--(4,0); \\draw[very thick] (3.6,1.0)--(4.4,1.0); \\draw[very thick] (3.6,0.7)--(4.4,0.7); \\node[right,font=\\small] at (4.4,0.85) {${lab(p.C2)}};\n`.replace(/\\draw\[wire\] \(4,0\.6\)--\(4,0\);/, '');
    else { const hc = (x, y, l) => `\\draw[wire] ${P(x - 0.4, y)}--${P(x - 0.12, y)}; \\draw[very thick] ${P(x - 0.12, y - 0.4)}--${P(x - 0.12, y + 0.4)}; \\draw[very thick] ${P(x + 0.12, y - 0.4)}--${P(x + 0.12, y + 0.4)}; \\draw[wire] ${P(x + 0.12, y)}--${P(x + 0.4, y)}; \\node[above,font=\\small] at ${P(x, y + 0.4)} {${l}};\n`;
      o += wire([0, 1.8], [0, 2.6], [1.4, 2.6]) + hc(1.8, 2.6, lab(p.C1)) + wire([2.2, 2.6], [3.0, 2.6]) + hc(3.4, 2.6, lab(p.C2)) + wire([3.8, 2.6], [4.8, 2.6], [4.8, -0.2], [0, -0.2], [0, 0.6]); }
    return o; } });

// ===== Chương IV. Dòng điện. Mạch điện =====
reg({ id: 'conductor_current', name: 'Dòng điện trong dây dẫn (hạt tải điện)', lessons: ['L11-B22'],
  kw: ['dòng điện', 'cường độ dòng điện', 'electron tự do', 'tiết diện', 'điện lượng', 'hạt tải điện', 'chiều dòng điện', 'dây dẫn', 'chuyển động có hướng'],
  params: { I: { def: '2 A', u: 'A' } },
  tikz(p) { let o = `\\draw[thick,fill=gray!10] (0,0) rectangle (6,1.6); \\draw[thick,fill=gray!25] (3,-0.0) -- (3.3,0.18) -- (3.3,1.78) -- (3,1.6) -- cycle; \\node[font=\\scriptsize] at (3.55,-0.3) {tiết diện $S$};\n`;
    [[0.6, 0.4], [1.4, 1.1], [2.2, 0.5], [3.8, 1.2], [4.6, 0.45], [5.3, 1.1]].forEach(([x, y]) => o += `\\node[circle,draw,fill=blue!20,inner sep=0pt,minimum size=3.2mm,font=\\tiny] at (${x},${y}) {$-$};\n`);
    return o + vec('fv', '(0.5,2.1)', '(2.5,2.1)', `$I=${strip(p.I)}$`, 'above') + vec('vv', '(5.5,-0.5)', '(3.9,-0.5)', '$\\vec v_{e}$', 'below'); } });

// bộ dựng mạch điện: loại và nhãn
function circuitBasic(p) {
  const kind = p.kind; let o = '';
  const showA = bool(p.ammeter), showV = bool(p.voltmeter);
  if (kind === 'bulb') { o += battery(0, 1.2, true, `${p.E ? '$\\mathcal{E}$' : ''}`) + wire([0, 1.8], [0, 2.6], [1.3, 2.6]) + sw(1.8, 2.6, 'K') + wire([2.35, 2.6], [3.0, 2.6]) + lamp(3.4, 2.6, p.lamp ? lab(p.lamp) : '') + wire([3.7, 2.6], [4.6, 2.6], [4.6, 0], [0, 0], [0, 0.6]); return o; }
  o += wire([0, 1.8], [0, 2.6], [1.0, 2.6]);
  o += battery(0, 1.2, true, `$\\mathcal{E},r$`) + sw(1.55, 2.6, 'K') + wire([2.1, 2.6], [3.0, 2.6]) + hres(3.45, 2.6, lab(p.R)).replace('', '') + wire([3.9, 2.6], [5.0, 2.6]);
  if (showA) o += wire([5.0, 2.6], [5.0, 2.3]) + meter(5.0, 2.0, 'A') + wire([5.0, 1.7], [5.0, 0.0]); else o += wire([5.0, 2.6], [5.0, 0.0]);
  o += wire([5.0, 0.0], [0, 0], [0, 0.6]);
  if (showV) o += wire([3.0, 2.6], [3.0, 3.5], [3.9, 3.5], [3.9, 2.6]) + `\\draw[thick,fill=white] (3.45,3.5) circle (0.3); \\node at (3.45,3.5) {$V$};\n`;
  return o; }
reg({ id: 'circuit_basic', name: 'Mạch điện đơn giản (nguồn, khóa, điện trở, đồng hồ đo)', lessons: ['L11-B22', 'L11-B24', 'L11-B25'],
  kw: ['mạch điện', 'nguồn điện', 'suất điện động', 'điện trở trong', 'ampe kế', 'vôn kế', 'khóa k', 'cường độ dòng điện', 'bóng đèn', 'công suất điện'],
  params: { kind: { def: 'resistor' }, R: { def: '10 Ω', u: 'Ω' }, ammeter: { def: true }, voltmeter: { def: true }, E: { def: true }, lamp: { def: '6 V - 3 W' } },
  tikz(p) { return circuitBasic(p); } });

const comb = (x, y, a, b) => ({});
reg({ id: 'circuit_series', name: 'Mạch mắc nối tiếp các điện trở', lessons: ['L11-B23'],
  kw: ['mắc nối tiếp', 'nối tiếp', 'điện trở tương đương', 'điện trở mắc nối tiếp', 'hiệu điện thế hai đầu đoạn mạch', 'cường độ dòng điện qua mạch'],
  params: { R1: { def: '10 Ω', u: 'Ω' }, R2: { def: '20 Ω', u: 'Ω' }, R3: { def: '', u: 'Ω' }, U: { def: '30 V', u: 'V' } },
  tikz(p) { const rs = [p.R1, p.R2, p.R3].filter(x => String(x).trim() !== ''), n = rs.length, w = 1.9; let o = `\\draw[wire] (-0.6,0)--(0,0); \\fill (0,0) circle (0.05); \\node[left,font=\\small] at (-0.6,0) {$A$};\n`; rs.forEach((r, i) => o += `\\draw[wire] (${i * w},0)--(${i * w + 0.55},0); ` + hres(i * w + 1.0, 0, `$R_${i + 1}$`).replace(/\n$/, '') + `\\node[below,font=\\small] at (${i * w + 1.0},-0.2) {${lab(r)}}; \\draw[wire] (${i * w + 1.45},0)--(${(i + 1) * w},0);\n`);
    o += `\\fill (${n * w},0) circle (0.05); \\draw[wire] (${n * w},0)--(${n * w + 0.6},0); \\node[right,font=\\small] at (${n * w + 0.6},0) {$B$}; \\draw[dim] (0,0.9)--(${n * w},0.9) node[midway,above,font=\\small]{$U_{AB}=${strip(p.U)}$};\n`; return o; } });

reg({ id: 'circuit_parallel', name: 'Mạch mắc song song các điện trở', lessons: ['L11-B23'],
  kw: ['mắc song song', 'song song', 'điện trở tương đương', 'nhánh', 'cường độ dòng điện trong mạch chính', 'mạch rẽ'],
  params: { R1: { def: '30 Ω', u: 'Ω' }, R2: { def: '60 Ω', u: 'Ω' }, R3: { def: '', u: 'Ω' }, U: { def: '12 V', u: 'V' } },
  tikz(p) { const rs = [p.R1, p.R2, p.R3].filter(x => String(x).trim() !== ''), n = rs.length; let o = `\\draw[wire] (-0.8,0)--(0,0) (0,0)--(0,${-(n - 1) * 1.2}) (3.2,0)--(3.2,${-(n - 1) * 1.2}) (3.2,0)--(4,0); \\fill (0,0) circle (0.05) (3.2,0) circle (0.05); \\node[left,font=\\small] at (-0.8,0) {$A$}; \\node[right,font=\\small] at (4,0) {$B$};\n`;
    rs.forEach((r, i) => { const y = -i * 1.2; o += `\\draw[wire] (0,${y})--(1.15,${y}); ` + hres(1.6, y, `$R_${i + 1}=${strip(r)}$`).replace(/\n$/, '') + ` \\draw[wire] (2.05,${y})--(3.2,${y}); \\fill (0,${y}) circle (0.05) (3.2,${y}) circle (0.05);\n`; });
    return o + `\\draw[dim] (-0.8,0.7)--(4,0.7) node[midway,above,font=\\small]{$U_{AB}=${strip(p.U)}$};\n`; } });

reg({ id: 'circuit_mixed', name: 'Mạch hỗn hợp: R1 nối tiếp (R2 song song R3)', lessons: ['L11-B23', 'L11-B25'],
  kw: ['mạch hỗn hợp', 'đoạn mạch hỗn hợp', 'r1 nối tiếp', 'r2 song song r3', 'điện trở tương đương của mạch', 'mạch điện gồm'],
  params: { R1: { def: '10 Ω', u: 'Ω' }, R2: { def: '20 Ω', u: 'Ω' }, R3: { def: '30 Ω', u: 'Ω' }, E: { def: '12 V', u: 'V' }, r: { def: '1 Ω', u: 'Ω' } },
  tikz(p) {
    return battery(0, 0.5, true, `$\\mathcal{E}=${strip(p.E)}$`) + `\\node[left,font=\\scriptsize] at (-0.1,-0.35) {$r=${strip(p.r)}$};\n` + wire([0, 1.1], [0, 1.9], [1.55, 1.9]) + hres(2.0, 1.9, '$R_1$') + `\\node[below,font=\\small] at (2.0,1.7) {${lab(p.R1)}};\n` + wire([2.45, 1.9], [3.95, 1.9]) + hres(4.5, 1.9, '$R_2$') + `\\node[below,font=\\small] at (4.5,1.7) {${lab(p.R2)}};\n` + wire([4.95, 1.9], [5.8, 1.9], [5.8, -0.9], [0, -0.9], [0, -0.1]) + wire([3.4, 1.9], [3.4, 0.6], [3.95, 0.6]) + hres(4.5, 0.6, '$R_3$') + `\\node[below,font=\\small] at (4.5,0.4) {${lab(p.R3)}};\n` + wire([4.95, 0.6], [5.8, 0.6]) + `\\fill (3.4,1.9) circle (0.05) (5.8,1.9) circle (0.05) (5.8,0.6) circle (0.05);\n`;
  } });

reg({ id: 'iv_graph', name: 'Đồ thị I – U (định luật Ohm)', lessons: ['L11-B23', 'L11-B22'],
  kw: ['đồ thị i - u', 'đặc tuyến vôn-ampe', 'đường đặc trưng', 'định luật ohm', 'đồ thị cường độ dòng điện', 'điện trở của dây', 'hệ số góc'],
  params: { lines: { def: '0,0;6,3|0,0;6,1.5' }, names: { def: 'R_1;R_2' }, xl: { def: '$U\\,(\\mathrm{V})$' }, yl: { def: '$I\\,(\\mathrm{A})$' } },
  tikz(p) { const ls = String(p.lines).split('|').map(pairs), mx = Math.max(...ls.flat().map(q => q[0])), my = Math.max(...ls.flat().map(q => q[1])), sx = 5.2 / mx, sy = 3.2 / my, nm = list(p.names), col = ['blue!70!black', 'red!70!black', 'green!50!black'];
    let o = `\\draw[ax] (-0.1,0)--(5.9,0) node[right]{${p.xl}}; \\draw[ax] (0,-0.1)--(0,3.8) node[above]{${p.yl}}; \\node[below left,font=\\small] at (0,0) {$O$};\n`;
    ls.forEach((l, i) => { o += `\\draw[thick,${col[i % 3]}] ${l.map(q => P(q[0] * sx, q[1] * sy)).join('--')}; \\node[${col[i % 3]},font=\\small,above left] at ${P(l[l.length - 1][0] * sx, l[l.length - 1][1] * sy)} {$${nm[i] || ''}$};\n`; if (i === 0) { const q = l[l.length - 1]; o += `\\draw[gl] ${P(q[0] * sx, 0)}--${P(q[0] * sx, q[1] * sy)}--${P(0, q[1] * sy)}; \\node[below,font=\\scriptsize] at ${P(q[0] * sx, 0)} {${f2(q[0]).replace('.', '{,}')}}; \\node[left,font=\\scriptsize] at ${P(0, q[1] * sy)} {${f2(q[1]).replace('.', '{,}')}};\n`; } }); return o; } });

reg({ id: 'ui_graph', name: 'Đồ thị U – I của nguồn điện (xác định E, r)', lessons: ['L11-B24', 'L11-B26'],
  kw: ['đồ thị u - i', 'suất điện động', 'điện trở trong', 'đo suất điện động', 'đường thẳng', 'cắt trục', 'hiệu điện thế giữa hai cực của nguồn', 'thực hành'],
  params: { E: { def: '6 V', u: 'V' }, Isc: { def: '3 A', u: 'A' }, dots: { def: '0,6;0.5,5;1,4;1.5,3;2,2.1' } },
  tikz(p) { const E = num(p.E), I0 = num(p.Isc), sx = 5 / I0, sy = 3.2 / E; let o = `\\draw[ax] (-0.1,0)--(5.8,0) node[right]{$I\\,(\\mathrm{A})$}; \\draw[ax] (0,-0.1)--(0,3.8) node[above]{$U\\,(\\mathrm{V})$}; \\node[below left,font=\\small] at (0,0) {$O$};\n\\draw[thick,blue!70!black] (0,${f2(E * sy)})--(${f2(I0 * sx)},0); \\node[left,font=\\small] at (0,${f2(E * sy)}) {$\\mathcal{E}=${strip(p.E)}$}; \\node[below,font=\\small] at (${f2(I0 * sx)},0) {$I_{\\max}=${strip(p.Isc)}$};\n`;
    pairs(p.dots).forEach(q => o += `\\fill[red!70!black] ${P(q[0] * sx, q[1] * sy)} circle (0.06);\n`); return o + `\\node[font=\\scriptsize] at (3.5,2.6) {$U=\\mathcal{E}-rI$};\n`; } });

reg({ id: 'exp_emf', name: 'Mạch thí nghiệm đo suất điện động và điện trở trong của pin', lessons: ['L11-B26'],
  kw: ['đo suất điện động', 'điện trở trong của pin', 'biến trở', 'pin điện hóa', 'ampe kế', 'vôn kế', 'thực hành', 'điện trở bảo vệ'],
  params: {},
  tikz() { return battery(0, 1.2, true, '$\\mathcal{E},r$') + wire([0, 1.8], [0, 2.6], [1.2, 2.6]) + sw(1.7, 2.6, 'K') + wire([2.25, 2.6], [3.0, 2.6]) + meter(3.3, 2.6, 'A') + wire([3.6, 2.6], [4.4, 2.6]) + hres(4.85, 2.6, '$R_b$') + `\\draw[->,thick] (4.2,3.2)--(5.2,2.8);\n` + wire([5.3, 2.6], [6.2, 2.6], [6.2, 0], [0, 0], [0, 0.6]) + wire([0, 2.6], [-1.6, 2.6], [-1.6, 1.5]) + meter(-1.6, 1.2, 'V') + wire([-1.6, 0.9], [-1.6, 0], [0, 0]) + `\\fill (0,2.6) circle (0.05) (0,0) circle (0.05);\n`; } });

};
__defs['l12a'] = function (module, exports, require) {
const { vl, reg, f2, P, rad, num, lab, txt, list, pairs, bool, curve, ground, ceiling, spring, vec, car, block, polyGraph } = require('./core');
const S = Math.sin, C = Math.cos, PI = Math.PI;
const strip = s => lab(s).replace(/\$/g, '');
const wire = (...pts) => `\\draw[thick] ${pts.map(q => P(...q)).join('--')};\n`;
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const dots = (x0, y0, w, h, n, minD = 0.28, size = 0.07, fill = 'blue!60') => { const pts = []; let tries = 0; while (pts.length < n && tries++ < 2000) { const x = x0 + 0.15 + rnd() * (w - 0.3), y = y0 + 0.15 + rnd() * (h - 0.3); if (pts.every(q => Math.hypot(q[0] - x, q[1] - y) > minD)) pts.push([x, y]); } return pts.map(q => `\\fill[${fill}] ${P(...q)} circle (${size});`).join(' ') + '\n'; };

// ===== Chương 1. Vật lí nhiệt =====
reg({ id: 'states_matter', name: 'Mô hình cấu trúc ba thể của chất', lessons: ['L12-B01'],
  kw: ['thể rắn', 'thể lỏng', 'thể khí', 'phân tử', 'sự chuyển thể', 'nóng chảy', 'hóa hơi', 'ngưng tụ', 'đông đặc', 'mô hình phân tử'],
  params: {},
  tikz() { seed = 11; let o = ''; ['Rắn', 'Lỏng', 'Khí'].forEach((t, i) => { const x = i * 2.6; o += `\\draw[thick] ${P(x, 0)} rectangle ${P(x + 2.2, 2.2)}; \\node[below,font=\\small] at ${P(x + 1.1, 0)} {${t}};\n`;
      if (i === 0) for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) o += `\\fill[blue!60] ${P(x + 0.3 + c * 0.4, 0.3 + r * 0.4)} circle (0.08);\n`;
      else if (i === 1) o += dots(x, 0, 2.2, 1.6, 20, 0.34, 0.08) + `\\draw[gl] ${P(x, 1.65)}--${P(x + 2.2, 1.65)};\n`;
      else { o += dots(x, 0, 2.2, 2.2, 7, 0.6, 0.08); } }); o += vec('vv', '(10.4,1.1)', '(10.4,1.1)', '', '').replace(/\\draw.*\n/, ''); return o; } });

reg({ id: 'piston_gas', name: 'Xi lanh – pít-tông (nội năng, nhiệt và công)', lessons: ['L12-B02'],
  kw: ['nội năng', 'định luật i', 'xi lanh', 'pít-tông', 'nhiệt lượng', 'công', 'khí nhận nhiệt', 'khí sinh công', 'biến thiên nội năng', 'nhiệt động lực học'],
  params: { kind: { def: 'heat' }, Q: { def: '100 J', u: 'J' }, A: { def: '40 J', u: 'J' } },
  tikz(p) { seed = 5; let o = `\\draw[thick] (0,0)--(4.2,0) (0,1.8)--(4.2,1.8) (0,0)--(0,1.8); \\fill[blue!10] (0.03,0.03) rectangle (2.9,1.77); \\draw[thick,fill=gray!40] (2.9,0.03) rectangle (3.1,1.77); \\draw[thick] (3.1,0.9)--(4.4,0.9);\n` + dots(0, 0, 2.9, 1.8, 10, 0.5, 0.07);
    if (p.kind === 'compress') o += vec('fv', '(5.2,0.9)', '(4.4,0.9)', `$A=${strip(p.A)}$`, 'above'); else o += vec('fv', '(1.4,-1.0)', '(1.4,-0.1)', `$Q=${strip(p.Q)}$`, 'left') + vec('vv', '(4.4,0.9)', '(5.2,0.9)', `$A=${strip(p.A)}$`, 'above');
    return o; } });

reg({ id: 'thermometer_scales', name: 'Nhiệt kế và các thang nhiệt độ', lessons: ['L12-B03'],
  kw: ['thang nhiệt độ', 'celsius', 'kelvin', 'fahrenheit', 'nhiệt kế', 'nhiệt độ tuyệt đối', 'độ không tuyệt đối', 'nước đá đang tan', 'nước sôi'],
  params: {},
  tikz() { let o = `\\draw[thick,fill=white] (0,0.2) rectangle (0.4,4.2); \\draw[thick,fill=white] (0.2,0) circle (0.3); \\fill[red!70] (0.12,0.2) rectangle (0.28,3.2); \\fill[red!70] (0.2,0) circle (0.24);\n`;
    [[0.6, 0, '$32\\,^\\circ\\mathrm{F}$', '$0\\,^\\circ\\mathrm{C}$', '$273\\,\\mathrm{K}$', 'nước đá tan'], [0.6, 3.6, '$212\\,^\\circ\\mathrm{F}$', '$100\\,^\\circ\\mathrm{C}$', '$373\\,\\mathrm{K}$', 'nước sôi']].forEach(([x, dy, f, c, k, t]) => { const y = 0.7 + dy; o += `\\draw[thick] (0.4,${y})--(0.8,${y}); \\node[right,font=\\small] at (0.9,${y + 0.3}) {${c}}; \\node[right,font=\\small] at (0.9,${y}) {${k}}; \\node[right,font=\\small] at (0.9,${y - 0.3}) {${f}}; \\node[left,font=\\scriptsize] at (-0.15,${y}) {${t}};\n`; });
    return o + `\\node[font=\\small,below] at (0.2,-0.45) {$T=t+273$};\n`; } });

reg({ id: 'heating_curve', name: 'Đồ thị nhiệt độ theo nhiệt lượng (nóng chảy – hóa hơi)', lessons: ['L12-B04', 'L12-B05', 'L12-B06', 'L12-B07'],
  kw: ['đồ thị nhiệt độ', 'nóng chảy', 'hóa hơi', 'nhiệt nóng chảy riêng', 'nhiệt hóa hơi riêng', 'nước đá', 'sự chuyển thể', 'nhiệt độ sôi', 'nhiệt dung riêng', 'cung cấp nhiệt'],
  params: { Tm: { def: '0 °C', u: '°C' }, Tb: { def: '100 °C', u: '°C' }, xl: { def: '$Q$' } },
  tikz(p) { const pts = [[0, 0.4], [1.2, 1.5], [2.6, 1.5], [4.5, 3.2], [5.6, 3.2], [6.6, 3.9]]; let o = `\\draw[ax] (-0.1,0)--(7.4,0) node[right]{${p.xl}}; \\draw[ax] (0,-0.1)--(0,4.5) node[above]{$t\\,(^\\circ\\mathrm{C})$}; \\node[below left,font=\\small] at (0,0) {$O$};\n\\draw[thick,blue!70!black] ${pts.map(q => P(...q)).join('--')};\n\\draw[gl] (0,1.5)--(1.2,1.5); \\draw[gl] (0,3.2)--(4.5,3.2); \\node[left,font=\\small] at (0,1.5) {${lab(p.Tm)}}; \\node[left,font=\\small] at (0,3.2) {${lab(p.Tb)}};\n`;
    [['rắn', 0.15, 0.95], ['rắn + lỏng', 1.9, 1.85], ['lỏng', 3.9, 1.9], ['lỏng + hơi', 5.05, 3.6], ['hơi', 6.3, 3.2]].forEach(([t, x, y]) => o += `\\node[font=\\scriptsize] at ${P(x, y)} {${t}};\n`); return o; } });

reg({ id: 'calorimeter_setup', name: 'Thí nghiệm đo nhiệt dung riêng (nhiệt lượng kế, dây điện trở)', lessons: ['L12-B04', 'L12-B05', 'L12-B06'],
  kw: ['nhiệt lượng kế', 'nhiệt kế', 'dây điện trở', 'oát kế', 'đồng hồ bấm giây', 'đo nhiệt dung riêng', 'khuấy', 'thực hành', 'biến thế nguồn', 'khối lượng nước'],
  params: {},
  tikz() { return `\\draw[thick,fill=blue!12] (0,0) rectangle (2.6,2.4); \\fill[white] (0,2.4) rectangle (2.6,2.6); \\draw[thick] (-0.2,2.6)--(0,2.6)--(0,0)--(2.6,0)--(2.6,2.6)--(2.8,2.6); \\draw[thick,fill=white,opacity=0.5] (-0.05,1.9) rectangle (2.65,2.5);\n\\draw[thick] (0.5,3.6)--(0.5,0.5); \\draw[thick,fill=red!60] (0.43,0.5) rectangle (0.57,1.2); \\node[font=\\scriptsize,left] at (0.5,3.6) {nhiệt kế};\n\\draw[thick] (1.4,3.5)--(1.4,0.4) (1.15,0.4)--(1.65,0.4); \\node[font=\\scriptsize,above] at (1.4,3.5) {que khuấy};\n\\draw[thick,orange!80!black,decoration={zigzag,segment length=2mm,amplitude=1mm},decorate] (1.8,0.45)--(2.4,0.45); \\draw[thick] (2.4,0.45)--(2.4,2.9)--(3.6,2.9); \\draw[thick] (1.8,0.45)--(1.8,2.8)--(1.9,2.8)--(1.9,3.1)--(3.6,3.1);\n\\node[box,minimum width=1.5cm,minimum height=1.0cm,font=\\scriptsize] at (4.4,3.0) {nguồn\\\\+ oát kế};\n\\node[font=\\scriptsize,below] at (1.3,-0.1) {nhiệt lượng kế};\n`; } });

// ===== Chương 2. Khí lí tưởng =====
reg({ id: 'gas_molecules', name: 'Mô hình động học phân tử chất khí', lessons: ['L12-B08', 'L12-B12'],
  kw: ['phân tử khí', 'mô hình động học phân tử', 'chuyển động hỗn loạn', 'va chạm với thành bình', 'bình chứa khí', 'chuyển động nhiệt', 'số phân tử', 'khí lí tưởng'],
  params: {},
  tikz() { seed = 21; let o = `\\draw[thick] (0,0) rectangle (4.2,3); `; const pts = []; for (let i = 0; i < 11; i++) pts.push([0.4 + rnd() * 3.4, 0.4 + rnd() * 2.2, rnd() * 2 * PI]);
    pts.forEach(q => o += `\\fill[blue!60] ${P(q[0], q[1])} circle (0.09); \\draw[->,thin,red!70!black] ${P(q[0], q[1])}--${P(q[0] + 0.45 * C(q[2]), q[1] + 0.45 * S(q[2]))};\n`); return o; } });

reg({ id: 'gas_wall', name: 'Phân tử khí va chạm vào thành bình', lessons: ['L12-B12', 'L12-B08'],
  kw: ['va chạm đàn hồi với thành bình', 'áp suất khí', 'động lượng của phân tử', 'diện tích thành', 'vận tốc phân tử', 'thành bình', 'một phân tử'],
  params: { v: { def: '500 m/s', u: 'm/s' } },
  tikz(p) { return `\\draw[thick] (4,-1.2)--(4,1.6); \\fill[grd] (4,-1.2) rectangle (4.25,1.6); \\node[ball,minimum size=3.5mm,fill=blue!30] at (1.6,0.8) {}; \\draw[gl] (1.6,0.8)--(4,0.8)--(1.6,0.8);\n` + vec('vv', '(1.6,0.8)', '(3.2,-0.0)', '$\\vec v$', 'above').replace('(3.2,-0.0)', '(3.15,0.0)') + `\\draw[gl] (3.15,0)--(4,0)--(4,0); \\fill (4,0) circle (0.05);\n` + vec('fv', '(4,0)', '(2.4,-0.9)', "$\\vec v'$", 'below') + `\\draw[gl] (4,0)--(2.8,0); \\node[font=\\scriptsize] at (2.6,0.45) {${lab(p.v)}};\n`; } });

reg({ id: 'gas_graph', name: 'Đồ thị trạng thái khí lí tưởng (đẳng nhiệt, đẳng áp, đẳng tích, chu trình)', lessons: ['L12-B09', 'L12-B10', 'L12-B11', 'L12-B13'],
  kw: ['đẳng nhiệt', 'đẳng áp', 'đẳng tích', 'đồ thị p - v', 'đồ thị v - t', 'đồ thị p - t', 'chu trình', 'định luật boyle', 'định luật charles', 'quá trình biến đổi trạng thái', 'trạng thái 1', 'trạng thái 2'],
  params: { kind: { def: 'isotherm_pV' }, states: { def: '1;2;3' } },
  tikz(p) { const k = p.kind; let o = ''; const ax = (xl, yl) => `\\draw[ax] (-0.1,0)--(5.8,0) node[right]{${xl}}; \\draw[ax] (0,-0.1)--(0,4.0) node[above]{${yl}}; \\node[below left,font=\\small] at (0,0) {$O$};\n`;
    const pt = (x, y, n, pos = 'above right') => `\\fill ${P(x, y)} circle (0.06); \\node[${pos},font=\\small] at ${P(x, y)} {${n}}; `;
    if (k === 'isotherm_pV') { o += ax('$V$', '$p$') + [[1.0, 'blue!70!black', 'T_1'], [1.9, 'red!70!black', 'T_2']].map(([c, col, n]) => `\\draw[thick,${col}] ${curve(v => [v, c * 3.0 / v], 0.85, 5.3, 60).replace(/\([^)]*\)/, m => m)}; \\node[${col},font=\\small] at (5.0,${f2(c * 3.0 / 5.0 + 0.35)}) {$${n}$};`).join('\n') + '\n' + '\\node[font=\\scriptsize] at (3.5,3.6) {$T_2>T_1$};\n'; }
    else if (k === 'isobar_VT') o += ax('$T\\,(\\mathrm{K})$', '$V$') + `\\draw[thick,blue!70!black] (0,0)--(5.2,3.6); \\draw[gl,dashed] (0,0)--(0,0);\n`;
    else if (k === 'isochore_pT') o += ax('$T\\,(\\mathrm{K})$', '$p$') + `\\draw[thick,blue!70!black] (0,0)--(5.2,3.6);\n`;
    else if (k === 'isobar_Vt') o += ax('$t\\,(^\\circ\\mathrm{C})$', '$V$') + `\\draw[thick,blue!70!black] (-1.2,0)--(5.2,3.6); \\node[below,font=\\small] at (-1.2,0) {$-273$};\n`.replace('\\draw[ax] (-0.1,0)', '\\draw[ax] (-0.1,0)');
    else if (k === 'p_invV') o += ax('$1/V$', '$p$') + `\\draw[thick,blue!70!black] (0,0)--(5.0,3.5);\n`;
    else { const st = list(p.states); const A = [1.2, 3.2], B = [4.4, 3.2], Cc = [1.2, 1.0]; o += ax('$V$', '$p$') + `\\draw[thick,blue!70!black,decoration={markings,mark=at position 0.55 with {\\arrow{Stealth}}},postaction={decorate}] ${P(...A)}--${P(...B)}; \\draw[thick,blue!70!black,decoration={markings,mark=at position 0.55 with {\\arrow{Stealth}}},postaction={decorate}] ${P(...B)}--${P(...Cc)}; \\draw[thick,blue!70!black,decoration={markings,mark=at position 0.55 with {\\arrow{Stealth}}},postaction={decorate}] ${P(...Cc)}--${P(...A)};\n` + pt(...A, st[0], 'above left') + pt(...B, st[1], 'above right') + pt(...Cc, st[2], 'below left') + `\\draw[gl] ${P(...A)}--${P(0, A[1])} ${P(...Cc)}--${P(0, Cc[1])} ${P(...A)}--${P(A[0], 0)} ${P(...B)}--${P(B[0], 0)};\n`; }
    return o; } });

// ===== Chương 3. Từ trường =====
reg({ id: 'magnetic_field_lines', name: 'Đường sức từ (nam châm, dòng điện thẳng, vòng dây, ống dây)', lessons: ['L12-B14', 'L12-B20'],
  kw: ['đường sức từ', 'từ trường', 'nam châm', 'cực bắc', 'cực nam', 'dòng điện thẳng', 'ống dây', 'quy tắc nắm tay phải', 'cảm ứng từ', 'kim nam châm'],
  params: { kind: { def: 'bar_magnet' } },
  tikz(p) { const k = p.kind; let o = ''; const mk = 'decoration={markings,mark=at position 0.5 with {\\arrow{Stealth}}},postaction={decorate}';
    if (k === 'straight_wire') { o += `\\fill[gray!60] (0,0) circle (0.2); \\fill[white] (0,0) circle (0.07); \\node[font=\\scriptsize,below] at (0,-0.3) {$I$ hướng ra};\n`; [0.9, 1.5, 2.1].forEach(r => o += `\\draw[thick,blue!70!black,${mk}] (${r},0) arc (0:360:${r});\n`.replace('arc (0:360:', 'arc (0:359:')); return o; }
    if (k === 'solenoid') { o += `\\draw[thick,fill=white] (0,-0.7) rectangle (3.6,0.7);\n` + [0.3, 0.8, 1.3, 1.8, 2.3, 2.8, 3.3].map(x => `\\draw[thick,green!40!black] ${P(x, -0.7)}--${P(x + 0.25, 0.7)};`).join('\n') + `\n\\draw[thick,blue!70!black,${mk}] (3.6,0) ..controls (5,0) and (5,1.9) .. (1.8,1.9) ..controls (-1.4,1.9) and (-1.4,0) .. (0,0);\n\\draw[thick,blue!70!black,${mk}] (3.6,0.3) ..controls (4.5,0.3) and (4.5,1.2) .. (1.8,1.2) ..controls (-0.9,1.2) and (-0.9,0.3) .. (0,0.3);\n\\draw[thick,blue!70!black] (0.3,0)--(3.3,0); \\node[font=\\small] at (0.2,-1.0) {$N$ ở phía bên phải};\n`; return o; }
    if (k === 'loop') { o += `\\draw[thick,green!40!black] (0,0) ellipse (0.5 and 1.6); \\draw[thick,blue!70!black,${mk}] (-3,0)--(3,0);\n\\draw[thick,blue!70!black,${mk}] (-2.6,0.8) .. controls (-0.3,0.9) and (0.3,0.9) .. (2.6,0.8); \\draw[thick,blue!70!black,${mk}] (-2.6,-0.8) .. controls (-0.3,-0.9) and (0.3,-0.9) .. (2.6,-0.8);\n` + vec('fv', '(0.5,0)', '(0.5,0.6)', '$I$', 'right'); return o; }
    o += `\\draw[thick,fill=red!30] (-1,-0.35) rectangle (0,0.35); \\draw[thick,fill=blue!25] (0,-0.35) rectangle (1,0.35); \\node at (-0.5,0) {$N$}; \\node at (0.5,0) {$S$};\n`;
    [1, 2, 3].forEach(k => { for (const sg of [1, -1]) o += `\\draw[thick,blue!70!black,${mk}] (-1,${0.2 * sg}) .. controls (${-1 - 0.9 * k},${0.9 * k * sg}) and (${1 + 0.9 * k},${0.9 * k * sg}) .. (1,${0.2 * sg});\n`; });
    return o + `\\draw[thick,blue!70!black,${mk}] (0.9,-0.27)--(-0.9,-0.27);\n`; } });

reg({ id: 'force_on_wire', name: 'Lực từ tác dụng lên đoạn dây mang dòng điện', lessons: ['L12-B15'],
  kw: ['lực từ', 'dây dẫn mang dòng điện', 'từ trường đều', 'quy tắc bàn tay trái', 'cảm ứng từ', 'đoạn dây', 'dòng điện chạy qua', 'chiều dài đoạn dây', 'vuông góc với các đường sức'],
  params: { B: { def: '0,5 T', u: 'T' }, I: { def: '2 A', u: 'A' }, L: { def: '20 cm', u: 'cm' }, B_dir: { def: 'in' } },
  tikz(p) { const inn = p.B_dir !== 'out'; let o = `\\draw[thick,fill=yellow!10,dashed] (-0.4,-1.7) rectangle (5.6,2.1);\n`; for (const x of [0.4, 1.7, 3.0, 4.3, 5.2]) for (const y of [0.7, 1.6]) o += inn ? `\\node[font=\\small,blue!70!black] at (${x},${y}) {$\\times$};\n` : `\\fill[blue!70!black] (${x},${y}) circle (0.05); \\draw[blue!70!black] (${x},${y}) circle (0.12);\n`;
    o += `\\draw[very thick] (0.8,-0.2)--(4.4,-0.2); \\node[left,font=\\small] at (0.8,-0.2) {$M$}; \\node[right,font=\\small] at (4.4,-0.2) {$N$};\n` + vec('vv', '(1.5,-0.2)', '(2.9,-0.2)', `$I=${strip(p.I)}$`, 'below') + vec('fv', '(2.6,-0.2)', inn ? '(2.6,1.0)' : '(2.6,-1.4)', `$\\vec F$`, 'right') + `\\node[font=\\small,blue!70!black] at (1.2,1.95) {$\\vec B$, $B=${strip(p.B)}$}; \\draw[dim] (0.8,-0.95)--(4.4,-0.95) node[midway,below,font=\\small]{$\\ell=${strip(p.L)}$};\n`; return o; } });

reg({ id: 'rail_rod', name: 'Thanh kim loại trượt trên hai ray trong từ trường (cảm ứng điện từ)', lessons: ['L12-B15', 'L12-B16', 'L12-B20'],
  kw: ['thanh kim loại', 'thanh trượt', 'hai thanh ray', 'ray', 'suất điện động cảm ứng', 'chuyển động trong từ trường', 'điện trở r', 'cảm ứng từ b', 'thanh mn', 'tốc độ v'],
  params: { B: { def: '0,2 T', u: 'T' }, L: { def: '50 cm', u: 'cm' }, v: { def: '4 m/s', u: 'm/s' }, R: { def: '2 Ω', u: 'Ω' } },
  tikz(p) { let o = `\\fill[yellow!10] (0,-0.2) rectangle (5.2,2.8);\n`; for (const x of [0.9, 2.1, 3.3, 4.5]) for (const y of [0.3, 1.3, 2.3]) o += `\\node[font=\\small,blue!70!black] at (${x},${y}) {$\\times$};\n`;
    o += `\\draw[very thick] (0,0)--(5.2,0) (0,2.6)--(5.2,2.6); \\draw[very thick] (0,0)--(0,0.5) (0,2.1)--(0,2.6); ` + `\\draw[thick,fill=white] (-0.2,0.5) rectangle (0.2,2.1); \\node[font=\\small] at (-0.8,1.3) {${lab(p.R)}};\n\\draw[very thick,red!70!black] (3.0,-0.2)--(3.0,2.8); \\node[below,font=\\small] at (3.0,-0.2) {$M$}; \\node[above,font=\\small] at (3.0,2.8) {$N$};\n` + vec('vv', '(3.0,1.3)', '(4.4,1.3)', `$\\vec v$, ${lab(p.v)}`, 'above') + `\\node[blue!70!black,font=\\small] at (4.8,3.1) {$\\vec B$ ($B=${strip(p.B)}$)}; \\draw[dim] (5.5,0)--(5.5,2.6) node[midway,right,font=\\small]{$\\ell=${strip(p.L)}$};\n`; return o; } });

reg({ id: 'induction', name: 'Nam châm chuyển động đến gần / ra xa cuộn dây (cảm ứng điện từ)', lessons: ['L12-B16', 'L12-B18'],
  kw: ['cảm ứng điện từ', 'nam châm', 'cuộn dây', 'điện kế', 'dòng điện cảm ứng', 'từ thông biến thiên', 'định luật lenz', 'đưa nam châm', 'kim điện kế lệch'],
  params: { dir: { def: 'in' } },
  tikz(p) { const inn = p.dir !== 'out'; return `\\draw[thick,fill=red!30] (0,0) rectangle (0.9,0.6); \\draw[thick,fill=blue!25] (0.9,0) rectangle (1.8,0.6); \\node at (0.45,0.3) {$N$}; \\node at (1.35,0.3) {$S$};\n` + vec('vv', inn ? '(0.9,0.95)' : '(2.0,0.95)', inn ? '(2.1,0.95)' : '(0.8,0.95)', '$\\vec v$', 'above') + `\\draw[decorate,decoration={coil,aspect=0.6,segment length=2.6mm,amplitude=4.5mm,pre length=1mm,post length=1mm}] (3.0,0.3)--(5.4,0.3); \\draw[wire] (3.0,0.3)--(3.0,1.7)--(3.72,1.7); \\draw[wire] (4.48,1.7)--(5.4,1.7)--(5.4,0.3); \\draw[thick,fill=white] (4.1,1.7) circle (0.38); \\node at (4.1,1.7) {$G$};\n`; } });

reg({ id: 'flux_loop', name: 'Từ thông qua khung dây (vectơ pháp tuyến, góc α)', lessons: ['L12-B16'],
  kw: ['từ thông', 'khung dây', 'vectơ pháp tuyến', 'diện tích s', 'góc hợp bởi', 'cảm ứng từ', 'mặt phẳng khung', 'quay khung', 'cos α'],
  params: { B: { def: '0,1 T', u: 'T' }, S: { def: '20 cm^2', u: 'cm2' }, angle: { def: '60', u: 'deg' } },
  tikz(p) { const al = num(p.angle); let o = ''; for (const y of [-1.6, -0.5, 0.6, 1.7]) o += `\\draw[thick,blue!70!black,->] (-2.2,${y})--(3.6,${y});\n`; o += `\\node[blue!70!black,font=\\small] at (3.9,1.7) {$\\vec B$};\n`;
    const ux = -S(rad(al)), uy = C(rad(al));
    o += `\\draw[very thick] ${P(-1.5 * ux, -1.5 * uy)}--${P(1.5 * ux, 1.5 * uy)}; \\fill (0,0) circle (0.05); \\node[font=\\small,left] at ${P(1.55 * ux, 1.55 * uy)} {khung ($S=${strip(p.S)}$)};\n` + vec('fv', '(0,0)', P(1.6 * C(rad(al)), 1.6 * S(rad(al))), '$\\vec n$', 'right') + `\\draw[gl] (0,0)--(2,0); \\draw (0.8,0) arc (0:${al}:0.8); \\node[font=\\scriptsize] at ${P(1.05 * C(rad(al / 2)), 1.05 * S(rad(al / 2)))} {$\\alpha$};\n`; return o; } });

reg({ id: 'ac_waveform', name: 'Đồ thị suất điện động / dòng điện xoay chiều', lessons: ['L12-B17', 'L12-B16'],
  kw: ['dòng điện xoay chiều', 'suất điện động xoay chiều', 'đồ thị e - t', 'giá trị cực đại', 'chu kì', 'tần số', 'điện áp xoay chiều', 'hình sin', 'giá trị hiệu dụng'],
  params: { E0: { def: '220 V', u: 'V' }, T: { def: '0,02 s', u: 's' }, func: { def: 'e' } },
  tikz(p) { const f = p.func, lbl = f === 'i' ? '$i$' : f === 'u' ? '$u$' : '$e$', top = f === 'i' ? 'I_0' : f === 'u' ? 'U_0' : 'E_0'; return `\\draw[ax] (-0.1,0)--(6.8,0) node[right]{$t$}; \\draw[ax] (0,-1.9)--(0,2.1) node[above]{${lbl}}; \\node[below left,font=\\small] at (0,0) {$O$};\n\\draw[thick,blue!70!black] ${curve(t => [t, 1.5 * S(2 * PI * t / 3)], 0, 6.4, 120)};\n\\draw[gl] (0,1.5)--(6.4,1.5); \\draw[gl] (0,-1.5)--(6.4,-1.5); \\node[left,font=\\small] at (0,1.5) {$${top}=${strip(p.E0)}$}; \\node[left,font=\\small] at (0,-1.5) {$-${top}$}; \\draw[dim] (0,-1.75)--(3,-1.75) node[midway,below,font=\\small]{$T=${strip(p.T)}$};\n`; } });

reg({ id: 'generator', name: 'Máy phát điện xoay chiều (khung dây quay trong từ trường)', lessons: ['L12-B17'],
  kw: ['máy phát điện xoay chiều', 'khung dây quay', 'cực từ', 'vành khuyên', 'chổi quét', 'rôto', 'stato', 'tốc độ quay', 'nam châm'],
  params: {},
  tikz() { return `\\draw[thick,fill=red!30] (-3.2,-1.2) rectangle (-1.8,1.2); \\node at (-2.5,0) {$N$}; \\draw[thick,fill=blue!25] (1.8,-1.2) rectangle (3.2,1.2); \\node at (2.5,0) {$S$};\n\\foreach \\y in {-0.8,0,0.8} \\draw[thick,blue!70!black,->] (-1.8,\\y)--(1.8,\\y);\n\\draw[thick,fill=yellow!20] (-1.0,-0.6) -- (1.0,-0.6) -- (1.0,0.6) -- (-1.0,0.6) -- cycle; \\draw[ax] (0,-1.5)--(0,1.5); \\draw[->,thick,red!70!black] (0.0,1.3) arc (90:30:0.4); \\node[font=\\scriptsize,right] at (0.45,1.35) {$\\omega$};\n\\draw[thick] (0.0,-0.6)--(0,-1.0); \\draw[thick] (-0.4,-1.0)--(-0.4,-1.1) (0.4,-1.0)--(0.4,-1.1); \\draw[thick,fill=gray!40] (-0.5,-1.4) rectangle (-0.3,-1.0) (0.3,-1.4) rectangle (0.5,-1.0);\n\\draw[wire] (-0.4,-1.4)--(-0.4,-2.0)--(1.5,-2.0); \\draw[wire] (0.4,-1.4)--(0.4,-2.4)--(1.5,-2.4); \\draw[thick,fill=white] (1.9,-2.2) circle (0.35); \\draw[thick] (1.65,-1.95)--(2.15,-2.45) (1.65,-2.45)--(2.15,-1.95); \\draw[wire] (1.5,-2.0)--(1.7,-2.0)--(1.7,-2.05); \\draw[wire] (1.5,-2.4)--(1.7,-2.4)--(1.7,-2.35);\n`; } });

reg({ id: 'transformer', name: 'Máy biến áp', lessons: ['L12-B18'],
  kw: ['máy biến áp', 'cuộn sơ cấp', 'cuộn thứ cấp', 'lõi sắt', 'số vòng dây', 'hiệu điện thế sơ cấp', 'hiệu suất của máy biến áp', 'tăng áp', 'hạ áp'],
  params: { N1: { def: '1000' }, N2: { def: '200' }, U1: { def: '220 V', u: 'V' } },
  tikz(p) { let o = `\\draw[thick,fill=gray!25] (0,0) rectangle (4.2,3.4); \\draw[thick,fill=white] (1.2,0.8) rectangle (3.0,2.6);\n`;
    [0.45, 0.85, 1.25, 1.65, 2.05, 2.45, 2.85].forEach(y => o += `\\draw[thick,green!40!black] (-0.3,${y})--(0.4,${y + 0.18}); \\draw[thick,green!40!black] (3.8,${y})--(4.5,${y + 0.18});\n`);
    o += `\\node[above,font=\\small] at (0,3.5) {$N_1=${p.N1}$}; \\node[above,font=\\small] at (4.2,3.5) {$N_2=${p.N2}$};\n` + wire([-0.3, 0.45], [-1.3, 0.45], [-1.3, 0.9]) + wire([-0.3, 3.0], [-1.3, 3.0], [-1.3, 2.5]) + `\\draw[thick,fill=white] (-1.3,1.7) circle (0.4); \\draw[thick] ${curve(x => [-1.3 + x, 0.15 * S(2 * PI * (x + 0.25) / 0.5)], -0.25, 0.25, 12)}; \\node[font=\\scriptsize,below] at (-1.3,1.2) {${lab(p.U1)}};\n` + wire([4.5, 0.45], [5.7, 0.45], [5.7, 0.9]) + wire([4.5, 3.0], [5.7, 3.0], [5.7, 2.5]) + `\\draw[thick,fill=white] (5.7,1.7) rectangle (6.1,0.9) ; \\node[font=\\small] at (5.9,1.3) {};\n`; return o.replace(/\\draw\[thick,fill=white\] \(5\.7,1\.7\) rectangle \(6\.1,0\.9\) ;[^\n]*\n/, `\\draw[thick,fill=white] (5.5,1.3) rectangle (5.9,2.1); \\node[right,font=\\small] at (5.95,1.7) {$R$};\n`); } });

reg({ id: 'power_transmission', name: 'Sơ đồ truyền tải điện năng đi xa', lessons: ['L12-B18'],
  kw: ['truyền tải điện', 'hao phí', 'đường dây', 'máy tăng áp', 'máy hạ áp', 'nhà máy điện', 'điện trở đường dây', 'công suất hao phí'],
  params: {},
  tikz() { const b = (i, t) => `\\node[box,minimum width=1.7cm,minimum height=1cm,text width=1.5cm] (b${i}) at (${i * 2.6},0) {${t}};\n`; return b(0, 'Nhà máy điện') + b(1, 'Máy tăng áp') + b(2, 'Đường dây $R$') + b(3, 'Máy hạ áp') + b(4, 'Nơi tiêu thụ') + [0, 1, 2, 3].map(i => `\\draw[ax] (b${i})--(b${i + 1});`).join(' ') + '\n'; } });

// ===== Chương 4. Vật lí hạt nhân =====
reg({ id: 'nuclear_model', name: 'Mô hình hạt nhân / nguyên tử', lessons: ['L12-B21'],
  kw: ['hạt nhân', 'proton', 'neutron', 'nucleon', 'số khối', 'số hiệu nguyên tử', 'nguyên tử', 'electron', 'mô hình hành tinh', 'đồng vị'],
  params: { Z: { def: '2' }, N: { def: '2' }, atom: { def: false }, X: { def: 'He' } },
  tikz(p) { seed = 3; const Z = parseInt(p.Z) || 2, Nn = parseInt(p.N) || 2, A = Z + Nn; let o = ''; const items = [...Array(Z).fill('p'), ...Array(Nn).fill('n')].sort(() => rnd() - 0.5);
    items.forEach((t, i) => { const a = 2.4 * i, r = 0.17 * Math.sqrt(i + 0.5) * 1.5; o += `\\draw[thick,fill=${t === 'p' ? 'red!45' : 'gray!35'}] ${P(r * C(a), r * S(a))} circle (0.17);\n`; });
    if (bool(p.atom)) { o += `\\draw[gl] (0,0) ellipse (1.8 and 0.9); \\draw[gl,rotate=60] (0,0) ellipse (1.8 and 0.9);\n`; for (let i = 0; i < Z; i++) { const a = 2 * PI * i / Z; o += `\\fill[blue!70!black] ${P(1.8 * C(a), 0.9 * S(a))} circle (0.07);\n`; } }
    return o + `\\node[font=\\small] at (${bool(p.atom) ? 3.4 : 1.8},0.4) {$^{${A}}_{${Z}}\\mathrm{${p.X}}$}; \\fill[red!45] (${bool(p.atom) ? 2.7 : 1.1},-0.4) circle (0.1); \\node[right,font=\\scriptsize] at (${bool(p.atom) ? 2.8 : 1.2},-0.4) {proton}; \\fill[gray!35] (${bool(p.atom) ? 2.7 : 1.1},-0.8) circle (0.1); \\node[right,font=\\scriptsize] at (${bool(p.atom) ? 2.8 : 1.2},-0.8) {neutron};\n`; } });

reg({ id: 'nuclear_reaction', name: 'Sơ đồ phản ứng hạt nhân', lessons: ['L12-B22', 'L12-B24'],
  kw: ['phản ứng hạt nhân', 'phản ứng phân hạch', 'phản ứng nhiệt hạch', 'bảo toàn số khối', 'bảo toàn điện tích', 'năng lượng tỏa ra', 'hạt nhân con', 'hạt tới', 'hạt bắn phá'],
  params: { left: { def: '$^{235}_{92}\\mathrm{U}$;$^{1}_{0}\\mathrm{n}$' }, right: { def: '$^{141}_{56}\\mathrm{Ba}$;$^{92}_{36}\\mathrm{Kr}$;$3\\,^{1}_{0}\\mathrm{n}$' } },
  tikz(p) { const L = list(p.left), R = list(p.right); let o = ''; L.forEach((t, i) => o += `\\node[box,minimum width=1.5cm] (l${i}) at (0,${-i * 1.1}) {${t}};\n`); R.forEach((t, i) => o += `\\node[box,minimum width=1.5cm] (r${i}) at (5,${-i * 1.1}) {${t}};\n`);
    return o + `\\node (m) at (2.5,${-(Math.max(L.length, R.length) - 1) * 0.55}) {}; \\draw[ax,very thick] (1.2,${-(L.length - 1) * 0.55})--(3.8,${-(R.length - 1) * 0.55}) node[midway,above,font=\\small]{phản ứng};\n\\node[font=\\small,above=2pt] at (0,0.4) {trước}; \\node[font=\\small,above=2pt] at (5,0.4) {sau};\n`; } });

reg({ id: 'binding_energy_curve', name: 'Đồ thị năng lượng liên kết riêng theo số khối', lessons: ['L12-B22'],
  kw: ['năng lượng liên kết riêng', 'đồ thị năng lượng liên kết', 'số khối a', 'bền vững', 'sắt', 'mev/nucleon', 'năng lượng liên kết', 'độ hụt khối'],
  params: {},
  tikz() { const data = [[2, 1.1], [4, 7.07], [12, 7.68], [16, 7.98], [28, 8.45], [56, 8.79], [100, 8.6], [150, 8.2], [200, 7.9], [238, 7.57]]; const X = a => a / 240 * 6, Y = w => w / 9.5 * 3.4;
    let o = `\\draw[ax] (-0.1,0)--(6.5,0) node[right]{$A$}; \\draw[ax] (0,-0.1)--(0,3.9) node[above]{$\\varepsilon\\,(\\mathrm{MeV/nucleon})$}; \\node[below left,font=\\small] at (0,0) {$O$};\n\\draw[thick,blue!70!black] ${curve(t => { const k = Math.min(data.length - 2, Math.max(0, data.findIndex((d, i) => d[0] <= t && (data[i + 1] || [1e9])[0] >= t))); const [a, b] = [data[k], data[k + 1]], f = (t - a[0]) / (b[0] - a[0]); return [X(t), Y(a[1] + f * (b[1] - a[1]))]; }, 2, 238, 120)};\n`;
    [[4, 'He'], [12, 'C'], [56, 'Fe'], [238, 'U']].forEach(([a, n]) => { const w = data.find(d => d[0] === a)[1]; o += `\\fill ${P(X(a), Y(w))} circle (0.05); \\node[above,font=\\scriptsize] at ${P(X(a), Y(w) + 0.05)} {$^{${a}}\\mathrm{${n}}$};\n`; });
    return o + `\\draw[gl] (0,${f2(Y(8.79))})--(${f2(X(56))},${f2(Y(8.79))}); \\node[left,font=\\scriptsize] at (0,${f2(Y(8.79))}) {8,8};\n`; } });

reg({ id: 'decay_graph', name: 'Đồ thị phóng xạ N – t (chu kì bán rã)', lessons: ['L12-B23', 'L12-B25'],
  kw: ['phóng xạ', 'chu kì bán rã', 'đồ thị n - t', 'số hạt nhân còn lại', 'độ phóng xạ', 'định luật phóng xạ', 'số hạt nhân ban đầu', 'khối lượng chất phóng xạ'],
  params: { T: { def: '5 ngày' }, N0: { def: '$N_0$' } },
  tikz(p) { let o = `\\draw[ax] (-0.1,0)--(6.6,0) node[right]{$t$}; \\draw[ax] (0,-0.1)--(0,3.9) node[above]{$N$}; \\node[below left,font=\\small] at (0,0) {$O$};\n\\draw[thick,blue!70!black] ${curve(t => [t, 3.4 * Math.pow(0.5, t / 1.6)], 0, 6.2, 80)};\n`;
    [[0, '$N_0$'], [1, '$N_0/2$'], [2, '$N_0/4$'], [3, '$N_0/8$']].forEach(([k, n]) => { const x = 1.6 * k, y = 3.4 * Math.pow(0.5, k); o += `\\draw[gl] ${P(0, y)}--${P(x, y)}${k ? `--${P(x, 0)}` : ''}; \\node[left,font=\\scriptsize] at ${P(0, y)} {${n}};` + (k ? `\\node[below,font=\\scriptsize] at ${P(x, 0)} {$${k === 1 ? '' : k}T$};` : '') + '\n'; }); return o; } });

reg({ id: 'reactor_diagram', name: 'Sơ đồ lò phản ứng hạt nhân (nhà máy điện hạt nhân)', lessons: ['L12-B24'],
  kw: ['lò phản ứng', 'nhà máy điện hạt nhân', 'thanh nhiên liệu', 'thanh điều khiển', 'chất làm chậm', 'bình sinh hơi', 'tuabin', 'neutron chậm', 'chất tải nhiệt'],
  params: {},
  tikz() { const b = (x, y, w, h, t, f = 'white') => `\\node[box,fill=${f},minimum width=${w}cm,minimum height=${h}cm,text width=${w - 0.2}cm] at (${x},${y}) {${t}};\n`; return b(0, 0, 2.2, 1.8, 'Lò phản ứng\\\\(nhiên liệu, thanh điều khiển)', 'orange!20') + b(3.4, 0.5, 1.9, 1.2, 'Bình sinh hơi', 'blue!10') + b(6.2, 0.5, 1.5, 1.0, 'Tuabin', 'gray!15') + b(8.4, 0.5, 1.7, 1.0, 'Máy phát điện', 'yellow!15') + `\\draw[ax] (1.1,0.5)--(2.45,0.5); \\draw[ax] (2.45,-0.2)--(1.1,-0.2); \\draw[ax] (4.35,0.5)--(5.45,0.5); \\draw[ax] (6.95,0.5)--(7.55,0.5);\n\\node[font=\\scriptsize] at (1.8,0.85) {nước nóng}; \\node[font=\\scriptsize] at (4.9,0.85) {hơi}; \\node[font=\\scriptsize,below] at (3.4,-0.4) {nước lạnh quay lại};\n`; } });

reg({ id: 'chain_reaction', name: 'Phản ứng dây chuyền', lessons: ['L12-B22', 'L12-B24'],
  kw: ['phản ứng dây chuyền', 'phân hạch', 'urani', 'neutron', 'hệ số nhân neutron', 'khối lượng tới hạn', 'vỡ thành hai mảnh'],
  params: {},
  tikz() { let o = ''; const nuc = (x, y) => `\\draw[thick,fill=orange!35] ${P(x, y)} circle (0.28);`; const arr = (a, b) => `\\draw[->,thick,blue!70!black] ${P(...a)}--${P(...b)};`;
    o += `\\node[ball,minimum size=2.5mm,fill=blue!40] at (-0.6,1.6) {}; ${arr([-0.4, 1.55], [0.7, 1.25])}\n${nuc(1.0, 1.15)} ${arr([1.3, 1.25], [2.3, 2.3])} ${arr([1.3, 1.1], [2.3, 1.1])} ${arr([1.3, 0.95], [2.3, -0.1])}\n`;
    [[2.6, 2.5], [2.6, 1.1], [2.6, -0.3]].forEach(([x, y]) => { o += nuc(x, y) + '\n'; for (const dy of [0.9, 0, -0.9]) o += arr([x + 0.3, y + dy * 0.2], [x + 1.2, y + dy]) + '\n'; }); return o + `\\node[font=\\scriptsize] at (-0.6,2.0) {neutron}; \\node[font=\\scriptsize] at (1.0,0.55) {$^{235}\\mathrm{U}$};\n`; } });

};
__defs['extra'] = function (module, exports, require) {
// Bổ sung dạng hình để mỗi bài có nhiều lựa chọn
const { vl, reg, REG, f2, P, rad, num, lab, txt, list, pairs, bool, curve, ground, ceiling, spring, vec, car, block, polyGraph } = require('./core');
const S = Math.sin, C = Math.cos, PI = Math.PI;
const strip = s => lab(s).replace(/\$/g, '');
const mk = 'decoration={markings,mark=at position 0.55 with {\\arrow{Stealth}}},postaction={decorate}';

reg({ id: 'displacement_grid', name: 'Độ dịch chuyển trên lưới ô vuông (hai chiều)', lessons: ['L10-B04'],
  kw: ['độ dịch chuyển', 'đi về phía bắc', 'đi về phía đông', 'quãng đường', 'từ a đến b', 'lưới', 'hướng đông', 'hướng bắc', 'vectơ độ dịch chuyển'],
  params: { legs: { def: '3,0;0,4' }, unit: { def: 'm' } },
  tikz(p) { const L = pairs(p.legs); let x = 0, y = 0; const pts = [[0, 0]]; L.forEach(l => { x += l[0]; y += l[1]; pts.push([x, y]); }); const mx = Math.max(...pts.map(q => Math.abs(q[0])), ...pts.map(q => Math.abs(q[1])), 1), k = 3.6 / mx; const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]);
    let o = `\\draw[gl] (${f2(Math.min(...xs, 0) * k - 0.4)},${f2(Math.min(...ys, 0) * k - 0.4)}) grid[step=${f2(k)}] (${f2(Math.max(...xs, 0) * k + 0.4)},${f2(Math.max(...ys, 0) * k + 0.4)});\n`;
    o += pts.slice(1).map((q, i) => `\\draw[vv] ${P(pts[i][0] * k, pts[i][1] * k)}--${P(q[0] * k, q[1] * k)};`).join(' ') + `\n\\draw[fv] (0,0)--${P(x * k, y * k)}; \\fill (0,0) circle (0.06); \\node[below left,font=\\small] at (0,0) {$A$}; \\node[above right,font=\\small] at ${P(x * k, y * k)} {$B$};\n`;
    o += `\\node[font=\\small,right] at ${P(x * k / 2 + 0.1, y * k / 2 - 0.2)} {$d=${f2(Math.hypot(x, y)).replace('.', '{,}')}\\,\\mathrm{${p.unit}}$};\\node[font=\\small] at ${P(Math.max(...xs, 0) * k / 2, Math.min(...ys, 0) * k - 0.9)} {$s=${f2(L.reduce((a, l) => a + Math.hypot(l[0], l[1]), 0)).replace('.', '{,}')}\\,\\mathrm{${p.unit}}$};\n`; return o; } });

reg({ id: 'terminal_velocity_graph', name: 'Đồ thị v – t của vật rơi trong không khí (vận tốc giới hạn)', lessons: ['L10-B19', 'L10-B10'],
  kw: ['vận tốc giới hạn', 'lực cản của không khí', 'rơi trong không khí', 'nhảy dù', 'vận tốc không đổi', 'đồ thị v - t', 'tiệm cận'],
  params: { vt: { def: '50 m/s', u: 'm/s' } },
  tikz(p) { return `\\draw[ax] (-0.1,0)--(6.4,0) node[right]{$t$}; \\draw[ax] (0,-0.1)--(0,3.9) node[above]{$v$}; \\node[below left,font=\\small] at (0,0) {$O$};\n\\draw[thick,blue!70!black] ${curve(t => [t, 3.2 * (1 - Math.exp(-t / 1.2))], 0, 6, 80)}; \\draw[gl] (0,3.2)--(6.2,3.2); \\node[left,font=\\small] at (0,3.2) {$v_{gh}=${strip(p.vt)}$}; \\draw[gl,red!70!black] (0,0)--(2.4,3.4) ; \\node[font=\\scriptsize] at (3.6,1.5) {$a$ giảm dần};\n`; } });

reg({ id: 'clock_hands', name: 'Kim đồng hồ (chuyển động tròn đều)', lessons: ['L10-B31'],
  kw: ['kim giờ', 'kim phút', 'kim giây', 'đồng hồ', 'chu kì', 'tốc độ góc của kim', 'đầu kim', 'chuyển động tròn đều'],
  params: { hour: { def: '3' }, minute: { def: '0' } },
  tikz(p) { const h = parseFloat(p.hour), m = parseFloat(p.minute), ah = 90 - 30 * (h % 12) - m / 2, am = 90 - 6 * m; let o = `\\draw[thick,fill=white] (0,0) circle (1.7);\n`; for (let i = 0; i < 12; i++) { const a = rad(90 - 30 * i); o += `\\draw[thick] ${P(1.5 * C(a), 1.5 * S(a))}--${P(1.7 * C(a), 1.7 * S(a))}; \\node[font=\\scriptsize] at ${P(1.25 * C(a), 1.25 * S(a))} {${i === 0 ? 12 : i}};\n`; }
    return o + `\\draw[very thick] (0,0)--${P(0.8 * C(rad(ah)), 0.8 * S(rad(ah)))}; \\draw[thick] (0,0)--${P(1.15 * C(rad(am)), 1.15 * S(rad(am)))}; \\fill (0,0) circle (0.06);\n`; } });

reg({ id: 'interference_point', name: 'Điểm M trong vùng giao thoa (hiệu đường đi d2 − d1)', lessons: ['L11-B12'],
  kw: ['hiệu đường đi', 'điểm m', 'd1', 'd2', 'hai nguồn s1 s2', 'cực đại giao thoa', 'cực tiểu giao thoa', 'dao động với biên độ cực đại', 'cách hai nguồn'],
  params: { d1: { def: '8 cm', u: 'cm' }, d2: { def: '11 cm', u: 'cm' }, S1S2: { def: '10 cm', u: 'cm' } },
  tikz(p) { const a = num(p.d1), b = num(p.d2), s = num(p.S1S2), k = 4.2 / s; const xm = (a * a - b * b + s * s) / (2 * s), ym = Math.sqrt(Math.max(0.01, a * a - xm * xm)); return `\\fill (0,0) circle (0.07) ${P(s * k, 0)} circle (0.07); \\node[below left,font=\\small] at (0,0) {$S_1$}; \\node[below right,font=\\small] at ${P(s * k, 0)} {$S_2$}; \\draw[gl] (0,0)--${P(s * k, 0)} node[midway,below,font=\\small]{${lab(p.S1S2)}};\n\\draw[thick,blue!70!black] (0,0)--${P(xm * k, ym * k)} node[midway,above left,font=\\small]{$d_1=${strip(p.d1)}$}; \\draw[thick,red!70!black] ${P(s * k, 0)}--${P(xm * k, ym * k)} node[midway,above right,font=\\small]{$d_2=${strip(p.d2)}$}; \\fill ${P(xm * k, ym * k)} circle (0.07); \\node[above,font=\\small] at ${P(xm * k, ym * k)} {$M$};\n`; } });

reg({ id: 'air_column_pipe', name: 'Sóng dừng trong cột khí (ống hở / ống kín)', lessons: ['L11-B13', 'L11-B15'],
  kw: ['cột khí', 'ống sáo', 'ống kín một đầu', 'ống hở hai đầu', 'sóng dừng trong ống', 'tần số cơ bản', 'họa âm', 'ống'],
  params: { kind: { def: 'closed' }, n: { def: '1' } },
  tikz(p) { const n = parseInt(p.n) || 1, closed = p.kind !== 'open', L = 5; const lam = closed ? 4 * L / (2 * n - 1) : 2 * L / n; let o = `\\draw[thick] (0,-0.6)--(${L},-0.6) (0,0.6)--(${L},0.6); ${closed ? `\\draw[thick] (${L},-0.6)--(${L},0.6); \\fill[grd] (${L},-0.6) rectangle (${L + 0.2},0.6);` : ''}\n`;
    const g = x => closed ? 0.5 * C(2 * PI * (L - x) / lam) : 0.5 * C(2 * PI * (x - L / 2) / lam + (n % 2 ? PI / 2 : 0)) * (n % 2 ? 1 : 1);
    const f = closed ? (x => 0.5 * S(2 * PI * (L - x) / lam)) : (x => 0.5 * C(2 * PI * x / lam));
    o += `\\draw[thick,blue!70!black] ${curve(x => [x, f(x)], 0, L, 100)}; \\draw[thick,blue!70!black,dashed] ${curve(x => [x, -f(x)], 0, L, 100)}; \\draw[gl] (0,0)--(${L},0); \\draw[dim] (0,-1.1)--(${L},-1.1) node[midway,below,font=\\small]{$\\ell$}; \\node[font=\\scriptsize] at (${L / 2},1.0) {${closed ? 'ống kín một đầu' : 'ống hở hai đầu'}};\n`; return o; } });

reg({ id: 'em_spectrum', name: 'Thang sóng điện từ', lessons: ['L11-B11', 'L12-B19'],
  kw: ['thang sóng điện từ', 'tia hồng ngoại', 'tia tử ngoại', 'ánh sáng nhìn thấy', 'sóng vô tuyến', 'tia x', 'tia gamma', 'vi sóng', 'bước sóng', 'tần số'],
  params: {},
  tikz() { const bands = [['Sóng vô tuyến', 'red!15'], ['Vi sóng', 'orange!20'], ['Hồng ngoại', 'red!30'], ['Ánh sáng\\\\nhìn thấy', 'yellow!40'], ['Tử ngoại', 'purple!20'], ['Tia X', 'blue!20'], ['Tia $\\gamma$', 'gray!30']]; let o = ''; bands.forEach(([t, c], i) => o += `\\node[draw,thick,fill=${c},minimum width=1.7cm,minimum height=1cm,font=\\scriptsize,text width=1.6cm,align=center] at (${i * 1.7},0) {${t}};\n`);
    return o + `\\draw[ax] (-0.7,-0.9)--(11.6,-0.9) node[below,midway,font=\\small]{tần số $f$ tăng, bước sóng $\\lambda$ giảm};\n`; } });

reg({ id: 'phase_arrows', name: 'Sơ đồ các quá trình chuyển thể', lessons: ['L12-B01', 'L12-B05', 'L12-B06'],
  kw: ['nóng chảy', 'đông đặc', 'hóa hơi', 'ngưng tụ', 'thăng hoa', 'sự chuyển thể', 'rắn', 'lỏng', 'khí', 'ngưng kết'],
  params: {},
  tikz() { const nd = (x, t, c) => `\\node[box,fill=${c},minimum width=1.6cm,minimum height=0.9cm] (${t}) at (${x},0) {${t}};\n`; return nd(0, 'Rắn', 'blue!15') + nd(4, 'Lỏng', 'cyan!15') + nd(8, 'Khí', 'gray!15') + `\\draw[ax] (Rắn.north) to[bend left=18] node[above,font=\\scriptsize]{nóng chảy} (Lỏng.north); \\draw[ax] (Lỏng.south) to[bend left=18] node[below,font=\\scriptsize]{đông đặc} (Rắn.south);\n\\draw[ax] (Lỏng.north) to[bend left=18] node[above,font=\\scriptsize]{hóa hơi} (Khí.north); \\draw[ax] (Khí.south) to[bend left=18] node[below,font=\\scriptsize]{ngưng tụ} (Lỏng.south);\n\\draw[ax] (Rắn.north east) to[bend left=40] node[above,font=\\scriptsize,pos=0.5,yshift=0.3cm]{thăng hoa} (Khí.north west);\n`.replace('(Rắn.north east) to[bend left=40]', '(Rắn.north) to[bend left=50]').replace('(Khí.north west);', '(Khí.north);'); } });

// gas_graph: thêm dạng công của khí (đẳng áp, diện tích dưới đồ thị)
reg({ id: 'gas_work_area', name: 'Đồ thị p – V: công của khí là diện tích dưới đồ thị', lessons: ['L12-B02', 'L12-B11', 'L12-B13'],
  kw: ['công của khí', 'diện tích', 'đồ thị p - v', 'khí giãn nở', 'khí nén', 'dãn đẳng áp', 'công mà khí thực hiện', 'sinh công', 'nhận công'],
  params: { p1: { def: '2 atm' }, V1: { def: '1 L' }, V2: { def: '3 L' } },
  tikz(p) { return `\\draw[ax] (-0.1,0)--(5.8,0) node[right]{$V$}; \\draw[ax] (0,-0.1)--(0,3.8) node[above]{$p$}; \\node[below left,font=\\small] at (0,0) {$O$};\n\\fill[blue!15] (1.4,0) rectangle (4.4,2.4); \\draw[thick,blue!70!black,decoration={markings,mark=at position 0.5 with {\\arrow{Stealth}}},postaction={decorate}] (1.4,2.4)--(4.4,2.4); \\draw[gl] (0,2.4)--(1.4,2.4); \\draw[gl] (1.4,0)--(1.4,2.4); \\draw[gl] (4.4,0)--(4.4,2.4);\n\\node[left,font=\\small] at (0,2.4) {${lab(p.p1)}}; \\node[below,font=\\small] at (1.4,0) {${lab(p.V1)}}; \\node[below,font=\\small] at (4.4,0) {${lab(p.V2)}}; \\node[font=\\small] at (2.9,1.2) {$A$}; \\node[above,font=\\small] at (1.4,2.5) {$1$}; \\node[above,font=\\small] at (4.4,2.5) {$2$};\n`; } });

reg({ id: 'syringe_manometer', name: 'Thí nghiệm định luật Boyle (xi lanh – áp kế)', lessons: ['L12-B09'],
  kw: ['định luật boyle', 'xi lanh', 'áp kế', 'thể tích khí', 'nhiệt độ không đổi', 'pít-tông', 'nén khí', 'đẳng nhiệt', 'thực nghiệm'],
  params: { V: { def: '20 ml' } },
  tikz(p) { return `\\draw[thick,fill=blue!8] (0,0) rectangle (3,1.2); \\draw[thick,fill=gray!40] (3,0.05) rectangle (3.25,1.15); \\draw[thick] (3.25,0.6)--(4.4,0.6); \\draw[thick,fill=gray!30] (4.4,0.2) rectangle (4.6,1.0); \\foreach \\x in {0.5,1,1.5,2,2.5} \\draw (\\x,1.2)--(\\x,1.05);\n\\node[font=\\small] at (1.4,0.55) {khí}; \\node[font=\\scriptsize,above] at (1.5,1.25) {${lab(p.V)}}; \\draw[thick] (-0.0,0.6)--(-0.8,0.6)--(-0.8,1.6); \\draw[thick,fill=white] (-0.8,2.1) circle (0.5); \\draw[thick,->] (-0.8,2.1)--(-0.55,2.35); \\node[font=\\scriptsize,below] at (-0.8,1.5) {áp kế}; ` + vec('fv', '(5.5,0.6)', '(4.65,0.6)', '$\\vec F$', 'above') + '\n'; } });

reg({ id: 'charles_tube', name: 'Thí nghiệm định luật Charles (ống mao dẫn, giọt thủy ngân)', lessons: ['L12-B10'],
  kw: ['định luật charles', 'giọt thủy ngân', 'ống thủy tinh', 'cốc nước nóng', 'áp suất không đổi', 'đẳng áp', 'nhiệt kế', 'thể tích khí', 'thí nghiệm'],
  params: {},
  tikz() { return `\\draw[thick,fill=blue!12] (-1.3,-1.8) rectangle (1.3,0.6); \\draw[thick] (-0.2,-1.4)--(-0.2,3.0) (0.2,-1.4)--(0.2,3.0); \\draw[thick] (-0.2,-1.4) arc (180:360:0.2); \\fill[blue!10] (-0.18,-1.3) rectangle (0.18,1.5); \\fill[gray!60] (-0.18,1.5) rectangle (0.18,1.9); \\node[font=\\scriptsize,right] at (0.3,1.7) {giọt thủy ngân}; \\node[font=\\scriptsize,right] at (0.3,0.4) {khí};\n\\draw[thick,fill=red!60] (1.7,-1.4) rectangle (1.85,0.4); \\draw[thick] (1.7,-1.4) rectangle (1.85,1.2); \\node[font=\\scriptsize,right] at (1.9,1.2) {nhiệt kế}; \\draw[->,thick,orange!80!black] (-0.9,-2.4)--(-0.9,-1.9) node[midway,left,font=\\scriptsize]{đun nóng};\n`; } });

reg({ id: 'bar_chart', name: 'Biểu đồ cột (số liệu bất kì)', lessons: ['L10-B03', 'L12-B23', 'L12-B04'],
  kw: ['biểu đồ cột', 'biểu đồ', 'số liệu thống kê', 'tỉ lệ', 'cột', 'số hạt còn lại', 'so sánh'],
  params: { labels: { def: 'ban đầu;sau T;sau 2T;sau 3T' }, values: { def: '100;50;25;12,5' }, yl: { def: '$N\\,(\\%)$' } },
  tikz(p) { const lb = list(p.labels), v = list(p.values).map(s => parseFloat(s.replace(',', '.'))), mx = Math.max(...v), k = 3.2 / mx; let o = `\\draw[ax] (0,0)--(${lb.length * 1.3 + 0.4},0); \\draw[ax] (0,0)--(0,3.8) node[above]{${p.yl}};\n`;
    lb.forEach((t, i) => { const x = 0.4 + i * 1.3; o += `\\draw[fill=blue!25] ${P(x, 0)} rectangle ${P(x + 0.8, v[i] * k)}; \\node[above,font=\\scriptsize] at ${P(x + 0.4, v[i] * k)} {${f2(v[i]).replace('.', '{,}')}}; \\node[below,font=\\scriptsize,text width=1.2cm,align=center] at ${P(x + 0.4, 0)} {${txt(t)}};\n`; }); return o; } });

reg({ id: 'ln_decay_graph', name: 'Đồ thị ln N theo t (đường thẳng, xác định hằng số phóng xạ)', lessons: ['L12-B23', 'L12-B25'],
  kw: ['ln n', 'hằng số phóng xạ', 'đồ thị ln', 'đường thẳng', 'độ dốc', 'phân rã', 'định luật phân rã'],
  params: {},
  tikz() { return `\\draw[ax] (-0.1,0)--(6.0,0) node[right]{$t$}; \\draw[ax] (0,-0.1)--(0,3.6) node[above]{$\\ln N$}; \\node[below left,font=\\small] at (0,0) {$O$};\n\\draw[thick,blue!70!black] (0,3.0)--(5.2,0.8); \\node[left,font=\\small] at (0,3.0) {$\\ln N_0$}; \\node[font=\\scriptsize] at (3.5,2.5) {độ dốc $=-\\lambda$};\n`; } });

reg({ id: 'magnet_compass', name: 'Kim nam châm la bàn quanh nam châm / dây dẫn', lessons: ['L12-B14'],
  kw: ['kim nam châm', 'la bàn', 'từ trường trái đất', 'định hướng', 'cực bắc', 'cực nam', 'bắc – nam', 'thử từ trường'],
  params: {},
  tikz() { let o = `\\draw[thick,fill=red!30] (-1,-0.3) rectangle (0,0.3); \\draw[thick,fill=blue!25] (0,-0.3) rectangle (1,0.3); \\node at (-0.5,0) {$N$}; \\node at (0.5,0) {$S$};\n`; [[-2.2, 0, 180], [2.2, 0, 0], [0, 1.6, 90 + 0], [0, -1.6, 270], [-1.7, 1.2, 150], [1.7, 1.2, 30], [-1.7, -1.2, 210], [1.7, -1.2, 330]].forEach(([x, y, a]) => { const ax = x, ay = y; o += `\\begin{scope}[shift={${P(ax, ay)}},rotate=${a === 180 || a === 150 || a === 210 ? 0 : 0}]\\fill[red!60] (0,0)--(0.32,0.09)--(0.32,-0.09)--cycle; \\end{scope}\n`.replace(/\\begin\{scope\}.*\n/, '') ; });
    // kim: đầu đỏ (N) hướng ra xa cực N của nam châm theo đường sức
    const needle = (x, y) => { const dx = x, dy = y; const r2 = dx * dx + dy * dy; const px = -1, py = 0, qx = 1, qy = 0; const E = (cx, cy, s) => { const rx = x - cx, ry = y - cy, r = Math.pow(rx * rx + ry * ry, 1.5); return [s * rx / r, s * ry / r]; }; const a = E(px, py, 1), b = E(qx, qy, -1); const fx = a[0] + b[0], fy = a[1] + b[1], m = Math.hypot(fx, fy), ux = fx / m * 0.4, uy = fy / m * 0.4; return `\\draw[thick,red!70!black,-{Stealth[length=2mm]}] ${P(x, y)}--${P(x + ux, y + uy)}; \\draw[thick,blue!60!black] ${P(x, y)}--${P(x - ux, y - uy)}; \\fill ${P(x, y)} circle (0.03);\n`; };
    return o + [[-2.2, 0], [2.2, 0], [0, 1.4], [0, -1.4], [-1.6, 1.1], [1.6, 1.1], [-1.6, -1.1], [1.6, -1.1]].map(q => needle(...q)).join(''); } });

};
__defs['lib'] = function (module, exports, require) {
const core = require('./core');
['./l10a', './l10b', './l10c', './l11a', './l11b', './l12a', './extra'].forEach(m => require(m));
const { REG, render, PRELUDE } = core;
const ids = () => Object.keys(REG);
const get = id => REG[id] || null;
// các mẫu dùng được cho một bài, ví dụ forLesson('L10-B09')
const forLesson = lessonId => ids().filter(i => REG[i].lessons.includes(lessonId));
// bảng cho figureCheck.checkFigure(question, toCheckTemplates()): từ khóa + đơn vị tham số + bài áp dụng
function toCheckTemplates() {
  const out = {};
  for (const [id, t] of Object.entries(REG)) {
    const params = {}; for (const [k, v] of Object.entries(t.params || {})) if (v.u) params[k] = v.u;
    out[id] = { keywords: t.kw.slice(), params, lessons: t.lessons.slice(), name: t.name };
  }
  return out;
}
const list = () => ids().map(i => ({ id: i, name: REG[i].name, lessons: REG[i].lessons, params: Object.fromEntries(Object.entries(REG[i].params || {}).map(([k, v]) => [k, v.def])) }));
module.exports = { render, PRELUDE, ids, get, forLesson, toCheckTemplates, list, REG };

};
const lib = __req('lib');
if (typeof module !== 'undefined' && module.exports) module.exports = lib; else (typeof globalThis !== 'undefined' ? globalThis : window).FigureLibrary = lib;
})();
