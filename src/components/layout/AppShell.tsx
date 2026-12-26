import { Menu } from 'lucide-react';
import type { ReactNode } from 'react';

export interface AppShellProps {
  /** Thanh bên (thành phần <Sidebar />). */
  thanhBen: ReactNode;
  /** Đường dẫn nhỏ trên thanh trên, ví dụ "Soạn đề / Soạn câu hỏi". */
  duongDan: ReactNode;
  /** Các chip bên phải thanh trên. */
  trangThai?: ReactNode;
  onMoMenu: () => void;
  children: ReactNode;
}

/** Khung trang: thanh bên trái cố định, bên phải là thanh trên dính + vùng nội dung ở giữa. */
export function AppShell({ thanhBen, duongDan, trangThai, onMoMenu, children }: AppShellProps) {
  return (
    <div className="flex min-h-screen text-ink lg:items-start">
      {thanhBen}
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-white/90 px-3 backdrop-blur sm:px-6">
          <button
            type="button"
            onClick={onMoMenu}
            className="btn-ghost h-10 w-10 shrink-0 lg:hidden"
            aria-label="Mở menu"
          >
            <Menu className="h-5 w-5" aria-hidden />
          </button>
          <div className="min-w-0 flex-1 truncate text-sm font-semibold text-ink-2">{duongDan}</div>
          <div className="flex shrink-0 items-center gap-2">{trangThai}</div>
        </header>
        <main className="mx-auto w-full max-w-[1200px] flex-1 px-3 py-5 sm:px-6 sm:py-6">{children}</main>
        <footer className="border-t border-line bg-white/70 px-3 py-3 text-xs text-ink-3 sm:px-6">
          Ra đề Toán - Lí - Hóa · Công thức KaTeX và mhchem · Xuất Overleaf và ZIP
        </footer>
      </div>
    </div>
  );
}
