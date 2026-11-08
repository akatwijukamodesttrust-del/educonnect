export function VerifiedBadge() {
  return (
    <span className="verified-badge" title="Verified listing" aria-label="Verified listing" role="img">
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="11" fill="#f97316" />
        <path
          d="M7 12.5l3.2 3.2L17 9"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}