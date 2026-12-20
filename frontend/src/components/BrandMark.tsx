interface BrandMarkProps {
  size?: number;
}

export function BrandMark({ size = 28 }: BrandMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x="1"
        y="1"
        width="30"
        height="30"
        rx="7"
        fill="#10162B"
        stroke="#263354"
        strokeWidth="1.5"
      />
      <path
        d="M8 11H16M8 16H13M8 21H17"
        stroke="#A5B3C8"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M20 9L24 16L20 23"
        stroke="#22E6C1"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="24" cy="16" r="2.2" fill="#865CFF" />
    </svg>
  );
}
