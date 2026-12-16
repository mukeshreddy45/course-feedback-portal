// Echo mark: a rising chain of rings, in the spirit of the Techademy mark.
// Middle rings take the text colour, so the mark works in light and dark mode.
export default function EchoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 34 34" fill="none" aria-hidden="true">
      <path d="M10.4 19.8l3.3-3.3M19.7 12.8l1.7-.9" stroke="var(--brand)" strokeWidth="2" strokeLinecap="round" />
      <circle cx="8" cy="22" r="3.2" stroke="var(--brand)" strokeWidth="2.4" />
      <circle cx="16" cy="14" r="4" stroke="var(--subtle)" strokeWidth="2.4" />
      <circle cx="26" cy="10" r="6" stroke="var(--brand)" strokeWidth="3" />
    </svg>
  );
}

export function EchoWordmark() {
  return (
    <span className="flex items-center gap-2.5">
      <EchoMark />
      <span className="flex flex-col leading-none">
        <span className="text-[17px] font-semibold tracking-tight text-ink">Echo</span>
        <span className="mt-1 font-mono text-[10px] uppercase tracking-[0.16em] text-subtle">by Techademy</span>
      </span>
    </span>
  );
}
