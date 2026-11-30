interface PityGaugeProps {
  value: number;
  /** Pull on which a 5★ is guaranteed. */
  hard: number;
  /** Pull on which the 5★ chance starts to climb. */
  soft: number;
  /** Colour of the progress arc outside soft pity. */
  color: string;
  size?: number;
}

/** A 270° dial: progress toward hard pity, with the soft-pity stretch marked in gold. */
export function PityGauge({ value, hard, soft, color, size = 132 }: PityGaugeProps) {
  const stroke = 11;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const arc = circumference * 0.75;
  const center = size / 2;
  const fraction = hard > 0 ? Math.min(1, value / hard) : 0;
  const softStart = hard > 0 ? soft / hard : 1;
  const inSoftPity = hard > 0 && value >= soft;

  const ring = {
    cx: center,
    cy: center,
    r: radius,
    fill: 'none',
    strokeWidth: stroke,
    // Rotate so the opening of the dial sits at the bottom.
    transform: `rotate(135 ${center} ${center})`,
  } as const;

  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${value} pulls since the last 5-star, out of ${hard}`}
    >
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true">
        <circle {...ring} stroke="var(--surface-3)" strokeLinecap="round" strokeDasharray={`${arc} ${circumference}`} />
        <circle
          {...ring}
          stroke="var(--r5)"
          strokeOpacity={0.35}
          strokeDasharray={`${arc * (1 - softStart)} ${circumference}`}
          strokeDashoffset={-arc * softStart}
        />
        {fraction > 0 && (
          <circle
            {...ring}
            stroke={inSoftPity ? 'var(--r5)' : color}
            strokeLinecap="round"
            strokeDasharray={`${arc * fraction} ${circumference}`}
            style={{ transition: 'stroke-dasharray 0.7s cubic-bezier(0.2, 0.8, 0.2, 1), stroke 0.3s' }}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center pt-1">
        <span className="font-display text-4xl font-semibold leading-none tabular-nums">{value}</span>
        <span className="mt-1.5 text-[11px] font-medium uppercase tracking-wider text-faint">of {hard}</span>
      </div>
    </div>
  );
}
