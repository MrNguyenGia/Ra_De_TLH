import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  Code2,
  Copy,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { hopNhatVaKiemTraThongSo } from '../data/diagramBank.ts';
import {
  CUSTOM_TIKZ_CODE,
  type HinhCauHoi,
  type MauHinh,
  type MonHoc,
  type ThongSoGiaTri,
} from '../types/exam.ts';
import { MAX_TIKZ_AUTO_FIX_ATTEMPTS } from '../utils/tikzHelpers.ts';
import { TikZJaxRenderer } from './TikZJaxRenderer.tsx';

export interface SaveToBankPayload {
  ten: string;
  mon: MonHoc;
  linhVuc: string;
  maTikZ: string;
  texPackages?: string | Record<string, string>;
  tikzLibraries?: string;
  moTa?: string;
}

interface DiagramPreviewProps {
  maMau: string;
  thongSo: ThongSoGiaTri;
  hinh?: HinhCauHoi | null;
  extraTemplates?: MauHinh[];
  monMacDinh?: MonHoc;
  macDinhMoTikZ?: boolean;
  isAutoFixing?: boolean;
  autoFixAttempt?: number;
  lastFixError?: string | null;
  isEditingByPrompt?: boolean;
  promptEditError?: string | null;
  onRenderSuccess?: () => void;
  onRenderError?: (errorMessage: string) => void;
  onEditByPrompt?: (
    instruction: string,
    currentTikz: string,
    texPackages?: string | Record<string, string>,
  ) => Promise<boolean | void>;
  onSaveToBank?: (payload: SaveToBankPayload) => void;
}

function n(v: unknown, d = 0): number {
  const num = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(num) ? num : d;
}

function s(v: unknown, d = ''): string {
  return typeof v === 'string' && v.trim() ? v.trim() : d;
}

function b(v: unknown, d = false): boolean {
  if (typeof v === 'boolean') return v;
  return d;
}

function electronShells(z: number): number[] {
  const caps = [2, 8, 8, 2];
  const out: number[] = [];
  let rem = z;
  for (const cap of caps) {
    if (rem <= 0) break;
    const take = Math.min(rem, cap);
    out.push(take);
    rem -= take;
  }
  return out;
}

