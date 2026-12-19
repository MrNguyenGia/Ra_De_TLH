import type { CauHoi } from '../types/exam.ts';
import { dongBoHinhVaFigure } from '../utils/questionSchema.ts';

const RAW_BO_CAU_HOI_MAU: CauHoi[] = [
  {
    id: 'mau_toan_1',
    dang: 'nhieu_lua_chon',
    mucDo: 'Thông hiểu',
    noiDung:
      'Cho hàm số bậc hai $y = x^2 - 2x - 3$ có đồ thị $(P)$ như hình bên. Tọa độ đỉnh $I$ của parabol $(P)$ là:',
    phuongAn: ['$I(1; -4)$', '$I(-1; 0)$', '$I(1; -3)$', '$I(2; -3)$'],
    dapAn: 'A',
    loiGiai:
      'Hoành độ đỉnh là $x_I = -\\frac{b}{2a} = -\\frac{-2}{2 \\cdot 1} = 1$. Thay vào hàm số ta được $y_I = 1^2 - 2(1) - 3 = -4$. Vậy đỉnh là $I(1; -4)$.',
    hinh: {
      maMau: 'TOAN_PARABOL',
      placement: 'right',
      thongSo: {
        a: 1,
        b: -2,
        c: -3,
        xMin: -2,
        xMax: 4,
        tenHam: 'y = x^2 - 2x - 3',
      },
    },
  },
  {
    id: 'mau_li_1',
    dang: 'dung_sai',
    mucDo: 'Vận dụng',
    noiDung:
      'Cho mạch điện kín gồm nguồn điện có suất điện động $E = 12\\text{ V}$, điện trở trong $r = 1\\,\\Omega$ mắc nối tiếp với hai điện trở $R_1 = 3\\,\\Omega$ và $R_2 = 2\\,\\Omega$ như sơ đồ. Xét tính đúng/sai của các phát biểu sau:',
    phuongAn: [
      'a) Điện trở tương đương của mạch ngoài là $R_N = 5\\,\\Omega$.',
      'b) Cường độ dòng điện chạy trong mạch chính là $I = 2\\text{ A}$.',
      'c) Hiệu điện thế hai đầu mạch ngoài bằng $12\\text{ V}$.',
      'd) Công suất tỏa nhiệt trên điện trở $R_1$ là $P_1 = 12\\text{ W}$.',
    ],
    dapAn: 'a: Đúng, b: Đúng, c: Sai, d: Đúng',
    loiGiai:
      'Mạch ngoài gồm $R_1$ nối tiếp $R_2$ nên $R_N = R_1 + R_2 = 3 + 2 = 5\\,\\Omega$ (ý a đúng). Cường độ dòng điện mạch chính $I = \\frac{E}{R_N + r} = \\frac{12}{5 + 1} = 2\\text{ A}$ (ý b đúng). Hiệu điện thế mạch ngoài $U_N = I \\cdot R_N = 2 \\cdot 5 = 10\\text{ V} \\neq 12\\text{ V}$ (ý c sai). Công suất trên $R_1$ là $P_1 = I^2 R_1 = 2^2 \\cdot 3 = 12\\text{ W}$ (ý d đúng).',
    hinh: {
      maMau: 'LI_MACH_DIEN_NOI_TIEP',
      placement: 'below',
      thongSo: {
        suatDienDong: 12,
        dienTroTrong: 1,
        r1: 3,
        r2: 2,
        coAmpeKe: true,
      },
    },
  },
  {
    id: 'mau_hoa_1',
    dang: 'tra_loi_ngan',
    mucDo: 'Vận dụng',
    noiDung:
      'Chuẩn độ $25\\text{ mL}$ dung dịch $\\ce{HCl}$ chưa biết nồng độ bằng dung dịch $\\ce{NaOH}$ $0{,}1\\text{ M}$. Đồ thị chuẩn độ ghi nhận điểm tương đương tại thể tích $V_{\\text{NaOH}} = 25\\text{ mL}$. Tính nồng độ mol của dung dịch $\\ce{HCl}$ ban đầu (theo đơn vị $\\text{mol/L}$).',
    phuongAn: [],
    dapAn: '0,1',
    loiGiai:
      'Phương trình phản ứng chuẩn độ: $\\ce{HCl + NaOH -> NaCl + H2O}$. Tại điểm tương đương: $n_{\\ce{HCl}} = n_{\\ce{NaOH}} \\Rightarrow C_{\\ce{HCl}} \\cdot V_{\\ce{HCl}} = C_{\\ce{NaOH}} \\cdot V_{\\ce{NaOH}} \\Rightarrow C_{\\ce{HCl}} = \\frac{0{,}1 \\cdot 25}{25} = 0{,}1\\text{ M}$.',
    hinh: {
      maMau: 'HOA_DO_THI_CHUAN_DO',
      placement: 'right',
      thongSo: {
        vTuongDuong: 25,
        pHBanDau: 1.5,
        pHTuongDuong: 7,
        pHCucDai: 12.5,
        nhanTrucX: 'NaOH',
      },
    },
  },
  {
    id: 'mau_hoa_2',
    dang: 'tu_luan',
    mucDo: 'Thông hiểu',
    noiDung:
      'Cho sơ đồ chuyển hóa các hợp chất của sắt như hình vẽ. Hãy viết các phương trình hóa học hoàn thành chuỗi phản ứng (1), (2), (3), ghi rõ điều kiện phản ứng nếu có.',
    phuongAn: [],
    dapAn:
      '(1) $\\ce{Fe + 2HCl -> FeCl2 + H2 ^}$; (2) $\\ce{FeCl2 + 2NaOH -> Fe(OH)2 v + 2NaCl}$; (3) $\\ce{4Fe(OH)2 + O2 ->[t^\\circ] 2Fe2O3 + 4H2O}$.',
    loiGiai:
      'Các bước chuyển hóa gồm:\n(1) Sắt tác dụng với dung dịch acid loãng: $\\ce{Fe + 2HCl -> FeCl2 + H2 ^}$\n(2) Muối sắt(II) tác dụng với dung dịch kiềm: $\\ce{FeCl2 + 2NaOH -> Fe(OH)2 v + 2NaCl}$\n(3) Nung $\\ce{Fe(OH)2}$ trong không khí thu được $\\ce{Fe2O3}$: $\\ce{4Fe(OH)2 + O2 ->[t^\\circ] 2Fe2O3 + 4H2O}$.',
    hinh: {
      maMau: 'HOA_CHUOI_PHAN_UNG',
      placement: 'below',
      thongSo: {
        chat1: 'Fe',
        chat2: 'FeCl2',
        chat3: 'Fe(OH)2',
        chat4: 'Fe2O3',
        dieuKien1: '+ HCl',
        dieuKien2: '+ NaOH',
        dieuKien3: 't°, O₂',
      },
    },
  },
];

