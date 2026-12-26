import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  CornerDownLeft,
  Delete,
  Download,
  Keyboard,
  Lock,
  Plus,
  Printer,
  RotateCcw,
  Settings2,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import type { CauHoi, DangCauHoi, MaDeDaTron } from '../types/exam.ts';
import {
  tongHopSaiLamLop,
  xuatSaiLamCsv,
} from '../utils/misconceptions.ts';
import {
  bangDiemCsv,
  deXuatDeOnBu,
  khoaTuMaDe,
  parseDanhSachLop,
  parseNhapNhanh,
  thongKeLop,
  type BaiLamHocSinh,
  type CauDapAn,
  type DeXuatOnBuBai,
  type HocSinhDaCham,
  type SoCauTheoDang,
  type TraLoiHocSinh,
  type TrangThaiCau,
} from '../utils/gradingStats.ts';
import {
  chamLopVoiCaiDat,
  dinhDangSoVN,
  docDuLieuChamDiem,
  layNhanXepLoai,
  luuDuLieuChamDiem,
  taiXuongCsv,
  taoCaiDatChamDiemMacDinh,
  taoTrangThaiChamDiemMacDinh,
  taoViDuNhapNhanh,
  tinhSoCauTuKhoa,
  xoaDuLieuChamDiem,
  type CaiDatChamDiem,
  type DongHocSinh,
  type TrangThaiChamDiem,
} from '../utils/gradingStorage.ts';
import { AnswerSheetPrint } from './AnswerSheetPrint.tsx';

export interface GradingStatsViewProps {
  shuffledVariants: MaDeDaTron[];
  cauHoiGoc?: CauHoi[];
  schoolName?: string;
  onStartRemedialCompose: (payload: {
    lessonIds: string[];
    lessonTitles: string[];
    totalQuestions: number;
    byLesson: DeXuatOnBuBai[];
  }) => void;
}

type SubTab = 'nhap_diem' | 'bang_diem' | 'thong_ke';
type EntryMode = 'bang' | 'toc_do';

const THU_TU_DANG: DangCauHoi[] = ['nhieu_lua_chon', 'dung_sai', 'tra_loi_ngan', 'tu_luan'];

const TRANG_THAI_META: Record<
  TrangThaiCau,
  { label: string; badgeClass: string }
> = {
  dung: {
    label: 'Đúng',
    badgeClass: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
  },
  mot_phan: {
    label: 'Một phần',
    badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200',
  },
  sai: {
    label: 'Sai',
    badgeClass: 'bg-rose-50 text-rose-800 border border-rose-200',
  },
  bo_trong: {
    label: 'Bỏ trống',
    badgeClass: 'bg-slate-100 text-slate-600 border border-slate-200',
  },
};

