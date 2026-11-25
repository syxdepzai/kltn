import { useState, useMemo } from 'react';
import { Sparkles, Sliders, ChevronDown, ChevronRight, CheckCircle2 } from 'lucide-react';
import clsx from 'clsx';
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

  // Check if <think>...</think> is embedded inside summary or trace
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

  // If summary is identical to trace, avoid duplicating them
  if (summary && trace && summary === trace) {
    if (summary.length > 260) {
      const firstLine = summary.split(/\n+/)[0] || summary.slice(0, 180);
      summary = firstLine.length > 200 ? `${firstLine.slice(0, 200).trim()}...` : firstLine;
    } else {
      trace = '';
    }
  }

  // If no summary but we have a long trace, create a short lead-in preview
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
            className="font-mono text-[11px] font-semibold text-zinc-900 bg-zinc-100/90 px-1 py-0.2 rounded mx-0.5"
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
    <div className="flex-1 flex flex-col min-h-0 bg-white font-sans">
      {/* Header cố định: Bộ chọn pha + trọng số UCB */}
      <div className="h-9 px-3.5 border-b border-zinc-200/90 bg-zinc-50/70 flex items-center justify-between shrink-0 text-xs select-none">
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-sans font-semibold text-zinc-700 mr-1.5">Nhật ký suy luận</span>
          <span className="text-zinc-300 mr-1">|</span>
          {[
            { id: 'all', label: 'Tất cả' },
            { id: 'planning', label: 'Lập kế hoạch' },
            { id: 'tactic_selection', label: 'Chọn kỹ thuật' },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setSelectedPhase(p.id as any)}
              className={clsx(
                'px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer font-sans',
                selectedPhase === p.id
                  ? 'bg-zinc-900 text-white font-medium'
                  : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/60'
              )}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="font-mono text-[10.5px] text-zinc-400 tabular-nums hidden sm:block">
          w<sub>llm</sub>=0.6 · w<sub>hist</sub>=0.4 · c=1.414
        </div>
      </div>

      {/* Xếp hạng ứng viên (UCB + LLM) */}
      {candidateScores.length > 0 && (
        <div className="px-4 py-2.5 border-b border-zinc-200 bg-zinc-50/30 shrink-0 space-y-1.5">
          <div className="text-[11px] font-sans text-zinc-500 uppercase tracking-wider font-medium flex items-center justify-between">
            <span>Xếp hạng kỹ thuật ứng viên (UCB1 + LLM)</span>
            <span className="font-sans text-[10.5px] text-zinc-400">Điểm tổng hợp</span>
          </div>
          <div className="space-y-1.5">
            {candidateScores.map((c, idx) => {
              const isSelected = selectedTacticId ? c.label === selectedTacticId : idx === 0;
              const pct = Math.min(100, Math.max(0, (c.score / maxCandidateScore) * 100));
              return (
                <div key={c.label} className="flex items-center gap-2 text-xs">
                  <div className="w-36 shrink-0 flex items-center gap-1.5 min-w-0">
                    <span
                      className={clsx(
                        'truncate font-mono text-[11px]',
                        isSelected ? 'text-blue-700 font-semibold' : 'text-zinc-700 font-medium'
                      )}
                      title={c.label}
                    >
                      {c.label}
                    </span>
                    {isSelected && (
                      <span className="px-1 py-0.2 rounded text-[9.5px] font-sans font-medium bg-blue-50 text-blue-700 border border-blue-200 shrink-0">
                        Chọn
                      </span>
                    )}
                  </div>

                  <div className="flex-1 h-1.5 bg-zinc-100 rounded-full overflow-hidden">
                    <div
                      className={clsx(
                        'h-full rounded-full transition-all duration-300',
                        isSelected ? 'bg-blue-600' : 'bg-zinc-300'
                      )}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  {(c.llmScore !== undefined || c.histScore !== undefined) && (
                    <span className="hidden xl:inline font-mono text-[10px] text-zinc-400 tabular-nums shrink-0">
                      {c.llmScore !== undefined ? `LLM ${c.llmScore.toFixed(2)}` : ''}
                      {c.llmScore !== undefined && c.histScore !== undefined ? ' · ' : ''}
                      {c.histScore !== undefined ? `LS ${c.histScore.toFixed(2)}` : ''}
                    </span>
                  )}

                  <span
                    className={clsx(
                      'w-10 text-right font-mono text-[11px] tabular-nums shrink-0',
                      isSelected ? 'text-blue-700 font-bold' : 'text-zinc-500 font-medium'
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

      {/* Dòng thời gian suy luận (Kết luận trước, chuỗi <think> thu gọn) */}
      <div className="flex-1 overflow-y-auto p-4 bg-white space-y-3.5 select-text">
        {displayEntries.length === 0 ? (
          <div className="py-16 text-center text-zinc-400 text-xs font-sans">
            Chưa ghi nhận dữ liệu suy luận nào cho vòng này.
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
              <div key={entryKey} className="relative border-l-2 border-zinc-200 pl-3.5 ml-2 space-y-1.5">
                {/* Timeline marker */}
                <span
                  className={clsx(
                    'absolute -left-[5px] top-1.5 h-2 w-2 rounded-full ring-2 ring-white',
                    phaseMeta.isAi ? 'bg-blue-600' : 'bg-zinc-400'
                  )}
                />

                {/* Header step label */}
                <div className="flex items-center gap-2 text-xs font-sans">
                  {phaseMeta.isAi ? (
                    <div className="inline-flex items-center gap-1.5 text-blue-700 font-semibold uppercase tracking-wider text-[11px]">
                      <Sparkles size={13} className="text-blue-600 shrink-0" />
                      <span>{phaseMeta.label}</span>
                    </div>
                  ) : isStateUpdate ? (
                    <span className="font-medium text-zinc-600 text-[11px] uppercase tracking-wider">
                      {phaseMeta.label}
                    </span>
                  ) : (
                    <div className="inline-flex items-center gap-1.5 font-medium text-zinc-700 text-[11px] uppercase tracking-wider">
                      <Sliders size={12} className="text-zinc-500 shrink-0" />
                      <span>{phaseMeta.label}</span>
                    </div>
                  )}

                  {entry.ucb_result?.selected_tactic && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] font-mono font-medium bg-blue-50 text-blue-700 border border-blue-200">
                      <CheckCircle2 size={10} className="shrink-0" />
                      <span>{entry.ucb_result.selected_tactic}</span>
                      {typeof entry.ucb_result.ucb_score === 'number' && (
                        <span className="text-blue-500">({entry.ucb_result.ucb_score.toFixed(2)})</span>
                      )}
                    </span>
                  )}

                  {entry.timestamp && (
                    <span className="text-zinc-400 text-[10px] font-mono tabular-nums ml-auto shrink-0">
                      {formatEventTime(entry.timestamp)}
                    </span>
                  )}
                </div>

                {/* Root cause highlight if provided */}
                {rootCause && (
                  <div className="text-[11.5px] px-2.5 py-1.5 rounded bg-amber-50/70 border border-amber-200/80 text-amber-950 leading-snug">
                    <span className="font-semibold text-amber-800 mr-1">Nguyên nhân gốc:</span>
                    {renderFormattedText(rootCause)}
                  </div>
                )}

                {/* Concise Summary / Decision always shown first */}
                {summary && (
                  <div className="text-xs leading-relaxed font-sans text-zinc-800 whitespace-pre-wrap">
                    {renderFormattedText(summary)}
                  </div>
                )}

                {/* Collapsible DeepSeek-R1 <think> trace */}
                {hasExpandableTrace && (
                  <div className="pt-0.5">
                    <button
                      type="button"
                      onClick={() => toggleTrace(entryKey)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 hover:text-zinc-900 transition-colors cursor-pointer select-none"
                    >
                      {isTraceExpanded ? (
                        <ChevronDown size={13} className="text-zinc-400" />
                      ) : (
                        <ChevronRight size={13} className="text-zinc-400" />
                      )}
                      <span>
                        {isTraceExpanded ? 'Thu gọn chuỗi suy luận' : 'Xem chi tiết chuỗi suy luận (<think>)'}
                      </span>
                      <span className="text-[10px] font-mono text-zinc-400">
                        ({traceLineCount} dòng)
                      </span>
                    </button>

                    {isTraceExpanded && (
                      <div className="mt-1.5 rounded-md p-3 text-[11.5px] leading-relaxed font-sans whitespace-pre-wrap bg-zinc-50 border border-zinc-200/80 text-zinc-700 border-l-2 border-l-blue-400">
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
