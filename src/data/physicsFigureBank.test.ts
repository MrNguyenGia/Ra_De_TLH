import test from 'node:test';
import assert from 'node:assert/strict';
import {
  coChuoiNhacDenHinh,
  kiemTraTinhDongNhatSoLieu,
  sinhTikZFreeFall,
  sinhTikZIncline,
  sinhTikZTwoVehicles,
  sinhTikZVtGraph,
  validateFreeFallParams,
  validateInclineParams,
  validateTwoVehiclesParams,
  validateVtGraphParams,
} from './physicsFigureBank.ts';
import { BO_CAU_HOI_VAT_LI_HINH_TIKZ } from './sampleQuestions.ts';
import {
  dongBoHinhVaFigure,
  kiemTraDanhSachCauHoiSauSinh,
} from '../utils/questionSchema.ts';
import { xuatDanhSachCauHoiTexHoanChinh } from '../utils/latexExporter.ts';

test('4 mẫu hình Vật lí sinh chính xác mã TikZ chuẩn với thông số mẫu', () => {
  const vt = sinhTikZVtGraph({
    points: [
      [0, 4],
      [4, 12],
      [8, 12],
      [14, 0],
    ],
    shade: [0, 8],
    t_unit: 's',
    v_unit: 'm/s',
  });
  assert.equal(
    vt,
    [
      '\\begin{tikzpicture}[>=Stealth, font=\\small]',
      '  \\def\\tu{0.55} \\def\\vu{0.26}',
      '  \\fill[blue!10] (0,0) -- (0,{4*\\vu}) -- ({4*\\tu},{12*\\vu}) -- ({8*\\tu},{12*\\vu}) -- ({8*\\tu},0) -- cycle;',
      '  \\draw[->] (-0.2,0) -- ({15.2*\\tu},0) node[right] {$t\\ (\\mathrm{s})$};',
      '  \\draw[->] (0,-0.2) -- (0,{14*\\vu}) node[above] {$v\\ (\\mathrm{m/s})$};',
      '  \\node[below left] at (0,0) {$O$};',
      '  \\draw[dashed, gray] (0,{12*\\vu}) -- ({4*\\tu},{12*\\vu});',
      '  \\draw[dashed, gray] ({4*\\tu},0) -- ({4*\\tu},{12*\\vu});',
      '  \\draw[dashed, gray] ({8*\\tu},0) -- ({8*\\tu},{12*\\vu});',
      '  \\draw[very thick, blue!70!black] (0,{4*\\vu}) -- ({4*\\tu},{12*\\vu}) -- ({8*\\tu},{12*\\vu}) -- ({14*\\tu},0);',
      '  \\foreach \\x in {4,8,14} { \\draw ({\\x*\\tu},0.07) -- ({\\x*\\tu},-0.07) node[below] {$\\x$}; }',
      '  \\foreach \\y in {4,12} { \\draw (0.07,{\\y*\\vu}) -- (-0.07,{\\y*\\vu}) node[left] {$\\y$}; }',
      '\\end{tikzpicture}',
    ].join('\n'),
  );

  const ff = sinhTikZFreeFall({
    h_label: 'h',
    v0_label: 'v_0=0',
    show_g: true,
  });
  assert.equal(
    ff,
    [
      '\\begin{tikzpicture}[>=Stealth, font=\\small]',
      '  \\def\\H{3.4}',
      '  \\fill[pattern=north east lines, pattern color=gray] (-1.2,-0.25) rectangle (1.2,0);',
      '  \\draw[thick] (-1.2,0) -- (1.2,0);',
      '  \\draw[fill=orange!60] (0,{\\H+0.2}) circle (0.2);',
      '  \\node[right] at (0.35,{\\H+0.2}) {$v_0=0$};',
      '  \\draw[<->] (-0.9,0) -- (-0.9,{\\H+0.2}) node[midway, left] {$h$};',
      '  \\draw[dashed, gray] (-0.9,{\\H+0.2}) -- (-0.25,{\\H+0.2});',
      '  \\draw[->, thick, red!70!black] (0.7,{\\H-0.3}) -- (0.7,{\\H-1.5}) node[midway, right] {$\\vec g$};',
      '\\end{tikzpicture}',
    ].join('\n'),
  );

  const inc = sinhTikZIncline({
    angle_deg: 25,
    balls: [
      { dist: 5.0, label: 't=0', solid: true },
      { dist: 3.2, label: 't=2\\ \\mathrm{s}', solid: false },
    ],
    dimension: { from: 5.0, to: 3.2, label: '1\\ \\mathrm{m}' },
    acceleration: 'down',
  });
  assert.equal(
    inc,
    [
      '\\begin{tikzpicture}[>=Stealth, font=\\small]',
      '  \\def\\ang{25} \\def\\L{6}',
      '  \\coordinate (O) at (0,0);',
      '  \\coordinate (C) at ({\\L*cos(\\ang)},0);',
      '  \\coordinate (T) at ({\\L*cos(\\ang)},{\\L*sin(\\ang)});',
      '  \\draw[fill=gray!10] (O) -- (C) -- (T) -- cycle;',
      '  \\draw (1.3,0) arc[start angle=0, end angle=\\ang, radius=1.3];',
      '  \\node at ({1.75*cos(\\ang/2)},{1.75*sin(\\ang/2)}) {$\\alpha$};',
      '  \\begin{scope}[rotate=\\ang]',
      '    \\draw[thick] (O) -- (T);',
      '    \\draw[fill=orange!60] (5.0,0.22) circle (0.22);',
      '    \\draw[dashed, fill=orange!20] (3.2,0.22) circle (0.22);',
      '    \\node[above] at (5.0,0.5) {$t=0$};',
      '    \\node[above] at (3.2,0.5) {$t=2\\ \\mathrm{s}$};',
      '    \\draw[<->] (5.0,-0.3) -- (3.2,-0.3) node[midway, below] {$1\\ \\mathrm{m}$};',
      '    \\draw[->, thick, red!70!black] (4.6,1.35) -- (3.6,1.35) node[left] {$\\vec a$};',
      '  \\end{scope}',
      '\\end{tikzpicture}',
    ].join('\n'),
  );

  const tv = sinhTikZTwoVehicles({
    distance_label: '100\\ \\mathrm{m}',
    vehicles: [
      { at: 'A', dir: 'right', v_label: '\\vec v_{01}', a_label: '\\vec a_1' },
      { at: 'B', dir: 'left', v_label: 'v_{02}=0', a_label: '\\vec a_2' },
    ],
  });
  assert.equal(
    tv,
    [
      '\\begin{tikzpicture}[>=Stealth, font=\\small]',
      '  \\def\\d{10}',
      '  \\draw[thick] (-1.3,0) -- ({\\d+1.3},0);',
      '  \\draw[fill=blue!15] (-0.8,0.15) rectangle (0.8,0.65);',
      '  \\draw[fill=blue!15] (-0.35,0.65) rectangle (0.45,0.95);',
      '  \\draw[fill=white] (-0.45,0.15) circle (0.15) (0.45,0.15) circle (0.15);',
      '  \\draw[->, thick, red!70!black] (0.9,1.25) -- (2.5,1.25) node[midway, above] {$\\vec v_{01}$};',
      '  \\draw[->, thick, green!50!black] (0.9,0.55) -- (2.1,0.55) node[right] {$\\vec a_1$};',
      '  \\draw[fill=orange!20] ({\\d-0.8},0.15) rectangle ({\\d+0.8},0.65);',
      '  \\draw[fill=orange!20] ({\\d-0.45},0.65) rectangle ({\\d+0.35},0.95);',
      '  \\draw[fill=white] ({\\d-0.45},0.15) circle (0.15) ({\\d+0.45},0.15) circle (0.15);',
      '  \\node[above] at (\\d,1.0) {$v_{02}=0$};',
      '  \\draw[->, thick, green!50!black] ({\\d-0.9},0.55) -- ({\\d-2.1},0.55) node[left] {$\\vec a_2$};',
      '  \\draw[->] (-1.3,-1.0) -- ({\\d+1.6},-1.0) node[right] {$x$};',
      '  \\foreach \\x/\\n in {0/{O\\equiv A}, \\d/B} {',
      '    \\draw[dashed, gray] (\\x,0) -- (\\x,-1.0);',
      '    \\draw (\\x,-0.93) -- (\\x,-1.07) node[below] {$\\n$};',
      '  }',
      '  \\draw[<->] (0,-1.75) -- (\\d,-1.75) node[midway, fill=white, inner sep=2pt] {$100\\ \\mathrm{m}$};',
      '\\end{tikzpicture}',
    ].join('\n'),
  );
});

