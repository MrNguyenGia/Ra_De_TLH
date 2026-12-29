import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileUp,
  Loader2,
  ScanText,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import type { CauHoi, HinhCauHoi, MonHoc } from '../types/exam.ts';
import type { ExamMeta } from '../lib/examTemplate.d.ts';
import { NHAN_DANG_CAU_HO } from '../utils/questionSchema.ts';
import { MathText } from './MathText.tsx';
import { NapHinhCauNhap } from './NapHinhCauNhap.tsx';
import { DapAnCauNhap } from './DapAnCauNhap.tsx';
import {
  canDeXuatDapAn,
  chonCauThieuDapAn,
  demChoDuyet,
  duyetDapAnAI,
  thongKeDeXuat,
  trangThaiDapAnAI,
  type DeXuatMotCau,
} from '../utils/answerSuggest.ts';
import { apDungDeXuat, chayDeXuatTheoLo, taoMucDeXuat } from '../utils/answerSuggestClient.ts';
import type { AnhNhap } from '../utils/examImport.ts';
import {
  DUOI_TEP_CHAP_NHAN,
  TRUONG_META,
  apDungMeta,
  docNguonDe,
  datHinhChoCau,
  ghepCauNhap,
  guiNhapDe,
  nhanTinCay,
  taoBodyNhapDe,
  type CheDoGhep,
  type NguonDeNhap,
  type BaoCaoCauNhap,
  type PhanHoiNhapDe,
} from '../utils/examImportClient.ts';
import type { CheDoNhap } from '../utils/examImport.ts';
import { chayVeHinhTheoDanhSach, taoViecVeHinh, type KetThucVeHinh } from '../utils/figureBatchClient.ts';
import { docAnhTungTrang, ghepKetQuaTrang, type KetThucDocTrang } from '../utils/pageImportClient.ts';
import { veAnhCacTrangPdf } from '../utils/pdfPageImages.ts';
import { quetHinhTuTrang } from '../utils/figureScan.ts';

export interface NhapDeCoSanViewProps {
  mon: MonHoc;
  questions: CauHoi[];
  meta: ExamMeta;
  customRecords: unknown;
  /** Giới hạn lượt/phút của gói Gemini (cài ở Kiểm tra toàn đề); mặc định hàng đợi 4 lượt/phút. */
  rateLimitPerMinute?: number;
  /** Ghi danh sách mới và (tùy chọn) đầu đề mới vào app. */
  onApDung: (cauMoi: CauHoi[], metaMoi?: ExamMeta) => void;
  onMoDanhSach: () => void;
  onMoTronDe: () => void;
}

const NHAN_XU_LY = { ma: 'Máy đọc', ai: 'AI chép', ma_giu_lai: 'Giữ bản máy' } as const;
const MAU_CHIP = { ok: 'chip-ok', warn: 'chip-warn', bad: 'chip-bad' } as const;

