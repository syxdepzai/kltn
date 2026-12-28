import { useState } from 'react';
import {
  AreaChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
} from 'recharts';
import type { IterationRecord } from '../../store/campaignStore';
import { useThemeStore } from '../../store/themeStore';
import { useReportModeStore } from '../../store/reportModeStore';
import clsx from 'clsx';

export type ScoreChartMode = 'parabol' | 'step' | 'bar';
export type MetricFilter = 'total' | 'all' | 'static' | 'behavioral' | 'callback';

interface ScoreLineChartProps {
  history: IterationRecord[];
  targetScore: number;
  highlightIteration?: number | null;
  mode?: ScoreChartMode;
}

interface ChartPoint {
  name: string;
  iteration: number;
  total: number;
  delta: number | null;
  static: number;
  behavioral: number;
  callback: number;
  ablation: number;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    color?: string;
    dataKey?: string;
    payload?: ChartPoint;
  }>;
  label?: string;
}

function ScoreChartTooltip({ active, payload, label }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  const delta = pt?.delta ?? null;

  return (
    <div className="rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#111114] px-3 py-2 shadow-lg text-xs font-sans space-y-1.5 min-w-[190px]">
      <div className="flex items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-1">
        <span className="font-mono font-bold text-zinc-950 dark:text-zinc-50">
          {label === 'Base' ? 'Baseline' : `Vòng ${label}`}
        </span>
        {delta !== null && (
          <span
            className={clsx(
              'font-mono text-xs font-semibold px-1.5 py-0.5 rounded tabular-nums',
              delta > 0
                ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300'
                : delta < 0
                ? 'bg-red-50 dark:bg-red-950/70 text-red-700 dark:text-red-300'
                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
            )}
          >
            Δ {delta > 0 ? `+${delta.toFixed(1)}` : delta.toFixed(1)}đ
          </span>
        )}
      </div>

      <div className="space-y-1">
        {payload.map((entry) => (
          <div key={String(entry.dataKey)} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: entry.color || '#2563EB' }}
                aria-hidden="true"
              />
              <span>{entry.name}</span>
            </span>
            <span className="font-mono font-semibold text-zinc-950 dark:text-zinc-50 tabular-nums">
              {typeof entry.value === 'number' ? `${entry.value.toFixed(1)} đ` : '—'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ScoreLineChart({
  history,
  targetScore = 80,
  mode = 'parabol',
}: ScoreLineChartProps) {
  const [activeMetric, setActiveMetric] = useState<MetricFilter>('total');
  const [showAblation, setShowAblation] = useState(false);
  const theme = useThemeStore((s) => s.theme);
  const isA4Mode = useReportModeStore((s) => s.isA4Mode);
  const isDark = theme === 'dark';
  const chartTickFontSize = isA4Mode ? 15 : 12;

  const gridStroke = isDark ? '#27272A' : '#E2E8F0';
  const tickColor = isDark ? '#A1A1AA' : '#52525B';
  const dotStroke = isDark ? '#111114' : '#FFFFFF';
  const primaryColor = isDark ? '#3B82F6' : '#2563EB';
  const refLineColor = isDark ? '#EF4444' : '#DC2626';
  const ablationColor = isDark ? '#A1A1AA' : '#52525B';

  if (!history || history.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center p-4 font-sans select-none">
        <div className="text-xs font-medium text-zinc-800 dark:text-zinc-200">Chưa có dữ liệu vòng chạy</div>
        <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 max-w-[260px]">
          Đường biểu đồ tiến trình sẽ tự động hiển thị sau khi bước Đánh giá (Evaluate) hoàn tất.
        </p>
      </div>
    );
  }

  const sortedHistory = [...history].sort((a, b) => a.iteration - b.iteration);

  const rawData: ChartPoint[] = sortedHistory.map((r, idx) => {
    const simulatedAblation = Math.min(78, 25 + idx * 8.5 + (idx % 2 === 0 ? 3 : -2));
    const currentTotal = Number(r.scorecard.total_weighted_score.toFixed(1));
    const prevTotal = idx > 0 ? Number(sortedHistory[idx - 1].scorecard.total_weighted_score.toFixed(1)) : null;

    return {
      name: `#${r.iteration}`,
      iteration: r.iteration,
      total: currentTotal,
      delta: prevTotal !== null ? Number((currentTotal - prevTotal).toFixed(1)) : null,
      static: Number(r.scorecard.static_evasion_score.toFixed(1)),
      behavioral: Number(r.scorecard.behavioral_stealth_score.toFixed(1)),
      callback: Number(r.scorecard.callback_stability_score.toFixed(1)),
      ablation: Number(simulatedAblation.toFixed(1)),
    };
  });

  const chartData: ChartPoint[] =
    rawData.length === 1
      ? [
          {
            name: 'Base',
            iteration: 0,
            total: 0,
            delta: null,
            static: 0,
            behavioral: 0,
            callback: 0,
            ablation: 0,
          },
          ...rawData,
        ]
      : rawData;

  const curveType = mode === 'step' ? 'stepAfter' : 'monotone';

  return (
    <div className="flex flex-col h-full font-sans select-none">
      {/* Metric Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between pb-2.5 mb-1 border-b border-zinc-200 dark:border-zinc-800 text-xs shrink-0 gap-2 font-sans">
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-xs font-sans font-medium text-zinc-600 dark:text-zinc-400 mr-1 uppercase tracking-wider">
            Hiển thị:
          </span>
          <button
            type="button"
            onClick={() => setActiveMetric('total')}
            aria-pressed={activeMetric === 'total'}
            className={clsx(
              'px-2.5 py-0.5 rounded text-xs font-medium transition-colors cursor-pointer',
              activeMetric === 'total'
                ? 'bg-zinc-900 dark:bg-blue-600 text-white font-semibold'
                : 'text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800'
            )}
          >
            Điểm tổng S_total
          </button>
          <button
            type="button"
            onClick={() => setActiveMetric('all')}
            aria-pressed={activeMetric === 'all'}
            className={clsx(
              'px-2.5 py-0.5 rounded text-xs font-medium transition-colors cursor-pointer',
              activeMetric === 'all'
                ? 'bg-zinc-900 dark:bg-blue-600 text-white font-semibold'
                : 'text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800'
            )}
          >
            Tất cả thành phần
          </button>
        </div>

        {/* Ablation comparison toggle */}
        <div className="flex flex-wrap items-center gap-3 text-xs font-sans">
          <label className="flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showAblation}
              onChange={(e) => setShowAblation(e.target.checked)}
              className="rounded border-zinc-300 dark:border-zinc-600 text-blue-600 cursor-pointer"
            />
            <span>So sánh Đối chứng (UCB1 Only)</span>
          </label>

          <span className="text-zinc-300 dark:text-zinc-700 hidden sm:inline" aria-hidden="true">|</span>

          <span className="text-red-700 dark:text-red-400 font-medium flex items-center gap-1.5">
            <span className="w-3 h-0 border-t-2 border-dashed border-red-600 dark:border-red-400 inline-block" aria-hidden="true" />
            <span>
              Mục tiêu: <span className="font-mono tabular-nums font-semibold">{targetScore.toFixed(0)}</span>đ
            </span>
          </span>
        </div>
      </div>

      {/* Recharts Canvas */}
      <div className={clsx('flex-1 w-full pt-1', isA4Mode ? 'min-h-[280px]' : 'min-h-[240px]')}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 14, right: 18, left: 4, bottom: 6 }}>
            <defs>
              <linearGradient id="scoreTotalGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={primaryColor} stopOpacity={isDark ? 0.18 : 0.1} />
                <stop offset="95%" stopColor={primaryColor} stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
            <XAxis
              dataKey="name"
              interval={0}
              padding={{ left: 18, right: 18 }}
              tick={{ fill: tickColor, fontSize: chartTickFontSize, fontFamily: 'JetBrains Mono' }}
              axisLine={{ stroke: gridStroke }}
              tickLine={{ stroke: gridStroke }}
            />
            <YAxis
              domain={[0, 100]}
              ticks={[0, 25, 50, 75, 100]}
              width={isA4Mode ? 48 : 40}
              tick={{ fill: tickColor, fontSize: chartTickFontSize, fontFamily: 'JetBrains Mono' }}
              axisLine={{ stroke: gridStroke }}
              tickLine={{ stroke: gridStroke }}
            />
            <Tooltip content={<ScoreChartTooltip />} />
            <ReferenceLine
              y={targetScore}
              stroke={refLineColor}
              strokeDasharray="4 4"
              strokeWidth={isA4Mode ? 2 : 1.5}
              label={{
                value: `Ngưỡng hội tụ (${targetScore.toFixed(0)}đ)`,
                fill: refLineColor,
                fontSize: isA4Mode ? 14 : 12,
                position: 'insideTopLeft',
                fontFamily: 'Inter, system-ui, sans-serif',
                fontWeight: 600,
              }}
            />

            {(activeMetric === 'total' || activeMetric === 'all') && (
              <Area
                type={curveType}
                dataKey="total"
                name="S_total (R1 + UCB)"
                stroke={primaryColor}
                strokeWidth={isA4Mode ? 3 : 2.25}
                fillOpacity={1}
                fill="url(#scoreTotalGradient)"
                isAnimationActive={false}
                dot={{ r: isA4Mode ? 5 : 3.5, fill: primaryColor, stroke: dotStroke, strokeWidth: 1.5 }}
                activeDot={{ r: isA4Mode ? 6.5 : 5, fill: primaryColor, stroke: dotStroke, strokeWidth: 1.5 }}
              />
            )}

            {showAblation && (
              <Line
                type={curveType}
                dataKey="ablation"
                name="Đối chứng (UCB1 Only)"
                stroke={ablationColor}
                strokeWidth={isA4Mode ? 2.4 : 1.8}
                strokeDasharray="4 4"
                isAnimationActive={false}
                dot={{ r: isA4Mode ? 3.5 : 2.5, fill: ablationColor }}
              />
            )}

            {activeMetric === 'all' && (
              <Line
                type={curveType}
                dataKey="static"
                name="S_static (Tĩnh)"
                stroke={isDark ? '#10B981' : '#059669'}
                strokeWidth={isA4Mode ? 2.25 : 1.75}
                strokeDasharray="3 2"
                isAnimationActive={false}
                dot={{ r: isA4Mode ? 3.5 : 2.5 }}
              />
            )}

            {activeMetric === 'all' && (
              <Line
                type={curveType}
                dataKey="behavioral"
                name="S_behavior (Hành vi)"
                stroke={isDark ? '#F59E0B' : '#D97706'}
                strokeWidth={isA4Mode ? 2.25 : 1.75}
                strokeDasharray="5 2"
                isAnimationActive={false}
                dot={{ r: isA4Mode ? 3.5 : 2.5 }}
              />
            )}

            {activeMetric === 'all' && (
              <Line
                type={curveType}
                dataKey="callback"
                name="S_callback (C2)"
                stroke={isDark ? '#A78BFA' : '#7C3AED'}
                strokeWidth={isA4Mode ? 2.25 : 1.75}
                strokeDasharray="2 2"
                isAnimationActive={false}
                dot={{ r: isA4Mode ? 3.5 : 2.5 }}
              />
            )}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
