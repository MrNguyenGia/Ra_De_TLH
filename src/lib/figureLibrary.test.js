const assert = require('assert');
const L = require('./figureLibrary.js');
const FC = require('./figureCheck.js');
const cat = require('./kntt-vat-li.json');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok -', name); };

t('có ít nhất 100 mẫu, id không trùng', () => { assert.ok(L.ids().length >= 100); assert.strictEqual(new Set(L.ids()).size, L.ids().length); });

t('mỗi bài SGK (Vật lí 10, 11, 12) có ít nhất 1 mẫu hình', () => {
  let bad = [];
  for (const g of Object.keys(cat.grades)) for (const ch of cat.grades[g].chapters) for (const ls of ch.lessons) { const id = `L${g}-B${String(ls.no).padStart(2, '0')}`; if (!L.forLesson(id).length) bad.push(id); }
  assert.deepStrictEqual(bad, []);
});

t('mã bài trong kho đều tồn tại trong danh mục', () => {
  const ok = new Set(); for (const g of Object.keys(cat.grades)) for (const ch of cat.grades[g].chapters) for (const ls of ch.lessons) ok.add(`L${g}-B${String(ls.no).padStart(2, '0')}`);
  for (const id of L.ids()) for (const l of L.get(id).lessons) assert.ok(ok.has(l), id + ' -> ' + l);
});

t('tags trong danh mục khớp với kho', () => {
  for (const g of Object.keys(cat.grades)) for (const ch of cat.grades[g].chapters) for (const ls of ch.lessons) assert.deepStrictEqual(ls.tags, L.forLesson(`L${g}-B${String(ls.no).padStart(2, '0')}`));
});

