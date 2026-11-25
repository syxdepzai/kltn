import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Target,
  Brain,
  Hammer,
  Upload,
  Play,
  Radio,
  Gauge,
  Check,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { WorkflowStep } from '../../types/workflow';

interface PhaseNodePipelineProps {
  steps: WorkflowStep[];
  iterationKey?: string | number;
  selectedStepIndex?: number | null;
  onSelectStep?: (step: WorkflowStep) => void;
}

const STEP_ICONS: LucideIcon[] = [
  ShieldCheck, // 0: Pre-flight
  Target,      // 1: Goal
  Brain,       // 2: Planning
  Hammer,      // 3: Build
  Upload,      // 4: Deploy
  Play,        // 5: Execute
  Radio,       // 6: Telemetry
  Gauge,       // 7: Evaluate
];

const DEFAULT_STEP_NAMES = [
  'Pre-flight',
  'Goal',
  'Planning',
  'Build',
  'Deploy',
  'Execute',
  'Telemetry',
  'Evaluate',
];

const PHASES = [
  { id: 'plan', label: '01 · Chuẩn bị & Lập kế hoạch', indices: [0, 1, 2] },
  { id: 'exec', label: '02 · Biên dịch & Thực thi', indices: [3, 4, 5] },
  { id: 'eval', label: '03 · Giám sát & Đánh giá', indices: [6, 7] },
];

function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function getConnectorState(
  prev?: WorkflowStep,
  next?: WorkflowStep
): 'done' | 'active' | 'error' | 'idle' {
  if (!prev || !next) return 'idle';
  if (prev.status === 'FAILED' || next.status === 'FAILED') return 'error';
  if (prev.status === 'SUCCESS' && next.status === 'RUNNING') return 'active';
  if (prev.status === 'SUCCESS' && next.status === 'SUCCESS') return 'done';
  return 'idle';
}

const FlowConnector: React.FC<{
  state: 'done' | 'active' | 'error' | 'idle';
  className?: string;
}> = ({ state, className = '' }) => (
  <div className={`relative flex-1 min-w-[16px] h-[2px] ${className}`}>
    {state === 'active' ? (
      <svg className="h-[2px] w-full overflow-visible" preserveAspectRatio="none">
        <line
          x1="0"
          y1="1"
          x2="100%"
          y2="1"
          stroke="#2563EB"
          strokeWidth="2"
          strokeDasharray="5 3"
          className="animate-flow-dash"
        />
      </svg>
    ) : (
      <div
        className={`h-full w-full rounded-full transition-colors duration-300 ${
          state === 'done'
            ? 'bg-emerald-500'
            : state === 'error'
            ? 'bg-red-400'
            : 'bg-zinc-200'
        }`}
      />
    )}
  </div>
);

// Global start timestamp cache persisting across component unmount/remount,
// keyed by `${iterationKey}:${step_index}` so switching views never resets timers.
const globalStepStartTimes: Record<string, number> = {};

function parseStartTime(startedAt?: string | number): number | undefined {
  if (typeof startedAt === 'number' && startedAt > 0) return startedAt;
  if (typeof startedAt === 'string') {
    const num = Number(startedAt);
    if (!Number.isNaN(num) && num > 0) return num;
    const parsed = Date.parse(startedAt);
    if (!Number.isNaN(parsed) && parsed > 0) return parsed;
  }
  return undefined;
}

