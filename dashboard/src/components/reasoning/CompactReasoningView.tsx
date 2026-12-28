import { useState, useMemo } from 'react';
import { Sparkles, Sliders, ChevronDown, ChevronRight, CheckCircle2 } from 'lucide-react';
import clsx from 'clsx';
import { useReportModeStore } from '../../store/reportModeStore';
import type { ReasoningEntry } from '../../types/reasoning';

interface CompactReasoningViewProps {
  entries: ReasoningEntry[];
  currentIteration: number;
  isHistorical?: boolean;
}

type ScoreItem = {
  label: string;
  score: number;
  llmScore?: number;
  histScore?: number;
};

function formatEventTime(ts?: string | number): string {
  if (!ts) return '';
  if (typeof ts === 'string' && /^\d{2}:\d{2}(:\d{2})?$/.test(ts.trim())) {
    return ts.trim();
  }
  if (typeof ts === 'string' && ts.includes('T')) {
    const timePart = ts.split('T')[1];
    return timePart ? timePart.split('.')[0] : ts;
  }
  const num = typeof ts === 'number' ? ts : parseFloat(String(ts));
  if (!isNaN(num) && isFinite(num) && num > 0) {
    const ms = num < 1e12 ? num * 1000 : num;
    const d = new Date(ms);
    if (!isNaN(d.getTime())) {
      return d.toTimeString().split(' ')[0];
    }
  }
  return String(ts);
}

function normalizeTacticScores(raw: unknown): ScoreItem[] {
  if (!raw) return [];

  if (Array.isArray(raw)) {
    return raw
      .map((item: any) => ({
        label: item?.tactic_id || item?.name || item?.id || '',
        score: Number(item?.ucb_score ?? item?.score ?? item?.total ?? item?.estimated_value),
        llmScore: item?.llm_score !== undefined ? Number(item.llm_score) : undefined,
        histScore: item?.historical_win_rate !== undefined
          ? Number(item.historical_win_rate)
          : item?.win_rate !== undefined
          ? Number(item.win_rate)
          : undefined,
      }))
      .filter((x) => x.label && Number.isFinite(x.score))
      .sort((a, b) => b.score - a.score);
  }

  if (typeof raw === 'object') {
    return Object.entries(raw as Record<string, any>)
      .map(([key, val]) => ({
        label: key,
        score: typeof val === 'number' ? val : Number(val?.ucb_score ?? val?.score ?? val?.total ?? val?.ucb ?? val?.estimated_value),
        llmScore: typeof val === 'object' && val?.llm_score !== undefined ? Number(val.llm_score) : undefined,
        histScore: typeof val === 'object' && (val?.historical_win_rate !== undefined || val?.win_rate !== undefined)
          ? Number(val.historical_win_rate ?? val.win_rate)
          : undefined,
      }))
      .filter((x) => Number.isFinite(x.score))
      .sort((a, b) => b.score - a.score);
  }

  return [];
}

function extractSummaryAndTrace(entry: ReasoningEntry): {
  summary: string;
  trace: string;
  rootCause: string;
} {
  const rootCause = String(entry.telemetry_root_cause || entry.root_cause_analysis || '').trim();
  const rawTrace = String(entry.reasoning_trace || '').trim();
  const rawSummary = String(
    entry.thought_process || (entry as any).thought || (entry as any).response_preview || ''
  ).trim();

  const thinkRegex = /<think>([\s\S]*?)<\/think>/i;
  const summaryThinkMatch = rawSummary.match(thinkRegex);

  let summary = rawSummary;
  let trace = rawTrace.replace(/<\/?think>/gi, '').trim();

  if (summaryThinkMatch) {
    const extractedThink = summaryThinkMatch[1].trim();
    summary = rawSummary.replace(thinkRegex, '').trim();
    if (!trace && extractedThink) {
      trace = extractedThink;
    }
  } else {
    summary = rawSummary.replace(/<\/?think>/gi, '').trim();
  }

  if (summary && trace && summary === trace) {
    if (summary.length > 260) {
      const firstLine = summary.split(/\n+/)[0] || summary.slice(0, 180);
      summary = firstLine.length > 200 ? `${firstLine.slice(0, 200).trim()}...` : firstLine;
    } else {
      trace = '';
    }
  }

  if (!summary && trace) {
    const firstSentence = trace.split(/(?<=[.!?])\s+|\n+/)[0] || trace;
    summary = firstSentence.length > 200 ? `${firstSentence.slice(0, 200).trim()}...` : firstSentence;
  }

  return { summary, trace, rootCause };
}

const PHASE_ORDER: Record<string, number> = {
  planning: 1,
  tactic_selection: 2,
  evaluation: 3,
  state_update: 4,
};

