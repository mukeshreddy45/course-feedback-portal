// Echo logo: a voice (dot) sending out echo waves. Colours come from the theme tokens.
export default function EchoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <linearGradient id="echo-mark-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: "var(--brand)" }} />
          <stop offset="1" style={{ stopColor: "var(--brand-2)" }} />
        </linearGradient>
      </defs>
      <circle cx="9" cy="16" r="4.5" fill="url(#echo-mark-g)" />
      <path d="M16 9.5a9 9 0 0 1 0 13" fill="none" stroke="url(#echo-mark-g)" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M21.5 5.5a15 15 0 0 1 0 21" fill="none" stroke="var(--star)" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export function EchoWordmark() {
  return (
    <span className="flex items-center gap-2.5">
      <EchoMark />
      <span className="flex flex-col leading-none">
        <span className="text-[17px] font-semibold tracking-tight text-ink">Echo</span>
        <span className="mt-1 text-[10px] font-medium uppercase tracking-[0.16em] text-subtle">
          by Techademy
        </span>
      </span>
    </span>
  );
}
