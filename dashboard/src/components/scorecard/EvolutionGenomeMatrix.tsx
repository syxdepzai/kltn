import { useState } from 'react';
import { GitBranch, Copy, Check, ChevronRight } from 'lucide-react';
import clsx from 'clsx';
import { useReportModeStore } from '../../store/reportModeStore';
import type { IterationRecord } from '../../store/campaignStore';

interface EvolutionGenomeMatrixProps {
  history: IterationRecord[];
  selectedIteration: number | null;
  onSelectIteration: (iter: number | null) => void;
  onInspectIteration?: (iter: number) => void;
  targetScore?: number;
}

interface SlotMeta {
  key: string;
  slotNumber: string;
  name: string;
  fallbackTactic: string;
}

const SLOTS_META: SlotMeta[] = [
  { key: 'slot_1', slotNumber: 'SLOT 1', name: 'Chữ ký tĩnh', fallbackTactic: 'SLOT_1_01' },
  { key: 'slot_2', slotNumber: 'SLOT 2', name: 'AMSI & ETW', fallbackTactic: 'SLOT_2_01' },
  { key: 'slot_3', slotNumber: 'SLOT 3', name: 'Syscall & Hook', fallbackTactic: 'SLOT_3_01' },
  { key: 'slot_4', slotNumber: 'SLOT 4', name: 'Tiêm tiến trình', fallbackTactic: 'SLOT_4_01' },
];

