// figureCheck.js - kiểm tra hình minh họa có khớp nội dung câu hỏi hay không (không gọi AI, chạy tức thì).
// Câu hỏi: { stem, statements?:[], solution?, lessonTags?:[], figure?:{template_id, params} }
// Kết quả: { status:'ok'|'warn'|'error', issues:[{code,level,msg}], suggest? }
'use strict';

// Mỗi mẫu hình: keywords (từ khóa trong đề), params (tham số có số + đơn vị để đối chiếu với đề)
const TEMPLATES = {
  free_fall:    { keywords: ['rơi tự do', 'thả rơi', 'thả vật', 'buông', 'độ cao h'], params: { h_label: 'm', v0_label: 'm/s' } },
  incline:      { keywords: ['mặt phẳng nghiêng', 'dốc', 'trượt xuống', 'góc nghiêng'], params: { angle: 'deg', mass: 'kg' } },
  projectile:   { keywords: ['ném ngang', 'ném xiên', 'ném lên', 'quỹ đạo', 'tầm xa', 'chuyển động ném'], params: { v0: 'm/s', angle: 'deg', h: 'm' } },
  vt_graph:     { keywords: ['đồ thị v', 'đồ thị vận tốc', 'v - t', 'v-t', 'v – t'], params: {} },
  dx_t_graph:   { keywords: ['đồ thị độ dịch chuyển', 'đồ thị d', 'd - t', 'd-t', 'x - t', 'đồ thị tọa độ'], params: {} },
  two_vehicles: { keywords: ['hai xe', 'hai ô tô', 'xe a', 'xe b', 'đuổi kịp', 'gặp nhau'], params: {} },
  force_vectors:{ keywords: ['lực', 'hợp lực', 'phân tích lực', 'cân bằng'], params: { F1: 'N', F2: 'N', angle: 'deg' } },
  pulley:       { keywords: ['ròng rọc', 'sợi dây', 'lực căng', 'dây nối'], params: { m1: 'kg', m2: 'kg' } },
  lever:        { keywords: ['moment', 'đòn bẩy', 'thanh', 'trục quay', 'cánh tay đòn'], params: { d1: 'm', d2: 'm' } },
  pendulum:     { keywords: ['con lắc đơn', 'quả cầu treo', 'sợi dây treo'], params: { L: 'm', angle: 'deg' } },
  collision:    { keywords: ['va chạm', 'động lượng', 'đạn', 'xe'], params: { m1: 'kg', m2: 'kg', v1: 'm/s', v2: 'm/s' } },
  circular:     { keywords: ['chuyển động tròn', 'quỹ đạo tròn', 'bán kính', 'tốc độ góc', 'hướng tâm'], params: { r: 'm' } },
  spring:       { keywords: ['lò xo', 'độ cứng', 'biến dạng'], params: { k: 'N/m', mass: 'kg' } },
  circuit:      { keywords: ['mạch điện', 'điện trở', 'nguồn điện', 'ampe', 'vôn', 'cường độ dòng điện'], params: { R1: 'Ω', R2: 'Ω', E: 'V' } },
  point_charges:{ keywords: ['điện tích', 'lực tĩnh điện', 'coulomb'], params: { q1: 'C', q2: 'C', r: 'm' } },
  field_lines:  { keywords: ['điện trường', 'đường sức', 'điện thế'], params: {} },
  wave_graph:   { keywords: ['sóng', 'bước sóng', 'đồ thị u', 'li độ'], params: {} },
  standing_wave:{ keywords: ['sóng dừng', 'nút', 'bụng'], params: {} },
  gas_graph:    { keywords: ['đẳng nhiệt', 'đẳng áp', 'đẳng tích', 'đồ thị p', 'p - v', 'p-v', 'v - t', 'định luật boyle', 'định luật charles'], params: {} },
  heating_curve:{ keywords: ['nóng chảy', 'hóa hơi', 'nhiệt dung riêng', 'đồ thị nhiệt'], params: {} },
  magnetic_field_lines: { keywords: ['từ trường', 'đường sức từ', 'cảm ứng từ', 'nam châm'], params: {} },
  force_on_wire:{ keywords: ['lực từ', 'dây dẫn', 'cảm ứng từ'], params: { B: 'T', I: 'A', L: 'm' } },
  induction:    { keywords: ['cảm ứng điện từ', 'từ thông', 'suất điện động cảm ứng', 'khung dây'], params: {} },
  decay_graph:  { keywords: ['phóng xạ', 'chu kì bán rã', 'đồ thị'], params: {} },
  nuclear_model:{ keywords: ['hạt nhân', 'proton', 'neutron', 'năng lượng liên kết'], params: {} }
};

const REF_RE = /(như hình|hình vẽ|hình bên|hình dưới|trong hình|theo hình|đồ thị (?:bên|dưới|hình)|bảng (?:số liệu|bên|dưới)|sơ đồ)/i;