export function NhapDeCoSanView({
  mon,
  questions,
  meta,
  customRecords,
  rateLimitPerMinute,
  onApDung,
  onMoDanhSach,
  onMoTronDe,
}: NhapDeCoSanViewProps) {
  const [nguon, setNguon] = useState<NguonDeNhap | null>(null);
  const [dangDoc, setDangDoc] = useState(false);
  const [dangGui, setDangGui] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  const [ketQua, setKetQua] = useState<PhanHoiNhapDe | null>(null);
  const [dsCau, setDsCau] = useState<CauHoi[]>([]);
  const [chon, setChon] = useState<Set<number>>(new Set());
  const [cheDoGhep, setCheDoGhep] = useState<CheDoGhep>('them');
  const [cheDo, setCheDo] = useState<CheDoNhap>('tu_dong');
  const [veLaiHinh, setVeLaiHinh] = useState(true);
  const [metaChon, setMetaChon] = useState<Set<keyof ExamMeta>>(new Set());
  const [daThem, setDaThem] = useState<string | null>(null);
  const [keo, setKeo] = useState(false);
  // Bước 9: AI đề xuất đáp án cho câu thiếu đáp án
  const [tuDeXuat, setTuDeXuat] = useState(true);
  const [kiemChung, setKiemChung] = useState(true);
  const [vietLoiGiai, setVietLoiGiai] = useState(true);
  const [deXuat, setDeXuat] = useState<Map<number, DeXuatMotCau>>(new Map());
  const [dangDeXuat, setDangDeXuat] = useState(false);
  const [dangGiai, setDangGiai] = useState<Set<number>>(new Set());
  const [tienDo, setTienDo] = useState<{ lo: number; tong: number } | null>(null);
  const [loiDeXuat, setLoiDeXuat] = useState<string | null>(null);
  const [thongBaoDeXuat, setThongBaoDeXuat] = useState<string | null>(null);
  const huyDeXuatRef = useRef<AbortController | null>(null);
  // Bước 10: vẽ lại hình ở trình duyệt, từng hình một (không gom vào yêu cầu nhập đề nữa)
  const [dangVeHinh, setDangVeHinh] = useState(false);
  const [tienDoHinh, setTienDoHinh] = useState<{ da: number; tong: number } | null>(null);
  const [loiHinh, setLoiHinh] = useState<Map<number, string>>(new Map());
  const [ketThucHinh, setKetThucHinh] = useState<{ trangThai: KetThucVeHinh; xong: number; tong: number } | null>(null);
  const huyHinhRef = useRef<AbortController | null>(null);
  // Bước 11: đề ảnh được đọc từng trang một; trang nào lỗi chỉ báo riêng trang đó, đọc nốt được
  const [tienDoTrang, setTienDoTrang] = useState<{ da: number; tong: number } | null>(null);
  const [loiTrang, setLoiTrang] = useState<Map<number, string>>(new Map());
  const [ketThucTrang, setKetThucTrang] = useState<{ trangThai: KetThucDocTrang; doc: number; tong: number; trong: number } | null>(null);
  const theoTrangRef = useRef<Map<number, PhanHoiNhapDe>>(new Map());
  const trangCuaCauRef = useRef<number[]>([]);
  // Bước 12: câu -> các trang PDF (ảnh trang) chứa câu, dùng làm nguồn vẽ lại hình khi Word/PDF không có ảnh hình riêng
  const trangPdfCuaCauRef = useRef<number[][]>([]);
  /** Bước 14: ảnh các trang PDF đã vẽ (chỉ những trang có câu nhắc tới hình). Chỉ số trang bắt đầu từ 0. */
  const anhTrangPdfRef = useRef<Map<number, AnhNhap>>(new Map());
  const huyRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const chonTep = useCallback(async (ds: FileList | File[] | null) => {
    const files = ds ? Array.from(ds) : [];
    if (files.length === 0) return;
    setLoi(null);
    setKetQua(null);
    setDaThem(null);
    setNguon(null);
    huyDeXuatRef.current?.abort();
    huyHinhRef.current?.abort();
    huyRef.current?.abort();
    theoTrangRef.current = new Map();
    trangCuaCauRef.current = [];
    trangPdfCuaCauRef.current = [];
    anhTrangPdfRef.current = new Map();
    setLoiTrang(new Map());
    setKetThucTrang(null);
    setLoiHinh(new Map());
    setKetThucHinh(null);
    setDeXuat(new Map());
    setLoiDeXuat(null);
    setThongBaoDeXuat(null);
    setDangDoc(true);
    try {
      setNguon(await docNguonDe(files));
    } catch (e) {
      setLoi(e instanceof Error ? e.message : 'Không đọc được tệp.');
    } finally {
      setDangDoc(false);
    }
  }, []);

  // ---- Bước 9: AI đề xuất đáp án ----
  useEffect(
    () => () => {
      huyDeXuatRef.current?.abort();
      huyHinhRef.current?.abort();
      huyRef.current?.abort();
    },
    [],
  );

  const anhGocCuaCau = (b: BaoCaoCauNhap | undefined, i?: number): AnhNhap[] => {
    const goc = (b?.hinhGoc ?? [])
      .map((h) => nguon?.anhHinh[h - 1] ?? null)
      .filter((a): a is AnhNhap => !!a)
      .slice(0, 2);
    if (goc.length > 0 || i === undefined) return goc;
    // Đề đọc từ ảnh: câu có hình thì dùng ảnh cả trang chứa câu đó
    const t = trangCuaCauRef.current[i];
    const a = b?.coHinh && t !== undefined ? nguon?.trangAnh[t] : undefined;
    if (a) return [a];
    // Word/PDF có chữ: dùng ảnh trang PDF chứa câu (quét hình)
    const tp = trangPdfCuaCauRef.current[i];
    if (b?.coHinh && tp?.length && nguon) return tp.map((x) => anhTrangPdfRef.current.get(x)).filter((x): x is AnhNhap => !!x && !!x.data).slice(0, 2);
    return [];
  };
  /** Bước 10: vẽ lại hình từng hình một. Hình nào lỗi chỉ báo riêng hình đó; các hình đã vẽ được giữ nguyên. */
  const chayVeHinh = async (ds: CauHoi[], bao: BaoCaoCauNhap[]): Promise<KetThucVeHinh | null> => {
    const viec = taoViecVeHinh(ds, bao, (i) => anhGocCuaCau(bao[i], i), { mon, rateLimitPerMinute });
    if (viec.length === 0) return null;
    huyHinhRef.current?.abort();
    const ac = new AbortController();
    huyHinhRef.current = ac;
    setDangVeHinh(true);
    setKetThucHinh(null);
    setTienDoHinh({ da: 0, tong: viec.length });
    setLoiHinh((cu) => {
      const n = new Map(cu);
      for (const v of viec) n.delete(v.chiSo);
      return n;
    });
    try {
      const r = await chayVeHinhTheoDanhSach(viec, {
        signal: ac.signal,
        onTienDo: (da, tong) => setTienDoHinh({ da, tong }),
        onXong: (i, kq) => setDsCau((d) => d.map((q, k) => (k === i ? datHinhChoCau(q, kq.hinh) : q))),
        onLoi: (i, tin) => setLoiHinh((cu) => new Map(cu).set(i, tin)),
      });
      setKetThucHinh({ trangThai: r.trangThai, xong: r.xong.size, tong: viec.length });
      return r.trangThai;
    } finally {
      if (huyHinhRef.current === ac) huyHinhRef.current = null;
      setDangVeHinh(false);
      setTienDoHinh(null);
    }
  };

  /** Việc sau khi nhập xong, làm lần lượt: vẽ hình (nếu bật) rồi đề xuất đáp án (nếu bật). Bấm Dừng thì dừng cả hai. */
  const chayHauXuLy = async (kq: PhanHoiNhapDe, chiCauMoi?: (q: CauHoi) => boolean) => {
    if (cheDo === 'chi_ma') return;
    if (veLaiHinh) {
      const tt = await chayVeHinh(kq.questions, kq.bao);
      if (tt === 'huy' || tt === 'het_han_muc') return;
    }
    if (tuDeXuat) {
      const cau = chonCauThieuDapAn(kq.questions).filter((i) => !chiCauMoi || chiCauMoi(kq.questions[i]));
      await chayDeXuat(kq.questions, kq.bao, cau);
    }
  };

  /** Câu có hình nhưng app không có ảnh nào để vẽ lại (Word: EMF/Shape; PDF không quét được). */
  const soHinhThieuAnh = useMemo(
    () =>
      ketQua && nguon && nguon.loai !== 'anh'
        ? ketQua.bao.filter((b, i) => b.coHinh && !dsCau[i]?.hinh && (b.hinhGoc?.length ?? 0) === 0 && (trangPdfCuaCauRef.current[i]?.length ?? 0) === 0).length
        : 0,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ketQua, dsCau, nguon],
  );

  const soHinhChuaVe = useMemo(
    () =>
      ketQua
        ? ketQua.bao.filter((b, i) => ((b.hinhGoc?.length ?? 0) > 0 || b.coHinh) && !dsCau[i]?.hinh && !!anhGocCuaCau(b, i).length).length
        : 0,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ketQua, dsCau, nguon],
  );

  /** Chạy theo lô cho các câu thiếu đáp án; kết quả từng lô được ghép ngay vào câu. */
  const chayDeXuat = async (ds: CauHoi[], bao: BaoCaoCauNhap[], chiSo: number[]) => {
    const muc = taoMucDeXuat(ds, chiSo, (i) => anhGocCuaCau(bao[i], i));
    if (muc.length === 0) return;
    huyDeXuatRef.current?.abort();
    const ac = new AbortController();
    huyDeXuatRef.current = ac;
    setLoiDeXuat(null);
    setThongBaoDeXuat(null);
    setDangDeXuat(true);
    setDangGiai(new Set(muc.map((m) => m.chiSo)));
    setTienDo({ lo: 0, tong: 1 });
    try {
      const r = await chayDeXuatTheoLo(
        muc,
        { mon, kiemChung, vietLoiGiai, rateLimitPerMinute },
        { daTamDung: () => false, daHuy: () => ac.signal.aborted },
        {
          signal: ac.signal,
          onLo: (m, i, tong) => {
            setTienDo({ lo: i + 1, tong });
            setDeXuat((cu) => new Map([...cu, ...m]));
            const luc = new Date().toISOString();
            setDsCau((d) => d.map((q, k) => (m.has(k) ? apDungDeXuat(q, m.get(k)!, luc) : q)));
            setDangGiai((g) => {
              const n = new Set(g);
              for (const k of m.keys()) n.delete(k);
              return n;
            });
          },
        },
      );
      if (r.trangThai === 'huy') setThongBaoDeXuat('Đã dừng. Các câu AI giải xong trước đó vẫn được giữ.');
      else if (r.trangThai === 'loi') {
        setLoiDeXuat(
          (r.loi instanceof Error ? r.loi.message : '') ||
            'Gemini chưa trả lời được. Các câu đã giải xong vẫn được giữ; bấm "Tiếp tục" để giải phần còn lại.',
        );
      } else if (r.canhBao.length) setThongBaoDeXuat(r.canhBao[0]);
    } finally {
      if (huyDeXuatRef.current === ac) huyDeXuatRef.current = null;
      setDangDeXuat(false);
      setDangGiai(new Set());
      setTienDo(null);
    }
  };

  /** "Nhờ AI đề xuất" / "Tiếp tục": các câu còn thiếu đáp án mà chưa được AI thử (câu đã thử không bị giải lại). */
  const deXuatPhanConLai = () => {
    if (!ketQua) return;
    const chiSo = chonCauThieuDapAn(dsCau).filter((i) => !deXuat.has(i));
    void chayDeXuat(dsCau, ketQua.bao, chiSo);
  };

  const deXuatLaiMotCau = (i: number) => {
    if (!ketQua) return;
    setDeXuat((cu) => {
      const n = new Map(cu);
      n.delete(i);
      return n;
    });
    // Đề xuất lại một câu đã có đáp án AI: bỏ đáp án AI cũ rồi giải lại; câu đáp án của đề không bao giờ bị đụng tới.
    const ds = dsCau.map((q, k) =>
      k === i && q.dapAnAI && trangThaiDapAnAI(q) !== 'da_sua' ? { ...q, dapAn: '', loiGiai: '', dapAnAI: undefined } : q,
    );
    setDsCau(ds);
    void chayDeXuat(ds, ketQua.bao, [i]);
  };

  const doiCau = (i: number, q: CauHoi) => setDsCau((d) => d.map((x, k) => (k === i ? q : x)));

  /** Bước 11: đọc đề ảnh từng trang một. Trang nào xong thì các câu của trang đó hiện ngay. */
  const docDeAnh = async (daCo?: Map<number, PhanHoiNhapDe>) => {
    if (!nguon) return;
    const ac = new AbortController();
    huyRef.current = ac;
    setDangGui(true);
    setLoiTrang((cu) => {
      const n = new Map(cu);
      for (let i = 0; i < nguon.trangAnh.length; i++) if (!daCo?.has(i)) n.delete(i);
      return n;
    });
    setKetThucTrang(null);
    setTienDoTrang({ da: 0, tong: nguon.trangAnh.length - (daCo?.size ?? 0) });
    const idCu = new Set(dsCau.map((q) => q.id));
    const apDung = (tatCa: ReadonlyMap<number, PhanHoiNhapDe>) => {
      theoTrangRef.current = new Map(tatCa);
      const g = ghepKetQuaTrang(tatCa);
      if (!g) return null;
      trangCuaCauRef.current = g.trangCuaCau;
      // giữ các chỉnh sửa/đáp án AI đã có ở những câu đã đọc từ trước
      const truoc = new Map(dsCau.map((q) => [q.id, q] as const));
      const dsMoi = g.kq.questions.map((q) => truoc.get(q.id) ?? q);
      setKetQua(g.kq);
      setDsCau(dsMoi);
      setChon(new Set(dsMoi.map((_, i) => i)));
      setMetaChon(new Set(TRUONG_META.map((t) => t.khoa).filter((k) => !!g.kq.meta[k as keyof typeof g.kq.meta])));
      return { ...g.kq, questions: dsMoi };
    };
    try {
      const body = taoBodyNhapDe(nguon, { mon, cheDo, veLaiHinh: false, mauTuyChinh: customRecords, rateLimitPerMinute });
      const r = await docAnhTungTrang(nguon.trangAnh, {
        bodyCoSo: body,
        daCo,
        signal: ac.signal,
        onTienDo: (da, tong) => setTienDoTrang({ da, tong }),
        onXong: (_i, _kq, tatCa) => void apDung(tatCa),
        onLoi: (i, tin) => setLoiTrang((cu) => new Map(cu).set(i, tin)),
      });
      setKetThucTrang({ trangThai: r.trangThai, doc: r.theoTrang.size, tong: nguon.trangAnh.length, trong: r.trong.size });
      const kq = apDung(r.theoTrang);
      if (!kq) {
        if (r.trangThai === 'huy') setLoi('Đã dừng nhập đề.');
        else setLoi(`Chưa đọc được trang ảnh nào. ${[...r.loi.values()][0] ?? 'Vui lòng thử lại.'}`);
        return;
      }
      huyDeXuatRef.current?.abort();
      if (r.trangThai === 'huy' || r.trangThai === 'het_han_muc' || r.trangThai === 'dung_vi_loi') return;
      void chayHauXuLy(kq, (q) => !idCu.has(q.id));
    } catch (e) {
      setLoi(e instanceof Error ? e.message : 'Không nhập được đề. Vui lòng thử lại.');
    } finally {
      setDangGui(false);
      setTienDoTrang(null);
    }
  };

  const laDeAnh = !!nguon && nguon.trangAnh.length > 0 && nguon.text.replace(/\s/g, '').length < 40;

  const nhap = async () => {
    if (!nguon) return;
    setLoi(null);
    setDaThem(null);
    setDangGui(true);
    huyRef.current?.abort();
    huyHinhRef.current?.abort();
    huyDeXuatRef.current?.abort();
    setLoiHinh(new Map());
    setKetThucHinh(null);
    setLoiTrang(new Map());
    setKetThucTrang(null);
    theoTrangRef.current = new Map();
    trangCuaCauRef.current = [];
    trangPdfCuaCauRef.current = [];
    anhTrangPdfRef.current = new Map();
    if (laDeAnh && cheDo !== 'chi_ma') {
      setKetQua(null);
      setDsCau([]);
      await docDeAnh();
      return;
    }
    const ac = new AbortController();
    huyRef.current = ac;
    try {
      // Hình được vẽ lại sau, từng hình một ở trình duyệt (veLaiHinh: false ở đây) để một hình chậm không làm hỏng cả đề.
      const kq0 = await guiNhapDe(
        taoBodyNhapDe(nguon, { mon, cheDo, veLaiHinh: false, mauTuyChinh: customRecords, rateLimitPerMinute }),
        ac.signal,
      );
      // Bước 12: câu nhắc tới hình mà tệp không có ảnh hình dùng được → gắn ảnh trang PDF chứa câu đó
      let kq = kq0;
      if (nguon.trangVanBan.length > 0) {
        const q = quetHinhTuTrang(kq0.questions, kq0.bao, nguon);
        trangPdfCuaCauRef.current = q.trangCuaCau;
        const canhBaoThem: string[] = [];
        // Chỉ vẽ ảnh đúng những trang có câu nhắc tới hình (nhẹ cho điện thoại)
        const cacTrang = [...new Set(q.trangCuaCau.flat())];
        if (cacTrang.length > 0 && nguon.pdfBuf) {
          try {
            anhTrangPdfRef.current = await veAnhCacTrangPdf(nguon.pdfBuf, cacTrang);
          } catch (e) {
            canhBaoThem.push(`Không vẽ được ảnh trang PDF để quét hình (${e instanceof Error ? e.message : 'lỗi không rõ'}); dùng "Nạp hình" ở từng câu.`);
          }
        }
        if (q.soCauPhatHien > 0) canhBaoThem.push(`${q.soCauPhatHien} câu nhắc tới hình trong nội dung được đánh dấu có hình; app sẽ quét hình từ ảnh trang PDF để vẽ lại.`);
        kq = { ...kq0, bao: q.bao, canhBao: [...kq0.canhBao, ...canhBaoThem] };
      }
      setKetQua(kq);
      setDsCau(kq.questions);
      setChon(new Set(kq.questions.map((_, i) => i)));
      setMetaChon(new Set(TRUONG_META.map((t) => t.khoa).filter((k) => !!kq.meta[k as keyof typeof kq.meta])));
      huyDeXuatRef.current?.abort();
      setDeXuat(new Map());
      setLoiDeXuat(null);
      setThongBaoDeXuat(null);
      void chayHauXuLy(kq);
    } catch (e) {
      if (ac.signal.aborted) setLoi('Đã dừng nhập đề.');
      else setLoi(e instanceof Error ? e.message : 'Không nhập được đề. Vui lòng thử lại.');
    } finally {
      setDangGui(false);
    }
  };

  const themVaoDanhSach = () => {
    if (!ketQua) return;
    const moi = ghepCauNhap(questions, dsCau, chon, cheDoGhep);
    const metaMoi = metaChon.size > 0 ? apDungMeta(meta, ketQua.meta, metaChon) : undefined;
    onApDung(moi, metaMoi);
    const choDuyet = demChoDuyet(dsCau.filter((_, i) => chon.has(i)));
    setDaThem(
      `Đã ${cheDoGhep === 'thay' ? 'thay danh sách bằng' : 'thêm'} ${chon.size} câu${metaMoi ? ' và cập nhật đầu đề' : ''}.${
        choDuyet > 0 ? ` Có ${choDuyet} câu mang đáp án AI đề xuất chưa duyệt (có nhãn ở từng thẻ câu hỏi).` : ''
      } Hãy mở Danh sách câu hỏi để xem và xuất đề.`,
    );
  };

  const soCanXem = useMemo(
    () => (ketQua ? ketQua.bao.filter((b, i) => b.canXem && chon.has(i)).length : 0),
    [ketQua, chon],
  );

  const soThieuDapAn = useMemo(
    () => (ketQua ? dsCau.filter((q, i) => chon.has(i) && canDeXuatDapAn(q)).length : 0),
    [ketQua, dsCau, chon],
  );

  const doiHinh = (i: number, hinh: HinhCauHoi | null) =>
    setDsCau((d) => d.map((q, k) => (k === i ? datHinhChoCau(q, hinh) : q)));

  const batTat = <T,>(s: Set<T>, v: T): Set<T> => {
    const n = new Set(s);
    if (n.has(v)) n.delete(v);
    else n.add(v);
    return n;
  };

  return (
    <div className="space-y-4">
      <div className="page-banner">
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Nhập đề có sẵn</h1>
        <p className="mt-1 max-w-3xl text-sm text-blue-100">
          Tải đề Word, PDF hoặc ảnh chụp. App chép lại đúng từng câu theo form của app (công thức thành LaTeX, đáp án,
          hình), thầy cô soát rồi thêm vào danh sách để xuất Overleaf.
        </p>
      </div>

      <div className="grid gap-4 xl:grid-cols-12">
        <section aria-label="Chọn tệp đề" className="space-y-3 xl:col-span-4">
          <div className="rounded-xl border border-line bg-white p-4 shadow-card">
            <h2 className="text-sm font-bold text-ink">1. Chọn tệp đề</h2>
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setKeo(true);
              }}
              onDragLeave={() => setKeo(false)}
              onDrop={(e) => {
                e.preventDefault();
                setKeo(false);
                void chonTep(e.dataTransfer.files);
              }}
              className={`mt-3 flex min-h-32 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed px-3 py-5 text-center text-sm transition-colors ${
                keo ? 'border-brand bg-brand-soft' : 'border-line-strong bg-slate-50 hover:border-brand hover:bg-brand-soft'
              }`}
            >
              <FileUp className="h-7 w-7 text-brand" aria-hidden />
              <span className="font-semibold text-ink">Bấm để chọn hoặc kéo tệp vào đây</span>
              <span className="text-xs text-ink-3">Word (.docx), PDF, ảnh PNG/JPG, hoặc nhiều ảnh các trang. Muốn quét hình chính xác: chọn cùng lúc Word và bản PDF của đề.</span>
              <input
                ref={inputRef}
                type="file"
                multiple
                accept={DUOI_TEP_CHAP_NHAN}
                data-testid="nhap-de-input"
                className="sr-only"
                onChange={(e) => {
                  void chonTep(e.target.files);
                  e.target.value = '';
                }}
              />
            </label>

            {dangDoc && (
              <p role="status" className="mt-3 flex items-center gap-2 text-sm text-ink-2">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Đang đọc tệp…
              </p>
            )}

            {nguon && (
              <div className="mt-3 rounded-lg border border-line bg-white p-3 text-sm" data-testid="nhap-de-nguon">
                <p className="font-semibold text-ink break-words">{nguon.tenFile}</p>
                <p className="mt-0.5 text-xs text-ink-3">
                  {nguon.text
                    ? `Đọc được ${nguon.text.length.toLocaleString('vi-VN')} ký tự${
                        nguon.anhHinh.filter(Boolean).length ? `, ${nguon.anhHinh.filter(Boolean).length} hình` : ''
                      }. Đọc bằng máy, không tốn lượt Gemini.`
                    : `${nguon.trangAnh.length} ảnh. AI sẽ đọc chữ từ ảnh.`}
                </p>
                {nguon.canhBao.map((c) => (
                  <p key={c} className="mt-1.5 text-xs text-warn-ink">
                    {c}
                  </p>
                ))}
              </div>
            )}

            <fieldset className="mt-4 space-y-2" disabled={dangGui}>
              <legend className="text-xs font-bold uppercase tracking-wide text-ink-3">Cách xử lý</legend>
              {nguon?.text !== '' && (
                <>
                  <label className="flex items-start gap-2 text-sm">
                    <input
                      type="radio"
                      name="che-do-nhap"
                      checked={cheDo === 'tu_dong'}
                      onChange={() => setCheDo('tu_dong')}
                      className="mt-1"
                    />
                    <span>
                      <b>Tự động</b>: máy tách câu, AI chỉ chuẩn hóa công thức và vẽ lại hình ở câu cần.
                    </span>
                  </label>
                  <label className="flex items-start gap-2 text-sm">
                    <input
                      type="radio"
                      name="che-do-nhap"
                      checked={cheDo === 'chi_ma'}
                      onChange={() => setCheDo('chi_ma')}
                      className="mt-1"
                    />
                    <span>
                      <b>Chỉ dùng máy</b>: không gọi Gemini, công thức giữ nguyên như trong tệp.
                    </span>
                  </label>
                </>
              )}
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={veLaiHinh}
                  onChange={(e) => setVeLaiHinh(e.target.checked)}
                  className="mt-1"
                />
                <span>Nhờ AI vẽ lại hình thành TikZ (câu có hình sẽ ở trạng thái “Cần duyệt”)</span>
              </label>
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={tuDeXuat && cheDo !== 'chi_ma'}
                  disabled={cheDo === 'chi_ma'}
                  onChange={(e) => setTuDeXuat(e.target.checked)}
                  className="mt-1"
                  data-testid="nhap-de-tu-de-xuat"
                />
                <span>
                  Nếu đề chưa có đáp án, <b>AI tự đề xuất đáp án</b> và điền vào đề (có nhãn “AI đề xuất”, thầy cô duyệt sau)
                </span>
              </label>
              {tuDeXuat && cheDo !== 'chi_ma' && (
                <div className="ml-6 space-y-1.5 border-l-2 border-line pl-3">
                  <label className="flex items-start gap-2 text-xs text-ink-2">
                    <input
                      type="checkbox"
                      checked={kiemChung}
                      onChange={(e) => setKiemChung(e.target.checked)}
                      className="mt-0.5"
                      data-testid="nhap-de-kiem-chung"
                    />
                    <span>Giải 2 lần độc lập để kiểm chứng chéo (chính xác hơn, tốn gấp đôi lượt Gemini)</span>
                  </label>
                  <label className="flex items-start gap-2 text-xs text-ink-2">
                    <input
                      type="checkbox"
                      checked={vietLoiGiai}
                      onChange={(e) => setVietLoiGiai(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>Viết kèm lời giải ngắn (chỉ điền khi câu chưa có lời giải)</span>
                  </label>
                </div>
              )}
            </fieldset>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                className="btn-primary h-11 px-4 text-sm"
                disabled={!nguon || dangGui || dangDoc}
                onClick={() => void nhap()}
                data-testid="nhap-de-bat-dau"
              >
                {dangGui ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <ScanText className="h-4 w-4" aria-hidden />}
                {dangGui ? 'Đang nhập đề…' : 'Nhập đề'}
              </button>
              {dangGui && (
                <button type="button" className="btn-secondary h-11 px-3 text-sm" onClick={() => huyRef.current?.abort()}>
                  <X className="h-4 w-4" aria-hidden /> Dừng
                </button>
              )}
            </div>
            {dangGui && (
              <p role="status" className="mt-2 text-xs text-ink-3">
                Có thể mất vài chục giây. Nếu Gemini đang bận, app tự chờ và thử lại.
              </p>
            )}
          </div>

          {loi && (
            <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" aria-hidden />
              <span>{loi}</span>
            </div>
          )}
        </section>

        <section aria-label="Kết quả nhập đề" className="space-y-3 xl:col-span-8">
          {!ketQua && !dangGui && (
            <div className="rounded-xl border border-dashed border-line-strong bg-white p-8 text-center text-sm text-ink-3">
              <Sparkles className="mx-auto mb-2 h-6 w-6 text-brand" aria-hidden />
              Kết quả sẽ hiện ở đây: từng câu đã chép, mức tin cậy, đáp án và hình. Thầy cô soát rồi bấm “Thêm vào danh sách”.
            </div>
          )}

          {(tienDoTrang || ketThucTrang) && (
            <section
              aria-label="Đọc ảnh từng trang"
              data-testid="doc-trang-panel"
              className="space-y-2 rounded-xl border border-blue-200 bg-brand-soft px-4 py-3 text-sm text-ink"
            >
              <div className="flex flex-wrap items-center gap-2">
                <ScanText className="h-4 w-4 shrink-0 text-brand" aria-hidden />
                <b>Trang ảnh</b>
                {tienDoTrang && (
                  <span role="status" data-testid="doc-trang-tien-do" className="flex items-center gap-1.5 text-ink-2">
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Đang đọc trang {Math.min(tienDoTrang.da + 1, tienDoTrang.tong)}/{tienDoTrang.tong}. Trang nào xong thì các câu hiện ngay bên dưới.
                  </span>
                )}
                <span className="grow" />
                {!tienDoTrang && ketThucTrang && ketThucTrang.doc + ketThucTrang.trong < ketThucTrang.tong && nguon && (
                  <button
                    type="button"
                    className="btn-primary h-9 px-3 text-sm"
                    data-testid="doc-trang-doc-not"
                    disabled={dangGui}
                    onClick={() => void docDeAnh(new Map(theoTrangRef.current))}
                  >
                    <ScanText className="h-4 w-4" aria-hidden /> Đọc nốt các trang còn thiếu
                  </button>
                )}
              </div>
              {!tienDoTrang && ketThucTrang && (
                <p data-testid="doc-trang-tom-tat" className="text-xs text-ink-2">
                  {ketThucTrang.trangThai === 'huy'
                    ? `Đã dừng. Đã đọc ${ketThucTrang.doc}/${ketThucTrang.tong} trang, các câu đã đọc vẫn được giữ.`
                    : ketThucTrang.trangThai === 'het_han_muc'
                      ? `Gemini đã hết hạn mức trong ngày. Đã đọc ${ketThucTrang.doc}/${ketThucTrang.tong} trang; phần còn lại đọc nốt vào ngày mai.`
                      : ketThucTrang.trangThai === 'dung_vi_loi'
                        ? `Gemini đang bận nên app tạm dừng. Đã đọc ${ketThucTrang.doc}/${ketThucTrang.tong} trang; chờ một lúc rồi bấm “Đọc nốt”.`
                        : `Đã đọc ${ketThucTrang.doc}/${ketThucTrang.tong} trang${ketThucTrang.trong ? `, ${ketThucTrang.trong} trang không có câu hỏi` : ''}.`}
                </p>
              )}
              {!tienDoTrang && loiTrang.size > 0 && (
                <ul data-testid="doc-trang-loi" className="space-y-0.5 text-xs text-warn-ink">
                  {[...loiTrang.entries()].slice(0, 10).map(([i, tin]) => (
                    <li key={i}>
                      • Trang {i + 1}: {tin}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {ketQua && soHinhThieuAnh > 0 && !dangVeHinh && (
            <p data-testid="thieu-anh-hinh" role="note" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <b>{soHinhThieuAnh} câu có hình nhưng app chưa lấy được ảnh hình.</b>{' '}
              {nguon?.loai === 'word'
                ? 'Hình trong Word này là dạng EMF/WMF hoặc vẽ bằng công cụ Shape nên không đọc được. Hãy bấm chọn tệp lại và chọn CÙNG LÚC tệp Word và bản PDF của đề (Word: Tệp → Lưu thành PDF) để app quét hình từ ảnh trang, hoặc dùng “Nạp hình” ở từng câu.'
                : 'Hãy dùng “Nạp hình” ở từng câu, hoặc tải lại bản PDF xuất từ Word.'}
            </p>
          )}

          {ketQua && (
            <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Tóm tắt">
                {[
                  ['Số câu nhận được', ketQua.thongKe.tong, 'bg-blue-100 text-blue-900'],
                  ['Máy đọc, không tốn AI', ketQua.thongKe.bangMa, 'bg-teal-100 text-teal-900'],
                  ['AI chép / chuẩn hóa', ketQua.thongKe.bangAI, 'bg-indigo-100 text-indigo-900'],
                  ['Cần soát kỹ', ketQua.thongKe.canXem, 'bg-orange-100 text-orange-900'],
                ].map(([nhan, so, mau]) => (
                  <div key={String(nhan)} className={`stat-tile ${mau}`}>
                    <span className="text-xl font-bold leading-none">{so}</span>
                    <span className="leading-tight">{nhan}</span>
                  </div>
                ))}
              </div>

              {ketQua.canhBao.length > 0 && (
                <ul className="space-y-1 rounded-xl border border-amber-200 bg-warn-soft px-4 py-3 text-sm text-warn-ink">
                  {ketQua.canhBao.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              )}

              {(dangVeHinh || ketThucHinh || loiHinh.size > 0 || (soHinhChuaVe > 0 && cheDo !== 'chi_ma')) && (
                <section
                  aria-label="Vẽ lại hình"
                  data-testid="ve-hinh-panel"
                  className="space-y-2 rounded-xl border border-blue-200 bg-brand-soft px-4 py-3 text-sm text-ink"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Wand2 className="h-4 w-4 shrink-0 text-brand" aria-hidden />
                    <b>Hình</b>
                    {dangVeHinh && tienDoHinh && (
                      <span role="status" data-testid="ve-hinh-tien-do" className="flex items-center gap-1.5 text-ink-2">
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Đang vẽ lại hình{' '}
                        {Math.min(tienDoHinh.da + 1, tienDoHinh.tong)}/{tienDoHinh.tong}. Đề đã đọc xong, thầy cô có thể xem các câu bên dưới.
                      </span>
                    )}
                    {!dangVeHinh && soHinhChuaVe > 0 && (
                      <span data-testid="ve-hinh-chua-ve">{soHinhChuaVe} hình chưa được vẽ lại.</span>
                    )}
                    <span className="grow" />
                    {dangVeHinh ? (
                      <button type="button" className="btn-secondary h-9 px-3 text-sm" onClick={() => huyHinhRef.current?.abort()} data-testid="ve-hinh-dung">
                        <X className="h-4 w-4" aria-hidden /> Dừng
                      </button>
                    ) : (
                      soHinhChuaVe > 0 &&
                      cheDo !== 'chi_ma' && (
                        <button
                          type="button"
                          className="btn-primary h-9 px-3 text-sm"
                          data-testid="ve-hinh-thu-lai"
                          disabled={dangDeXuat}
                          onClick={() => ketQua && void chayVeHinh(dsCau, ketQua.bao)}
                        >
                          <Sparkles className="h-4 w-4" aria-hidden />{' '}
                          {ketThucHinh || loiHinh.size > 0 ? 'Thử vẽ nốt các hình còn thiếu' : 'Nhờ AI vẽ lại các hình'}
                        </button>
                      )
                    )}
                  </div>
                  {!dangVeHinh && ketThucHinh && (
                    <p data-testid="ve-hinh-tom-tat" className="text-xs text-ink-2">
                      {ketThucHinh.trangThai === 'huy'
                        ? `Đã dừng. Vẽ xong ${ketThucHinh.xong}/${ketThucHinh.tong} hình, các hình đã vẽ vẫn được giữ.`
                        : ketThucHinh.trangThai === 'het_han_muc'
                          ? `Gemini đã hết hạn mức trong ngày. Vẽ xong ${ketThucHinh.xong}/${ketThucHinh.tong} hình; phần còn lại thử lại vào ngày mai hoặc bấm “Nạp hình” ở từng câu.`
                          : ketThucHinh.trangThai === 'dung_vi_loi'
                            ? `Gemini đang bận nên app tạm dừng. Vẽ xong ${ketThucHinh.xong}/${ketThucHinh.tong} hình; chờ một lúc rồi bấm “Thử vẽ nốt”.`
                            : `Vẽ xong ${ketThucHinh.xong}/${ketThucHinh.tong} hình${ketThucHinh.xong < ketThucHinh.tong ? ', hình chưa vẽ được xem lý do bên dưới' : ''}. Hãy so từng hình với ảnh gốc.`}
                    </p>
                  )}
                  {!dangVeHinh && loiHinh.size > 0 && (
                    <ul data-testid="ve-hinh-loi" className="space-y-0.5 text-xs text-warn-ink">
                      {[...loiHinh.entries()].slice(0, 12).map(([i, tin]) => (
                        <li key={i}>
                          • Câu {i + 1}: {tin}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}

              {(soThieuDapAn > 0 || deXuat.size > 0 || dangDeXuat || loiDeXuat) && (
                <section
                  aria-label="Đáp án AI đề xuất"
                  data-testid="de-xuat-panel"
                  className="space-y-2 rounded-xl border border-blue-200 bg-brand-soft px-4 py-3 text-sm text-ink"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Wand2 className="h-4 w-4 shrink-0 text-brand" aria-hidden />
                    <b>Đáp án</b>
                    {dangDeXuat && tienDo && (
                      <span role="status" data-testid="de-xuat-tien-do" className="flex items-center gap-1.5 text-ink-2">
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> AI đang giải các câu thiếu đáp án
                        {tienDo.lo > 0 ? ` (xong ${tienDo.lo}/${tienDo.tong} lô)` : '…'}
                      </span>
                    )}
                    {!dangDeXuat && soThieuDapAn > 0 && (
                      <span data-testid="nhap-de-thieu-dap-an">{soThieuDapAn} câu chưa có đáp án.</span>
                    )}
                    <span className="grow" />
                    {dangDeXuat ? (
                      <button type="button" className="btn-secondary h-9 px-3 text-sm" onClick={() => huyDeXuatRef.current?.abort()} data-testid="de-xuat-dung">
                        <X className="h-4 w-4" aria-hidden /> Dừng
                      </button>
                    ) : (
                      chonCauThieuDapAn(dsCau).filter((i) => !deXuat.has(i) && chon.has(i)).length > 0 && (
                        <button type="button" className="btn-primary h-9 px-3 text-sm" onClick={deXuatPhanConLai} data-testid="de-xuat-bat-dau">
                          <Sparkles className="h-4 w-4" aria-hidden /> {loiDeXuat || deXuat.size > 0 ? 'Tiếp tục nhờ AI giải' : 'Nhờ AI đề xuất đáp án'}
                        </button>
                      )
                    )}
                  </div>
                  {soThieuDapAn > 0 && !dangDeXuat && deXuat.size === 0 && !loiDeXuat && (
                    <p className="text-xs text-ink-2">
                      Đề gốc chưa có đáp án cho các câu này. AI sẽ giải từng câu{kiemChung ? ' hai lần độc lập và đối chiếu' : ''}; đáp án chỉ
                      được điền vào chỗ trống, đáp án có trong đề không bị đổi. Đáp án AI luôn có nhãn để thầy cô duyệt.
                    </p>
                  )}
                  {deXuat.size > 0 && (() => {
                    const t = thongKeDeXuat([...deXuat.values()]);
                    const khopChoDuyet = dsCau.filter((q, i) => chon.has(i) && trangThaiDapAnAI(q) === 'cho_duyet' && q.dapAnAI?.khop === true).length;
                    return (
                      <div className="flex flex-wrap items-center gap-2" data-testid="de-xuat-thong-ke">
                        {t.khop > 0 && <span className="chip chip-ok">{t.khop} câu hai lượt giải khớp</span>}
                        {t.motLuot > 0 && <span className="chip chip-warn">{t.motLuot} câu cần xem kỹ</span>}
                        {t.lech > 0 && <span className="chip chip-bad">{t.lech} câu hai lượt lệch: thầy cô chọn</span>}
                        {t.khongGiaiDuoc > 0 && <span className="chip chip-bad">{t.khongGiaiDuoc} câu AI chưa giải được</span>}
                        <span className="grow" />
                        {khopChoDuyet > 0 && (
                          <button
                            type="button"
                            className="btn-tint-emerald h-8 px-3 text-xs"
                            data-testid="de-xuat-duyet-khop"
                            onClick={() =>
                              setDsCau((d) => d.map((q, i) => (chon.has(i) && trangThaiDapAnAI(q) === 'cho_duyet' && q.dapAnAI?.khop === true ? duyetDapAnAI(q) : q)))
                            }
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Duyệt {khopChoDuyet} câu đã khớp
                          </button>
                        )}
                      </div>
                    );
                  })()}
                  {loiDeXuat && (
                    <p role="alert" data-testid="de-xuat-loi" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900">
                      {loiDeXuat}
                    </p>
                  )}
                  {thongBaoDeXuat && <p role="status" className="text-xs text-ink-2">{thongBaoDeXuat}</p>}
                </section>
              )}

              {Object.keys(ketQua.meta).length > 0 && (
                <div className="rounded-xl border border-line bg-white p-4 shadow-card">
                  <h2 className="text-sm font-bold text-ink">Đầu đề đọc được</h2>
                  <p className="mt-0.5 text-xs text-ink-3">Tích trường nào muốn đưa vào mẫu xuất đề (ghi đè đầu đề hiện tại).</p>
                  <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                    {TRUONG_META.filter((t) => ketQua.meta[t.khoa as keyof typeof ketQua.meta]).map((t) => (
                      <label key={t.khoa} className="flex items-start gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={metaChon.has(t.khoa)}
                          onChange={() => setMetaChon((s) => batTat(s, t.khoa))}
                          className="mt-1"
                        />
                        <span className="min-w-0">
                          <span className="text-xs font-semibold text-ink-3">{t.nhan}</span>
                          <br />
                          <span className="break-words">{ketQua.meta[t.khoa as keyof typeof ketQua.meta]}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-white px-4 py-3 shadow-card">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={chon.size === ketQua.questions.length}
                    onChange={(e) => setChon(e.target.checked ? new Set(ketQua.questions.map((_, i) => i)) : new Set())}
                  />
                  Chọn tất cả ({chon.size}/{ketQua.questions.length})
                </label>
                {soCanXem > 0 && <span className="chip chip-warn">{soCanXem} câu cần soát kỹ</span>}
                <span className="grow" />
                {questions.length > 0 && (
                  <select
                    value={cheDoGhep}
                    onChange={(e) => setCheDoGhep(e.target.value as CheDoGhep)}
                    aria-label="Cách ghép vào danh sách"
                    className="control-input h-10 px-2 text-sm"
                  >
                    <option value="them">Thêm vào cuối ({questions.length} câu hiện có)</option>
                    <option value="thay">Thay cả danh sách hiện có</option>
                  </select>
                )}
                <button
                  type="button"
                  className="btn-primary h-10 px-4 text-sm"
                  disabled={chon.size === 0}
                  onClick={themVaoDanhSach}
                  data-testid="nhap-de-them"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden /> Thêm vào danh sách
                </button>
              </div>

              {daThem && (
                <div role="status" className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200 bg-ok-soft px-4 py-3 text-sm text-ok-hover">
                  <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden />
                  <span className="min-w-0 flex-1">{daThem}</span>
                  <button type="button" className="btn-tint-emerald h-9 px-3 text-sm" onClick={onMoDanhSach}>
                    Xem danh sách
                  </button>
                  <button type="button" className="btn-secondary h-9 px-3 text-sm" onClick={onMoTronDe}>
                    Trộn đề
                  </button>
                </div>
              )}

              <ol className="space-y-3" aria-label="Các câu đã nhập">
                {dsCau.map((q, i) => {
                  const b = ketQua.bao[i];
                  const tc = nhanTinCay(b.doTinCay, b.trungThanh);
                  return (
                    <li
                      key={q.id}
                      className={`rounded-xl border bg-white p-4 shadow-card ${b.canXem ? 'border-amber-300' : 'border-line'} ${chon.has(i) ? '' : 'opacity-60'}`}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="flex items-center gap-2 text-sm font-bold text-ink">
                          <input type="checkbox" checked={chon.has(i)} onChange={() => setChon((s) => batTat(s, i))} />
                          Câu {b.so || i + 1}
                        </label>
                        <span className="chip chip-info">{NHAN_DANG_CAU_HO[q.dang]}</span>
                        <span className={`chip ${MAU_CHIP[tc.mau]}`}>{tc.nhan}</span>
                        <span className="chip chip-neutral">{NHAN_XU_LY[b.xuLy]}</span>
                        {q.hinh && <span className="chip chip-warn">Có hình, cần duyệt</span>}
                      </div>
                      <div className="mt-2 text-sm text-ink">
                        <MathText text={q.noiDung} />
                      </div>
                      {q.phuongAn.length > 0 && (
                        <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
                          {q.phuongAn.map((p, k) => (
                            <li key={k} className="flex gap-1.5">
                              {q.dang === 'nhieu_lua_chon' && (
                                <span className={`font-semibold ${q.dapAn === 'ABCD'[k] ? 'text-ok-hover' : 'text-ink-3'}`}>
                                  {'ABCD'[k]}.
                                </span>
                              )}
                              <MathText text={p} />
                            </li>
                          ))}
                        </ul>
                      )}
                      <DapAnCauNhap
                        cau={q}
                        deXuat={deXuat.get(i)}
                        dangDeXuat={dangGiai.has(i)}
                        choPhepAI={!dangDeXuat && cheDo !== 'chi_ma'}
                        onDoi={(moi) => doiCau(i, moi)}
                        onDeXuatLai={() => deXuatLaiMotCau(i)}
                      />
                      <NapHinhCauNhap
                        mon={mon}
                        rateLimitPerMinute={rateLimitPerMinute}
                        cau={q}
                        anhGoc={b.hinhGoc
                          .map((h) => ({ stt: h, xem: nguon?.xemTruocHinh[h - 1] ?? '', anh: nguon?.anhHinh[h - 1] ?? null }))
                          .filter((a) => !!a.xem)}
                        onDoiHinh={(h) => doiHinh(i, h)}
                        moSan={b.hinhGoc.length > 0 || !!b.coHinh || !!q.hinh}
                      />
                      {b.ghiChu.length > 0 && (
                        <ul className="mt-2 space-y-0.5 text-xs text-warn-ink">
                          {b.ghiChu.map((g, k) => (
                            <li key={k}>• {g}</li>
                          ))}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ol>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