t('mọi mẫu sinh TikZ hợp lệ với tham số mặc định (không NaN / undefined, ngoặc cân)', () => {
  for (const id of L.ids()) {
    const s = L.render(id);
    assert.ok(s.startsWith('\\begin{tikzpicture}') && s.endsWith('\\end{tikzpicture}'), id);
    assert.ok(!/NaN|undefined|Infinity|\[object/.test(s), id + ' có NaN/undefined');
    let d = 0; for (const c of s.replace(/\\[{}]/g, '')) { if (c === '{') d++; if (c === '}') d--; assert.ok(d >= 0, id + ' ngoặc nhọn'); } assert.strictEqual(d, 0, id + ' ngoặc nhọn không cân');
  }
});

t('mẫu hỏng tham số: báo lỗi rõ ràng thay vì sinh mã sai', () => {
  assert.throws(() => L.render('incline', { goc: 30 }), /không có tham số/);
  assert.throws(() => L.render('khong_co', {}), /Không có mẫu/);
});

t('đổi tham số thì hình đổi', () => {
  assert.notStrictEqual(L.render('incline', { angle: 30 }), L.render('incline', { angle: 45 }));
  assert.ok(L.render('free_fall', { h_label: '80 m' }).includes('80'));
  assert.ok(L.render('circuit_series', { R1: '15 Ω' }).includes('15'));
});

t('nhiều biến thể tham số không sinh NaN', () => {
  const V = [['incline', { angle: 5 }], ['incline', { angle: 85 }], ['force_vectors', { angle: 0 }], ['force_vectors', { angle: 180 }], ['projectile', { angle: 0, h: '10 m' }], ['projectile', { angle: 80 }], ['standing_wave', { n: 1, end: 'free' }], ['standing_wave', { n: 5 }], ['air_column_pipe', { kind: 'open', n: 3 }], ['sho_graph', { func: 'a', phi: '45' }], ['circular', { phi: '90' }], ['gas_graph', { kind: 'cycle_pV' }], ['field_lines', { kind: 'two_negative' }], ['wave_interference', { d: '12 cm', lambda: '3 cm' }], ['nuclear_model', { Z: 8, N: 8, atom: true, X: 'O' }], ['energy_bars', { labels: 'A;B', Wd: '1;2', Wt: '3;1' }], ['vt_graph', { points: '0,0;5,-3;9,4' }]];
  for (const [id, p] of V) assert.ok(!/NaN|undefined|Infinity/.test(L.render(id, p)), id + JSON.stringify(p));
});

// ---- nối với figureCheck: dùng bảng từ khóa / đơn vị lấy từ kho ----
const TT = L.toCheckTemplates();
t('toCheckTemplates: mỗi mẫu có từ khóa', () => { for (const [id, x] of Object.entries(TT)) assert.ok(x.keywords.length >= 2, id); });

const ok = (q) => FC.checkFigure(q, TT);
t('đề khớp hình -> ok (nhiều dạng)', () => {
  const cases = [
    ['Một vật được thả rơi tự do từ độ cao h = 45 m như hình bên.', 'free_fall', { h_label: '45 m' }],
    ['Vật 2 kg trượt xuống mặt phẳng nghiêng góc 30° như hình vẽ.', 'incline', { angle: 30, mass: '2 kg' }],
    ['Con lắc đơn dài 1 m, kéo lệch góc 60° rồi thả, như hình.', 'pendulum', { L: '1 m', angle: 60 }],
    ['Cho đồ thị v - t của một vật như hình vẽ. Tính gia tốc.', 'vt_graph', {}],
    ['Hai điện tích q1 = +4 μC và q2 = -2 μC cách nhau r = 10 cm như hình.', 'point_charges', { q1: '+4 μC', q2: '-2 μC', r: '10 cm' }],
    ['Cho mạch điện gồm R1 = 10 Ω nối tiếp R2 = 20 Ω như hình vẽ.', 'circuit_series', { R1: '10 Ω', R2: '20 Ω' }],
    ['Sóng dừng trên dây hai đầu cố định, chiều dài dây 1,2 m, có 3 bụng sóng như hình.', 'standing_wave', { n: 3, L: '1,2 m' }],
    ['Khung dây quay trong từ trường của máy phát điện xoay chiều như hình.', 'generator', {}],
    ['Hạt nhân heli có 2 proton và 2 neutron như hình.', 'nuclear_model', {}],
    ['Cho đồ thị p - V của khí lí tưởng chuyển từ trạng thái 1 sang 2 như hình vẽ.', 'gas_work_area', {}]
  ];
  for (const [stem, id, params] of cases) { const r = ok({ stem, figure: { template_id: id, params } }); assert.notStrictEqual(r.status, 'error', id + ' ' + JSON.stringify(r.issues)); }
});
t('đổi đơn vị không báo oan: hình 20 cm, đề 0,2 m', () => {
  const r = ok({ stem: 'Vật khối lượng 2 kg trượt xuống mặt phẳng nghiêng góc 30° như hình.', figure: { template_id: 'incline', params: { angle: '30°', mass: '2000 g' } } });
  assert.strictEqual(r.status, 'ok', JSON.stringify(r.issues));
  const r2 = ok({ stem: 'Một vật rơi tự do từ độ cao 0,45 m như hình.', figure: { template_id: 'free_fall', params: { h_label: '45 cm' } } });
  assert.strictEqual(r2.status, 'ok', JSON.stringify(r2.issues));
});
t('bắt lỗi số liệu trên hình', () => {
  const r = ok({ stem: 'Vật 2 kg trượt xuống mặt phẳng nghiêng góc 30° như hình.', figure: { template_id: 'incline', params: { angle: 45, mass: '2 kg' } } });
  assert.ok(r.issues.some(i => i.code === 'PARAM_MISMATCH'));
});
t('bắt hình lạc đề: đề về lò xo mà gắn hình va chạm', () => {
  const r = ok({ stem: 'Lò xo có độ cứng 100 N/m treo vật 200 g, độ dãn 2 cm.', figure: { template_id: 'collision', params: {} } });
  assert.strictEqual(r.status, 'error');
});
t('bắt hình sai bài (lessonId)', () => {
  const r = ok({ stem: 'Vật rơi tự do từ độ cao 20 m.', lessonId: 'L11-B21', figure: { template_id: 'free_fall', params: { h_label: '20 m' } } });
  assert.ok(r.issues.some(i => i.code === 'OUT_OF_LESSON'));
});
t('tự động chọn: với mỗi bài, mọi mẫu của bài đều là mẫu hợp lệ (id có thật)', () => {
  for (const g of Object.keys(cat.grades)) for (const ch of cat.grades[g].chapters) for (const ls of ch.lessons) for (const id of ls.tags) assert.ok(L.get(id), id);
});
console.log(n, 'tests passed');