test('Hàm kiểm tra thông số từ chối dữ liệu sai quy tắc và phát hiện lệch số liệu', () => {
  assert.equal(
    validateVtGraphParams({
      points: [
        [0, 5],
        [6, 10],
        [4, 2],
      ],
      shade: null,
      t_unit: 's',
      v_unit: 'm/s',
    }).hopLe,
    false,
  );
  assert.equal(
    validateVtGraphParams({
      points: [
        [0, 5],
        [6, 10],
      ],
      shade: [0, 10],
      t_unit: 's',
      v_unit: 'm/s',
    }).hopLe,
    false,
  );
  assert.equal(
    validateFreeFallParams({ h_label: 'Độ cao', v0_label: 'v_0=0', show_g: true }).hopLe,
    false,
  );
  assert.equal(
    validateInclineParams({
      angle_deg: 75,
      balls: [{ dist: 4, label: 't=0', solid: true }],
      dimension: null,
      acceleration: 'down',
    }).hopLe,
    false,
  );
  assert.equal(
    validateTwoVehiclesParams({
      distance_label: '-50\\ \\mathrm{m}',
      vehicles: [{ at: 'A', dir: 'right' }],
    }).hopLe,
    false,
  );

  assert.equal(coChuoiNhacDenHinh('Cho đồ thị vận tốc như hình bên.'), true);
  assert.equal(coChuoiNhacDenHinh('Tính gia tốc của vật khi $t = 3\\text{ s}$.'), false);

  assert.equal(
    kiemTraTinhDongNhatSoLieu(
      'Hai xe cách nhau 100 m chuyển động ngược chiều.',
      'two_vehicles',
      {
        distance_label: '50\\ \\mathrm{m}',
        vehicles: [
          { at: 'A', dir: 'right', v_label: 'v_{01}' },
          { at: 'B', dir: 'left', v_label: 'v_{02}' },
        ],
      },
    ).hopLe,
    false,
  );
});

