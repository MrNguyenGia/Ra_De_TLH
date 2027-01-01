import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Palette,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import sampleExam from '../lib/sampleExam.js';
import type {
  ExamEssayQuestion,
  ExamMCQQuestion,
  ExamShortQuestion,
  ExamTFQuestion,
} from '../lib/examTemplate.d.ts';
import {
  THEME_ORDER,
  THEMES,
  buildExamTexFromTemplate,
  parseCmNumber,
  type ExamExportStylePrefs,
  type ExamMeta,
  type ExamMode,
  type ExamThemeId,
  type GlobalMcqCols,
} from '../utils/examTemplateAdapter.ts';
import { moDuAnTrongOverleaf, taiXuongFileTex } from '../utils/latexExporter.ts';

interface ExamStylePanelProps {
  prefs: ExamExportStylePrefs;
  onChange: (next: ExamExportStylePrefs) => void;
  compact?: boolean;
}

const MODE_OPTIONS: Array<{ id: ExamMode; label: string; desc: string }> = [
  { id: 'exam', label: 'Đề thi', desc: 'Không lộ đáp án, ô trống trả lời ngắn' },
  { id: 'solution', label: 'Có lời giải', desc: 'Khoanh tròn đáp án, hộp lời giải, bảng đáp án' },
  { id: 'practice', label: 'Luyện tập', desc: 'Kèm dòng kẻ viết tay cho câu tự luận' },
];

const META_FIELDS: Array<{ key: keyof ExamMeta; label: string; placeholder: string }> = [
  { key: 'soGD', label: 'Sở GD&ĐT', placeholder: 'VD: SỞ GD&ĐT THANH HÓA' },
  { key: 'truong', label: 'Trường', placeholder: 'VD: TRƯỜNG THPT LÊ VĂN HƯU' },
  { key: 'tenDe', label: 'Tên đề', placeholder: 'VD: Kiểm tra cuối học kì I' },
  { key: 'namHoc', label: 'Năm học', placeholder: 'VD: Năm học 2026 – 2027' },
  { key: 'monLop', label: 'Môn – Lớp', placeholder: 'VD: Môn: Vật lí – Lớp 10' },
  { key: 'thoiGian', label: 'Thời gian', placeholder: 'VD: Thời gian làm bài: 45 phút' },
  { key: 'loaiDe', label: 'Loại đề', placeholder: 'VD: ĐỀ CHÍNH THỨC' },
  { key: 'maDe', label: 'Mã đề', placeholder: 'VD: 101' },
];

const COL_OPTIONS: Array<{ value: GlobalMcqCols; label: string }> = [
  { value: 'auto', label: 'Tự động' },
  { value: 1, label: '1 cột' },
  { value: 2, label: '2 cột' },
  { value: 4, label: '4 cột' },
];

function stripLatexInline(text: string): string {
  return String(text || '')
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\mathrm\{([^}]*)\}/g, '$1')
    .replace(/\\dfrac12/g, '½')
    .replace(/\\frac12/g, '½')
    .replace(/\\dfrac\{([^}]*)\}\{([^}]*)\}/g, '($1)/($2)')
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '($1)/($2)')
    .replace(/\\sqrt\{([^}]*)\}/g, '√($1)')
    .replace(/\\cdot/g, '·')
    .replace(/\\times/g, '×')
    .replace(/\\sin/g, 'sin')
    .replace(/\\cos/g, 'cos')
    .replace(/\\approx/g, '≈')
    .replace(/\\Delta/g, 'Δ')
    .replace(/\\ell/g, 'ℓ')
    .replace(/\\alpha/g, 'α')
    .replace(/\\mu/g, 'μ')
    .replace(/\^\\circ/g, '°')
    .replace(/\^2/g, '²')
    .replace(/\\,/g, ' ')
    .replace(/\{,\}/g, ',')
    .replace(/\\\\/g, '\n')
    .replace(/\$/g, '')
    .replace(/[{}]/g, '')
    .replace(/\s+\n/g, '\n')
    .trim();
}

