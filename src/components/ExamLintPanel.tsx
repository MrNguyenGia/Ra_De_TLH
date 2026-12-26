import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import type { CauHoi } from '../types/exam.ts';
import {
  kiemLoiDe,
  tuSuaCau,
  tuSuaVanBan,
  type CauKiem,
  type LoiDe,
  type TuyChonTuSua,
} from '../utils/examLint.ts';

export const LINT_DECIMAL_STORAGE_KEY = 'rade_toan_li_hoa_lint_decimal';

export type QuyUocThapPhan = 'phay' | 'cham';

export function docQuyUocThapPhan(): QuyUocThapPhan {
  try {
    const val = localStorage.getItem(LINT_DECIMAL_STORAGE_KEY);
    if (val === 'cham' || val === 'phay') return val;
  } catch {
    // ignore storage errors
  }
  return 'phay';
}

export function luuQuyUocThapPhan(val: QuyUocThapPhan): void {
  try {
    localStorage.setItem(LINT_DECIMAL_STORAGE_KEY, val);
  } catch {
    // ignore storage errors
  }
}

const DUNG_SAI_PREFIX_RE = /^(\s*[a-d]\)\s*)/i;

/**
 * Chuyển CauHoi[] sang CauKiem[] để truyền vào kiemLoiDe (id = số thứ tự 1-based).
 * Với câu Đúng/Sai, tạm bỏ nhãn "a) ".."d) " khi kiểm để không báo nhầm phuong_an_co_nhan.
 */
export function chuanHoaCauChoKiemLoi(cauHoi: CauHoi[]): CauKiem[] {
  return cauHoi.map((c, idx) => ({
    id: String(idx + 1),
    dang: c.dang,
    noiDung: c.noiDung,
    phuongAn: Array.isArray(c.phuongAn)
      ? c.dang === 'dung_sai'
        ? c.phuongAn.map((p) => String(p ?? '').replace(DUNG_SAI_PREFIX_RE, ''))
        : c.phuongAn
      : undefined,
    dapAn: c.dapAn,
    loiGiai: c.loiGiai,
  }));
}

/**
 * Sửa tự động an toàn cho CauHoi, giữ nguyên nhãn "a) ".."d) " của câu Đúng/Sai,
 * không sửa đối tượng gốc, giữ nguyên id và đáp án.
 */
export function tuSuaCauHoiAnToan(
  c: CauHoi,
  opts: TuyChonTuSua = {},
): { cau: CauHoi; doiGi: string[] } {
  if (c.dang !== 'dung_sai') {
    const res = tuSuaCau(c, opts);
    return { cau: res.cau, doiGi: res.doiGi };
  }

  const doiGi: string[] = [];
  const nd = tuSuaVanBan(c.noiDung, opts);
  doiGi.push(...nd.doiGi);

  const pa = Array.isArray(c.phuongAn)
    ? c.phuongAn.map((p) => {
        const raw = String(p ?? '');
        const match = DUNG_SAI_PREFIX_RE.exec(raw);
        const prefix = match ? match[1] : '';
        const body = match ? raw.slice(prefix.length) : raw;
        const r = tuSuaVanBan(body, opts);
        doiGi.push(...r.doiGi);
        return `${prefix}${r.text}`;
      })
    : c.phuongAn;

  let loiGiai = c.loiGiai;
  if (typeof loiGiai === 'string') {
    const r = tuSuaVanBan(loiGiai, opts);
    doiGi.push(...r.doiGi);
    loiGiai = r.text;
  }

  return {
    cau: { ...c, noiDung: nd.text, phuongAn: pa, loiGiai },
    doiGi: [...new Set(doiGi)],
  };
}

export function kiemLoiDanhSachCauHoi(
  cauHoi: CauHoi[],
  dauThapPhanChuan?: QuyUocThapPhan,
) {
  return kiemLoiDe(chuanHoaCauChoKiemLoi(cauHoi), {
    dauThapPhanChuan: dauThapPhanChuan ?? docQuyUocThapPhan(),
  });
}

export interface ExamLintPanelProps {
  cauHoi: CauHoi[];
  onSua: (id: string, cauMoi: CauHoi) => void;
  onSuaTatCa: (ds: CauHoi[]) => void;
  panelId?: string;
}

