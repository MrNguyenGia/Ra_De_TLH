import { Minus, Plus } from 'lucide-react';
import {
  CHU_DE_GOI_Y,
  DANH_SACH_LOP,
  DANH_SACH_MON,
} from '../data/curriculum.ts';
import type {
  CauHinhTaoDe,
  DangCauHoi,
  LopHoc,
  MonHoc,
  MucDo,
} from '../types/exam.ts';
import {
  DANH_SACH_DANG_CAU_HO,
  DANH_SACH_MUC_DO,
  NHAN_DANG_CAU_HO,
  tongSoCauHoi,
} from '../utils/questionSchema.ts';

import {
  isPhysicsCatalogGrade,
  loadSavedPhysicsLessons,
  PhysicsCatalogSelector,
} from './PhysicsCatalogSelector.tsx';
import { CollapsibleSection } from './ui/SidebarAccordion.tsx';

interface ConfigPanelProps {
  config: CauHinhTaoDe;
  isGenerating?: boolean;
  onChange: (next: CauHinhTaoDe) => void;
  onGenerate?: () => void;
}

const SUBJECT_ACTIVE_CLASS: Record<MonHoc, string> = {
  Toán: 'bg-brand text-white shadow-xs',
  'Vật lí': 'bg-cyan-700 text-white shadow-xs',
  'Hóa học': 'bg-ok text-white shadow-xs',
};

