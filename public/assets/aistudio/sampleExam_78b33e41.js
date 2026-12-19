module.exports = {
  meta: { soGD: 'SỞ GD&ĐT THANH HÓA', truong: 'TRƯỜNG THPT LÊ VĂN HƯU', tenDe: 'Kiểm tra cuối học kì I', namHoc: 'Năm học 2026 – 2027',
          monLop: 'Môn: Vật lí – Lớp 10', thoiGian: 'Thời gian làm bài: 45 phút, không kể thời gian phát đề', loaiDe: 'ĐỀ CHÍNH THỨC', maDe: '101' },
  parts: [
    { type: 'mcq', points: 3, questions: [
      { stem: 'Một vật rơi tự do từ độ cao $45\\,\\mathrm{m}$ xuống đất, lấy $g = 10\\,\\mathrm{m/s^2}$. Thời gian rơi của vật là',
        options: ['$2\\,\\mathrm{s}$', '$3\\,\\mathrm{s}$', '$4{,}5\\,\\mathrm{s}$', '$9\\,\\mathrm{s}$'], answer: 'B',
        figure: { template_id: 'free_fall', params: { h_label: '45 m' } },
        solution: 'Từ $h=\\dfrac12 gt^2$ suy ra $t=\\sqrt{\\dfrac{2h}{g}}=\\sqrt{\\dfrac{2\\cdot 45}{10}}=3\\,\\mathrm{s}$.' },
      { stem: 'Đại lượng vật lí nào sau đây là đại lượng vectơ?',
        options: ['Quãng đường đi được.', 'Tốc độ trung bình.', 'Độ dịch chuyển.', 'Thời gian chuyển động.'], answer: 'C',
        solution: 'Độ dịch chuyển có độ lớn, phương và chiều nên là đại lượng vectơ.' },
      { stem: 'Một vật khối lượng $2\\,\\mathrm{kg}$ đặt trên mặt phẳng nghiêng góc $30^\\circ$ so với phương ngang. Thành phần của trọng lực song song với mặt phẳng nghiêng có độ lớn bằng (lấy $g=10\\,\\mathrm{m/s^2}$)',
        options: ['$10\\,\\mathrm{N}$', '$17{,}3\\,\\mathrm{N}$', '$20\\,\\mathrm{N}$', '$5\\,\\mathrm{N}$'], answer: 'A',
        figure: { template_id: 'incline', params: { angle: '30', mass: '2 kg' } },
        solution: '$P_x = mg\\sin\\alpha = 2\\cdot 10\\cdot \\sin 30^\\circ = 10\\,\\mathrm{N}$.' },
      { stem: 'Hai lực đồng quy có độ lớn $3\\,\\mathrm{N}$ và $4\\,\\mathrm{N}$ vuông góc với nhau. Hợp lực của chúng có độ lớn là',
        options: ['$1\\,\\mathrm{N}$', '$5\\,\\mathrm{N}$', '$7\\,\\mathrm{N}$', '$12\\,\\mathrm{N}$'], answer: 'B',
        solution: '$F=\\sqrt{F_1^2+F_2^2}=\\sqrt{3^2+4^2}=5\\,\\mathrm{N}$.' },
      { stem: 'Phát biểu nào sau đây về chuyển động thẳng đều là đúng khi nói về mối quan hệ giữa độ dịch chuyển và thời gian?',
        options: ['Độ dịch chuyển tỉ lệ thuận với thời gian chuyển động của vật.', 'Độ dịch chuyển tỉ lệ nghịch với thời gian chuyển động của vật.', 'Độ dịch chuyển không đổi theo thời gian.', 'Độ dịch chuyển tỉ lệ với bình phương thời gian.'], answer: 'A',
        solution: 'Với chuyển động thẳng đều, $d=vt$ nên $d$ tỉ lệ thuận với $t$.' }
    ] },
    { type: 'tf', points: 2, questions: [
      { stem: 'Một lò xo có chiều dài tự nhiên $10\\,\\mathrm{cm}$; khi treo vật $200\\,\\mathrm{g}$ lò xo dài $14\\,\\mathrm{cm}$ (lấy $g=10\\,\\mathrm{m/s^2}$). Xét tính đúng sai của các phát biểu sau:',
        figure: { template_id: 'spring_hooke', params: { l0: '10 cm', dl: '4 cm', m: '200 g' } },
        items: [ { text: 'Độ biến dạng của lò xo là $4\\,\\mathrm{cm}$.', truth: true }, { text: 'Lực đàn hồi của lò xo có độ lớn $2\\,\\mathrm{N}$.', truth: true },
                 { text: 'Độ cứng của lò xo là $20\\,\\mathrm{N/m}$.', truth: false }, { text: 'Nếu treo thêm vật thì lò xo luôn tuân theo định luật Hooke.', truth: false } ],
        solution: 'Độ biến dạng $\\Delta\\ell=14-10=4\\,\\mathrm{cm}$; $F=P=mg=2\\,\\mathrm{N}$; $k=F/\\Delta\\ell=2/0{,}04=50\\,\\mathrm{N/m}$. Định luật Hooke chỉ đúng trong giới hạn đàn hồi.' },
      { stem: 'Đồ thị vận tốc – thời gian của một xe chuyển động thẳng như hình bên. Xét các phát biểu:',
        figure: { template_id: 'vt_graph', params: { points: '0,0;4,8;10,8;14,0' } },
        items: [ { text: 'Trong $4\\,\\mathrm{s}$ đầu xe chuyển động nhanh dần đều.', truth: true }, { text: 'Gia tốc trong $4\\,\\mathrm{s}$ đầu là $2\\,\\mathrm{m/s^2}$.', truth: true },
                 { text: 'Từ giây $4$ đến giây $10$ xe đứng yên.', truth: false }, { text: 'Quãng đường xe đi được trong $14\\,\\mathrm{s}$ là $88\\,\\mathrm{m}$.', truth: true } ],
        solution: 'Quãng đường là diện tích hình thang: $\\dfrac{(14+6)\\cdot 8}{2}=80\\,\\mathrm{m}$, nên ý d) đúng theo diện tích $=80$.' }
    ] },
    { type: 'short', points: 2, questions: [
      { stem: 'Một ô tô có khối lượng $1{,}2$ tấn đang chạy với tốc độ $54\\,\\mathrm{km/h}$ thì hãm phanh, dừng lại sau $5\\,\\mathrm{s}$. Tính độ lớn lực hãm trung bình (đơn vị $\\mathrm{kN}$).',
        answer: '3,6', solution: '$v_0=15\\,\\mathrm{m/s}$, $a=\\dfrac{0-15}{5}=-3\\,\\mathrm{m/s^2}$, $F=ma=1200\\cdot 3=3600\\,\\mathrm{N}=3{,}6\\,\\mathrm{kN}$.' },
      { stem: 'Vật khối lượng $5\\,\\mathrm{kg}$ chịu lực kéo $20\\,\\mathrm{N}$ hợp góc $30^\\circ$ so với phương ngang như hình. Tính độ lớn thành phần lực kéo theo phương ngang (đơn vị $\\mathrm{N}$, làm tròn đến hàng phần mười).',
        figure: { template_id: 'block_horizontal', params: { F: '20 N', angle: '30', m: '5 kg' } },
        answer: '17,3', solution: '$F_x=F\\cos 30^\\circ=20\\cdot 0{,}866\\approx 17{,}3\\,\\mathrm{N}$.' }
    ] },
    { type: 'essay', points: 3, questions: [
      { stem: 'Một vật có khối lượng $2\\,\\mathrm{kg}$ bắt đầu trượt từ đỉnh một mặt phẳng nghiêng dài $5\\,\\mathrm{m}$, nghiêng $30^\\circ$ so với phương ngang, hệ số ma sát trượt $\\mu=0{,}1$. Lấy $g=10\\,\\mathrm{m/s^2}$.\\\\ a) Tính gia tốc của vật.\\\\ b) Tính tốc độ của vật ở chân mặt phẳng nghiêng.',
        points: 1.5, lines: 6,
        solution: 'a) $a=g(\\sin\\alpha-\\mu\\cos\\alpha)=10(0{,}5-0{,}1\\cdot 0{,}866)\\approx 4{,}13\\,\\mathrm{m/s^2}$.\\\\ b) $v=\\sqrt{2as}=\\sqrt{2\\cdot 4{,}13\\cdot 5}\\approx 6{,}43\\,\\mathrm{m/s}$.' },
      { stem: 'Giải thích vì sao khi xe đang chạy bị phanh gấp, hành khách trên xe bị nhào về phía trước.', points: 1.5, lines: 4,
        solution: 'Do quán tính, hành khách có xu hướng giữ nguyên vận tốc cũ trong khi xe giảm tốc đột ngột nên bị nhào về phía trước.' }
    ] }
  ]
};
