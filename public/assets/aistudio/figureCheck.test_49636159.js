const assert = require('assert');
const { checkFigure, applyPolicy, extractNumbers } = require('./figureCheck');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok -', name); };
const codes = r => r.issues.map(i => i.code);

t('rơi tự do + hình free_fall khớp -> ok', () => {
  const r = checkFigure({ stem: 'Một vật được thả rơi tự do không vận tốc đầu từ độ cao h = 45 m như hình bên.', figure: { template_id: 'free_fall', params: { h_label: '45 m', v0_label: '0' } } });
  assert.strictEqual(r.status, 'ok', JSON.stringify(r));
});
t('mặt phẳng nghiêng góc 30° nhưng hình 25° -> error', () => {
  const r = checkFigure({ stem: 'Vật khối lượng 2 kg trượt xuống mặt phẳng nghiêng góc 30° như hình vẽ.', figure: { template_id: 'incline', params: { angle: '25°', mass: '2 kg' } } });
  assert.strictEqual(r.status, 'error'); assert.ok(codes(r).includes('PARAM_MISMATCH'));
});
t('đề về lò xo nhưng gắn hình free_fall -> error, đề xuất spring', () => {
  const r = checkFigure({ stem: 'Lò xo có độ cứng 100 N/m bị nén 5 cm. Tính lực đàn hồi.', figure: { template_id: 'free_fall', params: {} } });
  assert.strictEqual(r.status, 'error'); assert.strictEqual(r.suggest, 'spring');
});
t('đề nhắc "như hình" mà không có hình -> error', () => {
  const r = checkFigure({ stem: 'Cho đồ thị v - t như hình bên. Tính gia tốc.' });
  assert.deepStrictEqual(codes(r), ['MISSING_FIGURE']);
});
t('câu lí thuyết không hình, không nhắc hình -> ok', () => {
  assert.strictEqual(checkFigure({ stem: 'Đối tượng nghiên cứu chủ yếu của Vật lí học là gì?' }).status, 'ok');
});
t('mẫu ngoài bài đang chọn -> warn', () => {
  const r = checkFigure({ stem: 'Quả bóng được thả rơi tự do từ độ cao 20 m.', lessonTags: ['projectile'], figure: { template_id: 'free_fall', params: { h_label: '20 m' } } });
  assert.strictEqual(r.status, 'warn'); assert.ok(codes(r).includes('OUT_OF_LESSON'));
});
t('số thập phân dấu phẩy: 2,5 kg khớp 2.5', () => {
  const r = checkFigure({ stem: 'Vật 2,5 kg trượt xuống mặt phẳng nghiêng góc 30° như hình.', figure: { template_id: 'incline', params: { angle: '30', mass: '2.5' } } });
  assert.strictEqual(r.status, 'ok', JSON.stringify(r));
});
t('mẫu không tồn tại -> error', () => {
  assert.strictEqual(checkFigure({ stem: 'abc', figure: { template_id: 'xyz', params: {} } }).status, 'error');
});
t('applyPolicy: error thì bỏ hình và đánh dấu cần duyệt', () => {
  const q = applyPolicy({ stem: 'Lò xo có độ cứng 100 N/m.', figure: { template_id: 'free_fall', params: {} } });
  assert.strictEqual(q.figure, null); assert.ok(q.needsReview); assert.strictEqual(q.figureRejected.template_id, 'free_fall');
});
t('không báo oan: đề Đ/S có hình đồ thị v-t', () => {
  const r = checkFigure({ stem: 'Một vật chuyển động thẳng có đồ thị v - t như hình vẽ.', statements: ['a) Gia tốc là 2 m/s².'], figure: { template_id: 'vt_graph', params: {} } });
  assert.strictEqual(r.status, 'ok', JSON.stringify(r));
});
t('extractNumbers nhận đơn vị', () => {
  const x = extractNumbers('Vật 2,5 kg, v = 10 m/s, góc 30°, h = 45 m');
  assert.deepStrictEqual(x.map(e => e.value), [2.5, 10, 30, 45]);
});
console.log(n, 'tests passed');
