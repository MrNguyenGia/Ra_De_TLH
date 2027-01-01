global.FigureLibrary = require('./figureLibrary.js');
const T = require('./examTemplate.js'), assert = require('assert');
const exam = require('./sampleExam.js');
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };
const bal = s => { let d = 0; for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === '\\') { i++; continue; } if (c === '{') d++; if (c === '}') d--; if (d < 0) return false; } return d === 0; };
const themes = Object.keys(T.THEMES), modes = ['exam', 'solution', 'practice'];
t('có 5 bảng màu', () => assert.strictEqual(themes.length, 5));
for (const th of themes) for (const m of modes) t(`dựng ${th}/${m}: ngoặc cân, đủ 4 phần`, () => {
  const d = T.buildDocument(exam, { theme: th, mode: m });
  assert(bal(d), 'ngoặc lệch'); assert(d.startsWith('% !TEX program = xelatex'));
  assert.strictEqual((d.match(/\\Part\{/g) || []).length, 4);
  assert(d.includes('\\def\\ExportMode{' + m + '}'));
  assert.strictEqual(/\\AnswerKeyBegin/.test(d.split('\\begin{document}')[1]), m === 'solution');
});
t('đáp án trắc nghiệm đổi đúng sang số thứ tự (B -> 2)', () => assert(T.buildDocument(exam, {}).includes('}{2}\n\\Sol{B}')));
t('mặc định (Tự động): hình đi qua \\QLayout, không dùng SideBySide cố định', () => { const d = T.buildDocument(exam, {}); const b = d.split('\\begin{document}')[1]; assert(/\\QLayout\{auto\}\{/.test(b) && d.includes('tikzpicture') && !/\\SideBySide\{/.test(b)); });
t('figPos=side / below giữ kiểu cũ (SideBySide / FigBelow)', () => {
  const ds = T.buildDocument(exam, { figPos: 'side' }), db = T.buildDocument(exam, { figPos: 'below' });
  const bs = ds.split('\\begin{document}')[1], bb = db.split('\\begin{document}')[1];
  assert(/\\SideBySide\{/.test(bs) && !/\\QLayout\{/.test(bs));
  assert(/\\FigBelow\{/.test(bb) && !/\\QLayout\{/.test(bb));
});
t('QLayout có đủ 5 đối số và ngoặc cân (mọi dạng câu)', () => {
  const d = T.buildDocument(exam, {}); assert(bal(d), 'ngoặc lệch');
  assert(/\\newcommand\{\\QLayout\}\[5\]/.test(d));
});
t('banner phần đi cùng câu đầu (không bị bỏ lẻ cuối trang)', () => { const d = T.buildDocument(exam, {}); assert(/\\newcommand\{\\Part\}\[4\]\{\\par\\sbox/.test(d) && /\\QStartH/.test(d)); });
t('hình tikz thô cũng được', () => {
  const e = JSON.parse(JSON.stringify(exam)); e.parts[0].questions[1].figure = { tikz: '\\begin{tikzpicture}\\draw(0,0)--(1,1);\\end{tikzpicture}' };
  assert(T.buildDocument(e, {}).includes('\\draw(0,0)--(1,1)'));
});
t('tự chọn số cột', () => { assert.strictEqual(T.autoCols(['$2\\,\\mathrm{s}$', '$3\\,\\mathrm{s}$', '$4$', '$9$']), 4); assert.strictEqual(T.autoCols(['Quãng đường đi được.', 'Tốc độ trung bình.', 'Độ dịch chuyển.', 'Thời gian.']), 2); assert.strictEqual(T.autoCols(['x'.repeat(60), 'a', 'b', 'c']), 1); });
t('esc thoát ký tự đặc biệt của thông tin đầu đề', () => assert.strictEqual(T.esc('SỞ GD&ĐT 50% #1 a_b'), 'SỞ GD\\&ĐT 50\\% \\#1 a\\_b'));
t('đánh số tiếp (continue) thay vì bắt đầu lại', () => { const d = T.buildDocument(exam, { numbering: 'continue' }); assert(d.includes('\\Qlab{11}')); });
t('chỉ hiện điểm từng câu ở tự luận (mặc định)', () => { const d = T.buildDocument(exam, {}); assert(d.includes('\\Qlab{1}{1{,}5}')); assert(d.includes('\\Qlab{1}{}')); });
console.log(n + ' tests passed');
