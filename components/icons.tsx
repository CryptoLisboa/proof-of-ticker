// Inline SVG icons, drawn for this app.

export function Mark({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
      <rect x="1" y="1" width="14" height="14" rx="4" fill="#4BCC00" />
      <path
        d="M4.5 10.5h2l1.5-5 1.5 5h2"
        fill="none"
        stroke="#0D1217"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Caret({ down }: { down?: boolean }) {
  return (
    <svg viewBox="0 0 10 10" aria-hidden="true" style={down ? { transform: "rotate(180deg)" } : undefined}>
      <path d="M5 2 9.5 8h-9z" fill="currentColor" />
    </svg>
  );
}

export function Check() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="7" fill="currentColor" />
      <path d="m4.8 8.2 2.2 2.2 4.2-4.6" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Warn() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M7.13 1.9a1 1 0 0 1 1.74 0l6.4 11.1A1 1 0 0 1 14.4 14.5H1.6a1 1 0 0 1-.87-1.5z" fill="currentColor" />
      <path d="M8 5.6v4" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="8" cy="12" r=".95" fill="#fff" />
    </svg>
  );
}

export function Info() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="6.3" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <path d="M8 7.2v3.9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="8" cy="5" r=".85" fill="currentColor" />
    </svg>
  );
}

export function SolanaDot() {
  return (
    <span className="sol" aria-hidden="true">
      <i />
    </span>
  );
}
