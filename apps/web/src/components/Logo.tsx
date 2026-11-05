export const Logo = ({ size = 32 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
    <circle cx="32" cy="32" r="22" fill="none" stroke="#f2b84b" strokeWidth="4" />
    <rect x="22" y="14" width="20" height="30" rx="4" fill="#d7353f" transform="rotate(-18 32 32)" />
    <rect x="22" y="18" width="20" height="30" rx="4" fill="#2f6fd6" transform="rotate(14 32 32)" />
  </svg>
);
