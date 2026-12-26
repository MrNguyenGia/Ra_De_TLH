import { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

export interface CollapsibleSectionProps {
  title: string;
  summary?: string;
  defaultOpen?: boolean;
  tone?: 'light' | 'sidebar' | 'sidebar-sub';
  testId?: string;
  children: ReactNode;
}

export function CollapsibleSection({
  title,
  summary,
  defaultOpen = true,
  tone = 'light',
  testId,
  children,
}: CollapsibleSectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  if (tone === 'sidebar') {
    return (
      <div className="space-y-1">
        <button
          type="button"
          data-testid={testId}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="sidebar-accordion-trigger"
        >
          <span className="truncate">{title}</span>
          <span className="flex items-center gap-1.5 shrink-0">
            {summary && (
              <span className="text-[11px] font-normal text-slate-400 tabular-nums">
                {summary}
              </span>
            )}
            <ChevronDown
              className={`h-4 w-4 text-slate-400 transition-transform duration-150 ${
                open ? 'rotate-0' : '-rotate-90'
              }`}
              aria-hidden="true"
            />
          </span>
        </button>
        {open && <div className="space-y-1 pt-0.5">{children}</div>}
      </div>
    );
  }

  if (tone === 'sidebar-sub') {
    return (
      <div className="rounded-lg bg-white/[0.04] border border-white/10">
        <button
          type="button"
          data-testid={testId}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-200 transition-colors duration-150 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 cursor-pointer"
        >
          <span className="truncate">{title}</span>
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-150 ${
              open ? 'rotate-0' : '-rotate-90'
            }`}
            aria-hidden="true"
          />
        </button>
        {open && <div className="space-y-0.5 px-1.5 pb-1.5">{children}</div>}
      </div>
    );
  }

  return (
    <div className="border-t border-slate-100 first:border-t-0 first:pt-0 pt-3">
      <button
        type="button"
        data-testid={testId}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 rounded-lg py-1 text-left transition-colors duration-150 hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand cursor-pointer"
      >
        <span className="text-xs font-bold text-ink truncate">{title}</span>
        <span className="flex items-center gap-2 shrink-0">
          {summary && (
            <span className="text-xs font-semibold text-brand tabular-nums">
              {summary}
            </span>
          )}
          <ChevronDown
            className={`h-4 w-4 text-ink-3 transition-transform duration-150 ${
              open ? 'rotate-0' : '-rotate-90'
            }`}
            aria-hidden="true"
          />
        </span>
      </button>
      {open && <div className="mt-2.5 space-y-3">{children}</div>}
    </div>
  );
}
