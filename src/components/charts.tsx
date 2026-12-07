import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";

/*
 * Small dependency-free SVG charts. The project ships no chart library,
 * and these three shapes (trend, bars, donut) cover the dashboard without
 * adding bundle weight. They are intentionally generic so another page
 * can reuse them later.
 */

function useChartWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const update = () => setWidth(element.clientWidth);
    update();

    // ResizeObserver covers container-only changes (for example the
    // sidebar collapsing). The window listener is a cheap fallback for
    // environments where the observer is unavailable.
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(update);
    observer?.observe(element);
    window.addEventListener("resize", update);

    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);

  return { ref, width };
}

function niceCeiling(value: number): number {
  if (value <= 0) return 1;
  const power = Math.pow(10, Math.floor(Math.log10(value)));
  const normalised = value / power;
  const step =
    normalised <= 1 ? 1 : normalised <= 2 ? 2 : normalised <= 2.5 ? 2.5 : normalised <= 5 ? 5 : 10;
  return step * power;
}

function labelStep(count: number): number {
  return Math.max(1, Math.ceil(count / 8));
}

function linePath(
  values: number[],
  xFor: (index: number) => number,
  yFor: (value: number) => number
): string {
  return values
    .map(
      (value, index) =>
        `${index === 0 ? "M" : "L"} ${xFor(index).toFixed(2)} ${yFor(
          value
        ).toFixed(2)}`
    )
    .join(" ");
}

export interface TrendChartPoint {
  label: string;
  revenue: number;
  profit: number;
}

interface TrendChartProps {
  data: TrendChartPoint[];
  height?: number;
  formatValue: (value: number) => string;
  formatAxis: (value: number) => string;
}

/**
 * Revenue and gross-profit trend. A pointer (mouse, pen, touch) selects
 * the nearest bucket and shows its exact numbers above the plot.
 */