function renderDiagramSvg(maMau: string, p: ThongSoGiaTri) {
  switch (maMau) {
    case 'TOAN_PARABOL': {
      const a = n(p.a, 1);
      const bCoef = n(p.b, -2);
      const c = n(p.c, -3);
      const xMin = n(p.xMin, -2);
      const xMax = n(p.xMax, 4);
      const tenHam = s(p.tenHam, `y = ${a}x² + ${bCoef}x + ${c}`);

      const xV = -bCoef / (2 * a);
      const yV = a * xV * xV + bCoef * xV + c;
      const samples: Array<{ x: number; y: number }> = [];
      const steps = 48;
      for (let i = 0; i <= steps; i++) {
        const x = xMin + ((xMax - xMin) * i) / steps;
        const y = a * x * x + bCoef * x + c;
        samples.push({ x, y });
      }
      const ys = samples.map((pt) => pt.y).concat([0, yV]);
      const yMin = Math.min(...ys) - 1;
      const yMax = Math.max(...ys) + 1;
      const pad = 28;
      const w = 320;
      const h = 210;
      const mapX = (x: number) =>
        pad + ((x - (xMin - 0.5)) / (xMax - xMin + 1)) * (w - 2 * pad);
      const mapY = (y: number) =>
        h - pad - ((y - yMin) / (yMax - yMin)) * (h - 2 * pad);

      const pathD = samples
        .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${mapX(pt.x).toFixed(1)} ${mapY(pt.y).toFixed(1)}`)
        .join(' ');
      const x0 = mapX(0);
      const y0 = mapY(0);
      const xvPx = mapX(xV);
      const yvPx = mapY(yV);

      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto max-w-[340px]" role="img" aria-label="Đồ thị Parabol">
          <rect x="0" y="0" width={w} height={h} fill="#ffffff" />
          {/* Axes */}
          <line x1={pad - 8} y1={y0} x2={w - pad + 10} y2={y0} stroke="#475569" strokeWidth="1.4" />
          <line x1={x0} y1={h - pad + 8} x2={x0} y2={pad - 10} stroke="#475569" strokeWidth="1.4" />
          <text x={w - pad + 12} y={y0 + 4} fontSize="11" fill="#334155" fontStyle="italic">x</text>
          <text x={x0 + 6} y={pad - 10} fontSize="11" fill="#334155" fontStyle="italic">y</text>
          <text x={x0 - 12} y={y0 + 13} fontSize="10" fill="#64748b">O</text>
          {/* Curve */}
          <path d={pathD} fill="none" stroke="#0284c7" strokeWidth="2.2" strokeLinecap="round" />
          {/* Vertex */}
          <circle cx={xvPx} cy={yvPx} r="3.5" fill="#dc2626" />
          <text x={xvPx + 6} y={yvPx + 12} fontSize="10" fill="#dc2626" fontWeight="600">
            I({Number(xV.toFixed(1))}; {Number(yV.toFixed(1))})
          </text>
          <text x={pad} y={16} fontSize="11" fill="#0369a1" fontWeight="600">
            {tenHam}
          </text>
        </svg>
      );
    }

    case 'TOAN_TAM_GIAC': {
      const d = s(p.tenDinh, 'ABC');
      const v1 = d[0] || 'A';
      const v2 = d[1] || 'B';
      const v3 = d[2] || 'C';
      const ab = n(p.ab, 5);
      const ac = n(p.ac, 6);
      const bc = n(p.bc, 7);
      const showH = b(p.hienDuongCao, true);

      const x1 = (ab * ab + bc * bc - ac * ac) / (2 * bc);
      const y1 = Math.sqrt(Math.max(0.01, ab * ab - x1 * x1));
      const minX = Math.min(0, x1);
      const maxX = Math.max(bc, x1);
      const spanX = maxX - minX;
      const w = 320;
      const h = 210;
      const scale = Math.min((w - 84) / spanX, (h - 70) / y1);
      const ox = (w - spanX * scale) / 2 - minX * scale;
      const oy = h - 34;

      const p1 = { x: ox + x1 * scale, y: oy - y1 * scale };
      const p2 = { x: ox, y: oy };
      const p3 = { x: ox + bc * scale, y: oy };
      const pH = { x: p1.x, y: oy };

      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto max-w-[340px]" role="img" aria-label={`Tam giác ${d}`}>
          <rect x="0" y="0" width={w} height={h} fill="#ffffff" />
          <polygon
            points={`${p1.x},${p1.y} ${p2.x},${p2.y} ${p3.x},${p3.y}`}
            fill="#f0f9ff"
            stroke="#0f172a"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {showH && (
            <>
              <line x1={p1.x} y1={p1.y} x2={pH.x} y2={pH.y} stroke="#0284c7" strokeWidth="1.4" strokeDasharray="4 3" />
              <polyline
                points={`${pH.x},${pH.y - 8} ${pH.x + 8},${pH.y - 8} ${pH.x + 8},${pH.y}`}
                fill="none"
                stroke="#0284c7"
                strokeWidth="1.2"
              />
              <text x={pH.x - 4} y={pH.y + 14} fontSize="11" fill="#0284c7" fontWeight="600">H</text>
            </>
          )}
          <text x={p1.x} y={p1.y - 8} textAnchor="middle" fontSize="12" fontWeight="700" fill="#0f172a">{v1}</text>
          <text x={p2.x - 12} y={p2.y + 12} fontSize="12" fontWeight="700" fill="#0f172a">{v2}</text>
          <text x={p3.x + 6} y={p3.y + 12} fontSize="12" fontWeight="700" fill="#0f172a">{v3}</text>
          <text x={(p1.x + p2.x) / 2 - 18} y={(p1.y + p2.y) / 2} fontSize="10" fill="#475569">{ab}</text>
          <text x={(p1.x + p3.x) / 2 + 8} y={(p1.y + p3.y) / 2} fontSize="10" fill="#475569">{ac}</text>
          <text x={(p2.x + p3.x) / 2} y={oy + 16} textAnchor="middle" fontSize="10" fill="#475569">{bc}</text>
        </svg>
      );
    }

    case 'TOAN_DUONG_TRON_TIEP_TUYEN': {
      const tam = s(p.tam, 'O');
      const r = n(p.banKinh, 2.5);
      const om = n(p.khoangCach, 5);
      const showR = b(p.hienBanKinhTiepDiem, true);

      const w = 320;
      const h = 210;
      const scale = Math.min(210 / (om + r), 75 / r);
      const cx = 42 + r * scale;
      const cy = h / 2;
      const rPx = r * scale;
      const mx = cx + om * scale;
      const cosA = r / om;
      const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
      const ax = cx + rPx * cosA;
      const ay = cy - rPx * sinA;
      const by = cy + rPx * sinA;

      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto max-w-[340px]" role="img" aria-label="Đường tròn và hai tiếp tuyến">
          <rect x="0" y="0" width={w} height={h} fill="#ffffff" />
          <circle cx={cx} cy={cy} r={rPx} fill="#f8fafc" stroke="#0f172a" strokeWidth="1.8" />
          <line x1={cx} y1={cy} x2={mx} y2={cy} stroke="#64748b" strokeWidth="1.2" strokeDasharray="4 3" />
          <line x1={mx} y1={cy} x2={ax} y2={ay} stroke="#0284c7" strokeWidth="1.8" />
          <line x1={mx} y1={cy} x2={ax} y2={by} stroke="#0284c7" strokeWidth="1.8" />
          {showR && (
            <>
              <line x1={cx} y1={cy} x2={ax} y2={ay} stroke="#334155" strokeWidth="1.2" />
              <line x1={cx} y1={cy} x2={ax} y2={by} stroke="#334155" strokeWidth="1.2" />
            </>
          )}
          <circle cx={cx} cy={cy} r="3" fill="#0f172a" />
          <circle cx={mx} cy={cy} r="3" fill="#0f172a" />
          <circle cx={ax} cy={ay} r="3" fill="#0284c7" />
          <circle cx={ax} cy={by} r="3" fill="#0284c7" />
          <text x={cx - 14} y={cy + 4} fontSize="12" fontWeight="700" fill="#0f172a">{tam}</text>
          <text x={mx + 6} y={cy + 4} fontSize="12" fontWeight="700" fill="#0f172a">M</text>
          <text x={ax - 2} y={ay - 8} fontSize="12" fontWeight="700" fill="#0369a1">A</text>
          <text x={ax - 2} y={by + 14} fontSize="12" fontWeight="700" fill="#0369a1">B</text>
          <text x={(cx + mx) / 2 - 14} y={cy - 6} fontSize="10" fill="#64748b">{om} cm</text>
        </svg>
      );
    }

    case 'TOAN_HINH_CHOP_TU_GIAC': {
      const dinh = s(p.tenDinh, 'S');
      const a = n(p.canhDay, 4);
      const chieuCao = n(p.chieuCao, 4.5);
      const showH = b(p.hienDuongCao, true);

      const w = 320;
      const h = 210;
      const dx = a * 0.42;
      const dy = a * 0.3;
      const totalW = a + dx;
      const totalH = dy + chieuCao;
      const scale = Math.min(200 / totalW, 145 / totalH);
      const ox = (w - totalW * scale) / 2;
      const oy = h - 28;

      const A = { x: ox, y: oy };
      const B = { x: ox + a * scale, y: oy };
      const C = { x: ox + (a + dx) * scale, y: oy - dy * scale };
      const D = { x: ox + dx * scale, y: oy - dy * scale };
      const O = { x: (A.x + C.x) / 2, y: (A.y + C.y) / 2 };
      const S = { x: O.x, y: O.y - chieuCao * scale };

      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto max-w-[340px]" role="img" aria-label={`Hình chóp ${dinh}.ABCD`}>
          <rect x="0" y="0" width={w} height={h} fill="#ffffff" />
          <line x1={A.x} y1={A.y} x2={D.x} y2={D.y} stroke="#64748b" strokeWidth="1.3" strokeDasharray="4 3" />
          <line x1={D.x} y1={D.y} x2={C.x} y2={C.y} stroke="#64748b" strokeWidth="1.3" strokeDasharray="4 3" />
          <line x1={A.x} y1={A.y} x2={C.x} y2={C.y} stroke="#94a3b8" strokeWidth="1" strokeDasharray="3 3" />
          <line x1={B.x} y1={B.y} x2={D.x} y2={D.y} stroke="#94a3b8" strokeWidth="1" strokeDasharray="3 3" />
          <line x1={S.x} y1={S.y} x2={D.x} y2={D.y} stroke="#64748b" strokeWidth="1.3" strokeDasharray="4 3" />
          {showH && (
            <line x1={S.x} y1={S.y} x2={O.x} y2={O.y} stroke="#0284c7" strokeWidth="1.5" strokeDasharray="4 3" />
          )}
          <polyline points={`${A.x},${A.y} ${B.x},${B.y} ${C.x},${C.y}`} fill="none" stroke="#0f172a" strokeWidth="1.8" />
          <line x1={S.x} y1={S.y} x2={A.x} y2={A.y} stroke="#0f172a" strokeWidth="1.8" />
          <line x1={S.x} y1={S.y} x2={B.x} y2={B.y} stroke="#0f172a" strokeWidth="1.8" />
          <line x1={S.x} y1={S.y} x2={C.x} y2={C.y} stroke="#0f172a" strokeWidth="1.8" />
          <text x={S.x} y={S.y - 8} textAnchor="middle" fontSize="12" fontWeight="700" fill="#0f172a">{dinh}</text>
          <text x={A.x - 12} y={A.y + 12} fontSize="11" fontWeight="600" fill="#0f172a">A</text>
          <text x={B.x + 4} y={B.y + 12} fontSize="11" fontWeight="600" fill="#0f172a">B</text>
          <text x={C.x + 6} y={C.y + 4} fontSize="11" fontWeight="600" fill="#0f172a">C</text>
          <text x={D.x - 12} y={D.y - 4} fontSize="11" fontWeight="600" fill="#64748b">D</text>
          {showH && <text x={O.x + 4} y={O.y + 12} fontSize="10" fontWeight="600" fill="#0284c7">O</text>}
        </svg>
      );
    }

    case 'LI_MACH_DIEN_NOI_TIEP': {
      const e = n(p.suatDienDong, 12);
      const r = n(p.dienTroTrong, 1);
      const r1 = n(p.r1, 3);
      const r2 = n(p.r2, 2);
      const hasA = b(p.coAmpeKe, true);

      return (
        <svg viewBox="0 0 320 190" className="w-full h-auto max-w-[340px]" role="img" aria-label="Sơ đồ mạch điện kín nối tiếp">
          <rect x="0" y="0" width="320" height="190" fill="#ffffff" />
          {/* Wire loop */}
          <polyline points="55,78 55,42 105,42" fill="none" stroke="#0f172a" strokeWidth="1.8" />
          <line x1="157" y1="42" x2="185" y2="42" stroke="#0f172a" strokeWidth="1.8" />
          <polyline points="237,42 275,42 275,148 55,148 55,96" fill="none" stroke="#0f172a" strokeWidth="1.8" />
          {/* Battery */}
          <line x1="39" y1="78" x2="71" y2="78" stroke="#0f172a" strokeWidth="2.4" />
          <line x1="46" y1="96" x2="64" y2="96" stroke="#0f172a" strokeWidth="2.4" />
          <text x="14" y="74" fontSize="10" fontWeight="600" fill="#0f172a">E={e}V</text>
          <text x="14" y="108" fontSize="10" fill="#475569">r={r}Ω</text>
          {/* R1 & R2 */}
          <rect x="105" y="30" width="52" height="24" rx="2" fill="#f8fafc" stroke="#0284c7" strokeWidth="1.8" />
          <text x="131" y="46" textAnchor="middle" fontSize="10" fontWeight="600" fill="#0369a1">R₁={r1}Ω</text>
          <rect x="185" y="30" width="52" height="24" rx="2" fill="#f8fafc" stroke="#0284c7" strokeWidth="1.8" />
          <text x="211" y="46" textAnchor="middle" fontSize="10" fontWeight="600" fill="#0369a1">R₂={r2}Ω</text>
          {/* Current arrow */}
          <line x1="65" y1="26" x2="94" y2="26" stroke="#dc2626" strokeWidth="1.6" />
          <polygon points="94,22 101,26 94,30" fill="#dc2626" />
          <text x="76" y="20" fontSize="10" fontWeight="700" fill="#dc2626">I</text>
          {/* Ammeter */}
          {hasA && (
            <g>
              <circle cx="165" cy="148" r="14" fill="#ffffff" stroke="#0f172a" strokeWidth="1.8" />
              <text x="165" y="152" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0f172a">A</text>
            </g>
          )}
        </svg>
      );
    }

    case 'LI_CON_LAC_LO_XO': {
      const k = n(p.k, 100);
      const m = n(p.m, 0.4);
      const a = n(p.bienDo, 8);
      const vertical = b(p.treoThangDung, false);

      if (vertical) {
        return (
          <svg viewBox="0 0 320 200" className="w-full h-auto max-w-[340px]" role="img" aria-label="Con lắc lò xo thẳng đứng">
            <rect x="0" y="0" width="320" height="200" fill="#ffffff" />
            <line x1="90" y1="22" x2="190" y2="22" stroke="#0f172a" strokeWidth="3" />
            <path
              d="M 140 22 L 140 36 L 128 43 L 152 51 L 128 59 L 152 67 L 128 75 L 152 83 L 140 90 L 140 104"
              fill="none"
              stroke="#0284c7"
              strokeWidth="1.8"
            />
            <rect x="116" y="104" width="48" height="36" rx="4" fill="#e0f2fe" stroke="#0369a1" strokeWidth="1.8" />
            <text x="140" y="126" textAnchor="middle" fontSize="11" fontWeight="600" fill="#0f172a">m={m}kg</text>
            <text x="72" y="66" fontSize="10" fill="#475569">k={k} N/m</text>
            <line x1="210" y1="84" x2="210" y2="170" stroke="#64748b" strokeWidth="1.2" strokeDasharray="3 3" />
            <text x="218" y="92" fontSize="10" fill="#64748b">-A (-{a}cm)</text>
            <text x="218" y="126" fontSize="10" fontWeight="600" fill="#0f172a">O</text>
            <text x="218" y="166" fontSize="10" fill="#64748b">+A (+{a}cm)</text>
          </svg>
        );
      }
      return (
        <svg viewBox="0 0 320 180" className="w-full h-auto max-w-[340px]" role="img" aria-label="Con lắc lò xo nằm ngang">
          <rect x="0" y="0" width="320" height="180" fill="#ffffff" />
          <line x1="40" y1="36" x2="40" y2="112" stroke="#0f172a" strokeWidth="3" />
          <line x1="40" y1="112" x2="286" y2="112" stroke="#475569" strokeWidth="1.6" />
          <path
            d="M 40 84 L 58 84 L 66 72 L 76 96 L 86 72 L 96 96 L 106 72 L 116 96 L 126 84 L 146 84"
            fill="none"
            stroke="#0284c7"
            strokeWidth="1.8"
          />
          <rect x="146" y="64" width="48" height="48" rx="4" fill="#e0f2fe" stroke="#0369a1" strokeWidth="1.8" />
          <text x="170" y="92" textAnchor="middle" fontSize="11" fontWeight="600" fill="#0f172a">m={m}kg</text>
          <text x="90" y="58" textAnchor="middle" fontSize="10" fill="#475569">k={k} N/m</text>
          <line x1="110" y1="136" x2="242" y2="136" stroke="#64748b" strokeWidth="1.2" strokeDasharray="3 3" />
          <text x="116" y="152" fontSize="10" fill="#64748b">-{a}cm</text>
          <text x="166" y="152" fontSize="10" fontWeight="700" fill="#0f172a">O</text>
          <text x="218" y="152" fontSize="10" fill="#64748b">+{a}cm</text>
        </svg>
      );
    }

    case 'LI_MAT_PHANG_NGHIENG': {
      const alpha = n(p.gocNghieng, 30);
      const m = n(p.khoiLuong, 2);
      const mu = n(p.heSoMaSat, 0.2);
      const showF = b(p.hienPhanLuc, true);
      const rad = (alpha * Math.PI) / 180;
      const base = 210;
      const height = Math.min(130, base * Math.tan(rad));
      const x0 = 46;
      const y0 = 165;
      const bx = x0 + base * 0.5;
      const by = y0 - height * 0.5;

      return (
        <svg viewBox="0 0 320 200" className="w-full h-auto max-w-[340px]" role="img" aria-label="Mặt phẳng nghiêng">
          <rect x="0" y="0" width="320" height="200" fill="#ffffff" />
          <polygon
            points={`${x0},${y0} ${x0 + base},${y0} ${x0},${y0 - height}`}
            fill="#f8fafc"
            stroke="#0f172a"
            strokeWidth="1.8"
          />
          <g transform={`translate(${bx}, ${by}) rotate(${alpha})`}>
            <rect x="-22" y="-24" width="44" height="24" rx="2" fill="#e0f2fe" stroke="#0369a1" strokeWidth="1.8" />
            <text x="0" y="-8" textAnchor="middle" fontSize="10" fontWeight="600" fill="#0f172a">m={m}kg</text>
            {showF && (
              <>
                <line x1="0" y1="-12" x2="0" y2="-54" stroke="#0284c7" strokeWidth="1.8" />
                <polygon points="-4,-54 0,-61 4,-54" fill="#0284c7" />
                <text x="6" y="-52" fontSize="10" fontWeight="700" fill="#0284c7">N</text>
                {mu > 0 && (
                  <>
                    <line x1="-22" y1="-8" x2="-58" y2="-8" stroke="#d97706" strokeWidth="1.8" />
                    <polygon points="-58,-12 -65,-8 -58,-4" fill="#d97706" />
                    <text x="-60" y="-14" fontSize="10" fontWeight="700" fill="#d97706">Fms</text>
                  </>
                )}
              </>
            )}
          </g>
          {showF && (
            <g>
              <line x1={bx} y1={by - 10} x2={bx} y2={by + 36} stroke="#dc2626" strokeWidth="1.8" />
              <polygon points={`${bx - 4},${by + 36} ${bx},${by + 43} ${bx + 4},${by + 36}`} fill="#dc2626" />
              <text x={bx + 6} y={by + 40} fontSize="10" fontWeight="700" fill="#dc2626">P</text>
            </g>
          )}
          <text x={x0 + base - 46} y={y0 - 8} fontSize="10" fontWeight="600" fill="#475569">α = {alpha}°</text>
        </svg>
      );
    }

    case 'LI_THAU_KINH_HOI_TU': {
      const f = n(p.tieuCu, 20);
      const d = n(p.khoangCachVat, 30);
      const hObj = n(p.chieuCaoVat, 4);
      const dPrime = (d * f) / (d - f);
      const hImg = -hObj * (dPrime / d);

      const maxX = Math.max(f * 1.4, d * 1.15, Math.abs(dPrime) * 1.15);
      const maxY = Math.max(hObj * 1.4, Math.abs(hImg) * 1.4);
      const sX = 120 / maxX;
      const sY = 66 / maxY;
      const cx = 160;
      const cy = 105;

      const xF = cx - f * sX;
      const xFp = cx + f * sX;
      const xA = cx - d * sX;
      const yB = cy - hObj * sY;
      const xAp = cx + dPrime * sX;
      const yBp = cy - hImg * sY;

      return (
        <svg viewBox="0 0 320 210" className="w-full h-auto max-w-[340px]" role="img" aria-label="Thấu kính hội tụ">
          <rect x="0" y="0" width="320" height="210" fill="#ffffff" />
          <line x1="16" y1={cy} x2="304" y2={cy} stroke="#64748b" strokeWidth="1.2" />
          {/* Converging lens */}
          <line x1={cx} y1="24" x2={cx} y2="186" stroke="#0284c7" strokeWidth="2.2" />
          <polyline points={`${cx - 5},32 ${cx},24 ${cx + 5},32`} fill="none" stroke="#0284c7" strokeWidth="2" />
          <polyline points={`${cx - 5},178 ${cx},186 ${cx + 5},178`} fill="none" stroke="#0284c7" strokeWidth="2" />
          <circle cx={xF} cy={cy} r="2.5" fill="#0f172a" />
          <circle cx={xFp} cy={cy} r="2.5" fill="#0f172a" />
          <text x={xF - 4} y={cy + 14} fontSize="10" fontWeight="600" fill="#0f172a">F</text>
          <text x={xFp - 4} y={cy + 14} fontSize="10" fontWeight="600" fill="#0f172a">F&apos;</text>
          <text x={cx + 4} y={cy + 13} fontSize="10" fill="#475569">O</text>
          {/* Object AB */}
          <line x1={xA} y1={cy} x2={xA} y2={yB} stroke="#0f172a" strokeWidth="2" />
          <text x={xA - 4} y={cy + 14} fontSize="10" fontWeight="700" fill="#0f172a">A</text>
          <text x={xA - 4} y={yB - 6} fontSize="10" fontWeight="700" fill="#0f172a">B</text>
          {/* Rays */}
          <polyline points={`${xA},${yB} ${cx},${yB} ${xAp},${yBp}`} fill="none" stroke="#dc2626" strokeWidth="1.2" />
          <line x1={xA} y1={yB} x2={xAp} y2={yBp} stroke="#dc2626" strokeWidth="1.2" />
          {/* Image A'B' */}
          <line
            x1={xAp}
            y1={cy}
            x2={xAp}
            y2={yBp}
            stroke="#059669"
            strokeWidth="2"
            strokeDasharray={d > f ? undefined : '4 3'}
          />
          <text x={xAp - 4} y={yBp > cy ? cy - 6 : cy + 14} fontSize="10" fontWeight="700" fill="#059669">A&apos;</text>
          <text x={xAp - 4} y={yBp > cy ? yBp + 13 : yBp - 6} fontSize="10" fontWeight="700" fill="#059669">B&apos;</text>
        </svg>
      );
    }

    case 'HOA_DO_THI_CHUAN_DO': {
      const v = n(p.vTuongDuong, 25);
      const p0 = n(p.pHBanDau, 1.5);
      const pEq = n(p.pHTuongDuong, 7);
      const pMax = n(p.pHCucDai, 12.5);
      const chat = s(p.nhanTrucX, 'NaOH');

      const padL = 42;
      const padB = 34;
      const w = 320;
      const h = 210;
      const plotW = w - padL - 28;
      const plotH = h - padB - 24;
      const mapX = (vol: number) => padL + (vol / (v * 2)) * plotW;
      const mapY = (ph: number) => h - padB - (ph / 14) * plotH;

      const pts = [
        [0, p0],
        [v * 0.55, p0 + 0.7],
        [v * 0.88, p0 + 1.9],
        [v, pEq],
        [v * 1.12, pMax - 1.5],
        [v * 1.45, pMax - 0.4],
        [v * 2, pMax],
      ];
      const d = pts
        .map(([vx, py], idx) => `${idx === 0 ? 'M' : 'L'} ${mapX(vx).toFixed(1)} ${mapY(py).toFixed(1)}`)
        .join(' ');
      const eqX = mapX(v);
      const eqY = mapY(pEq);

      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto max-w-[340px]" role="img" aria-label="Đồ thị chuẩn độ Acid - Base">
          <rect x="0" y="0" width={w} height={h} fill="#ffffff" />
          <line x1={padL} y1={h - padB} x2={w - 18} y2={h - padB} stroke="#475569" strokeWidth="1.5" />
          <line x1={padL} y1={h - padB} x2={padL} y2={16} stroke="#475569" strokeWidth="1.5" />
          <text x={w - 76} y={h - 8} fontSize="10" fill="#334155">V({chat}) mL</text>
          <text x={14} y={24} fontSize="10" fontWeight="600" fill="#334155">pH</text>
          <path d={d} fill="none" stroke="#0284c7" strokeWidth="2.2" />
          <line x1={eqX} y1={h - padB} x2={eqX} y2={eqY} stroke="#dc2626" strokeWidth="1.2" strokeDasharray="4 3" />
          <line x1={padL} y1={eqY} x2={eqX} y2={eqY} stroke="#dc2626" strokeWidth="1.2" strokeDasharray="4 3" />
          <circle cx={eqX} cy={eqY} r="3.5" fill="#dc2626" />
          <text x={eqX} y={h - padB + 14} textAnchor="middle" fontSize="10" fontWeight="600" fill="#dc2626">{v}</text>
          <text x={padL - 8} y={eqY + 3} textAnchor="end" fontSize="10" fontWeight="600" fill="#dc2626">{pEq}</text>
        </svg>
      );
    }

    case 'HOA_CHUOI_PHAN_UNG': {
      const c1 = s(p.chat1, 'Fe');
      const c2 = s(p.chat2, 'FeCl2');
      const c3 = s(p.chat3, 'Fe(OH)2');
      const c4 = s(p.chat4, 'Fe2O3');
      const k1 = s(p.dieuKien1, '');
      const k2 = s(p.dieuKien2, '');
      const k3 = s(p.dieuKien3, '');

      const boxes = [
        { x: 10, label: c1 },
        { x: 95, label: c2 },
        { x: 180, label: c3 },
        { x: 265, label: c4 },
      ];
      const conds = [k1, k2, k3];

      return (
        <svg viewBox="0 0 340 120" className="w-full h-auto max-w-[350px]" role="img" aria-label="Chuỗi phản ứng hóa học">
          <rect x="0" y="0" width="340" height="120" fill="#ffffff" />
          {boxes.map((bx, i) => (
            <g key={i}>
              <rect x={bx.x} y="46" width="64" height="34" rx="6" fill="#f0f9ff" stroke="#0284c7" strokeWidth="1.5" />
              <text x={bx.x + 32} y="67" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0f172a">
                {bx.label.length > 9 ? `${bx.label.slice(0, 8)}…` : bx.label}
              </text>
              {i < 3 && (
                <g>
                  <line x1={bx.x + 65} y1="63" x2={bx.x + 83} y2="63" stroke="#334155" strokeWidth="1.4" />
                  <polygon points={`${bx.x + 80},59 ${bx.x + 85},63 ${bx.x + 80},67`} fill="#334155" />
                  <text x={bx.x + 74} y="36" textAnchor="middle" fontSize="9" fontWeight="600" fill="#0369a1">({i + 1})</text>
                  {conds[i] && (
                    <text x={bx.x + 74} y="96" textAnchor="middle" fontSize="8.5" fill="#475569">
                      {conds[i].slice(0, 10)}
                    </text>
                  )}
                </g>
              )}
            </g>
          ))}
        </svg>
      );
    }

    case 'HOA_MO_HINH_NGUYEN_TU': {
      const z = Math.min(20, Math.max(1, Math.round(n(p.soHieuZ, 11))));
      const sym = s(p.kyHieu, 'Na');
      const shells = electronShells(z);
      const cx = 160;
      const cy = 98;

      return (
        <svg viewBox="0 0 320 215" className="w-full h-auto max-w-[340px]" role="img" aria-label={`Mô hình nguyên tử ${sym}`}>
          <rect x="0" y="0" width="320" height="215" fill="#ffffff" />
          <circle cx={cx} cy={cy} r="18" fill="#e0f2fe" stroke="#0284c7" strokeWidth="1.8" />
          <text x={cx} y={cy + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill="#0369a1">+{z}</text>
          {shells.map((count, idx) => {
            const rad = 32 + idx * 16;
            const dots = [];
            for (let i = 0; i < count; i++) {
              const ang = ((2 * Math.PI) / count) * i - Math.PI / 2;
              dots.push(
                <circle
                  key={`${idx}-${i}`}
                  cx={cx + rad * Math.cos(ang)}
                  cy={cy + rad * Math.sin(ang)}
                  r="3.2"
                  fill="#dc2626"
                />,
              );
            }
            return (
              <g key={idx}>
                <circle cx={cx} cy={cy} r={rad} fill="none" stroke="#94a3b8" strokeWidth="1.2" />
                {dots}
              </g>
            );
          })}
          <text x={cx} y="204" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0f172a">
            {sym} (Z = {z} · {shells.join(' / ')})
          </text>
        </svg>
      );
    }

    case 'HOA_PIN_DIEN_HOA': {
      const a = s(p.cucAm, 'Zn');
      const c = s(p.cucDuong, 'Cu');
      const dA = s(p.dungDichAm, 'ZnSO4');
      const dC = s(p.dungDichDuong, 'CuSO4');
      const e = n(p.sucDienDong, 1.1);

      return (
        <svg viewBox="0 0 320 205" className="w-full h-auto max-w-[340px]" role="img" aria-label="Sơ đồ pin điện hóa">
          <rect x="0" y="0" width="320" height="205" fill="#ffffff" />
          {/* Left beaker & solution */}
          <rect x="30" y="104" width="84" height="72" fill="#f0f9ff" stroke="#0f172a" strokeWidth="1.6" />
          <rect x="52" y="76" width="16" height="80" fill="#cbd5e1" stroke="#334155" strokeWidth="1.4" />
          <text x="48" y="72" textAnchor="end" fontSize="10" fontWeight="700" fill="#0f172a">{a} (-)</text>
          <text x="72" y="192" textAnchor="middle" fontSize="10" fill="#475569">{dA}</text>
          {/* Right beaker & solution */}
          <rect x="206" y="104" width="84" height="72" fill="#fffbeb" stroke="#0f172a" strokeWidth="1.6" />
          <rect x="252" y="76" width="16" height="80" fill="#fdba74" stroke="#9a3412" strokeWidth="1.4" />
          <text x="272" y="72" fontSize="10" fontWeight="700" fill="#9a3412">{c} (+)</text>
          <text x="248" y="192" textAnchor="middle" fontSize="10" fill="#475569">{dC}</text>
          {/* Salt bridge */}
          <path d="M 92 128 L 92 88 Q 92 78 102 78 L 218 78 Q 228 78 228 88 L 228 128" fill="none" stroke="#64748b" strokeWidth="8" strokeLinecap="round" />
          <path d="M 92 128 L 92 88 Q 92 78 102 78 L 218 78 Q 228 78 228 88 L 228 128" fill="none" stroke="#f8fafc" strokeWidth="5" strokeLinecap="round" />
          <text x="160" y="96" textAnchor="middle" fontSize="9.5" fill="#475569">Cầu muối</text>
          {/* Wire & Voltmeter */}
          <polyline points="60,76 60,36 144,36" fill="none" stroke="#0f172a" strokeWidth="1.5" />
          <polyline points="176,36 260,36 260,76" fill="none" stroke="#0f172a" strokeWidth="1.5" />
          <circle cx="160" cy="36" r="16" fill="#ffffff" stroke="#0284c7" strokeWidth="1.8" />
          <text x="160" y="40" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0369a1">V</text>
          <text x="160" y="14" textAnchor="middle" fontSize="10" fontWeight="600" fill="#0f172a">E°pin = {e} V</text>
          {/* Electron flow */}
          <line x1="84" y1="24" x2="120" y2="24" stroke="#0284c7" strokeWidth="1.5" />
          <polygon points="120,20 127,24 120,28" fill="#0284c7" />
          <text x="102" y="18" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#0284c7">e⁻</text>
        </svg>
      );
    }

    default:
      return null;
  }
}

export function DiagramPreview({
  maMau,
  thongSo,
  hinh,
  extraTemplates = [],
  monMacDinh = 'Toán',
  macDinhMoTikZ = false,
  isAutoFixing = false,
  autoFixAttempt = 0,
  lastFixError = null,
  isEditingByPrompt = false,
  promptEditError = null,
  onRenderSuccess,
  onRenderError,
  onEditByPrompt,
  onSaveToBank,
}: DiagramPreviewProps) {
  const [showTikz, setShowTikz] = useState(macDinhMoTikZ);
  const [copied, setCopied] = useState(false);
  const [editPromptText, setEditPromptText] = useState('');
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [saveTen, setSaveTen] = useState('');
  const [saveMon, setSaveMon] = useState<MonHoc>(monMacDinh);
  const [saveLinhVuc, setSaveLinhVuc] = useState('Hình tự tạo');
  const [savedNotice, setSavedNotice] = useState(false);

  const isCustomTikz = maMau === CUSTOM_TIKZ_CODE;
  const check = isCustomTikz
    ? null
    : hopNhatVaKiemTraThongSo(maMau, thongSo, extraTemplates);

  useEffect(() => {
    setSaveMon(monMacDinh);
  }, [monMacDinh]);

  if (!isCustomTikz && !check?.mau) {
    return (
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
        Không tìm thấy mẫu hình có mã <span className="font-mono">{maMau}</span>.
      </div>
    );
  }

  const titleLabel = isCustomTikz
    ? hinh?.moTaHinh?.trim() || 'Hình TikZ AI tự viết'
    : check!.mau!.ten;
  const codeLabel = isCustomTikz ? CUSTOM_TIKZ_CODE : check!.mau!.ma;
  const canDuyet = Boolean(hinh?.canDuyet ?? isCustomTikz);

  const tikzCode = isCustomTikz
    ? (hinh?.maTikZTuViet ?? '').trim()
    : check!.ketQua.hopLe
      ? check!.mau!.sinhMaTikZ(check!.thongSo)
      : '';

  const texPackages = isCustomTikz ? hinh?.texPackages : check?.mau?.texPackages;
  const tikzLibraries = isCustomTikz
    ? hinh?.tikzLibraries
    : check?.mau?.tikzLibraries;
  const tkzTabOptions = isCustomTikz
    ? hinh?.tkzTabOptions
    : check?.mau?.tkzTabOptions;

  const builtInSvg =
    !isCustomTikz && check?.ketQua.hopLe && check.mau
      ? renderDiagramSvg(check.mau.ma, check.thongSo)
      : null;
  const useTikzJax = isCustomTikz || Boolean(check?.mau?.suDungTikZJax) || !builtInSvg;

  const handleCopy = async () => {
    if (!tikzCode) return;
    try {
      await navigator.clipboard.writeText(tikzCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  const handleEditSubmit = async () => {
    const instr = editPromptText.trim();
    if (!instr || !tikzCode || !onEditByPrompt || isEditingByPrompt || isAutoFixing) {
      return;
    }
    const ok = await onEditByPrompt(
      instr,
      tikzCode,
      typeof texPackages === 'string' || (texPackages && typeof texPackages === 'object')
        ? texPackages
        : undefined,
    );
    if (ok !== false) {
      setEditPromptText('');
    }
  };

  const openSaveForm = () => {
    setSaveTen(titleLabel);
    setSaveMon(check?.mau?.mon ?? monMacDinh);
    setSaveLinhVuc(check?.mau?.linhVuc ?? 'Hình tự tạo');
    setShowSaveForm((prev) => !prev);
  };

  const handleConfirmSave = () => {
    if (!onSaveToBank || !tikzCode || !saveTen.trim()) return;
    onSaveToBank({
      ten: saveTen.trim(),
      mon: saveMon,
      linhVuc: saveLinhVuc.trim() || 'Hình tự tạo',
      maTikZ: tikzCode,
      texPackages,
      tikzLibraries,
      moTa: hinh?.moTaHinh || titleLabel,
    });
    setShowSaveForm(false);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2600);
  };

  return (
    <div className="rounded-xl border border-slate-200/80 bg-slate-50/90 p-4 space-y-3">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
          <span className="font-semibold text-slate-900">{titleLabel}</span>
          <span className="text-slate-400" aria-hidden="true">·</span>
          <span className="font-mono text-slate-500">{codeLabel}</span>
          {canDuyet && (
            <span
              data-testid="can-duyet-badge"
              className="ml-1 inline-flex items-center rounded-md border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800"
            >
              Cần duyệt
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {onSaveToBank && tikzCode && (
            <button
              type="button"
              onClick={openSaveForm}
              className="btn-tint-emerald px-2.5 py-1.5 text-xs cursor-pointer"
            >
              <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
              Lưu vào kho
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowTikz((v) => !v)}
            className="btn-secondary px-2.5 py-1.5 text-xs cursor-pointer"
          >
            <Code2 className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
            {showTikz ? 'Ẩn mã TikZ' : 'Xem mã TikZ'}
          </button>
        </div>
      </div>

      {/* Saved toast */}
      {savedNotice && (
        <div className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
          <Check className="w-4 h-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <span>Đã lưu mẫu hình vào Kho mẫu và tự động liên kết với câu hỏi.</span>
        </div>
      )}

      {/* Save-to-bank inline form */}
      {showSaveForm && onSaveToBank && (
        <div className="rounded-md border border-emerald-200 bg-white p-3 space-y-2.5">
          <p className="text-xs font-semibold text-slate-800">
            Lưu mẫu hình này vào Kho mẫu
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="sm:col-span-3">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Tên mẫu hình
              </label>
              <input
                type="text"
                value={saveTen}
                onChange={(e) => setSaveTen(e.target.value)}
                placeholder="VD: Hình chóp tam giác đều S.ABC"
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Môn
              </label>
              <select
                value={saveMon}
                onChange={(e) => setSaveMon(e.target.value as MonHoc)}
                className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
              >
                <option value="Toán">Toán</option>
                <option value="Vật lí">Vật lí</option>
                <option value="Hóa học">Hóa học</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Lĩnh vực
              </label>
              <input
                type="text"
                value={saveLinhVuc}
                onChange={(e) => setSaveLinhVuc(e.target.value)}
                placeholder="VD: Hình học không gian"
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowSaveForm(false)}
              className="btn-secondary px-2.5 py-1 text-xs cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleConfirmSave}
              disabled={!saveTen.trim()}
              className="btn-overleaf px-3 py-1.5 text-xs cursor-pointer"
            >
              Xác nhận lưu
            </button>
          </div>
        </div>
      )}

      {/* Auto-fix status banners */}
      {isAutoFixing && (
        <div
          data-testid="tikz-autofix-status"
          className="flex items-center gap-2 rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900"
        >
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-sky-700" aria-hidden="true" />
          <span>
            Hình gặp lỗi biên dịch — đang tự gửi thông báo lỗi để Gemini sửa (lần{' '}
            {autoFixAttempt}/{MAX_TIKZ_AUTO_FIX_ATTEMPTS})...
          </span>
        </div>
      )}

      {!isAutoFixing && lastFixError && autoFixAttempt >= MAX_TIKZ_AUTO_FIX_ATTEMPTS && (
        <div
          data-testid="tikz-autofix-exhausted"
          className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900 space-y-1"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
            <span>
              Đã tự gửi lỗi sửa tối đa {MAX_TIKZ_AUTO_FIX_ATTEMPTS} lần nhưng hình vẫn lỗi. Bạn có thể dùng ô &ldquo;Sửa hình bằng lời&rdquo; hoặc chỉnh trực tiếp mã TikZ.
            </span>
          </div>
          <details className="pl-6 text-[11px] text-red-800">
            <summary className="cursor-pointer font-medium">Chi tiết thông báo lỗi</summary>
            <pre className="mt-1 whitespace-pre-wrap font-mono overflow-x-auto">
              {lastFixError}
            </pre>
          </details>
        </div>
      )}

      {/* Diagram render area */}
      {!isCustomTikz && check && !check.ketQua.hopLe ? (
        <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
          <div>
            <p className="font-medium">Thông số hình chưa hợp lệ</p>
            <p className="text-xs mt-0.5 text-red-700">{check.ketQua.loi}</p>
          </div>
        </div>
      ) : isCustomTikz && !tikzCode ? (
        <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-600" aria-hidden="true" />
          <span>Chưa có mã TikZ tự viết cho hình này.</span>
        </div>
      ) : (
        <div className="flex justify-center rounded-md border border-slate-200 bg-white p-3">
          {useTikzJax ? (
            <TikZJaxRenderer
              tikzCode={tikzCode}
              texPackages={texPackages}
              tikzLibraries={tikzLibraries}
              tkzTabOptions={tkzTabOptions}
              label={titleLabel}
              onRenderSuccess={onRenderSuccess}
              onRenderError={onRenderError}
            />
          ) : (
            builtInSvg
          )}
        </div>
      )}

      {/* Natural-language diagram editing input */}
      {onEditByPrompt && tikzCode && (
        <div className="space-y-2 pt-1">
          <label className="block text-xs font-medium text-slate-700">
            Sửa hình bằng lời
          </label>
          <input
            type="text"
            value={editPromptText}
            onChange={(e) => setEditPromptText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleEditSubmit();
              }
            }}
            disabled={isEditingByPrompt || isAutoFixing}
            placeholder="VD: đổi nhãn cạnh AB = 6, thêm đường cao SH nét đứt..."
            aria-label="Sửa hình bằng lời"
            className="control-input w-full px-3 py-1.5 text-xs placeholder:text-slate-400 disabled:bg-slate-100"
          />
          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={() => void handleEditSubmit()}
              disabled={
                !editPromptText.trim() || isEditingByPrompt || isAutoFixing
              }
              className="btn-primary px-3.5 py-1.5 text-xs cursor-pointer"
            >
              {isEditingByPrompt ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  Đang sửa...
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  Sửa hình bằng lời
                </>
              )}
            </button>
          </div>
          {promptEditError && (
            <p className="text-xs text-rose-700">{promptEditError}</p>
          )}
        </div>
      )}

      {/* TikZ Code disclosure */}
      {showTikz && tikzCode && (
        <div className="rounded-md border border-slate-200 bg-slate-900 text-slate-100 p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-slate-400 font-mono">
              TikZ · {codeLabel}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  Đã sao chép
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  Sao chép
                </>
              )}
            </button>
          </div>
          <pre className="text-xs font-mono overflow-x-auto leading-relaxed whitespace-pre">
            {tikzCode}
          </pre>
        </div>
      )}
    </div>
  );
}
