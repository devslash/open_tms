import { cn } from '@/lib/utils';

export interface DonutSegment {
  label: string;
  value: number;
  /** Tailwind stroke class using a semantic token, e.g. "stroke-success". */
  strokeClass: string;
  /** Tailwind background class for the legend dot, e.g. "bg-success". */
  dotClass: string;
}

interface DonutChartProps {
  segments: DonutSegment[];
  centerValue: string | number;
  centerLabel?: string;
  size?: number;
  thickness?: number;
  className?: string;
}

/**
 * Dependency-free donut built from SVG circle segments. Colours come from the
 * semantic tokens through stroke-* classes, never from hardcoded values.
 */
export function DonutChart({
  segments,
  centerValue,
  centerLabel,
  size = 168,
  thickness = 16,
  className,
}: DonutChartProps) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className={cn('flex flex-wrap items-center gap-6', className)}>
      <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" role="img" aria-label={centerLabel}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={thickness}
            className="stroke-muted"
          />
          {total > 0 && segments.map(segment => {
            const length = (segment.value / total) * circumference;
            const dash = `${length} ${circumference - length}`;
            const circle = (
              <circle
                key={segment.label}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                strokeWidth={thickness}
                strokeDasharray={dash}
                strokeDashoffset={-offset}
                strokeLinecap="butt"
                className={segment.strokeClass}
              />
            );
            offset += length;
            return circle;
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold tracking-tight">{centerValue}</span>
          {centerLabel && <span className="text-xs text-muted-foreground">{centerLabel}</span>}
        </div>
      </div>

      <ul className="space-y-2 text-sm">
        {segments.map(segment => (
          <li key={segment.label} className="flex items-center gap-2">
            <span className={cn('h-2.5 w-2.5 rounded-full', segment.dotClass)} />
            <span className="flex-1">{segment.label}</span>
            <span className="font-mono tabular-nums text-muted-foreground">{segment.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
