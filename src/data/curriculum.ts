import type { LopHoc, MonHoc } from '../types/exam.ts';

export const DANH_SACH_MON: MonHoc[] = ['Toán', 'Vật lí', 'Hóa học'];

export const DANH_SACH_LOP: LopHoc[] = [
  'Lớp 6',
  'Lớp 7',
  'Lớp 8',
  'Lớp 9',
  'Lớp 10',
  'Lớp 11',
  'Lớp 12',
];

export const CHU_DE_GOI_Y: Record<MonHoc, Record<LopHoc, string[]>> = {
  Toán: {
    'Lớp 6': ['Ước và bội', 'Phân số và số thập phân', 'Hình học phẳng trực quan'],
    'Lớp 7': ['Tỉ lệ thức', 'Tam giác bằng nhau', 'Biểu thức đại số'],
    'Lớp 8': ['Hằng đẳng thức đáng nhớ', 'Hàm số bậc nhất', 'Định lí Thalès và tam giác đồng dạng'],
    'Lớp 9': ['Phương trình bậc hai và Parabol', 'Hệ thức lượng trong tam giác vuông', 'Đường tròn và tiếp tuyến'],
    'Lớp 10': ['Hàm số bậc hai và đồ thị Parabol', 'Vectơ và tích vô hướng', 'Hệ thức lượng trong tam giác'],
    'Lớp 11': ['Hàm số lượng giác', 'Cấp số cộng và cấp số nhân', 'Quan hệ vuông góc trong không gian'],
    'Lớp 12': ['Ứng dụng đạo hàm khảo sát hàm số', 'Nguyên hàm và tích phân', 'Hình học không gian và hình chóp'],
  },
  'Vật lí': {
    'Lớp 6': ['Đo chiều dài, khối lượng, thời gian', 'Các dạng năng lượng'],
    'Lớp 7': ['Tốc độ và đồ thị quãng đường - thời gian', 'Âm thanh và ánh sáng'],
    'Lớp 8': ['Khối lượng riêng và áp suất', 'Mạch điện đơn giản'],
    'Lớp 9': ['Khúc xạ ánh sáng và thấu kính hội tụ', 'Định luật Ohm cho đoạn mạch nối tiếp'],
    'Lớp 10': ['Chuyển động thẳng biến đổi đều', 'Các định luật Newton và mặt phẳng nghiêng', 'Công và cơ năng'],
    'Lớp 11': ['Dao động điều hòa - Con lắc lò xo', 'Sóng cơ và giao thoa sóng', 'Định luật Ohm cho toàn mạch điện kín'],
    'Lớp 12': ['Vật lí nhiệt và khí lí tưởng', 'Từ trường và cảm ứng điện từ', 'Vật lí hạt nhân'],
  },
  'Hóa học': {
    'Lớp 6': ['Chất và sự biến đổi của chất', 'Hỗn hợp và tách chất'],
    'Lớp 7': ['Nguyên tử và bảng tuần hoàn', 'Liên kết hóa học'],
    'Lớp 8': ['Phản ứng hóa học và bảo toàn khối lượng', 'Acid - Base - Oxide - Muối'],
    'Lớp 9': ['Kim loại và dãy hoạt động hóa học', 'Hydrocarbon và dẫn xuất đơn giản'],
    'Lớp 10': ['Cấu tạo nguyên tử và lớp vỏ electron', 'Liên kết hóa học và biến thiên enthalpy', 'Tốc độ phản ứng'],
    'Lớp 11': ['Cân bằng hóa học và chuẩn độ Acid - Base', 'Nitrogen và Sulfur', 'Đại cương hóa học hữu cơ'],
    'Lớp 12': ['Ester - Lipid và xà phòng', 'Pin điện hóa và điện phân', 'Đại cương về kim loại'],
  },
};
