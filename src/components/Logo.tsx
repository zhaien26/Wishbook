import { useId } from 'react';

export function Logo({ size = 32 }: { size?: number }) {
  const gradient = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8b94ff" />
          <stop offset="1" stopColor="#43d9ba" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill={`url(#${gradient})`} />
      <path d="M16 5.5l2.4 6.9 6.9 2.4-6.9 2.4L16 24.1l-2.4-6.9-6.9-2.4 6.9-2.4z" fill="#fff" />
    </svg>
  );
}