export function TrendChart({
  data,
  height = 240,
  formatValue,
  formatAxis,
}: TrendChartProps) {
  const { ref, width } = useChartWidth();
  const [hover, setHover] = useState<number | null>(null);

  const padLeft = 48;
  const padRight = 14;
  const padTop = 14;
  const padBottom = 26;
  const innerWidth = Math.max(width - padLeft - padRight, 10);
  const innerHeight = Math.max(height - padTop - padBottom, 10);

  const maxValue = Math.max(
    1,
    ...data.map((point) => Math.max(point.revenue, point.profit))
  );
  const axisMax = niceCeiling(maxValue);
  const ticks = [0, 0.25, 0.5, 0.75, 1];

  const xFor = (index: number) =>
    data.length <= 1
      ? padLeft + innerWidth / 2
      : padLeft + (index / (data.length - 1)) * innerWidth;
  const yFor = (value: number) =>
    padTop + innerHeight - (Math.max(value, 0) / axisMax) * innerHeight;
  const bottom = padTop + innerHeight;

  const revenueValues = data.map((point) => point.revenue);
  const profitValues = data.map((point) => point.profit);
  const revenueLine = linePath(revenueValues, xFor, yFor);
  const profitLine = linePath(profitValues, xFor, yFor);
  const revenueArea =
    data.length > 0
      ? `${revenueLine} L ${xFor(data.length - 1).toFixed(2)} ${bottom.toFixed(
          2
        )} L ${xFor(0).toFixed(2)} ${bottom.toFixed(2)} Z`
      : "";

  const step = labelStep(data.length);
  const hoveredPoint = hover !== null ? data[hover] : null;
  const tooltipLeft =
    hover !== null
      ? Math.min(Math.max(xFor(hover), 76), Math.max(width - 76, 76))
      : 0;

  function handleMove(event: ReactPointerEvent<SVGSVGElement>) {
    if (data.length === 0 || width === 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - rect.left - padLeft) / innerWidth;
    const index = Math.round(ratio * (data.length - 1));
    setHover(Math.min(Math.max(index, 0), data.length - 1));
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-indigo-500" />
          Revenue
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          Gross profit
        </span>
      </div>

      <div ref={ref} className="relative w-full" style={{ height }}>
        {width > 0 && (
          <>
            <svg
              width={width}
              height={height}
              onPointerMove={handleMove}
              onPointerLeave={() => setHover(null)}
              role="img"
              aria-label="Revenue and gross profit trend"
            >
              <defs>
                <linearGradient id="rf-revenue-area" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6366f1" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#6366f1" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {ticks.map((tick) => {
                const y = yFor(axisMax * tick);
                return (
                  <g key={tick}>
                    <line
                      x1={padLeft}
                      x2={width - padRight}
                      y1={y}
                      y2={y}
                      stroke="#eef2f7"
                      strokeWidth={1}
                    />
                    <text
                      x={padLeft - 8}
                      y={y + 3}
                      textAnchor="end"
                      fontSize={10}
                      fill="#94a3b8"
                    >
                      {formatAxis(axisMax * tick)}
                    </text>
                  </g>
                );
              })}

              {revenueArea && <path d={revenueArea} fill="url(#rf-revenue-area)" />}

              {data.length === 1 && (
                <>
                  <circle
                    cx={xFor(0)}
                    cy={yFor(data[0].revenue)}
                    r={4}
                    fill="#4f46e5"
                  />
                  <circle
                    cx={xFor(0)}
                    cy={yFor(data[0].profit)}
                    r={4}
                    fill="#10b981"
                  />
                </>
              )}

              <path
                d={profitLine}
                fill="none"
                stroke="#10b981"
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              <path
                d={revenueLine}
                fill="none"
                stroke="#4f46e5"
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
              />

              {data.map((point, index) =>
                index % step === 0 || index === data.length - 1 ? (
                  <text
                    key={`${point.label}-${index}`}
                    x={xFor(index)}
                    y={height - 6}
                    textAnchor="middle"
                    fontSize={10}
                    fill="#94a3b8"
                  >
                    {point.label}
                  </text>
                ) : null
              )}

              {hover !== null && (
                <>
                  <line
                    x1={xFor(hover)}
                    x2={xFor(hover)}
                    y1={padTop}
                    y2={bottom}
                    stroke="#cbd5e1"
                    strokeWidth={1}
                    strokeDasharray="3 3"
                  />
                  <circle
                    cx={xFor(hover)}
                    cy={yFor(data[hover].revenue)}
                    r={4}
                    fill="#4f46e5"
                    stroke="#fff"
                    strokeWidth={2}
                  />
                  <circle
                    cx={xFor(hover)}
                    cy={yFor(data[hover].profit)}
                    r={4}
                    fill="#10b981"
                    stroke="#fff"
                    strokeWidth={2}
                  />
                </>
              )}
            </svg>

            {hoveredPoint && (
              <div
                className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg border border-slate-200 bg-white/95 px-2.5 py-1.5 text-[11px] shadow-lg backdrop-blur"
                style={{ left: tooltipLeft }}
              >
                <p className="font-semibold text-slate-700">
                  {hoveredPoint.label}
                </p>
                <p className="mt-0.5 tabular-nums text-indigo-600">
                  Revenue {formatValue(hoveredPoint.revenue)}
                </p>
                <p className="tabular-nums text-emerald-600">
                  Profit {formatValue(hoveredPoint.profit)}
                </p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export interface BarChartDatum {
  label: string;
  value: number;
}

interface BarChartProps {
  data: BarChartDatum[];
  height?: number;
  color?: string;
  formatValue: (value: number) => string;
  formatAxis?: (value: number) => string;
  highlightMax?: boolean;
}

/** Single-series column chart used for hourly orders. */
export function BarChart({
  data,
  height = 190,
  color = "#6366f1",
  formatValue,
  formatAxis,
  highlightMax = true,
}: BarChartProps) {
  const { ref, width } = useChartWidth();
  const [hover, setHover] = useState<number | null>(null);

  const padLeft = 30;
  const padRight = 8;
  const padTop = 12;
  const padBottom = 24;
  const innerWidth = Math.max(width - padLeft - padRight, 10);
  const innerHeight = Math.max(height - padTop - padBottom, 10);

  const maxValue = Math.max(1, ...data.map((datum) => datum.value));
  const axisMax = niceCeiling(maxValue);
  const slot = innerWidth / Math.max(data.length, 1);
  const barWidth = Math.max(slot * 0.58, 2);
  const step = labelStep(data.length);

  const maxIndex = data.reduce(
    (best, datum, index) =>
      datum.value > (data[best]?.value ?? 0) ? index : best,
    0
  );

  return (
    <div ref={ref} className="relative w-full" style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label="Bar chart">
          {[0, 0.5, 1].map((tick) => {
            const y = padTop + innerHeight - tick * innerHeight;
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  x2={width - padRight}
                  y1={y}
                  y2={y}
                  stroke="#eef2f7"
                />
                <text
                  x={padLeft - 6}
                  y={y + 3}
                  textAnchor="end"
                  fontSize={9}
                  fill="#94a3b8"
                >
                  {tick === 0
                    ? "0"
                    : formatAxis
                      ? formatAxis(axisMax * tick)
                      : String(Math.round(axisMax * tick))}
                </text>
              </g>
            );
          })}

          {data.map((datum, index) => {
            const barHeight = Math.max(
              (datum.value / axisMax) * innerHeight,
              datum.value > 0 ? 3 : 0
            );
            const x = padLeft + slot * index + (slot - barWidth) / 2;
            const y = padTop + innerHeight - barHeight;
            const highlighted =
              hover === index ||
              (highlightMax && datum.value > 0 && index === maxIndex);

            return (
              <g key={`${datum.label}-${index}`}>
                <rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={barHeight}
                  rx={Math.min(barWidth / 2, 3)}
                  fill={highlighted ? color : "#c7d2fe"}
                  onPointerEnter={() => setHover(index)}
                  onPointerLeave={() => setHover(null)}
                >
                  <title>{`${datum.label}: ${formatValue(datum.value)}`}</title>
                </rect>

                {(index % step === 0 || index === data.length - 1) && (
                  <text
                    x={x + barWidth / 2}
                    y={height - 6}
                    textAnchor="middle"
                    fontSize={9}
                    fill="#94a3b8"
                  >
                    {datum.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      )}

      {hover !== null && data[hover] && (
        <div
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg border border-slate-200 bg-white/95 px-2 py-1 text-[11px] font-semibold text-slate-700 shadow-lg"
          style={{
            left: Math.min(
              Math.max(padLeft + slot * hover + slot / 2, 50),
              Math.max(width - 50, 50)
            ),
          }}
        >
          {data[hover].label}: {formatValue(data[hover].value)}
        </div>
      )}
    </div>
  );
}

export interface DonutDatum {
  label: string;
  value: number;
  color: string;
}

interface DonutChartProps {
  data: DonutDatum[];
  centerLabel: string;
  centerValue: string;
  size?: number;
}

/** Tender split. Zero-value slices collapse, so an empty day stays clean. */
export function DonutChart({
  data,
  centerLabel,
  centerValue,
  size = 168,
}: DonutChartProps) {
  const total = data.reduce((sum, datum) => sum + Math.max(datum.value, 0), 0);
  const radius = 42;
  const circumference = 2 * Math.PI * radius;

  let offset = 0;

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative" style={{ width: size, height: size }}>
        <svg
          viewBox="0 0 120 120"
          width={size}
          height={size}
          role="img"
          aria-label="Payment method split"
        >
          <circle
            cx={60}
            cy={60}
            r={radius}
            fill="none"
            stroke="#eef2f7"
            strokeWidth={14}
          />

          {total > 0 &&
            data.map((datum) => {
              if (datum.value <= 0) return null;

              const fraction = datum.value / total;
              const length = Math.max(fraction * circumference - 2, 0.5);
              const dashOffset = -offset * circumference;
              offset += fraction;

              return (
                <circle
                  key={datum.label}
                  cx={60}
                  cy={60}
                  r={radius}
                  fill="none"
                  stroke={datum.color}
                  strokeWidth={14}
                  strokeDasharray={`${length} ${circumference - length}`}
                  strokeDashoffset={dashOffset}
                  transform="rotate(-90 60 60)"
                >
                  <title>{`${datum.label}: ${(fraction * 100).toFixed(1)}%`}</title>
                </circle>
              );
            })}
        </svg>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <p className="text-lg font-bold tracking-tight tabular-nums text-slate-900">
            {centerValue}
          </p>
          <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {centerLabel}
          </p>
        </div>
      </div>

      <div className="w-full space-y-2">
        {data.map((datum) => (
          <div
            key={datum.label}
            className="flex items-center justify-between gap-3 text-xs"
          >
            <span className="flex items-center gap-2 text-slate-600">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: datum.color }}
              />
              {datum.label}
            </span>
            <span className="tabular-nums font-semibold text-slate-700">
              {total > 0 ? `${((datum.value / total) * 100).toFixed(0)}%` : "—"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