test('Hậu kiểm tra đề phát hiện câu nhắc hình thiếu figure và bộ đề Vật lí 4 câu đạt chuẩn', () => {
  const broken = dongBoHinhVaFigure({
    id: 'q_missing_fig',
    dang: 'nhieu_lua_chon',
    mucDo: 'Thông hiểu',
    noiDung: 'Cho đồ thị vận tốc như hình bên. Tìm quãng đường vật đi được.',
    phuongAn: ['10 m', '20 m', '30 m', '40 m'],
    dapAn: 'A',
    loiGiai: '...',
    hinh: null,
  });
  const errors = kiemTraDanhSachCauHoiSauSinh([broken]);
  assert.equal(errors.length, 1);
  assert.match(errors[0].lyDo, /chưa có figure hợp lệ/);

  const physicsErrors = kiemTraDanhSachCauHoiSauSinh(BO_CAU_HOI_VAT_LI_HINH_TIKZ);
  assert.deepEqual(physicsErrors, []);

  const tex = xuatDanhSachCauHoiTexHoanChinh(
    BO_CAU_HOI_VAT_LI_HINH_TIKZ,
    'ĐỀ KIỂM TRA VẬT LÍ 10 - ĐỘNG HỌC',
  );
  assert.ok(tex.startsWith('% !TEX program = xelatex'));
  assert.match(tex, /\\usepackage\{tikz\}/);
  assert.match(tex, /\\usetikzlibrary\{arrows\.meta,calc,patterns/);
  assert.equal(tex.includes('pgfplots'), false);
  // Mặc định là chế độ Tự động: mọi câu có hình đi qua \QLayout (TeX tự chọn cạnh chữ / dưới đề).
  assert.match(tex.split('\\begin{document}')[1], /\\QLayout\{auto\}\{/);
  assert.match(tex, /\\begin\{tikzpicture\}/);
});
