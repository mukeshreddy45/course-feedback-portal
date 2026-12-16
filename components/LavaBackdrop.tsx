"use client";

// The Techademy mark as a living backdrop: a rising chain of rings in molten orange.
// Pure SVG (no video, no WebGL, no blur filters), so it stays light on phones.
//
// Motion levels, chosen per page:
//   full   login: rings float, lava churns, rings glow in turn as a spark runs the chain, embers rise
//   spark  learner email step: like full, without embers
//   once   thank-you: the glow runs once, then settles
//   calm   learner form, 404, error: rings float and the lava churns slowly, nothing else
//   still  dashboards: no motion at all
// Texture: fine grain, a warm corner wash and thin echo contours (contours off on dashboards).
// Everything stops when the device asks for reduced motion.
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";

export type LavaLevel = "full" | "spark" | "once" | "calm" | "still";
type Layout = "wide" | "phone" | "dashboard";

const LAYOUTS: Record<Layout, { w: number; h: number; pts: [number, number, number, number, number][] }> = {
  wide: { w: 1280, h: 800, pts: [[70, 720, 18, 7, 0.95], [220, 590, 32, 10, 0.55], [410, 665, 46, 12, 0.55], [800, 330, 180, 42, 1]] },
  phone: { w: 390, h: 844, pts: [[26, 318, 12, 5, 0.9], [96, 236, 20, 7, 0.5], [192, 284, 28, 8, 0.5], [322, 112, 112, 28, 0.95]] },
  dashboard: { w: 1440, h: 1000, pts: [[120, 975, 16, 6, 0.8], [330, 890, 28, 9, 0.45], [570, 950, 40, 11, 0.45], [1300, 800, 230, 50, 0.75]] },
};

const AMP: [number, number, number][] = [[4, 6, 9], [6, 8, 11], [5, 7, 13], [8, 10, 16]];
const SPLINE4 = "0.45 0 0.55 1;0.45 0 0.55 1;0.45 0 0.55 1;0.45 0 0.55 1";
const KT4 = "0;0.25;0.5;0.75;1";
const PULSE = "5s";
const TRAVEL = 0.62;

const wave = (v: number, a: number) => [v, v + a, v, v - a, v].join(";");
const r1 = (v: number) => Math.round(v * 10) / 10;
const f3 = (v: number) => Math.round(v * 1000) / 1000;

function useDark(): boolean {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const el = document.documentElement;
    const read = () => setDark(el.dataset.theme === "dark");
    read();
    const mo = new MutationObserver(read);
    mo.observe(el, { attributes: true, attributeFilter: ["data-theme"] });
    return () => mo.disconnect();
  }, []);
  return dark;
}

function useMedia(query: string): boolean {
  const [match, setMatch] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const read = () => setMatch(mq.matches);
    read();
    mq.addEventListener("change", read);
    return () => mq.removeEventListener("change", read);
  }, [query]);
  return match;
}

