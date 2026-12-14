// Hero illustration: rating bars rising, the top one ending in a star.
// Purely decorative, so it is hidden from screen readers.
export default function HeroArt() {
  const bars = [
    { y: 196, w: 120, o: 0.35 },
    { y: 160, w: 170, o: 0.5 },
    { y: 124, w: 215, o: 0.68 },
    { y: 88, w: 255, o: 0.85 },
  ];
  return (
    <svg viewBox="0 0 360 250" className="h-auto w-full max-w-[420px]" aria-hidden="true">
      <defs>
        <linearGradient id="hero-bar" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" style={{ stopColor: "var(--brand)" }} />
          <stop offset="1" style={{ stopColor: "var(--brand-2)" }} />
        </linearGradient>
        <radialGradient id="hero-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" style={{ stopColor: "var(--glow)" }} />
          <stop offset="1" stopOpacity="0" style={{ stopColor: "var(--glow)" }} />
        </radialGradient>
      </defs>

      <circle cx="292" cy="58" r="70" fill="url(#hero-glow)" />

      {bars.map((b) => (
        <g key={b.y}>
          <rect x="24" y={b.y} width={b.w} height="22" rx="11" fill="url(#hero-bar)" opacity={b.o} />
          <circle cx={24 + b.w + 16} cy={b.y + 11} r="4" fill="var(--line-strong)" />
        </g>
      ))}

      {/* Top bar reaching the star */}
      <rect x="24" y="47" width="236" height="22" rx="11" fill="url(#hero-bar)" />
      <path
        d="M292 26l9.4 19 21 3.1-15.2 14.8 3.6 20.9L292 74l-18.8 9.8 3.6-20.9-15.2-14.8 21-3.1z"
        fill="var(--star)"
      />
    </svg>
  );
}
