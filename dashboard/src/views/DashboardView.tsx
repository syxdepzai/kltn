import { useState, useEffect, useMemo } from 'react';
import { X, AlertCircle, CheckCircle2, Clock, Loader2, Lock } from 'lucide-react';
import clsx from 'clsx';
import { PhaseNodePipeline } from '../components/pipeline/PhaseNodePipeline';
import { CompactSlotStrip } from '../components/pipeline/CompactSlotStrip';
import { CompactReasoningView } from '../components/reasoning/CompactReasoningView';
import { CompactEventTable } from '../components/security-logs/CompactEventTable';
import { useReportModeStore } from '../store/reportModeStore';
import type { WorkflowStep, SlotConfiguration } from '../types/workflow';
import type { ReasoningEntry } from '../types/reasoning';
import type { ParsedEvent, ScoreCard } from '../types/telemetry';

interface DashboardViewProps {
  activeSteps: WorkflowStep[];
  activeIteration: number;
  maxIterations?: number;
  slotConfig?: SlotConfiguration;
  previousSlotConfig?: SlotConfiguration;
  mutatedSlot?: string;
  bottleneckSlot?: string;
  activeEvents: ParsedEvent[];
  reasoningEntries: ReasoningEntry[];
  currentScorecard?: ScoreCard | null;
  targetScore?: number;
  hasC2Established?: boolean;
  isRunning?: boolean;
  classificationStatus?: string;
  stageOutcomes?: Record<string, string>;
  lockedSlots?: string[];
  isHistorical?: boolean;
}

function isPenaltyEvent(e: ParsedEvent): boolean {
  const id = String(e.event_id || '').toUpperCase().trim();
  const rule = String(e.rule_name || '').toLowerCase();
  if (id.includes('1116') || rule.includes('signature') || rule.includes('virus:win32')) return true;
  if (id.includes('1117') || rule.includes('amsi') || rule.includes('tampering')) return true;
  if (id === '8' || id.includes('SYSMON-8') || id.includes('EVENT-8') || rule.includes('createremotethread')) return true;
  if (id === '10' || id.includes('SYSMON-10') || id.includes('EVENT-10') || rule.includes('processaccess') || rule.includes('lsass')) return true;
  return false;
}

const STAGE_OUTCOME_META: Record<string, { symbol: string; label: string; meaning: string; boxCls: string }> = {
  PASSED: {
    symbol: '✓',
    label: 'PASSED',
    meaning: 'Checkpoint pass — slot vượt qua kiểm thử',
    boxCls: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  },
  FAILED: {
    symbol: '✗',
    label: 'FAILED',
    meaning: 'Tactic thật đã thử và thất bại',
    boxCls: 'bg-red-50 dark:bg-red-950/60 text-red-800 dark:text-red-300 border-red-200 dark:border-red-800',
  },
  SKIPPED: {
    symbol: '–',
    label: 'SKIPPED',
    meaning: 'not_attempted — vanilla, không áp dụng evasion',
    boxCls: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700',
  },
  ABORTED: {
    symbol: '!',
    label: 'ABORTED',
    meaning: 'Bị dừng giữa chừng (debugger/sandbox)',
    boxCls: 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  },
  NOT_REACHED: {
    symbol: '·',
    label: 'NOT_REACHED',
    meaning: 'Pipeline dừng trước stage này',
    boxCls: 'bg-zinc-50 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800',
  },
};

