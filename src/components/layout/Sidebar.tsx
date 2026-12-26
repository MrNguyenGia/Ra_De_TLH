import { useEffect, useId, useMemo, useState, type ComponentType } from 'react';
import { ChevronDown } from 'lucide-react';
import {
  batTatNhom,
  docTrangThaiNhom,
  ghiTrangThaiNhom,
  moNhomChuaMuc,
  type TrangThaiNhom,
} from './sidebarState.ts';

type Bieutuong = ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;

export interface MucSidebar {
  id: string;
  nhan: string;
  Icon: Bieutuong;
  onChon?: () => void;
  /** Mục đang là trang hiện tại (đổi màu nền, aria-current). */
  dangChon?: boolean;
  voHieu?: boolean;
  /** Lý do vô hiệu, hiện khi rê chuột. */
  tieuDe?: string;
  nguyHiem?: boolean;
  testId?: string;
  /** Nếu có: mục là ô tích chọn thay vì nút. */
  hopTich?: { bat: boolean; doi: (v: boolean) => void };
  /** Chip nhỏ bên phải (ví dụ số câu). */
  huyHieu?: string | number;
}

export interface NhomSidebar {
  id: string;
  nhan: string;
  Icon: Bieutuong;
  muc: MucSidebar[];
  moMacDinh?: boolean;
}

export interface SidebarProps {
  nhom: NhomSidebar[];
  /** Đang mở (chỉ có ý nghĩa trên điện thoại, nơi thanh bên là ngăn kéo). */
  dangMo: boolean;
  onDong: () => void;
  tieuDeApp: ReactNodeLike;
  chanTrang?: ReactNodeLike;
}
type ReactNodeLike = React.ReactNode;

function MucNut({ m, onSau }: { m: MucSidebar; onSau: () => void }) {
  if (m.hopTich) {
    const { bat, doi } = m.hopTich;
    return (
      <label className="nav-item cursor-pointer select-none">
        <input
          type="checkbox"
          data-testid={m.testId}
          checked={bat}
          onChange={(e) => doi(e.target.checked)}
          className="h-4 w-4 shrink-0 rounded border-nav-mute bg-transparent text-brand focus:ring-2 focus:ring-blue-300"
        />
        <span className="min-w-0 flex-1">{m.nhan}</span>
      </label>
    );
  }
  const { Icon } = m;
  return (
    <button
      type="button"
      data-testid={m.testId}
      disabled={m.voHieu}
      title={m.tieuDe}
      aria-current={m.dangChon ? 'page' : undefined}
      onClick={() => {
        m.onChon?.();
        onSau();
      }}
      className={`nav-item ${m.nguyHiem ? 'nav-item-danger' : ''}`}
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1 truncate">{m.nhan}</span>
      {m.huyHieu !== undefined ? (
        <span className="rounded-full bg-white/15 px-2 py-0.5 text-xs font-semibold tabular-nums text-white">{m.huyHieu}</span>
      ) : null}
    </button>
  );
}

function NhomMuc({
  n,
  mo,
  onBatTat,
  onSau,
}: {
  n: NhomSidebar;
  mo: boolean;
  onBatTat: () => void;
  onSau: () => void;
}) {
  const id = useId();
  const { Icon } = n;
  return (
    <div className="px-2">
      <button type="button" className="nav-group-btn" aria-expanded={mo} aria-controls={id} onClick={onBatTat}>
        <Icon className="h-4 w-4 shrink-0" aria-hidden />
        <span className="flex-1">{n.nhan}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 transition-transform duration-200 ${mo ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {mo ? (
        <ul id={id} className="mb-1 ml-3 space-y-0.5 border-l border-white/15 pl-2">
          {n.muc.map((m) => (
            <li key={m.id}>
              <MucNut m={m} onSau={onSau} />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** Thanh bên trái: nhóm xổ xuống, nhớ trạng thái; trên điện thoại là ngăn kéo có nền mờ. */
export function Sidebar({ nhom, dangMo, onDong, tieuDeApp, chanTrang }: SidebarProps) {
  const macDinh = useMemo(() => Object.fromEntries(nhom.map((n) => [n.id, n.moMacDinh ?? true])), [nhom]);
  const [tt, setTt] = useState<TrangThaiNhom>(() =>
    typeof window === 'undefined' ? macDinh : docTrangThaiNhom(macDinh, window.localStorage),
  );
  const hienThi = useMemo(() => ({ ...macDinh, ...tt }), [macDinh, tt]);

  // Khi chuyển sang một trang, mở nhóm chứa trang đó. Sau đó người dùng vẫn đóng lại được.
  const trangDangChon = nhom.flatMap((n) => n.muc.filter((m) => m.dangChon).map((m) => m.id)).join('|');
  useEffect(() => {
    setTt((cu) => moNhomChuaMuc({ ...macDinh, ...cu }, nhom));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trangDangChon]);

  useEffect(() => {
    if (typeof window !== 'undefined') ghiTrangThaiNhom(tt, window.localStorage);
  }, [tt]);

  useEffect(() => {
    if (!dangMo) return;
    const dongBangEsc = (e: KeyboardEvent) => e.key === 'Escape' && onDong();
    document.addEventListener('keydown', dongBangEsc);
    return () => document.removeEventListener('keydown', dongBangEsc);
  }, [dangMo, onDong]);

  return (
    <>
      {dangMo ? (
        <div className="fixed inset-0 z-40 bg-slate-900/50 lg:hidden" onClick={onDong} aria-hidden />
      ) : null}
      <aside className="app-sidebar" data-open={dangMo} aria-label="Menu chính">
        <div className="flex h-16 shrink-0 items-center gap-3 border-b border-white/10 px-4">{tieuDeApp}</div>
        <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto py-3" aria-label="Điều hướng và thao tác">
          {nhom.map((n) => (
            <NhomMuc
              key={n.id}
              n={n}
              mo={!!hienThi[n.id]}
              onBatTat={() => setTt((cu) => batTatNhom({ ...macDinh, ...cu }, n.id))}
              onSau={onDong}
            />
          ))}
        </nav>
        {chanTrang ? <div className="shrink-0 border-t border-white/10 p-3">{chanTrang}</div> : null}
      </aside>
    </>
  );
}