const PHASE_METAS: Record<string, { label: string; isAi: boolean }> = {
  planning: { label: 'Suy luận DeepSeek-R1', isAi: true },
  tactic_selection: { label: 'Lựa chọn phương án (UCB1)', isAi: false },
  evaluation: { label: 'Đánh giá kết quả', isAi: false },
  state_update: { label: 'Cập nhật trạng thái', isAi: false },
};

export function CompactReasoningView({
  entries,
  currentIteration,
}: CompactReasoningViewProps) {
  const isA4Mode = useReportModeStore((s) => s.isA4Mode);
  const currentEntries = useMemo(
    () => entries.filter((e) => e.iteration === currentIteration),
    [entries, currentIteration]
  );

  const [selectedPhase, setSelectedPhase] = useState<'all' | 'planning' | 'tactic_selection'>('all');
  const [expandedTraces, setExpandedTraces] = useState<Record<string, boolean>>({});

  const toggleTrace = (key: string) => {
    setExpandedTraces((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const renderFormattedText = (text: string) => {
    const pattern = '(SLOT_\\d+_\\d+|Sysmon ID \\d+|Event \\d+|Defender ID \\d+|Direct Syscall|Early Bird APC|Resource Obfuscation|ProcessAccess|CreateRemoteThread)';
    const splitRegex = new RegExp(pattern, 'gi');
    const testRegex = new RegExp(`^${pattern}$`, 'i');
    const parts = text.split(splitRegex);
    if (parts.length === 1) return text;

    return parts.map((part, pIdx) => {
      if (testRegex.test(part)) {
        return (
          <span
            key={pIdx}
            className="font-mono text-xs font-semibold text-zinc-950 dark:text-zinc-100 bg-zinc-100 dark:bg-zinc-800 px-1 py-0.5 rounded mx-0.5"
          >
            {part}
          </span>
        );
      }
      return <span key={pIdx}>{part}</span>;
    });
  };

  const displayEntries = useMemo(() => {
    let filtered = currentEntries;
    if (selectedPhase !== 'all') {
      filtered = currentEntries.filter((e) => e.phase === selectedPhase);
    }

    return [...filtered].sort((a, b) => {
      const tA = typeof a.timestamp === 'number' ? a.timestamp : Date.parse(a.timestamp);
      const tB = typeof b.timestamp === 'number' ? b.timestamp : Date.parse(b.timestamp);
      if (!isNaN(tA) && !isNaN(tB) && tA !== tB) {
        return tA - tB;
      }
      const orderA = PHASE_ORDER[a.phase] ?? 99;
      const orderB = PHASE_ORDER[b.phase] ?? 99;
      return orderA - orderB;
    });
  }, [currentEntries, selectedPhase]);

  const candidateScores = useMemo(() => {
    const entryWithUcb = currentEntries.find((e) => (e as any).ucb_result?.candidates_ranking);
    if ((entryWithUcb as any)?.ucb_result?.candidates_ranking) {
      const items = normalizeTacticScores((entryWithUcb as any).ucb_result.candidates_ranking);
      if (items.length > 0) return items.slice(0, 4);
    }

    const entryWithScores = currentEntries.find((e) => e.tactic_scores);
    if (entryWithScores?.tactic_scores) {
      const items = normalizeTacticScores(entryWithScores.tactic_scores);
      if (items.length > 0) return items.slice(0, 4);
    }

    return [];
  }, [currentEntries]);

  const selectedTacticId = useMemo(() => {
    const entryWithSelected = currentEntries.find((e) => e.ucb_result?.selected_tactic);
    return entryWithSelected?.ucb_result?.selected_tactic;
  }, [currentEntries]);

  const maxCandidateScore = candidateScores.length > 0 ? Math.max(...candidateScores.map((c) => c.score), 1) : 1;

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-white dark:bg-[#111114] font-sans">
      {/* Header cố định */}
      <div
        className={clsx(
          'border-b border-zinc-200/90 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 flex flex-wrap items-center justify-between gap-2 shrink-0 text-xs select-none',
          isA4Mode ? 'px-3 py-1' : 'min-h-9 py-1.5 px-3.5'
        )}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-sans font-semibold text-zinc-800 dark:text-zinc-200 mr-1">Nhật ký suy luận</span>
          <span data-capture-hide="true" className="text-zinc-300 dark:text-zinc-700 mr-1" aria-hidden="true">|</span>
          {[
            { id: 'all', label: 'Tất cả' },
            { id: 'planning', label: 'Lập kế hoạch' },
            { id: 'tactic_selection', label: 'Chọn kỹ thuật' },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              data-capture-hide="true"
              onClick={() => setSelectedPhase(p.id as 'all' | 'planning' | 'tactic_selection')}
              aria-pressed={selectedPhase === p.id}
              className={clsx(
                'px-2 py-0.5 rounded text-xs font-medium transition-colors cursor-pointer font-sans',
                selectedPhase === p.id
                  ? 'bg-zinc-900 dark:bg-blue-600 text-white font-medium'
                  : 'text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-200/60 dark:hover:bg-zinc-800'
              )}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="font-mono text-xs text-zinc-600 dark:text-zinc-400 tabular-nums hidden sm:block">
          w<sub>llm</sub>=0.6 · w<sub>hist</sub>=0.4 · c=1.414
        </div>
      </div>

      {/* Xếp hạng ứng viên (UCB + LLM) */}
      {candidateScores.length > 0 && (
        <div
          className={clsx(
            'border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-900/40 shrink-0',
            isA4Mode ? 'px-3 py-1.5 space-y-1' : 'px-4 py-2.5 space-y-1.5'
          )}
        >
          <div className="text-xs font-sans text-zinc-600 dark:text-zinc-400 uppercase tracking-wider font-medium flex items-center justify-between">
            <span>Xếp hạng kỹ thuật ứng viên (UCB1 + LLM)</span>
            <span className="font-sans text-xs text-zinc-600 dark:text-zinc-400 normal-case">Điểm tổng hợp</span>
          </div>
          <div
            className={clsx(
              isA4Mode ? 'grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1' : 'space-y-1.5'
            )}
          >
            {candidateScores.map((c, idx) => {
              const isSelected = selectedTacticId ? c.label === selectedTacticId : idx === 0;
              const pct = Math.min(100, Math.max(0, (c.score / maxCandidateScore) * 100));
              return (
                <div key={c.label} className="flex items-center gap-2 text-xs min-w-0">
                  <div
                    className={clsx(
                      'shrink-0 flex items-center gap-1 min-w-0',
                      isA4Mode ? 'w-[7.5rem]' : 'w-[9.5rem]'
                    )}
                  >
                    <span
                      className={clsx(
                        'truncate font-mono text-xs',
                        isSelected ? 'text-blue-700 dark:text-blue-400 font-semibold' : 'text-zinc-700 dark:text-zinc-300 font-medium'
                      )}
                      title={c.label}
                    >
                      {c.label}
                    </span>
                    {isSelected && (
                      <span className="px-1 py-0.5 rounded text-xs font-sans font-medium bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 shrink-0">
                        {isA4Mode ? '✓' : 'Chọn'}
                      </span>
                    )}
                  </div>

                  <div className="flex-1 h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden min-w-[2.5rem]">
                    <div
                      className={clsx(
                        'h-full rounded-full transition-all duration-300',
                        isSelected ? 'bg-blue-600 dark:bg-blue-500' : 'bg-zinc-400 dark:bg-zinc-600'
                      )}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  {!isA4Mode && (c.llmScore !== undefined || c.histScore !== undefined) && (
                    <span className="hidden xl:inline font-mono text-xs text-zinc-600 dark:text-zinc-400 tabular-nums shrink-0">
                      {c.llmScore !== undefined ? `LLM ${c.llmScore.toFixed(2)}` : ''}
                      {c.llmScore !== undefined && c.histScore !== undefined ? ' · ' : ''}
                      {c.histScore !== undefined ? `LS ${c.histScore.toFixed(2)}` : ''}
                    </span>
                  )}

                  <span
                    className={clsx(
                      'w-[2.75rem] text-right font-mono text-xs tabular-nums shrink-0',
                      isSelected ? 'text-blue-700 dark:text-blue-400 font-bold' : 'text-zinc-700 dark:text-zinc-300 font-medium'
                    )}
                  >
                    {c.score.toFixed(2)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Dòng thời gian suy luận */}
      <div
        className={clsx(
          'flex-1 bg-white dark:bg-[#111114] select-text',
          isA4Mode ? 'overflow-visible p-3 space-y-2' : 'overflow-y-auto p-4 space-y-3.5'
        )}
      >
        {displayEntries.length === 0 ? (
          <div className="py-14 flex flex-col items-center justify-center text-center gap-2 text-zinc-600 dark:text-zinc-400 text-xs font-sans">
            <div className="p-2.5 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
              <Sparkles size={16} className="text-zinc-600 dark:text-zinc-400" aria-hidden="true" />
            </div>
            <div className="font-medium text-zinc-800 dark:text-zinc-200">
              Chưa ghi nhận dữ liệu suy luận nào cho vòng này
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 max-w-xs">
              Bấm &quot;Bắt đầu&quot; hoặc bật &quot;Nạp dữ liệu mẫu&quot; ở thanh bên để quan sát chuỗi lập luận DeepSeek-R1 &amp; UCB1.
            </p>
          </div>
        ) : (
          displayEntries.map((entry, idx) => {
            const entryKey = entry.id || `${entry.iteration}-${entry.phase}-${idx}`;
            const phaseMeta = PHASE_METAS[entry.phase] || { label: entry.phase, isAi: false };
            const { summary, trace, rootCause } = extractSummaryAndTrace(entry);
            const isStateUpdate = entry.phase === 'state_update';
            const isTraceExpanded = Boolean(expandedTraces[entryKey]);
            const hasExpandableTrace = trace.length > 0;
            const traceLineCount = hasExpandableTrace ? trace.split(/\n+/).filter(Boolean).length : 0;

            return (
              <div key={entryKey} className="relative border-l-2 border-zinc-200 dark:border-zinc-800 pl-3.5 ml-2 space-y-1.5">
                <span
                  aria-hidden="true"
                  className={clsx(
                    'absolute -left-[5px] top-1.5 h-2 w-2 rounded-full ring-2 ring-white dark:ring-[#111114]',
                    phaseMeta.isAi ? 'bg-blue-600 dark:bg-blue-400' : 'bg-zinc-500 dark:bg-zinc-500'
                  )}
                />

                <div className="flex flex-wrap items-center gap-2 text-xs font-sans">
                  {phaseMeta.isAi ? (
                    <div className="inline-flex items-center gap-1.5 text-blue-700 dark:text-blue-400 font-semibold uppercase tracking-wider text-xs">
                      <Sparkles size={13} className="text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
                      <span>{phaseMeta.label}</span>
                    </div>
                  ) : isStateUpdate ? (
                    <span className="font-medium text-zinc-700 dark:text-zinc-300 text-xs uppercase tracking-wider">
                      {phaseMeta.label}
                    </span>
                  ) : (
                    <div className="inline-flex items-center gap-1.5 font-medium text-zinc-700 dark:text-zinc-300 text-xs uppercase tracking-wider">
                      <Sliders size={12} className="text-zinc-600 dark:text-zinc-400 shrink-0" aria-hidden="true" />
                      <span>{phaseMeta.label}</span>
                    </div>
                  )}

                  {entry.ucb_result?.selected_tactic && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-mono font-medium bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                      <CheckCircle2 size={11} className="shrink-0" aria-hidden="true" />
                      <span>{entry.ucb_result.selected_tactic}</span>
                      {typeof entry.ucb_result.ucb_score === 'number' && (
                        <span className="text-blue-700 dark:text-blue-400">({entry.ucb_result.ucb_score.toFixed(2)})</span>
                      )}
                    </span>
                  )}

                  {entry.timestamp && (
                    <span className="text-zinc-600 dark:text-zinc-400 text-xs font-mono tabular-nums ml-auto shrink-0">
                      {formatEventTime(entry.timestamp)}
                    </span>
                  )}
                </div>

                {rootCause && (
                  <div className="text-xs px-2.5 py-1.5 rounded bg-amber-50/80 dark:bg-amber-950/40 border border-amber-200/90 dark:border-amber-900/70 text-amber-950 dark:text-amber-100 leading-snug">
                    <span className="font-semibold text-amber-900 dark:text-amber-300 mr-1">Nguyên nhân gốc:</span>
                    {renderFormattedText(rootCause)}
                  </div>
                )}

                {summary && (
                  <div className="text-xs leading-relaxed font-sans text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap">
                    {renderFormattedText(summary)}
                  </div>
                )}

                {hasExpandableTrace && (
                  <div className="pt-0.5">
                    <button
                      type="button"
                      onClick={() => toggleTrace(entryKey)}
                      aria-expanded={isTraceExpanded}
                      className="inline-flex items-center gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 transition-colors cursor-pointer select-none"
                    >
                      {isTraceExpanded ? (
                        <ChevronDown size={13} aria-hidden="true" />
                      ) : (
                        <ChevronRight size={13} aria-hidden="true" />
                      )}
                      <span>
                        {isTraceExpanded ? 'Thu gọn chuỗi suy luận' : 'Xem chi tiết chuỗi suy luận (<think>)'}
                      </span>
                      <span className="text-xs font-mono text-zinc-600 dark:text-zinc-400">
                        ({traceLineCount} dòng)
                      </span>
                    </button>

                    {isTraceExpanded && (
                      <div className="mt-1.5 rounded-md p-3 text-xs leading-relaxed font-sans whitespace-pre-wrap bg-zinc-50 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 border-l-2 border-l-blue-500">
                        {renderFormattedText(trace)}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