export function ConfigPanel({
  config,
  onChange,
}: ConfigPanelProps) {
  const showPhysicsCatalog = isPhysicsCatalogGrade(config.mon, config.lop);
  const goiYChuDe = CHU_DE_GOI_Y[config.mon]?.[config.lop] ?? [];
  const totalCount = tongSoCauHoi(config.soCauTheoDang);

  const handleSubjectChange = (mon: MonHoc) => {
    if (isPhysicsCatalogGrade(mon, config.lop)) {
      const saved = loadSavedPhysicsLessons(config.lop);
      onChange({
        ...config,
        mon,
        chuDe: '',
        selectedLessonIds: saved,
      });
      return;
    }
    const firstTopic = CHU_DE_GOI_Y[mon]?.[config.lop]?.[0] ?? '';
    onChange({
      ...config,
      mon,
      chuDe: firstTopic,
      selectedLessonIds: [],
    });
  };

  const handleGradeChange = (lop: LopHoc) => {
    if (isPhysicsCatalogGrade(config.mon, lop)) {
      const saved = loadSavedPhysicsLessons(lop);
      onChange({
        ...config,
        lop,
        chuDe: '',
        selectedLessonIds: saved,
      });
      return;
    }
    const firstTopic = CHU_DE_GOI_Y[config.mon]?.[lop]?.[0] ?? '';
    onChange({
      ...config,
      lop,
      chuDe: firstTopic,
      selectedLessonIds: [],
    });
  };

  const updateCount = (dang: DangCauHoi, deltaOrVal: number, isAbsolute = false) => {
    const current = config.soCauTheoDang[dang] || 0;
    const nextVal = Math.max(0, Math.min(15, isAbsolute ? deltaOrVal : current + deltaOrVal));
    onChange({
      ...config,
      soCauTheoDang: {
        ...config.soCauTheoDang,
        [dang]: nextVal,
      },
    });
  };

  const toggleMucDo = (mucDo: MucDo) => {
    const exists = config.mucDoDuocChon.includes(mucDo);
    const next = exists
      ? config.mucDoDuocChon.filter((m) => m !== mucDo)
      : [...config.mucDoDuocChon, mucDo];
    onChange({
      ...config,
      mucDoDuocChon: next,
    });
  };

  return (
    <aside className="surface-card p-4 sm:p-5 space-y-3">
      <div className="pb-2.5 border-b border-slate-100">
        <h2 className="text-base font-bold tracking-tight text-ink">
          Cấu hình bộ câu hỏi
        </h2>
        <p className="text-xs text-ink-2 mt-0.5">
          Bấm mũi tên để thu gọn hoặc mở từng nhóm tùy chọn.
        </p>
      </div>

      <CollapsibleSection
        title="Môn, lớp & chủ đề"
        summary={`${config.mon} · ${config.lop}`}
        defaultOpen
        testId="config-section-subject"
      >
      {/* Subject */}
      <div className="space-y-1.5">
        <span className="block text-xs font-semibold text-slate-700">
          Môn học
        </span>
        <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-slate-100 p-1">
          {DANH_SACH_MON.map((mon, idx) => {
            const active = config.mon === mon;
            return (
              <button
                key={mon}
                id={idx === 0 ? 'config-first-subject-btn' : undefined}
                type="button"
                aria-pressed={active}
                onClick={() => handleSubjectChange(mon)}
                className={`min-h-11 sm:min-h-9 rounded-lg px-3 py-2 text-sm font-semibold transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-1 ${
                  active
                    ? SUBJECT_ACTIVE_CLASS[mon]
                    : 'text-ink-2 hover:text-ink hover:bg-white'
                }`}
              >
                {mon}
              </button>
            );
          })}
        </div>
      </div>

      {/* Grade */}
      <div className="space-y-1.5">
        <label
          htmlFor="select-lop"
          className="block text-xs font-semibold text-slate-700"
        >
          Khối lớp
        </label>
        <select
          id="select-lop"
          value={config.lop}
          onChange={(e) => handleGradeChange(e.target.value as LopHoc)}
          className="control-input w-full px-3 py-2 text-sm font-medium"
        >
          {DANH_SACH_LOP.map((lop) => (
            <option key={lop} value={lop}>
              {lop}
            </option>
          ))}
        </select>
      </div>

      {/* Topic */}
      {showPhysicsCatalog ? (
        <PhysicsCatalogSelector
          mon={config.mon}
          lop={config.lop}
          selectedLessonIds={config.selectedLessonIds || []}
          customTopic={config.chuDe}
          onChangeSelectedLessons={(ids) =>
            onChange({ ...config, selectedLessonIds: ids })
          }
          onChangeCustomTopic={(val) => onChange({ ...config, chuDe: val })}
        />
      ) : (
        <div className="space-y-2">
          <label
            htmlFor="input-chu-de"
            className="block text-xs font-semibold text-slate-700"
          >
            Chủ đề kiến thức
          </label>
          <input
            id="input-chu-de"
            type="text"
            value={config.chuDe}
            onChange={(e) => onChange({ ...config, chuDe: e.target.value })}
            placeholder="Nhập chủ đề (vd: Phương trình bậc hai)"
            className="control-input w-full px-3 py-2 text-sm placeholder:text-slate-400"
          />
          {goiYChuDe.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {goiYChuDe.map((topic) => {
                const isSelected = config.chuDe.trim() === topic;
                return (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => onChange({ ...config, chuDe: topic })}
                    className={`rounded-lg border px-2.5 py-1 text-xs transition-all duration-150 text-left cursor-pointer ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50 text-blue-800 font-semibold shadow-2xs'
                        : 'border-slate-200 bg-slate-50/80 text-slate-700 hover:border-blue-300 hover:bg-blue-50/40 hover:text-slate-900'
                    }`}
                  >
                    {topic}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
      </CollapsibleSection>

      {/* Question Counts by 4 types */}
      <CollapsibleSection
        title="Số câu theo 4 dạng"
        summary={`Tổng: ${totalCount} câu`}
        defaultOpen
        testId="config-section-counts"
      >
        <div className="space-y-1.5 rounded-xl bg-slate-50/90 p-2">
          {DANH_SACH_DANG_CAU_HO.map((dang) => {
            const count = config.soCauTheoDang[dang] || 0;
            return (
              <div
                key={dang}
                className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-2 border border-slate-200/70"
              >
                <label
                  htmlFor={`count-${dang}`}
                  className="text-xs sm:text-sm font-medium text-slate-800 whitespace-nowrap"
                >
                  {NHAN_DANG_CAU_HO[dang]}
                </label>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label={`Giảm số câu ${NHAN_DANG_CAU_HO[dang]}`}
                    onClick={() => updateCount(dang, -1)}
                    className="flex h-11 w-11 sm:h-7 sm:w-7 items-center justify-center rounded-lg border border-line bg-slate-50 text-ink-2 hover:border-brand hover:bg-brand-soft hover:text-brand transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <input
                    id={`count-${dang}`}
                    type="number"
                    min={0}
                    max={15}
                    value={count}
                    onChange={(e) =>
                      updateCount(dang, Number(e.target.value) || 0, true)
                    }
                    className="w-10 sm:w-9 rounded-lg border border-line-strong bg-white py-1 text-center text-sm font-mono font-semibold tabular-nums text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  />
                  <button
                    type="button"
                    aria-label={`Tăng số câu ${NHAN_DANG_CAU_HO[dang]}`}
                    onClick={() => updateCount(dang, 1)}
                    className="flex h-11 w-11 sm:h-7 sm:w-7 items-center justify-center rounded-lg border border-line bg-slate-50 text-ink-2 hover:border-brand hover:bg-brand-soft hover:text-brand transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </CollapsibleSection>

      {/* Difficulty Levels */}
      <CollapsibleSection
        title="Mức độ & hình vẽ"
        summary={`${config.mucDoDuocChon.length}/4 mức`}
        defaultOpen
        testId="config-section-levels"
      >
        <div className="grid grid-cols-2 gap-2">
          {DANH_SACH_MUC_DO.map((mucDo) => {
            const checked = config.mucDoDuocChon.includes(mucDo);
            return (
              <label
                key={mucDo}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer transition-all duration-150 ${
                  checked
                    ? 'border-blue-600 bg-blue-50/90 text-blue-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleMucDo(mucDo)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                />
                <span>{mucDo}</span>
              </label>
            );
          })}
        </div>

      {/* Auto-attach diagram */}
      <label className="flex items-start gap-2.5 pt-2.5 border-t border-slate-100 cursor-pointer">
        <input
          type="checkbox"
          checked={config.tuDongGanHinh}
          onChange={(e) =>
            onChange({ ...config, tuDongGanHinh: e.target.checked })
          }
          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
        />
        <span className="text-xs leading-relaxed text-slate-700">
          Tự động gắn hình minh họa phù hợp từ <strong className="text-slate-900">Kho mẫu hình</strong> (kèm thông số và mã TikZ)
        </span>
      </label>
      </CollapsibleSection>
    </aside>
  );
}
