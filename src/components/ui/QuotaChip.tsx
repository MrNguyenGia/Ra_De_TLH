import { useEffect, useState } from 'react';
import { Gauge } from 'lucide-react';
import type { GeminiQueueStatus } from '../../utils/geminiQueue.ts';

export interface QuotaChipProps {
  onStatusChange?: (status: GeminiQueueStatus | null) => void;
  tone?: 'light' | 'dark';
}

export function QuotaChip({ onStatusChange, tone = 'light' }: QuotaChipProps) {
  const [status, setStatus] = useState<GeminiQueueStatus | null>(null);
  const [countdownSec, setCountdownSec] = useState(0);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setInterval> | null = null;

    const fetchStatus = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const res = await fetch('/api/queue-status', { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as GeminiQueueStatus;
        if (!active || !data || typeof data.maxPerMinute !== 'number') return;
        setStatus(data);
        setCountdownSec(Math.ceil((data.choDuKienMs ?? 0) / 1000));
        onStatusChange?.(data);
      } catch {
        // silent fail when offline
      }
    };

    const startPolling = () => {
      if (timer) clearInterval(timer);
      timer = setInterval(() => {
        void fetchStatus();
      }, 5_000);
    };

    const handleVisibility = () => {
      if (!document.hidden) {
        void fetchStatus();
        startPolling();
      } else if (timer) {
        clearInterval(timer);
        timer = null;
      }
    };

    void fetchStatus();
    startPolling();
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      active = false;
      if (timer) clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [onStatusChange]);

  useEffect(() => {
    if (countdownSec <= 0) return;
    const t = setInterval(() => {
      setCountdownSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1_000);
    return () => clearInterval(t);
  }, [countdownSec > 0]);

  if (!status) return null;

  const conLai = Math.max(0, status.maxPerMinute - status.dungTrongPhutNay);
  const chipClass =
    tone === 'dark'
      ? status.dayExhausted || conLai === 0
        ? 'border-rose-400/40 bg-rose-500/20 text-rose-100'
        : conLai === 1
          ? 'border-amber-400/40 bg-amber-500/20 text-amber-100'
          : 'border-emerald-400/35 bg-emerald-500/15 text-emerald-100'
      : status.dayExhausted || conLai === 0
        ? 'chip-bad'
        : conLai === 1
          ? 'chip-warn'
          : 'chip-ok';

  const label = status.dayExhausted
    ? 'Gemini: hết lượt ngày'
    : conLai === 0 && countdownSec > 0
      ? `Gemini: ${status.dungTrongPhutNay}/${status.maxPerMinute} · chờ ${countdownSec}s`
      : `Gemini: ${status.dungTrongPhutNay}/${status.maxPerMinute} lượt phút này`;

  return (
    <span
      className={`chip ${chipClass} shrink-0 whitespace-nowrap tabular-nums`}
      data-testid={tone === 'dark' ? 'gemini-quota-chip-sidebar' : 'gemini-quota-chip'}
      title={
        status.dangChay > 0 || status.dangCho > 0
          ? `Đang chạy: ${status.dangChay}, đang chờ: ${status.dangCho}`
          : 'Số lượt gọi Gemini đã dùng trong 60 giây gần nhất (chỉ đọc, không tốn lượt)'
      }
    >
      <Gauge className="w-3.5 h-3.5" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