export const BO_CAU_HOI_MAU: CauHoi[] = RAW_BO_CAU_HOI_MAU.map((q) =>
  dongBoHinhVaFigure({
    ...q,
    kiemDinh: {
      trangThai: 'khop',
      dapAnKiemDinh: q.dapAn,
      loiGiaiKiemDinh: q.loiGiai,
      thoiGian: '2026-12-15T00:00:00.000Z',
    },
  }),
);

const RAW_BO_CAU_HOI_VAT_LI_HINH_TIKZ: CauHoi[] = [
  {
    id: 'vl_tikz_free_fall',
    dang: 'nhieu_lua_chon',
    mucDo: 'Thông hiểu',
    lessonId: 'L10-B10',
    noiDung:
      'Một vật được thả rơi tự do không vận tốc ban đầu ($v_0 = 0\\text{ m/s}$) từ độ cao $h = 45\\text{ m}$ xuống mặt đất (như hình bên). Lấy $g = 10\\text{ m/s}^2$. Thời gian vật rơi tới mặt đất và vận tốc khi chạm đất lần lượt là:',
    phuongAn: [
      '$3\\text{ s}$ và $30\\text{ m/s}$',
      '$4{,}5\\text{ s}$ và $45\\text{ m/s}$',
      '$3\\text{ s}$ và $15\\text{ m/s}$',
      '$9\\text{ s}$ và $90\\text{ m/s}$',
    ],
    dapAn: 'A',
    loiGiai:
      'Thời gian rơi tự do là $t = \\sqrt{\\frac{2h}{g}} = \\sqrt{\\frac{2 \\cdot 45}{10}} = 3\\text{ s}$. Vận tốc khi chạm đất là $v = gt = 10 \\cdot 3 = 30\\text{ m/s}$.',
    hinh: {
      maMau: 'free_fall',
      placement: 'right',
      thongSo: {
        h_label: '45 m',
        v0_label: '0',
        show_g: true,
      },
    },
  },
  {
    id: 'vl_tikz_vt_graph',
    dang: 'dung_sai',
    mucDo: 'Vận dụng',
    lessonId: 'L10-B08',
    noiDung:
      'Một vật chuyển động thẳng biến đổi trên trục $Ox$ có đồ thị vận tốc - thời gian $(v - t)$ như hình vẽ. Xét tính đúng/sai của các phát biểu sau:',
    phuongAn: [
      'a) Trong $4\\text{ s}$ đầu tiên, vật chuyển động thẳng nhanh dần đều với gia tốc $a_1 = 2\\text{ m/s}^2$.',
      'b) Từ $t = 4\\text{ s}$ đến $t = 8\\text{ s}$, vật chuyển động thẳng đều với vận tốc $12\\text{ m/s}$.',
      'c) Quãng đường vật đi được trong $8\\text{ s}$ đầu tiên (phần tô màu trên đồ thị) bằng $80\\text{ m}$.',
      'd) Gia tốc của vật trong giai đoạn từ $t = 8\\text{ s}$ đến $t = 14\\text{ s}$ là $-2\\text{ m/s}^2$.',
    ],
    dapAn: 'a: Đúng, b: Đúng, c: Đúng, d: Đúng',
    loiGiai:
      'Trong $4\\text{ s}$ đầu: $a_1 = \\frac{12 - 4}{4 - 0} = 2\\text{ m/s}^2$ (a đúng). Giai đoạn $4\\text{ s} \\to 8\\text{ s}$: đồ thị nằm ngang $v = 12\\text{ m/s}$ (b đúng). Diện tích phần tô màu là $S = \\frac{4+12}{2}\\cdot 4 + 12\\cdot 4 = 32 + 48 = 80\\text{ m}$ (c đúng). Từ $8\\text{ s}$ đến $14\\text{ s}$: $a_3 = \\frac{0 - 12}{14 - 8} = -2\\text{ m/s}^2$ (d đúng).',
    hinh: {
      maMau: 'vt_graph',
      placement: 'below',
      thongSo: {
        points: '0,4;4,12;8,12;14,0',
        shade: true,
        xl: '$t\\,(\\mathrm{s})$',
        yl: '$v\\,(\\mathrm{m/s})$',
      },
    },
  },
  {
    id: 'vl_tikz_incline',
    dang: 'tra_loi_ngan',
    mucDo: 'Vận dụng',
    lessonId: 'L10-B15',
    noiDung:
      'Một viên bi bắt đầu trượt nhanh dần đều không vận tốc đầu từ đỉnh một mặt phẳng nghiêng góc $25^\\circ$ so với phương ngang (hình bên). Sau thời gian $t = 2\\text{ s}$, viên bi đi được quãng đường $s = 1\\text{ m}$. Tính độ lớn gia tốc của viên bi trên mặt phẳng nghiêng (theo đơn vị $\\text{m/s}^2$).',
    phuongAn: [],
    dapAn: '0,5',
    loiGiai:
      'Áp dụng công thức quãng đường trong chuyển động thẳng nhanh dần đều không vận tốc đầu: $s = \\frac{1}{2}at^2 \\Rightarrow a = \\frac{2s}{t^2} = \\frac{2 \\cdot 1}{2^2} = 0{,}5\\text{ m/s}^2$.',
    hinh: {
      maMau: 'incline',
      placement: 'right',
      thongSo: {
        angle: '25',
        mass: '',
        show_forces: false,
        friction: false,
        pull: '',
      },
    },
  },
  {
    id: 'vl_tikz_two_vehicles',
    dang: 'tu_luan',
    mucDo: 'Vận dụng',
    lessonId: 'L10-B09',
    noiDung:
      'Hai ô tô đồng thời xuất phát tại hai điểm $A$ và $B$ cách nhau $100\\text{ m}$ chuyển động ngược chiều nhau trên cùng một đường thẳng (như sơ đồ). Xe tại $A$ có vận tốc ban đầu $v_{01} = 10\\text{ m/s}$ và chuyển động nhanh dần đều với gia tốc $a_1 = 2\\text{ m/s}^2$. Xe tại $B$ bắt đầu chuyển động nhanh dần đều không vận tốc đầu ($v_{02} = 0\\text{ m/s}$) với gia tốc $a_2 = 2\\text{ m/s}^2$. Chọn gốc tọa độ tại $A$, chiều dương từ $A$ đến $B$, gốc thời gian lúc xuất phát. Viết phương trình tọa độ của hai xe và xác định thời điểm hai xe gặp nhau.',
    phuongAn: [],
    dapAn: '$t = 5\\text{ s}$ (cách $A$ $75\\text{ m}$)',
    loiGiai:
      'Phương trình tọa độ hai xe: $x_1 = 10t + t^2\\ (\\text{m})$ và $x_2 = 100 - t^2\\ (\\text{m})$. Khi hai xe gặp nhau: $x_1 = x_2 \\Leftrightarrow 10t + t^2 = 100 - t^2 \\Leftrightarrow 2t^2 + 10t - 100 = 0 \\Leftrightarrow t^2 + 5t - 50 = 0$. Nghiệm dương là $t = 5\\text{ s}$; vị trí gặp cách $A$ một đoạn $x_1 = 10\\cdot 5 + 5^2 = 75\\text{ m}$.',
    hinh: {
      maMau: 'two_vehicles',
      placement: 'below',
      thongSo: {
        vA: '10 m/s',
        vB: '0 m/s',
        gap: '100 m',
      },
    },
  },
];

export const BO_CAU_HOI_VAT_LI_HINH_TIKZ: CauHoi[] =
  RAW_BO_CAU_HOI_VAT_LI_HINH_TIKZ.map((q) =>
    dongBoHinhVaFigure({
      ...q,
      kiemDinh: {
        trangThai: 'khop',
        dapAnKiemDinh: q.dapAn,
        loiGiaiKiemDinh: q.loiGiai,
        thoiGian: '2026-12-15T00:00:00.000Z',
      },
    }),
  );