export function ExamStylePanel({ prefs, onChange, compact = false }: ExamStylePanelProps) {
  const [showLayoutSettings, setShowLayoutSettings] = useState(!compact);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewTab, setPreviewTab] = useState<'visual' | 'tex'>('visual');
  const [copiedTex, setCopiedTex] = useState(false);

  const activeTheme = THEMES[prefs.theme] || THEMES.xanh;

  const updateMeta = (key: keyof ExamMeta, value: string) => {
    onChange({
      ...prefs,
      meta: {
        ...prefs.meta,
        [key]: value,
      },
    });
  };

  const sampleTex = useMemo(() => {
    if (!previewOpen) return '';
    const mergedSample = {
      meta: {
        ...sampleExam.meta,
        ...Object.fromEntries(
          Object.entries(prefs.meta).filter(([, v]) => typeof v === 'string' && v.trim() !== ''),
        ),
      },
      parts: sampleExam.parts,
    };
    return buildExamTexFromTemplate(mergedSample, prefs);
  }, [previewOpen, prefs]);

  const handleCopyPreviewTex = async () => {
    try {
      await navigator.clipboard.writeText(sampleTex);
      setCopiedTex(true);
      setTimeout(() => setCopiedTex(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const previewMeta: ExamMeta = {
    soGD: prefs.meta.soGD?.trim() || sampleExam.meta.soGD,
    truong: prefs.meta.truong?.trim() || sampleExam.meta.truong,
    tenDe: prefs.meta.tenDe?.trim() || sampleExam.meta.tenDe,
    namHoc: prefs.meta.namHoc?.trim() || sampleExam.meta.namHoc,
    monLop: prefs.meta.monLop?.trim() || sampleExam.meta.monLop,
    thoiGian: prefs.meta.thoiGian?.trim() || sampleExam.meta.thoiGian,
    loaiDe: prefs.meta.loaiDe?.trim() || sampleExam.meta.loaiDe,
    maDe: prefs.meta.maDe?.trim() || sampleExam.meta.maDe,
  };

  const mcqPart = sampleExam.parts.find((p) => p.type === 'mcq');
  const tfPart = sampleExam.parts.find((p) => p.type === 'tf');
  const shortPart = sampleExam.parts.find((p) => p.type === 'short');
  const essayPart = sampleExam.parts.find((p) => p.type === 'essay');

  const firstMcq = mcqPart?.questions[0] as ExamMCQQuestion | undefined;
  const secondMcq = mcqPart?.questions[1] as ExamMCQQuestion | undefined;
  const firstTf = tfPart?.questions[0] as ExamTFQuestion | undefined;
  const firstShort = shortPart?.questions[0] as ExamShortQuestion | undefined;
  const firstEssay = essayPart?.questions[0] as ExamEssayQuestion | undefined;

  return (
    <div
      data-testid="exam-style-panel"
      className="surface-card p-5 space-y-4 border border-slate-200"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-lg text-white"
            style={{ backgroundColor: `#${activeTheme.accent}` }}
          >
            <Palette className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900">
              Giao diện đề thi LaTeX (XeLaTeX)
            </h3>
            <p className="text-xs text-slate-500">
              Chọn bảng màu, chế độ xuất, thông tin đầu đề và tùy chỉnh khoảng cách.
            </p>
          </div>
        </div>
        <button
          type="button"
          data-testid="exam-style-preview-btn"
          onClick={() => {
            setPreviewTab('visual');
            setPreviewOpen(true);
          }}
          className="btn-secondary px-3.5 py-2 text-xs font-semibold cursor-pointer"
        >
          <Eye className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
          Xem thử
        </button>
      </div>

      {/* 1. Five Color Theme Cards */}
      <div className="space-y-2">
        <span className="block text-xs font-semibold text-slate-700">
          Bảng màu đề thi
        </span>
        <div
          className="grid grid-cols-2 sm:grid-cols-5 gap-2.5"
          role="radiogroup"
          aria-label="Bảng màu đề thi"
        >
          {THEME_ORDER.map((id: ExamThemeId) => {
            const theme = THEMES[id];
            const active = prefs.theme === id;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={active}
                data-testid={`exam-theme-card-${id}`}
                onClick={() => onChange({ ...prefs, theme: id })}
                className={`group relative rounded-xl p-2 text-left transition-all cursor-pointer bg-white last:col-span-2 sm:last:col-span-1 ${
                  active
                    ? 'border-2 shadow-sm'
                    : 'border border-slate-200 hover:border-slate-300'
                }`}
                style={active ? { borderColor: `#${theme.accent}` } : undefined}
              >
                <div
                  className="h-9 rounded-lg overflow-hidden border mb-2 flex flex-col justify-between p-1.5"
                  style={{
                    borderColor: `#${theme.accent}`,
                    backgroundColor: `#${theme.light}`,
                  }}
                >
                  <div
                    className="h-2.5 w-full rounded-sm"
                    style={{ backgroundColor: `#${theme.accent}` }}
                  />
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className="h-1.5 w-8 rounded-full"
                      style={{ backgroundColor: `#${theme.dark}` }}
                    />
                    <span
                      className="h-2.5 w-4 rounded-sm"
                      style={{ backgroundColor: `#${theme.accent}` }}
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold text-slate-800 truncate">
                    {theme.name}
                  </span>
                  {active && (
                    <span
                      className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-white"
                      style={{ backgroundColor: `#${theme.accent}` }}
                    >
                      <Check className="w-2.5 h-2.5" aria-hidden="true" />
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Mode Segmented Selector */}
      <div className="space-y-2">
        <span className="block text-xs font-semibold text-slate-700">
          Chế độ xuất
        </span>
        <div
          className="grid grid-cols-3 gap-2"
          role="radiogroup"
          aria-label="Chế độ xuất đề thi"
        >
          {MODE_OPTIONS.map((opt) => {
            const active = prefs.mode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                data-testid={`exam-mode-btn-${opt.id}`}
                onClick={() => onChange({ ...prefs, mode: opt.id })}
                className={`rounded-xl border px-3 py-2 text-center transition-all cursor-pointer ${
                  active
                    ? 'text-white border-transparent shadow-sm'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
                style={active ? { backgroundColor: `#${activeTheme.accent}` } : undefined}
              >
                <div className="text-xs font-bold">{opt.label}</div>
                <div
                  className={`hidden sm:block text-[10px] mt-0.5 truncate ${
                    active ? 'text-white/90' : 'text-slate-500'
                  }`}
                >
                  {opt.desc}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Checkboxes */}
      <div className="flex flex-wrap gap-3 pt-1">
        <label className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-1.5 text-xs font-medium text-slate-800 cursor-pointer hover:bg-slate-100/70">
          <input
            type="checkbox"
            data-testid="exam-opt-show-points"
            checked={prefs.showPoints === 'all'}
            onChange={(e) =>
              onChange({ ...prefs, showPoints: e.target.checked ? 'all' : 'essay' })
            }
            className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
          />
          <span>Hiện điểm từng câu</span>
        </label>
        <label className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-1.5 text-xs font-medium text-slate-800 cursor-pointer hover:bg-slate-100/70">
          <input
            type="checkbox"
            data-testid="exam-opt-numbering-continue"
            checked={prefs.numbering === 'continue'}
            onChange={(e) =>
              onChange({ ...prefs, numbering: e.target.checked ? 'continue' : 'restart' })
            }
            className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
          />
          <span>Đánh số tiếp các phần</span>
        </label>
        <label className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-1.5 text-xs font-medium text-slate-800 cursor-pointer hover:bg-slate-100/70">
          <input
            type="checkbox"
            data-testid="exam-opt-answer-key"
            checked={prefs.answerKey}
            onChange={(e) => onChange({ ...prefs, answerKey: e.target.checked })}
            className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
          />
          <span>Kèm bảng đáp án</span>
        </label>
      </div>

      {/* 4. Header Metadata Inputs */}
      <div className="pt-3 border-t border-slate-100 space-y-2.5">
        <span className="block text-xs font-semibold text-slate-700">
          Thông tin đầu đề (tự động thoát ký tự &amp; % # _ khi xuất)
        </span>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {META_FIELDS.map((field) => (
            <div key={field.key}>
              <label
                htmlFor={`exam-meta-${field.key}`}
                className="block text-[11px] font-medium text-slate-600 mb-1"
              >
                {field.label}
              </label>
              <input
                id={`exam-meta-${field.key}`}
                data-testid={`exam-meta-${field.key}`}
                type="text"
                value={prefs.meta[field.key] ?? ''}
                onChange={(e) => updateMeta(field.key, e.target.value)}
                placeholder={field.placeholder}
                className="control-input w-full px-2.5 py-1.5 text-xs"
              />
            </div>
          ))}
        </div>
      </div>

      {/* 5. Layout, Columns & Spacing */}
      <div className="pt-3 border-t border-slate-100 space-y-2.5">
        <button
          type="button"
          onClick={() => setShowLayoutSettings((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-blue-700 cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Căn chỉnh bố cục, cột trắc nghiệm &amp; khoảng cách</span>
          <span className="text-[11px] font-normal text-slate-500">
            ({showLayoutSettings ? 'Thu gọn' : 'Mở rộng'})
          </span>
        </button>

        {showLayoutSettings && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 rounded-xl border border-slate-200 bg-slate-50/50 p-3">
            <div>
              <label
                htmlFor="exam-opt-cols"
                className="block text-[11px] font-medium text-slate-600 mb-1"
              >
                Cột trắc nghiệm
              </label>
              <select
                id="exam-opt-cols"
                data-testid="exam-opt-cols"
                value={String(prefs.globalCols)}
                onChange={(e) => {
                  const v = e.target.value;
                  const parsed: GlobalMcqCols =
                    v === 'auto' ? 'auto' : (Number(v) as 1 | 2 | 4);
                  onChange({ ...prefs, globalCols: parsed });
                }}
                className="control-input w-full px-2 py-1.5 text-xs bg-white"
              >
                {COL_OPTIONS.map((opt) => (
                  <option key={String(opt.value)} value={String(opt.value)}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="exam-opt-figpos"
                className="block text-[11px] font-medium text-slate-600 mb-1"
              >
                Vị trí hình
              </label>
              <select
                id="exam-opt-figpos"
                data-testid="exam-opt-figpos"
                value={prefs.figPos}
                onChange={(e) =>
                  onChange({
                    ...prefs,
                    figPos:
                      e.target.value === 'below' ? 'below' : e.target.value === 'side' ? 'side' : 'auto',
                    figPosV2: true,
                  })
                }
                className="control-input w-full px-2 py-1.5 text-xs bg-white"
              >
                <option value="auto">Tự động – gọn nhất (khuyên dùng)</option>
                <option value="side">Bên cạnh chữ (cố định)</option>
                <option value="below">Dưới đề bài (cố định)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="exam-opt-qbase"
                className="block text-[11px] font-medium text-slate-600 mb-1"
              >
                Cách câu (cm)
              </label>
              <input
                id="exam-opt-qbase"
                data-testid="exam-opt-qbase"
                type="number"
                step="0.05"
                min="0"
                max="2"
                value={parseCmNumber(prefs.qBase, 0.42)}
                onChange={(e) =>
                  onChange({ ...prefs, qBase: `${e.target.value || '0.42'}cm` })
                }
                className="control-input w-full px-2 py-1.5 text-xs tabular-nums bg-white"
              />
            </div>

            <div>
              <label
                htmlFor="exam-opt-qgap"
                className="block text-[11px] font-medium text-slate-600 mb-1"
              >
                Chỉnh thêm (cm)
              </label>
              <input
                id="exam-opt-qgap"
                data-testid="exam-opt-qgap"
                type="number"
                step="0.05"
                min="-0.5"
                max="2"
                value={parseCmNumber(prefs.qGap, 0)}
                onChange={(e) =>
                  onChange({ ...prefs, qGap: `${e.target.value || '0'}cm` })
                }
                className="control-input w-full px-2 py-1.5 text-xs tabular-nums bg-white"
                title="Được phép nhập số âm để nén trang"
              />
            </div>

            <div>
              <label
                htmlFor="exam-opt-textratio"
                className="block text-[11px] font-medium text-slate-600 mb-1"
              >
                Tỉ lệ chữ (0.4–0.75)
              </label>
              <input
                id="exam-opt-textratio"
                data-testid="exam-opt-textratio"
                type="number"
                step="0.02"
                min="0.4"
                max="0.75"
                value={parseFloat(prefs.textRatio) || 0.56}
                onChange={(e) =>
                  onChange({ ...prefs, textRatio: String(e.target.value || '0.56') })
                }
                className="control-input w-full px-2 py-1.5 text-xs tabular-nums bg-white"
              />
            </div>

            <div>
              <label
                htmlFor="exam-opt-figscale"
                className="block text-[11px] font-medium text-slate-600 mb-1"
              >
                Co giãn hình
              </label>
              <input
                id="exam-opt-figscale"
                data-testid="exam-opt-figscale"
                type="number"
                step="0.05"
                min="0.7"
                max="1.5"
                value={parseFloat(prefs.figScale) || 0.85}
                onChange={(e) =>
                  onChange({ ...prefs, figScale: String(e.target.value || '0.85') })
                }
                className="control-input w-full px-2 py-1.5 text-xs tabular-nums bg-white"
              />
            </div>
          </div>
        )}
      </div>

      {/* Preview Modal */}
      {previewOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="exam-preview-modal-title"
          data-testid="exam-style-preview-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 sm:p-6 backdrop-blur-2xs"
        >
          <div className="flex flex-col max-h-[90vh] w-full max-w-4xl rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5 bg-slate-50">
              <div className="flex flex-wrap items-center gap-2">
                <h4
                  id="exam-preview-modal-title"
                  className="text-sm sm:text-base font-bold text-slate-900"
                >
                  Xem thử đề mẫu — {activeTheme.name} ({MODE_OPTIONS.find((m) => m.id === prefs.mode)?.label})
                </h4>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="preview-tab-visual"
                  onClick={() => setPreviewTab('visual')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    previewTab === 'visual'
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Xem giao diện
                </button>
                <button
                  type="button"
                  data-testid="preview-tab-tex"
                  onClick={() => setPreviewTab('tex')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    previewTab === 'tex'
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Mã .tex
                </button>
                <button
                  type="button"
                  aria-label="Đóng xem thử"
                  data-testid="preview-modal-close"
                  onClick={() => setPreviewOpen(false)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-100/70">
              {previewTab === 'visual' ? (
                <div className="mx-auto max-w-2xl rounded-lg bg-white shadow-md p-5 sm:p-8 space-y-5 text-slate-900 border border-slate-200">
                  {/* Exam Header Card */}
                  <div
                    className="rounded-lg overflow-hidden border"
                    style={{ borderColor: `#${activeTheme.accent}` }}
                  >
                    <div
                      className="px-4 py-2 text-center text-white text-xs sm:text-sm font-bold tracking-wide"
                      style={{ backgroundColor: `#${activeTheme.accent}` }}
                    >
                      {(previewMeta.tenDe || 'ĐỀ KIỂM TRA').toUpperCase()}
                      {previewMeta.namHoc ? ` • ${previewMeta.namHoc}` : ''}
                    </div>
                    <div className="p-4 space-y-3 bg-white">
                      <div className="grid grid-cols-12 gap-2 items-center text-center">
                        <div className="col-span-5 text-[11px] space-y-0.5">
                          <div className="font-medium">{previewMeta.soGD}</div>
                          <div className="font-bold">{previewMeta.truong}</div>
                          <div
                            className="text-[10px] font-bold"
                            style={{ color: `#${activeTheme.accent}` }}
                          >
                            {previewMeta.loaiDe}
                          </div>
                        </div>
                        <div className="col-span-5 space-y-1">
                          <div className="text-sm sm:text-base font-bold">
                            {previewMeta.monLop}
                          </div>
                          <div className="text-[11px] italic text-slate-600">
                            {previewMeta.thoiGian}
                          </div>
                        </div>
                        <div className="col-span-2 flex justify-center">
                          <div
                            className="rounded-md border px-2 py-1 text-center"
                            style={{
                              borderColor: `#${activeTheme.accent}`,
                              backgroundColor: `#${activeTheme.light}`,
                            }}
                          >
                            <div
                              className="text-[9px] font-bold"
                              style={{ color: `#${activeTheme.dark}` }}
                            >
                              MÃ ĐỀ
                            </div>
                            <div
                              className="text-sm font-extrabold leading-tight"
                              style={{ color: `#${activeTheme.accent}` }}
                            >
                              {previewMeta.maDe}
                            </div>
                          </div>
                        </div>
                      </div>
                      <div
                        className="border-t pt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                        style={{ borderColor: `#${activeTheme.accent}55` }}
                      >
                        <span>
                          <strong>Họ và tên:</strong> .......................
                        </span>
                        <span>
                          <strong>Lớp:</strong> ........
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <strong>SBD:</strong>
                          {[0, 1, 2, 3, 4, 5].map((i) => (
                            <span
                              key={i}
                              className="inline-block h-4 w-3 border"
                              style={{ borderColor: `#${activeTheme.accent}` }}
                            />
                          ))}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Part I: MCQ */}
                  {mcqPart && firstMcq && (
                    <div className="space-y-3">
                      <div
                        className="rounded-md flex items-center overflow-hidden text-xs"
                        style={{ backgroundColor: `#${activeTheme.light}` }}
                      >
                        <span
                          className="px-3 py-1.5 font-bold text-white shrink-0"
                          style={{ backgroundColor: `#${activeTheme.accent}` }}
                        >
                          PHẦN I
                        </span>
                        <span className="px-3 py-1.5 flex-1">
                          <strong style={{ color: `#${activeTheme.dark}` }}>
                            Câu trắc nghiệm nhiều phương án lựa chọn.
                          </strong>
                        </span>
                        <span
                          className="px-3 py-1.5 font-bold shrink-0"
                          style={{ color: `#${activeTheme.dark}` }}
                        >
                          3 điểm
                        </span>
                      </div>

                      {[firstMcq, secondMcq].filter(Boolean).map((q, idx) => {
                        const item = q as ExamMCQQuestion;
                        return (
                          <div key={idx} className="space-y-2 text-xs">
                            <p className="leading-relaxed">
                              <span
                                className="inline-block rounded px-1.5 py-0.5 text-[11px] font-bold text-white mr-1.5"
                                style={{ backgroundColor: `#${activeTheme.accent}` }}
                              >
                                Câu {idx + 1}
                              </span>
                              {prefs.showPoints === 'all' && (
                                <span
                                  className="text-[11px] font-medium mr-1"
                                  style={{ color: `#${activeTheme.dark}` }}
                                >
                                  (0,6 điểm)
                                </span>
                              )}
                              {stripLatexInline(item.stem)}
                            </p>
                            <div
                              className={`grid gap-1.5 ${
                                prefs.globalCols === 1
                                  ? 'grid-cols-1'
                                  : prefs.globalCols === 2
                                    ? 'grid-cols-2'
                                    : 'grid-cols-2 sm:grid-cols-4'
                              }`}
                            >
                              {item.options.map((opt, oi) => {
                                const letter = ['A', 'B', 'C', 'D'][oi];
                                const isCorrect =
                                  prefs.mode === 'solution' && letter === item.answer;
                                return (
                                  <div key={letter} className="flex items-center gap-1.5">
                                    <span
                                      className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold"
                                      style={
                                        isCorrect
                                          ? {
                                              backgroundColor: `#${activeTheme.accent}`,
                                              borderColor: `#${activeTheme.accent}`,
                                              color: '#fff',
                                            }
                                          : {
                                              borderColor: `#${activeTheme.accent}`,
                                              color: `#${activeTheme.dark}`,
                                            }
                                      }
                                    >
                                      {letter}
                                    </span>
                                    <span>{stripLatexInline(opt)}</span>
                                  </div>
                                );
                              })}
                            </div>
                            {prefs.mode === 'solution' && item.solution && (
                              <div
                                className="rounded px-3 py-2 text-[11px] border-l-3"
                                style={{
                                  backgroundColor: `#${activeTheme.light}`,
                                  borderLeftColor: `#${activeTheme.accent}`,
                                }}
                              >
                                <strong style={{ color: `#${activeTheme.dark}` }}>
                                  Đáp án: {item.answer} • LỜI GIẢI
                                </strong>
                                <div className="mt-0.5 text-slate-700">
                                  {stripLatexInline(item.solution)}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Part II: TF */}
                  {tfPart && firstTf && (
                    <div className="space-y-2.5">
                      <div
                        className="rounded-md flex items-center overflow-hidden text-xs"
                        style={{ backgroundColor: `#${activeTheme.light}` }}
                      >
                        <span
                          className="px-3 py-1.5 font-bold text-white shrink-0"
                          style={{ backgroundColor: `#${activeTheme.accent}` }}
                        >
                          PHẦN II
                        </span>
                        <span className="px-3 py-1.5 flex-1">
                          <strong style={{ color: `#${activeTheme.dark}` }}>
                            Câu trắc nghiệm đúng sai.
                          </strong>
                        </span>
                        <span
                          className="px-3 py-1.5 font-bold shrink-0"
                          style={{ color: `#${activeTheme.dark}` }}
                        >
                          2 điểm
                        </span>
                      </div>
                      <div className="text-xs space-y-1.5">
                        <p>
                          <span
                            className="inline-block rounded px-1.5 py-0.5 text-[11px] font-bold text-white mr-1.5"
                            style={{ backgroundColor: `#${activeTheme.accent}` }}
                          >
                            Câu {prefs.numbering === 'continue' ? 6 : 1}
                          </span>
                          {stripLatexInline(firstTf.stem)}
                        </p>
                        <div className="pl-4 space-y-1">
                          {firstTf.items.slice(0, 2).map((it, i) => (
                            <div
                              key={i}
                              className="flex items-center justify-between gap-2"
                            >
                              <span>
                                <strong style={{ color: `#${activeTheme.accent}` }}>
                                  {['a)', 'b)', 'c)', 'd)'][i]}
                                </strong>{' '}
                                {stripLatexInline(it.text)}
                              </span>
                              {prefs.mode === 'solution' && (
                                <span
                                  className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white shrink-0"
                                  style={{
                                    backgroundColor: `#${
                                      it.truth ? activeTheme.ok : activeTheme.bad
                                    }`,
                                  }}
                                >
                                  {it.truth ? 'Đúng' : 'Sai'}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Part III: Short answer */}
                  {shortPart && firstShort && (
                    <div className="space-y-2">
                      <div
                        className="rounded-md flex items-center overflow-hidden text-xs"
                        style={{ backgroundColor: `#${activeTheme.light}` }}
                      >
                        <span
                          className="px-3 py-1.5 font-bold text-white shrink-0"
                          style={{ backgroundColor: `#${activeTheme.accent}` }}
                        >
                          PHẦN III
                        </span>
                        <span className="px-3 py-1.5 flex-1">
                          <strong style={{ color: `#${activeTheme.dark}` }}>
                            Câu trắc nghiệm trả lời ngắn.
                          </strong>
                        </span>
                        <span
                          className="px-3 py-1.5 font-bold shrink-0"
                          style={{ color: `#${activeTheme.dark}` }}
                        >
                          2 điểm
                        </span>
                      </div>
                      <div className="text-xs space-y-1.5">
                        <p>
                          <span
                            className="inline-block rounded px-1.5 py-0.5 text-[11px] font-bold text-white mr-1.5"
                            style={{ backgroundColor: `#${activeTheme.accent}` }}
                          >
                            Câu {prefs.numbering === 'continue' ? 8 : 1}
                          </span>
                          {stripLatexInline(firstShort.stem)}
                        </p>
                        <div className="flex items-center justify-end gap-1.5">
                          <strong
                            className="text-[11px]"
                            style={{ color: `#${activeTheme.dark}` }}
                          >
                            Đáp số:
                          </strong>
                          {prefs.mode === 'solution' ? (
                            <span
                              className="rounded border px-2.5 py-0.5 text-xs font-bold"
                              style={{
                                borderColor: `#${activeTheme.accent}`,
                                backgroundColor: `#${activeTheme.light}`,
                                color: `#${activeTheme.dark}`,
                              }}
                            >
                              {firstShort.answer}
                            </span>
                          ) : (
                            <span className="inline-flex gap-1">
                              {[0, 1, 2, 3].map((i) => (
                                <span
                                  key={i}
                                  className="inline-block h-5 w-4 border"
                                  style={{ borderColor: `#${activeTheme.accent}` }}
                                />
                              ))}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Part IV: Essay */}
                  {essayPart && firstEssay && (
                    <div className="space-y-2">
                      <div
                        className="rounded-md flex items-center overflow-hidden text-xs"
                        style={{ backgroundColor: `#${activeTheme.light}` }}
                      >
                        <span
                          className="px-3 py-1.5 font-bold text-white shrink-0"
                          style={{ backgroundColor: `#${activeTheme.accent}` }}
                        >
                          PHẦN IV
                        </span>
                        <span className="px-3 py-1.5 flex-1">
                          <strong style={{ color: `#${activeTheme.dark}` }}>
                            Tự luận.
                          </strong>
                        </span>
                        <span
                          className="px-3 py-1.5 font-bold shrink-0"
                          style={{ color: `#${activeTheme.dark}` }}
                        >
                          3 điểm
                        </span>
                      </div>
                      <div className="text-xs space-y-2">
                        <p className="whitespace-pre-line">
                          <span
                            className="inline-block rounded px-1.5 py-0.5 text-[11px] font-bold text-white mr-1.5"
                            style={{ backgroundColor: `#${activeTheme.accent}` }}
                          >
                            Câu {prefs.numbering === 'continue' ? 10 : 1}
                          </span>
                          <span
                            className="text-[11px] mr-1"
                            style={{ color: `#${activeTheme.dark}` }}
                          >
                            (1,5 điểm)
                          </span>
                          {stripLatexInline(firstEssay.stem)}
                        </p>
                        {prefs.mode === 'practice' && (
                          <div className="space-y-4 pt-1">
                            {[0, 1, 2, 3].map((i) => (
                              <div
                                key={i}
                                className="border-b"
                                style={{ borderColor: `#${activeTheme.accent}66` }}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Answer Key Preview in Solution Mode */}
                  {prefs.mode === 'solution' && prefs.answerKey && (
                    <div
                      data-testid="preview-answer-key"
                      className="pt-4 border-t border-dashed border-slate-300 space-y-2"
                    >
                      <div
                        className="rounded-md py-1.5 text-center text-white text-xs font-bold"
                        style={{ backgroundColor: `#${activeTheme.accent}` }}
                      >
                        BẢNG ĐÁP ÁN — Mã đề {previewMeta.maDe}
                      </div>
                      <table className="w-full text-[11px] text-center border-collapse">
                        <thead>
                          <tr
                            className="text-white"
                            style={{ backgroundColor: `#${activeTheme.accent}` }}
                          >
                            <th className="py-1 border border-white/40">Câu</th>
                            <th className="py-1 border border-white/40">1</th>
                            <th className="py-1 border border-white/40">2</th>
                            <th className="py-1 border border-white/40">3</th>
                            <th className="py-1 border border-white/40">4</th>
                            <th className="py-1 border border-white/40">5</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr style={{ color: `#${activeTheme.dark}` }}>
                            <td className="py-1 font-bold border border-slate-300">Đáp án</td>
                            <td className="py-1 font-bold border border-slate-300">B</td>
                            <td className="py-1 font-bold border border-slate-300">C</td>
                            <td className="py-1 font-bold border border-slate-300">A</td>
                            <td className="py-1 font-bold border border-slate-300">B</td>
                            <td className="py-1 font-bold border border-slate-300">A</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ) : (
                <pre
                  data-testid="preview-tex-code"
                  className="rounded-xl bg-slate-900 text-slate-100 p-4 text-[11px] leading-relaxed overflow-x-auto font-mono whitespace-pre"
                >
                  {sampleTex}
                </pre>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-5 py-3 bg-white">
              <p className="text-[11px] text-slate-500">
                File bắt đầu bằng <code className="font-mono text-slate-700">% !TEX program = xelatex</code> — Overleaf tự chọn XeLaTeX và biên dịch 2 lượt để điền tổng số trang.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyPreviewTex()}
                  className="btn-secondary px-3 py-1.5 text-xs cursor-pointer"
                >
                  {copiedTex ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                      Đã chép
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      Sao chép .tex
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    taiXuongFileTex(sampleTex, `de-mau-${prefs.theme}-${prefs.mode}.tex`)
                  }
                  className="btn-secondary px-3 py-1.5 text-xs cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Tải .tex mẫu
                </button>
                <button
                  type="button"
                  onClick={() =>
                    moDuAnTrongOverleaf([{ name: 'main.tex', content: sampleTex }])
                  }
                  className="btn-overleaf px-3 py-1.5 text-xs cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  Mở Overleaf
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
