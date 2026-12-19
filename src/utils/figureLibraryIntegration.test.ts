import test from 'node:test';
import assert from 'node:assert/strict';
import {
  forLesson as figureLibraryForLesson,
  ids as figureLibraryIds,
} from '../lib/figureLibrary.js';
import {
  applyQuestionFigurePolicy,
  checkQuestionFigure,
  getFigureLibraryCheckTemplates,
  renderFigureSafe,
} from './figureCheckAdapter.ts';
import {
  taoBoFileLaTeXChoDanhSach,
  taoDuLieuFormOverleaf,
  xuatDanhSachCauHoiTexHoanChinh,
} from './latexExporter.ts';
import { CUSTOM_TIKZ_CODE, type CauHoi } from '../types/exam.ts';
import { chuanHoaDanhSachCauHoi } from './questionSchema.ts';

test('FigureLibrary có đủ 116 mẫu và forLesson("L10-B19") lọc đúng bài Lực cản - lực nâng', () => {
  assert.equal(figureLibraryIds().length, 116);
  const b19Ids = figureLibraryForLesson('L10-B19');
  assert.ok(b19Ids.includes('drag_lift'));
  assert.ok(b19Ids.includes('terminal_velocity_graph'));
  assert.equal(b19Ids.includes('incline'), false);
  assert.equal(b19Ids.includes('pendulum'), false);
});

test('checkQuestionFigure & applyQuestionFigurePolicy chặn mẫu lệch từ khóa (con lắc lò xo vs collision)', () => {
  const figTemplates = getFigureLibraryCheckTemplates();
  const q: Partial<CauHoi> = {
    id: 'q_spring_wrong_tpl',
    dang: 'nhieu_lua_chon',
    mucDo: 'Thông hiểu',
    lessonId: 'L11-B01',
    noiDung: 'Một con lắc lò xo nằm ngang có độ cứng $k = 100\\text{ N/m}$ dao động điều hòa như hình bên.',
    phuongAn: ['10 s', '20 s', '30 s', '40 s'],
    dapAn: 'A',
    loiGiai: 'Áp dụng công thức con lắc lò xo.',
    figure: {
      template_id: 'collision',
      params: { m1: '2 kg', m2: '1 kg' },
      placement: 'below',
    },
    hinh: {
      maMau: 'collision',
      thongSo: { m1: '2 kg', m2: '1 kg' },
      placement: 'below',
    },
  };

  const checked = checkQuestionFigure(q, ['spring_oscillator', 'pendulum'], [], figTemplates);
  assert.equal(checked.status, 'error');
  assert.equal(checked.code, 'KEYWORD_MISMATCH');

  const applied = applyQuestionFigurePolicy(q, ['spring_oscillator', 'pendulum'], [], figTemplates);
  assert.equal(applied.figure, null);
  assert.equal(applied.hinh, null);
  assert.equal(applied.needsReview, true);
});

test('checkQuestionFigure quy đổi đơn vị độ dài: 20 cm khớp 0,2 m và báo lỗi với 25 cm', () => {
  const figTemplates = getFigureLibraryCheckTemplates();

  const matchQ: Partial<CauHoi> = {
    noiDung:
      'Một lò xo có chiều dài tự nhiên l0 = 20 cm, khi treo vật khối lượng m = 200 g thì dãn thêm 4 cm như hình vẽ.',
    phuongAn: [],
    loiGiai: 'Chiều dài tự nhiên 0,2 m.',
    figure: {
      template_id: 'spring_hooke',
      params: { l0: '0,2 m', dl: '4 cm', m: '200 g' },
      placement: 'right',
    },
  };
  const matchRes = checkQuestionFigure(matchQ, ['spring_hooke'], [], figTemplates);
  assert.equal(matchRes.status, 'ok');

  const mismatchQ: Partial<CauHoi> = {
    ...matchQ,
    figure: {
      template_id: 'spring_hooke',
      params: { l0: '25 cm', dl: '4 cm', m: '200 g' },
      placement: 'right',
    },
  };
  const mismatchRes = checkQuestionFigure(mismatchQ, ['spring_hooke'], [], figTemplates);
  assert.equal(mismatchRes.status, 'error');
  assert.equal(mismatchRes.code, 'PARAM_MISMATCH');
});

