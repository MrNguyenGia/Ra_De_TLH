import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Loader2,
  RefreshCw,
  Scale,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { timMauHinhTheoMa } from '../data/diagramBank.ts';
import type { CauHoi, KetQuaCongChatLuong } from '../types/exam.ts';
import {
  getEditableTemplatesSnapshot,
  loadTemplateOverrides,
  resetTemplateOverrides,
  saveTemplateOverrides,
  type TemplateOverridesMap,
  type VerificationSettings,
  type VerifyModelId,
} from '../utils/qualityGateClient.ts';

import {
  NHAN_LOAI_RED_TEAM,
  type PhatHienRedTeam,
} from '../utils/redTeam.ts';

interface QualityGatePanelProps {
  questions: CauHoi[];
  report: KetQuaCongChatLuong;
  isRunning: boolean;
  gateError?: string | null;
  waitSecondsRemaining?: number;
  progress?: { done: number; total: number } | null;
  dailyQuotaMessage?: string | null;
  settings?: VerificationSettings;
  onChangeSettings?: (next: VerificationSettings) => void;
  onRunGate: () => void;
  onRunUnverifiedOnly?: () => void;
  onBalanceAnswers?: () => void;
  onRunRedTeam?: () => void;
  isRunningRedTeam?: boolean;
  hasRunRedTeam?: boolean;
  redTeamError?: string | null;
  redTeamFindings?: PhatHienRedTeam[];
  onDismissRedTeam?: (cauId: string, idx: number) => void;
  compact?: boolean;
}

function formatParamUnitsText(units: Record<string, string> | undefined): string {
  if (!units) return '';
  return Object.entries(units)
    .map(([k, v]) => `${k}: ${v}`)
    .join(', ');
}

function parseParamUnitsText(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of raw.split(',')) {
    const idx = part.indexOf(':');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = v;
  }
  return out;
}

