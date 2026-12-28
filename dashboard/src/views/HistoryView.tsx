import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  RotateCcw,
  Search,
  Trash2,
  ArrowRight,
  Play,
  Pause,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  GitCompare,
  Sliders,
  TrendingUp,
  Clock,
} from 'lucide-react';
import clsx from 'clsx';
import { useCampaignStore } from '../store/campaignStore';
import { useThemeStore } from '../store/themeStore';
import { useReportModeStore } from '../store/reportModeStore';
import { ConfirmDialog } from '../components/common/ConfirmDialog';

interface HistoryViewProps {
  onInspectSession?: (sessionId: string) => void;
}

export function HistoryView({ onInspectSession }: HistoryViewProps) {
  const sessionsList = useCampaignStore((s) => s.sessionsList);
  const isLoadingSessions = useCampaignStore((s) => s.isLoadingSessions);
  const fetchSessionsList = useCampaignStore((s) => s.fetchSessionsList);
  const loadHistoricalSession = useCampaignStore((s) => s.loadHistoricalSession);
  const deleteSession = useCampaignStore((s) => s.deleteSession);
  const selectedSessionId = useCampaignStore((s) => s.selectedSessionId);
  const setSelectedIteration = useCampaignStore((s) => s.setSelectedIteration);
  const theme = useThemeStore((s) => s.theme);
  const isDark = theme === 'dark';
  const isA4Mode = useReportModeStore((s) => s.isA4Mode);

  const [viewMode, setViewMode] = useState<'single' | 'ablation'>('single');

  const [searchTerm, setSearchTerm] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'live' | 'dry-run'>('all');
  const [filterAlgo, setFilterAlgo] = useState<'all' | 'ucb_llm' | 'ucb_only'>('all');

  const [highlightedSessionId, setHighlightedSessionId] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const [scrubberIndex, setScrubberIndex] = useState<number>(1);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const playIntervalRef = useRef<any>(null);

  const [ablationAId, setAblationAId] = useState<string | null>(null);
  const [ablationBId, setAblationBId] = useState<string | null>(null);
  const [copiedType, setCopiedType] = useState<'latex' | 'markdown' | null>(null);

  useEffect(() => {
    fetchSessionsList();
  }, [fetchSessionsList]);

  useEffect(() => {
    if (sessionsList.length > 0) {
      if (!highlightedSessionId) {
        setHighlightedSessionId(sessionsList[0].session_id);
      }
      if (!ablationAId) {
        setAblationAId(sessionsList[0].session_id);
      }
      if (!ablationBId && sessionsList.length > 1) {
        const ucbSession = sessionsList.find((s) => s.algorithm === 'ucb_only');
        setAblationBId(ucbSession ? ucbSession.session_id : sessionsList[1].session_id);
      }
    }
  }, [sessionsList, highlightedSessionId, ablationAId, ablationBId]);

  const filteredSessions = useMemo(() => {
    return sessionsList.filter((s) => {
      if (searchTerm) {
        const term = searchTerm.toLowerCase();
        const matchesId = s.session_id.toLowerCase().includes(term);
        const matchesAlgo = s.algorithm?.toLowerCase().includes(term);
        const matchesMode = s.mode.toLowerCase().includes(term);
        if (!matchesId && !matchesAlgo && !matchesMode) return false;
      }
      if (filterMode !== 'all' && s.mode !== filterMode) return false;
      if (filterAlgo !== 'all' && s.algorithm !== filterAlgo) return false;
      return true;
    });
  }, [sessionsList, searchTerm, filterMode, filterAlgo]);

  const highlightedSession = useMemo(() => {
    if (!highlightedSessionId) return null;
    return sessionsList.find((s) => s.session_id === highlightedSessionId) || null;
  }, [sessionsList, highlightedSessionId]);

  const iterations = useMemo(() => {
    return highlightedSession?.iterations_summary || [];
  }, [highlightedSession]);

  const maxIterationsCount = iterations.length || 1;

  useEffect(() => {
    setScrubberIndex(iterations.length > 0 ? iterations.length : 1);
    setIsPlaying(false);
  }, [highlightedSessionId, iterations.length]);

  useEffect(() => {
    if (isPlaying && maxIterationsCount > 1) {
      playIntervalRef.current = setInterval(() => {
        setScrubberIndex((prev) => {
          if (prev >= maxIterationsCount) {
            return 1;
          }
          return prev + 1;
        });
      }, 1600);
    } else {
      if (playIntervalRef.current) clearInterval(playIntervalRef.current);
    }
    return () => {
      if (playIntervalRef.current) clearInterval(playIntervalRef.current);
    };
  }, [isPlaying, maxIterationsCount]);

  const currentScrubbedRecord = useMemo(() => {
    if (iterations.length === 0) return null;
    const found = iterations.find((it) => it.iteration === scrubberIndex);
    return found || iterations[iterations.length - 1];
  }, [iterations, scrubberIndex]);

  const sessionA = useMemo(() => {
    return sessionsList.find((s) => s.session_id === ablationAId) || null;
  }, [sessionsList, ablationAId]);

  const sessionB = useMemo(() => {
    return sessionsList.find((s) => s.session_id === ablationBId) || null;
  }, [sessionsList, ablationBId]);

  const handleInspectSession = async (sessionId: string) => {
    await loadHistoricalSession(sessionId);
    if (onInspectSession) {
      onInspectSession(sessionId);
    }
  };

  const handleInspectCurrentIteration = async () => {
    if (!highlightedSession) return;
    await loadHistoricalSession(highlightedSession.session_id);
    setSelectedIteration(scrubberIndex);
    if (onInspectSession) {
      onInspectSession(highlightedSession.session_id);
    }
  };

  const requestDeleteSession = (sessionId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setPendingDeleteId(sessionId);
  };

  const confirmDeleteSession = async () => {
    if (!pendingDeleteId) return;
    const targetId = pendingDeleteId;
    setPendingDeleteId(null);
    await deleteSession(targetId);
    if (highlightedSessionId === targetId) {
      const remaining = sessionsList.filter((s) => s.session_id !== targetId);
      setHighlightedSessionId(remaining.length > 0 ? remaining[0].session_id : null);
    }
  };

  const inferSlotConfig = (tactic: string | undefined, slotConfig?: any) => {
    if (slotConfig && (slotConfig.slot_1 || slotConfig.slot_2 || slotConfig.slot_3 || slotConfig.slot_4)) {
      return {
        slot1: slotConfig.slot_1?.tactic_id
          ? `${slotConfig.slot_1.tactic_id} • ${slotConfig.slot_1.name || slotConfig.slot_1.tactic_id}`
          : 'SLOT_1_01 • Base XOR Key 0x5A',
        slot2: slotConfig.slot_2?.tactic_id
          ? `${slotConfig.slot_2.tactic_id} • ${slotConfig.slot_2.name || slotConfig.slot_2.tactic_id}`
          : 'SLOT_2_01 • AMSI Patch in-place',
        slot3: slotConfig.slot_3?.tactic_id
          ? `${slotConfig.slot_3.tactic_id} • ${slotConfig.slot_3.name || slotConfig.slot_3.tactic_id}`
          : 'SLOT_3_01 • Indirect Syscall stub',
        slot4: slotConfig.slot_4?.tactic_id
          ? `${slotConfig.slot_4.tactic_id} • ${slotConfig.slot_4.name || slotConfig.slot_4.tactic_id}`
          : 'SLOT_4_01 • Remote Thread Injection',
      };
    }
    if (!tactic) {
      return {
        slot1: 'SLOT_1_01 • Base XOR Key 0x5A',
        slot2: 'SLOT_2_01 • AMSI Patch in-place',
        slot3: 'SLOT_3_01 • Indirect Syscall stub',
        slot4: 'SLOT_4_01 • Remote Thread Injection',
      };
    }
    const isSyscall = tactic.includes('Syscall') || tactic.includes('SLOT_3');
    const isHollowing = tactic.includes('Hollowing') || tactic.includes('SLOT_4_02');
    const isEtw = tactic.includes('ETW') || tactic.includes('SLOT_2');
    const isEntropy = tactic.includes('Entropy') || tactic.includes('SLOT_1_02');

    return {
      slot1: isEntropy ? 'SLOT_1_02 • Entropy Reduction' : 'SLOT_1_01 • Dynamic Multi-byte XOR',
      slot2: isEtw ? 'SLOT_2_02 • ETW EventWrite Hardware BP' : 'SLOT_2_01 • AMSI Pattern Override',
      slot3: isSyscall ? tactic : 'SLOT_3_02 • Direct Syscall with Random Trampoline',
      slot4: isHollowing ? 'SLOT_4_02 • Process Hollowing (RuntimeBroker.exe)' : 'SLOT_4_01 • Remote Thread Injection',
    };
  };

  const handleCopyLatex = () => {
    if (!sessionA || !sessionB) return;
    const itersA = sessionA.iterations_summary || [];
    const itersB = sessionB.iterations_summary || [];
    const maxLen = Math.max(itersA.length, itersB.length);

    let rows = '';
    for (let i = 1; i <= maxLen; i++) {
      const recA = itersA.find((it) => it.iteration === i);
      const recB = itersB.find((it) => it.iteration === i);
      const scoreA = recA ? recA.score.toFixed(1) : '--';
      const tacticA = recA ? recA.selected_tactic.replace(/_/g, '\\_') : '--';
      const scoreB = recB ? recB.score.toFixed(1) : '--';
      const tacticB = recB ? recB.selected_tactic.replace(/_/g, '\\_') : '--';
      const delta = recA && recB ? (recA.score - recB.score > 0 ? `+${(recA.score - recB.score).toFixed(1)}` : (recA.score - recB.score).toFixed(1)) : '--';

      rows += `      ${i} & ${tacticA} & ${scoreA} & ${tacticB} & ${scoreB} & ${delta} \\\\\n`;
    }

    const latex = `% Bảng so sánh thực nghiệm đối chứng AI-WATF (Thuật toán DeepSeek-R1+UCB vs UCB1 thuần)
\\begin{table}[htbp]
  \\centering
  \\small
  \\caption{So sánh quá trình thích ứng và hội tụ: DeepSeek-R1 + UCB1 (Phiên A) vs UCB1 Baseline (Phiên B)}
  \\begin{tabular}{c l c l c c}
    \\hline
    \\textbf{Vòng} & \\textbf{Kỹ thuật (A)} & \\textbf{Điểm (A)} & \\textbf{Kỹ thuật (B)} & \\textbf{Điểm (B)} & \\textbf{Chênh lệch ($\\Delta$)} \\\\
    \\hline
${rows}    \\hline
  \\end{tabular}
\\end{table}`;

    navigator.clipboard.writeText(latex);
    setCopiedType('latex');
    setTimeout(() => setCopiedType(null), 2000);
  };

  const handleCopyMarkdown = () => {
    if (!sessionA || !sessionB) return;
    const itersA = sessionA.iterations_summary || [];
    const itersB = sessionB.iterations_summary || [];
    const maxLen = Math.max(itersA.length, itersB.length);

    let rows = '| Vòng | Kỹ thuật Phiên A (R1+UCB) | Điểm A | Kỹ thuật Phiên B (UCB1) | Điểm B | Delta (A - B) |\n';
    rows += '| :--- | :--- | :---: | :--- | :---: | :---: |\n';

    for (let i = 1; i <= maxLen; i++) {
      const recA = itersA.find((it) => it.iteration === i);
      const recB = itersB.find((it) => it.iteration === i);
      const scoreA = recA ? recA.score.toFixed(1) : '--';
      const tacticA = recA ? recA.selected_tactic : '--';
      const scoreB = recB ? recB.score.toFixed(1) : '--';
      const tacticB = recB ? recB.selected_tactic : '--';
      const delta = recA && recB ? (recA.score - recB.score > 0 ? `+${(recA.score - recB.score).toFixed(1)}` : (recA.score - recB.score).toFixed(1)) : '--';

      rows += `| #${i} | \`${tacticA}\` | **${scoreA}** | \`${tacticB}\` | ${scoreB} | ${delta} |\n`;
    }

    navigator.clipboard.writeText(rows);
    setCopiedType('markdown');
    setTimeout(() => setCopiedType(null), 2000);
  };

  const svgGridStroke = isDark ? '#27272A' : '#E4E4E7';
  const svgTickText = isDark ? '#A1A1AA' : '#52525B';
  const svgAxisLine = isDark ? '#3F3F46' : '#D4D4D8';
  const svgDotStroke = isDark ? '#111114' : '#FFFFFF';

  return (
    <div
      className={clsx(
        'flex-1 flex bg-white dark:bg-[#09090B] font-sans',
        isA4Mode ? 'flex-col h-auto overflow-visible' : 'flex-col lg:flex-row h-full overflow-hidden'
      )}
    >
      <ConfirmDialog
        isOpen={pendingDeleteId !== null}
        title="Xác nhận xóa phiên thực nghiệm"
        description={`Bạn có chắc muốn xóa bản ghi phiên chạy "${pendingDeleteId ?? ''}"? Thao tác này sẽ gỡ bỏ toàn bộ dữ liệu vòng lặp của phiên khỏi cơ sở dữ liệu lịch sử.`}
        confirmLabel="Xóa phiên"
        cancelLabel="Hủy bỏ"
        variant="danger"
        onConfirm={confirmDeleteSession}
        onCancel={() => setPendingDeleteId(null)}
      />

      {/* 1. Left Master Pane (hidden on clean A4 capture or stacked cleanly above on A4) */}
      <div
        data-capture-hide="true"
        className={clsx(
          'border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#0C0C0F] flex flex-col shrink-0',
          isA4Mode ? 'w-full max-h-56 border-b' : 'w-full lg:w-80 max-h-72 lg:max-h-none border-b lg:border-b-0 lg:border-r'
        )}
      >
        {/* Mode Switcher Pill */}
        <div className="p-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114]">
          <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-900 p-0.5 rounded-md border border-zinc-200/70 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setViewMode('single')}
              aria-pressed={viewMode === 'single'}
              className={clsx(
                'flex-1 py-1.5 rounded text-xs font-medium text-center transition-colors cursor-pointer flex items-center justify-center gap-1.5',
                viewMode === 'single'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-2xs font-semibold'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
              )}
            >
              <Sliders size={12} aria-hidden="true" />
              <span>Tua thời gian</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('ablation')}
              aria-pressed={viewMode === 'ablation'}
              className={clsx(
                'flex-1 py-1.5 rounded text-xs font-medium text-center transition-colors cursor-pointer flex items-center justify-center gap-1.5',
                viewMode === 'ablation'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-2xs font-semibold'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
              )}
            >
              <GitCompare size={12} aria-hidden="true" />
              <span>Đối chứng 2 phiên</span>
            </button>
          </div>
        </div>

        {/* Search & Filter Bar */}
        <div className="p-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] space-y-2 shrink-0">
          <div className="relative">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-600 dark:text-zinc-400" aria-hidden="true" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              aria-label="Tìm phiên theo mã phiên hoặc thuật toán"
              placeholder="Tìm theo mã phiên, thuật toán..."
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-md pl-8 pr-3 py-1.5 text-xs text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-500 dark:placeholder:text-zinc-400 focus:border-blue-600 focus:bg-white dark:focus:bg-zinc-950 transition-colors"
            />
          </div>

          <div className="flex items-center justify-between gap-1 text-xs">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                aria-pressed={filterMode === 'all'}
                className={clsx(
                  'px-2 py-0.5 rounded text-xs font-medium transition-colors cursor-pointer',
                  filterMode === 'all'
                    ? 'bg-zinc-900 dark:bg-blue-600 text-white'
                    : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                )}
              >
                Tất cả
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('live')}
                aria-pressed={filterMode === 'live'}
                className={clsx(
                  'px-2 py-0.5 rounded text-xs font-medium transition-colors cursor-pointer',
                  filterMode === 'live'
                    ? 'bg-emerald-700 text-white'
                    : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                )}
              >
                Live
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('dry-run')}
                aria-pressed={filterMode === 'dry-run'}
                className={clsx(
                  'px-2 py-0.5 rounded text-xs font-medium transition-colors cursor-pointer',
                  filterMode === 'dry-run'
                    ? 'bg-blue-700 text-white'
                    : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                )}
              >
                Dry-run
              </button>
            </div>

            <button
              type="button"
              onClick={() => fetchSessionsList()}
              disabled={isLoadingSessions}
              aria-label="Làm mới danh sách phiên chạy"
              className="p-1.5 rounded text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              title="Làm mới danh sách"
            >
              <RotateCcw size={13} className={clsx(isLoadingSessions && 'animate-spin')} aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1 text-xs">
            <span className="text-zinc-600 dark:text-zinc-400 text-xs uppercase font-mono mr-0.5">Thuật toán:</span>
            <button
              type="button"
              onClick={() => setFilterAlgo('all')}
              aria-pressed={filterAlgo === 'all'}
              className={clsx(
                'px-2 py-0.5 rounded text-xs font-mono transition-colors cursor-pointer',
                filterAlgo === 'all'
                  ? 'bg-zinc-900 dark:bg-blue-600 text-white'
                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              )}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setFilterAlgo('ucb_llm')}
              aria-pressed={filterAlgo === 'ucb_llm'}
              className={clsx(
                'px-2 py-0.5 rounded text-xs font-mono transition-colors cursor-pointer',
                filterAlgo === 'ucb_llm'
                  ? 'bg-zinc-900 dark:bg-blue-600 text-white'
                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              )}
            >
              R1+UCB
            </button>
            <button
              type="button"
              onClick={() => setFilterAlgo('ucb_only')}
              aria-pressed={filterAlgo === 'ucb_only'}
              className={clsx(
                'px-2 py-0.5 rounded text-xs font-mono transition-colors cursor-pointer',
                filterAlgo === 'ucb_only'
                  ? 'bg-zinc-900 dark:bg-blue-600 text-white'
                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              )}
            >
              UCB1
            </button>
          </div>
        </div>

        {/* Sessions List */}
        <div className="flex-1 overflow-y-auto divide-y divide-zinc-200 dark:divide-zinc-800">
          {filteredSessions.length === 0 ? (
            <div className="p-8 text-center text-zinc-600 dark:text-zinc-400 text-xs">
              Không có phiên chạy nào phù hợp
            </div>
          ) : (
            filteredSessions.map((s) => {
              const isHighlighted = highlightedSessionId === s.session_id;
              const isCurrentlyActive = selectedSessionId === s.session_id;
              const isAblationA = ablationAId === s.session_id;
              const isAblationB = ablationBId === s.session_id;

              return (
                <div
                  key={s.session_id}
                  onClick={() => {
                    if (viewMode === 'single') {
                      setHighlightedSessionId(s.session_id);
                    } else {
                      if (!ablationAId || (ablationAId !== s.session_id && ablationBId)) {
                        setAblationAId(s.session_id);
                      } else if (!ablationBId || ablationBId !== s.session_id) {
                        setAblationBId(s.session_id);
                      }
                    }
                  }}
                  className={clsx(
                    'p-3 transition-colors cursor-pointer text-xs relative group',
                    viewMode === 'single' && isHighlighted
                      ? 'bg-white dark:bg-[#111114] font-medium border-l-2 border-l-blue-600 dark:border-l-blue-400'
                      : 'hover:bg-zinc-100/80 dark:hover:bg-zinc-900/70',
                    viewMode === 'ablation' &&
                      (isAblationA || isAblationB) &&
                      'bg-blue-50/50 dark:bg-blue-950/35 border-l-2 border-l-blue-600 dark:border-l-blue-400'
                  )}
                >
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {viewMode === 'ablation' && (
                        <span
                          className={clsx(
                            'w-4 h-4 rounded text-[10px] font-mono font-bold flex items-center justify-center shrink-0',
                            isAblationA
                              ? 'bg-blue-600 text-white'
                              : isAblationB
                              ? 'bg-amber-600 text-white'
                              : 'bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-200'
                          )}
                        >
                          {isAblationA ? 'A' : isAblationB ? 'B' : '·'}
                        </span>
                      )}
                      <span className="font-mono text-xs font-semibold text-zinc-950 dark:text-zinc-50 truncate">
                        {s.session_id}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => requestDeleteSession(s.session_id, e)}
                      aria-label={`Xóa phiên ${s.session_id}`}
                      className="opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100 text-zinc-600 dark:text-zinc-400 hover:text-rose-700 dark:hover:text-rose-400 p-1 rounded hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-opacity cursor-pointer"
                      title="Xóa phiên"
                    >
                      <Trash2 size={13} aria-hidden="true" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                    <span className="font-mono uppercase">{s.mode}</span>
                    <span aria-hidden="true">•</span>
                    <span className="font-mono">{s.algorithm === 'ucb_only' ? 'UCB1' : 'R1+UCB'}</span>
                    <span aria-hidden="true">•</span>
                    <span className="font-mono tabular-nums">{s.total_iterations || 0} vòng</span>
                  </div>

                  <div className="flex items-center justify-between mt-1 pt-1 border-t border-zinc-200/70 dark:border-zinc-800 text-xs">
                    <span className="text-zinc-600 dark:text-zinc-400">Điểm cao nhất:</span>
                    <span className="font-mono font-bold text-zinc-950 dark:text-zinc-50 tabular-nums">
                      {s.best_score?.toFixed(1) || '--'} đ
                    </span>
                  </div>

                  {isCurrentlyActive && (
                    <div className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-1.5 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" aria-hidden="true" />
                      Đang xem lại
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* 2. Right Detail Pane */}
      <div className={clsx('flex-1 flex flex-col bg-white dark:bg-[#111114] min-w-0', isA4Mode ? 'overflow-visible' : 'overflow-hidden')}>
        {viewMode === 'single' ? (
          highlightedSession ? (
            <div className={clsx('flex-1 flex flex-col', isA4Mode ? 'h-auto overflow-visible' : 'h-full overflow-hidden')}>
              {/* Detail Header */}
              <div className="min-h-12 py-2 px-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 shrink-0 bg-white dark:bg-[#111114]">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-xs font-bold text-zinc-950 dark:text-zinc-50 truncate">
                    {highlightedSession.session_id}
                  </span>
                  <span className="text-zinc-300 dark:text-zinc-700 hidden sm:inline" aria-hidden="true">|</span>
                  <span className="text-xs text-zinc-600 dark:text-zinc-400 font-mono hidden sm:inline">
                    {highlightedSession.algorithm === 'ucb_only' ? 'Thuật toán đối chứng UCB1' : 'DeepSeek-R1 + UCB'}
                  </span>
                </div>

                <div data-capture-hide="true" className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleInspectCurrentIteration}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 transition-colors cursor-pointer"
                    title={`Nạp riêng vòng #${scrubberIndex} vào Dashboard`}
                  >
                    <span>Nạp Vòng #{scrubberIndex}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleInspectSession(highlightedSession.session_id)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-white bg-zinc-900 hover:bg-zinc-800 dark:bg-blue-600 dark:hover:bg-blue-500 transition-colors cursor-pointer"
                  >
                    <span>Nạp toàn bộ phiên</span>
                    <ArrowRight size={12} aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Metric Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 dark:divide-zinc-800 border-b border-zinc-200 dark:border-zinc-800 shrink-0 bg-zinc-50/50 dark:bg-zinc-900/40">
                <div className="p-3">
                  <span className="text-xs text-zinc-600 dark:text-zinc-400 uppercase tracking-wider font-sans font-medium block">
                    Tổng số vòng lặp
                  </span>
                  <span className="text-lg font-bold font-mono text-zinc-950 dark:text-zinc-50 tabular-nums">
                    {highlightedSession.total_iterations || 0}
                  </span>
                </div>
                <div className="p-3">
                  <span className="text-xs text-zinc-600 dark:text-zinc-400 uppercase tracking-wider font-sans font-medium block">
                    Điểm cao nhất đạt được
                  </span>
                  <span className="text-lg font-bold font-mono text-blue-700 dark:text-blue-400 tabular-nums">
                    {highlightedSession.best_score?.toFixed(1) || '--'}
                    <span className="text-xs text-zinc-600 dark:text-zinc-400 font-sans font-normal">
                      {' '}
                      / {highlightedSession.target_score || 80}đ
                    </span>
                  </span>
                </div>
                <div className="p-3">
                  <span className="text-xs text-zinc-600 dark:text-zinc-400 uppercase tracking-wider font-sans font-medium block">
                    Kết quả hội tụ
                  </span>
                  <span className="text-xs font-bold font-sans text-emerald-700 dark:text-emerald-400 block mt-1">
                    {(highlightedSession.best_score || 0) >= (highlightedSession.target_score || 80)
                      ? 'ĐẠT NGƯỠNG THÀNH CÔNG (≥ 80)'
                      : 'HOÀN TẤT THỬ NGHIỆM'}
                  </span>
                </div>
              </div>

              {/* Time-Travel Scrubber Bar */}
              <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114]">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <Clock size={14} className="text-blue-700 dark:text-blue-400" aria-hidden="true" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-zinc-950 dark:text-zinc-50">
                      Thanh tua thời gian (Time-Travel Scrubber)
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 font-mono text-xs">
                    <span className="text-zinc-600 dark:text-zinc-400">Đang chọn:</span>
                    <span className="font-bold text-blue-700 dark:text-blue-300 tabular-nums bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded border border-blue-200 dark:border-blue-800">
                      Vòng #{scrubberIndex} / {maxIterationsCount}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setScrubberIndex((prev) => Math.max(1, prev - 1))}
                      disabled={scrubberIndex <= 1}
                      aria-label="Vòng trước"
                      className="p-1.5 rounded border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 disabled:pointer-events-none text-zinc-700 dark:text-zinc-200 cursor-pointer"
                      title="Vòng trước"
                    >
                      <ChevronLeft size={14} aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsPlaying(!isPlaying)}
                      aria-label={isPlaying ? 'Tạm dừng tự chạy' : 'Tự động tua qua các vòng'}
                      aria-pressed={isPlaying}
                      className={clsx(
                        'p-1.5 rounded border transition-colors cursor-pointer flex items-center justify-center',
                        isPlaying
                          ? 'bg-amber-100 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200'
                          : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200'
                      )}
                      title={isPlaying ? 'Tạm dừng tự chạy' : 'Tự động tua qua các vòng'}
                    >
                      {isPlaying ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
                    </button>

                    <button
                      type="button"
                      onClick={() => setScrubberIndex((prev) => Math.min(maxIterationsCount, prev + 1))}
                      disabled={scrubberIndex >= maxIterationsCount}
                      aria-label="Vòng kế tiếp"
                      className="p-1.5 rounded border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 disabled:pointer-events-none text-zinc-700 dark:text-zinc-200 cursor-pointer"
                      title="Vòng kế tiếp"
                    >
                      <ChevronRight size={14} aria-hidden="true" />
                    </button>
                  </div>

                  <div className="flex-1 relative flex items-center">
                    <input
                      type="range"
                      min={1}
                      max={maxIterationsCount}
                      value={scrubberIndex}
                      aria-label="Chọn vòng lặp trên thanh tua thời gian"
                      onChange={(e) => {
                        setIsPlaying(false);
                        setScrubberIndex(Number(e.target.value));
                      }}
                      className="w-full h-2 bg-zinc-200 dark:bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-blue-600 dark:accent-blue-500"
                    />
                  </div>
                </div>

                {currentScrubbedRecord && (
                  <div className="mt-3 p-3 bg-zinc-50/80 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-zinc-950 dark:text-zinc-50 bg-white dark:bg-zinc-950 px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-700">
                          Vòng #{currentScrubbedRecord.iteration}
                        </span>
                        <span className="font-mono text-blue-700 dark:text-blue-400 font-semibold">
                          {currentScrubbedRecord.selected_tactic}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={clsx(
                            'px-2 py-0.5 rounded text-xs font-sans font-medium border',
                            currentScrubbedRecord.classification_status === 'Callback_Established'
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                              : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                          )}
                        >
                          {currentScrubbedRecord.classification_status === 'Callback_Established'
                            ? 'C2 đã kết nối'
                            : currentScrubbedRecord.classification_status || 'Đã kiểm thử'}
                        </span>
                        <span className="font-mono text-base font-bold text-zinc-950 dark:text-zinc-50 tabular-nums">
                          {currentScrubbedRecord.score.toFixed(1)}
                          <span className="text-xs text-zinc-600 dark:text-zinc-400 font-normal">đ</span>
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-zinc-200/60 dark:border-zinc-800 font-mono text-xs">
                      {Object.entries(inferSlotConfig(currentScrubbedRecord.selected_tactic, (currentScrubbedRecord as any).slot_configuration)).map(
                        ([key, val], idx) => (
                          <div key={key} className="bg-white dark:bg-[#111114] p-2 rounded border border-zinc-200 dark:border-zinc-800">
                            <span className="text-zinc-600 dark:text-zinc-400 block text-xs uppercase font-sans">
                              Slot 0{idx + 1}
                            </span>
                            <span className="text-zinc-900 dark:text-zinc-100 font-medium break-words block">{val}</span>
                          </div>
                        )
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Iterations Ledger Table */}
              <div className={clsx('flex-1 flex flex-col min-h-0', isA4Mode ? 'overflow-visible' : 'overflow-hidden')}>
                <div className="px-4 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 font-sans text-xs font-semibold text-zinc-800 dark:text-zinc-200 flex items-center justify-between shrink-0">
                  <span className="uppercase tracking-wider">Lịch sử toàn bộ các vòng lặp</span>
                  <span className="font-mono text-zinc-600 dark:text-zinc-400 text-xs tabular-nums">
                    {iterations.length} bản ghi
                  </span>
                </div>

                <div className={clsx('flex-1', isA4Mode ? 'overflow-visible' : 'overflow-auto')}>
                  <table className={clsx('w-full text-xs text-left font-sans', isA4Mode ? 'min-w-0' : 'min-w-[480px]')}>
                    <thead className="bg-zinc-50 dark:bg-zinc-900 text-xs text-zinc-600 dark:text-zinc-400 uppercase tracking-wider border-b border-zinc-200 dark:border-zinc-800 font-sans font-medium sticky top-0 z-10">
                      <tr>
                        <th className="px-4 py-2 font-medium">Vòng</th>
                        <th className="px-4 py-2 font-medium">Kỹ thuật lựa chọn</th>
                        <th className="px-4 py-2 font-medium">Trạng thái kết nối</th>
                        <th className="px-4 py-2 font-medium text-right">Điểm số</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                      {iterations.length > 0 ? (
                        iterations.map((iter) => {
                          const isCurrentScrub = iter.iteration === scrubberIndex;
                          return (
                            <tr
                              key={iter.iteration}
                              onClick={() => setScrubberIndex(iter.iteration)}
                              className={clsx(
                                'transition-colors cursor-pointer',
                                isCurrentScrub
                                  ? 'bg-blue-50/65 dark:bg-blue-950/45 font-medium'
                                  : 'hover:bg-zinc-50/80 dark:hover:bg-zinc-900/60'
                              )}
                            >
                              <td className="px-4 py-2.5 font-mono font-bold text-zinc-950 dark:text-zinc-50 tabular-nums">
                                #{iter.iteration}
                              </td>
                              <td className="px-4 py-2.5 font-mono text-blue-700 dark:text-blue-400 font-medium">
                                {iter.selected_tactic || '--'}
                              </td>
                              <td className="px-4 py-2.5">
                                <span
                                  className={clsx(
                                    'px-2 py-0.5 rounded text-xs font-sans font-medium',
                                    iter.classification_status === 'Callback_Established'
                                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700'
                                  )}
                                >
                                  {iter.classification_status === 'Callback_Established'
                                    ? 'C2 đã kết nối'
                                    : iter.classification_status || 'Đã đánh giá'}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 font-mono font-bold text-right text-zinc-950 dark:text-zinc-50 tabular-nums">
                                {typeof iter.score === 'number' ? iter.score.toFixed(1) : '--'}
                                <span className="font-sans font-normal text-zinc-600 dark:text-zinc-400 ml-0.5">đ</span>
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={4} className="p-8 text-center text-zinc-600 dark:text-zinc-400 font-sans">
                            Không có dữ liệu chi tiết cho phiên này
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 bg-zinc-50/60 dark:bg-[#09090B]">
              <div className="max-w-sm rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111114] p-6 text-center space-y-2">
                <div className="w-10 h-10 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center mx-auto text-zinc-600 dark:text-zinc-400">
                  <RotateCcw size={16} aria-hidden="true" />
                </div>
                <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">Chưa chọn phiên thử nghiệm</div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-normal">
                  Vui lòng chọn một phiên chạy từ danh sách bên trái để kiểm tra chi tiết các vòng lặp và điểm số đánh giá.
                </p>
              </div>
            </div>
          )
        ) : (
          /* Ablation Comparison Split View */
          sessionA && sessionB ? (
            <div className={clsx('flex-1 flex flex-col', isA4Mode ? 'h-auto overflow-visible' : 'h-full overflow-y-auto')}>
              <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                <div>
                  <div className="flex items-center gap-2">
                    <GitCompare size={15} className="text-blue-700 dark:text-blue-400" aria-hidden="true" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-950 dark:text-zinc-50">
                      So sánh Đối chứng Hiệu năng Thử nghiệm (Ablation Study)
                    </h3>
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                    Đối chiếu quá trình tối ưu và tốc độ hội tụ giữa 2 phiên chạy với thuật toán / cấu hình khác nhau.
                  </p>
                </div>

                <div data-capture-hide="true" className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopyMarkdown}
                    aria-label="Sao chép bảng đối chứng dạng Markdown"
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                  >
                    {copiedType === 'markdown' ? <Check size={12} className="text-emerald-600 dark:text-emerald-400" aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
                    <span>{copiedType === 'markdown' ? 'Đã sao chép MD' : 'Bảng Markdown'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyLatex}
                    aria-label="Sao chép bảng đối chứng dạng mã LaTeX"
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-white bg-zinc-900 hover:bg-zinc-800 dark:bg-blue-600 dark:hover:bg-blue-500 transition-colors cursor-pointer shadow-xs"
                  >
                    {copiedType === 'latex' ? <Check size={12} className="text-emerald-400" aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
                    <span>{copiedType === 'latex' ? 'Đã sao chép LaTeX' : 'Bảng LaTeX Luận văn'}</span>
                  </button>
                </div>
              </div>

              {/* Sessions Selector Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 dark:divide-zinc-800 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 text-xs">
                <div className="p-3 bg-blue-50/40 dark:bg-blue-950/30">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-mono text-xs uppercase font-bold text-blue-800 dark:text-blue-300 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-blue-600 dark:bg-blue-400" aria-hidden="true" />
                      Phiên A: {sessionA.algorithm === 'ucb_only' ? 'UCB1 Baseline' : 'DeepSeek-R1 + UCB1'}
                    </span>
                    <span className="font-mono text-xs text-zinc-600 dark:text-zinc-400 truncate">{sessionA.session_id}</span>
                  </div>
                  <div className="text-xs text-zinc-700 dark:text-zinc-300">
                    Chế độ: <strong className="font-mono uppercase">{sessionA.mode}</strong> • Vòng hội tụ:{' '}
                    <strong className="font-mono text-zinc-950 dark:text-zinc-50">{sessionA.total_iterations} vòng</strong> • Điểm cao nhất:{' '}
                    <strong className="font-mono text-blue-700 dark:text-blue-400">{sessionA.best_score?.toFixed(1)}đ</strong>
                  </div>
                </div>

                <div className="p-3 bg-amber-50/40 dark:bg-amber-950/25">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-mono text-xs uppercase font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-amber-600 dark:bg-amber-400" aria-hidden="true" />
                      Phiên B: {sessionB.algorithm === 'ucb_only' ? 'UCB1 Baseline' : 'DeepSeek-R1 + UCB1'}
                    </span>
                    <span className="font-mono text-xs text-zinc-600 dark:text-zinc-400 truncate">{sessionB.session_id}</span>
                  </div>
                  <div className="text-xs text-zinc-700 dark:text-zinc-300">
                    Chế độ: <strong className="font-mono uppercase">{sessionB.mode}</strong> • Vòng hội tụ:{' '}
                    <strong className="font-mono text-zinc-950 dark:text-zinc-50">{sessionB.total_iterations} vòng</strong> • Điểm cao nhất:{' '}
                    <strong className="font-mono text-amber-700 dark:text-amber-400">{sessionB.best_score?.toFixed(1)}đ</strong>
                  </div>
                </div>
              </div>

              {/* Ablation Delta KPI Highlights */}
              <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114]">
                <div className="text-xs font-mono text-zinc-600 dark:text-zinc-400 uppercase tracking-wider mb-2">
                  Chỉ số Đối chứng Cốt lõi (Delta Metrics)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900">
                    <span className="text-xs text-zinc-600 dark:text-zinc-400 font-sans uppercase tracking-wider block">
                      Tốc độ hội tụ (Số vòng)
                    </span>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="font-mono text-xl font-bold text-zinc-950 dark:text-zinc-50 tabular-nums">
                        {sessionA.total_iterations} vs {sessionB.total_iterations}
                      </span>
                      <span
                        className={clsx(
                          'text-xs font-mono font-bold',
                          sessionA.total_iterations <= sessionB.total_iterations
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        )}
                      >
                        {sessionA.total_iterations - sessionB.total_iterations > 0
                          ? `+${sessionA.total_iterations - sessionB.total_iterations}`
                          : sessionA.total_iterations - sessionB.total_iterations}
                        vòng
                      </span>
                    </div>
                    <span className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 block">
                      {sessionB.total_iterations > 0 && sessionA.total_iterations < sessionB.total_iterations
                        ? `Nhanh hơn ${Math.round(((sessionB.total_iterations - sessionA.total_iterations) / sessionB.total_iterations) * 100)}%`
                        : sessionB.total_iterations > 0 && sessionA.total_iterations > sessionB.total_iterations
                        ? `Chậm hơn ${Math.round(((sessionA.total_iterations - sessionB.total_iterations) / sessionB.total_iterations) * 100)}%`
                        : 'Tương đương'}
                    </span>
                  </div>

                  <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900">
                    <span className="text-xs text-zinc-600 dark:text-zinc-400 font-sans uppercase tracking-wider block">
                      Điểm né tránh tối đa
                    </span>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="font-mono text-xl font-bold text-blue-700 dark:text-blue-400 tabular-nums">
                        {sessionA.best_score?.toFixed(1)}đ
                      </span>
                      <span
                        className={clsx(
                          'text-xs font-mono font-bold',
                          (sessionA.best_score || 0) >= (sessionB.best_score || 0)
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        )}
                      >
                        {(sessionA.best_score || 0) - (sessionB.best_score || 0) >= 0
                          ? `+${((sessionA.best_score || 0) - (sessionB.best_score || 0)).toFixed(1)}đ`
                          : `${((sessionA.best_score || 0) - (sessionB.best_score || 0)).toFixed(1)}đ`}
                      </span>
                    </div>
                    <span className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 block">
                      So với đối chứng {sessionB.best_score?.toFixed(1)}đ
                    </span>
                  </div>

                  <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900">
                    <span className="text-xs text-zinc-600 dark:text-zinc-400 font-sans uppercase tracking-wider block">
                      Vượt ngưỡng Target (≥80)
                    </span>
                    <div className="flex items-baseline gap-1 mt-1">
                      <span className="font-sans text-sm font-bold text-emerald-700 dark:text-emerald-400">
                        {(sessionA.best_score || 0) >= 80 ? '✓ ĐẠT (Phiên A)' : 'Chưa đạt'}
                      </span>
                    </div>
                    <span className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 block">
                      Phiên B: {(sessionB.best_score || 0) >= 80 ? '✓ Đạt' : '✗ Chưa đạt'}
                    </span>
                  </div>

                  <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900">
                    <span className="text-xs text-zinc-600 dark:text-zinc-400 font-sans uppercase tracking-wider block">
                      Đánh giá thực nghiệm
                    </span>
                    <div className="flex items-baseline gap-1 mt-1">
                      <span className="font-sans text-xs font-bold text-zinc-950 dark:text-zinc-50">
                        {(() => {
                          const scoreA = sessionA.best_score || 0;
                          const scoreB = sessionB.best_score || 0;
                          if (scoreA > scoreB) {
                            return 'Phiên A vượt trội điểm';
                          } else if (scoreA < scoreB) {
                            return 'Phiên B vượt trội điểm';
                          } else {
                            if (sessionA.total_iterations < sessionB.total_iterations) {
                              return 'Phiên A hội tụ nhanh hơn';
                            } else if (sessionA.total_iterations > sessionB.total_iterations) {
                              return 'Phiên B hội tụ nhanh hơn';
                            }
                            return 'Hiệu quả tương đương';
                          }
                        })()}
                      </span>
                    </div>
                    <span className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 block">
                      {sessionA.best_score !== undefined && sessionB.best_score !== undefined && sessionA.best_score >= sessionB.best_score
                        ? 'Tối ưu hóa evasion score tốt hơn hoặc bằng'
                        : 'Cần thêm vòng lặp để hội tụ'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Dual Convergence Overlay Chart (SVG Canvas) */}
              <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114]">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <TrendingUp size={14} className="text-zinc-700 dark:text-zinc-300" aria-hidden="true" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-zinc-950 dark:text-zinc-50">
                      Biểu đồ so sánh điểm số giữa hai phiên thực nghiệm
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs font-mono">
                    <div className="flex items-center gap-1.5 text-blue-700 dark:text-blue-400">
                      <span className="w-3 h-0.5 bg-blue-600 dark:bg-blue-400 inline-block" />
                      <span>Phiên A ({sessionA.algorithm === 'ucb_only' ? 'UCB1' : 'R1+UCB'})</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                      <span className="w-3 h-0.5 bg-amber-600 dark:bg-amber-400 inline-block border-t border-dashed" />
                      <span>Phiên B ({sessionB.algorithm === 'ucb_only' ? 'UCB1' : 'R1+UCB'})</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-rose-700 dark:text-rose-400">
                      <span className="w-3 h-0.5 bg-rose-600 dark:bg-rose-400 inline-block" />
                      <span>Ngưỡng 80đ</span>
                    </div>
                  </div>
                </div>

                <div className="h-44 w-full bg-zinc-50/70 dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-2 relative">
                  {(() => {
                    const itersA = sessionA.iterations_summary || [];
                    const itersB = sessionB.iterations_summary || [];
                    const maxIters = Math.max(itersA.length, itersB.length, 5);

                    const getY = (score: number) => 85 - (score / 100) * 70;
                    const getX = (iter: number) => 25 + ((iter - 1) / (maxIters - 1)) * 250;

                    const pointsA = itersA.map((it) => `${getX(it.iteration)},${getY(it.score)}`).join(' ');
                    const pointsB = itersB.map((it) => `${getX(it.iteration)},${getY(it.score)}`).join(' ');

                    return (
                      <svg className="w-full h-full" viewBox="0 0 300 100" preserveAspectRatio="none">
                        <line x1="20" y1="15" x2="285" y2="15" stroke={svgGridStroke} strokeWidth="0.8" strokeDasharray="3 3" />
                        <text x="18" y="17" fill={svgTickText} fontSize="7" textAnchor="end" fontFamily="monospace">100</text>

                        <line x1="20" y1="29" x2="285" y2="29" stroke={isDark ? '#FB7185' : '#FDA4AF'} strokeWidth="0.8" strokeDasharray="3 2" />
                        <text x="18" y="31" fill={isDark ? '#FB7185' : '#E11D48'} fontSize="7" textAnchor="end" fontFamily="monospace">80</text>

                        <line x1="20" y1="50" x2="285" y2="50" stroke={svgGridStroke} strokeWidth="0.8" strokeDasharray="3 3" />
                        <text x="18" y="52" fill={svgTickText} fontSize="7" textAnchor="end" fontFamily="monospace">50</text>

                        <line x1="20" y1="85" x2="285" y2="85" stroke={svgAxisLine} strokeWidth="1" />
                        <text x="18" y="87" fill={svgTickText} fontSize="7" textAnchor="end" fontFamily="monospace">0</text>

                        {Array.from({ length: maxIters }).map((_, i) => (
                          <g key={i}>
                            <line x1={getX(i + 1)} y1="85" x2={getX(i + 1)} y2="88" stroke={svgTickText} strokeWidth="0.8" />
                            <text x={getX(i + 1)} y="96" fill={svgTickText} fontSize="7" textAnchor="middle" fontFamily="monospace">
                              #{i + 1}
                            </text>
                          </g>
                        ))}

                        {pointsA && (
                          <polyline fill="none" stroke={isDark ? '#3B82F6' : '#2563EB'} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" points={pointsA} />
                        )}

                        {pointsB && (
                          <polyline fill="none" stroke={isDark ? '#F59E0B' : '#D97706'} strokeWidth="2" strokeDasharray="4 2" strokeLinecap="round" strokeLinejoin="round" points={pointsB} />
                        )}

                        {itersA.map((it) => (
                          <circle key={`A-${it.iteration}`} cx={getX(it.iteration)} cy={getY(it.score)} r="2.5" fill={isDark ? '#3B82F6' : '#2563EB'} stroke={svgDotStroke} strokeWidth="1" />
                        ))}

                        {itersB.map((it) => (
                          <rect key={`B-${it.iteration}`} x={getX(it.iteration) - 2} y={getY(it.score) - 2} width="4" height="4" fill={isDark ? '#F59E0B' : '#D97706'} stroke={svgDotStroke} strokeWidth="0.8" />
                        ))}
                      </svg>
                    );
                  })()}
                </div>
              </div>

              {/* Side-by-side Iteration Comparison Ledger Table */}
              <div className="flex-1 p-4 bg-white dark:bg-[#111114]">
                <div className="text-xs font-semibold uppercase tracking-wider text-zinc-950 dark:text-zinc-50 mb-2">
                  Bảng Đối chiếu Từng Vòng Thử Nghiệm
                </div>
                <div className={clsx('border border-zinc-200 dark:border-zinc-800 rounded-lg', isA4Mode ? 'overflow-visible' : 'overflow-x-auto')}>
                  <table className={clsx('w-full text-xs text-left font-sans', isA4Mode ? 'min-w-0' : 'min-w-[600px]')}>
                    <thead className="bg-zinc-50 dark:bg-zinc-900 text-xs text-zinc-600 dark:text-zinc-400 uppercase tracking-wider border-b border-zinc-200 dark:border-zinc-800 font-sans font-medium">
                      <tr>
                        <th className="px-2.5 py-2 font-medium">Vòng</th>
                        <th className="px-2.5 py-2 font-medium text-blue-900 dark:text-blue-300 bg-blue-50/40 dark:bg-blue-950/30">Kỹ thuật (Phiên A)</th>
                        <th className="px-2.5 py-2 font-medium text-right text-blue-900 dark:text-blue-300 bg-blue-50/40 dark:bg-blue-950/30">Điểm A</th>
                        <th className="px-2.5 py-2 font-medium text-amber-900 dark:text-amber-300 bg-amber-50/40 dark:bg-amber-950/25">Kỹ thuật (Phiên B)</th>
                        <th className="px-2.5 py-2 font-medium text-right text-amber-900 dark:text-amber-300 bg-amber-50/40 dark:bg-amber-950/25">Điểm B</th>
                        <th className="px-2.5 py-2 font-medium text-right">Chênh lệch (Δ)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 font-mono text-xs">
                      {(() => {
                        const itersA = sessionA.iterations_summary || [];
                        const itersB = sessionB.iterations_summary || [];
                        const maxLen = Math.max(itersA.length, itersB.length);

                        return Array.from({ length: maxLen }).map((_, idx) => {
                          const i = idx + 1;
                          const recA = itersA.find((it) => it.iteration === i);
                          const recB = itersB.find((it) => it.iteration === i);
                          const scoreA = recA ? recA.score : null;
                          const scoreB = recB ? recB.score : null;
                          const delta = scoreA !== null && scoreB !== null ? scoreA - scoreB : null;

                          return (
                            <tr key={i} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/50 transition-colors">
                              <td className="px-2.5 py-2 font-bold text-zinc-950 dark:text-zinc-50 tabular-nums">#{i}</td>
                              <td className="px-2.5 py-2 text-blue-700 dark:text-blue-400 bg-blue-50/20 dark:bg-blue-950/20 break-words">
                                {recA?.selected_tactic || '--'}
                              </td>
                              <td className="px-2.5 py-2 text-right font-bold text-zinc-950 dark:text-zinc-50 bg-blue-50/20 dark:bg-blue-950/20 tabular-nums">
                                {scoreA !== null ? `${scoreA.toFixed(1)}đ` : '--'}
                              </td>
                              <td className="px-2.5 py-2 text-amber-800 dark:text-amber-400 bg-amber-50/20 dark:bg-amber-950/15 break-words">
                                {recB?.selected_tactic || '--'}
                              </td>
                              <td className="px-2.5 py-2 text-right font-bold text-zinc-950 dark:text-zinc-50 bg-amber-50/20 dark:bg-amber-950/15 tabular-nums">
                                {scoreB !== null ? `${scoreB.toFixed(1)}đ` : '--'}
                              </td>
                              <td className="px-2.5 py-2 text-right tabular-nums">
                                {delta !== null ? (
                                  <span
                                    className={clsx(
                                      'px-1.5 py-0.5 rounded text-xs font-bold font-mono',
                                      delta > 0
                                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                        : delta < 0
                                        ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                                    )}
                                  >
                                    {delta > 0 ? `+${delta.toFixed(1)}` : delta.toFixed(1)}
                                  </span>
                                ) : (
                                  <span className="text-zinc-600 dark:text-zinc-400">--</span>
                                )}
                              </td>
                            </tr>
                          );
                        });
                      })()}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 bg-zinc-50/60 dark:bg-[#09090B]">
              <div className="max-w-md rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111114] p-6 text-center space-y-2">
                <div className="w-10 h-10 rounded-full bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 flex items-center justify-center mx-auto text-blue-700 dark:text-blue-400">
                  <GitCompare size={16} aria-hidden="true" />
                </div>
                <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">Cần chọn ít nhất 2 phiên để đối chứng</div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-normal">
                  Vui lòng bấm chọn 2 phiên chạy trong danh sách bên trái (gán nhãn A và B) để hệ thống tự động so sánh tốc độ hội tụ và vẽ đồ thị đối chứng song song.
                </p>
              </div>
            </div>
          )
        )}
      </div>
    </div>
  );
}