test('renderFigureSafe bắt lỗi mã mẫu hoặc tham số lạ mà không ném ngoại lệ', () => {
  const badTpl = renderFigureSafe('non_existent_tpl', {});
  assert.equal(badTpl.ok, false);

  const badParam = renderFigureSafe('free_fall', { invalid_key_xyz: 123 });
  assert.equal(badParam.ok, false);

  const okRender = renderFigureSafe('incline', { angle: 30, mass: '2,5 kg' });
  assert.equal(okRender.ok, true);
  if (okRender.ok) {
    assert.ok(okRender.tikz.includes('\\begin{tikzpicture}'));
  }
});

test('LaTeX exporter chèn PRELUDE một lần, gắn %% CAN DUYET và xuất Overleaf engine=xelatex', () => {
  const questions: CauHoi[] = [
    {
      id: 'q_lib_1',
      dang: 'nhieu_lua_chon',
      mucDo: 'Thông hiểu',
      lessonId: 'L10-B15',
      noiDung: 'Vật nặng $m = 2{,}5\\text{ kg}$ trượt trên mặt phẳng nghiêng góc $30^\\circ$ như hình bên.',
      phuongAn: ['1 N', '2 N', '3 N', '4 N'],
      dapAn: 'A',
      loiGiai: 'Chiếu lên phương mặt nghiêng.',
      hinh: {
        maMau: 'incline',
        thongSo: { angle: 30, mass: '2,5 kg' },
        placement: 'right',
      },
      figure: {
        template_id: 'incline',
        params: { angle: 30, mass: '2,5 kg' },
        placement: 'right',
      },
    },
    {
      id: 'q_custom_review',
      dang: 'tu_luan',
      mucDo: 'Vận dụng',
      noiDung: 'Vẽ sơ đồ minh họa hệ cơ học tự thiết kế.',
      phuongAn: [],
      dapAn: 'Xem lời giải.',
      loiGiai: 'Phân tích lực tác dụng.',
      figure_note: 'Cần kiểm tra lại tỉ lệ mũi tên lực.',
      needsReview: true,
      hinh: {
        maMau: CUSTOM_TIKZ_CODE,
        thongSo: {},
        placement: 'below',
        maTikZTuViet: '\\begin{tikzpicture}\\draw[fv] (0,0) -- (2,0);\\end{tikzpicture}',
        canDuyet: true,
      },
    },
  ];

  const tex = xuatDanhSachCauHoiTexHoanChinh(questions, 'ĐỀ KIỂM TRA VẬT LÍ');
  assert.ok(tex.startsWith('% !TEX program = xelatex'));
  assert.ok(tex.includes('\\usepackage{fontspec}'));
  assert.ok(tex.includes('\\tikzset{'));
  assert.ok(tex.includes('fv/.style='));
  assert.ok(tex.includes('decorations.pathmorphing'));
  assert.ok(tex.includes('%% CAN DUYET'));
  // Preamble \tikzset{ must appear strictly once
  assert.equal(tex.split('\\tikzset{').length - 1, 1);

  const files = taoBoFileLaTeXChoDanhSach(questions, 'ĐỀ KIỂM TRA VẬT LÍ');
  const fields = taoDuLieuFormOverleaf(files);
  assert.ok(fields.some((f) => f.name === 'engine' && f.value === 'xelatex'));
  assert.ok(fields.some((f) => f.name === 'main_document' && f.value === 'main.tex'));
});

test('chuanHoaDanhSachCauHoi đồng bộ figure và giữ lại figure_note + needsReview', () => {
  const normalized = chuanHoaDanhSachCauHoi([
    {
      dang: 'nhieu_lua_chon',
      mucDo: 'Nhận biết',
      noiDung: 'Câu hỏi chưa có mẫu phù hợp.',
      phuongAn: ['A', 'B', 'C', 'D'],
      dapAn: 'A',
      loiGiai: 'Giải thích.',
      figure_note: 'Cần bổ sung sơ đồ mạch cầu.',
      figure: {
        template_id: 'NONE',
        paramsJson: '{}',
        placement: 'below',
      },
    },
  ]);

  assert.equal(normalized.length, 1);
  assert.equal(normalized[0].hinh, null);
  assert.equal(normalized[0].figure, null);
  assert.equal(normalized[0].figure_note, 'Cần bổ sung sơ đồ mạch cầu.');
});