const norm = s => String(s || '').toLowerCase().replace(/\s+/g, ' ');

// ---- Số và đơn vị: đổi về đơn vị gốc trong cùng một đại lượng để so sánh (20 cm == 0,2 m) ----
const DIM = {
  '°': ['angle', 1], 'độ': ['angle', 1], 'deg': ['angle', 1], 'º': ['angle', 1],
  'm': ['len', 1], 'cm': ['len', 0.01], 'mm': ['len', 0.001], 'km': ['len', 1000], 'mét': ['len', 1],
  'kg': ['mass', 1], 'g': ['mass', 0.001], 'mg': ['mass', 1e-6],
  's': ['time', 1], 'ms': ['time', 0.001], 'phút': ['time', 60], 'min': ['time', 60], 'h': ['time', 3600], 'giờ': ['time', 3600],
  'm/s': ['speed', 1], 'km/h': ['speed', 1 / 3.6], 'cm/s': ['speed', 0.01],
  'n': ['force', 1], 'newton': ['force', 1], 'n/m': ['spring', 1],
  'v': ['volt', 1], 'v/m': ['field', 1], 'a': ['amp', 1], 'ω': ['ohm', 1], 'ôm': ['ohm', 1], 'ohm': ['ohm', 1], 'kω': ['ohm', 1000],
  'j': ['energy', 1], 'kj': ['energy', 1000], 'w': ['power', 1], 'hz': ['freq', 1], 'khz': ['freq', 1000], 'mhz': ['freq', 1e6],
  't': ['tesla', 1], 'c': ['charge', 1], 'μc': ['charge', 1e-6], 'µc': ['charge', 1e-6], 'nc': ['charge', 1e-9],
  'μf': ['cap', 1e-6], 'µf': ['cap', 1e-6], 'nf': ['cap', 1e-9], 'pf': ['cap', 1e-12],
  'atm': ['press', 1], 'pa': ['press', 1 / 101325], 'l': ['vol', 1], 'lít': ['vol', 1], 'ml': ['vol', 1e-3],
  'cm2': ['area', 1e-4], 'cm²': ['area', 1e-4], 'cm^2': ['area', 1e-4], 'm2': ['area', 1], 'm²': ['area', 1],
  '°c': ['tempC', 1], 'k': ['tempK', 1], 'ngày': ['days', 1], 'mev': ['mev', 1], 'u': ['amu', 1]
};
const UNIT_RE = '°c|°|º|độ|deg|km\\/h|cm\\/s|m\\/s|n\\/m|v\\/m|kω|ω|ôm|ohm|μc|µc|nc|μf|µf|nf|pf|khz|mhz|hz|kj|j|kg|mg|mm|cm\\^2|cm²|cm2|cm|km|ms|phút|min|giờ|ngày|mét|newton|atm|pa|ml|lít|m²|m2|mev|g|m|s|h|n|v|a|w|t|c|k|l|u';
const NUM_UNIT = new RegExp('(-?\\d+(?:[.,]\\d+)?)\\s*(' + UNIT_RE + ')(?![a-zA-Zà-ỹÀ-Ỹ\\/²^0-9])', 'gi');
function extractNumbers(text) {
  const out = []; const t = String(text || ''); let m; NUM_UNIT.lastIndex = 0;
  while ((m = NUM_UNIT.exec(t))) out.push({ value: parseFloat(m[1].replace(',', '.')), unit: m[2].toLowerCase() });
  return out;
}
function toBase(value, unit) {
  const d = DIM[String(unit).toLowerCase()]; return d ? { dim: d[0], v: value * d[1] } : { dim: 'raw:' + unit, v: value };
}
// các số trong đề thuộc cùng đại lượng với đơn vị `unit`, đã đổi về đơn vị gốc
function numbersWithUnit(text, unit) {
  const dim = toBase(1, unit).dim; return extractNumbers(text).map(n => toBase(n.value, n.unit)).filter(b => b.dim === dim).map(b => b.v);
}
// nhãn trên hình, ví dụ "20 cm", "30", "2,5 kg" -> {value, unit}; thiếu đơn vị thì dùng đơn vị mặc định của tham số
function parseLabel(label, defUnit) {
  const s = String(label == null ? '' : label).replace(/\$/g, '').replace(/\\,/g, ' ').replace(/\\mathrm\{([^}]*)\}/g, '$1').replace(/\{,\}/g, ',').replace(/\^\\circ/g, '°').replace(/\\Omega/g, 'Ω');
  const m = s.match(/(-?\d+(?:[.,]\d+)?)\s*(\S*)/); if (!m) return null;
  const value = parseFloat(m[1].replace(',', '.')); const u = (m[2] && DIM[m[2].toLowerCase()]) ? m[2] : defUnit;
  return toBase(value, u || '');
}
function paramValue(label) { const m = String(label == null ? '' : label).match(/-?\d+(?:[.,]\d+)?/); return m ? parseFloat(m[0].replace(',', '.')) : null; }
function hits(text, kws) { const t = norm(text); return kws.filter(k => t.includes(k)); }

