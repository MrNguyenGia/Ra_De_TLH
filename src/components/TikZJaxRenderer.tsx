import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import {
  FIGURE_LIBRARY_TIKZ_LIBS,
  injectFigureLibraryPreludeForTikZJax,
  trichXuatLoiTeX,
} from '../utils/tikzHelpers.ts';

interface TikZJaxRendererProps {
  tikzCode: string;
  texPackages?: string | Record<string, string>;
  tikzLibraries?: string;
  tkzTabOptions?: Record<string, unknown>;
  label?: string;
  onRenderSuccess?: () => void;
  onRenderError?: (errorMessage: string) => void;
}

const activeErrorListeners = new Set<(msg: string) => void>();
let latestCapturedWarning: { message: string; timestamp: number } | null = null;
let warnInterceptorInstalled = false;

function ensureTikZErrorInterceptor() {
  if (typeof window === 'undefined' || warnInterceptorInstalled) return;
  warnInterceptorInstalled = true;
  const origWarn = console.warn.bind(console);
  console.warn = (...args: unknown[]) => {
    origWarn(...args);
    const first = typeof args[0] === 'string' ? args[0] : '';
    if (first.includes('TikZJax rendering failed')) {
      const errObj = args[1];
      const rawMsg =
        errObj instanceof Error
          ? errObj.message
          : typeof errObj === 'string'
            ? errObj
            : JSON.stringify(errObj ?? '');
      const clean = trichXuatLoiTeX(rawMsg);
      latestCapturedWarning = { message: clean, timestamp: Date.now() };
      for (const listener of activeErrorListeners) {
        listener(clean);
      }
    }
  };
}

