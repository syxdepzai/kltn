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
import { useReportModeStore } from '../../store/reportModeStore';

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
  { id: 'plan', label: '01 · Chuẩn bị & Lập kế hoạch', shortLabel: '01 · Chuẩn bị & Lập KH', flex: 2.75, indices: [0, 1, 2] },
  { id: 'exec', label: '02 · Biên dịch & Thực thi', shortLabel: '02 · Biên dịch & Thực thi', flex: 2.75, indices: [3, 4, 5] },
  { id: 'eval', label: '03 · Giám sát & Đánh giá', shortLabel: '03 · Giám sát & Đánh giá', flex: 2.5, indices: [6, 7] },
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
  compact?: boolean;
}> = ({ state, className = '', compact = false }) => (
  <div className={`relative flex-1 ${compact ? 'min-w-[6px]' : 'min-w-[16px]'} h-[2px] ${className}`}>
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
            ? 'bg-red-500'
            : 'bg-zinc-200 dark:bg-zinc-700'
        }`}
      />
    )}
  </div>
);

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
  const isA4Mode = useReportModeStore((s) => s.isA4Mode);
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
    <div
      className={`w-full shrink-0 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 select-none font-sans ${
        isA4Mode ? 'overflow-visible px-3 py-1.5' : 'overflow-x-auto no-scrollbar px-4 py-2'
      }`}
    >
      <div className={`flex w-full items-start ${isA4Mode ? 'min-w-0' : 'min-w-[680px]'}`}>
        {PHASES.map((phase, phaseIdx) => {
          const prevPhaseLastStep =
            phaseIdx > 0
              ? getStepByIndex(PHASES[phaseIdx - 1].indices.slice(-1)[0])
              : undefined;
          const currPhaseFirstStep = getStepByIndex(phase.indices[0]);

          return (
            <React.Fragment key={phase.id}>
              {phaseIdx > 0 && (
                <div
                  className={`${
                    isA4Mode ? 'mt-[1.95rem] w-3 px-0.5' : 'mt-[37px] w-8 px-1'
                  } flex shrink-0 items-center`}
                >
                  <FlowConnector
                    compact={isA4Mode}
                    state={getConnectorState(prevPhaseLastStep, currPhaseFirstStep)}
                  />
                </div>
              )}

              <div
                className="min-w-0"
                style={{ flex: `${isA4Mode ? phase.flex : phase.indices.length} 1 0%` }}
              >
                <div className="mb-1 flex min-h-4 items-center justify-between px-1">
                  <span
                    className={`whitespace-nowrap text-xs font-semibold uppercase text-zinc-600 dark:text-zinc-400 ${
                      isA4Mode ? 'tracking-normal' : 'truncate tracking-wider'
                    }`}
                  >
                    {isA4Mode ? phase.shortLabel : phase.label}
                  </span>
                </div>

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
                          <div className={`${isA4Mode ? 'mt-[0.85rem] px-0.5' : 'mt-[15px] px-1'} flex flex-1 items-center`}>
                            <FlowConnector compact={isA4Mode} state={getConnectorState(prevStep, step)} />
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => onSelectStep?.(step)}
                          aria-pressed={isSelected}
                          aria-label={`Bước ${step.step_index + 1}: ${step.name} (${step.status})`}
                          className={`group flex shrink-0 flex-col items-center rounded-md py-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 cursor-pointer ${
                            isA4Mode ? 'flex-1 min-w-[3.6rem] max-w-[5rem]' : 'w-[4.75rem]'
                          } ${
                            isSelected
                              ? 'bg-blue-50/80 dark:bg-blue-950/60 ring-1 ring-blue-300 dark:ring-blue-700'
                              : 'hover:bg-zinc-100/80 dark:hover:bg-zinc-800/70'
                          }`}
                        >
                          <div className={`relative flex items-center justify-center ${isA4Mode ? 'h-7 w-7' : 'h-8 w-8'}`}>
                            {isRunning && (
                              <svg
                                className="pointer-events-none absolute -inset-1 h-9 w-9 animate-spin text-blue-600 dark:text-blue-400"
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

                            <div
                              className={`flex items-center justify-center rounded-full border transition-all duration-200 ${
                                isA4Mode ? 'h-7 w-7' : 'h-8 w-8'
                              } ${
                                isRunning
                                  ? 'border-blue-600 dark:border-blue-400 bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300'
                                  : isSuccess
                                  ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300'
                                  : isFailed
                                  ? 'border-red-500 bg-red-50 dark:bg-red-950/70 text-red-700 dark:text-red-300'
                                  : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 group-hover:border-zinc-400 dark:group-hover:border-zinc-500'
                              }`}
                            >
                              <Icon className="h-3.5 w-3.5 stroke-[2]" aria-hidden="true" />
                            </div>

                            {isSuccess && (
                              <span className="absolute -right-0.5 -bottom-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-emerald-600 text-white ring-2 ring-zinc-50 dark:ring-zinc-900">
                                <Check className="h-2 w-2 stroke-[3]" aria-hidden="true" />
                              </span>
                            )}
                            {isFailed && (
                              <span className="absolute -right-0.5 -bottom-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-red-600 text-white ring-2 ring-zinc-50 dark:ring-zinc-900">
                                <X className="h-2 w-2 stroke-[3]" aria-hidden="true" />
                              </span>
                            )}
                          </div>

                          <span
                            className={`mt-1 max-w-full truncate text-xs font-medium leading-tight ${
                              isRunning
                                ? 'text-blue-700 dark:text-blue-400'
                                : isFailed
                                ? 'text-red-700 dark:text-red-400'
                                : isSuccess
                                ? 'text-zinc-950 dark:text-zinc-100'
                                : 'text-zinc-600 dark:text-zinc-400'
                            }`}
                          >
                            {step.name}
                          </span>
                          <span
                            className={`font-mono text-xs tabular-nums leading-tight ${
                              isRunning
                                ? 'font-medium text-blue-700 dark:text-blue-400'
                                : isFailed
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-zinc-600 dark:text-zinc-400'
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
