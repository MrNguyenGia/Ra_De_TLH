import { Loader2, Minus, Plus, Sparkles } from 'lucide-react';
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

interface ConfigPanelProps {
  config: CauHinhTaoDe;
  isGenerating: boolean;
  onChange: (next: CauHinhTaoDe) => void;
  onGenerate: () => void;
}

const SUBJECT_ACTIVE_CLASS: Record<MonHoc, string> = {
  Toán: 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-600/25',
  'Vật lí': 'bg-gradient-to-r from-cyan-600 to-teal-600 text-white shadow-sm shadow-teal-600/25',
  'Hóa học': 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm shadow-emerald-600/25',
};

export function ConfigPanel({
  config,
  isGenerating,
  onChange,
  onGenerate,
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
    <aside className="surface-card p-5 space-y-4">
      <div className="pb-3 border-b border-slate-100">
        <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900">
          Cấu hình bộ câu hỏi
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Chọn môn, lớp, chủ đề và số lượng câu theo cấu trúc 4 dạng.
        </p>
      </div>

      {/* Subject */}
      <div className="space-y-1.5">
        <span className="block text-xs font-semibold text-slate-700">
          Môn học
        </span>
        <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100/90 p-1">
          {DANH_SACH_MON.map((mon) => {
            const active = config.mon === mon;
            return (
              <button
                key={mon}
                type="button"
                onClick={() => handleSubjectChange(mon)}
                className={`rounded-lg px-3 py-2 text-xs font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? SUBJECT_ACTIVE_CLASS[mon]
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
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

      {/* Question Counts by 4 types */}
      <div className="space-y-2.5 pt-3 border-t border-slate-100">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-700">
            Số câu theo 4 dạng
          </span>
          <span className="text-xs font-bold text-blue-700 tabular-nums">
            Tổng: {totalCount} câu
          </span>
        </div>

        <div className="space-y-1.5 rounded-xl bg-slate-50/90 p-2">
          {DANH_SACH_DANG_CAU_HO.map((dang) => {
            const count = config.soCauTheoDang[dang] || 0;
            return (
              <div
                key={dang}
                className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 border border-slate-200/70"
              >
                <label
                  htmlFor={`count-${dang}`}
                  className="text-sm font-medium text-slate-800"
                >
                  {NHAN_DANG_CAU_HO[dang]}
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={`Giảm số câu ${NHAN_DANG_CAU_HO[dang]}`}
                    onClick={() => updateCount(dang, -1)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700 transition-colors cursor-pointer"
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
                    className="w-11 rounded-lg border border-slate-200 bg-white py-1 text-center text-sm font-mono font-semibold tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={`Tăng số câu ${NHAN_DANG_CAU_HO[dang]}`}
                    onClick={() => updateCount(dang, 1)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Difficulty Levels */}
      <div className="space-y-2 pt-3 border-t border-slate-100">
        <span className="block text-xs font-semibold text-slate-700">
          Mức độ nhận thức
        </span>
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
      </div>

      {/* Auto-attach diagram */}
      <label className="flex items-start gap-2.5 pt-3 border-t border-slate-100 cursor-pointer">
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

      {/* Primary Generate CTA */}
      <button
        type="button"
        disabled={isGenerating}
        onClick={onGenerate}
        className="btn-primary w-full px-4 py-3 text-sm cursor-pointer"
      >
        {isGenerating ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            Đang tạo {totalCount} câu hỏi...
          </>
        ) : (
          <>
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            Tạo câu hỏi bằng Gemini
          </>
        )}
      </button>
    </aside>
  );
}