export default function LavaBackdrop({ level = "calm", area = "learner" }: { level?: LavaLevel; area?: "learner" | "team" }) {
  // Rendered into <body> through a portal: a glass card (backdrop-filter) would otherwise trap
  // this fixed layer inside the card instead of the whole screen.
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => setHost(document.body), []);
  const dark = useDark();
  const reduce = useMedia("(prefers-reduced-motion: reduce)");
  const narrow = useMedia("(max-width: 640px)");
  const layout: Layout = area === "team" ? "dashboard" : narrow ? "phone" : "wide";

  const motion = !reduce && level !== "still";
  const pulse = motion && (level === "full" || level === "spark" || level === "once");
  const embers = motion && level === "full";
  const rep = level === "once" ? "1" : "indefinite";

  const g = useMemo(() => {
    const L = LAYOUTS[layout];
    const nodes = L.pts.map(([x, y, r, sw, a], i) => {
      const [dx, dy, d] = AMP[i];
      const c = 2 * Math.PI * r;
      const base = i === 3 && pulse ? (dark ? 0.8 : 0.74) : dark ? Math.min(1, a + 0.05) : a;
      return { x, y, r, sw, a: base, d: `${d}s`, ax: wave(x, dx), ay: wave(y, -dy), dash: `${(c * 0.16).toFixed(1)} ${c.toFixed(1)}`, hw: Math.max(1.5, sw * 0.22) };
    });
    const links = nodes.slice(0, -1).map((n, i) => {
      const m = nodes[i + 1];
      const len = Math.hypot(m.x - n.x, m.y - n.y);
      const ux = (m.x - n.x) / len;
      const uy = (m.y - n.y) / len;
      const x1 = r1(n.x + ux * n.r), y1 = r1(n.y + uy * n.r), x2 = r1(m.x - ux * m.r), y2 = r1(m.y - uy * m.r);
      return { x1, y1, x2, y2, ax1: wave(x1, AMP[i][0]), ay1: wave(y1, -AMP[i][1]), ax2: wave(x2, AMP[i + 1][0]), ay2: wave(y2, -AMP[i + 1][1]), d1: n.d, d2: m.d, sw: Math.max(3, Math.round((n.sw + m.sw) / 3)) };
    });
    // When the spark reaches each ring (share of the 5 s cycle).
    const segs = L.pts.slice(1).map((p, i) => Math.hypot(p[0] - L.pts[i][0], p[1] - L.pts[i][1]));
    const total = segs.reduce((s, v) => s + v, 0);
    let acc = 0;
    const arrive = [0, ...segs.map((v) => ((acc += v) / total) * TRAVEL)];
    const kts = arrive.map((t, i) => {
      const start = f3(Math.max(0.001, t - 0.07));
      const peak = f3(Math.max(start + 0.02, t + 0.02));
      const end = f3(Math.min(0.97, peak + (i === 3 ? 0.22 : 0.14)));
      return `0;${start};${peak};${end};1`;
    });
    const [bx, by, br, bsw] = L.pts[3];
    const inner = br - bsw / 2;
    const chain = "M" + L.pts.map((p) => `${p[0]} ${p[1]}`).join(" L");
    const shift = (dx: number, dy: number) => "M" + L.pts.map((p) => `${p[0] + dx} ${p[1] + dy}`).join(" L");
    const emberList = [0.15, 0.3, 0.45, 0.6, 0.75, 0.9].map((t, i) => {
      const x = Math.round(L.w * t + (i % 2 ? 14 : -10));
      const y = Math.round(L.h * (0.75 + (i % 3) * 0.08));
      return { x, y, r: i % 2 ? 2.2 : 3, vy: `${y};${Math.round(y - L.h * 0.35)}`, d: `${(9 + i * 1.7).toFixed(1)}s`, b: `${(i * 1.3).toFixed(1)}s` };
    });
    const outer = br + bsw / 2;
    const rings = [1, 2, 3, 4, 5, 6].map((j) => ({ r: Math.round(outer + j * br * 0.3), w: j % 2 ? 1.2 : 0.8, dash: j % 2 ? undefined : "3 7", k: 1 - j / 7.5 }));
    return {
      L, nodes, links, kts, chain, rings, echo1: shift(-60, 90), echo2: shift(140, -120), emberList,
      big: { x: bx, y: by, inner, halo: br * 2.1, br: inner * 0.62, br2: inner * 0.5, b1x: bx - inner * 0.35, b2x: bx + inner * 0.35, b3y: by + inner * 0.4 },
    };
  }, [layout, pulse, dark]);

  const glow = dark ? "#FF8A3D" : "#FF6A1A";
  const lavaRest = dark ? 0.85 : 0.6;
  const linkA = dark ? 0.45 : 0.32;
  const trace = dark ? "rgba(255,170,120,0.22)" : "rgba(194,65,12,0.2)";
  const { L, nodes, links, kts, big } = g;
  const id = `lava-${layout}`;
  const rot = `0 ${big.x} ${big.y};360 ${big.x} ${big.y}`;
  const rotRev = `360 ${big.x} ${big.y};0 ${big.x} ${big.y}`;

  if (!host) return null;
  return createPortal(
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <svg width="100%" height="100%" viewBox={`0 0 ${L.w} ${L.h}`} preserveAspectRatio="xMidYMid slice" fill="none">
        <defs>
          <radialGradient id={`${id}-halo`}>
            <stop offset="0%" stopColor="#FF9A55" stopOpacity={dark ? 0.42 : 0.32} />
            <stop offset="45%" stopColor="#F26A21" stopOpacity={dark ? 0.16 : 0.1} />
            <stop offset="100%" stopColor="#F26A21" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${id}-ring`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFB07A" />
            <stop offset="45%" stopColor="#F26A21" />
            <stop offset="100%" stopColor="#C9420B" />
          </linearGradient>
          {(["#FFB27A", "#F26A21", "#FF7A2E"] as const).map((c, i) => (
            <radialGradient key={c} id={`${id}-blob${i}`}>
              <stop offset="0%" stopColor={c} stopOpacity="1" />
              <stop offset="100%" stopColor={c} stopOpacity="0" />
            </radialGradient>
          ))}
          <radialGradient id={`${id}-ember`}>
            <stop offset="0%" stopColor="#FFD2B0" />
            <stop offset="100%" stopColor="#FF8A3D" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${id}-wash`} cx="0%" cy="100%" r="90%">
            <stop offset="0%" stopColor={dark ? "#4F7CF7" : "#FFD9C2"} stopOpacity={dark ? (area === "team" ? 0.08 : 0.14) : area === "team" ? 0.35 : 0.55} />
            <stop offset="100%" stopColor={dark ? "#4F7CF7" : "#FFD9C2"} stopOpacity="0" />
          </radialGradient>
          <clipPath id={`${id}-core`}>
            <circle cx={big.x} cy={big.y} r={big.inner} />
          </clipPath>
        </defs>

        {/* soft corner wash: peach in light, a cool hint in dark */}
        <rect width={L.w} height={L.h} fill={`url(#${id}-wash)`} />

        {/* echo contours spreading out from the big ring (not on dashboards) */}
        {area !== "team" && (
          <g fill="none" stroke="#F26A21">
            {g.rings.map((c) => (
              <circle key={c.r} cx={big.x} cy={big.y} r={c.r} strokeOpacity={f3((dark ? 0.32 : 0.3) * c.k)} strokeWidth={c.w} strokeDasharray={c.dash} />
            ))}
            {motion && (
              <animateTransform attributeName="transform" type="translate" values="0 0;8 -10;0 0;-8 10;0 0" dur="16s" calcMode="spline" keyTimes={KT4} keySplines={SPLINE4} repeatCount="indefinite" />
            )}
          </g>
        )}

        {/* halo behind the big ring */}
        <circle cx={big.x} cy={big.y} r={big.halo} fill={`url(#${id}-halo)`}>
          {motion && !pulse && <animate attributeName="opacity" values="0.75;1;0.75" dur="8s" repeatCount="indefinite" />}
          {pulse && <animate attributeName="opacity" values="0.7;0.7;1;0.7;0.7" keyTimes={kts[3]} dur={PULSE} repeatCount={rep} fill="freeze" />}
        </circle>

        {/* faint drifting trails */}
        <g stroke={trace} strokeWidth="1.2" strokeDasharray="2 9" strokeLinecap="round">
          <path d={g.echo1} />
          <path d={g.echo2} />
          {motion && (
            <animateTransform attributeName="transform" type="translate" values="0 0;18 -10;0 0" dur="22s" calcMode="spline" keyTimes="0;0.5;1" keySplines="0.45 0 0.55 1;0.45 0 0.55 1" repeatCount="indefinite" />
          )}
        </g>

        {/* links that meet the ring edges */}
        {links.map((l, i) => (
          <line key={i} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke="#F26A21" strokeOpacity={linkA} strokeWidth={l.sw} strokeLinecap="round">
            {motion && (
              <>
                <animate attributeName="x1" values={l.ax1} dur={l.d1} calcMode="spline" keyTimes={KT4} keySplines={SPLINE4} repeatCount="indefinite" />
                <animate attributeName="y1" values={l.ay1} dur={l.d1} calcMode="spline" keyTimes={KT4} keySplines={SPLINE4} repeatCount="indefinite" />
                <animate attributeName="x2" values={l.ax2} dur={l.d2} calcMode="spline" keyTimes={KT4} keySplines={SPLINE4} repeatCount="indefinite" />
                <animate attributeName="y2" values={l.ay2} dur={l.d2} calcMode="spline" keyTimes={KT4} keySplines={SPLINE4} repeatCount="indefinite" />
              </>
            )}
          </line>
        ))}

        {/* molten core inside the big ring */}
        <g clipPath={`url(#${id}-core)`} opacity={lavaRest}>
          {pulse && (
            <animate attributeName="opacity" values={[lavaRest, lavaRest, 1, lavaRest, lavaRest].join(";")} keyTimes={kts[3]} dur={PULSE} repeatCount={rep} fill="freeze" />
          )}
          <circle cx={big.b1x} cy={big.y} r={big.br * 1.5} fill={`url(#${id}-blob0)`}>
            {motion && <animateTransform attributeName="transform" type="rotate" values={rot} dur="19s" repeatCount="indefinite" />}
          </circle>
          <circle cx={big.b2x} cy={big.y} r={big.br * 1.5} fill={`url(#${id}-blob1)`}>
            {motion && <animateTransform attributeName="transform" type="rotate" values={rotRev} dur="27s" repeatCount="indefinite" />}
          </circle>
          <circle cx={big.x} cy={big.b3y} r={big.br2 * 1.5} fill={`url(#${id}-blob2)`}>
            {motion && <animateTransform attributeName="transform" type="rotate" values={rot} dur="35s" repeatCount="indefinite" />}
          </circle>
        </g>

        {/* the rings */}
        {nodes.map((n, i) => (
          <g key={i}>
            {pulse && (
              // soft glow (two wide translucent strokes instead of a blur filter)
              <g opacity="0">
                <animate attributeName="opacity" values="0;0;1;0;0" keyTimes={kts[i]} dur={PULSE} repeatCount={rep} fill="freeze" />
                <circle cx={n.x} cy={n.y} r={n.r} stroke={glow} strokeOpacity="0.18" strokeWidth={n.sw * (i === 3 ? 2.6 : 3.2)}>
                  <animate attributeName="cx" values={n.ax} dur={n.d} calcMode="spline" keyTimes={KT4} keySplines={SPLINE4} repeatCount="indefinite" />
                  <animate attributeName="cy" values={n.ay} dur={n.d} calcMode="spline" keyTimes={KT4} keySplines={SPLINE4} repeatCount="indefinite" />
                </circle>
                <circle cx={n.x} cy={n.y} r={n.r} stroke={glow} strokeOpacity="0.4" strokeWidth={n.sw * (i === 3 ? 1.5 : 1.8)}>
                  <animate attributeName="cx" values={n.ax} dur={n.d} calcMode="spline" keyTimes={KT4} keySplines={SPLINE4} repeatCount="indefinite" />
                  <animate attributeName="cy" values={n.ay} dur={n.d} calcMode="spline" keyTimes={KT4} keySplines={SPLINE4} repeatCount="indefinite" />
                </circle>
              </g>
            )}
            <circle cx={n.x} cy={n.y} r={n.r} stroke={`url(#${id}-ring)`} strokeOpacity={n.a} strokeWidth={n.sw}>
              {motion && (
                <>
                  <animate attributeName="cx" values={n.ax} dur={n.d} calcMode="spline" keyTimes={KT4} keySplines={SPLINE4} repeatCount="indefinite" />
                  <animate attributeName="cy" values={n.ay} dur={n.d} calcMode="spline" keyTimes={KT4} keySplines={SPLINE4} repeatCount="indefinite" />
                </>
              )}
              {pulse && <animate attributeName="stroke-opacity" values={[n.a, n.a, 1, n.a, n.a].join(";")} keyTimes={kts[i]} dur={PULSE} repeatCount={rep} fill="freeze" />}
            </circle>
            {/* glossy highlight on each ring */}
            <circle cx={n.x} cy={n.y} r={n.r} stroke="#FFFFFF" strokeOpacity={dark ? 0.35 : 0.6} strokeWidth={n.hw} strokeDasharray={n.dash} strokeLinecap="round" transform={`rotate(-150 ${n.x} ${n.y})`}>
              {motion && (
                <>
                  <animate attributeName="cx" values={n.ax} dur={n.d} calcMode="spline" keyTimes={KT4} keySplines={SPLINE4} repeatCount="indefinite" />
                  <animate attributeName="cy" values={n.ay} dur={n.d} calcMode="spline" keyTimes={KT4} keySplines={SPLINE4} repeatCount="indefinite" />
                </>
              )}
            </circle>
          </g>
        ))}

        {/* the spark running the chain */}
        {pulse && (
          <g>
            <circle r="7" fill={`url(#${id}-ember)`}>
              <animateMotion path={g.chain} dur={PULSE} repeatCount={rep} keyPoints="0;1;1" keyTimes={`0;${TRAVEL};1`} calcMode="linear" fill="freeze" />
              <animate attributeName="opacity" values="0;1;1;0;0" keyTimes={`0;0.04;${f3(TRAVEL - 0.03)};${f3(TRAVEL + 0.04)};1`} dur={PULSE} repeatCount={rep} fill="freeze" />
            </circle>
            <circle r="2.4" fill="#FFFFFF">
              <animateMotion path={g.chain} dur={PULSE} repeatCount={rep} keyPoints="0;1;1" keyTimes={`0;${TRAVEL};1`} calcMode="linear" fill="freeze" />
              <animate attributeName="opacity" values="0;1;1;0;0" keyTimes={`0;0.04;${f3(TRAVEL - 0.03)};${f3(TRAVEL + 0.04)};1`} dur={PULSE} repeatCount={rep} fill="freeze" />
            </circle>
          </g>
        )}

        {/* rising embers (login only) */}
        {embers &&
          g.emberList.map((e, i) => (
            <circle key={i} cx={e.x} cy={e.y} r={e.r * 2} fill={`url(#${id}-ember)`} opacity="0">
              <animate attributeName="cy" values={e.vy} dur={e.d} begin={e.b} repeatCount="indefinite" />
              <animate attributeName="opacity" values="0;0.9;0" dur={e.d} begin={e.b} repeatCount="indefinite" />
            </circle>
          ))}
      </svg>
      {/* fine grain: a small static tile, so it never repaints with the motion */}
      <div className={area === "team" ? "echo-grain echo-grain-soft" : "echo-grain"} />
    </div>,
    host,
  );
}
