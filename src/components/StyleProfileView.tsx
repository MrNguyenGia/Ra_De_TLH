import { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  GOI_Y_LUAT_PHONG_CACH,
  lamSachVanBanPrompt,
  nhapHoSoPhongCachJson,
  STYLE_MAX_RULE_LEN,
  STYLE_MAX_RULES,
  STYLE_MAX_SAMPLES,
  xuatHoSoPhongCachJson,
  type HoSoPhongCach,
} from '../utils/styleProfile.ts';
import { NHAN_DANG_CAU_HO } from '../utils/questionSchema.ts';
import { MathText } from './MathText.tsx';

export interface StyleProfileViewProps {
  profile: HoSoPhongCach;
  onChange: (next: HoSoPhongCach) => void;
}

export function StyleProfileView({ profile, onChange }: StyleProfileViewProps) {
  const [newRule, setNewRule] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const addRule = (text: string) => {
    setErrorMsg(null);
    setStatusMsg(null);
    const cleaned = lamSachVanBanPrompt(text).slice(0, STYLE_MAX_RULE_LEN);
    if (!cleaned) return;
    if (profile.luat.length >= STYLE_MAX_RULES) {
      setErrorMsg(`Tối đa ${STYLE_MAX_RULES} luật phong cách.`);
      return;
    }
    if (profile.luat.some((r) => r.noiDung.toLowerCase() === cleaned.toLowerCase())) {
      setStatusMsg('Luật này đã có trong hồ sơ.');
      return;
    }
    onChange({
      ...profile,
      luat: [
        ...profile.luat,
        { id: `rule_${Date.now()}`, noiDung: cleaned, bat: true },
      ],
    });
    setNewRule('');
  };

  const toggleRule = (id: string) => {
    onChange({
      ...profile,
      luat: profile.luat.map((r) => (r.id === id ? { ...r, bat: !r.bat } : r)),
    });
  };

  const removeRule = (id: string) => {
    onChange({
      ...profile,
      luat: profile.luat.filter((r) => r.id !== id),
    });
  };

  const removeSample = (id: string) => {
    onChange({
      ...profile,
      cauMau: profile.cauMau.filter((m) => m.id !== id),
    });
  };

  const handleExport = () => {
    const json = xuatHoSoPhongCachJson(profile);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ho-so-phong-cach-to.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setErrorMsg(null);
    setStatusMsg('Đã xuất tệp hồ sơ phong cách (.json).');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);

    if (file.size > 200 * 1024) {
      setErrorMsg('Kích thước tệp vượt quá 200 KB. Hồ sơ hiện tại được giữ nguyên.');
      return;
    }

    try {
      const text = await file.text();
      const res = nhapHoSoPhongCachJson(text);
      if (!res.ok || !res.hoSo) {
        setErrorMsg(`${res.loi || 'Tệp JSON không hợp lệ.'} Hồ sơ hiện tại được giữ nguyên.`);
        return;
      }
      onChange(res.hoSo);
      setStatusMsg(
        `Đã nhập ${res.hoSo.luat.length} luật và ${res.hoSo.cauMau.length} câu mẫu.`,
      );
    } catch {
      setErrorMsg('Không đọc được tệp. Hồ sơ hiện tại được giữ nguyên.');
    }
  };

  return (
    <div className="space-y-5" data-testid="style-profile-view">
      <section className="surface-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
              Hồ sơ phong cách của tổ / trường
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-600">
              Lưu các quy tắc và câu mẫu đã duyệt ngay trên trình duyệt để AI soạn đề đúng giọng văn của tổ (tối đa 2.500 ký tự kèm mỗi lượt tạo đề).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => void handleImportFile(e)}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              data-testid="style-import-btn"
              className="btn-secondary px-3.5 py-2 text-xs"
            >
              <Upload className="w-4 h-4" aria-hidden="true" />
              Nhập hồ sơ (.json)
            </button>
            <button
              type="button"
              onClick={handleExport}
              data-testid="style-export-btn"
              className="btn-primary px-3.5 py-2 text-xs"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              Xuất hồ sơ (.json)
            </button>
          </div>
        </div>

        {errorMsg && (
          <div role="alert" className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}
        {statusMsg && (
          <div role="status" className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" aria-hidden="true" />
            <span>{statusMsg}</span>
          </div>
        )}

        {/* Luật phong cách */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">
              Quy tắc soạn đề ({profile.luat.length}/{STYLE_MAX_RULES})
            </h2>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              addRule(newRule);
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <input
              type="text"
              value={newRule}
              maxLength={STYLE_MAX_RULE_LEN}
              onChange={(e) => setNewRule(e.target.value)}
              placeholder="Ví dụ: Dùng g = 10 m/s², lời giải ngắn gọn tối đa 5 dòng..."
              className="control-input flex-1 px-3 py-2 text-sm"
            />
            <button type="submit" className="btn-secondary px-4 py-2 text-xs shrink-0">
              <Plus className="w-4 h-4" aria-hidden="true" />
              Thêm luật
            </button>
          </form>

          <div className="space-y-1.5">
            <p className="text-xs font-medium text-slate-500">Gợi ý nhanh:</p>
            <div className="flex flex-wrap gap-1.5">
              {GOI_Y_LUAT_PHONG_CACH.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => addRule(s)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 hover:border-blue-300 hover:bg-blue-50 cursor-pointer"
                >
                  <Sparkles className="w-3 h-3 inline mr-1 text-blue-600" aria-hidden="true" />
                  {s}
                </button>
              ))}
            </div>
          </div>

          {profile.luat.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-3 py-4 text-xs text-slate-500 text-center">
              Chưa có luật nào. Bấm một gợi ý ở trên hoặc tự nhập quy tắc của tổ.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
              {profile.luat.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                  <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-0">
                    <input
                      type="checkbox"
                      checked={r.bat}
                      onChange={() => toggleRule(r.id)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600"
                    />
                    <span className={`text-sm ${r.bat ? 'text-slate-900' : 'text-slate-400 line-through'}`}>
                      {r.noiDung}
                    </span>
                  </label>
                  <button
                    type="button"
                    aria-label={`Xóa luật ${r.noiDung}`}
                    onClick={() => removeRule(r.id)}
                    className="btn-ghost p-1.5 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Câu mẫu đã duyệt */}
        <div className="space-y-3 pt-2 border-t border-slate-100">
          <h2 className="text-sm font-bold text-slate-900">
            Câu mẫu đã duyệt ({profile.cauMau.length}/{STYLE_MAX_SAMPLES})
          </h2>
          {profile.cauMau.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-3 py-4 text-xs text-slate-500 text-center">
              Ở mỗi câu hỏi trong mục Soạn câu hỏi, bấm &ldquo;Dùng làm mẫu phong cách&rdquo; để thêm vào đây.
            </p>
          ) : (
            <div className="space-y-2">
              {profile.cauMau.map((m, idx) => (
                <div
                  key={m.id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="chip chip-neutral">Mẫu {idx + 1}</span>
                      <span className="chip chip-neutral">{m.mon}</span>
                      <span className="chip chip-neutral">{NHAN_DANG_CAU_HO[m.dang]}</span>
                    </div>
                    <div className="text-xs sm:text-sm text-slate-800 line-clamp-2">
                      <MathText text={m.noiDung} />
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Xóa câu mẫu ${idx + 1}`}
                    onClick={() => removeSample(m.id)}
                    className="btn-ghost p-1.5 text-slate-400 hover:text-rose-600 shrink-0"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
