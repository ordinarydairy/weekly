import type { DayKey, NoteMark } from "./model";

export function Mascot() {
  return (
    <svg className="mascot" viewBox="0 0 72 72" aria-hidden="true">
      <ellipse cx="36" cy="67" rx="16" ry="3.5" fill="rgba(55, 40, 70, 0.12)" />
      <path d="M20 47c1.2-11 8-16 16-16s14.8 5 16 16v5H20z" fill="#2c2c31" />
      <path d="M24 50h7.5l1.4 7H25.2zM40.5 50H48l-1.2 7h-7.6z" fill="#3d3d44" />
      <circle cx="36" cy="31" r="15.5" fill="#f6d3bf" />
      <path
        d="M21 31c.6-13 10-19 20-16 7 2 12 9 12 16-7-7-16-9-26-4-2.2.8-4.4 2.4-6 4z"
        fill="#fbfbfe"
      />
      <path d="M23 25c5-8 18-10 26-2-7-6-16-7-23-1-1.2.6-2.2 1.6-3 3z" fill="#ffffff" />
      <circle cx="30.2" cy="33" r="1.55" fill="#2a2a2e" />
      <circle cx="41.8" cy="33" r="1.55" fill="#2a2a2e" />
      <path d="M33 38.2c1.1 1.3 4.6 1.3 5.8 0" fill="none" stroke="#d48980" strokeWidth="1.3" strokeLinecap="round" />
      <circle cx="26.5" cy="36" r="2.1" fill="#f4b4b6" opacity="0.9" />
      <circle cx="45.5" cy="36" r="2.1" fill="#f4b4b6" opacity="0.9" />
    </svg>
  );
}

export function DayIcon({ day }: { day: DayKey }) {
  const props = {
    width: 16,
    height: 16,
    viewBox: "0 0 16 16",
    "aria-hidden": true as const,
  };
  if (day === "mon") {
    return (
      <svg {...props}>
        <path fill="currentColor" d="M4.1 1.5h7.4c.5 0 .9.4.9.9v12.1L8 11.4l-4.8 3.1V2.4c0-.5.4-.9.9-.9z" />
      </svg>
    );
  }
  if (day === "tue") {
    return (
      <svg {...props}>
        <path fill="currentColor" d="M8 1.1 9.45 6.15 14.6 8 9.45 9.85 8 14.9 6.55 9.85 1.4 8l4.15-1.85z" />
      </svg>
    );
  }
  if (day === "wed") {
    return (
      <svg {...props}>
        <circle cx="8" cy="5.15" r="2.15" fill="currentColor" />
        <circle cx="5.15" cy="10.05" r="2.15" fill="currentColor" />
        <circle cx="10.85" cy="10.05" r="2.15" fill="currentColor" />
      </svg>
    );
  }
  if (day === "thu") {
    return (
      <svg {...props}>
        <path fill="currentColor" d="M8 1.35 14.35 13.7H1.65z" />
      </svg>
    );
  }
  if (day === "fri") {
    return (
      <svg {...props}>
        <path
          fill="currentColor"
          d="M8 13.7 2.55 8.45a3.05 3.05 0 0 1 4.3-4.32L8 5.28l1.15-1.15a3.05 3.05 0 0 1 4.3 4.32z"
        />
      </svg>
    );
  }
  if (day === "sat") {
    return (
      <svg {...props}>
        <path fill="currentColor" d="M8 1.25 13.55 4.5v6.5L8 14.75 2.45 11V4.5z" />
      </svg>
    );
  }
  return (
    <svg {...props}>
      <circle cx="8" cy="8" r="2.35" fill="currentColor" />
      <g fill="currentColor">
        <rect x="7.35" y="0.85" width="1.3" height="2.35" rx="0.65" />
        <rect x="7.35" y="12.8" width="1.3" height="2.35" rx="0.65" />
        <rect x="0.85" y="7.35" width="2.35" height="1.3" rx="0.65" />
        <rect x="12.8" y="7.35" width="2.35" height="1.3" rx="0.65" />
      </g>
    </svg>
  );
}

