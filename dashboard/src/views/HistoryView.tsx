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

  // View mode: 'single' (Scrubber) or 'ablation' (2-session diff)
  const [viewMode, setViewMode] = useState<'single' | 'ablation'>('single');

  // Search and filters
  const [searchTerm, setSearchTerm] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'live' | 'dry-run'>('all');
  const [filterAlgo, setFilterAlgo] = useState<'all' | 'ucb_llm' | 'ucb_only'>('all');

  // Single inspect selection
  const [highlightedSessionId, setHighlightedSessionId] = useState<string | null>(null);

  // Time-travel scrubber state
  const [scrubberIndex, setScrubberIndex] = useState<number>(1);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const playIntervalRef = useRef<any>(null);

  // Ablation comparison selection (Session A & Session B)
  const [ablationAId, setAblationAId] = useState<string | null>(null);
  const [ablationBId, setAblationBId] = useState<string | null>(null);
  const [copiedType, setCopiedType] = useState<'latex' | 'markdown' | null>(null);

  useEffect(() => {
    fetchSessionsList();
  }, [fetchSessionsList]);

  // Set default selections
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

  // Filtered sessions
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

  // Reset scrubber when session changes
  useEffect(() => {
    setScrubberIndex(iterations.length > 0 ? iterations.length : 1);
    setIsPlaying(false);
  }, [highlightedSessionId, iterations.length]);

  // Auto-play scrubber logic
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

  // Ablation sessions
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

  const handleDeleteSession = async (sessionId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (window.confirm(`Xác nhận xóa bản ghi phiên chạy ${sessionId}?`)) {
      await deleteSession(sessionId);
      if (highlightedSessionId === sessionId) {
        const remaining = sessionsList.filter((s) => s.session_id !== sessionId);
        setHighlightedSessionId(remaining.length > 0 ? remaining[0].session_id : null);
      }
    }
  };

  // Helper to infer 4 slots from tactic name or slot configuration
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

  // Copy LaTeX Table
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

  // Copy Markdown Table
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

  return (
    <div className="flex-1 flex h-full bg-white overflow-hidden font-sans">
      {/* 1. Left Master Pane (320px) */}
      <div className="w-80 border-r border-zinc-200 bg-zinc-50/60 flex flex-col shrink-0">
        {/* Mode Switcher Pill */}
        <div className="p-2.5 border-b border-zinc-200 bg-white">
          <div className="flex items-center gap-1 bg-zinc-100 p-0.5 rounded-md">
            <button
              type="button"
              onClick={() => setViewMode('single')}
              className={clsx(
                'flex-1 py-1 rounded text-xs font-medium text-center transition-colors cursor-pointer flex items-center justify-center gap-1.5',
                viewMode === 'single' ? 'bg-white text-zinc-950 shadow-2xs font-semibold' : 'text-zinc-600 hover:text-zinc-900'
              )}
            >
              <Sliders size={12} />
              <span>Tua thời gian</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('ablation')}
              className={clsx(
                'flex-1 py-1 rounded text-xs font-medium text-center transition-colors cursor-pointer flex items-center justify-center gap-1.5',
                viewMode === 'ablation' ? 'bg-white text-zinc-950 shadow-2xs font-semibold' : 'text-zinc-600 hover:text-zinc-900'
              )}
            >
              <GitCompare size={12} />
              <span>Đối chứng 2 phiên</span>
            </button>
          </div>
        </div>

        {/* Search & Filter Bar */}
        <div className="p-3 border-b border-zinc-200 bg-white space-y-2 shrink-0">
          <div className="relative">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm theo mã phiên, thuật toán..."
              className="w-full bg-zinc-50 border border-zinc-200 rounded-md pl-8 pr-3 py-1.5 text-xs text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-400 focus:bg-white transition-colors"
            />
          </div>

          <div className="flex items-center justify-between gap-1 text-[11px]">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={clsx(
                  'px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer',
                  filterMode === 'all' ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:bg-zinc-100'
                )}
              >
                Tất cả
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('live')}
                className={clsx(
                  'px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer',
                  filterMode === 'live' ? 'bg-emerald-600 text-white' : 'text-zinc-600 hover:bg-zinc-100'
                )}
              >
                Live
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('dry-run')}
                className={clsx(
                  'px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer',
                  filterMode === 'dry-run' ? 'bg-blue-600 text-white' : 'text-zinc-600 hover:bg-zinc-100'
                )}
              >
                Dry-run
              </button>
            </div>

            <button
              type="button"
              onClick={() => fetchSessionsList()}
              disabled={isLoadingSessions}
              className="p-1 rounded text-zinc-400 hover:text-zinc-900 transition-colors cursor-pointer"
              title="Làm mới danh sách"
            >
              <RotateCcw size={12} className={clsx(isLoadingSessions && 'animate-spin')} />
            </button>
          </div>

          <div className="flex items-center gap-1 text-[11px]">
            <span className="text-zinc-400 text-[10px] uppercase font-mono mr-0.5">Thuật toán:</span>
            <button
              type="button"
              onClick={() => setFilterAlgo('all')}
              className={clsx(
                'px-1.5 py-0.5 rounded text-[10px] font-mono transition-colors cursor-pointer',
                filterAlgo === 'all' ? 'bg-zinc-800 text-white' : 'text-zinc-600 hover:bg-zinc-100'
              )}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setFilterAlgo('ucb_llm')}
              className={clsx(
                'px-1.5 py-0.5 rounded text-[10px] font-mono transition-colors cursor-pointer',
                filterAlgo === 'ucb_llm' ? 'bg-zinc-800 text-white' : 'text-zinc-600 hover:bg-zinc-100'
              )}
            >
              R1+UCB
            </button>
            <button
              type="button"
              onClick={() => setFilterAlgo('ucb_only')}
              className={clsx(
                'px-1.5 py-0.5 rounded text-[10px] font-mono transition-colors cursor-pointer',
                filterAlgo === 'ucb_only' ? 'bg-zinc-800 text-white' : 'text-zinc-600 hover:bg-zinc-100'
              )}
            >
              UCB1
            </button>
          </div>
        </div>

        {/* Sessions List */}
        <div className="flex-1 overflow-y-auto divide-y divide-zinc-200">
          {filteredSessions.length === 0 ? (
            <div className="p-8 text-center text-zinc-400 text-xs">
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
                    viewMode === 'single' && isHighlighted ? 'bg-white font-medium shadow-none' : 'hover:bg-zinc-100/60',
                    viewMode === 'ablation' && (isAblationA || isAblationB) && 'bg-blue-50/40 border-l-2 border-l-blue-600'
                  )}
                >
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {viewMode === 'ablation' && (
                        <span
                          className={clsx(
                            'w-4 h-4 rounded text-[9.5px] font-mono font-bold flex items-center justify-center shrink-0',
                            isAblationA ? 'bg-blue-600 text-white' : isAblationB ? 'bg-amber-600 text-white' : 'bg-zinc-200 text-zinc-600'
                          )}
                        >
                          {isAblationA ? 'A' : isAblationB ? 'B' : '·'}
                        </span>
                      )}
                      <span className="font-mono text-xs font-semibold text-zinc-900 truncate">
                        {s.session_id}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => handleDeleteSession(s.session_id, e)}
                      className="opacity-0 group-hover:opacity-100 text-zinc-400 hover:text-rose-600 p-0.5 rounded transition-opacity cursor-pointer"
                      title="Xóa phiên"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>

                  <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                    <span className="font-mono uppercase">{s.mode}</span>
                    <span>•</span>
                    <span className="font-mono">{s.algorithm === 'ucb_only' ? 'UCB1' : 'R1+UCB'}</span>
                    <span>•</span>
                    <span className="font-mono tabular-nums">{s.total_iterations || 0} vòng</span>
                  </div>

                  <div className="flex items-center justify-between mt-1 pt-1 border-t border-zinc-100 text-[11px]">
                    <span className="text-zinc-400">Điểm cao nhất:</span>
                    <span className="font-mono font-bold text-zinc-900 tabular-nums">
                      {s.best_score?.toFixed(1) || '--'} pts
                    </span>
                  </div>

                  {isCurrentlyActive && (
                    <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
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
      <div className="flex-1 flex flex-col bg-white overflow-hidden">
        {viewMode === 'single' ? (
          highlightedSession ? (
            <div className="flex-1 flex flex-col h-full overflow-hidden">
              {/* Detail Header (48px) */}
              <div className="h-12 px-4 border-b border-zinc-200 flex items-center justify-between shrink-0 bg-white">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-xs font-bold text-zinc-900 truncate">
                    {highlightedSession.session_id}
                  </span>
                  <span className="text-zinc-300">|</span>
                  <span className="text-xs text-zinc-500 font-mono">
                    {highlightedSession.algorithm === 'ucb_only' ? 'Thuật toán đối chứng UCB1' : 'DeepSeek-R1 + UCB'}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleInspectCurrentIteration}
                    className="flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 border border-zinc-200 transition-colors cursor-pointer"
                    title={`Nạp riêng vòng #${scrubberIndex} vào Dashboard`}
                  >
                    <span>Nạp Vòng #{scrubberIndex}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleInspectSession(highlightedSession.session_id)}
                    className="flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium text-white bg-zinc-900 hover:bg-zinc-800 transition-colors cursor-pointer"
                  >
                    <span>Nạp toàn bộ phiên</span>
                    <ArrowRight size={12} />
                  </button>
                </div>
              </div>

              {/* Metric Strip (3 columns) */}
              <div className="grid grid-cols-3 divide-x divide-zinc-200 border-b border-zinc-200 shrink-0 bg-zinc-50/50">
                <div className="p-3">
                  <span className="text-[11px] text-zinc-500 uppercase tracking-wider font-sans font-medium block">
                    Tổng số vòng lặp
                  </span>
                  <span className="text-lg font-bold font-mono text-zinc-900 tabular-nums">
                    {highlightedSession.total_iterations || 0}
                  </span>
                </div>
                <div className="p-3">
                  <span className="text-[11px] text-zinc-500 uppercase tracking-wider font-sans font-medium block">
                    Điểm cao nhất đạt được
                  </span>
                  <span className="text-lg font-bold font-mono text-blue-600 tabular-nums">
                    {highlightedSession.best_score?.toFixed(1) || '--'}
                    <span className="text-xs text-zinc-400 font-sans font-normal">
                      {' '}
                      / {highlightedSession.target_score || 80}đ
                    </span>
                  </span>
                </div>
                <div className="p-3">
                  <span className="text-[11px] text-zinc-500 uppercase tracking-wider font-sans font-medium block">
                    Kết quả hội tụ
                  </span>
                  <span className="text-xs font-bold font-sans text-emerald-700 block mt-1">
                    {(highlightedSession.best_score || 0) >= (highlightedSession.target_score || 80)
                      ? 'ĐẠT NGƯỠNG THÀNH CÔNG (≥ 80)'
                      : 'HOÀN TẤT THỬ NGHIỆM'}
                  </span>
                </div>
              </div>

              {/* Time-Travel Scrubber Bar */}
              <div className="p-4 border-b border-zinc-200 bg-white">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Clock size={14} className="text-blue-600" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-zinc-900">
                      Thanh tua thời gian (Time-Travel Scrubber)
                    </span>
                  </div>

                  <div className="flex items-center gap-1 font-mono text-xs">
                    <span className="text-zinc-500">Đang chọn:</span>
                    <span className="font-bold text-blue-600 tabular-nums bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                      Vòng #{scrubberIndex} / {maxIterationsCount}
                    </span>
                  </div>
                </div>

                {/* Scrubber Controls */}
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setScrubberIndex((prev) => Math.max(1, prev - 1))}
                      disabled={scrubberIndex <= 1}
                      className="p-1.5 rounded border border-zinc-200 hover:bg-zinc-100 disabled:opacity-30 disabled:pointer-events-none text-zinc-700 cursor-pointer"
                      title="Vòng trước"
                    >
                      <ChevronLeft size={14} />
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsPlaying(!isPlaying)}
                      className={clsx(
                        'p-1.5 rounded border transition-colors cursor-pointer flex items-center justify-center',
                        isPlaying
                          ? 'bg-amber-100 border-amber-300 text-amber-900'
                          : 'border-zinc-200 hover:bg-zinc-100 text-zinc-700'
                      )}
                      title={isPlaying ? 'Tạm dừng tự chạy' : 'Tự động tua qua các vòng'}
                    >
                      {isPlaying ? <Pause size={14} /> : <Play size={14} />}
                    </button>

                    <button
                      type="button"
                      onClick={() => setScrubberIndex((prev) => Math.min(maxIterationsCount, prev + 1))}
                      disabled={scrubberIndex >= maxIterationsCount}
                      className="p-1.5 rounded border border-zinc-200 hover:bg-zinc-100 disabled:opacity-30 disabled:pointer-events-none text-zinc-700 cursor-pointer"
                      title="Vòng kế tiếp"
                    >
                      <ChevronRight size={14} />
                    </button>
                  </div>

                  {/* Scrubber slider track */}
                  <div className="flex-1 relative flex items-center">
                    <input
                      type="range"
                      min={1}
                      max={maxIterationsCount}
                      value={scrubberIndex}
                      onChange={(e) => {
                        setIsPlaying(false);
                        setScrubberIndex(Number(e.target.value));
                      }}
                      className="w-full h-2 bg-zinc-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                    />
                  </div>
                </div>

                {/* Iteration Snapshot Card */}
                {currentScrubbedRecord && (
                  <div className="mt-3 p-3 bg-zinc-50/80 border border-zinc-200 rounded-lg text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-zinc-950 bg-white px-2 py-0.5 rounded border border-zinc-200">
                          Vòng #{currentScrubbedRecord.iteration}
                        </span>
                        <span className="font-mono text-blue-700 font-semibold">
                          {currentScrubbedRecord.selected_tactic}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={clsx(
                            'px-2 py-0.5 rounded text-[11px] font-sans font-medium border',
                            currentScrubbedRecord.classification_status === 'Callback_Established'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-zinc-100 text-zinc-600 border-zinc-200'
                          )}
                        >
                          {currentScrubbedRecord.classification_status === 'Callback_Established'
                            ? 'C2 đã kết nối'
                            : currentScrubbedRecord.classification_status || 'Đã kiểm thử'}
                        </span>
                        <span className="font-mono text-base font-bold text-zinc-950 tabular-nums">
                          {currentScrubbedRecord.score.toFixed(1)}
                          <span className="text-xs text-zinc-400 font-normal">đ</span>
                        </span>
                      </div>
                    </div>

                    {/* 4-Slot Micro Breakdown */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 border-t border-zinc-200/60 font-mono text-[10.5px]">
                      {Object.entries(inferSlotConfig(currentScrubbedRecord.selected_tactic, (currentScrubbedRecord as any).slot_configuration)).map(
                        ([key, val], idx) => (
                          <div key={key} className="bg-white p-1.5 rounded border border-zinc-200">
                            <span className="text-zinc-400 block text-[9.5px] uppercase font-sans">
                              Slot 0{idx + 1}
                            </span>
                            <span className="text-zinc-800 font-medium truncate block">{val}</span>
                          </div>
                        )
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Iterations Ledger Table */}
              <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
                <div className="px-4 py-2 border-b border-zinc-200 bg-zinc-50/70 font-sans text-xs font-semibold text-zinc-700 flex items-center justify-between shrink-0">
                  <span className="uppercase tracking-wider">Lịch sử toàn bộ các vòng lặp</span>
                  <span className="font-mono text-zinc-500 text-[11px] tabular-nums">
                    {iterations.length} bản ghi
                  </span>
                </div>

                <div className="flex-1 overflow-y-auto">
                  <table className="w-full text-xs text-left font-sans">
                    <thead className="bg-zinc-50 text-[11px] text-zinc-500 uppercase tracking-wider border-b border-zinc-200 font-sans font-medium sticky top-0 z-10">
                      <tr>
                        <th className="px-4 py-2 font-medium">Vòng</th>
                        <th className="px-4 py-2 font-medium">Kỹ thuật lựa chọn</th>
                        <th className="px-4 py-2 font-medium">Trạng thái kết nối</th>
                        <th className="px-4 py-2 font-medium text-right">Điểm số</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {iterations.length > 0 ? (
                        iterations.map((iter) => {
                          const isCurrentScrub = iter.iteration === scrubberIndex;
                          return (
                            <tr
                              key={iter.iteration}
                              onClick={() => setScrubberIndex(iter.iteration)}
                              className={clsx(
                                'transition-colors cursor-pointer',
                                isCurrentScrub ? 'bg-blue-50/60 font-medium' : 'hover:bg-zinc-50/80'
                              )}
                            >
                              <td className="px-4 py-2.5 font-mono font-bold text-zinc-900 tabular-nums">
                                #{iter.iteration}
                              </td>
                              <td className="px-4 py-2.5 font-mono text-blue-600 font-medium">
                                {iter.selected_tactic || '--'}
                              </td>
                              <td className="px-4 py-2.5">
                                <span
                                  className={clsx(
                                    'px-1.5 py-0.5 rounded text-[11px] font-sans font-medium',
                                    iter.classification_status === 'Callback_Established'
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : 'bg-zinc-100 text-zinc-600 border border-zinc-200'
                                  )}
                                >
                                  {iter.classification_status === 'Callback_Established'
                                    ? 'C2 đã kết nối'
                                    : iter.classification_status || 'Đã đánh giá'}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 font-mono font-bold text-right text-zinc-900 tabular-nums">
                                {typeof iter.score === 'number' ? iter.score.toFixed(1) : '--'}
                                <span className="font-sans font-normal text-zinc-500 ml-0.5">đ</span>
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={4} className="p-8 text-center text-zinc-400 font-sans">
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
            <div className="flex-1 flex flex-col items-center justify-center p-8 bg-zinc-50/60">
              <div className="max-w-sm rounded-lg border border-dashed border-zinc-300 bg-white p-6 text-center space-y-2">
                <div className="w-10 h-10 rounded-full bg-zinc-100 border border-zinc-200 flex items-center justify-center mx-auto text-zinc-500">
                  <RotateCcw size={16} />
                </div>
                <div className="text-xs font-semibold text-zinc-800">Chưa chọn phiên thử nghiệm</div>
                <p className="text-[11px] text-zinc-500 leading-normal">
                  Vui lòng chọn một phiên chạy từ danh sách bên trái để kiểm tra chi tiết các vòng lặp và điểm số đánh giá.
                </p>
              </div>
            </div>
          )
        ) : (
          /* =========================================================================
             Ablation Comparison Split View (Đối chứng song song 2 phiên)
             ========================================================================= */
          sessionA && sessionB ? (
            <div className="flex-1 flex flex-col h-full overflow-y-auto">
              {/* Header & Export Actions */}
              <div className="p-4 border-b border-zinc-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                <div>
                  <div className="flex items-center gap-2">
                    <GitCompare size={15} className="text-blue-600" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-900">
                      So sánh Đối chứng Hiệu năng Thử nghiệm (Ablation Study)
                    </h3>
                  </div>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    Đối chiếu quá trình tối ưu và tốc độ hội tụ giữa 2 phiên chạy với thuật toán / cấu hình khác nhau.
                  </p>
                </div>

                {/* 1-Click LaTeX & Markdown Export */}
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopyMarkdown}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-zinc-700 bg-white border border-zinc-200 hover:bg-zinc-50 transition-colors cursor-pointer"
                  >
                    {copiedType === 'markdown' ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                    <span>{copiedType === 'markdown' ? 'Đã sao chép MD' : 'Bảng Markdown'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyLatex}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-white bg-zinc-900 hover:bg-zinc-800 transition-colors cursor-pointer shadow-xs"
                  >
                    {copiedType === 'latex' ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                    <span>{copiedType === 'latex' ? 'Đã sao chép LaTeX' : 'Bảng LaTeX Luận văn'}</span>
                  </button>
                </div>
              </div>

              {/* Sessions Selector Strip */}
              <div className="grid grid-cols-2 divide-x divide-zinc-200 border-b border-zinc-200 bg-zinc-50/70 text-xs">
                {/* Session A Card */}
                <div className="p-3 bg-blue-50/30">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono text-[10.5px] uppercase font-bold text-blue-800 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-blue-600" />
                      Phiên A: {sessionA.algorithm === 'ucb_only' ? 'UCB1 Baseline' : 'DeepSeek-R1 + UCB1'}
                    </span>
                    <span className="font-mono text-[11px] text-zinc-500">{sessionA.session_id}</span>
                  </div>
                  <div className="text-[11px] text-zinc-600">
                    Chế độ: <strong className="font-mono uppercase">{sessionA.mode}</strong> • Vòng hội tụ:{' '}
                    <strong className="font-mono text-zinc-900">{sessionA.total_iterations} vòng</strong> • Điểm cao nhất:{' '}
                    <strong className="font-mono text-blue-600">{sessionA.best_score?.toFixed(1)}đ</strong>
                  </div>
                </div>

                {/* Session B Card */}
                <div className="p-3 bg-amber-50/30">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono text-[10.5px] uppercase font-bold text-amber-800 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-amber-600" />
                      Phiên B: {sessionB.algorithm === 'ucb_only' ? 'UCB1 Baseline' : 'DeepSeek-R1 + UCB1'}
                    </span>
                    <span className="font-mono text-[11px] text-zinc-500">{sessionB.session_id}</span>
                  </div>
                  <div className="text-[11px] text-zinc-600">
                    Chế độ: <strong className="font-mono uppercase">{sessionB.mode}</strong> • Vòng hội tụ:{' '}
                    <strong className="font-mono text-zinc-900">{sessionB.total_iterations} vòng</strong> • Điểm cao nhất:{' '}
                    <strong className="font-mono text-amber-700">{sessionB.best_score?.toFixed(1)}đ</strong>
                  </div>
                </div>
              </div>

              {/* Ablation Delta KPI Highlights */}
              <div className="p-4 border-b border-zinc-200 bg-white">
                <div className="text-[11px] font-mono text-zinc-500 uppercase tracking-wider mb-2">
                  Chỉ số Đối chứng Cốt lõi (Delta Metrics)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {/* Delta 1: Iterations */}
                  <div className="p-3 rounded-lg border border-zinc-200 bg-zinc-50/50">
                    <span className="text-[10px] text-zinc-500 font-sans uppercase tracking-wider block">
                      Tốc độ hội tụ (Số vòng)
                    </span>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="font-mono text-xl font-bold text-zinc-900 tabular-nums">
                        {sessionA.total_iterations} vs {sessionB.total_iterations}
                      </span>
                      <span
                        className={clsx(
                          'text-xs font-mono font-bold',
                          sessionA.total_iterations <= sessionB.total_iterations ? 'text-emerald-600' : 'text-amber-600'
                        )}
                      >
                        {sessionA.total_iterations - sessionB.total_iterations > 0
                          ? `+${sessionA.total_iterations - sessionB.total_iterations}`
                          : sessionA.total_iterations - sessionB.total_iterations}
                        vòng
                      </span>
                    </div>
                    <span className="text-[10px] text-zinc-400 mt-1 block">
                      {sessionB.total_iterations > 0 && sessionA.total_iterations < sessionB.total_iterations
                        ? `Nhanh hơn ${Math.round(((sessionB.total_iterations - sessionA.total_iterations) / sessionB.total_iterations) * 100)}%`
                        : sessionB.total_iterations > 0 && sessionA.total_iterations > sessionB.total_iterations
                        ? `Chậm hơn ${Math.round(((sessionA.total_iterations - sessionB.total_iterations) / sessionB.total_iterations) * 100)}%`
                        : 'Tương đương'}
                    </span>
                  </div>

                  {/* Delta 2: Best Score */}
                  <div className="p-3 rounded-lg border border-zinc-200 bg-zinc-50/50">
                    <span className="text-[10px] text-zinc-500 font-sans uppercase tracking-wider block">
                      Điểm né tránh tối đa
                    </span>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="font-mono text-xl font-bold text-blue-600 tabular-nums">
                        {sessionA.best_score?.toFixed(1)}đ
                      </span>
                      <span
                        className={clsx(
                          'text-xs font-mono font-bold',
                          (sessionA.best_score || 0) >= (sessionB.best_score || 0) ? 'text-emerald-600' : 'text-amber-600'
                        )}
                      >
                        {(sessionA.best_score || 0) - (sessionB.best_score || 0) >= 0
                          ? `+${((sessionA.best_score || 0) - (sessionB.best_score || 0)).toFixed(1)}đ`
                          : `${((sessionA.best_score || 0) - (sessionB.best_score || 0)).toFixed(1)}đ`}
                      </span>
                    </div>
                    <span className="text-[10px] text-zinc-400 mt-1 block">
                      So với đối chứng {sessionB.best_score?.toFixed(1)}đ
                    </span>
                  </div>

                  {/* Delta 3: Target Achievement */}
                  <div className="p-3 rounded-lg border border-zinc-200 bg-zinc-50/50">
                    <span className="text-[10px] text-zinc-500 font-sans uppercase tracking-wider block">
                      Vượt ngưỡng Target (≥80)
                    </span>
                    <div className="flex items-baseline gap-1 mt-1">
                      <span className="font-sans text-sm font-bold text-emerald-700">
                        {(sessionA.best_score || 0) >= 80 ? '✓ ĐẠT (Phiên A)' : 'Chưa đạt'}
                      </span>
                    </div>
                    <span className="text-[10px] text-zinc-400 mt-1 block">
                      Phiên B: {(sessionB.best_score || 0) >= 80 ? '✓ Đạt' : '✗ Chưa đạt'}
                    </span>
                  </div>

                  {/* Delta 4: Efficiency Verdict */}
                  <div className="p-3 rounded-lg border border-zinc-200 bg-zinc-50/50">
                    <span className="text-[10px] text-zinc-500 font-sans uppercase tracking-wider block">
                      Đánh giá thực nghiệm
                    </span>
                    <div className="flex items-baseline gap-1 mt-1">
                      <span className="font-sans text-xs font-bold text-zinc-900">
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
                    <span className="text-[10px] text-zinc-400 mt-1 block">
                      {sessionA.best_score !== undefined && sessionB.best_score !== undefined && sessionA.best_score >= sessionB.best_score
                        ? 'Tối ưu hóa evasion score tốt hơn hoặc bằng'
                        : 'Cần thêm vòng lặp để hội tụ'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Dual Convergence Overlay Chart (SVG Canvas) */}
              <div className="p-4 border-b border-zinc-200 bg-white">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <TrendingUp size={14} className="text-zinc-700" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-zinc-900">
                      Biểu đồ so sánh điểm số giữa hai phiên thực nghiệm
                    </span>
                  </div>

                  <div className="flex items-center gap-4 text-xs font-mono">
                    <div className="flex items-center gap-1.5 text-blue-700">
                      <span className="w-3 h-0.5 bg-blue-600 inline-block" />
                      <span>Phiên A ({sessionA.algorithm === 'ucb_only' ? 'UCB1' : 'R1+UCB'})</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-amber-700">
                      <span className="w-3 h-0.5 bg-amber-600 inline-block border-t border-dashed" />
                      <span>Phiên B ({sessionB.algorithm === 'ucb_only' ? 'UCB1' : 'R1+UCB'})</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-rose-600">
                      <span className="w-3 h-0.5 bg-rose-500 inline-block" />
                      <span>Ngưỡng 80đ</span>
                    </div>
                  </div>
                </div>

                {/* SVG Canvas */}
                <div className="h-44 w-full bg-zinc-50/60 rounded-lg border border-zinc-200 p-2 relative">
                  {(() => {
                    const itersA = sessionA.iterations_summary || [];
                    const itersB = sessionB.iterations_summary || [];
                    const maxIters = Math.max(itersA.length, itersB.length, 5);

                    // Map score 0-100 to y 85-15
                    const getY = (score: number) => 85 - (score / 100) * 70;
                    const getX = (iter: number) => 25 + ((iter - 1) / (maxIters - 1)) * 250;

                    const pointsA = itersA.map((it) => `${getX(it.iteration)},${getY(it.score)}`).join(' ');
                    const pointsB = itersB.map((it) => `${getX(it.iteration)},${getY(it.score)}`).join(' ');

                    return (
                      <svg className="w-full h-full" viewBox="0 0 300 100" preserveAspectRatio="none">
                        {/* Horizontal Grid lines */}
                        <line x1="20" y1="15" x2="285" y2="15" stroke="#e4e4e7" strokeWidth="0.8" strokeDasharray="3 3" />
                        <text x="18" y="17" fill="#a1a1aa" fontSize="7" textAnchor="end" fontFamily="monospace">100</text>

                        <line x1="20" y1="29" x2="285" y2="29" stroke="#fda4af" strokeWidth="0.8" strokeDasharray="3 2" />
                        <text x="18" y="31" fill="#e11d48" fontSize="7" textAnchor="end" fontFamily="monospace">80</text>

                        <line x1="20" y1="50" x2="285" y2="50" stroke="#e4e4e7" strokeWidth="0.8" strokeDasharray="3 3" />
                        <text x="18" y="52" fill="#a1a1aa" fontSize="7" textAnchor="end" fontFamily="monospace">50</text>

                        <line x1="20" y1="85" x2="285" y2="85" stroke="#d4d4d8" strokeWidth="1" />
                        <text x="18" y="87" fill="#a1a1aa" fontSize="7" textAnchor="end" fontFamily="monospace">0</text>

                        {/* X-axis ticks */}
                        {Array.from({ length: maxIters }).map((_, i) => (
                          <g key={i}>
                            <line x1={getX(i + 1)} y1="85" x2={getX(i + 1)} y2="88" stroke="#a1a1aa" strokeWidth="0.8" />
                            <text x={getX(i + 1)} y="96" fill="#71717a" fontSize="7" textAnchor="middle" fontFamily="monospace">
                              #{i + 1}
                            </text>
                          </g>
                        ))}

                        {/* Path A (Blue solid) */}
                        {pointsA && (
                          <polyline fill="none" stroke="#2563eb" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" points={pointsA} />
                        )}

                        {/* Path B (Amber dashed) */}
                        {pointsB && (
                          <polyline fill="none" stroke="#d97706" strokeWidth="2" strokeDasharray="4 2" strokeLinecap="round" strokeLinejoin="round" points={pointsB} />
                        )}

                        {/* Dot markers for A */}
                        {itersA.map((it) => (
                          <circle key={`A-${it.iteration}`} cx={getX(it.iteration)} cy={getY(it.score)} r="2.5" fill="#2563eb" stroke="#ffffff" strokeWidth="1" />
                        ))}

                        {/* Dot markers for B */}
                        {itersB.map((it) => (
                          <rect key={`B-${it.iteration}`} x={getX(it.iteration) - 2} y={getY(it.score) - 2} width="4" height="4" fill="#d97706" stroke="#ffffff" strokeWidth="0.8" />
                        ))}
                      </svg>
                    );
                  })()}
                </div>
              </div>

              {/* Side-by-side Iteration Comparison Ledger Table */}
              <div className="flex-1 p-4 bg-white">
                <div className="text-xs font-semibold uppercase tracking-wider text-zinc-900 mb-2">
                  Bảng Đối chiếu Từng Vòng Thử Nghiệm
                </div>
                <div className="border border-zinc-200 rounded-lg overflow-hidden">
                  <table className="w-full text-xs text-left font-sans">
                    <thead className="bg-zinc-50 text-[11px] text-zinc-500 uppercase tracking-wider border-b border-zinc-200 font-sans font-medium">
                      <tr>
                        <th className="px-3 py-2 font-medium w-16">Vòng</th>
                        <th className="px-3 py-2 font-medium text-blue-900 bg-blue-50/40">Kỹ thuật (Phiên A)</th>
                        <th className="px-3 py-2 font-medium text-right text-blue-900 bg-blue-50/40">Điểm A</th>
                        <th className="px-3 py-2 font-medium text-amber-900 bg-amber-50/40">Kỹ thuật (Phiên B)</th>
                        <th className="px-3 py-2 font-medium text-right text-amber-900 bg-amber-50/40">Điểm B</th>
                        <th className="px-3 py-2 font-medium text-right">Chênh lệch (Δ)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 font-mono text-[11.5px]">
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
                            <tr key={i} className="hover:bg-zinc-50/70 transition-colors">
                              <td className="px-3 py-2.5 font-bold text-zinc-900 tabular-nums">#{i}</td>
                              <td className="px-3 py-2.5 text-blue-700 bg-blue-50/20 truncate max-w-[160px]">
                                {recA?.selected_tactic || '--'}
                              </td>
                              <td className="px-3 py-2.5 text-right font-bold text-zinc-950 bg-blue-50/20 tabular-nums">
                                {scoreA !== null ? `${scoreA.toFixed(1)}đ` : '--'}
                              </td>
                              <td className="px-3 py-2.5 text-amber-800 bg-amber-50/20 truncate max-w-[160px]">
                                {recB?.selected_tactic || '--'}
                              </td>
                              <td className="px-3 py-2.5 text-right font-bold text-zinc-950 bg-amber-50/20 tabular-nums">
                                {scoreB !== null ? `${scoreB.toFixed(1)}đ` : '--'}
                              </td>
                              <td className="px-3 py-2.5 text-right tabular-nums">
                                {delta !== null ? (
                                  <span
                                    className={clsx(
                                      'px-1.5 py-0.5 rounded text-[11px] font-bold font-mono',
                                      delta > 0
                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                        : delta < 0
                                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                        : 'bg-zinc-100 text-zinc-600'
                                    )}
                                  >
                                    {delta > 0 ? `+${delta.toFixed(1)}` : delta.toFixed(1)}
                                  </span>
                                ) : (
                                  <span className="text-zinc-400">--</span>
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
            <div className="flex-1 flex flex-col items-center justify-center p-8 bg-zinc-50/60">
              <div className="max-w-md rounded-lg border border-dashed border-zinc-300 bg-white p-6 text-center space-y-2">
                <div className="w-10 h-10 rounded-full bg-blue-50 border border-blue-200 flex items-center justify-center mx-auto text-blue-600">
                  <GitCompare size={16} />
                </div>
                <div className="text-xs font-semibold text-zinc-800">Cần chọn ít nhất 2 phiên để đối chứng</div>
                <p className="text-[11px] text-zinc-500 leading-normal">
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