export function EvolutionGenomeMatrix({
  history,
  selectedIteration,
  onSelectIteration,
  onInspectIteration,
  targetScore = 80.0,
}: EvolutionGenomeMatrixProps) {
  const [copiedType, setCopiedType] = useState<'latex' | 'md' | null>(null);
  const isA4Mode = useReportModeStore((s) => s.isA4Mode);

  const sortedHistory = [...history].sort((a, b) => a.iteration - b.iteration);

  if (sortedHistory.length === 0) {
    return (
      <div className="p-8 text-center text-xs text-zinc-600 dark:text-zinc-400 surface-panel rounded-lg">
        Chưa có dữ liệu lịch sử các vòng lặp để lập ma trận đối chiếu cấu hình.
      </div>
    );
  }

  const getTacticId = (rec: IterationRecord, slotKey: string, fallback: string) => {
    const slotObj = (rec.slot_configuration as any)?.[slotKey];
    if (typeof slotObj === 'string') return slotObj;
    if (slotObj?.tactic_id) return slotObj.tactic_id;
    if (rec.mutated_slot === slotKey && rec.selected_tactic) return rec.selected_tactic;
    return fallback;
  };

  const copyLatex = () => {
    let latex = '\\begin{table}[htbp]\n\\centering\n\\caption{Ma trận biến thiên cấu hình 4-Slot qua các vòng lặp thực nghiệm}\n\\begin{tabular}{l' + 'c'.repeat(sortedHistory.length) + '}\n\\hline\n';
    latex += 'Slot & ' + sortedHistory.map((r) => `Vòng \\#${r.iteration}`).join(' & ') + ' \\\\\n\\hline\n';

    SLOTS_META.forEach((sm) => {
      const escapedSlotName = sm.name.replace(/_/g, '\\_');
      latex += `${sm.slotNumber} (${escapedSlotName}) & `;
      latex += sortedHistory
        .map((r) => {
          const tid = getTacticId(r, sm.key, sm.fallbackTactic);
          const escapedTid = tid.replace(/_/g, '\\_');
          const isMut = r.mutated_slot === sm.key;
          return isMut ? `\\textbf{${escapedTid}}` : escapedTid;
        })
        .join(' & ');
      latex += ' \\\\\n';
    });

    latex += '\\hline\n';
    latex += '$S_{\\text{total}}$ & ' + sortedHistory.map((r) => `${r.scorecard?.total_weighted_score?.toFixed(1) || '0.0'}`).join(' & ') + ' \\\\\n';
    latex += '\\hline\n\\end{tabular}\n\\end{table}';

    navigator.clipboard.writeText(latex);
    setCopiedType('latex');
    setTimeout(() => setCopiedType(null), 2000);
  };

  const copyMarkdown = () => {
    let md = '| Slot | ' + sortedHistory.map((r) => `Vòng #${r.iteration}`).join(' | ') + ' |\n';
    md += '| :--- | ' + sortedHistory.map(() => ':---:').join(' | ') + ' |\n';

    SLOTS_META.forEach((sm) => {
      md += `| **${sm.slotNumber}** (${sm.name}) | `;
      md += sortedHistory
        .map((r) => {
          const tid = getTacticId(r, sm.key, sm.fallbackTactic);
          const isMut = r.mutated_slot === sm.key;
          return isMut ? `**${tid} (Điều chỉnh)**` : `${tid} (Giữ nguyên)`;
        })
        .join(' | ');
      md += ' |\n';
    });

    md += '| **S_total** | ' + sortedHistory.map((r) => `**${r.scorecard?.total_weighted_score?.toFixed(1) || '0.0'}**`).join(' | ') + ' |\n';

    navigator.clipboard.writeText(md);
    setCopiedType('md');
    setTimeout(() => setCopiedType(null), 2000);
  };

  return (
    <div className="surface-panel rounded-lg p-4 font-sans space-y-3.5">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 pb-3 border-b border-zinc-200/90 dark:border-zinc-800">
        <div>
          <h3 className="text-xs font-semibold text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
            <GitBranch size={14} className="text-blue-700 dark:text-blue-400" aria-hidden="true" />
            <span>Ma trận biến thiên cấu hình 4-Slot qua các vòng lặp</span>
          </h3>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
            Đối chiếu kỹ thuật được chọn ở từng vòng và độ chênh lệch điểm hợp thành (ΔS<sub>total</sub>).
          </p>
        </div>

        <div data-capture-hide="true" className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={copyMarkdown}
            aria-label="Sao chép bảng dạng Markdown"
            className="px-2.5 py-1 rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-sans text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs"
            title="Sao chép bảng dạng Markdown"
          >
            {copiedType === 'md' ? (
              <Check size={12} className="text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            ) : (
              <Copy size={12} className="text-zinc-600 dark:text-zinc-400" aria-hidden="true" />
            )}
            <span>{copiedType === 'md' ? 'Đã sao chép MD' : 'Copy Markdown'}</span>
          </button>

          <button
            type="button"
            onClick={copyLatex}
            aria-label="Sao chép bảng dạng mã LaTeX"
            className="px-2.5 py-1 rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-sans text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs"
            title="Sao chép bảng dạng mã LaTeX cho báo cáo"
          >
            {copiedType === 'latex' ? (
              <Check size={12} className="text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            ) : (
              <Copy size={12} className="text-zinc-600 dark:text-zinc-400" aria-hidden="true" />
            )}
            <span>{copiedType === 'latex' ? 'Đã sao chép LaTeX' : 'Copy LaTeX'}</span>
          </button>
        </div>
      </div>

      {/* Genome Table Container */}
      <div className={clsx('border border-zinc-200 dark:border-zinc-800 rounded-md', isA4Mode ? 'overflow-visible' : 'overflow-x-auto')}>
        <table className={clsx('w-full border-collapse text-left font-sans', isA4Mode ? 'min-w-0 text-[0.7rem]' : 'min-w-[600px] text-xs')}>
          <thead>
            <tr className="bg-zinc-50/90 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 font-medium uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
              <th className={clsx('font-medium border-r border-zinc-200 dark:border-zinc-800', isA4Mode ? 'py-2 px-[8px] w-[7.75rem]' : 'py-2.5 px-3 w-[10.5rem]')}>
                Thành phần / Vòng
              </th>
              {sortedHistory.map((rec) => {
                const isSelected = selectedIteration === rec.iteration;
                return (
                  <th
                    key={rec.iteration}
                    className={clsx(
                      'p-0 border-r border-zinc-200 dark:border-zinc-800 last:border-r-0',
                      isSelected ? 'bg-zinc-900 dark:bg-blue-600 text-white' : ''
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectIteration(isSelected ? null : rec.iteration);
                        onInspectIteration?.(rec.iteration);
                      }}
                      aria-pressed={isSelected}
                      aria-label={`Chọn Vòng ${rec.iteration}`}
                      className={clsx(
                        'w-full flex items-center justify-center gap-1 cursor-pointer transition-colors font-semibold uppercase tracking-wider whitespace-nowrap',
                        isA4Mode ? 'py-1.5 px-[5px]' : 'py-2 px-3',
                        isSelected
                          ? 'text-white'
                          : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                      )}
                    >
                      <span>Vòng #{rec.iteration}</span>
                      <ChevronRight size={11} className={isSelected ? 'text-zinc-200' : 'text-zinc-500 dark:text-zinc-400'} aria-hidden="true" />
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 bg-white dark:bg-[#111114]">
            {SLOTS_META.map((sm) => (
              <tr key={sm.key} className="hover:bg-zinc-50/50 dark:hover:bg-zinc-900/40 transition-colors">
                <td className={clsx('font-medium text-zinc-950 dark:text-zinc-50 bg-zinc-50/50 dark:bg-zinc-900/60 border-r border-zinc-200 dark:border-zinc-800', isA4Mode ? 'py-2 px-[8px] leading-snug' : 'py-2.5 px-3 text-xs')}>
                  <span className="font-mono text-zinc-600 dark:text-zinc-400 mr-1.5">{sm.slotNumber}</span>
                  <span className={isA4Mode ? 'block mt-0.5' : ''}>{sm.name}</span>
                </td>

                {sortedHistory.map((rec, rIdx) => {
                  const tacticId = getTacticId(rec, sm.key, sm.fallbackTactic);
                  const isMutated =
                    rec.mutated_slot === sm.key ||
                    (rIdx > 0 && tacticId !== getTacticId(sortedHistory[rIdx - 1], sm.key, sm.fallbackTactic));

                  const prevScore = rIdx > 0 ? sortedHistory[rIdx - 1].scorecard?.total_weighted_score || 0 : 0;
                  const curScore = rec.scorecard?.total_weighted_score || 0;
                  const delta = curScore - prevScore;
                  const isSelected = selectedIteration === rec.iteration;

                  return (
                    <td
                      key={rec.iteration}
                      className={clsx(
                        'p-0 text-center border-r border-zinc-200 dark:border-zinc-800 last:border-r-0 transition-all',
                        isSelected && 'bg-blue-50/55 dark:bg-blue-950/35',
                        isMutated
                          ? 'bg-blue-50/65 dark:bg-blue-950/45 font-semibold text-blue-950 dark:text-blue-100'
                          : 'text-zinc-700 dark:text-zinc-300 font-mono'
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectIteration(isSelected ? null : rec.iteration)}
                        aria-label={`${sm.slotNumber} vòng ${rec.iteration}: ${tacticId}`}
                        className={clsx('w-full h-full cursor-pointer block text-center', isA4Mode ? 'py-1.5 px-[5px]' : 'py-2 px-2.5')}
                      >
                        {isMutated ? (
                          <div className="space-y-0.5">
                            <div className={clsx('font-mono font-bold text-blue-700 dark:text-blue-400 flex flex-col items-center justify-center', isA4Mode ? 'text-[0.7rem] leading-tight' : 'text-xs')}>
                              <span className="break-all">{tacticId}</span>
                              {rIdx > 0 && delta !== 0 && (
                                <span
                                  className={clsx(
                                    'font-semibold tabular-nums',
                                    delta > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'
                                  )}
                                >
                                  {delta > 0 ? `+${delta.toFixed(1)}` : delta.toFixed(1)}đ
                                </span>
                              )}
                            </div>
                            <span className="inline-block font-sans px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-900/60 text-blue-800 dark:text-blue-200 font-medium">
                              Thay đổi
                            </span>
                          </div>
                        ) : (
                          <div className="space-y-0.5">
                            <div className="text-zinc-800 dark:text-zinc-200 break-all">{tacticId}</div>
                            <span className="text-zinc-600 dark:text-zinc-400 font-sans block">Giữ nguyên</span>
                          </div>
                        )}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}

            {/* Total Weighted Score Row */}
            <tr className="bg-zinc-50/90 dark:bg-zinc-900/80 font-mono border-t-2 border-zinc-300 dark:border-zinc-700">
              <td className={clsx('font-sans font-semibold text-zinc-950 dark:text-zinc-50 border-r border-zinc-200 dark:border-zinc-800', isA4Mode ? 'py-2 px-[8px]' : 'py-2.5 px-3 text-xs')}>
                <span>Điểm hợp thành (S<sub>total</sub>)</span>
              </td>
              {sortedHistory.map((rec) => {
                const score = rec.scorecard?.total_weighted_score || 0;
                const isPassed = score >= targetScore;
                const isSelected = selectedIteration === rec.iteration;

                return (
                  <td
                    key={rec.iteration}
                    className={clsx(
                      'p-0 text-center border-r border-zinc-200 dark:border-zinc-800 last:border-r-0',
                      isSelected && 'bg-blue-50/60 dark:bg-blue-950/45'
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectIteration(isSelected ? null : rec.iteration)}
                      aria-label={`Điểm tổng vòng ${rec.iteration}: ${score.toFixed(1)} trên ${targetScore.toFixed(1)}`}
                      className={clsx('w-full h-full cursor-pointer block text-center', isA4Mode ? 'py-1.5 px-[5px]' : 'py-2 px-2')}
                    >
                      <div className="font-bold tabular-nums text-zinc-950 dark:text-zinc-50">
                        {score.toFixed(1)} <span className="font-normal text-zinc-600 dark:text-zinc-400">/ {targetScore.toFixed(0)}</span>
                      </div>
                      <span
                        className={clsx(
                          'inline-block font-sans font-medium px-1.5 py-0.5 rounded mt-0.5',
                          isPassed
                            ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                            : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                        )}
                      >
                        {isPassed ? '● Đạt ngưỡng' : 'Chưa đạt'}
                      </span>
                    </button>
                  </td>
                );
              })}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
