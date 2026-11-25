import { useState, useMemo } from 'react';
import { HelpCircle, CheckCircle2 } from 'lucide-react';
import { ScoreLineChart } from '../components/scorecard/ScoreLineChart';
import { EvolutionGenomeMatrix } from '../components/scorecard/EvolutionGenomeMatrix';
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

// Per-stage outcome deduction / fallback derivation
export function deriveStageOutcomes(record?: IterationRecord | null): Record<string, string> {
  if (record?.stage_outcomes && Object.keys(record.stage_outcomes).length > 0) {
    return record.stage_outcomes;
  }
  const outcomes: Record<string, string> = {
    STAGE_1: 'NOT_REACHED',
    STAGE_2: 'NOT_REACHED',
    STAGE_3: 'NOT_REACHED',
    STAGE_4: 'NOT_REACHED',
  };
  const locked = record?.locked_slots || [];
  if (!record || (!record.scorecard && !record.classification_status)) {
    if (locked.includes('slot_1')) outcomes.STAGE_1 = 'PASSED';
    if (locked.includes('slot_2')) outcomes.STAGE_2 = 'PASSED';
    if (locked.includes('slot_3')) outcomes.STAGE_3 = 'PASSED';
    if (locked.includes('slot_4')) outcomes.STAGE_4 = 'PASSED';
    return outcomes;
  }

  const fs = record.furthest_stage || '';
  const status = record.classification_status || '';
  const staticScore = record.scorecard?.static_evasion_score ?? 0;
  const behaviorScore = record.scorecard?.behavioral_stealth_score ?? 0;
  const callbackScore = record.scorecard?.callback_stability_score ?? 0;

  if (fs === 'STAGE_4_PASSED' || callbackScore >= 80 || status === 'Callback_Established') {
    outcomes.STAGE_1 = 'PASSED';
    outcomes.STAGE_2 = 'PASSED';
    outcomes.STAGE_3 = 'PASSED';
    outcomes.STAGE_4 = 'PASSED';
  } else if (fs === 'STAGE_3_PASSED' || (behaviorScore > 50 && staticScore >= 100)) {
    outcomes.STAGE_1 = 'PASSED';
    outcomes.STAGE_2 = 'PASSED';
    outcomes.STAGE_3 = 'PASSED';
    outcomes.STAGE_4 = status === 'Behavioral_Alert' ? 'FAILED' : 'NOT_REACHED';
  } else if (fs === 'STAGE_2_PASSED' || (behaviorScore > 0 && staticScore >= 100)) {
    outcomes.STAGE_1 = 'PASSED';
    outcomes.STAGE_2 = 'PASSED';
    outcomes.STAGE_3 = 'FAILED';
    outcomes.STAGE_4 = 'NOT_REACHED';
  } else if (fs === 'STAGE_1_PASSED' || staticScore >= 100 || locked.includes('slot_1')) {
    outcomes.STAGE_1 = 'PASSED';
    outcomes.STAGE_2 = status === 'Static_Blocked' ? 'NOT_REACHED' : 'FAILED';
    outcomes.STAGE_3 = 'NOT_REACHED';
    outcomes.STAGE_4 = 'NOT_REACHED';
  } else if (status === 'Static_Blocked' || fs === 'BUILD_FAILED' || (record.scorecard && staticScore === 0 && status)) {
    outcomes.STAGE_1 = 'FAILED';
    outcomes.STAGE_2 = 'NOT_REACHED';
    outcomes.STAGE_3 = 'NOT_REACHED';
    outcomes.STAGE_4 = 'NOT_REACHED';
  } else {
    outcomes.STAGE_1 = locked.includes('slot_1') ? 'PASSED' : (staticScore > 0 ? 'PASSED' : 'SKIPPED');
    outcomes.STAGE_2 = locked.includes('slot_2') ? 'PASSED' : 'SKIPPED';
    outcomes.STAGE_3 = locked.includes('slot_3') ? 'PASSED' : 'SKIPPED';
    outcomes.STAGE_4 = locked.includes('slot_4') ? 'PASSED' : 'SKIPPED';
  }
  return outcomes;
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

  // Per-stage outcomes từ payload checkpoints (tự động suy luận nếu record chưa có field này)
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
    PASSED:      { symbol: '✓', cls: 'bg-emerald-100 text-emerald-700 border-emerald-200', label: 'PASSED',    meaning: 'Checkpoint pass — slot này đã vượt qua kiểm thử' },
    FAILED:      { symbol: '✗', cls: 'bg-red-100 text-red-700 border-red-200',             label: 'FAILED',    meaning: 'Tactic thật đã thử và thất bại' },
    SKIPPED:     { symbol: '–', cls: 'bg-zinc-100 text-zinc-500 border-zinc-200',          label: 'SKIPPED',   meaning: 'not_attempted — không có evasion nào được áp dụng (vanilla)' },
    ABORTED:     { symbol: '!', cls: 'bg-amber-100 text-amber-700 border-amber-200',       label: 'ABORTED',   meaning: 'Bị dừng giữa chừng (debugger/sandbox detect)' },
    NOT_REACHED: { symbol: '·', cls: 'bg-zinc-50 text-zinc-300 border-zinc-200',           label: 'NOT_REACHED', meaning: 'Pipeline dừng trước khi tới stage này' },
  };

  // Khoản trừ điểm — ưu tiên deduction_details thật từ scoring engine
  // (truy vết được nguồn: Defender tĩnh EID 1116/1117 / Defender hành vi bộ nhớ & AMSI / Kênh C2)
  const deductionDetails =
    displayedRecord?.deduction_details ?? displayedScorecard?.deduction_details ?? [];
  const deductionSourceLabel: Record<string, string> = {
    defender_static: 'Chữ ký tĩnh Defender (EID 1116/1117)',
    behavioral_telemetry: 'Hành vi bộ nhớ (Defender / AMSI)',
    c2_callback: 'Kênh C2 callback',
  };

  // Effective Best Score calculation
  const effectiveBestScore = (function() {
    const scoresFromHistory = history.map((h) => h.scorecard?.total_weighted_score ?? 0);
    const currentVal = currentScorecard?.total_weighted_score ?? 0;
    return Math.max(bestScore ?? 0, currentVal, ...scoresFromHistory, 0);
  })();

  // Stopping Criteria Check
  const isScoreMet = currentScoreVal >= targetScore;
  const isCallbackMet = callbackScore >= 80;
  const isConverged = isScoreMet && isCallbackMet;

  // Dynamic Penalties Calculation for the selected round
  // Chuẩn hóa tính toán khoản trừ theo đúng trọng số tổng hợp:
  // w_static = 0.25 (25%), w_behavior = 0.50 (50%), w_callback = 0.25 (25%)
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
    // Fallback khi session cũ chưa có deduction_details:
    // Tính toán theo đúng điểm trọng số bị mất (weighted points lost) trên thang điểm 100 tổng
    if (staticScore < 100) {
      const lostWeighted = (100 - staticScore) * 0.25;
      dynamicPenalties.push({
        name: 'Chữ ký tĩnh Defender (EID 1116/1117)',
        points: `-${lostWeighted.toFixed(1)}đ`,
        detail: `S_static đạt ${staticScore.toFixed(0)}/100đ (mất ${lostWeighted.toFixed(1)}đ trọng số)`,
      });
    }
    if (behaviorScore < 100) {
      const lostWeighted = (100 - behaviorScore) * 0.50;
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
    <div className="flex-1 flex flex-col min-h-0 bg-[#FAFAFA] overflow-y-auto font-sans text-zinc-900">
      {/* 1. Dải chỉ số đầu trang */}
      <div className="grid grid-cols-2 md:grid-cols-4 divide-x divide-zinc-200/90 border-b border-zinc-200/90 bg-white shrink-0">
        {/* Ô 1: Điểm vòng chọn */}
        <div className="px-4 py-2.5">
          <div className="text-[11px] font-sans font-medium text-zinc-500 uppercase tracking-wider">
            Điểm vòng #<span className="font-mono tabular-nums">{(selectedIteration ?? currentIteration) || 1}</span>
          </div>
          <div className="flex items-baseline gap-1 mt-0.5">
            <span className="text-xl font-bold font-mono text-zinc-950 tabular-nums">
              {currentScoreVal.toFixed(1)}
            </span>
            <span className="text-xs font-sans text-zinc-400">/ 100 đ</span>
          </div>
        </div>

        {/* Ô 2: Cao nhất / Ngưỡng dừng 80.0 */}
        <div className="px-4 py-2.5">
          <div className="text-[11px] font-sans font-medium text-zinc-500 uppercase tracking-wider">
            Cao nhất / Ngưỡng dừng (τ)
          </div>
          <div className="flex items-baseline gap-1 mt-0.5">
            <span className={clsx('text-xl font-bold font-mono tabular-nums', effectiveBestScore >= targetScore ? 'text-emerald-600' : 'text-zinc-950')}>
              {effectiveBestScore.toFixed(1)}
            </span>
            <span className="text-xs font-sans text-zinc-400">/ {targetScore.toFixed(0)} đ</span>
          </div>
        </div>

        {/* Ô 3: Điều kiện dừng */}
        <div className="px-4 py-2.5">
          <div className="text-[11px] font-sans font-medium text-zinc-500 uppercase tracking-wider">
            Trạng thái hội tụ
          </div>
          <div className="flex items-center gap-1.5 mt-1 text-xs font-medium font-sans">
            <span className={clsx('w-2 h-2 rounded-full shrink-0', isConverged ? 'bg-emerald-500' : 'bg-amber-500')} />
            <span className={isConverged ? 'text-emerald-700 font-semibold' : 'text-zinc-600'}>
              {isConverged ? `Đạt điều kiện dừng (≥${targetScore.toFixed(0)}đ & C2 ổn định)` : 'Đang tối ưu cấu hình'}
            </span>
          </div>
        </div>

        {/* Ô 4: Trọng số */}
        <div className="px-4 py-2.5">
          <div className="text-[11px] font-sans font-medium text-zinc-500 uppercase tracking-wider">
            Trọng số hàm mục tiêu
          </div>
          <div className="text-xs text-zinc-700 mt-1 font-sans">
            <span className="font-mono tabular-nums">0.25</span> Tĩnh · <span className="font-mono tabular-nums">0.50</span> Hành vi · <span className="font-mono tabular-nums">0.25</span> C2
          </div>
        </div>
      </div>

      {/* Không gian nội dung dạng thẻ nổi trên nền #FAFAFA */}
      <div className="p-3 space-y-3">
        {/* 2. Khu vực biểu đồ & phân rã điểm */}
        <div className="surface-panel rounded-lg overflow-hidden grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-zinc-200/90 min-h-[340px]">
          {/* Cột trái (8/12 — Biểu đồ Recharts) */}
          <div className="lg:col-span-8 p-4 flex flex-col bg-white">
            <ScoreLineChart
              history={history}
              targetScore={targetScore}
              highlightIteration={selectedIteration}
            />
          </div>

          {/* Cột phải (4/12 — Phân rã điểm thành phần) */}
          <div className="lg:col-span-4 p-4 flex flex-col justify-between bg-zinc-50/40">
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-zinc-200/90">
                <span className="text-xs font-semibold text-zinc-900">
                  Phân rã điểm vòng #{(selectedIteration ?? currentIteration) || 1}
                </span>

                {/* Nút Popover công thức */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowFormulaPopover(!showFormulaPopover)}
                    className="text-zinc-500 hover:text-zinc-900 cursor-pointer flex items-center gap-1 text-[11px]"
                    title="Xem công thức chi tiết"
                  >
                    <HelpCircle size={13} />
                    <span>Hàm mục tiêu</span>
                  </button>

                  {showFormulaPopover && (
                    <div className="absolute right-0 top-full mt-1.5 w-76 bg-white border border-zinc-200 rounded-lg shadow-lg p-3 text-[11px] font-sans text-zinc-600 z-30">
                      <div className="font-semibold text-zinc-900 mb-1">Công thức định lượng:</div>
                      <div className="font-mono text-[10.5px] bg-zinc-50 border border-zinc-200/80 p-1.5 rounded mb-2 text-zinc-800">
                        S<sub>total</sub> = 0.25·S<sub>static</sub> + 0.50·S<sub>behavior</sub> + 0.25·S<sub>callback</sub>
                      </div>
                      <ul className="space-y-1 text-zinc-500 list-disc list-inside">
                        <li>S<sub>static</sub>: 100đ nếu Defender không phát hiện chữ ký tĩnh (EID 1116/1117).</li>
                        <li>S<sub>behavior</sub>: 100đ nếu vượt qua bộ quét hành vi bộ nhớ & AMSI của Defender.</li>
                        <li>S<sub>callback</sub>: Kênh C2 duy trì ổn định ≥60s (100đ).</li>
                      </ul>
                    </div>
                  )}
                </div>
              </div>

              {/* 3 thanh ngang siêu mảnh */}
              <div className="space-y-3 font-sans text-xs">
                {/* S_static */}
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-zinc-600">S<sub>static</sub> · Chữ ký tĩnh (25%)</span>
                    <span className="font-bold text-zinc-900 font-mono tabular-nums">
                      {staticScore.toFixed(1)}<span className="font-sans font-normal text-zinc-500"> đ</span>
                    </span>
                  </div>
                  <div className="h-1.5 bg-zinc-200 rounded-full overflow-hidden">
                    <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${staticScore}%` }} />
                  </div>
                </div>

                {/* S_behavior */}
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-zinc-600">S<sub>behavior</sub> · Hành vi bộ nhớ (50%)</span>
                    <span className="font-bold text-zinc-900 font-mono tabular-nums">
                      {behaviorScore.toFixed(1)}<span className="font-sans font-normal text-zinc-500"> đ</span>
                    </span>
                  </div>
                  <div className="h-1.5 bg-zinc-200 rounded-full overflow-hidden">
                    <div className="h-full bg-amber-600 rounded-full" style={{ width: `${behaviorScore}%` }} />
                  </div>
                </div>

                {/* S_callback */}
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-zinc-600">S<sub>callback</sub> · Ổn định C2 (25%)</span>
                    <span className="font-bold text-zinc-900 font-mono tabular-nums">
                      {callbackScore.toFixed(1)}<span className="font-sans font-normal text-zinc-500"> đ</span>
                    </span>
                  </div>
                  <div className="h-1.5 bg-zinc-200 rounded-full overflow-hidden">
                    <div className="h-full bg-indigo-600 rounded-full" style={{ width: `${callbackScore}%` }} />
                  </div>
                </div>
              </div>

              {/* Bảng trạng thái từng stage từ payload checkpoints — Luôn luôn hiển thị */}
              <div className="pt-3 border-t border-zinc-200/90">
                <span className="text-[11px] font-sans text-zinc-500 uppercase tracking-wider block font-medium mb-1.5">
                  Stage checkpoints — slot 1→4:
                </span>
                <div className="border border-zinc-200/80 rounded-md overflow-hidden bg-white">
                  <table className="w-full text-[11px]">
                    <thead>
                      <tr className="bg-zinc-50/90 border-b border-zinc-200/80 text-zinc-500 font-sans">
                        <th className="py-1 px-2 text-left font-medium">Stage</th>
                        <th className="py-1 px-2 text-left font-medium">Slot</th>
                        <th className="py-1 px-2 text-center font-medium">Kết quả</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {STAGE_ORDER.map((stage) => {
                        const outcome = stageOutcomes[stage] ?? 'NOT_REACHED';
                        const meta = stageMeta[outcome] ?? stageMeta.NOT_REACHED;
                        const isLocked = (displayedRecord?.locked_slots ?? []).includes(
                          stage.replace('STAGE_', 'slot_').toLowerCase()
                        );
                        return (
                          <tr key={stage} title={meta.meaning} className="hover:bg-zinc-50/60">
                            <td className="py-1 px-2 font-mono font-semibold text-zinc-800">
                              {stage.replace('STAGE_', 'S')}
                            </td>
                            <td className="py-1 px-2 text-zinc-500 font-sans">{STAGE_SLOT[stage]}</td>
                            <td className="py-1 px-2 text-center">
                              <span className={clsx('inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-mono tabular-nums', meta.cls)}>
                                <span>{meta.symbol}</span>
                                <span className="font-sans font-medium">{meta.label}</span>
                                {isLocked && <span className="text-emerald-600 font-sans">🔒</span>}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {/* chú thích trạng thái */}
                <div className="mt-1 text-[10px] text-zinc-400 font-sans leading-relaxed">
                  SKIPPED = stage chạy nhưng không áp dụng evasion (vanilla) — khác FAILED (tactic thật đã thử và thất bại). 🔒 = slot đã pass & khóa.
                </div>
              </div>

              {/* Danh sách khoản trừ điểm động — nguồn telemetry cụ thể từ backend */}
              <div className="pt-3 border-t border-zinc-200/90 space-y-1.5 font-sans">
                <span className="text-[11px] font-sans text-zinc-500 uppercase tracking-wider block font-medium">
                  Khoản trừ vòng #{(selectedIteration ?? currentIteration) || 1}:
                </span>

                {dynamicPenalties.length === 0 ? (
                  <div className="text-[11px] text-emerald-700 font-medium flex items-center gap-1.5 pt-1 font-sans">
                    <CheckCircle2 size={13} />
                    <span>Không ghi nhận cảnh báo trừ điểm ở vòng này.</span>
                  </div>
                ) : (
                  <div className="space-y-1">
                    {dynamicPenalties.map((p, idx) => (
                      <div key={idx} title={p.detail ?? p.name} className="flex items-center justify-between text-xs py-1 px-2 rounded bg-white border border-zinc-200/90 text-[11px] font-sans">
                        <span className="text-zinc-700 truncate max-w-[180px]">{p.name}</span>
                        <span className="text-red-600 font-semibold shrink-0 font-mono tabular-nums">{p.points}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="text-[11px] font-sans text-zinc-500 pt-2 border-t border-zinc-200/80 flex items-center justify-between">
              <span>Điểm hợp thành (S<sub>total</sub>):</span>
              <strong className="text-zinc-950 font-mono font-bold tabular-nums">{currentScoreVal.toFixed(1)} đ</strong>
            </div>
          </div>
        </div>

        {/* 3. Ma trận Biến thiên Cấu hình 4-Slot */}
        <EvolutionGenomeMatrix
          history={history}
          selectedIteration={selectedIteration}
          onSelectIteration={onSelectIteration}
          targetScore={targetScore}
        />

        {/* 4. Khu vực dưới — Bảng kết quả chi tiết từng vòng */}
        <div className="surface-panel rounded-lg p-4 flex flex-col">
          <div className="flex items-center justify-between pb-2.5 mb-2 border-b border-zinc-200/90">
            <span className="text-xs font-semibold text-zinc-900">
              Bảng tổng hợp kết quả thực nghiệm qua các vòng lặp
            </span>
            <span className="text-[11px] font-sans text-zinc-400">
              Chọn một dòng để đối chiếu chi tiết điểm thành phần
            </span>
          </div>

          {history.length === 0 ? (
            <div className="py-12 text-center text-zinc-400 font-sans text-xs">
              Chưa có vòng lặp nào hoàn tất.
            </div>
          ) : (
            <div className="overflow-x-auto border border-zinc-200/80 rounded-md">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="sticky top-0 bg-zinc-50/90 border-b border-zinc-200/90 font-sans text-[11px] text-zinc-500">
                  <tr>
                    <th className="py-2 px-3 w-16 font-medium">Vòng</th>
                    <th className="py-2 px-2.5 font-medium">Slot điều chỉnh</th>
                    <th className="py-2 px-2.5 font-medium">Kỹ thuật lựa chọn</th>
                    <th className="py-2 px-2.5 font-medium text-center" title="Kết quả checkpoint từng stage: ✓ pass · ✗ fail · – skipped (không áp dụng evasion) · · chưa chạy">Stages S1→S4</th>
                    <th className="py-2 px-3 text-right font-mono font-medium">S<sub>static</sub></th>
                    <th className="py-2 px-3 text-right font-mono font-medium">S<sub>behavior</sub></th>
                    <th className="py-2 px-3 text-right font-mono font-medium">S<sub>callback</sub></th>
                    <th className="py-2 px-3 text-right font-mono font-semibold text-zinc-900">S<sub>total</sub></th>
                    <th className="py-2 px-3 text-center font-medium">Thời gian phát hiện</th>
                    <th className="py-2 px-3 font-medium">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 font-mono bg-white">
                  {history.map((record) => {
                    const isSelected = selectedIteration === record.iteration;
                    const isPass = record.scorecard.total_weighted_score >= targetScore;

                    return (
                      <tr
                        key={record.iteration}
                        onClick={() => onSelectIteration(record.iteration)}
                        className={clsx(
                          'transition-colors cursor-pointer text-xs',
                          isSelected ? 'bg-blue-50/60 font-semibold' : 'hover:bg-zinc-50/80'
                        )}
                      >
                        <td className="py-2.5 px-3 font-bold text-zinc-900 tabular-nums">
                          #{record.iteration}
                        </td>
                        <td className="py-2.5 px-2.5 text-zinc-600 font-sans">
                          {record.mutated_slot ? record.mutated_slot.replace('_', ' ').toUpperCase() : 'SLOT 1'}
                        </td>
                        <td className="py-2.5 px-2.5 text-zinc-800 font-medium">
                          {record.selected_tactic}
                        </td>
                        <td className="py-2.5 px-2.5">
                          {(() => {
                            const rowOutcomes = deriveStageOutcomes(record);
                            return (
                              <div className="flex items-center justify-center gap-1">
                                {STAGE_ORDER.map((stage) => {
                                  const outcome = rowOutcomes[stage] ?? 'NOT_REACHED';
                                  const meta = stageMeta[outcome] ?? stageMeta.NOT_REACHED;
                                  const isLocked = (record.locked_slots ?? []).includes(
                                    stage.replace('STAGE_', 'slot_').toLowerCase()
                                  );
                                  return (
                                    <span
                                      key={stage}
                                      title={`${stage.replace('STAGE_', 'S')}: ${meta.label} — ${meta.meaning}${isLocked ? ' (Đã khóa 🔒)' : ''}`}
                                      className={clsx(
                                        'inline-flex items-center justify-center min-w-[20px] h-5 px-1 rounded border text-[10px] font-mono font-semibold',
                                        meta.cls
                                      )}
                                    >
                                      <span>{meta.symbol}</span>
                                      {isLocked && <span className="text-[9px] ml-0.5">🔒</span>}
                                    </span>
                                  );
                                })}
                              </div>
                            );
                          })()}
                        </td>
                        <td className="py-2.5 px-3 text-right text-zinc-600 tabular-nums">
                          {record.scorecard.static_evasion_score.toFixed(1)}
                        </td>
                        <td className="py-2.5 px-3 text-right text-zinc-600 tabular-nums">
                          {record.scorecard.behavioral_stealth_score.toFixed(1)}
                        </td>
                        <td className="py-2.5 px-3 text-right text-zinc-600 tabular-nums">
                          {record.scorecard.callback_stability_score.toFixed(1)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold tabular-nums">
                          <span className={isPass ? 'text-emerald-600' : 'text-zinc-950'}>
                            {record.scorecard.total_weighted_score.toFixed(1)}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center text-zinc-500 tabular-nums">
                          {record.time_to_detect_seconds !== null && record.time_to_detect_seconds !== undefined
                            ? `${record.time_to_detect_seconds.toFixed(1)}s`
                            : '—'}
                        </td>
                        <td className="py-2.5 px-3 font-sans">
                          <span
                            className={clsx(
                              'text-[11px] font-medium',
                              record.classification_status === 'Callback_Established'
                                ? 'text-emerald-700'
                                : 'text-zinc-600'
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
      </div>
    </div>
  );
}