export function QualityGatePanel({
  questions,
  report,
  isRunning,
  gateError,
  waitSecondsRemaining = 0,
  progress = null,
  dailyQuotaMessage = null,
  settings,
  onChangeSettings,
  onRunGate,
  onRunUnverifiedOnly,
  onBalanceAnswers,
  onRunRedTeam,
  isRunningRedTeam = false,
  hasRunRedTeam = false,
  redTeamError = null,
  redTeamFindings = [],
  onDismissRedTeam,
  compact = false,
}: QualityGatePanelProps) {
  const [expanded, setExpanded] = useState(report.soDo > 0);
  const [showSettings, setShowSettings] = useState(false);
  const [showTemplatesTable, setShowTemplatesTable] = useState(false);
  const baseTemplates = useMemo(() => getEditableTemplatesSnapshot(), []);
  const templateIds = useMemo(() => Object.keys(baseTemplates), [baseTemplates]);
  const [templateDrafts, setTemplateDrafts] = useState<
    Record<string, { keywordsText: string; paramUnitsText: string }>
  >(() => {
    const overrides = loadTemplateOverrides();
    return Object.fromEntries(
      Object.entries(baseTemplates).map(([id, meta]) => {
        const kw = overrides[id]?.keywords ?? meta.keywords ?? [];
        const pu = overrides[id]?.params ?? overrides[id]?.paramUnits ?? meta.params ?? {};
        return [
          id,
          {
            keywordsText: kw.join(', '),
            paramUnitsText: formatParamUnitsText(pu),
          },
        ];
      }),
    );
  });
  const [templateSavedNotice, setTemplateSavedNotice] = useState<string | null>(null);
  const showDetails = expanded || report.soDo > 0;

  const questionIndexMap = useMemo(() => {
    const m = new Map<string, number>();
    questions.forEach((q, idx) => m.set(q.id, idx + 1));
    return m;
  }, [questions]);

  if (questions.length === 0) return null;

  const { phanBoDapAnMC } = report;
  const unverifiedCount = report.chiTiet.filter(
    (c) => c.nhanTrangThai === 'chua_kiem_dinh',
  ).length;

  const handleSaveTemplatesTable = () => {
    const nextOverrides: TemplateOverridesMap = {};
    for (const id of templateIds) {
      const draft = templateDrafts[id];
      if (!draft) continue;
      nextOverrides[id] = {
        keywords: draft.keywordsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        params: parseParamUnitsText(draft.paramUnitsText),
      };
    }
    saveTemplateOverrides(nextOverrides);
    setTemplateSavedNotice('Đã lưu bảng từ khóa và đơn vị mẫu hình.');
    window.setTimeout(() => setTemplateSavedNotice(null), 2500);
  };

  const handleResetTemplatesTable = () => {
    resetTemplateOverrides();
    setTemplateDrafts(
      Object.fromEntries(
        Object.entries(baseTemplates).map(([id, meta]) => [
          id,
          {
            keywordsText: (meta.keywords || []).join(', '),
            paramUnitsText: formatParamUnitsText(meta.params),
          },
        ]),
      ),
    );
    setTemplateSavedNotice('Đã khôi phục mặc định cho bảng mẫu hình.');
    window.setTimeout(() => setTemplateSavedNotice(null), 2500);
  };

  const allPassed =
    report.soDo === 0 &&
    report.soVang === 0 &&
    !isRunning &&
    !isRunningRedTeam &&
    !gateError &&
    !redTeamError &&
    !hasRunRedTeam &&
    redTeamFindings.length === 0 &&
    !dailyQuotaMessage;

  if (allPassed && !expanded) {
    return (
      <div
        data-testid="quality-gate-panel"
        className="surface-card border border-emerald-200 bg-ok-soft px-4 py-2.5"
      >
        <button
          type="button"
          onClick={() => setExpanded(true)}
          aria-expanded={false}
          className="flex w-full items-center justify-between gap-3 text-left text-sm font-semibold text-ok-hover cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ok rounded-lg"
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate tabular-nums">
              Cổng kiểm tra: {report.soXanh} câu đạt
            </span>
          </span>
          <span className="inline-flex items-center gap-1 text-xs font-semibold shrink-0">
            Mở rộng
            <ChevronDown className="w-4 h-4" aria-hidden="true" />
          </span>
        </button>
      </div>
    );
  }

  return (
    <div
      data-testid="quality-gate-panel"
      className={`surface-card p-4 sm:p-5 space-y-3 border ${
        report.soDo > 0
          ? 'border-rose-200 bg-bad-soft'
          : report.soVang > 0
            ? 'border-amber-200 bg-warn-soft'
            : 'border-emerald-200 bg-ok-soft'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {report.soDo > 0 ? (
              <ShieldAlert className="w-5 h-5 text-bad-ink shrink-0" aria-hidden="true" />
            ) : report.soVang > 0 ? (
              <AlertTriangle className="w-5 h-5 text-warn-ink shrink-0" aria-hidden="true" />
            ) : (
              <ShieldCheck className="w-5 h-5 text-ok-hover shrink-0" aria-hidden="true" />
            )}
            <h2 className="text-sm sm:text-base font-bold text-ink">
              Cổng kiểm tra chất lượng ({report.tongCau} câu)
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              data-testid="quality-count-xanh"
              className="chip chip-ok"
            >
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              Xanh (đạt): {report.soXanh}
            </span>
            <span
              data-testid="quality-count-vang"
              className="chip chip-warn"
            >
              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
              Vàng (cần xem): {report.soVang}
            </span>
            <span
              data-testid="quality-count-do"
              className="chip chip-bad"
            >
              <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
              Đỏ (lỗi): {report.soDo}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {settings && onChangeSettings && (
            <button
              type="button"
              data-testid="quality-settings-toggle-btn"
              aria-expanded={showSettings}
              onClick={() => setShowSettings((v) => !v)}
              className="btn-secondary px-2.5 py-2 text-xs cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5 text-ink-2" aria-hidden="true" />
              Cài đặt kiểm định
            </button>
          )}
          {onBalanceAnswers && phanBoDapAnMC.tongMC >= 4 && !phanBoDapAnMC.canBang && (
            <button
              type="button"
              data-testid="balance-mc-answers-btn"
              onClick={onBalanceAnswers}
              className="btn-secondary px-3 py-2 text-xs cursor-pointer"
            >
              <Scale className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
              Cân bằng A–D
            </button>
          )}
          {unverifiedCount > 0 && onRunUnverifiedOnly && (
            <button
              type="button"
              data-testid="reverify-unverified-btn"
              disabled={isRunning}
              onClick={onRunUnverifiedOnly}
              className="btn-secondary px-3 py-2 text-xs cursor-pointer border-amber-300 bg-warn-soft text-warn-ink hover:bg-amber-100"
            >
              <RefreshCw className="w-3.5 h-3.5 text-warn-ink" aria-hidden="true" />
              Kiểm định lại các câu chưa kiểm định ({unverifiedCount})
            </button>
          )}
          {onRunRedTeam && (
            <button
              type="button"
              data-testid="run-red-team-btn"
              disabled={isRunningRedTeam || isRunning}
              onClick={onRunRedTeam}
              className="btn-secondary px-3 py-2 text-xs cursor-pointer"
            >
              {isRunningRedTeam ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  Đang đọc soát…
                </>
              ) : (
                <>
                  <ShieldAlert className="w-3.5 h-3.5 text-warn-ink" aria-hidden="true" />
                  {hasRunRedTeam
                    ? 'Chạy lại đọc soát (1 lượt Gemini)'
                    : 'Đọc soát bằng học sinh tinh ranh (1 lượt Gemini)'}
                </>
              )}
            </button>
          )}
          <button
            type="button"
            data-testid="run-quality-gate-btn"
            disabled={isRunning}
            onClick={onRunGate}
            className="btn-secondary px-3.5 py-2 text-xs cursor-pointer"
          >
            {isRunning ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                {progress && progress.total > 0
                  ? `Kiểm định ${progress.done}/${progress.total}...`
                  : 'Đang kiểm định & tính mathjs...'}
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
                Kiểm tra toàn đề (AI + mathjs)
              </>
            )}
          </button>
          {!compact && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="btn-secondary px-2.5 py-2 text-xs cursor-pointer"
            >
              {showDetails ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                  Thu gọn
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  Chi tiết từng câu
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Settings Drawer */}
      {showSettings && settings && onChangeSettings && (
        <div
          data-testid="quality-settings-panel"
          className="rounded-xl border border-slate-200 bg-white/95 p-3.5 space-y-3 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="flex items-start gap-2 rounded-lg border border-slate-200 px-3 py-2 cursor-pointer">
              <input
                type="checkbox"
                data-testid="toggle-deep-ai-verify"
                checked={settings.deepAiVerifyEnabled}
                onChange={(e) =>
                  onChangeSettings({
                    ...settings,
                    deepAiVerifyEnabled: e.target.checked,
                  })
                }
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
              <span>
                <strong className="block text-slate-900">Kiểm định sâu bằng AI</strong>
                <span className="text-[11px] text-slate-500">
                  Tự chạy giải độc lập ở nền (4 câu/lượt) sau khi sinh đề
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2 rounded-lg border border-slate-200 px-3 py-2 cursor-pointer">
              <input
                type="checkbox"
                data-testid="toggle-ai-figure-review"
                checked={Boolean(settings.aiFigureReviewEnabled)}
                onChange={(e) =>
                  onChangeSettings({
                    ...settings,
                    aiFigureReviewEnabled: e.target.checked,
                  })
                }
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
              <span>
                <strong className="block text-slate-900">Nhờ AI nhìn lại hình</strong>
                <span className="text-[11px] text-slate-500">
                  Mặc định tắt; chỉ gọi kèm khi còn hạn mức, bỏ qua nếu gặp 429
                </span>
              </span>
            </label>

            <div className="rounded-lg border border-slate-200 px-3 py-2 space-y-1">
              <label
                htmlFor="rate-limit-per-min"
                className="block font-semibold text-slate-900"
              >
                Hạn mức lượt gọi mỗi phút của gói
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="rate-limit-per-min"
                  data-testid="input-rate-limit-per-minute"
                  type="number"
                  min={2}
                  max={60}
                  value={settings.rateLimitPerMinute}
                  onChange={(e) => {
                    const val = Math.max(2, Math.min(60, Math.floor(Number(e.target.value) || 5)));
                    onChangeSettings({ ...settings, rateLimitPerMinute: val });
                  }}
                  className="w-20 rounded-md border border-slate-300 px-2 py-1 text-xs font-mono font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                />
                <span className="text-[11px] text-slate-500">
                  lượt/phút (hàng đợi {Math.max(1, settings.rateLimitPerMinute - 1)}/phút)
                </span>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 px-3 py-2 space-y-1">
              <label
                htmlFor="verify-model-select"
                className="block font-semibold text-slate-900"
              >
                Mô hình dùng cho kiểm định
              </label>
              <select
                id="verify-model-select"
                data-testid="select-verify-model"
                value={settings.verifyModel}
                onChange={(e) =>
                  onChangeSettings({
                    ...settings,
                    verifyModel: e.target.value as VerifyModelId,
                  })
                }
                className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="gemini-4-hydrogen">gemini-4-hydrogen (Mặc định)</option>
                <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Hạn mức riêng)</option>
              </select>
            </div>
          </div>

          {/* Editable TEMPLATES keywords & paramUnits table */}
          <div className="border-t border-slate-200 pt-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                data-testid="templates-editor-toggle-btn"
                onClick={() => setShowTemplatesTable((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
              >
                {showTemplatesTable ? (
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                Bảng từ khóa &amp; đơn vị kiểm tra hình ({templateIds.length} mẫu TEMPLATES)
              </button>
              {templateSavedNotice && (
                <span className="text-[11px] font-semibold text-emerald-700">
                  {templateSavedNotice}
                </span>
              )}
            </div>

            {showTemplatesTable && (
              <div
                data-testid="templates-editor-table-box"
                className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] text-slate-600">
                    Chỉnh từ khóa nhận diện (phân tách bằng dấu phẩy) và đơn vị tham số (<code className="font-mono">key: đơn vị</code>) mà không cần sửa code.
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid="reset-templates-table-btn"
                      onClick={handleResetTemplatesTable}
                      className="btn-secondary px-2.5 py-1 text-[11px] cursor-pointer"
                    >
                      Khôi phục mặc định
                    </button>
                    <button
                      type="button"
                      data-testid="save-templates-table-btn"
                      onClick={handleSaveTemplatesTable}
                      className="btn-primary px-3 py-1 text-[11px] cursor-pointer"
                    >
                      Lưu bảng mẫu
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white max-h-72 overflow-y-auto">
                  <table className="w-full min-w-[640px] text-[11px] border-collapse">
                    <thead className="bg-slate-100 text-slate-700 sticky top-0">
                      <tr>
                        <th className="p-2 text-left border-b border-slate-200 w-44">
                          Mẫu hình
                        </th>
                        <th className="p-2 text-left border-b border-slate-200">
                          Từ khóa nhận diện (keywords)
                        </th>
                        <th className="p-2 text-left border-b border-slate-200 w-56">
                          Đơn vị tham số (params)
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {templateIds.map((id) => {
                        const mau = timMauHinhTheoMa(id);
                        const draft = templateDrafts[id] || {
                          keywordsText: '',
                          paramUnitsText: '',
                        };
                        return (
                          <tr key={id} className="align-top">
                            <td className="p-2">
                              <span className="font-mono font-bold text-indigo-700 block">
                                {id}
                              </span>
                              <span className="text-slate-600">
                                {mau?.ten || id}
                              </span>
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                aria-label={`Keywords ${id}`}
                                data-testid={`template-keywords-${id}`}
                                value={draft.keywordsText}
                                onChange={(e) =>
                                  setTemplateDrafts((prev) => ({
                                    ...prev,
                                    [id]: {
                                      ...draft,
                                      keywordsText: e.target.value,
                                    },
                                  }))
                                }
                                className="w-full rounded border border-slate-300 px-2 py-1 text-[11px] text-slate-900 focus:border-blue-600 focus:outline-none"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                aria-label={`Param units ${id}`}
                                data-testid={`template-units-${id}`}
                                value={draft.paramUnitsText}
                                onChange={(e) =>
                                  setTemplateDrafts((prev) => ({
                                    ...prev,
                                    [id]: {
                                      ...draft,
                                      paramUnitsText: e.target.value,
                                    },
                                  }))
                                }
                                className="w-full rounded border border-slate-300 px-2 py-1 font-mono text-[11px] text-slate-900 focus:border-blue-600 focus:outline-none"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Live Rate-Limit Countdown & Progress Strip (not an error) */}
      {(isRunning || waitSecondsRemaining > 0) && (
        <div
          role="status"
          data-testid="quality-gate-progress-banner"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/80 px-3.5 py-2.5 text-xs text-blue-950"
        >
          <div className="flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-blue-600 shrink-0" aria-hidden="true" />
            <span className="font-semibold tabular-nums">
              {progress && progress.total > 0
                ? `Kiểm định ${progress.done}/${progress.total}`
                : 'Đang kiểm định ở nền...'}
            </span>
          </div>
          {waitSecondsRemaining > 0 && (
            <div
              data-testid="quality-gate-wait-countdown"
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 font-semibold text-amber-950 tabular-nums"
            >
              <Clock className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
              <span>Đang chờ {waitSecondsRemaining} giây do giới hạn gói miễn phí</span>
            </div>
          )}
        </div>
      )}

      {/* Daily Quota Banner (stops gracefully, marks remaining yellow unverified) */}
      {dailyQuotaMessage && (
        <div
          role="status"
          data-testid="quality-gate-daily-quota-banner"
          className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
          <span>{dailyQuotaMessage}</span>
        </div>
      )}

      {report.soDo > 0 && (
        <div
          role="alert"
          data-testid="quality-gate-lock-banner"
          className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-100/80 px-3.5 py-2.5 text-xs text-rose-950"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-700" aria-hidden="true" />
          <span>
            <strong>Đang khóa xuất đề:</strong> còn {report.soDo} câu bị gắn cờ Đỏ. Hãy sửa trực tiếp trên câu hỏi hoặc nhấn{' '}
            <strong>Kiểm tra toàn đề (AI + mathjs)</strong> để giải lại và sửa lỗi.
          </span>
        </div>
      )}

      {gateError && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" aria-hidden="true" />
          <span>{gateError}</span>
        </div>
      )}

      {redTeamError && (
        <div
          role="status"
          data-testid="red-team-error"
          className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" aria-hidden="true" />
          <span>Đọc soát học sinh tinh ranh: {redTeamError}</span>
        </div>
      )}

      {hasRunRedTeam && !isRunningRedTeam && !redTeamError && (
        <div
          data-testid="red-team-results"
          className="rounded-xl border border-slate-200 bg-white p-3 space-y-2 text-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-ink">
              Kết quả đọc soát học sinh tinh ranh ({redTeamFindings.length})
            </span>
          </div>
          {redTeamFindings.length === 0 ? (
            <p className="text-ok-hover font-medium">
              Không phát hiện kẽ hở đáng kể nào trong đề.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {redTeamFindings.map((f, idx) => {
                const stt = questionIndexMap.get(f.cauId);
                return (
                  <li
                    key={`${f.cauId}-${f.loai}-${idx}`}
                    className="py-2 flex flex-wrap items-start justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-ink">
                          {stt ? `Câu ${stt}` : f.cauId}
                        </span>
                        <span className="chip chip-warn">
                          {NHAN_LOAI_RED_TEAM[f.loai]}
                        </span>
                      </div>
                      <p className="text-ink-2 leading-relaxed">{f.moTa}</p>
                    </div>
                    {onDismissRedTeam && (
                      <button
                        type="button"
                        onClick={() => onDismissRedTeam(f.cauId, idx)}
                        className="btn-ghost px-2 py-1 text-[11px] shrink-0 cursor-pointer"
                      >
                        Bỏ qua
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {phanBoDapAnMC.tongMC >= 4 && (
        <div
          data-testid="mc-distribution-bar"
          className={`rounded-xl border px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2 ${
            phanBoDapAnMC.canBang
              ? 'border-emerald-200 bg-white/90 text-slate-700'
              : 'border-amber-300 bg-amber-50/80 text-amber-950'
          }`}
        >
          <span className="font-semibold">
            Tỉ lệ đáp án trắc nghiệm ({phanBoDapAnMC.tongMC} câu — chuẩn 15%–35%/chữ):
          </span>
          <div className="flex flex-wrap items-center gap-2.5 tabular-nums font-mono">
            {(['A', 'B', 'C', 'D'] as const).map((letter) => (
              <span
                key={letter}
                className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-800"
              >
                {letter}: {phanBoDapAnMC.phanTram[letter]}%
              </span>
            ))}
          </div>
        </div>
      )}

      {showDetails && (
        <div
          data-testid="quality-gate-report"
          className="divide-y divide-slate-200/80 rounded-xl border border-slate-200 bg-white overflow-hidden"
        >
          {report.chiTiet.map((item, idx) => {
            const q = questions[idx];
            const dotClass =
              item.trangThai === 'xanh'
                ? 'bg-emerald-500'
                : item.trangThai === 'vang'
                  ? 'bg-amber-500'
                  : 'bg-rose-600';
            const badgeText =
              item.nhanTrangThai === 'chua_kiem_dinh'
                ? 'Vàng · Chưa kiểm định'
                : item.nhanTrangThai === 'nghi_ngo'
                  ? 'Vàng · Nghi ngờ'
                  : item.trangThai === 'xanh'
                    ? 'Xanh · Đạt'
                    : item.trangThai === 'vang'
                      ? 'Vàng · Cần xem'
                      : 'Đỏ · Lỗi';
            const badgeClass =
              item.trangThai === 'xanh'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : item.trangThai === 'vang'
                  ? 'bg-amber-50 text-amber-900 border-amber-200'
                  : 'bg-rose-50 text-rose-800 border-rose-200';

            return (
              <div
                key={item.cauHoiId || idx}
                data-testid={`quality-row-${idx + 1}`}
                className="px-3.5 py-2.5 text-xs space-y-1"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${dotClass}`} aria-hidden="true" />
                    <span className="font-bold text-slate-900">Câu {idx + 1}</span>
                    <span className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold ${badgeClass}`}>
                      {badgeText}
                    </span>
                    {q?.maOMaTran && (
                      <span className="font-mono text-[11px] text-indigo-700">
                        [{q.maOMaTran}]
                      </span>
                    )}
                    {item.daKiemTraMathJS && (
                      <span className="rounded bg-blue-50 border border-blue-200 px-1.5 py-0.5 text-[10px] font-semibold text-blue-800">
                        mathjs ✓
                      </span>
                    )}
                    {item.daGiaiDocLap && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                        Giải độc lập ✓
                      </span>
                    )}
                    {typeof item.soLanSuaTuDong === 'number' && item.soLanSuaTuDong > 0 && (
                      <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-800">
                        Tự sửa {item.soLanSuaTuDong} lần
                      </span>
                    )}
                    {item.daThayMoi && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                        Đã thay câu mới cùng ô ma trận
                      </span>
                    )}
                  </div>
                </div>

                {item.loi.length > 0 && (
                  <ul className="pl-4 list-disc text-rose-800 space-y-0.5">
                    {item.loi.map((errMsg, eIdx) => (
                      <li key={eIdx}>{errMsg}</li>
                    ))}
                  </ul>
                )}

                {item.canhBao.length > 0 && (
                  <ul className="pl-4 list-disc text-amber-800 space-y-0.5">
                    {item.canhBao.map((wMsg, wIdx) => (
                      <li key={wIdx}>{wMsg}</li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
