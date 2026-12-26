import { useEffect, useId, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

export interface MucMenu {
  id: string;
  nhan: string;
  moTa?: string;
  Icon?: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  onChon: () => void;
  nguyHiem?: boolean;
  voHieu?: boolean;
}

export interface MenuXuatProps {
  nhan: ReactNode;
  muc: MucMenu[];
  /** Căn mép phải của menu (mặc định true vì menu thường nằm sát lề phải). */
  canPhai?: boolean;
  className?: string;
}

/** Menu thả xuống có thao tác bàn phím: Esc đóng, ↑↓ di chuyển, nhấp ra ngoài đóng. */
export function MenuXuat({ nhan, muc, canPhai = true, className = 'btn-secondary h-10 px-3 text-sm' }: MenuXuatProps) {
  const [mo, setMo] = useState(false);
  const goc = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!mo) return;
    const dongKhiClickNgoai = (e: MouseEvent | TouchEvent) => {
      if (goc.current && !goc.current.contains(e.target as Node)) setMo(false);
    };
    document.addEventListener('mousedown', dongKhiClickNgoai);
    document.addEventListener('touchstart', dongKhiClickNgoai);
    return () => {
      document.removeEventListener('mousedown', dongKhiClickNgoai);
      document.removeEventListener('touchstart', dongKhiClickNgoai);
    };
  }, [mo]);

  const diChuyen = (huong: 1 | -1) => {
    const ds = Array.from(goc.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? []);
    if (!ds.length) return;
    const i = ds.indexOf(document.activeElement as HTMLButtonElement);
    ds[(i + huong + ds.length) % ds.length].focus();
  };

  return (
    <div
      ref={goc}
      className="relative inline-block"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          setMo(false);
          (goc.current?.querySelector('button[aria-haspopup]') as HTMLButtonElement | null)?.focus();
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          diChuyen(1);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          diChuyen(-1);
        }
      }}
    >
      <button
        type="button"
        className={className}
        aria-haspopup="menu"
        aria-expanded={mo}
        aria-controls={id}
        onClick={() => setMo((v) => !v)}
      >
        {nhan}
        <ChevronDown className="h-4 w-4" aria-hidden />
      </button>
      {mo ? (
        <div
          id={id}
          role="menu"
          className={`absolute z-40 mt-1 w-64 rounded-xl border border-line bg-white p-1 shadow-lg ${canPhai ? 'right-0' : 'left-0'}`}
        >
          {muc.map(({ id: mid, nhan: n, moTa, Icon, onChon, nguyHiem, voHieu }) => (
            <button
              key={mid}
              type="button"
              role="menuitem"
              disabled={voHieu}
              onClick={() => {
                setMo(false);
                onChon();
              }}
              className={`flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${
                nguyHiem ? 'text-bad-ink' : 'text-ink'
              }`}
            >
              {Icon ? <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> : null}
              <span className="min-w-0">
                <span className="block font-semibold">{n}</span>
                {moTa ? <span className="block text-xs text-ink-3">{moTa}</span> : null}
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
