export function Logo({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="lg-logo" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop stopColor="#38BDF8" />
          <stop offset="1" stopColor="#8B5CF6" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="44" height="44" rx="12" fill="#111D30" stroke="url(#lg-logo)" strokeWidth="2" />
      <rect x="12" y="26" width="6" height="10" rx="1.5" fill="#38BDF8" />
      <rect x="21" y="18" width="6" height="18" rx="1.5" fill="url(#lg-logo)" />
      <rect x="30" y="12" width="6" height="24" rx="1.5" fill="#8B5CF6" />
    </svg>
  );
}