function formatStepDuration(ms?: number): string {
  if (!ms || ms <= 0) return '—';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

export function DashboardView({
  activeSteps,
  activeIteration,
  maxIterations = 10,
  slotConfig,
  previousSlotConfig,
  mutatedSlot,
  bottleneckSlot,
  activeEvents,
  reasoningEntries,
  currentScorecard,
  targetScore = 80,
  hasC2Established = false,
  isRunning = false,
  classificationStatus,
  stageOutcomes,
  lockedSlots,
  isHistorical = false,
}: DashboardViewProps) {
  const [selectedStepState, setSelectedStepState] = useState<{ iter: number; idx: number } | null>(null);
  const { isA4Mode, a4DashboardLayout } = useReportModeStore();
  const selectedStepIndex = selectedStepState?.iter === activeIteration ? selectedStepState.idx : null;

  const runningStep = useMemo(
    () => activeSteps.find((s) => s.status === 'RUNNING'),
    [activeSteps]
  );

  const selectedStep = useMemo(() => {
    if (selectedStepIndex === null) return null;
    return activeSteps.find((s) => s.step_index === selectedStepIndex) || null;
  }, [activeSteps, selectedStepIndex]);

  const [inspectorNow, setInspectorNow] = useState(() => Date.now());
  const isSelectedStepRunning = selectedStep?.status === 'RUNNING';

  useEffect(() => {
    if (!isSelectedStepRunning) return;
    const id = setInterval(() => setInspectorNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [isSelectedStepRunning]);

  const selectedStepDurationMs = useMemo(() => {
    if (!selectedStep) return undefined;
    if (selectedStep.status === 'RUNNING') {
      const rawStart = selectedStep.started_at;
      let startMs: number | undefined;
      if (typeof rawStart === 'number' && rawStart > 0) {
        startMs = rawStart;
      } else if (typeof rawStart === 'string') {
        const parsedNum = Number(rawStart);
        if (!Number.isNaN(parsedNum) && parsedNum > 0) {
          startMs = parsedNum;
        } else {
          const parsedDate = Date.parse(rawStart);
          if (!Number.isNaN(parsedDate) && parsedDate > 0) {
            startMs = parsedDate;
          }
        }
      }
      if (startMs) {
        return Math.max(0, inspectorNow - startMs);
      }
    }
    return selectedStep.duration_ms;
  }, [selectedStep, inspectorNow]);

  const penaltyEventCount = useMemo(
    () => activeEvents.filter(isPenaltyEvent).length,
    [activeEvents]
  );

  const effectiveStageOutcomes = useMemo(() => {
    if (stageOutcomes && Object.keys(stageOutcomes).length > 0) {
      return stageOutcomes;
    }
    const outcomes: Record<string, string> = {
      STAGE_1: 'NOT_REACHED',
      STAGE_2: 'NOT_REACHED',
      STAGE_3: 'NOT_REACHED',
      STAGE_4: 'NOT_REACHED',
    };

    if (!currentScorecard && !classificationStatus) {
      if ((lockedSlots ?? []).includes('slot_1')) outcomes.STAGE_1 = 'PASSED';
      if ((lockedSlots ?? []).includes('slot_2')) outcomes.STAGE_2 = 'PASSED';
      if ((lockedSlots ?? []).includes('slot_3')) outcomes.STAGE_3 = 'PASSED';
      if ((lockedSlots ?? []).includes('slot_4')) outcomes.STAGE_4 = 'PASSED';
      return outcomes;
    }

    const staticScore = currentScorecard?.static_evasion_score ?? 0;
    const behaviorScore = currentScorecard?.behavioral_stealth_score ?? 0;
    const callbackScore = currentScorecard?.callback_stability_score ?? 0;

    if (hasC2Established || callbackScore >= 80 || classificationStatus === 'Callback_Established') {
      outcomes.STAGE_1 = 'PASSED';
      outcomes.STAGE_2 = 'PASSED';
      outcomes.STAGE_3 = 'PASSED';
      outcomes.STAGE_4 = 'PASSED';
    } else if (behaviorScore > 50 && staticScore >= 100) {
      outcomes.STAGE_1 = 'PASSED';
      outcomes.STAGE_2 = 'PASSED';
      outcomes.STAGE_3 = 'PASSED';
      outcomes.STAGE_4 = classificationStatus === 'Behavioral_Alert' ? 'FAILED' : 'NOT_REACHED';
    } else if (behaviorScore > 0 && staticScore >= 100) {
      outcomes.STAGE_1 = 'PASSED';
      outcomes.STAGE_2 = 'PASSED';
      outcomes.STAGE_3 = 'FAILED';
      outcomes.STAGE_4 = 'NOT_REACHED';
    } else if (staticScore >= 100 || (lockedSlots ?? []).includes('slot_1')) {
      outcomes.STAGE_1 = 'PASSED';
      outcomes.STAGE_2 = classificationStatus === 'Static_Blocked' ? 'NOT_REACHED' : 'FAILED';
      outcomes.STAGE_3 = 'NOT_REACHED';
      outcomes.STAGE_4 = 'NOT_REACHED';
    } else if (classificationStatus === 'Static_Blocked' || (currentScorecard && staticScore === 0 && classificationStatus)) {
      outcomes.STAGE_1 = 'FAILED';
      outcomes.STAGE_2 = 'NOT_REACHED';
      outcomes.STAGE_3 = 'NOT_REACHED';
      outcomes.STAGE_4 = 'NOT_REACHED';
    } else {
      outcomes.STAGE_1 = (lockedSlots ?? []).includes('slot_1') ? 'PASSED' : staticScore > 0 ? 'PASSED' : 'SKIPPED';
      outcomes.STAGE_2 = (lockedSlots ?? []).includes('slot_2') ? 'PASSED' : 'SKIPPED';
      outcomes.STAGE_3 = (lockedSlots ?? []).includes('slot_3') ? 'PASSED' : 'SKIPPED';
      outcomes.STAGE_4 = (lockedSlots ?? []).includes('slot_4') ? 'PASSED' : 'SKIPPED';
    }
    return outcomes;
  }, [stageOutcomes, hasC2Established, currentScorecard, lockedSlots, classificationStatus]);

  const totalScore = currentScorecard?.total_weighted_score;
  const hasScore = typeof totalScore === 'number';
  const isTargetReached = hasScore && totalScore >= targetScore;

  const handleSelectStep = (step: WorkflowStep) => {
    setSelectedStepState((prev) =>
      prev?.iter === activeIteration && prev.idx === step.step_index
        ? null
        : { iter: activeIteration, idx: step.step_index }
    );
  };

  return (
    <div
      className={clsx(
        'flex-1 flex flex-col min-h-0 bg-[#FAFAFA] dark:bg-[#09090B]',
        isA4Mode ? 'overflow-visible' : 'overflow-y-auto lg:overflow-hidden'
      )}
    >
      {/* Compact Status Summary Strip */}
      <div
        className={clsx(
          'border-b border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-[#111114] flex flex-wrap items-center justify-between text-xs font-sans shrink-0',
          isA4Mode ? 'px-3 py-1.5 gap-x-2.5 gap-y-1' : 'min-h-9 px-4 py-1.5 gap-x-4 gap-y-1'
        )}
      >
        <div className={clsx('flex flex-wrap items-center gap-y-1', isA4Mode ? 'gap-x-2.5' : 'gap-x-4')}>
          {/* Iteration */}
          <div className="flex items-center gap-1">
            <span className="text-xs text-zinc-600 dark:text-zinc-400">{isA4Mode ? 'Vòng' : 'Vòng lặp'}</span>
            <span className="font-mono font-semibold text-zinc-950 dark:text-zinc-50 tabular-nums">
              #{activeIteration || 0}
              <span className="text-zinc-600 dark:text-zinc-400 font-normal">/{maxIterations}</span>
            </span>
            {isHistorical && (
              <span
                data-capture-hide="true"
                className="px-1.5 py-0.5 rounded text-xs font-medium bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800"
              >
                Xem lại
              </span>
            )}
          </div>

          <span className="text-zinc-200 dark:text-zinc-800 hidden sm:inline" aria-hidden="true">|</span>

          {/* Score */}
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-xs text-zinc-600 dark:text-zinc-400">
              {isA4Mode ? (
                <>Điểm S<sub>total</sub>:</>
              ) : (
                <>Điểm hợp thành (S<sub>total</sub>)</>
              )}
            </span>
            <span
              title={
                currentScorecard?.deduction_details?.length
                  ? currentScorecard.deduction_details
                      .map((d) => `${d.detail} (−${d.points_lost.toFixed(1)}đ)`)
                      .join('\n')
                  : undefined
              }
              className={clsx(
                'font-mono font-semibold tabular-nums cursor-help',
                isTargetReached
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : hasScore
                  ? 'text-zinc-950 dark:text-zinc-50'
                  : 'text-zinc-600 dark:text-zinc-400'
              )}
            >
              {hasScore ? totalScore.toFixed(1) : '—'}
              <span className="text-zinc-600 dark:text-zinc-400 font-normal">/{targetScore.toFixed(0)}đ</span>
            </span>
            {currentScorecard && (
              <span
                className={clsx(
                  'items-center gap-1 text-xs font-mono text-zinc-600 dark:text-zinc-400 tabular-nums ml-0.5',
                  isA4Mode ? 'inline-flex' : 'hidden xl:inline-flex'
                )}
              >
                <span>({isA4Mode ? 'S1' : <>S<sub>static</sub></>} {currentScorecard.static_evasion_score.toFixed(0)}</span>
                <span>·</span>
                <span>{isA4Mode ? 'S2' : <>S<sub>behavior</sub></>} {currentScorecard.behavioral_stealth_score.toFixed(0)}</span>
                <span>·</span>
                <span>{isA4Mode ? 'C2' : <>S<sub>callback</sub></>} {currentScorecard.callback_stability_score.toFixed(0)})</span>
              </span>
            )}
          </div>

          <span className="text-zinc-200 dark:text-zinc-800 hidden sm:inline" aria-hidden="true">|</span>

          {/* Penalty Alerts */}
          <div className="flex items-center gap-1">
            <span className="text-xs text-zinc-600 dark:text-zinc-400">{isA4Mode ? 'Cảnh báo:' : 'Cảnh báo trừ điểm'}</span>
            <span
              className={clsx(
                'font-mono font-semibold tabular-nums px-1.5 py-0.5 rounded text-xs',
                penaltyEventCount > 0
                  ? 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800'
                  : 'text-zinc-700 dark:text-zinc-300'
              )}
            >
              {penaltyEventCount}
            </span>
          </div>

          <span className="text-zinc-200 dark:text-zinc-800 hidden sm:inline" aria-hidden="true">|</span>

          {/* C2 Status */}
          <div className="flex items-center gap-1">
            <span className="text-xs text-zinc-600 dark:text-zinc-400">{isA4Mode ? 'C2:' : 'Kênh C2'}</span>
            <span
              className={clsx(
                'inline-flex items-center gap-1 text-xs font-medium',
                hasC2Established ? 'text-emerald-700 dark:text-emerald-400' : 'text-zinc-600 dark:text-zinc-400'
              )}
            >
              <span
                aria-hidden="true"
                className={clsx(
                  'w-1.5 h-1.5 rounded-full',
                  hasC2Established ? 'bg-emerald-600 dark:bg-emerald-400' : 'bg-zinc-400 dark:bg-zinc-600'
                )}
              />
              {hasC2Established ? 'Đã kết nối' : 'Chưa kết nối'}
            </span>
          </div>
        </div>

        {/* Right: Current Execution / Classification State */}
        <div className="flex items-center gap-2 text-xs">
          {isRunning && !isHistorical ? (
            <span className="inline-flex items-center gap-1.5 text-blue-700 dark:text-blue-400 font-medium">
              <Loader2 size={13} className="animate-spin text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <span>
                Đang thực thi{runningStep ? `: ${runningStep.name}` : '...'}
              </span>
            </span>
          ) : classificationStatus ? (
            <span className="font-mono text-xs text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-700">
              {classificationStatus}
            </span>
          ) : (
            <span data-capture-hide="true" className="text-zinc-600 dark:text-zinc-400">
              Chọn một bước bên dưới để xem chi tiết
            </span>
          )}
        </div>
      </div>

      {/* Tầng 1 — Phase-Grouped Node Track (8 bước) */}
      <PhaseNodePipeline
        steps={activeSteps}
        iterationKey={activeIteration}
        selectedStepIndex={selectedStepIndex}
        onSelectStep={handleSelectStep}
      />

      {/* Stage checkpoint strip */}
      <div
        className={clsx(
          'border-b border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-[#111114] flex items-center gap-2 text-xs font-sans shrink-0',
          isA4Mode ? 'px-3 py-1 flex-wrap justify-between gap-y-1' : 'px-4 py-1.5 overflow-x-auto no-scrollbar'
        )}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-zinc-600 dark:text-zinc-400 font-medium shrink-0">
            {isA4Mode ? 'Stages:' : 'Payload stages:'}
          </span>
          {(['STAGE_1', 'STAGE_2', 'STAGE_3', 'STAGE_4'] as const).map((stage, idx) => {
            const outcome = effectiveStageOutcomes[stage] ?? 'NOT_REACHED';
            const slotName = stage.replace('STAGE_', 'slot_').toLowerCase();
            const isLocked = (lockedSlots ?? []).includes(slotName);
            const meta = STAGE_OUTCOME_META[outcome] ?? STAGE_OUTCOME_META.NOT_REACHED;
            return (
              <div key={stage} className="flex items-center gap-1.5 shrink-0">
                {idx > 0 && <span className="text-zinc-400 dark:text-zinc-600" aria-hidden="true">→</span>}
                <div
                  title={`${stage} (${slotName}) — ${meta.label}: ${meta.meaning}${isLocked ? ' · (đã khóa)' : ''}`}
                  className={clsx(
                    'inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-mono tabular-nums text-xs',
                    meta.boxCls
                  )}
                >
                  <span className="font-sans font-semibold">{stage.replace('STAGE_', 'S')}</span>
                  <span className="opacity-80">{meta.symbol}</span>
                  <span className="font-sans font-medium">{meta.label}</span>
                  {isLocked && (
                    <Lock
                      size={11}
                      className="text-emerald-700 dark:text-emerald-400 shrink-0"
                      aria-label="Slot đã khóa"
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <span className="text-zinc-600 dark:text-zinc-400 hidden md:inline shrink-0 text-xs">
          {isA4Mode ? '– bỏ qua · ✗ thất bại' : 'SKIPPED = không áp dụng evasion · FAILED = tactic thật thất bại'}
        </span>
      </div>

      {/* Inline Step Inspector Bar */}
      {selectedStep && (
        <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/90 text-xs font-sans shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              {selectedStep.status === 'FAILED' ? (
                <AlertCircle size={14} className="text-red-600 dark:text-red-400 shrink-0" aria-hidden="true" />
              ) : selectedStep.status === 'SUCCESS' ? (
                <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              ) : selectedStep.status === 'RUNNING' ? (
                <Loader2 size={14} className="text-blue-600 dark:text-blue-400 animate-spin shrink-0" aria-hidden="true" />
              ) : (
                <Clock size={14} className="text-zinc-600 dark:text-zinc-400 shrink-0" aria-hidden="true" />
              )}

              <span className="font-semibold text-zinc-950 dark:text-zinc-50">
                Bước {selectedStep.step_index + 1}: {selectedStep.name}
              </span>

              <span
                className={clsx(
                  'px-1.5 py-0.5 rounded text-[11px] font-mono font-medium border',
                  selectedStep.status === 'SUCCESS'
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                    : selectedStep.status === 'FAILED'
                    ? 'bg-red-50 dark:bg-red-950/60 text-red-800 dark:text-red-300 border-red-200 dark:border-red-800'
                    : selectedStep.status === 'RUNNING'
                    ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                )}
              >
                {selectedStep.status}
              </span>

              <span className="font-mono text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
                Thời lượng: {formatStepDuration(selectedStepDurationMs)}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setSelectedStepState(null)}
              aria-label="Đóng chi tiết bước"
              className="p-1 rounded text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
              title="Đóng chi tiết bước"
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>

          {/* Step Error */}
          {selectedStep.error && (
            <div className="mt-2 px-2.5 py-1.5 rounded bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-800 dark:text-red-200 font-mono text-xs whitespace-pre-wrap break-words select-text">
              {selectedStep.error}
            </div>
          )}

          {/* Step Details */}
          {selectedStep.details && Object.keys(selectedStep.details).length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-2 select-text">
              {Object.entries(selectedStep.details).map(([k, v]) => (
                <div
                  key={k}
                  className="inline-flex items-baseline gap-1.5 px-2 py-1 rounded bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 text-xs max-w-full"
                >
                  <span className="font-mono text-zinc-600 dark:text-zinc-400 shrink-0">{k}:</span>
                  <span className="font-mono text-zinc-900 dark:text-zinc-100 break-all">
                    {typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v)}
                  </span>
                </div>
              ))}
            </div>
          ) : !selectedStep.error ? (
            <div className="mt-1.5 text-xs text-zinc-600 dark:text-zinc-400">
              {selectedStep.status === 'PENDING'
                ? 'Bước này chưa được thực thi ở vòng hiện tại.'
                : 'Không có siêu dữ liệu bổ sung cho bước này.'}
            </div>
          ) : null}
        </div>
      )}

      {/* Tầng 2 — Dải cấu hình 4 Slot */}
      <CompactSlotStrip
        slotConfig={slotConfig}
        previousSlotConfig={previousSlotConfig}
        mutatedSlot={mutatedSlot}
        bottleneckSlot={bottleneckSlot}
      />

      {/* Tầng 3 — Không gian làm việc chia đôi (hoặc xếp dọc trong Chế độ Chụp A4) */}
      <div
        className={clsx(
          'grid gap-2.5 p-2.5 flex-1 min-h-0 bg-[#FAFAFA] dark:bg-[#09090B]',
          isA4Mode
            ? a4DashboardLayout === 'stacked'
              ? 'grid-cols-1 gap-3 p-3 overflow-visible'
              : 'grid-cols-2 overflow-visible'
            : 'grid-cols-1 lg:grid-cols-2 lg:overflow-hidden'
        )}
      >
        {/* Nửa trái: Luồng suy luận AI */}
        <div
          className={clsx(
            'surface-panel rounded-lg overflow-hidden flex flex-col',
            isA4Mode ? 'min-h-0' : 'min-h-[340px] lg:min-h-0'
          )}
        >
          <CompactReasoningView
            entries={reasoningEntries}
            currentIteration={activeIteration}
            isHistorical={isHistorical}
          />
        </div>

        {/* Nửa phải: Luồng sự kiện giám sát */}
        <div
          className={clsx(
            'surface-panel rounded-lg overflow-hidden flex flex-col',
            isA4Mode ? 'min-h-0' : 'min-h-[340px] lg:min-h-0'
          )}
        >
          <CompactEventTable
            events={activeEvents}
            scorecard={currentScorecard}
            classificationStatus={classificationStatus}
            hasC2Established={hasC2Established}
          />
        </div>
      </div>
    </div>
  );
}