export function MarkIcon({ mark }: { mark: NoteMark }) {
  if (mark === "none") return <span className="mark mark-none" aria-hidden="true" />;
  if (mark === "orange") return <span className="mark mark-orange" aria-hidden="true" />;
  return <span className="mark mark-red" aria-hidden="true" />;
}

export function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.91c1.7-1.57 2.69-3.88 2.69-6.62z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.91-2.26c-.81.54-1.84.86-3.05.86-2.34 0-4.33-1.58-5.04-3.71H.96v2.33A9 9 0 0 0 9 18z" />
      <path fill="#FBBC05" d="M3.96 10.71A5.4 5.4 0 0 1 3.68 9c0-.59.1-1.17.28-1.71V4.96H.96A9 9 0 0 0 0 9c0 1.45.35 2.82.96 4.04l3-2.33z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.96l3 2.33C4.67 5.16 6.66 3.58 9 3.58z" />
    </svg>
  );
}

export function CommentIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
      <path
        fill="currentColor"
        d="M3 2.4h10.2A1.6 1.6 0 0 1 14.8 4v6.1a1.6 1.6 0 0 1-1.6 1.6H7.1L4 14.2v-2.5H3A1.6 1.6 0 0 1 1.4 10V4A1.6 1.6 0 0 1 3 2.4z"
      />
    </svg>
  );
}

export function CalendarIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">
      <rect x="2" y="3.2" width="12" height="10.3" rx="1.4" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" d="M2 6.4h12M5.2 2v2.4M10.8 2v2.4" />
    </svg>
  );
}

export function PetMark({ mood }: { mood: "idle" | "cheer" | "meh" }) {
  return (
    <svg className="pet-body" viewBox="0 0 64 64" aria-hidden="true">
      <ellipse cx="32" cy="58" rx="14" ry="3" fill="rgba(40, 40, 60, 0.14)" />
      <circle cx="18" cy="22" r="8" fill="#f3c7a8" />
      <circle cx="46" cy="22" r="8" fill="#f3c7a8" />
      <circle cx="18" cy="22" r="3.4" fill="#f8e0d0" />
      <circle cx="46" cy="22" r="3.4" fill="#f8e0d0" />
      <ellipse cx="32" cy="38" rx="18" ry="16" fill="#f6d3b8" />
      <ellipse cx="32" cy="44" rx="10" ry="7.5" fill="#fbe7d8" />
      <circle cx="24" cy="40" r="2.2" fill="#f4b4b4" opacity="0.85" />
      <circle cx="40" cy="40" r="2.2" fill="#f4b4b4" opacity="0.85" />
      {mood === "cheer" ? (
        <>
          <path d="M24 33.5c1.1 1.5 3.2 1.5 4.3 0" fill="none" stroke="#3a2a28" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M36 33.5c1.1 1.5 3.2 1.5 4.3 0" fill="none" stroke="#3a2a28" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M27.5 42c1.4 2.2 7.6 2.2 9 0" fill="none" stroke="#c47b74" strokeWidth="1.6" strokeLinecap="round" />
        </>
      ) : mood === "meh" ? (
        <>
          <path d="M23.5 34.5h5M36 34.5h5" fill="none" stroke="#3a2a28" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M28 43.5h8" fill="none" stroke="#c47b74" strokeWidth="1.6" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="26.2" cy="34.2" r="1.5" fill="#3a2a28" />
          <circle cx="37.8" cy="34.2" r="1.5" fill="#3a2a28" />
          <path d="M28.2 42.2c1.2 1.4 6.4 1.4 7.6 0" fill="none" stroke="#c47b74" strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

export function MenuIcon() {
  return (
    <svg width="22" height="16" viewBox="0 0 22 16" aria-hidden="true">
      <path d="M1 1.6h20M1 8h20M1 14.4h20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function FlipIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M8.2 8.4h7.2a4.2 4.2 0 1 1 0 8.4H11"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M8.2 8.4 11.4 5.2M8.2 8.4 11.4 11.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Chevron({ dir }: { dir: "left" | "right" }) {
  const d = dir === "left" ? "M10 3.2 5.2 8 10 12.8" : "M6 3.2 10.8 8 6 12.8";
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