export const PhaseNodePipeline: React.FC<PhaseNodePipelineProps> = ({
  steps = [],
  iterationKey,
  selectedStepIndex = null,
  onSelectStep,
}) => {
  const [now, setNow] = useState(() => Date.now());
  const hasRunning = steps.some((s) => s.status === 'RUNNING');
  const iterPrefix = `${iterationKey ?? 'live'}:`;

  useEffect(() => {
    steps.forEach((step) => {
      const cacheKey = `${iterPrefix}${step.step_index}`;
      if (step.status === 'RUNNING') {
        const explicitStart = parseStartTime(step.started_at);
        if (explicitStart) {
          globalStepStartTimes[cacheKey] = explicitStart;
        } else if (!globalStepStartTimes[cacheKey]) {
          globalStepStartTimes[cacheKey] = Date.now() - (step.duration_ms || 0);
        }
      } else {
        delete globalStepStartTimes[cacheKey];
      }
    });
  }, [steps, iterPrefix]);

  useEffect(() => {
    if (!hasRunning) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [hasRunning]);

  const getStepByIndex = (idx: number): WorkflowStep => {
    const found = steps.find((s) => s.step_index === idx);
    if (found) return found;
    return {
      step_index: idx,
      name: DEFAULT_STEP_NAMES[idx] ?? `Bước ${idx + 1}`,
      status: 'PENDING',
      duration_ms: 0,
    };
  };

  const getLiveDuration = (step: WorkflowStep) => {
    if (step.status === 'RUNNING') {
      const cacheKey = `${iterPrefix}${step.step_index}`;
      const start = parseStartTime(step.started_at) ?? globalStepStartTimes[cacheKey];
      if (start) {
        return Math.max(0, now - start);
      }
    }
    return step.duration_ms || 0;
  };

  return (
    <div className="w-full shrink-0 overflow-hidden border-b border-zinc-200 bg-zinc-50/60 px-4 py-2 select-none font-sans">
      <div className="flex w-full items-start">
        {PHASES.map((phase, phaseIdx) => {
          const prevPhaseLastStep =
            phaseIdx > 0
              ? getStepByIndex(PHASES[phaseIdx - 1].indices.slice(-1)[0])
              : undefined;
          const currPhaseFirstStep = getStepByIndex(phase.indices[0]);

          return (
            <React.Fragment key={phase.id}>
              {/* Dây nối chuyển giữa các pha (căn thẳng tâm vòng tròn: 16px label + 6px gap + 16px bán kính) */}
              {phaseIdx > 0 && (
                <div className="mt-[37px] flex w-8 shrink-0 items-center px-1">
                  <FlowConnector
                    state={getConnectorState(prevPhaseLastStep, currPhaseFirstStep)}
                  />
                </div>
              )}

              {/* Khối từng pha */}
              <div
                className="min-w-0"
                style={{ flex: `${phase.indices.length} 1 0%` }}
              >
                {/* Tiêu đề pha */}
                <div className="mb-1.5 flex h-4 items-center justify-between px-1">
                  <span className="truncate text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    {phase.label}
                  </span>
                </div>

                {/* Hàng các nút bước + dây nối nội bộ */}
                <div className="flex items-start">
                  {phase.indices.map((stepIdx, localIdx) => {
                    const step = getStepByIndex(stepIdx);
                    const Icon = STEP_ICONS[stepIdx] ?? Gauge;
                    const isRunning = step.status === 'RUNNING';
                    const isSuccess = step.status === 'SUCCESS';
                    const isFailed = step.status === 'FAILED';
                    const isSelected = selectedStepIndex === step.step_index;
                    const liveMs = getLiveDuration(step);
                    const prevStep =
                      localIdx > 0 ? getStepByIndex(phase.indices[localIdx - 1]) : undefined;

                    return (
                      <React.Fragment key={step.step_index}>
                        {localIdx > 0 && (
                          <div className="mt-[15px] flex flex-1 items-center px-1">
                            <FlowConnector state={getConnectorState(prevStep, step)} />
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => onSelectStep?.(step)}
                          className={`group flex w-[76px] shrink-0 flex-col items-center rounded-md py-0.5 transition-colors focus:outline-none cursor-pointer ${
                            isSelected ? 'bg-blue-50/70' : 'hover:bg-zinc-100/80'
                          }`}
                        >
                          {/* Vòng tròn chứa Icon ngữ nghĩa */}
                          <div className="relative flex h-8 w-8 items-center justify-center">
                            {/* Vòng cung xoay ngoài cùng khi RUNNING */}
                            {isRunning && (
                              <svg
                                className="pointer-events-none absolute -inset-1 h-10 w-10 animate-spin text-blue-600"
                                viewBox="0 0 40 40"
                                fill="none"
                              >
                                <circle
                                  cx="20"
                                  cy="20"
                                  r="18"
                                  stroke="currentColor"
                                  strokeOpacity="0.16"
                                  strokeWidth="2"
                                />
                                <path
                                  d="M38 20a18 18 0 0 0-18-18"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                />
                              </svg>
                            )}

                            {/* Thân vòng tròn */}
                            <div
                              className={`flex h-8 w-8 items-center justify-center rounded-full border transition-all duration-200 ${
                                isRunning
                                  ? 'border-blue-600 bg-blue-50 text-blue-600'
                                  : isSuccess
                                  ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                                  : isFailed
                                  ? 'border-red-500 bg-red-50 text-red-600'
                                  : 'border-zinc-200 bg-white text-zinc-400 group-hover:border-zinc-300'
                              }`}
                            >
                              <Icon className="h-3.5 w-3.5 stroke-[2]" />
                            </div>

                            {/* Huy hiệu trạng thái nhỏ ở góc dưới-phải */}
                            {isSuccess && (
                              <span className="absolute -right-0.5 -bottom-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-emerald-500 text-white ring-2 ring-zinc-50">
                                <Check className="h-2 w-2 stroke-[3]" />
                              </span>
                            )}
                            {isFailed && (
                              <span className="absolute -right-0.5 -bottom-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-red-500 text-white ring-2 ring-zinc-50">
                                <X className="h-2 w-2 stroke-[3]" />
                              </span>
                            )}
                          </div>

                          {/* Tên bước + thời gian chạy */}
                          <span
                            className={`mt-1.5 max-w-full truncate text-[11px] font-medium leading-tight ${
                              isRunning
                                ? 'text-blue-700'
                                : isFailed
                                ? 'text-red-600'
                                : isSuccess
                                ? 'text-zinc-900'
                                : 'text-zinc-400'
                            }`}
                          >
                            {step.name}
                          </span>
                          <span
                            className={`h-3.5 font-mono text-[10px] tabular-nums leading-tight ${
                              isRunning
                                ? 'font-medium text-blue-600'
                                : isFailed
                                ? 'text-red-500'
                                : 'text-zinc-400'
                            }`}
                          >
                            {step.status !== 'PENDING' ? formatDuration(liveMs) : '—'}
                          </span>
                        </button>
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