const TRUONG_NHAN: Record<LoiDe['truong'], string> = {
  noiDung: 'Nội dung',
  phuongAn: 'Phương án',
  loiGiai: 'Lời giải',
  de: 'Toàn đề',
};

function LintItemRow({ item }: { item: LoiDe }) {
  const Icon =
    item.muc === 'loi'
      ? AlertCircle
      : item.muc === 'canh_bao'
        ? AlertTriangle
        : Info;
  const iconClass =
    item.muc === 'loi'
      ? 'text-bad-ink'
      : item.muc === 'canh_bao'
        ? 'text-warn-ink'
        : 'text-ink-3';

  return (
    <div className="flex items-start gap-2.5 py-2 text-sm">
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconClass}`} aria-hidden="true" />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-ink leading-snug">
          <span className="font-semibold text-ink-2">
            [{TRUONG_NHAN[item.truong]}]
          </span>{' '}
          {item.thongDiep}
        </p>
        {item.trich ? (
          <code className="inline-block max-w-full overflow-x-auto rounded-lg border border-line bg-slate-50 px-2 py-0.5 font-mono text-xs text-ink-2">
            {item.trich}
          </code>
        ) : null}
      </div>
    </div>
  );
}

export function ExamLintPanel({
  cauHoi,
  onSua,
  onSuaTatCa,
  panelId = 'exam-lint-panel',
}: ExamLintPanelProps) {
  const [quyUoc, setQuyUoc] = useState<QuyUocThapPhan>(() => docQuyUocThapPhan());
  const [expanded, setExpanded] = useState<boolean>(false);
  const [showSuggestions, setShowSuggestions] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const statusTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current !== null) {
        window.clearTimeout(statusTimerRef.current);
      }
    };
  }, []);

  const showStatus = (msg: string) => {
    setStatusMessage(msg);
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
    }
    statusTimerRef.current = window.setTimeout(() => {
      setStatusMessage(null);
      statusTimerRef.current = null;
    }, 5000);
  };

  const report = useMemo(
    () =>
      kiemLoiDe(chuanHoaCauChoKiemLoi(cauHoi), {
        dauThapPhanChuan: quyUoc,
      }),
    [cauHoi, quyUoc],
  );

  const isClean =
    report.tomTat.loi === 0 &&
    report.tomTat.canhBao === 0 &&
    report.tomTat.goiY === 0;

  const hasAutoFixableAny = useMemo(
    () => report.loi.some((l) => l.coTheTuSua),
    [report.loi],
  );

  // Tách lỗi/cảnh báo chính và gợi ý (gợi ý mặc định thu gọn)
  const mainIssues = useMemo(
    () => report.loi.filter((l) => l.muc !== 'goi_y'),
    [report.loi],
  );
  const suggestions = useMemo(
    () => report.loi.filter((l) => l.muc === 'goi_y'),
    [report.loi],
  );

  const deckLevelIssues = useMemo(
    () => mainIssues.filter((l) => l.cauId === null),
    [mainIssues],
  );

  const groupedMainByQuestion = useMemo(() => {
    const map = new Map<string, LoiDe[]>();
    for (const item of mainIssues) {
      if (item.cauId === null) continue;
      const list = map.get(item.cauId) ?? [];
      list.push(item);
      map.set(item.cauId, list);
    }
    return [...map.entries()].sort((a, b) => Number(a[0]) - Number(b[0]));
  }, [mainIssues]);

  const groupedSuggestionsByQuestion = useMemo(() => {
    const map = new Map<string, LoiDe[]>();
    for (const item of suggestions) {
      const key = item.cauId ?? 'de';
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    }
    return [...map.entries()].sort((a, b) => {
      if (a[0] === 'de') return -1;
      if (b[0] === 'de') return 1;
      return Number(a[0]) - Number(b[0]);
    });
  }, [suggestions]);

  // Kiểm tra câu nào có ít nhất 1 lỗi/gợi ý có thể tự sửa
  const fixableQuestionNums = useMemo(() => {
    const set = new Set<string>();
    for (const item of report.loi) {
      if (item.coTheTuSua && item.cauId !== null) set.add(item.cauId);
    }
    return set;
  }, [report.loi]);

  const handleChangeQuyUoc = (next: QuyUocThapPhan) => {
    setQuyUoc(next);
    luuQuyUocThapPhan(next);
  };

  const handleFixOne = (cauNum: string) => {
    const idx = Number(cauNum) - 1;
    const target = cauHoi[idx];
    if (!target) return;
    const { cau: fixed, doiGi } = tuSuaCauHoiAnToan(target);
    if (doiGi.length > 0) {
      onSua(target.id, fixed);
      showStatus(`Đã sửa: ${doiGi.join(', ')}`);
    } else {
      showStatus('Không có mục nào cần sửa tự động ở câu này.');
    }
  };

  const handleFixAll = () => {
    const allChanges: string[] = [];
    const nextList = cauHoi.map((c) => {
      const { cau: fixed, doiGi } = tuSuaCauHoiAnToan(c);
      if (doiGi.length > 0) {
        allChanges.push(...doiGi);
        return fixed;
      }
      return c;
    });
    const uniqueChanges = [...new Set(allChanges)];
    if (uniqueChanges.length > 0) {
      onSuaTatCa(nextList);
      showStatus(`Đã sửa: ${uniqueChanges.join(', ')}`);
    } else {
      showStatus('Không có lỗi nào có thể tự sửa an toàn.');
    }
  };

  if (cauHoi.length === 0) return null;

  // Khi đề sạch và chưa chủ động mở rộng -> thu gọn 1 dòng gọn gàng
  if (isClean && !expanded) {
    return (
      <div
        id={panelId}
        data-testid="exam-lint-panel"
        className="surface-card px-4 py-2.5 space-y-2"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <ShieldCheck className="h-4 w-4 text-ok shrink-0" aria-hidden="true" />
            <span className="text-sm font-bold text-ink">Kiểm lỗi đề</span>
            <span className="chip chip-ok" data-testid="lint-clean-chip">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Đề sạch, không phát hiện lỗi
            </span>
          </div>
          <button
            type="button"
            onClick={() => setExpanded(true)}
            aria-expanded={false}
            className="btn-ghost h-8 px-2 text-xs cursor-pointer"
          >
            Tùy chọn
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        {statusMessage ? (
          <p role="status" className="text-xs font-semibold text-ok-hover">
            {statusMessage}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <section
      id={panelId}
      data-testid="exam-lint-panel"
      aria-label="Kiểm lỗi đề"
      className="surface-card p-4 space-y-3"
    >
      {/* Header & Summary Chips */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <h2 className="text-sm sm:text-base font-bold text-ink">
            Kiểm lỗi đề
          </h2>
          {isClean ? (
            <span className="chip chip-ok" data-testid="lint-clean-chip">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Đề sạch, không phát hiện lỗi
            </span>
          ) : (
            <>
              {report.tomTat.loi > 0 && (
                <span className="chip chip-bad" data-testid="lint-count-loi">
                  {report.tomTat.loi} lỗi
                </span>
              )}
              {report.tomTat.canhBao > 0 && (
                <span className="chip chip-warn" data-testid="lint-count-canh-bao">
                  {report.tomTat.canhBao} cảnh báo
                </span>
              )}
              {report.tomTat.goiY > 0 && (
                <span className="chip chip-neutral" data-testid="lint-count-goi-y">
                  {report.tomTat.goiY} gợi ý
                </span>
              )}
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Decimal convention toggle */}
          <div
            role="group"
            aria-label="Quy ước dấu thập phân"
            className="inline-flex items-center gap-1 rounded-lg border border-line bg-slate-50 p-0.5 text-xs"
          >
            <span className="pl-2 pr-1 text-ink-2 font-medium whitespace-nowrap">
              Thập phân:
            </span>
            <button
              type="button"
              aria-pressed={quyUoc === 'phay'}
              onClick={() => handleChangeQuyUoc('phay')}
              className={`rounded-md px-2 py-1 font-semibold transition-colors cursor-pointer ${
                quyUoc === 'phay'
                  ? 'bg-white text-brand shadow-xs'
                  : 'text-ink-2 hover:text-ink'
              }`}
            >
              Phẩy
            </button>
            <button
              type="button"
              aria-pressed={quyUoc === 'cham'}
              onClick={() => handleChangeQuyUoc('cham')}
              className={`rounded-md px-2 py-1 font-semibold transition-colors cursor-pointer ${
                quyUoc === 'cham'
                  ? 'bg-white text-brand shadow-xs'
                  : 'text-ink-2 hover:text-ink'
              }`}
            >
              Chấm
            </button>
          </div>

          {hasAutoFixableAny && (
            <button
              type="button"
              data-testid="lint-fix-all-btn"
              onClick={handleFixAll}
              className="btn-secondary h-9 px-3 text-xs cursor-pointer"
            >
              <Wrench className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
              Sửa tất cả an toàn
            </button>
          )}

          {isClean && (
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="btn-ghost h-9 px-2 text-xs cursor-pointer"
            >
              Thu gọn
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Live status feedback */}
      {statusMessage ? (
        <div
          role="status"
          data-testid="lint-status-message"
          className="rounded-lg border border-emerald-200 bg-ok-soft px-3 py-2 text-xs font-semibold text-ok-hover"
        >
          {statusMessage}
        </div>
      ) : null}

      {/* Deck-level issues */}
      {deckLevelIssues.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-warn-soft px-3 py-2 divide-y divide-amber-200/70">
          <p className="pb-1 text-xs font-bold text-warn-ink">Toàn đề</p>
          {deckLevelIssues.map((item, i) => (
            <LintItemRow key={`de-${item.ma}-${i}`} item={item} />
          ))}
        </div>
      )}

      {/* Question-level errors and warnings */}
      {groupedMainByQuestion.length > 0 && (
        <div className="space-y-2">
          {groupedMainByQuestion.map(([cauNum, items]) => {
            const canFix = fixableQuestionNums.has(cauNum);
            return (
              <div
                key={`q-${cauNum}`}
                className="rounded-lg border border-line bg-white px-3 py-2 divide-y divide-line"
              >
                <div className="flex items-center justify-between gap-2 pb-1.5">
                  <span className="text-xs font-bold text-ink tabular-nums">
                    Câu {cauNum}
                  </span>
                  {canFix && (
                    <button
                      type="button"
                      data-testid={`lint-fix-q-${cauNum}`}
                      onClick={() => handleFixOne(cauNum)}
                      className="btn-ghost h-7 px-2 text-xs text-brand hover:bg-brand-soft cursor-pointer"
                    >
                      <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
                      Sửa tự động
                    </button>
                  )}
                </div>
                {items.map((item, i) => (
                  <LintItemRow key={`${cauNum}-${item.ma}-${i}`} item={item} />
                ))}
              </div>
            );
          })}
        </div>
      )}

      {/* Suggestions collapsed by default */}
      {suggestions.length > 0 && (
        <div className="border-t border-line pt-2">
          <button
            type="button"
            data-testid="lint-suggestions-toggle"
            aria-expanded={showSuggestions}
            onClick={() => setShowSuggestions((v) => !v)}
            className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-xs font-semibold text-ink-2 hover:bg-slate-50 cursor-pointer"
          >
            <span className="tabular-nums">
              Gợi ý trình bày ({suggestions.length})
            </span>
            {showSuggestions ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {showSuggestions && (
            <div className="mt-2 space-y-2">
              {groupedSuggestionsByQuestion.map(([key, items]) => {
                const isDeck = key === 'de';
                const canFix = !isDeck && fixableQuestionNums.has(key);
                return (
                  <div
                    key={`sug-${key}`}
                    className="rounded-lg border border-line bg-slate-50/60 px-3 py-2 divide-y divide-line"
                  >
                    <div className="flex items-center justify-between gap-2 pb-1">
                      <span className="text-xs font-semibold text-ink-2 tabular-nums">
                        {isDeck ? 'Toàn đề' : `Câu ${key}`}
                      </span>
                      {canFix && (
                        <button
                          type="button"
                          onClick={() => handleFixOne(key)}
                          className="btn-ghost h-7 px-2 text-xs text-brand hover:bg-brand-soft cursor-pointer"
                        >
                          <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
                          Sửa tự động
                        </button>
                      )}
                    </div>
                    {items.map((item, i) => (
                      <LintItemRow key={`sug-${key}-${item.ma}-${i}`} item={item} />
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
