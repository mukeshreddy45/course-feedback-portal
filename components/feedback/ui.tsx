// Small shared pieces for the feedback form.
export function Arrow() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

export function Spinner() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" className="animate-spin" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function PrimaryButton({
  children,
  busy,
  disabled,
  type = "submit",
  onClick,
  tone = "brand",
}: {
  children: React.ReactNode;
  busy?: boolean;
  disabled?: boolean;
  type?: "submit" | "button";
  onClick?: () => void;
  // brand: orange pill with Ebony text (learner pages). ink: dark pill with an orange arrow (staff sign-in).
  tone?: "brand" | "ink";
}) {
  const look =
    tone === "ink"
      ? "bg-cta text-cta-ink justify-between pl-6 pr-1.5"
      : "bg-brand text-on-brand justify-center px-6 shadow-[0_12px_28px_-14px_rgba(242,106,33,0.85)] hover:bg-brand-2";
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={`press nudge inline-flex h-12 w-full items-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${look}`}
    >
      {busy ? <Spinner /> : null}
      {children}
      {!busy && tone === "ink" ? (
        <span className="nudge-arrow grid size-9 place-items-center rounded-full bg-brand text-on-brand">
          <Arrow />
        </span>
      ) : null}
      {!busy && tone === "brand" ? (
        <span className="nudge-arrow">
          <Arrow />
        </span>
      ) : null}
    </button>
  );
}

export function Notice({ tone, children }: { tone: "error" | "info"; children: React.ReactNode }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-2xl border px-4 py-3 text-sm ${
        tone === "error" ? "border-danger/40 bg-danger/10 text-danger" : "border-info/30 bg-info/10 text-info"
      }`}
    >
      {children}
    </div>
  );
}
