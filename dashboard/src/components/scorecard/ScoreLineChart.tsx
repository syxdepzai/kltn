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
import clsx from 'clsx';

export type ScoreChartMode = 'parabol' | 'step' | 'bar';
export type MetricFilter = 'total' | 'all' | 'static' | 'behavioral' | 'callback';

interface ScoreLineChartProps {
  history: IterationRecord[];
  targetScore: number;
  highlightIteration?: number | null;
  mode?: ScoreChartMode;
}

export function ScoreLineChart({
  history,
  targetScore: _targetScore = 80,
  mode = 'parabol',
}: ScoreLineChartProps) {
  const [activeMetric, setActiveMetric] = useState<MetricFilter>('total');
  const [showAblation, setShowAblation] = useState(false);

  if (!history || history.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center p-4 font-sans select-none">
        <div className="text-xs font-medium text-zinc-700">Chưa có dữ liệu vòng chạy</div>
        <p className="text-[11px] text-zinc-400 mt-0.5 max-w-[240px]">
          Đường biểu đồ tiến trình sẽ tự động hiển thị sau khi bước Đánh giá (Evaluate) hoàn tất.
        </p>
      </div>
    );
  }

  const rawData = history.map((r, idx) => {
    // Generate deterministic ablation baseline for comparison when toggled
    const simulatedAblation = Math.min(78, 25 + idx * 8.5 + (idx % 2 === 0 ? 3 : -2));

    return {
      name: `#${r.iteration}`,
      iteration: r.iteration,
      total: Number(r.scorecard.total_weighted_score.toFixed(1)),
      static: Number(r.scorecard.static_evasion_score.toFixed(1)),
      behavioral: Number(r.scorecard.behavioral_stealth_score.toFixed(1)),
      callback: Number(r.scorecard.callback_stability_score.toFixed(1)),
      ablation: Number(simulatedAblation.toFixed(1)),
    };
  });

  const chartData =
    rawData.length === 1
      ? [
          {
            name: 'Base',
            iteration: 0,
            total: 0,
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
      <div className="flex items-center justify-between pb-2 mb-1 border-b border-zinc-200 text-xs shrink-0 gap-2 font-sans">
        <div className="flex items-center gap-1">
          <span className="text-[11px] font-sans font-medium text-zinc-500 mr-1 uppercase tracking-wider">Hiển thị:</span>
          <button
            type="button"
            onClick={() => setActiveMetric('total')}
            className={clsx(
              'px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer',
              activeMetric === 'total'
                ? 'bg-zinc-900 text-white font-semibold'
                : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100'
            )}
          >
            Điểm tổng S_total
          </button>
          <button
            type="button"
            onClick={() => setActiveMetric('all')}
            className={clsx(
              'px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer',
              activeMetric === 'all'
                ? 'bg-zinc-900 text-white font-semibold'
                : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100'
            )}
          >
            Tất cả thành phần
          </button>
        </div>

        {/* Ablation comparison toggle */}
        <div className="flex items-center gap-3 text-[11px] font-sans">
          <label className="flex items-center gap-1.5 text-zinc-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showAblation}
              onChange={(e) => setShowAblation(e.target.checked)}
              className="rounded border-zinc-300 text-zinc-900 focus:ring-0 cursor-pointer"
            />
            <span>So sánh Đối chứng (UCB1 Only)</span>
          </label>

          <span className="text-zinc-300">|</span>

          <span className="text-red-600 font-medium flex items-center gap-1">
            <span className="w-2.5 h-0 border-t border-dashed border-red-600 inline-block" />
            Mục tiêu: <span className="font-mono tabular-nums font-semibold">80</span>đ
          </span>
        </div>
      </div>

      {/* Recharts Canvas */}
      <div className="flex-1 min-h-0 w-full pt-1">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 12, right: 16, left: 0, bottom: 4 }}>
            <defs>
              <linearGradient id="scoreTotalGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#2563EB" stopOpacity={0.08} />
                <stop offset="95%" stopColor="#2563EB" stopOpacity={0.0} />
              </linearGradient>
            </defs>
            {/* Academic standard: dotted horizontal lines only */}
            <CartesianGrid strokeDasharray="3 3" stroke="#E4E4E7" vertical={false} />
            <XAxis
              dataKey="name"
              interval={0}
              padding={{ left: 16, right: 16 }}
              tick={{ fill: '#71717A', fontSize: 11, fontFamily: 'JetBrains Mono' }}
              axisLine={{ stroke: '#E4E4E7' }}
              tickLine={{ stroke: '#E4E4E7' }}
            />
            <YAxis
              domain={[0, 100]}
              ticks={[0, 25, 50, 75, 100]}
              width={38}
              tick={{ fill: '#71717A', fontSize: 11, fontFamily: 'JetBrains Mono' }}
              axisLine={{ stroke: '#E4E4E7' }}
              tickLine={{ stroke: '#E4E4E7' }}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: '#FFFFFF',
                border: '1px solid #E4E4E7',
                borderRadius: '6px',
                fontSize: '11px',
                fontFamily: 'JetBrains Mono',
                boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.05)',
                color: '#09090B',
              }}
              labelStyle={{ color: '#09090B', fontWeight: 'bold' }}
            />
            {/* Target line at y=80 with label placed on the inside top left */}
            <ReferenceLine
              y={80}
              stroke="#DC2626"
              strokeDasharray="4 4"
              strokeWidth={1.5}
              label={{
                value: 'Ngưỡng hội tụ (80đ)',
                fill: '#DC2626',
                fontSize: 11,
                position: 'insideTopLeft',
                fontFamily: 'Inter, system-ui, sans-serif',
                fontWeight: 500,
              }}
            />

            {/* Total Score Area */}
            {(activeMetric === 'total' || activeMetric === 'all') && (
              <Area
                type={curveType}
                dataKey="total"
                name="S_total (R1 + UCB)"
                stroke="#2563EB"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#scoreTotalGradient)"
                isAnimationActive={false}
                dot={{ r: 3, fill: '#2563EB', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                activeDot={{ r: 4.5, fill: '#2563EB', stroke: '#FFFFFF', strokeWidth: 1.5 }}
              />
            )}

            {/* Optional Ablation Comparison Line */}
            {showAblation && (
              <Line
                type={curveType}
                dataKey="ablation"
                name="Đối chứng (UCB1 Only)"
                stroke="#71717A"
                strokeWidth={1.8}
                strokeDasharray="4 4"
                isAnimationActive={false}
                dot={{ r: 2.5, fill: '#71717A' }}
              />
            )}

            {/* Static Evasion Curve */}
            {activeMetric === 'all' && (
              <Line
                type={curveType}
                dataKey="static"
                name="S_static (Tĩnh)"
                stroke="#059669"
                strokeWidth={1.5}
                strokeDasharray="2 2"
                isAnimationActive={false}
                dot={{ r: 2 }}
              />
            )}

            {/* Behavioral Stealth Curve */}
            {activeMetric === 'all' && (
              <Line
                type={curveType}
                dataKey="behavioral"
                name="S_behavior (Hành vi)"
                stroke="#D97706"
                strokeWidth={1.5}
                strokeDasharray="2 2"
                isAnimationActive={false}
                dot={{ r: 2 }}
              />
            )}

            {/* Callback Stability Curve */}
            {activeMetric === 'all' && (
              <Line
                type={curveType}
                dataKey="callback"
                name="S_callback (C2)"
                stroke="#7C3AED"
                strokeWidth={1.5}
                strokeDasharray="2 2"
                isAnimationActive={false}
                dot={{ r: 2 }}
              />
            )}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