function checkFigure(q, templates = TEMPLATES) {
  const issues = [];
  const add = (level, code, msg) => issues.push({ level, code, msg });
  const text = [q.stem, ...(q.statements || [])].join(' ');
  const full = text + ' ' + (q.solution || '');
  const fig = q.figure;
  const refers = REF_RE.test(text);

  if (!fig) {
    if (refers) add('error', 'MISSING_FIGURE', 'Đề nhắc "như hình/đồ thị/bảng" nhưng câu chưa có hình.');
    return { status: issues.length ? 'error' : 'ok', issues };
  }
  const tpl = templates[fig.template_id];
  if (!tpl) { add('error', 'UNKNOWN_TEMPLATE', `Mẫu hình "${fig.template_id}" không có trong kho.`); return { status: 'error', issues }; }

  // 1) Từ khóa của mẫu có xuất hiện trong đề không?
  const own = hits(full, tpl.keywords);
  // chọn mẫu khớp nhất theo số từ khóa riêng (không tính từ chung "lực")
  const ranked = Object.entries(templates)
    .map(([id, t]) => [id, hits(full, t.keywords.filter(k => k !== 'lực' && k !== 'xe' && k !== 'đồ thị')).length])
    .sort((a, b) => b[1] - a[1]);
  const best = ranked[0];
  const ownScore = ranked.find(r => r[0] === fig.template_id)[1];
  if (own.length === 0) {
    add('error', 'TEMPLATE_NOT_IN_STEM', `Đề không nhắc đến nội dung của hình "${fig.template_id}".`);
  }
  if (best[1] > ownScore && best[0] !== fig.template_id) {
    add(ownScore === 0 ? 'error' : 'warn', 'BETTER_TEMPLATE', `Nội dung đề khớp "${best[0]}" hơn "${fig.template_id}".`);
  }

  // 2) Hình thuộc bài đang soạn? (lessonId: mã bài như 'L10-B09'; lessonTags: danh sách id mẫu cho phép)
  if (q.lessonId && tpl.lessons && tpl.lessons.length && !tpl.lessons.includes(q.lessonId)) {
    add('warn', 'OUT_OF_LESSON', `Mẫu "${fig.template_id}" thường không dùng cho bài ${q.lessonId}.`);
  }
  if (q.lessonTags && q.lessonTags.length && !q.lessonTags.includes(fig.template_id)) {
    add('warn', 'OUT_OF_LESSON', `Mẫu "${fig.template_id}" không gắn với bài đang chọn (${q.lessonTags.join(', ')}).`);
  }

  // 3) Số trên hình phải có trong đề (cùng đại lượng, đã đổi đơn vị)
  for (const [p, unit] of Object.entries(tpl.params || {})) {
    const label = fig.params ? fig.params[p] : undefined;
    const pl = parseLabel(label, unit);
    if (!pl || Number.isNaN(pl.v)) continue;
    const inStem = extractNumbers(text).map(n => toBase(n.value, n.unit)).filter(b => b.dim === pl.dim).map(b => b.v);
    if (inStem.length && !inStem.some(x => Math.abs(x - pl.v) <= 1e-6 * Math.max(1, Math.abs(x), Math.abs(pl.v)))) {
      add('error', 'PARAM_MISMATCH', `Hình ghi ${p} = ${String(label).trim()} nhưng đề nêu số khác cho cùng đại lượng.`);
    }
  }
  // 4) Đề nhắc "hình" nhưng hình lại không cần cho câu (hình thừa)
  if (!refers && own.length === 0) add('warn', 'UNNEEDED_FIGURE', 'Câu không nhắc đến hình và nội dung không cần hình.');

  const status = issues.some(i => i.level === 'error') ? 'error' : issues.length ? 'warn' : 'ok';
  const res = { status, issues };
  if (best[1] > 0 && best[0] !== fig.template_id) res.suggest = best[0];
  return res;
}

// Quy tắc xử lý trong app: error -> bỏ hình, đánh dấu "Cần duyệt"; warn -> giữ hình, hiện cảnh báo vàng.
function applyPolicy(q, templates) {
  const r = checkFigure(q, templates);
  if (r.status === 'error' && q.figure) return { ...q, figure: null, figureRejected: q.figure, figureCheck: r, needsReview: true };
  return { ...q, figureCheck: r, needsReview: r.status !== 'ok' };
}

module.exports = { TEMPLATES, REF_RE, DIM, extractNumbers, numbersWithUnit, parseLabel, toBase, paramValue, checkFigure, applyPolicy };
