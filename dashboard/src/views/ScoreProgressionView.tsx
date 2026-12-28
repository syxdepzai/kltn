import { useState, useMemo } from 'react';
import { HelpCircle, CheckCircle2, Lock } from 'lucide-react';
import { ScoreLineChart } from '../components/scorecard/ScoreLineChart';
import { EvolutionGenomeMatrix } from '../components/scorecard/EvolutionGenomeMatrix';
import { deriveStageOutcomes } from '../utils/stageOutcomes';
import { useReportModeStore } from '../store/reportModeStore';
import type { ScoreCard } from '../types/telemetry';
import type { IterationRecord } from '../store/campaignStore';
import clsx from 'clsx';

interface ScoreProgressionViewProps {
  history: IterationRecord[];
  currentScorecard: ScoreCard | null;
  targetScore: number;
  bestScore?: number;
  currentIteration: number;
  isRunning: boolean;
  selectedIteration: number | null;
  onSelectIteration: (iter: number | null) => void;
}

export function ScoreProgressionView({
  history,
  currentScorecard,
  targetScore = 80,
  bestScore = 0,
  currentIteration,
  selectedIteration,
  onSelectIteration,
}: ScoreProgressionViewProps) {
  const [showFormulaPopover, setShowFormulaPopover] = useState(false);
  const { isA4Mode, a4Width, a4ScoreSection } = useReportModeStore();
  const stackChartBreakdown = isA4Mode && a4Width !== 'wide';
  const showChartSection = !isA4Mode || a4ScoreSection === 'all' || a4ScoreSection === 'chart';
  const showMatrixSection = !isA4Mode || a4ScoreSection === 'all' || a4ScoreSection === 'matrix';

  const displayedRecord =
    selectedIteration !== null
      ? history.find((h) => h.iteration === selectedIteration)
      : history.length > 0
      ? history[history.length - 1]
      : null;

  const displayedScorecard = displayedRecord?.scorecard || currentScorecard;
  const currentScoreVal = displayedScorecard?.total_weighted_score ?? 0;

  const staticScore = displayedScorecard?.static_evasion_score ?? 0;
  const behaviorScore = displayedScorecard?.behavioral_stealth_score ?? 0;
  const callbackScore = displayedScorecard?.callback_stability_score ?? 0;

  const stageOutcomes: Record<string, string> = useMemo(
    () => deriveStageOutcomes(displayedRecord),
    [displayedRecord]
  );
  const STAGE_ORDER = ['STAGE_1', 'STAGE_2', 'STAGE_3', 'STAGE_4'];
  const STAGE_SLOT: Record<string, string> = {
    STAGE_1: 'slot_1 · Tĩnh',
    STAGE_2: 'slot_2 · AMSI/ETW',
    STAGE_3: 'slot_3 · Syscall',
    STAGE_4: 'slot_4 · Injection',
  };
  const stageMeta: Record<string, { symbol: string; cls: string; label: string; meaning: string }> = {
    PASSED: {
      symbol: '✓',
      cls: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
      label: 'PASSED',
      meaning: 'Checkpoint pass — slot này đã vượt qua kiểm thử',
    },
    FAILED: {
      symbol: '✗',
      cls: 'bg-red-50 dark:bg-red-950/60 text-red-800 dark:text-red-300 border-red-200 dark:border-red-800',
      label: 'FAILED',
      meaning: 'Tactic thật đã thử và thất bại',
    },
    SKIPPED: {
      symbol: '–',
      cls: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700',
      label: 'SKIPPED',
      meaning: 'not_attempted — không có evasion nào được áp dụng (vanilla)',
    },
    ABORTED: {
      symbol: '!',
      cls: 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800',
      label: 'ABORTED',
      meaning: 'Bị dừng giữa chừng (debugger/sandbox detect)',
    },
    NOT_REACHED: {
      symbol: '·',
      cls: 'bg-zinc-50 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800',
      label: 'NOT_REACHED',
      meaning: 'Pipeline dừng trước khi tới stage này',
    },
  };

  const deductionDetails =
    displayedRecord?.deduction_details ?? displayedScorecard?.deduction_details ?? [];
  const deductionSourceLabel: Record<string, string> = {
    defender_static: 'Chữ ký tĩnh Defender (EID 1116/1117)',
    behavioral_telemetry: 'Hành vi bộ nhớ (Defender / AMSI)',
    c2_callback: 'Kênh C2 callback',
  };

  const effectiveBestScore = (function () {
    const scoresFromHistory = history.map((h) => h.scorecard?.total_weighted_score ?? 0);
    const currentVal = currentScorecard?.total_weighted_score ?? 0;
    return Math.max(bestScore ?? 0, currentVal, ...scoresFromHistory, 0);
  })();

  const isScoreMet = currentScoreVal >= targetScore;
  const isCallbackMet = callbackScore >= 80;
  const isConverged = isScoreMet && isCallbackMet;

  const dynamicPenalties: { name: string; points: string; source?: string; detail?: string }[] = [];
  if (deductionDetails.length > 0) {
    for (const d of deductionDetails) {
      dynamicPenalties.push({
        name: deductionSourceLabel[d.source] ?? d.source,
        points: `-${d.points_lost.toFixed(1)}đ`,
        source: d.source,
        detail: d.detail,
      });
    }
  } else {
    if (staticScore < 100) {
      const lostWeighted = (100 - staticScore) * 0.25;
      dynamicPenalties.push({
        name: 'Chữ ký tĩnh Defender (EID 1116/1117)',
        points: `-${lostWeighted.toFixed(1)}đ`,
        detail: `S_static đạt ${staticScore.toFixed(0)}/100đ (mất ${lostWeighted.toFixed(1)}đ trọng số)`,
      });
    }
    if (behaviorScore < 100) {
      const lostWeighted = (100 - behaviorScore) * 0.5;
      dynamicPenalties.push({
        name: 'Hành vi bộ nhớ (Defender / AMSI)',
        points: `-${lostWeighted.toFixed(1)}đ`,
        detail: `S_behavior đạt ${behaviorScore.toFixed(0)}/100đ (mất ${lostWeighted.toFixed(1)}đ trọng số)`,
      });
    }
    if (callbackScore < 100) {
      const lostWeighted = (100 - callbackScore) * 0.25;
      dynamicPenalties.push({
        name: callbackScore === 0 ? 'Kênh C2 không phản hồi' : 'Kênh C2 ngắt kết nối sớm',
        points: `-${lostWeighted.toFixed(1)}đ`,
        detail: `S_callback đạt ${callbackScore.toFixed(0)}/100đ (mất ${lostWeighted.toFixed(1)}đ trọng số)`,
      });
    }
  }

  return (
    <div
      className={clsx(
        'flex-1 flex flex-col min-h-0 bg-[#FAFAFA] dark:bg-[#09090B] font-sans text-zinc-900 dark:text-zinc-100',
        isA4Mode ? 'overflow-visible' : 'overflow-y-auto'
      )}
    >
      {/* 1. Dải chỉ số đầu trang */}
      <div
        className={clsx(
          'grid divide-x divide-zinc-200/90 dark:divide-zinc-800 border-b border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-[#111114] shrink-0',
          isA4Mode && a4Width === 'compact'
            ? 'grid-cols-2 divide-y'
            : 'grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0'
        )}
      >
        <div className="px-4 py-2.5">
          <div className="text-xs font-sans font-medium text-zinc-600 dark:text-zinc-400 uppercase tracking-wider">
            Điểm vòng #<span className="font-mono tabular-nums">{(selectedIteration ?? currentIteration) || 1}</span>
          </div>
          <div className="flex items-baseline gap-1 mt-0.5">
            <span className="text-xl font-bold font-mono text-zinc-950 dark:text-zinc-50 tabular-nums">
              {currentScoreVal.toFixed(1)}
            </span>
            <span className="text-xs font-sans text-zinc-600 dark:text-zinc-400">/ 100 đ</span>
          </div>
        </div>

        <div className="px-4 py-2.5">
          <div className="text-xs font-sans font-medium text-zinc-600 dark:text-zinc-400 uppercase tracking-wider">
            Cao nhất / Ngưỡng dừng (τ)
          </div>
          <div className="flex items-baseline gap-1 mt-0.5">
            <span
              className={clsx(
                'text-xl font-bold font-mono tabular-nums',
                effectiveBestScore >= targetScore
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-zinc-950 dark:text-zinc-50'
              )}
            >
              {effectiveBestScore.toFixed(1)}
            </span>
            <span className="text-xs font-sans text-zinc-600 dark:text-zinc-400">/ {targetScore.toFixed(0)} đ</span>
          </div>
        </div>

        <div className="px-4 py-2.5">
          <div className="text-xs font-sans font-medium text-zinc-600 dark:text-zinc-400 uppercase tracking-wider">
            Trạng thái hội tụ
          </div>
          <div className="flex items-center gap-1.5 mt-1 text-xs font-medium font-sans">
            <span
              aria-hidden="true"
              className={clsx(
                'w-2 h-2 rounded-full shrink-0',
                isConverged ? 'bg-emerald-600 dark:bg-emerald-400' : 'bg-amber-600 dark:bg-amber-400'
              )}
            />
            <span className={isConverged ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-zinc-700 dark:text-zinc-300'}>
              {isConverged ? `Đạt điều kiện dừng (≥${targetScore.toFixed(0)}đ & C2 ổn định)` : 'Đang tối ưu cấu hình'}
            </span>
          </div>
        </div>

        <div className="px-4 py-2.5">
          <div className="text-xs font-sans font-medium text-zinc-600 dark:text-zinc-400 uppercase tracking-wider">
            Trọng số hàm mục tiêu
          </div>
          <div className="text-xs text-zinc-800 dark:text-zinc-200 mt-1 font-sans">
            <span className="font-mono tabular-nums">0.25</span> Tĩnh · <span className="font-mono tabular-nums">0.50</span> Hành vi · <span className="font-mono tabular-nums">0.25</span> C2
          </div>
        </div>
      </div>

      {/* Không gian nội dung */}
      <div className={clsx(isA4Mode ? 'p-2.5 space-y-2.5' : 'p-3 space-y-3')}>
        {/* 2. Khu vực biểu đồ & phân rã điểm */}
        {showChartSection && (
        <div
          className={clsx(
            'surface-panel rounded-lg overflow-hidden grid divide-zinc-200/90 dark:divide-zinc-800',
            stackChartBreakdown
              ? 'grid-cols-1 divide-y'
              : 'grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x min-h-[360px]'
          )}
        >
          <div className={clsx('p-4 flex flex-col bg-white dark:bg-[#111114]', stackChartBreakdown ? '' : 'lg:col-span-8')}>
            <ScoreLineChart
              history={history}
              targetScore={targetScore}
              highlightIteration={selectedIteration}
            />
          </div>

          <div
            className={clsx(
              'p-4 flex flex-col justify-between bg-zinc-50/50 dark:bg-zinc-900/40',
              stackChartBreakdown ? '' : 'lg:col-span-4'
            )}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-zinc-200/90 dark:border-zinc-800">
                <span className="text-xs font-semibold text-zinc-950 dark:text-zinc-50">
                  Phân rã điểm vòng #{(selectedIteration ?? currentIteration) || 1}
                </span>

                <div data-capture-hide="true" className="relative">
                  <button
                    type="button"
                    onClick={() => setShowFormulaPopover(!showFormulaPopover)}
                    aria-expanded={showFormulaPopover}
                    aria-label="Xem công thức hàm mục tiêu"
                    className="text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 cursor-pointer flex items-center gap-1 text-xs"
                    title="Xem công thức chi tiết"
                  >
                    <HelpCircle size={13} aria-hidden="true" />
                    <span>Hàm mục tiêu</span>
                  </button>

                  {showFormulaPopover && (
                    <div className="absolute right-0 top-full mt-1.5 w-76 max-w-[calc(100vw-2rem)] bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-700 rounded-lg shadow-xl p-3 text-xs font-sans text-zinc-700 dark:text-zinc-300 z-30">
                      <div className="font-semibold text-zinc-950 dark:text-zinc-50 mb-1">Công thức định lượng:</div>
                      <div className="font-mono text-xs bg-zinc-50 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 p-1.5 rounded mb-2 text-zinc-900 dark:text-zinc-100">
                        S<sub>total</sub> = 0.25·S<sub>static</sub> + 0.50·S<sub>behavior</sub> + 0.25·S<sub>callback</sub>
                      </div>
                      <ul className="space-y-1 text-zinc-600 dark:text-zinc-400 list-disc list-inside">
                        <li>S<sub>static</sub>: 100đ nếu Defender không phát hiện chữ ký tĩnh (EID 1116/1117).</li>
                        <li>S<sub>behavior</sub>: 100đ nếu vượt qua bộ quét hành vi bộ nhớ &amp; AMSI của Defender.</li>
                        <li>S<sub>callback</sub>: Kênh C2 duy trì ổn định ≥60s (100đ).</li>
                      </ul>
                    </div>
                  )}
                </div>
              </div>

              <div className={clsx(stackChartBreakdown ? 'grid grid-cols-1 sm:grid-cols-2 gap-4 items-start' : 'space-y-4')}>
                <div className="space-y-4">
                  {/* 3 thanh tiến độ */}
                  <div className="space-y-3 font-sans text-xs">
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-zinc-700 dark:text-zinc-300">S<sub>static</sub> · Chữ ký tĩnh (25%)</span>
                        <span className="font-bold text-zinc-950 dark:text-zinc-50 font-mono tabular-nums">
                          {staticScore.toFixed(1)}<span className="font-sans font-normal text-zinc-600 dark:text-zinc-400"> đ</span>
                        </span>
                      </div>
                      <div className="h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                        <div className="h-full bg-emerald-600 dark:bg-emerald-500 rounded-full" style={{ width: `${staticScore}%` }} />
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-zinc-700 dark:text-zinc-300">S<sub>behavior</sub> · Hành vi bộ nhớ (50%)</span>
                        <span className="font-bold text-zinc-950 dark:text-zinc-50 font-mono tabular-nums">
                          {behaviorScore.toFixed(1)}<span className="font-sans font-normal text-zinc-600 dark:text-zinc-400"> đ</span>
                        </span>
                      </div>
                      <div className="h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                        <div className="h-full bg-amber-600 dark:bg-amber-500 rounded-full" style={{ width: `${behaviorScore}%` }} />
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-zinc-700 dark:text-zinc-300">S<sub>callback</sub> · Ổn định C2 (25%)</span>
                        <span className="font-bold text-zinc-950 dark:text-zinc-50 font-mono tabular-nums">
                          {callbackScore.toFixed(1)}<span className="font-sans font-normal text-zinc-600 dark:text-zinc-400"> đ</span>
                        </span>
                      </div>
                      <div className="h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                        <div className="h-full bg-indigo-600 dark:bg-indigo-500 rounded-full" style={{ width: `${callbackScore}%` }} />
                      </div>
                    </div>
                  </div>

                  {/* Danh sách khoản trừ điểm động */}
                  <div className="pt-3 border-t border-zinc-200/90 dark:border-zinc-800 space-y-1.5 font-sans">
                    <span className="text-xs font-sans text-zinc-600 dark:text-zinc-400 uppercase tracking-wider block font-medium">
                      Khoản trừ vòng #{(selectedIteration ?? currentIteration) || 1}:
                    </span>

                    {dynamicPenalties.length === 0 ? (
                      <div className="text-xs text-emerald-700 dark:text-emerald-400 font-medium flex items-center gap-1.5 pt-1 font-sans">
                        <CheckCircle2 size={13} aria-hidden="true" />
                        <span>Không ghi nhận cảnh báo trừ điểm ở vòng này.</span>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        {dynamicPenalties.map((p, idx) => (
                          <div
                            key={idx}
                            title={p.detail ?? p.name}
                            className="flex items-center justify-between text-xs py-1.5 px-2.5 rounded bg-white dark:bg-[#111114] border border-zinc-200/90 dark:border-zinc-800 font-sans gap-2"
                          >
                            <span className="text-zinc-800 dark:text-zinc-200">{p.name}</span>
                            <span className="text-red-700 dark:text-red-400 font-semibold shrink-0 font-mono tabular-nums">{p.points}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Stage checkpoints */}
                <div className={clsx(stackChartBreakdown ? '' : 'pt-3 border-t border-zinc-200/90 dark:border-zinc-800')}>
                  <span className="text-xs font-sans text-zinc-600 dark:text-zinc-400 uppercase tracking-wider block font-medium mb-1.5">
                    Stage checkpoints — slot 1→4:
                  </span>
                  <div className="overflow-x-auto border border-zinc-200/80 dark:border-zinc-800 rounded-md bg-white dark:bg-[#111114]">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-zinc-50/90 dark:bg-zinc-900 border-b border-zinc-200/80 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 font-sans">
                          <th className="py-1.5 px-2 text-left font-medium">Stage</th>
                          <th className="py-1.5 px-2 text-left font-medium">Slot</th>
                          <th className="py-1.5 px-2 text-center font-medium">Kết quả</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                        {STAGE_ORDER.map((stage) => {
                          const outcome = stageOutcomes[stage] ?? 'NOT_REACHED';
                          const meta = stageMeta[outcome] ?? stageMeta.NOT_REACHED;
                          const isLocked = (displayedRecord?.locked_slots ?? []).includes(
                            stage.replace('STAGE_', 'slot_').toLowerCase()
                          );
                          return (
                            <tr key={stage} title={meta.meaning} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/60">
                              <td className="py-1.5 px-2 font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                                {stage.replace('STAGE_', 'S')}
                              </td>
                              <td className="py-1.5 px-2 text-zinc-600 dark:text-zinc-400 font-sans">{STAGE_SLOT[stage]}</td>
                              <td className="py-1.5 px-2 text-center">
                                <span className={clsx('inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-mono tabular-nums text-xs', meta.cls)}>
                                  <span>{meta.symbol}</span>
                                  <span className="font-sans font-medium">{meta.label}</span>
                                  {isLocked && (
                                    <Lock
                                      size={11}
                                      className="text-emerald-700 dark:text-emerald-400 shrink-0"
                                      aria-label="Đã khóa"
                                    />
                                  )}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <div className="mt-1.5 text-xs text-zinc-600 dark:text-zinc-400 font-sans leading-relaxed">
                    SKIPPED = không áp dụng evasion (vanilla) — khác FAILED (tactic thật thất bại). Biểu tượng khóa = slot đã pass &amp; cố định.
                  </div>
                </div>
              </div>
            </div>

            <div className="text-xs font-sans text-zinc-600 dark:text-zinc-400 pt-2.5 mt-3 border-t border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between">
              <span>Điểm hợp thành (S<sub>total</sub>):</span>
              <strong className="text-zinc-950 dark:text-zinc-50 font-mono font-bold tabular-nums">{currentScoreVal.toFixed(1)} đ</strong>
            </div>
          </div>
        </div>
        )}

        {/* 3. Ma trận Biến thiên Cấu hình 4-Slot */}
        {showMatrixSection && (
        <EvolutionGenomeMatrix
          history={history}
          selectedIteration={selectedIteration}
          onSelectIteration={onSelectIteration}
          targetScore={targetScore}
        />
        )}

        {/* 4. Khu vực dưới — Bảng kết quả chi tiết từng vòng */}
        {showMatrixSection && (
        <div className={clsx('surface-panel rounded-lg flex flex-col', isA4Mode ? 'p-3' : 'p-4')}>
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-2 border-b border-zinc-200/90 dark:border-zinc-800">
            <span className="text-xs font-semibold text-zinc-950 dark:text-zinc-50">
              Bảng tổng hợp kết quả thực nghiệm qua các vòng lặp
            </span>
            <span data-capture-hide="true" className="text-xs font-sans text-zinc-600 dark:text-zinc-400">
              Chọn một dòng để đối chiếu chi tiết điểm thành phần
            </span>
          </div>

          {history.length === 0 ? (
            <div className="py-12 text-center text-zinc-600 dark:text-zinc-400 font-sans text-xs">
              Chưa có vòng lặp nào hoàn tất.
            </div>
          ) : (
            <div className={clsx('border border-zinc-200/80 dark:border-zinc-800 rounded-md', isA4Mode ? 'overflow-visible' : 'overflow-x-auto')}>
              <table className={clsx('w-full text-left border-collapse', isA4Mode ? 'min-w-0 text-[0.7rem]' : 'min-w-[760px] text-xs')}>
                <thead className={clsx('sticky top-0 bg-zinc-50/95 dark:bg-zinc-900 border-b border-zinc-200/90 dark:border-zinc-800 font-sans text-zinc-600 dark:text-zinc-400', isA4Mode ? 'text-[0.7rem]' : 'text-xs')}>
                  <tr>
                    <th className={clsx('font-medium', isA4Mode ? 'py-1.5 px-[5px]' : 'py-2 px-2')}>Vòng</th>
                    <th className={clsx('font-medium whitespace-normal leading-tight', isA4Mode ? 'py-1.5 px-[5px]' : 'py-2 px-2')}>Slot</th>
                    <th className={clsx('font-medium', isA4Mode ? 'py-1.5 px-[5px]' : 'py-2 px-2')}>Kỹ thuật</th>
                    <th className={clsx('font-medium text-center whitespace-normal leading-tight', isA4Mode ? 'py-1.5 px-[5px]' : 'py-2 px-2')} title="Kết quả checkpoint từng stage: ✓ pass · ✗ fail · – skipped · · chưa chạy">
                      Stages S1→S4
                    </th>
                    <th className={clsx('text-right font-mono font-medium', isA4Mode ? 'py-1.5 px-[5px]' : 'py-2 px-2')}>S<sub>static</sub></th>
                    <th className={clsx('text-right font-mono font-medium', isA4Mode ? 'py-1.5 px-[5px]' : 'py-2 px-2')}>S<sub>beh</sub></th>
                    <th className={clsx('text-right font-mono font-medium', isA4Mode ? 'py-1.5 px-[5px]' : 'py-2 px-2')}>S<sub>c2</sub></th>
                    <th className={clsx('text-right font-mono font-semibold text-zinc-950 dark:text-zinc-100', isA4Mode ? 'py-1.5 px-[5px]' : 'py-2 px-2')}>S<sub>total</sub></th>
                    <th className={clsx('text-center font-medium whitespace-normal leading-tight', isA4Mode ? 'py-1.5 px-[5px]' : 'py-2 px-2')}>Phát hiện</th>
                    <th className={clsx('font-medium', isA4Mode ? 'py-1.5 px-[5px]' : 'py-2 px-2')}>Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 font-mono bg-white dark:bg-[#111114]">
                  {history.map((record) => {
                    const isSelected = selectedIteration === record.iteration;
                    const isPass = record.scorecard.total_weighted_score >= targetScore;

                    return (
                      <tr
                        key={record.iteration}
                        onClick={() => onSelectIteration(record.iteration)}
                        className={clsx(
                          'transition-colors cursor-pointer',
                          isA4Mode ? 'text-[0.7rem]' : 'text-xs',
                          isSelected
                            ? 'bg-blue-50/70 dark:bg-blue-950/45 font-semibold'
                            : 'hover:bg-zinc-50/80 dark:hover:bg-zinc-900/60'
                        )}
                      >
                        <td className={clsx('font-bold text-zinc-950 dark:text-zinc-50 tabular-nums', isA4Mode ? 'py-1.5 px-[5px]' : 'py-2 px-2')}>
                          #{record.iteration}
                        </td>
                        <td className={clsx('text-zinc-700 dark:text-zinc-300 font-sans whitespace-nowrap', isA4Mode ? 'py-1.5 px-[5px]' : 'py-2 px-2')}>
                          {record.mutated_slot ? record.mutated_slot.replace('_', ' ').toUpperCase() : 'SLOT 1'}
                        </td>
                        <td className={clsx('text-zinc-900 dark:text-zinc-100 font-medium break-words', isA4Mode ? 'py-1.5 px-[5px]' : 'py-2 px-2')}>
                          {record.selected_tactic}
                        </td>
                        <td className={clsx(isA4Mode ? 'py-1.5 px-[4px]' : 'py-2 px-2')}>
                          {(() => {
                            const rowOutcomes = deriveStageOutcomes(record);
                            return (
                              <div className="flex items-center justify-center gap-0.5">
                                {STAGE_ORDER.map((stage) => {
                                  const outcome = rowOutcomes[stage] ?? 'NOT_REACHED';
                                  const meta = stageMeta[outcome] ?? stageMeta.NOT_REACHED;
                                  const isLocked = (record.locked_slots ?? []).includes(
                                    stage.replace('STAGE_', 'slot_').toLowerCase()
                                  );
                                  return (
                                    <span
                                      key={stage}
                                      title={`${stage.replace('STAGE_', 'S')}: ${meta.label} — ${meta.meaning}${isLocked ? ' (Đã khóa)' : ''}`}
                                      className={clsx(
                                        'inline-flex items-center justify-center gap-0.5 rounded border font-mono font-semibold',
                                        isA4Mode ? 'min-w-[1.2rem] px-[3px] py-[2px] text-[0.65rem]' : 'min-w-[1.35rem] px-1 py-0.5 text-xs',
                                        meta.cls
                                      )}
                                    >
                                      <span>{meta.symbol}</span>
                                      {isLocked && <Lock size={9} aria-label="Đã khóa" />}
                                    </span>
                                  );
                                })}
                              </div>
                            );
                          })()}
                        </td>
                        <td className={clsx('text-right text-zinc-700 dark:text-zinc-300 tabular-nums', isA4Mode ? 'py-1.5 px-[5px]' : 'py-2 px-2')}>
                          {record.scorecard.static_evasion_score.toFixed(1)}
                        </td>
                        <td className={clsx('text-right text-zinc-700 dark:text-zinc-300 tabular-nums', isA4Mode ? 'py-1.5 px-[5px]' : 'py-2 px-2')}>
                          {record.scorecard.behavioral_stealth_score.toFixed(1)}
                        </td>
                        <td className={clsx('text-right text-zinc-700 dark:text-zinc-300 tabular-nums', isA4Mode ? 'py-1.5 px-[5px]' : 'py-2 px-2')}>
                          {record.scorecard.callback_stability_score.toFixed(1)}
                        </td>
                        <td className={clsx('text-right font-bold tabular-nums', isA4Mode ? 'py-1.5 px-[5px]' : 'py-2 px-2')}>
                          <span className={isPass ? 'text-emerald-700 dark:text-emerald-400' : 'text-zinc-950 dark:text-zinc-50'}>
                            {record.scorecard.total_weighted_score.toFixed(1)}
                          </span>
                        </td>
                        <td className={clsx('text-center text-zinc-600 dark:text-zinc-400 tabular-nums', isA4Mode ? 'py-1.5 px-[5px]' : 'py-2 px-2')}>
                          {record.time_to_detect_seconds !== null && record.time_to_detect_seconds !== undefined
                            ? `${record.time_to_detect_seconds.toFixed(1)}s`
                            : '—'}
                        </td>
                        <td className={clsx('font-sans', isA4Mode ? 'py-1.5 px-[5px] whitespace-normal break-words leading-tight' : 'py-2 px-2 whitespace-nowrap')}>
                          <span
                            className={clsx(
                              'font-medium',
                              isA4Mode ? 'text-[0.7rem]' : 'text-xs',
                              record.classification_status === 'Callback_Established'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-zinc-700 dark:text-zinc-300'
                            )}
                          >
                            {record.classification_status === 'Callback_Established' ? '● C2 ổn định' : record.classification_status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        )}
      </div>
    </div>
  );
}
