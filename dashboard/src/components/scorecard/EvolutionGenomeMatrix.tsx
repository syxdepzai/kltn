import { useState } from 'react';
import { GitBranch, Copy, Check, ChevronRight } from 'lucide-react';
import clsx from 'clsx';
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

  const sortedHistory = [...history].sort((a, b) => a.iteration - b.iteration);

  if (sortedHistory.length === 0) {
    return (
      <div className="p-8 text-center text-xs text-zinc-400 surface-panel rounded-lg">
        Chưa có dữ liệu lịch sử các vòng lặp để lập ma trận đối chiếu cấu hình.
      </div>
    );
  }

  // Helper to extract tactic ID
  const getTacticId = (rec: IterationRecord, slotKey: string, fallback: string) => {
    const slotObj = (rec.slot_configuration as any)?.[slotKey];
    if (typeof slotObj === 'string') return slotObj;
    if (slotObj?.tactic_id) return slotObj.tactic_id;
    if (rec.mutated_slot === slotKey && rec.selected_tactic) return rec.selected_tactic;
    return fallback;
  };

  // Copy LaTeX code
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

  // Copy Markdown code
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
      {/* Header bar: Title + Action buttons */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 pb-3 border-b border-zinc-200/90">
        <div>
          <h3 className="text-xs font-semibold text-zinc-900 flex items-center gap-2">
            <GitBranch size={13} className="text-blue-600" />
            <span>Ma trận biến thiên cấu hình 4-Slot qua các vòng lặp</span>
          </h3>
          <p className="text-[11px] text-zinc-500 mt-0.5">
            Đối chiếu kỹ thuật được chọn ở từng vòng và độ chênh lệch điểm hợp thành (ΔS<sub>total</sub>).
          </p>
        </div>

        {/* Copy for Report Buttons */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={copyMarkdown}
            className="px-2.5 py-1 rounded border border-zinc-200 bg-white hover:bg-zinc-50 text-[11px] font-sans text-zinc-700 transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
            title="Sao chép bảng dạng Markdown"
          >
            {copiedType === 'md' ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} className="text-zinc-400" />}
            <span>{copiedType === 'md' ? 'Đã sao chép MD' : 'Copy Markdown'}</span>
          </button>

          <button
            type="button"
            onClick={copyLatex}
            className="px-2.5 py-1 rounded border border-zinc-200 bg-white hover:bg-zinc-50 text-[11px] font-sans text-zinc-700 transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
            title="Sao chép bảng dạng mã LaTeX cho báo cáo"
          >
            {copiedType === 'latex' ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} className="text-zinc-400" />}
            <span>{copiedType === 'latex' ? 'Đã sao chép LaTeX' : 'Copy LaTeX'}</span>
          </button>
        </div>
      </div>

      {/* Genome Table Container */}
      <div className="overflow-x-auto border border-zinc-200 rounded-md">
        <table className="w-full border-collapse text-left text-xs font-sans">
          <thead>
            <tr className="bg-zinc-50/80 border-b border-zinc-200 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              <th className="py-2.5 px-3.5 w-44 font-medium border-r border-zinc-200">
                Thành phần / Vòng
              </th>
              {sortedHistory.map((rec) => {
                const isSelected = selectedIteration === rec.iteration;
                return (
                  <th
                    key={rec.iteration}
                    onClick={() => {
                      onSelectIteration(isSelected ? null : rec.iteration);
                      onInspectIteration?.(rec.iteration);
                    }}
                    className={clsx(
                      'py-2 px-3 text-center border-r border-zinc-200 last:border-r-0 cursor-pointer transition-colors',
                      isSelected ? 'bg-zinc-900 text-white font-semibold' : 'hover:bg-zinc-100'
                    )}
                  >
                    <div className="flex items-center justify-center gap-1">
                      <span>Vòng #{rec.iteration}</span>
                      <ChevronRight size={10} className={isSelected ? 'text-zinc-300' : 'text-zinc-400'} />
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200">
            {SLOTS_META.map((sm) => (
              <tr key={sm.key} className="hover:bg-zinc-50/40 transition-colors">
                {/* Slot header label */}
                <td className="py-2.5 px-3.5 font-medium text-zinc-900 bg-zinc-50/40 border-r border-zinc-200 text-xs">
                  <span className="font-mono text-zinc-500 mr-1.5 text-[11px]">{sm.slotNumber}</span>
                  <span>{sm.name}</span>
                </td>

                {/* Slot iteration cells */}
                {sortedHistory.map((rec, rIdx) => {
                  const tacticId = getTacticId(rec, sm.key, sm.fallbackTactic);
                  const isMutated =
                    rec.mutated_slot === sm.key ||
                    (rIdx > 0 && tacticId !== getTacticId(sortedHistory[rIdx - 1], sm.key, sm.fallbackTactic));

                  const prevScore = rIdx > 0 ? (sortedHistory[rIdx - 1].scorecard?.total_weighted_score || 0) : 0;
                  const curScore = rec.scorecard?.total_weighted_score || 0;
                  const delta = curScore - prevScore;
                  const isSelected = selectedIteration === rec.iteration;

                  return (
                    <td
                      key={rec.iteration}
                      onClick={() => onSelectIteration(isSelected ? null : rec.iteration)}
                      className={clsx(
                        'py-2 px-2.5 text-center border-r border-zinc-200 last:border-r-0 cursor-pointer transition-all',
                        isSelected && 'bg-blue-50/50',
                        isMutated
                          ? 'bg-blue-50/60 font-semibold text-blue-950'
                          : 'text-zinc-400 font-mono text-[11px]'
                      )}
                    >
                      {isMutated ? (
                        <div className="space-y-0.5">
                          <div className="font-mono text-[11.5px] font-bold text-blue-700 flex items-center justify-center gap-1">
                            <span>{tacticId}</span>
                            {rIdx > 0 && delta !== 0 && (
                              <span className={clsx('text-[10px] font-semibold tabular-nums', delta > 0 ? 'text-emerald-700' : 'text-red-700')}>
                                {delta > 0 ? `+${delta.toFixed(1)}` : delta.toFixed(1)}đ
                              </span>
                            )}
                          </div>
                          <span className="inline-block text-[9.5px] font-sans px-1.5 py-0.2 rounded bg-blue-100 text-blue-800 font-medium">
                            Thay đổi
                          </span>
                        </div>
                      ) : (
                        <div className="space-y-0.5">
                          <div>{tacticId}</div>
                          <span className="text-[10px] text-zinc-400 font-sans block">Giữ nguyên</span>
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}

            {/* Total Weighted Score Row */}
            <tr className="bg-zinc-50/80 font-mono border-t-2 border-zinc-300">
              <td className="py-2.5 px-3.5 font-sans font-semibold text-xs text-zinc-900 border-r border-zinc-200">
                <span>Điểm hợp thành (S<sub>total</sub>)</span>
              </td>
              {sortedHistory.map((rec) => {
                const score = rec.scorecard?.total_weighted_score || 0;
                const isPassed = score >= targetScore;
                const isSelected = selectedIteration === rec.iteration;

                return (
                  <td
                    key={rec.iteration}
                    onClick={() => onSelectIteration(isSelected ? null : rec.iteration)}
                    className={clsx(
                      'py-2 px-2.5 text-center border-r border-zinc-200 last:border-r-0 cursor-pointer transition-colors',
                      isSelected && 'bg-blue-50/60'
                    )}
                  >
                    <div className="font-bold text-xs tabular-nums text-zinc-950">
                      {score.toFixed(1)} <span className="text-[10px] font-normal text-zinc-400">/ {targetScore.toFixed(1)}</span>
                    </div>
                    <span
                      className={clsx(
                        'inline-block text-[9.5px] font-sans font-medium px-1.5 py-0.2 rounded mt-0.5',
                        isPassed
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : 'bg-zinc-200 text-zinc-600'
                      )}
                    >
                      {isPassed ? '● Đạt ngưỡng' : 'Chưa đạt'}
                    </span>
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
