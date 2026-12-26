import type { ComponentType } from 'react';

export interface TheBatDauProps {
  id: string;
  tieuDe: string;
  moTa: string;
  thoiGian: string;
  Icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  onChon: () => void;
}

/** Thẻ lối vào ở màn hình trống: thay cho hình minh họa trang trí, mỗi thẻ là một việc làm được ngay. */
export function TheBatDau({ tieuDe, moTa, thoiGian, Icon, onChon }: TheBatDauProps) {
  return (
    <button
      type="button"
      onClick={onChon}
      className="surface-card group flex w-full items-start gap-3 p-4 text-left transition-colors hover:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-bold text-ink">{tieuDe}</span>
        <span className="mt-0.5 block text-sm text-ink-2">{moTa}</span>
        <span className="chip chip-neutral mt-2">{thoiGian}</span>
      </span>
    </button>
  );
}

export function LuoiBatDau({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-3 sm:grid-cols-3">{children}</div>;
}