function makeStudentId(): string {
  return `hs-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function buildQuickStringWithoutEssay(
  quick: string,
  soCau: SoCauTheoDang,
  essayScores: string[],
): string {
  if (soCau.tu_luan <= 0) return quick;
  const nonEssaySections = THU_TU_DANG.filter(
    (d) => d !== 'tu_luan' && soCau[d] > 0,
  ).length;
  const cleanedEssay = essayScores
    .slice(0, soCau.tu_luan)
    .map((v) => {
      const t = v.trim();
      return t === '' ? '-' : t.replace(/\s+/g, '');
    })
    .join(' ');
  if (nonEssaySections === 0) return cleanedEssay;

  const trimmed = quick.trim();
  if (!trimmed) {
    const blanks = Array.from({ length: nonEssaySections }, () => '-').join(' | ');
    return `${blanks} | ${cleanedEssay}`;
  }
  const parts = trimmed.split(/[|/\n]/).map((p) => p.trim());
  const nonEssayParts = parts.slice(0, nonEssaySections);
  while (nonEssayParts.length < nonEssaySections) nonEssayParts.push('');
  return `${nonEssayParts.join(' | ')} | ${cleanedEssay}`;
}

function extractEssayScoresFromQuick(
  quick: string,
  soCau: SoCauTheoDang,
): string[] {
  if (soCau.tu_luan <= 0) return [];
  const parsed = parseNhapNhanh(quick, soCau);
  const start =
    soCau.nhieu_lua_chon + soCau.dung_sai + soCau.tra_loi_ngan;
  return Array.from({ length: soCau.tu_luan }, (_, i) => {
    const v = parsed.traLoi[start + i];
    return v === null || v === undefined ? '' : String(v);
  });
}

function buildParsedSubmission(
  hs: DongHocSinh,
  soCauByCode: Map<string, SoCauTheoDang>,
  defaultSoCau: SoCauTheoDang,
): { baiLam: BaiLamHocSinh; canhBao: string[] } {
  const soCau = soCauByCode.get(hs.maDe) ?? defaultSoCau;
  // Ghép phần nhập nhanh (chủ yếu Phần I, II, III) và điểm tự luận nhập tay (Phần IV)
  let traLoi: TraLoiHocSinh[] = [];
  let canhBao: string[] = [];

  if (soCau.tu_luan > 0) {
    const nonEssayCount =
      soCau.nhieu_lua_chon + soCau.dung_sai + soCau.tra_loi_ngan;
    const nonEssaySoCau: SoCauTheoDang = {
      ...soCau,
      tu_luan: 0,
    };
    const hasManualEssay = hs.diemTuLuan.some((v) => v.trim() !== '');
    const userHasEssaySeparator =
      hs.nhapNhanh.split(/[|/\n]/).length >
      THU_TU_DANG.filter((d) => d !== 'tu_luan' && soCau[d] > 0).length;

    if (userHasEssaySeparator && !hasManualEssay) {
      const full = parseNhapNhanh(hs.nhapNhanh, soCau);
      traLoi = full.traLoi;
      canhBao = full.canhBao;
    } else if (nonEssayCount > 0) {
      const rawNonEssay = hs.nhapNhanh
        .split(/[|/\n]/)
        .slice(0, THU_TU_DANG.filter((d) => d !== 'tu_luan' && soCau[d] > 0).length)
        .join(' | ');
      const parsedObj = rawNonEssay.trim()
        ? parseNhapNhanh(rawNonEssay, nonEssaySoCau)
        : {
            traLoi: Array.from({ length: nonEssayCount }, () => null as TraLoiHocSinh),
            canhBao: [],
          };
      canhBao = parsedObj.canhBao;
      const essayVals: TraLoiHocSinh[] = Array.from(
        { length: soCau.tu_luan },
        (_, i) => {
          const v = (hs.diemTuLuan[i] ?? '').trim();
          return v === '' ? null : v;
        },
      );
      traLoi = [...parsedObj.traLoi, ...essayVals];
    } else {
      traLoi = Array.from({ length: soCau.tu_luan }, (_, i) => {
        const v = (hs.diemTuLuan[i] ?? '').trim();
        return v === '' ? null : v;
      });
    }
  } else {
    if (!hs.nhapNhanh.trim()) {
      traLoi = Array.from(
        {
          length:
            soCau.nhieu_lua_chon +
            soCau.dung_sai +
            soCau.tra_loi_ngan +
            soCau.tu_luan,
        },
        () => null as TraLoiHocSinh,
      );
    } else {
      const parsed = parseNhapNhanh(hs.nhapNhanh, soCau);
      traLoi = parsed.traLoi;
      canhBao = parsed.canhBao;
    }
  }

  return {
    baiLam: {
      stt: hs.stt,
      hoTen: hs.hoTen,
      maDe: hs.maDe,
      traLoi,
    },
    canhBao,
  };
}

function ScoreHistogramSvg({
  phoDiem,
}: {
  phoDiem: Array<{ tu: number; den: number; soHS: number }>;
}) {
  const width = 560;
  const height = 210;
  const padL = 34;
  const padR = 14;
  const padT = 22;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const maxVal = Math.max(1, ...phoDiem.map((b) => b.soHS));
  const stepCount = Math.min(4, maxVal);
  const slotW = plotW / 10;
  const barW = Math.min(34, slotW - 10);

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-auto"
      role="img"
      aria-label="Biểu đồ phổ điểm 10 khoảng từ 0 đến 10"
      data-testid="score-histogram-svg"
    >
      {/* Gridlines & Y ticks */}
      {Array.from({ length: stepCount + 1 }).map((_, idx) => {
        const val = Math.round((maxVal * idx) / stepCount);
        const y = padT + plotH - (val / maxVal) * plotH;
        return (
          <g key={idx}>
            <line
              x1={padL}
              y1={y}
              x2={width - padR}
              y2={y}
              stroke="#e2e8f0"
              strokeWidth={1}
              strokeDasharray={idx === 0 ? undefined : '3 3'}
            />
            <text
              x={padL - 8}
              y={y + 4}
              textAnchor="end"
              fontSize="11"
              fill="#64748b"
            >
              {val}
            </text>
          </g>
        );
      })}

      {/* Bars */}
      {phoDiem.map((b, idx) => {
        const barH = b.soHS > 0 ? Math.max(3, (b.soHS / maxVal) * plotH) : 0;
        const x = padL + idx * slotW + (slotW - barW) / 2;
        const y = padT + plotH - barH;
        const fill =
          b.tu >= 8
            ? '#059669'
            : b.tu >= 6
              ? '#2563eb'
              : b.tu >= 5
                ? '#d97706'
                : '#e11d48';
        return (
          <g key={`${b.tu}-${b.den}`}>
            <rect
              x={x}
              y={y}
              width={barW}
              height={barH}
              rx={4}
              fill={fill}
              opacity={b.soHS > 0 ? 0.92 : 0}
            />
            {b.soHS > 0 && (
              <text
                x={x + barW / 2}
                y={y - 5}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="#0f172a"
              >
                {b.soHS}
              </text>
            )}
            <text
              x={padL + idx * slotW + slotW / 2}
              y={height - 12}
              textAnchor="middle"
              fontSize="10.5"
              fill="#475569"
            >
              {idx === 9 ? '9–10' : `${b.tu}–${b.den}`}
            </text>
          </g>
        );
      })}

      {/* X baseline */}
      <line
        x1={padL}
        y1={padT + plotH}
        x2={width - padR}
        y2={padT + plotH}
        stroke="#94a3b8"
        strokeWidth={1.2}
      />
    </svg>
  );
}

export function GradingStatsView({
  shuffledVariants,
  cauHoiGoc = [],
  schoolName,
  onStartRemedialCompose,
}: GradingStatsViewProps) {
  const [subTab, setSubTab] = useState<SubTab>('nhap_diem');
  const [entryMode, setEntryMode] = useState<EntryMode>('bang');
  const [loaded, setLoaded] = useState(false);
  const [state, setState] = useState<TrangThaiChamDiem>(
    taoTrangThaiChamDiemMacDinh,
  );
  const [showSettings, setShowSettings] = useState(false);
  const [showPasteBox, setShowPasteBox] = useState(true);
  const [pasteText, setPasteText] = useState('');
  const [pasteWarnings, setPasteWarnings] = useState<string[]>([]);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showAnswerSheet, setShowAnswerSheet] = useState(false);
  const [expandedStudentKey, setExpandedStudentKey] = useState<string | null>(
    null,
  );
  const [speedIndex, setSpeedIndex] = useState(0);

  // Tùy chọn xuất CSV
  const [csvDelimiter, setCsvDelimiter] = useState<';' | ','>(';');
  const [csvIncludeDetail, setCsvIncludeDetail] = useState(false);

  // Đề xuất đề ôn bù
  const [remedialCount, setRemedialCount] = useState(10);

  // 1) Chuẩn bị khóa từ các mã đề đã trộn bằng khoaTuMaDe
  const khoaList = useMemo(
    () => shuffledVariants.map(khoaTuMaDe),
    [shuffledVariants],
  );
  const examCodes = useMemo(
    () => khoaList.map((k) => k.maDe),
    [khoaList],
  );
  const defaultCode = examCodes[0] ?? '';

  const soCauByCode = useMemo(() => {
    const map = new Map<string, SoCauTheoDang>();
    for (const k of khoaList) map.set(k.maDe, tinhSoCauTuKhoa(k));
    return map;
  }, [khoaList]);

  const defaultSoCau = useMemo(
    () => tinhSoCauTuKhoa(khoaList[0]),
    [khoaList],
  );

  const nonEssaySoCau = useMemo<SoCauTheoDang>(
    () => ({ ...defaultSoCau, tu_luan: 0 }),
    [defaultSoCau],
  );

  const quickExample = useMemo(
    () => taoViDuNhapNhanh(nonEssaySoCau),
    [nonEssaySoCau],
  );

  // Bản đồ số thứ tự thân thiện theo cauHoiGocId từ mã đề đầu tiên
  const questionMetaById = useMemo(() => {
    const map = new Map<
      string,
      { label: string; lessonTitle?: string; dang: DangCauHoi; snippet: string }
    >();
    const first = shuffledVariants[0];
    if (!first) return map;
    const partLabel: Record<DangCauHoi, string> = {
      nhieu_lua_chon: 'I',
      dung_sai: 'II',
      tra_loi_ngan: 'III',
      tu_luan: 'IV',
    };
    for (const q of first.tatCaCauHoi) {
      map.set(q.cauHoiGocId, {
        label: `${partLabel[q.dang]}.${q.thuTuTrongPhan}`,
        lessonTitle: q.lessonTitle,
        dang: q.dang,
        snippet: q.noiDung.replace(/\s+/g, ' ').slice(0, 72),
      });
    }
    return map;
  }, [shuffledVariants]);

  // Nạp dữ liệu học sinh từ IndexedDB (CHỈ lưu cục bộ trên máy)
  useEffect(() => {
    let active = true;
    void docDuLieuChamDiem().then((saved) => {
      if (!active) return;
      setState(saved);
      if (saved.danhSach.length > 0) setShowPasteBox(false);
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Tự động lưu vào IndexedDB khi dữ liệu thay đổi
  useEffect(() => {
    if (!loaded) return;
    void luuDuLieuChamDiem(state);
  }, [loaded, state]);

  // Đảm bảo chỉ số nhập tốc độ luôn hợp lệ
  useEffect(() => {
    if (state.danhSach.length === 0) {
      setSpeedIndex(0);
    } else if (speedIndex >= state.danhSach.length) {
      setSpeedIndex(state.danhSach.length - 1);
    }
  }, [speedIndex, state.danhSach.length]);

  const updateSettings = useCallback(
    (patch: Partial<CaiDatChamDiem>) => {
      setState((prev) => ({
        ...prev,
        caiDat: {
          ...prev.caiDat,
          ...patch,
        },
      }));
    },
    [],
  );

  // 2) Dán danh sách lớp từ Excel
  const handleImportRoster = useCallback(
    (mode: 'replace' | 'append') => {
      const parsed = parseDanhSachLop(pasteText);
      setPasteWarnings(parsed.canhBao);
      if (parsed.hocSinh.length === 0) return;

      setState((prev) => {
        const startStt =
          mode === 'append' && prev.danhSach.length > 0
            ? Math.max(...prev.danhSach.map((s) => s.stt)) + 1
            : 1;
        const added: DongHocSinh[] = parsed.hocSinh.map((h, i) => ({
          id: makeStudentId(),
          stt: mode === 'append' ? startStt + i : h.stt,
          hoTen: h.hoTen,
          maDe: defaultCode,
          nhapNhanh: '',
          diemTuLuan: Array.from({ length: defaultSoCau.tu_luan }, () => ''),
        }));
        return {
          ...prev,
          danhSach: mode === 'append' ? [...prev.danhSach, ...added] : added,
        };
      });
      setShowPasteBox(false);
    },
    [defaultCode, defaultSoCau.tu_luan, pasteText],
  );

  const handleAddStudent = useCallback(() => {
    setState((prev) => {
      const nextStt =
        prev.danhSach.length > 0
          ? Math.max(...prev.danhSach.map((s) => s.stt)) + 1
          : 1;
      const newIdx = prev.danhSach.length;
      setSpeedIndex(newIdx);
      return {
        ...prev,
        danhSach: [
          ...prev.danhSach,
          {
            id: makeStudentId(),
            stt: nextStt,
            hoTen: `Học sinh ${nextStt}`,
            maDe: defaultCode,
            nhapNhanh: '',
            diemTuLuan: Array.from({ length: defaultSoCau.tu_luan }, () => ''),
          },
        ],
      };
    });
  }, [defaultCode, defaultSoCau.tu_luan]);

  const handleUpdateStudent = useCallback(
    (id: string, patch: Partial<DongHocSinh>) => {
      setState((prev) => ({
        ...prev,
        danhSach: prev.danhSach.map((s) =>
          s.id === id ? { ...s, ...patch } : s,
        ),
      }));
    },
    [],
  );

  const handleUpdateEssayScore = useCallback(
    (id: string, essayIdx: number, value: string) => {
      setState((prev) => ({
        ...prev,
        danhSach: prev.danhSach.map((s) => {
          if (s.id !== id) return s;
          const next = Array.from(
            { length: Math.max(defaultSoCau.tu_luan, essayIdx + 1) },
            (_, i) => s.diemTuLuan[i] ?? '',
          );
          next[essayIdx] = value;
          return { ...s, diemTuLuan: next };
        }),
      }));
    },
    [defaultSoCau.tu_luan],
  );

  const handleDeleteStudent = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      danhSach: prev.danhSach.filter((s) => s.id !== id),
    }));
  }, []);

  const handleClearAllStudentData = useCallback(async () => {
    await xoaDuLieuChamDiem();
    setState(taoTrangThaiChamDiemMacDinh());
    setPasteText('');
    setPasteWarnings([]);
    setShowClearConfirm(false);
    setShowPasteBox(true);
    setExpandedStudentKey(null);
  }, []);

  // Phân tích từng dòng nhập nhanh & phát cảnh báo tức thì
  const parsedRows = useMemo(
    () =>
      state.danhSach.map((hs) => ({
        hs,
        ...buildParsedSubmission(hs, soCauByCode, defaultSoCau),
      })),
    [defaultSoCau, soCauByCode, state.danhSach],
  );

  const warningCount = useMemo(
    () => parsedRows.filter((r) => r.canhBao.length > 0).length,
    [parsedRows],
  );

  // 4) Chấm cả lớp
  const gradingResult = useMemo(
    () =>
      chamLopVoiCaiDat(
        khoaList,
        parsedRows.map((r) => r.baiLam),
        state.caiDat,
      ),
    [khoaList, parsedRows, state.caiDat],
  );

  // 5) Thống kê lớp
  const stats = useMemo(
    () =>
      thongKeLop(gradingResult.daCham, khoaList, {
        nguong: state.caiDat.nguongXepLoai,
        nguongNhamChung: state.caiDat.nguongNhamChung,
      }),
    [
      gradingResult.daCham,
      khoaList,
      state.caiDat.nguongNhamChung,
      state.caiDat.nguongXepLoai,
    ],
  );

  // 5b) Tổng hợp sai lầm điển hình theo lớp (Bước 5C-2)
  const saiLamAnalysis = useMemo(
    () => tongHopSaiLamLop(gradingResult.daCham, khoaList, cauHoiGoc),
    [gradingResult.daCham, khoaList, cauHoiGoc],
  );

  // 6) Đề xuất đề ôn bù
  const remedialProposal = useMemo(
    () =>
      deXuatDeOnBu(stats.theoBai, {
        soCau: Math.max(1, Math.floor(remedialCount || 0)),
        nguongYeu: state.caiDat.nguongBaiYeu,
      }),
    [remedialCount, state.caiDat.nguongBaiYeu, stats.theoBai],
  );

  // Bàn phím tốc độ (chế độ nhập tốc độ)
  const currentSpeedStudent = state.danhSach[speedIndex] ?? null;
  const currentSpeedParsed = currentSpeedStudent
    ? parsedRows[speedIndex]
    : null;

  const handleSpeedKey = useCallback(
    (key: string) => {
      if (!currentSpeedStudent) return;
      const cur = currentSpeedStudent.nhapNhanh;
      if (key === 'BACKSPACE') {
        handleUpdateStudent(currentSpeedStudent.id, {
          nhapNhanh: cur.slice(0, -1),
        });
        return;
      }
      if (key === 'CLEAR') {
        handleUpdateStudent(currentSpeedStudent.id, { nhapNhanh: '' });
        return;
      }
      if (key === 'ENTER') {
        if (speedIndex + 1 < state.danhSach.length) {
          setSpeedIndex(speedIndex + 1);
        }
        return;
      }
      if (key === 'SEP') {
        const next = cur.endsWith(' | ') || cur.length === 0 ? cur : `${cur.trimEnd()} | `;
        handleUpdateStudent(currentSpeedStudent.id, { nhapNhanh: next });
        return;
      }
      if (key === 'SPACE') {
        handleUpdateStudent(currentSpeedStudent.id, {
          nhapNhanh: `${cur} `,
        });
        return;
      }
      handleUpdateStudent(currentSpeedStudent.id, {
        nhapNhanh: `${cur}${key}`,
      });
    },
    [
      currentSpeedStudent,
      handleUpdateStudent,
      speedIndex,
      state.danhSach.length,
    ],
  );

  const handleExportCsv = useCallback(() => {
    const csv = bangDiemCsv(gradingResult.daCham, {
      delimiter: csvDelimiter,
      decimalComma: csvDelimiter === ';',
      bom: true,
      chiTietTungCau: csvIncludeDetail,
    });
    const safeClass = (state.tenLop || 'lop')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-|-$/g, '');
    taiXuongCsv(csv, `bang-diem-${safeClass || 'lop'}.csv`);
  }, [csvDelimiter, csvIncludeDetail, gradingResult.daCham, state.tenLop]);

  const khoaByCode = useMemo(
    () => new Map(khoaList.map((k) => [k.maDe, k])),
    [khoaList],
  );

  const getQuestionChoiceLabel = useCallback(
    (maDe: string, qi: number, chon: string): string => {
      const q: CauDapAn | undefined = khoaByCode.get(maDe)?.cauHoi[qi];
      if (!q?.phuongAn) return chon;
      const idx = chon.charCodeAt(0) - 65;
      const text = q.phuongAn[idx];
      return text ? `${chon} (${text.replace(/^[A-D][.)]\s*/, '').slice(0, 28)})` : chon;
    },
    [khoaByCode],
  );

  const handleStudentKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>, idx: number) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const nextIdx = idx + 1;
        if (nextIdx < state.danhSach.length) {
          const el = document.querySelector<HTMLInputElement>(
            `[data-testid="quick-input-${nextIdx}"]`,
          );
          el?.focus();
          el?.select();
        }
      }
    },
    [state.danhSach.length],
  );

  // Sync essay scores manually if teacher pasted full line containing essay part
  const handleApplyEssayFromQuick = useCallback(
    (hs: DongHocSinh) => {
      const soCau = soCauByCode.get(hs.maDe) ?? defaultSoCau;
      const vals = extractEssayScoresFromQuick(hs.nhapNhanh, soCau);
      if (vals.length > 0) {
        handleUpdateStudent(hs.id, { diemTuLuan: vals });
      }
    },
    [defaultSoCau, handleUpdateStudent, soCauByCode],
  );

  // Prevent unused import warning while keeping helper available
  void buildQuickStringWithoutEssay;

  return (
    <div className="space-y-5" data-testid="grading-stats-view">
      {/* Header Toolbar */}
      <div className="surface-card px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
              Chấm điểm &amp; thống kê
            </h1>
            <span
              className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800"
              title="Họ tên và điểm học sinh chỉ được lưu cục bộ trong IndexedDB trên trình duyệt của bạn, không bao giờ gửi lên máy chủ hay Gemini."
            >
              <Lock className="w-3 h-3" aria-hidden="true" />
              Chỉ lưu trên máy (IndexedDB)
            </span>
          </div>
          <p className="text-xs text-slate-500">
            {examCodes.length} mã đề đã nạp khóa ({examCodes.join(', ')}) · Phần I: {defaultSoCau.nhieu_lua_chon} · Phần II: {defaultSoCau.dung_sai} · Phần III: {defaultSoCau.tra_loi_ngan} · Phần IV: {defaultSoCau.tu_luan}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={state.tenLop}
            onChange={(e) =>
              setState((prev) => ({ ...prev, tenLop: e.target.value }))
            }
            placeholder="Tên lớp (VD: 10A1)"
            aria-label="Tên lớp"
            data-testid="grading-class-name-input"
            className="control-input px-3 py-1.5 text-xs w-36"
          />
          <button
            type="button"
            data-testid="grading-settings-btn"
            onClick={() => setShowSettings((v) => !v)}
            className={`px-3 py-1.5 text-xs cursor-pointer ${showSettings ? 'btn-tint-blue' : 'btn-secondary'}`}
          >
            <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
            Cài đặt chấm điểm
          </button>
          <button
            type="button"
            data-testid="open-answer-sheet-btn"
            onClick={() => setShowAnswerSheet(true)}
            className="btn-secondary px-3 py-1.5 text-xs cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
            In phiếu trả lời
          </button>
          <button
            type="button"
            data-testid="clear-student-data-btn"
            onClick={() => setShowClearConfirm(true)}
            className="btn-danger-ghost px-3 py-1.5 text-xs cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            Xóa dữ liệu học sinh
          </button>
        </div>
      </div>

      {/* Collapsible Grading Settings */}
      {showSettings && (
        <section
          aria-label="Cài đặt quy tắc chấm điểm"
          data-testid="grading-settings-panel"
          className="surface-card p-5 space-y-4 border-blue-200/80"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Cài đặt quy tắc chấm điểm &amp; xếp loại
              </h2>
              <p className="text-xs text-slate-500">
                Lưu cục bộ trên máy. Mọi thay đổi được áp dụng tức thì cho bảng điểm và thống kê.
              </p>
            </div>
            <button
              type="button"
              onClick={() => updateSettings(taoCaiDatChamDiemMacDinh())}
              className="btn-secondary px-3 py-1.5 text-xs cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Khôi phục mặc định
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Đúng/Sai ratios */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                  Tỉ lệ điểm câu Đúng / Sai (mặc định tham khảo 2025)
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Lấy mặc định từ TY_LE_CHAM_DUNG_SAI (0,1 / 0,25 / 0,5 / 1,0).
                </p>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {([1, 2, 3, 4] as const).map((k) => (
                  <label key={k} className="space-y-1 text-xs">
                    <span className="block text-slate-600 font-medium">
                      Đúng {k} ý
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={1}
                      step={0.05}
                      data-testid={`tf-ratio-${k}`}
                      value={state.caiDat.tyLeDungSai[k]}
                      onChange={(e) => {
                        const v = Math.min(1, Math.max(0, Number(e.target.value) || 0));
                        updateSettings({
                          tyLeDungSai: { ...state.caiDat.tyLeDungSai, [k]: v },
                        });
                      }}
                      className="control-input w-full px-2.5 py-1.5 text-xs tabular-nums"
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* Classification thresholds */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                  Ngưỡng xếp loại (thang điểm 10)
                </h3>
                <p className="text-[11px] text-amber-800 mt-0.5">
                  Lưu ý: Vui lòng đối chiếu ngưỡng xếp loại với quy định hiện hành của Bộ GD&amp;ĐT và của nhà trường.
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <label className="space-y-1 text-xs">
                  <span className="block text-emerald-700 font-semibold">Giỏi từ</span>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    step={0.1}
                    data-testid="threshold-gioi"
                    value={state.caiDat.nguongXepLoai.gioi}
                    onChange={(e) =>
                      updateSettings({
                        nguongXepLoai: {
                          ...state.caiDat.nguongXepLoai,
                          gioi: Number(e.target.value) || 0,
                        },
                      })
                    }
                    className="control-input w-full px-2.5 py-1.5 text-xs tabular-nums"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="block text-blue-700 font-semibold">Khá từ</span>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    step={0.1}
                    data-testid="threshold-kha"
                    value={state.caiDat.nguongXepLoai.kha}
                    onChange={(e) =>
                      updateSettings({
                        nguongXepLoai: {
                          ...state.caiDat.nguongXepLoai,
                          kha: Number(e.target.value) || 0,
                        },
                      })
                    }
                    className="control-input w-full px-2.5 py-1.5 text-xs tabular-nums"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="block text-amber-700 font-semibold">TB từ</span>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    step={0.1}
                    data-testid="threshold-tb"
                    value={state.caiDat.nguongXepLoai.trungBinh}
                    onChange={(e) =>
                      updateSettings({
                        nguongXepLoai: {
                          ...state.caiDat.nguongXepLoai,
                          trungBinh: Number(e.target.value) || 0,
                        },
                      })
                    }
                    className="control-input w-full px-2.5 py-1.5 text-xs tabular-nums"
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1 text-xs">
              <span className="block text-slate-700 font-semibold">
                Sai số câu trả lời ngắn
              </span>
              <input
                type="number"
                min={0}
                step={0.01}
                value={state.caiDat.dungSaiTraLoiNgan}
                onChange={(e) =>
                  updateSettings({
                    dungSaiTraLoiNgan: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="control-input w-full px-3 py-1.5 text-xs tabular-nums"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="block text-slate-700 font-semibold">
                Ngưỡng nghi nhầm chung (%)
              </span>
              <input
                type="number"
                min={5}
                max={100}
                step={5}
                value={Math.round(state.caiDat.nguongNhamChung * 100)}
                onChange={(e) =>
                  updateSettings({
                    nguongNhamChung: Math.min(
                      1,
                      Math.max(0.05, (Number(e.target.value) || 30) / 100),
                    ),
                  })
                }
                className="control-input w-full px-3 py-1.5 text-xs tabular-nums"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="block text-slate-700 font-semibold">
                Ngưỡng bài yếu ôn bù (%)
              </span>
              <input
                type="number"
                min={10}
                max={95}
                step={5}
                value={Math.round(state.caiDat.nguongBaiYeu * 100)}
                onChange={(e) =>
                  updateSettings({
                    nguongBaiYeu: Math.min(
                      0.95,
                      Math.max(0.1, (Number(e.target.value) || 50) / 100),
                    ),
                  })
                }
                className="control-input w-full px-3 py-1.5 text-xs tabular-nums"
              />
            </label>
          </div>
        </section>
      )}

      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200">
        <div className="flex items-center gap-1" role="tablist" aria-label="Các mục chấm điểm">
          {(
            [
              {
                key: 'nhap_diem',
                label: `Nhập điểm (${state.danhSach.length})`,
                icon: Keyboard,
              },
              {
                key: 'bang_diem',
                label: `Bảng điểm (${gradingResult.daCham.length})`,
                icon: Table2,
              },
              {
                key: 'thong_ke',
                label: 'Thống kê & Đề ôn bù',
                icon: BarChart3,
              },
            ] as const
          ).map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={subTab === key}
              data-testid={`grading-subtab-${key}`}
              onClick={() => setSubTab(key)}
              className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                subTab === key
                  ? 'border-blue-600 text-blue-700'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        {warningCount > 0 && (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg mb-1">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
            {warningCount} dòng có cảnh báo nhập liệu
          </span>
        )}
      </div>

      {/* =================== SUB-TAB 1: NHẬP ĐIỂM =================== */}
      {subTab === 'nhap_diem' && (
        <div className="space-y-4">
          {/* Excel paste card */}
          <section className="surface-card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ClipboardPaste className="w-4 h-4 text-blue-600" aria-hidden="true" />
                <h2 className="text-sm font-bold text-slate-900">
                  Danh sách lớp (dán từ Excel hoặc thêm tay)
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="toggle-paste-box-btn"
                  onClick={() => setShowPasteBox((v) => !v)}
                  className="btn-secondary px-3 py-1.5 text-xs cursor-pointer"
                >
                  {showPasteBox ? 'Ẩn ô dán' : 'Dán từ Excel'}
                </button>
                <button
                  type="button"
                  data-testid="add-student-btn"
                  onClick={handleAddStudent}
                  className="btn-tint-blue px-3 py-1.5 text-xs cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Thêm học sinh
                </button>
              </div>
            </div>

            {showPasteBox && (
              <div className="space-y-2.5 pt-1">
                <textarea
                  rows={5}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  data-testid="roster-paste-textarea"
                  placeholder={
                    'STT\tHọ và tên\n1\tNguyễn Văn An\n2\tTrần Thị Bình\n(Hoặc dán chỉ một cột họ tên, mỗi học sinh một dòng)'
                  }
                  className="control-input w-full p-3 text-xs font-mono leading-relaxed"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="roster-import-replace-btn"
                    onClick={() => handleImportRoster('replace')}
                    disabled={!pasteText.trim()}
                    className="btn-primary px-3.5 py-2 text-xs cursor-pointer"
                  >
                    Nạp danh sách (thay thế)
                  </button>
                  <button
                    type="button"
                    data-testid="roster-import-append-btn"
                    onClick={() => handleImportRoster('append')}
                    disabled={!pasteText.trim()}
                    className="btn-secondary px-3.5 py-2 text-xs cursor-pointer"
                  >
                    Nối thêm vào cuối
                  </button>
                </div>
              </div>
            )}

            {pasteWarnings.length > 0 && (
              <div
                role="alert"
                data-testid="roster-warnings"
                className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 space-y-1"
              >
                <p className="font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                  Cảnh báo danh sách lớp:
                </p>
                <ul className="list-disc pl-5 space-y-0.5">
                  {pasteWarnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* Format guide + Entry mode switch */}
          <div className="surface-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-slate-900">
                  Nhập bài làm học sinh
                </h2>
                <p className="text-xs text-slate-600">
                  Ngăn cách các phần bằng <code className="px-1 py-0.5 rounded bg-slate-100 font-mono">|</code>,{' '}
                  <code className="px-1 py-0.5 rounded bg-slate-100 font-mono">/</code> hoặc xuống dòng.
                  {quickExample && (
                    <>
                      {' '}Ví dụ mẫu:{' '}
                      <code
                        className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200 font-mono"
                        data-testid="quick-format-example"
                      >
                        {quickExample}
                      </code>
                    </>
                  )}
                </p>
              </div>

              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
                <button
                  type="button"
                  data-testid="entry-mode-table-btn"
                  onClick={() => setEntryMode('bang')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    entryMode === 'bang'
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Table2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Bảng nhập nhanh
                </button>
                <button
                  type="button"
                  data-testid="entry-mode-speed-btn"
                  onClick={() => setEntryMode('toc_do')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    entryMode === 'toc_do'
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Keyboard className="w-3.5 h-3.5" aria-hidden="true" />
                  Nhập tốc độ
                </button>
              </div>
            </div>

            {state.danhSach.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 py-10 px-4 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-700">
                  Chưa có học sinh trong danh sách
                </p>
                <p className="text-xs text-slate-500">
                  Dán danh sách lớp từ Excel ở trên hoặc nhấn &ldquo;Thêm học sinh&rdquo; để bắt đầu nhập bài làm.
                </p>
              </div>
            ) : entryMode === 'toc_do' && currentSpeedStudent ? (
              /* SPEED ENTRY MODE (Mobile-friendly virtual keypad, inputMode="none") */
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-1" data-testid="speed-entry-panel">
                <div className="lg:col-span-7 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Đang nhập ({speedIndex + 1}/{state.danhSach.length})
                      </div>
                      <div className="text-base font-bold text-slate-900">
                        {currentSpeedStudent.stt}. {currentSpeedStudent.hoTen}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={currentSpeedStudent.maDe}
                        onChange={(e) =>
                          handleUpdateStudent(currentSpeedStudent.id, {
                            maDe: e.target.value,
                          })
                        }
                        aria-label="Chọn mã đề"
                        data-testid="speed-exam-code-select"
                        className="control-input px-3 py-1.5 text-xs font-semibold"
                      >
                        {examCodes.map((code) => (
                          <option key={code} value={code}>
                            Mã đề {code}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={speedIndex <= 0}
                        onClick={() => setSpeedIndex((i) => Math.max(0, i - 1))}
                        className="btn-secondary px-2.5 py-1.5 text-xs cursor-pointer"
                      >
                        Trước
                      </button>
                      <button
                        type="button"
                        disabled={speedIndex + 1 >= state.danhSach.length}
                        onClick={() =>
                          setSpeedIndex((i) =>
                            Math.min(state.danhSach.length - 1, i + 1),
                          )
                        }
                        className="btn-secondary px-2.5 py-1.5 text-xs cursor-pointer"
                      >
                        Sau
                      </button>
                    </div>
                  </div>

                  {/* Display box with inputMode="none" so OS keyboard stays hidden on mobile */}
                  <div>
                    <input
                      type="text"
                      inputMode="none"
                      value={currentSpeedStudent.nhapNhanh}
                      onChange={(e) =>
                        handleUpdateStudent(currentSpeedStudent.id, {
                          nhapNhanh: e.target.value,
                        })
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSpeedKey('ENTER');
                        }
                      }}
                      data-testid="speed-entry-input"
                      placeholder={quickExample || 'Dùng bàn phím lớn bên dưới...'}
                      className="control-input w-full px-4 py-3 text-base font-mono font-semibold tracking-wider text-slate-900"
                    />
                    {currentSpeedParsed && currentSpeedParsed.canhBao.length > 0 && (
                      <div className="mt-1.5 text-xs text-amber-800 space-y-0.5">
                        {currentSpeedParsed.canhBao.map((w, i) => (
                          <p key={i} className="flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600" aria-hidden="true" />
                            {w}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Virtual keypad */}
                  <div className="space-y-2.5 select-none">
                    <div className="grid grid-cols-4 gap-2">
                      {(['A', 'B', 'C', 'D'] as const).map((k) => (
                        <button
                          key={k}
                          type="button"
                          data-testid={`keypad-${k}`}
                          onClick={() => handleSpeedKey(k)}
                          className="h-14 rounded-xl border border-blue-200 bg-blue-50 text-xl font-extrabold text-blue-900 shadow-xs active:scale-95 hover:bg-blue-100 transition cursor-pointer"
                        >
                          {k}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      <button
                        type="button"
                        data-testid="keypad-Đ"
                        onClick={() => handleSpeedKey('Đ')}
                        className="h-13 rounded-xl border border-emerald-200 bg-emerald-50 text-lg font-extrabold text-emerald-900 shadow-xs active:scale-95 hover:bg-emerald-100 transition cursor-pointer"
                      >
                        Đ
                      </button>
                      <button
                        type="button"
                        data-testid="keypad-S"
                        onClick={() => handleSpeedKey('S')}
                        className="h-13 rounded-xl border border-rose-200 bg-rose-50 text-lg font-extrabold text-rose-900 shadow-xs active:scale-95 hover:bg-rose-100 transition cursor-pointer"
                      >
                        S
                      </button>
                      <button
                        type="button"
                        data-testid="keypad-blank"
                        onClick={() => handleSpeedKey('-')}
                        className="h-13 rounded-xl border border-slate-300 bg-white text-sm leading-tight font-bold text-slate-700 shadow-xs active:scale-95 hover:bg-slate-50 transition cursor-pointer px-1"
                      >
                        - (trống)
                      </button>
                      <button
                        type="button"
                        data-testid="keypad-sep"
                        onClick={() => handleSpeedKey('SEP')}
                        className="h-13 rounded-xl border border-slate-300 bg-slate-100 text-sm sm:text-base font-bold text-slate-800 shadow-xs active:scale-95 hover:bg-slate-200 transition cursor-pointer px-1"
                      >
                        | phần
                      </button>
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                      <button
                        type="button"
                        onClick={() => handleSpeedKey('SPACE')}
                        className="h-12 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer px-2 whitespace-nowrap"
                      >
                        Dấu cách
                      </button>
                      <button
                        type="button"
                        data-testid="keypad-backspace"
                        onClick={() => handleSpeedKey('BACKSPACE')}
                        className="h-12 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center justify-center gap-1 cursor-pointer px-2 whitespace-nowrap"
                      >
                        <Delete className="w-4 h-4 shrink-0" aria-hidden="true" />
                        Xóa lùi
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSpeedKey('CLEAR')}
                        className="h-12 rounded-xl border border-rose-200 bg-rose-50/70 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer px-2 whitespace-nowrap"
                      >
                        Xóa dòng
                      </button>
                      <button
                        type="button"
                        data-testid="keypad-enter"
                        onClick={() => handleSpeedKey('ENTER')}
                        className="btn-primary h-12 col-span-3 sm:col-span-1 text-xs font-bold cursor-pointer inline-flex items-center justify-center gap-1.5 px-3 whitespace-nowrap"
                      >
                        <CornerDownLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                        HS kế tiếp
                      </button>
                    </div>
                  </div>
                </div>

                {/* Right column: essay score + parsed live preview */}
                <div className="lg:col-span-5 space-y-3">
                  {defaultSoCau.tu_luan > 0 && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
                      <div className="text-xs font-bold uppercase tracking-wide text-slate-700">
                        Điểm tự luận (nhập tay, nhận dấu phẩy)
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {Array.from({ length: defaultSoCau.tu_luan }).map((_, ei) => (
                          <label key={ei} className="space-y-1 text-xs">
                            <span className="text-slate-600 font-medium">
                              Câu TL {ei + 1}
                            </span>
                            <input
                              type="text"
                              value={currentSpeedStudent.diemTuLuan[ei] ?? ''}
                              onChange={(e) =>
                                handleUpdateEssayScore(
                                  currentSpeedStudent.id,
                                  ei,
                                  e.target.value,
                                )
                              }
                              placeholder="VD: 1,5"
                              className="control-input w-full px-2.5 py-1.5 text-xs tabular-nums"
                            />
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
                    <div className="text-xs font-bold text-slate-700">
                      Danh sách nhanh
                    </div>
                    <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                      {state.danhSach.map((hs, i) => {
                        const res = gradingResult.daCham.find(
                          (d) => d.stt === hs.stt && d.hoTen === hs.hoTen && d.maDe === hs.maDe,
                        );
                        return (
                          <button
                            key={hs.id}
                            type="button"
                            onClick={() => setSpeedIndex(i)}
                            className={`w-full text-left px-2.5 py-2 flex items-center justify-between gap-2 text-xs transition cursor-pointer ${
                              i === speedIndex
                                ? 'bg-blue-50 text-blue-900 font-semibold rounded-lg'
                                : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span className="truncate">
                              {hs.stt}. {hs.hoTen}
                            </span>
                            <span className="tabular-nums text-[11px] shrink-0 text-slate-500">
                              {hs.maDe} · {res ? dinhDangSoVN(res.tong) : '—'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              /* STANDARD TABLE ENTRY */
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse" data-testid="grading-entry-table">
                  <thead>
                    <tr className="bg-slate-50 border-y border-slate-200 text-slate-600 text-left">
                      <th className="py-2.5 px-2 w-12 font-semibold">STT</th>
                      <th className="py-2.5 px-2 min-w-[170px] font-semibold">Họ và tên</th>
                      <th className="py-2.5 px-2 w-28 font-semibold">Mã đề</th>
                      <th className="py-2.5 px-2 min-w-[260px] font-semibold">
                        Bài làm nhanh (I / II / III)
                      </th>
                      {defaultSoCau.tu_luan > 0 && (
                        <th className="py-2.5 px-2 min-w-[140px] font-semibold">
                          Điểm tự luận ({defaultSoCau.tu_luan} câu)
                        </th>
                      )}
                      <th className="py-2.5 px-2 w-16 text-right font-semibold">Xóa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parsedRows.map(({ hs, canhBao }, idx) => {
                      const hasUnknownCode =
                        hs.maDe.trim() !== '' && !khoaByCode.has(hs.maDe);
                      return (
                        <tr key={hs.id} className="align-top hover:bg-slate-50/60">
                          <td className="py-2.5 px-2">
                            <input
                              type="number"
                              value={hs.stt}
                              onChange={(e) =>
                                handleUpdateStudent(hs.id, {
                                  stt: Number(e.target.value) || idx + 1,
                                })
                              }
                              aria-label={`STT dòng ${idx + 1}`}
                              className="control-input w-12 px-1.5 py-1.5 text-xs tabular-nums text-center"
                            />
                          </td>
                          <td className="py-2.5 px-2">
                            <input
                              type="text"
                              value={hs.hoTen}
                              onChange={(e) =>
                                handleUpdateStudent(hs.id, {
                                  hoTen: e.target.value,
                                })
                              }
                              aria-label={`Họ và tên học sinh ${idx + 1}`}
                              className="control-input w-full px-2.5 py-1.5 text-xs font-medium"
                            />
                          </td>
                          <td className="py-2.5 px-2">
                            <select
                              value={hs.maDe}
                              data-testid={`student-code-${idx}`}
                              onChange={(e) =>
                                handleUpdateStudent(hs.id, {
                                  maDe: e.target.value,
                                })
                              }
                              aria-label={`Mã đề của ${hs.hoTen}`}
                              className={`control-input w-full px-2 py-1.5 text-xs font-semibold ${
                                hasUnknownCode ? 'border-rose-400 bg-rose-50 text-rose-800' : ''
                              }`}
                            >
                              {!examCodes.includes(hs.maDe) && hs.maDe && (
                                <option value={hs.maDe}>{hs.maDe} (lỗi)</option>
                              )}
                              {examCodes.map((code) => (
                                <option key={code} value={code}>
                                  {code}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2.5 px-2 space-y-1">
                            <input
                              type="text"
                              data-testid={`quick-input-${idx}`}
                              value={hs.nhapNhanh}
                              onChange={(e) =>
                                handleUpdateStudent(hs.id, {
                                  nhapNhanh: e.target.value,
                                })
                              }
                              onBlur={() => {
                                if (
                                  defaultSoCau.tu_luan > 0 &&
                                  hs.diemTuLuan.every((v) => !v.trim()) &&
                                  hs.nhapNhanh.includes('|')
                                ) {
                                  const parts = hs.nhapNhanh.split(/[|/\n]/);
                                  const nonEssayParts = THU_TU_DANG.filter(
                                    (d) => d !== 'tu_luan' && defaultSoCau[d] > 0,
                                  ).length;
                                  if (parts.length > nonEssayParts) {
                                    handleApplyEssayFromQuick(hs);
                                  }
                                }
                              }}
                              onKeyDown={(e) => handleStudentKeyDown(e, idx)}
                              placeholder={quickExample || 'Nhập đáp án...'}
                              className="control-input w-full px-2.5 py-1.5 text-xs font-mono"
                            />
                            {canhBao.length > 0 && (
                              <div
                                data-testid={`quick-warning-${idx}`}
                                className="text-[11px] text-amber-800 space-y-0.5"
                              >
                                {canhBao.map((w, wi) => (
                                  <p key={wi} className="flex items-start gap-1">
                                    <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5 text-amber-600" aria-hidden="true" />
                                    <span>{w}</span>
                                  </p>
                                ))}
                              </div>
                            )}
                          </td>
                          {defaultSoCau.tu_luan > 0 && (
                            <td className="py-2.5 px-2">
                              <div className="flex flex-wrap gap-1.5">
                                {Array.from({ length: defaultSoCau.tu_luan }).map((_, ei) => (
                                  <input
                                    key={ei}
                                    type="text"
                                    inputMode="decimal"
                                    data-testid={`essay-input-${idx}-${ei}`}
                                    value={hs.diemTuLuan[ei] ?? ''}
                                    onChange={(e) =>
                                      handleUpdateEssayScore(hs.id, ei, e.target.value)
                                    }
                                    placeholder={`C${ei + 1}`}
                                    aria-label={`Điểm tự luận câu ${ei + 1} của ${hs.hoTen}`}
                                    className="control-input w-14 px-2 py-1.5 text-xs tabular-nums text-center"
                                  />
                                ))}
                              </div>
                            </td>
                          )}
                          <td className="py-2.5 px-2 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteStudent(hs.id)}
                              aria-label={`Xóa ${hs.hoTen}`}
                              className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {state.danhSach.length > 0 && (
              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  data-testid="goto-results-btn"
                  onClick={() => setSubTab('bang_diem')}
                  className="btn-primary px-4 py-2 text-xs cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Xem bảng điểm ({gradingResult.daCham.length} HS)
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================== SUB-TAB 2: BẢNG ĐIỂM =================== */}
      {subTab === 'bang_diem' && (
        <div className="space-y-4">
          {/* Error list from chamLop */}
          {gradingResult.loi.length > 0 && (
            <div
              role="alert"
              data-testid="grading-errors-banner"
              className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900 space-y-1"
            >
              <p className="font-bold flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-rose-600" aria-hidden="true" />
                Có {gradingResult.loi.length} bài không chấm được:
              </p>
              <ul className="list-disc pl-5 space-y-0.5">
                {gradingResult.loi.map((msg, i) => (
                  <li key={i}>{msg}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Export CSV Bar */}
          <div className="surface-card px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-600">
              Bấm vào tên học sinh để xem chi tiết từng câu đúng, một phần, sai hoặc bỏ trống.
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  data-testid="csv-detail-toggle"
                  checked={csvIncludeDetail}
                  onChange={(e) => setCsvIncludeDetail(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                />
                Kèm điểm từng câu
              </label>
              <select
                value={csvDelimiter}
                onChange={(e) => setCsvDelimiter(e.target.value as ';' | ',')}
                aria-label="Dấu phân cách cột CSV"
                data-testid="csv-delimiter-select"
                className="control-input px-2.5 py-1.5 text-xs"
              >
                <option value=";">Chấm phẩy (;) &amp; thập phân dấu phẩy (Excel VN)</option>
                <option value=",">Dấu phẩy (,) &amp; thập phân dấu chấm</option>
              </select>
              <button
                type="button"
                data-testid="export-csv-btn"
                disabled={gradingResult.daCham.length === 0}
                onClick={handleExportCsv}
                className="btn-overleaf px-3.5 py-1.5 text-xs cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Tải bảng điểm (.csv)
              </button>
            </div>
          </div>

          {/* Results Table */}
          <div className="surface-card overflow-hidden">
            {gradingResult.daCham.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                Chưa có bài làm nào để chấm. Hãy chuyển sang mục &ldquo;Nhập điểm&rdquo; để nhập danh sách lớp.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse" data-testid="graded-results-table">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-left">
                      <th className="py-3 px-3 w-10" />
                      <th className="py-3 px-2 w-12 font-semibold">STT</th>
                      <th className="py-3 px-3 font-semibold">Họ và tên</th>
                      <th className="py-3 px-2 w-20 font-semibold text-center">Mã đề</th>
                      <th className="py-3 px-3 w-24 font-semibold text-right">Tổng điểm</th>
                      <th className="py-3 px-2 w-20 font-semibold text-right">Phần I</th>
                      <th className="py-3 px-2 w-20 font-semibold text-right">Phần II</th>
                      <th className="py-3 px-2 w-20 font-semibold text-right">Phần III</th>
                      <th className="py-3 px-2 w-20 font-semibold text-right">Phần IV</th>
                      <th className="py-3 px-3 w-28 font-semibold text-center">Xếp loại</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {gradingResult.daCham.map((hs: HocSinhDaCham, idx) => {
                      const rowKey = `${hs.maDe}-${hs.stt ?? idx}-${hs.hoTen}`;
                      const isExpanded = expandedStudentKey === rowKey;
                      const diem10 =
                        hs.diemToiDa > 0 ? (hs.tong / hs.diemToiDa) * 10 : 0;
                      const xl = layNhanXepLoai(diem10, state.caiDat.nguongXepLoai);
                      return (
                        <Fragment key={rowKey}>
                          <tr
                            onClick={() =>
                              setExpandedStudentKey(isExpanded ? null : rowKey)
                            }
                            data-testid={`graded-row-${idx}`}
                            className="hover:bg-blue-50/40 cursor-pointer transition-colors"
                          >
                            <td className="py-2.5 px-3 text-slate-400">
                              {isExpanded ? (
                                <ChevronDown className="w-4 h-4 text-blue-600" aria-hidden="true" />
                              ) : (
                                <ChevronRight className="w-4 h-4" aria-hidden="true" />
                              )}
                            </td>
                            <td className="py-2.5 px-2 tabular-nums text-slate-500">
                              {hs.stt ?? idx + 1}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-slate-900">
                              {hs.hoTen}
                            </td>
                            <td className="py-2.5 px-2 text-center font-mono text-slate-700">
                              {hs.maDe}
                            </td>
                            <td className="py-2.5 px-3 text-right font-bold tabular-nums text-slate-900">
                              {dinhDangSoVN(hs.tong)}
                              <span className="text-slate-400 font-normal">
                                /{dinhDangSoVN(hs.diemToiDa)}
                              </span>
                            </td>
                            <td className="py-2.5 px-2 text-right tabular-nums text-slate-700">
                              {dinhDangSoVN(hs.theoDang.nhieu_lua_chon)}
                            </td>
                            <td className="py-2.5 px-2 text-right tabular-nums text-slate-700">
                              {dinhDangSoVN(hs.theoDang.dung_sai)}
                            </td>
                            <td className="py-2.5 px-2 text-right tabular-nums text-slate-700">
                              {dinhDangSoVN(hs.theoDang.tra_loi_ngan)}
                            </td>
                            <td className="py-2.5 px-2 text-right tabular-nums text-slate-700">
                              {dinhDangSoVN(hs.theoDang.tu_luan)}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <span
                                className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${xl.className}`}
                              >
                                {xl.label}
                              </span>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-slate-50/90" data-testid={`graded-detail-${idx}`}>
                              <td colSpan={10} className="px-4 py-3">
                                <div className="text-[11px] font-bold text-slate-700 mb-2">
                                  Chi tiết từng câu — {hs.hoTen} (Mã đề {hs.maDe})
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
                                  {hs.chiTiet.map((c, qi) => {
                                    const meta = TRANG_THAI_META[c.trangThai];
                                    const qInfo = khoaByCode.get(hs.maDe)?.cauHoi[qi];
                                    return (
                                      <div
                                        key={`${c.cauHoiGocId}-${qi}`}
                                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 flex items-start justify-between gap-2"
                                      >
                                        <div className="min-w-0">
                                          <div className="font-semibold text-slate-800 truncate">
                                            Câu {qi + 1} · {questionMetaById.get(c.cauHoiGocId)?.label ?? c.cauHoiGocId}
                                          </div>
                                          <div className="text-[11px] text-slate-500 truncate">
                                            {c.chon
                                              ? `Chọn: ${getQuestionChoiceLabel(hs.maDe, qi, c.chon)}`
                                              : qInfo?.dapAn
                                                ? `Đáp án: ${qInfo.dapAn}`
                                                : 'Chấm tay'}
                                          </div>
                                        </div>
                                        <div className="text-right shrink-0 space-y-0.5">
                                          <span
                                            className={`inline-block rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                                          >
                                            {meta.label}
                                          </span>
                                          <div className="text-[11px] font-bold tabular-nums text-slate-800">
                                            {dinhDangSoVN(c.diem)}/{dinhDangSoVN(c.diemToiDa)}
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================== SUB-TAB 3: THỐNG KÊ & ĐỀ ÔN BÙ =================== */}
      {subTab === 'thong_ke' && (
        <div className="space-y-5" data-testid="grading-analytics-panel">
          {stats.soHS === 0 ? (
            <div className="surface-card p-10 text-center text-sm text-slate-500">
              Chưa có dữ liệu bài làm đã chấm để thống kê.
            </div>
          ) : (
            <>
              {/* KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {[
                  { label: 'Sĩ số', value: String(stats.soHS), testId: 'stat-so-hs' },
                  { label: 'Trung bình', value: dinhDangSoVN(stats.trungBinh), testId: 'stat-trung-binh' },
                  { label: 'Trung vị', value: dinhDangSoVN(stats.trungVi), testId: 'stat-trung-vi' },
                  { label: 'Độ lệch chuẩn', value: dinhDangSoVN(stats.doLechChuan), testId: 'stat-sd' },
                  { label: 'Cao nhất', value: dinhDangSoVN(stats.cao), testId: 'stat-cao' },
                  { label: 'Thấp nhất', value: dinhDangSoVN(stats.thap), testId: 'stat-thap' },
                ].map((item) => (
                  <div key={item.label} className="surface-card px-4 py-3">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      {item.label}
                    </div>
                    <div
                      data-testid={item.testId}
                      className="text-xl font-extrabold tracking-tight text-slate-900 tabular-nums mt-0.5"
                    >
                      {item.value}
                    </div>
                  </div>
                ))}
              </div>

              {/* Histogram + Classification */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <section className="surface-card p-5 lg:col-span-7 space-y-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Phổ điểm lớp (thang điểm 10)
                    </h2>
                    <p className="text-xs text-slate-500">
                      10 khoảng từ 0–1 đến 9–10 điểm.
                    </p>
                  </div>
                  <ScoreHistogramSvg phoDiem={stats.phoDiem} />
                </section>

                <section className="surface-card p-5 lg:col-span-5 space-y-4">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Tỉ lệ xếp loại
                    </h2>
                    <p className="text-[11px] text-amber-800 mt-0.5">
                      Ngưỡng mặc định Giỏi ≥ {dinhDangSoVN(state.caiDat.nguongXepLoai.gioi)}, Khá ≥ {dinhDangSoVN(state.caiDat.nguongXepLoai.kha)}, TB ≥ {dinhDangSoVN(state.caiDat.nguongXepLoai.trungBinh)}. Đối chiếu quy định Bộ GD&amp;ĐT và nhà trường.
                    </p>
                  </div>

                  {/* Stacked bar */}
                  <div className="h-4 w-full rounded-full overflow-hidden flex bg-slate-100">
                    {(
                      [
                        { key: 'gioi', color: 'bg-emerald-600' },
                        { key: 'kha', color: 'bg-blue-600' },
                        { key: 'trungBinh', color: 'bg-amber-500' },
                        { key: 'yeu', color: 'bg-rose-600' },
                      ] as const
                    ).map(({ key, color }) => (
                      <div
                        key={key}
                        className={color}
                        style={{ width: `${stats.xepLoai[key].phanTram}%` }}
                      />
                    ))}
                  </div>

                  <div className="space-y-2.5 text-xs">
                    {(
                      [
                        { key: 'gioi', label: 'Giỏi', dot: 'bg-emerald-600' },
                        { key: 'kha', label: 'Khá', dot: 'bg-blue-600' },
                        { key: 'trungBinh', label: 'Trung bình', dot: 'bg-amber-500' },
                        { key: 'yeu', label: 'Yếu', dot: 'bg-rose-600' },
                      ] as const
                    ).map(({ key, label, dot }) => (
                      <div
                        key={key}
                        className="flex items-center justify-between border-b border-slate-100 pb-2 last:border-b-0"
                        data-testid={`xep-loai-${key}`}
                      >
                        <span className="inline-flex items-center gap-2 font-semibold text-slate-800">
                          <span className={`w-2.5 h-2.5 rounded-full ${dot}`} />
                          {label}
                        </span>
                        <span className="tabular-nums text-slate-700">
                          <strong className="text-slate-900">
                            {stats.xepLoai[key].soHS} HS
                          </strong>{' '}
                          ({dinhDangSoVN(stats.xepLoai[key].phanTram, 1)}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              {/* Per-question Analysis */}
              <section className="surface-card overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-100">
                  <h2 className="text-sm font-bold text-slate-900">
                    Phân tích theo câu hỏi (gộp qua các mã đề đã trộn)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Tỉ lệ đúng: &lt; 40% đỏ · 40–70% vàng · &gt; 70% xanh. Độ phân biệt hiển thị khi lớp có từ 6 học sinh trở lên.
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse" data-testid="stats-by-question-table">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-left">
                        <th className="py-2.5 px-4 font-semibold">Câu hỏi</th>
                        <th className="py-2.5 px-3 font-semibold text-center w-24">Tỉ lệ đúng</th>
                        <th className="py-2.5 px-3 font-semibold text-center w-28">Độ phân biệt</th>
                        <th className="py-2.5 px-4 font-semibold">Phương án sai phổ biến</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {stats.theoCau.map((c) => {
                        const info = questionMetaById.get(c.cauHoiGocId);
                        const ratePct = Math.round(c.tiLeDung * 1000) / 10;
                        const colorCls =
                          c.tiLeDung < 0.4
                            ? 'bg-rose-50 text-rose-800 border-rose-200'
                            : c.tiLeDung <= 0.7
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-emerald-50 text-emerald-800 border-emerald-200';
                        return (
                          <tr key={c.cauHoiGocId} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-4">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-slate-900">
                                  {info?.label ?? c.cauHoiGocId}
                                </span>
                                <span className="font-mono text-[10.5px] text-slate-400">
                                  {c.cauHoiGocId}
                                </span>
                                {c.nghiNhamChung && (
                                  <span
                                    data-testid="common-misconception-badge"
                                    className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10.5px] font-semibold text-rose-800"
                                  >
                                    <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                                    Nhiều em nhầm chung
                                  </span>
                                )}
                              </div>
                              {info?.lessonTitle && (
                                <div className="text-[11px] text-slate-500 mt-0.5">
                                  {info.lessonTitle}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <span
                                className={`inline-block rounded-md border px-2 py-0.5 font-bold tabular-nums ${colorCls}`}
                              >
                                {dinhDangSoVN(ratePct, 1)}%
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-center tabular-nums font-medium text-slate-700">
                              {c.doPhanBiet === null
                                ? '—'
                                : dinhDangSoVN(c.doPhanBiet, 2)}
                            </td>
                            <td className="py-2.5 px-4 text-slate-700 space-y-1.5">
                              {c.phoBienSai ? (
                                <div>
                                  <strong className="text-slate-900">
                                    {c.phoBienSai.nhan}
                                  </strong>{' '}
                                  ({c.phoBienSai.soHS} HS ·{' '}
                                  {dinhDangSoVN(c.phoBienSai.tyLe * 100, 1)}%)
                                </div>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                              {saiLamAnalysis.theoCau[c.cauHoiGocId] && (
                                <div className="flex flex-wrap gap-1.5">
                                  {saiLamAnalysis.theoCau[c.cauHoiGocId].map((opt) => (
                                    <span
                                      key={opt.nhanChu}
                                      title={opt.saiLam || (opt.laDapAnDung ? 'Đáp án đúng' : undefined)}
                                      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10.5px] tabular-nums ${
                                        opt.laDapAnDung
                                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                          : 'border-slate-200 bg-slate-50 text-slate-700'
                                      }`}
                                    >
                                      <strong>{opt.nhanChu}:</strong>
                                      <span>{dinhDangSoVN(opt.tyLe, 0)}%</span>
                                      {!opt.laDapAnDung && opt.saiLam && (
                                        <span className="max-w-[140px] truncate text-amber-800">
                                          · {opt.saiLam}
                                        </span>
                                      )}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>

              {saiLamAnalysis.phoBienNhat.length > 0 && (
                <section
                  data-testid="class-misconceptions-card"
                  className="surface-card p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">
                        Sai lầm phổ biến nhất của lớp (Top 5)
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Gộp từ nhãn &ldquo;Vì sao học sinh chọn nhầm&rdquo; của các phương án nhiễu mà học sinh đã chọn.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        taiXuongCsv(
                          xuatSaiLamCsv(saiLamAnalysis.phoBienNhat),
                          'sai-lam-pho-bien.csv',
                        )
                      }
                      className="btn-secondary px-3 py-1.5 text-xs cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      Tải .csv
                    </button>
                  </div>
                  <ol className="divide-y divide-slate-100 text-xs">
                    {saiLamAnalysis.phoBienNhat.map((item, idx) => (
                      <li
                        key={item.khoa}
                        className="py-2 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-bold text-slate-400 tabular-nums w-5">
                            #{idx + 1}
                          </span>
                          <span className="font-medium text-slate-900 truncate">
                            {item.nhanHienThi}
                          </span>
                        </div>
                        <span className="text-slate-600 tabular-nums shrink-0">
                          <strong className="text-slate-900">{item.soLuotMac}</strong> lượt ·{' '}
                          {item.soCauLienQuan} câu
                        </span>
                      </li>
                    ))}
                  </ol>
                </section>
              )}

              {/* Per-lesson Analysis + Remedial Exam Proposal */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <section className="surface-card p-5 lg:col-span-7 space-y-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Kết quả theo bài học (yếu đến mạnh)
                    </h2>
                    <p className="text-xs text-slate-500">
                      Gộp các câu có gắn mã bài học SGK.
                    </p>
                  </div>
                  {stats.theoBai.length === 0 ? (
                    <p className="text-xs text-slate-500 py-4">
                      Các câu hỏi trong đề chưa gắn nhãn bài học SGK nên chưa thể thống kê theo bài.
                    </p>
                  ) : (
                    <div className="space-y-3" data-testid="stats-by-lesson-list">
                      {stats.theoBai.map((b) => {
                        const pct = Math.round(b.tiLeDung * 1000) / 10;
                        const barColor =
                          b.tiLeDung < 0.4
                            ? 'bg-rose-500'
                            : b.tiLeDung <= 0.7
                              ? 'bg-amber-500'
                              : 'bg-emerald-500';
                        return (
                          <div key={b.lessonId} className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-slate-800 truncate">
                                {b.lessonTitle}{' '}
                                <span className="font-normal text-slate-400">
                                  ({b.soCau} câu)
                                </span>
                              </span>
                              <span className="font-bold tabular-nums text-slate-900 shrink-0">
                                {dinhDangSoVN(pct, 1)}%
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${barColor}`}
                                style={{ width: `${Math.min(100, pct)}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                <section
                  className="surface-card p-5 lg:col-span-5 space-y-4"
                  data-testid="remedial-exam-card"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">
                        Tạo đề ôn bù
                      </h2>
                      <p className="text-xs text-slate-500">
                        Ưu tiên chia nhiều câu hơn cho bài có tỉ lệ đúng dưới{' '}
                        {Math.round(state.caiDat.nguongBaiYeu * 100)}%.
                      </p>
                    </div>
                    <label className="text-xs shrink-0 flex items-center gap-1.5">
                      <span className="text-slate-600 font-medium">Số câu</span>
                      <input
                        type="number"
                        min={1}
                        max={50}
                        data-testid="remedial-count-input"
                        value={remedialCount}
                        onChange={(e) =>
                          setRemedialCount(Math.max(1, Number(e.target.value) || 10))
                        }
                        className="control-input w-16 px-2 py-1 text-xs font-bold tabular-nums text-center"
                      />
                    </label>
                  </div>

                  {remedialProposal.khongCoBaiYeu ? (
                    <div
                      data-testid="remedial-no-weak-msg"
                      className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 flex items-center gap-2"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                      Lớp làm tốt, chưa có bài nào yếu
                    </div>
                  ) : (
                    <>
                      <table className="w-full text-xs border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-y border-slate-200 text-slate-600 text-left">
                            <th className="py-2 px-2 font-semibold">Bài</th>
                            <th className="py-2 px-2 font-semibold text-right">Tỉ lệ đúng</th>
                            <th className="py-2 px-2 font-semibold text-right">Số câu ôn</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {remedialProposal.baiYeu.map((b) => (
                            <tr key={b.lessonId}>
                              <td className="py-2 px-2 font-medium text-slate-800">
                                {b.lessonTitle}
                              </td>
                              <td className="py-2 px-2 text-right tabular-nums text-rose-700 font-semibold">
                                {dinhDangSoVN(b.tiLeDung * 100, 1)}%
                              </td>
                              <td className="py-2 px-2 text-right tabular-nums font-bold text-slate-900">
                                {b.soCau}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>

                      <button
                        type="button"
                        data-testid="compose-remedial-btn"
                        onClick={() =>
                          onStartRemedialCompose({
                            lessonIds: remedialProposal.baiYeu.map((b) => b.lessonId),
                            lessonTitles: remedialProposal.baiYeu.map((b) => b.lessonTitle),
                            totalQuestions: remedialProposal.baiYeu.reduce(
                              (s, b) => s + b.soCau,
                              0,
                            ),
                            byLesson: remedialProposal.baiYeu,
                          })
                        }
                        className="btn-primary w-full py-2.5 text-xs cursor-pointer"
                      >
                        <BookOpen className="w-4 h-4" aria-hidden="true" />
                        Soạn đề ôn ({remedialProposal.baiYeu.reduce((s, b) => s + b.soCau, 0)} câu)
                      </button>
                    </>
                  )}
                </section>
              </div>
            </>
          )}
        </div>
      )}

      {/* Confirmation Dialog for Deleting Student Data */}
      {showClearConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Xác nhận xóa dữ liệu học sinh"
          data-testid="clear-student-confirm-modal"
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-sm w-full p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <h2 className="text-base font-bold text-slate-900">
                  Xóa dữ liệu học sinh?
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Toàn bộ họ tên, bài làm, điểm số và cài đặt chấm điểm lưu trên trình duyệt này (IndexedDB) sẽ bị xóa vĩnh viễn.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowClearConfirm(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowClearConfirm(false)}
                className="btn-secondary px-3.5 py-2 text-xs cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                data-testid="confirm-clear-student-data-btn"
                onClick={() => void handleClearAllStudentData()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold px-3.5 py-2 text-xs cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Xác nhận xóa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable A4 Answer Sheet */}
      <AnswerSheetPrint
        open={showAnswerSheet}
        onClose={() => setShowAnswerSheet(false)}
        tenLop={state.tenLop}
        schoolName={schoolName}
        soCau={defaultSoCau}
        maDeDigits={Math.max(3, defaultCode.length)}
      />
    </div>
  );
}
