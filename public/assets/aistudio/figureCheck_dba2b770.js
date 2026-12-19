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

// Lấy các số kèm đơn vị trong đề. Hỗ trợ số thập phân dùng dấu phẩy.
const UNIT_ALIASES = {
  deg: ['°', 'độ', 'º'], m: ['m', 'mét'], kg: ['kg'], 'm/s': ['m/s'], N: ['n', 'newton'],
  'N/m': ['n/m'], V: ['v', 'vôn'], A: ['a', 'ampe'], 'Ω': ['ω', 'ôm', 'ohm'], T: ['t'], C: ['c', 'μc', 'µc', 'nc']
};
function extractNumbers(text) {
  const out = [];
  const re = /(\d+(?:[.,]\d+)?)\s*(°|º|độ|m\/s|n\/m|kg|newton|mét|vôn|ampe|ôm|ohm|μc|µc|nc|ω|[mnvact])(?![a-zà-ỹ])/gi;
  let m;
  const t = String(text || '');
  while ((m = re.exec(t))) out.push({ value: parseFloat(m[1].replace(',', '.')), unit: m[2].toLowerCase() });
  return out;
}
function numbersWithUnit(text, unit) {
  const al = UNIT_ALIASES[unit] || [unit.toLowerCase()];
  return extractNumbers(text).filter(n => al.includes(n.unit)).map(n => n.value);
}
function paramValue(label) {
  const m = String(label == null ? '' : label).match(/-?\d+(?:[.,]\d+)?/);
  return m ? parseFloat(m[0].replace(',', '.')) : null;
}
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

  // 2) Hình thuộc bài đang soạn?
  if (q.lessonTags && q.lessonTags.length && !q.lessonTags.includes(fig.template_id)) {
    add('warn', 'OUT_OF_LESSON', `Mẫu "${fig.template_id}" không gắn với bài đang chọn (${q.lessonTags.join(', ')}).`);
  }

  // 3) Số trên hình phải có trong đề (cùng đơn vị)
  for (const [p, unit] of Object.entries(tpl.params)) {
    const label = fig.params ? fig.params[p] : undefined;
    const v = paramValue(label);
    if (v === null) continue;
    const inStem = numbersWithUnit(text, unit);
    if (inStem.length && !inStem.some(x => Math.abs(x - v) < 1e-9)) {
      add('error', 'PARAM_MISMATCH', `Hình ghi ${p} = ${label} nhưng đề nêu ${unit}: ${inStem.join(', ')}.`);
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

module.exports = { TEMPLATES, REF_RE, extractNumbers, numbersWithUnit, paramValue, checkFigure, applyPolicy };