export function TikZJaxRenderer({
  tikzCode,
  texPackages,
  tikzLibraries,
  tkzTabOptions,
  label = 'Hình minh họa TikZ',
  onRenderSuccess,
  onRenderError,
}: TikZJaxRendererProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  const onSuccessRef = useRef(onRenderSuccess);
  const onErrorRef = useRef(onRenderError);
  onSuccessRef.current = onRenderSuccess;
  onErrorRef.current = onRenderError;

  const serializedPackages = useMemo(() => {
    if (!texPackages) return '';
    return typeof texPackages === 'string'
      ? texPackages
      : JSON.stringify(texPackages);
  }, [texPackages]);

  const serializedTkzTab = useMemo(() => {
    if (!tkzTabOptions) return '';
    return JSON.stringify(tkzTabOptions);
  }, [tkzTabOptions]);

  useEffect(() => {
    ensureTikZErrorInterceptor();
    const container = hostRef.current;
    if (!container || !tikzCode.trim()) return;

    let cancelled = false;
    let settled = false;
    let observer: MutationObserver | null = null;
    let timeoutId: number | null = null;
    let capturedErrorForThisRun = '';

    const warnListener = (msg: string) => {
      if (!cancelled) {
        capturedErrorForThisRun = msg;
      }
    };
    activeErrorListeners.add(warnListener);

    setStatus('loading');
    container.innerHTML = '';

    const reportSuccess = () => {
      if (cancelled || settled) return;
      settled = true;
      setStatus('ready');
      onSuccessRef.current?.();
    };

    const reportError = (fallbackMsg?: string) => {
      if (cancelled || settled) return;
      settled = true;
      setStatus('error');
      const recentWarning =
        latestCapturedWarning && Date.now() - latestCapturedWarning.timestamp < 10000
          ? latestCapturedWarning.message
          : '';
      const msg =
        capturedErrorForThisRun ||
        fallbackMsg ||
        recentWarning ||
        'Không thể biên dịch mã TikZ bằng TikZJax.';
      onErrorRef.current?.(msg);
    };

    const debounceId = window.setTimeout(() => {
      if (cancelled || !hostRef.current) return;

      const script = document.createElement('script');
      script.type = 'text/tikz';
      if (serializedPackages) {
        script.dataset.texPackages = serializedPackages;
      }
      const preparedTikzCode = injectFigureLibraryPreludeForTikZJax(tikzCode);
      const autoLibs = new Set<string>();
      if (tikzLibraries) {
        for (const lib of tikzLibraries.split(/[,\s]+/)) {
          if (lib.trim()) autoLibs.add(lib.trim());
        }
      }
      if (/\\begin\{tikzpicture\}/.test(preparedTikzCode)) {
        for (const lib of FIGURE_LIBRARY_TIKZ_LIBS) {
          if (lib.trim()) autoLibs.add(lib.trim());
        }
      }
      if (/Stealth|Latex\b|arrows\.meta/.test(preparedTikzCode)) autoLibs.add('arrows.meta');
      if (/\$\([^)]+\)!/.test(preparedTikzCode)) autoLibs.add('calc');
      if (/pattern\s*=|grd/.test(preparedTikzCode)) autoLibs.add('patterns');
      if (/decorate|decoration=|coil/.test(preparedTikzCode)) autoLibs.add('decorations.pathmorphing');
      if (/markings|postaction/.test(preparedTikzCode)) autoLibs.add('decorations.markings');
      if (autoLibs.size > 0) {
        script.dataset.tikzLibraries = Array.from(autoLibs).join(',');
      }
      if (serializedTkzTab) {
        script.dataset.tkzTab = serializedTkzTab;
      }
      script.dataset.showConsole = 'false';
      script.textContent = preparedTikzCode;

      const evaluateDom = () => {
        if (cancelled || !hostRef.current) return;
        const errorNode = hostRef.current.querySelector('.tikzjax-error');
        const brokenNode = hostRef.current.querySelector(
          '.tikzjax-broken-wrapper, .tikzjax-broken-image',
        );
        if (errorNode || brokenNode) {
          const domErrText = errorNode?.textContent?.trim();
          reportError(domErrText ? trichXuatLoiTeX(domErrText) : undefined);
          return;
        }
        const renderedSvg = hostRef.current.querySelector(
          'svg:not(.tikzjax-loader):not(.tikzjax-broken-image)',
        );
        if (renderedSvg) {
          reportSuccess();
        }
      };

      observer = new MutationObserver(() => {
        evaluateDom();
      });
      observer.observe(container, { childList: true, subtree: true });

      container.appendChild(script);

      timeoutId = window.setTimeout(() => {
        if (!cancelled && !settled) {
          evaluateDom();
          if (!settled) {
            reportError(
              'TikZJax render timeout sau 32 giây (có thể do lỗi cú pháp hoặc vòng lặp trong mã TikZ).',
            );
          }
        }
      }, 32000);
    }, 150);

    return () => {
      cancelled = true;
      activeErrorListeners.delete(warnListener);
      window.clearTimeout(debounceId);
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      if (observer) observer.disconnect();
      if (container) {
        container.innerHTML = '';
      }
    };
  }, [tikzCode, serializedPackages, tikzLibraries, serializedTkzTab]);

  return (
    <div
      className="w-full flex flex-col items-center justify-center min-h-[140px]"
      aria-label={label}
      data-testid="tikzjax-preview"
      data-status={status}
    >
      {status === 'loading' && (
        <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
          <Loader2 className="w-4 h-4 animate-spin text-sky-700" aria-hidden="true" />
          <span>Đang biên dịch hình TikZJax...</span>
        </div>
      )}
      {status === 'error' && (
        <div className="flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 mb-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" aria-hidden="true" />
          <span>Không thể biên dịch mã TikZ bằng TikZJax. Hãy kiểm tra lại mã hoặc thông số.</span>
        </div>
      )}
      <div
        ref={hostRef}
        className="w-full overflow-x-auto flex justify-center [&_.tikzjax-wrapper]:my-1 [&_.tikzjax-wrapper]:flex [&_.tikzjax-wrapper]:justify-center [&_.tikzjax-broken-wrapper]:hidden [&_svg:not(.tikzjax-loader)]:max-w-full [&_svg:not(.tikzjax-loader)]:h-auto"
      />
    </div>
  );
}
