import { useState, useEffect, useMemo } from 'react';
import {
  Search,
  X,
  CheckCircle2,
  AlertTriangle,
  Info,
} from 'lucide-react';
import clsx from 'clsx';
import allTacticsData from '../data_tactics.json';
import { buildApiUrl } from '../store/campaignStore';
import { useReportModeStore } from '../store/reportModeStore';

export interface TacticItem {
  tactic_id: string;
  slot: string;
  name: string;
  description: string;
  target_bottleneck: string;
  solves_telemetry_alerts: string[];
  introduces_telemetry_risks: string[];
  parameters?: Record<string, { type: string; options?: any[]; default?: any }>;
  arm_class?: 'naive' | 'evasion' | 'advanced' | string;
  template_snippet_path?: string;
}

const SLOT_DEFINITIONS = [
  {
    id: 'slot_1',
    label: 'SLOT 1: CHỮ KÝ TĨNH',
    sublabel: 'Dynamic Resolver, RCDATA, XOR & Entropy Reduction',
    expectedCount: 5,
  },
  {
    id: 'slot_2',
    label: 'SLOT 2: VÙNG NHỚ & AMSI/ETW',
    sublabel: 'Vô hiệu hóa bộ lọc bộ nhớ & ETW Patching',
    expectedCount: 4,
  },
  {
    id: 'slot_3',
    label: 'SLOT 3: SYSCALL & HOOKING',
    sublabel: 'Gọi ngắt hệ thống trực tiếp, né tránh NTDLL',
    expectedCount: 5,
  },
  {
    id: 'slot_4',
    label: 'SLOT 4: TIÊM TIẾN TRÌNH',
    sublabel: 'Remote Thread, APC, Hollowing & Stomping',
    expectedCount: 7,
  },
];

const CLASS_CONFIG: Record<string, { label: string; dotColor: string; bgBadge: string; textBadge: string }> = {
  naive: {
    label: 'Cơ bản',
    dotColor: 'bg-zinc-500 dark:bg-zinc-400',
    bgBadge: 'bg-zinc-100 dark:bg-zinc-800',
    textBadge: 'text-zinc-800 dark:text-zinc-200',
  },
  evasion: {
    label: 'Lẩn tránh',
    dotColor: 'bg-blue-600 dark:bg-blue-400',
    bgBadge: 'bg-blue-50 dark:bg-blue-950/70',
    textBadge: 'text-blue-800 dark:text-blue-300',
  },
  advanced: {
    label: 'Nâng cao',
    dotColor: 'bg-emerald-600 dark:bg-emerald-400',
    bgBadge: 'bg-emerald-50 dark:bg-emerald-950/70',
    textBadge: 'text-emerald-800 dark:text-emerald-300',
  },
};

const INITIAL_TACTICS: TacticItem[] = Array.isArray(allTacticsData)
  ? (allTacticsData as unknown as TacticItem[])
  : Array.isArray((allTacticsData as unknown as { tactics?: TacticItem[] })?.tactics)
    ? (allTacticsData as unknown as { tactics: TacticItem[] }).tactics
    : [];

export function SkillsCatalogView() {
  const [tactics, setTactics] = useState<TacticItem[]>(INITIAL_TACTICS);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [selectedTactic, setSelectedTactic] = useState<TacticItem | null>(null);
  const { isA4Mode, a4Width } = useReportModeStore();

  useEffect(() => {
    fetch(buildApiUrl('/api/tactics'))
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const nextTactics = Array.isArray(data)
          ? data
          : Array.isArray(data?.tactics)
            ? data.tactics
            : null;
        if (nextTactics && nextTactics.length > 0) {
          setTactics(nextTactics);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedTactic(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const filteredTactics = useMemo(() => {
    return tactics.filter((t) => {
      if (selectedClass !== 'all' && t.arm_class !== selectedClass) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchId = (t.tactic_id || '').toLowerCase().includes(q);
        const matchName = (t.name || '').toLowerCase().includes(q);
        const matchDesc = (t.description || '').toLowerCase().includes(q);
        const matchBottleneck = (t.target_bottleneck || '').toLowerCase().includes(q);
        return matchId || matchName || matchDesc || matchBottleneck;
      }

      return true;
    });
  }, [tactics, selectedClass, searchQuery]);

  const slotGroups = useMemo(() => {
    const groups: Record<string, TacticItem[]> = {
      slot_1: [],
      slot_2: [],
      slot_3: [],
      slot_4: [],
    };
    for (const t of filteredTactics) {
      if (groups[t.slot]) {
        groups[t.slot].push(t);
      }
    }
    for (const key of Object.keys(groups)) {
      groups[key].sort((a, b) => (a.tactic_id || '').localeCompare(b.tactic_id || ''));
    }
    return groups;
  }, [filteredTactics]);

  const slotTotals = useMemo(() => {
    const totals: Record<string, number> = {
      slot_1: 0,
      slot_2: 0,
      slot_3: 0,
      slot_4: 0,
    };
    for (const t of tactics) {
      if (totals[t.slot] !== undefined) {
        totals[t.slot] += 1;
      }
    }
    return totals;
  }, [tactics]);

  const stats = useMemo(() => {
    const naiveCount = tactics.filter((t) => t.arm_class === 'naive').length;
    const evasionCount = tactics.filter((t) => t.arm_class === 'evasion').length;
    const advancedCount = tactics.filter((t) => t.arm_class === 'advanced').length;
    return {
      total: tactics.length,
      naive: naiveCount,
      evasion: evasionCount,
      advanced: advancedCount,
    };
  }, [tactics]);

  return (
    <div
      className={clsx(
        'flex-1 flex flex-col bg-[#FAFAFA] dark:bg-[#09090B] font-sans relative',
        isA4Mode ? 'h-auto overflow-visible' : 'h-full overflow-hidden'
      )}
    >
      {/* 1. Top Sub-header & Filter Bar */}
      <div className="min-h-12 px-4 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div data-capture-hide="true" className="flex items-center gap-2 flex-1 min-w-[200px] max-w-sm">
          <div className="relative w-full">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-600 dark:text-zinc-400" aria-hidden="true" />
            <input
              type="text"
              aria-label="Tìm kiếm kỹ thuật, mã slot, điểm nghẽn"
              placeholder="Tìm kiếm kỹ thuật, mã slot, điểm nghẽn..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-zinc-200 dark:border-zinc-700 rounded-md bg-zinc-50 dark:bg-zinc-900 placeholder:text-zinc-500 dark:placeholder:text-zinc-400 text-zinc-950 dark:text-zinc-50 focus:border-blue-600 focus:bg-white dark:focus:bg-zinc-950 transition-colors"
            />
          </div>
        </div>

        {/* Class Filter Pills */}
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setSelectedClass('all')}
            aria-pressed={selectedClass === 'all'}
            className={clsx(
              'px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer',
              selectedClass === 'all'
                ? 'bg-zinc-900 dark:bg-blue-600 text-white'
                : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-950 dark:hover:text-white'
            )}
          >
            Tất cả ({tactics.length})
          </button>
          <button
            type="button"
            onClick={() => setSelectedClass('naive')}
            aria-pressed={selectedClass === 'naive'}
            className={clsx(
              'px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer flex items-center gap-1.5',
              selectedClass === 'naive'
                ? 'bg-zinc-900 dark:bg-zinc-700 text-white'
                : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-950 dark:hover:text-white'
            )}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-zinc-500 dark:bg-zinc-400" aria-hidden="true" />
            Cơ bản ({stats.naive})
          </button>
          <button
            type="button"
            onClick={() => setSelectedClass('evasion')}
            aria-pressed={selectedClass === 'evasion'}
            className={clsx(
              'px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer flex items-center gap-1.5',
              selectedClass === 'evasion'
                ? 'bg-blue-700 text-white'
                : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-950 dark:hover:text-white'
            )}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400" aria-hidden="true" />
            Lẩn tránh ({stats.evasion})
          </button>
          <button
            type="button"
            onClick={() => setSelectedClass('advanced')}
            aria-pressed={selectedClass === 'advanced'}
            className={clsx(
              'px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer flex items-center gap-1.5',
              selectedClass === 'advanced'
                ? 'bg-emerald-700 text-white'
                : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-950 dark:hover:text-white'
            )}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" aria-hidden="true" />
            Nâng cao ({stats.advanced})
          </button>
        </div>

        <div data-capture-hide="true" className="hidden xl:flex items-center text-xs text-zinc-600 dark:text-zinc-400 font-mono">
          <span>Nhấp vào kỹ thuật để xem chi tiết</span>
        </div>
      </div>

      {/* 2. Responsive 4-Column Matrix Grid */}
      <div className={clsx('flex-1 min-h-0 p-4', isA4Mode ? 'overflow-visible' : 'overflow-y-auto xl:overflow-hidden')}>
        <div
          className={clsx(
            'border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-[#111114] grid overflow-hidden shadow-xs',
            isA4Mode
              ? a4Width === 'wide'
                ? 'grid-cols-4 divide-x divide-zinc-200 dark:divide-zinc-800'
                : 'grid-cols-2 [&>*:nth-child(odd)]:border-r [&>*:nth-child(n+3)]:border-t [&>*]:border-zinc-200 dark:[&>*]:border-zinc-800'
              : 'xl:h-full grid-cols-1 md:grid-cols-2 xl:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-zinc-200 dark:divide-zinc-800'
          )}
        >
          {SLOT_DEFINITIONS.map((slot) => {
            const items = slotGroups[slot.id] || [];
            return (
              <div key={slot.id} className={clsx('flex flex-col min-h-0 bg-white dark:bg-[#111114]', isA4Mode ? '' : 'xl:h-full')}>
                {/* Column Header */}
                <div className="px-3 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/70 shrink-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-sans text-xs font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
                      {slot.label}
                    </span>
                    <span className="font-mono text-xs font-medium text-zinc-600 dark:text-zinc-400 tabular-nums shrink-0">
                      {items.length} / {slotTotals[slot.id] ?? slot.expectedCount}
                    </span>
                  </div>
                  <p className={clsx('text-xs text-zinc-600 dark:text-zinc-400 mt-0.5 font-sans', isA4Mode ? '' : 'truncate')}>
                    {slot.sublabel}
                  </p>
                </div>

                {/* Column Items List */}
                <div className={clsx('flex-1 divide-y divide-zinc-100 dark:divide-zinc-800/70 p-1.5 space-y-0.5', isA4Mode ? 'overflow-visible' : 'xl:overflow-y-auto')}>
                  {items.length === 0 ? (
                    <div className="p-4 text-center text-xs text-zinc-600 dark:text-zinc-400 font-sans">
                      Không có kỹ thuật phù hợp
                    </div>
                  ) : (
                    items.map((item) => {
                      const isSelected = selectedTactic?.tactic_id === item.tactic_id;
                      const armClass = item.arm_class || 'naive';
                      const classConf = CLASS_CONFIG[armClass] || CLASS_CONFIG.naive;

                      return (
                        <button
                          key={item.tactic_id}
                          type="button"
                          onClick={() => setSelectedTactic(item)}
                          aria-pressed={isSelected}
                          className={clsx(
                            'w-full rounded-md transition-all cursor-pointer group text-left block',
                            isA4Mode ? 'py-1.5 px-2' : 'py-2 px-2.5',
                            isSelected
                              ? 'bg-blue-50/85 dark:bg-blue-950/60 border border-blue-400 dark:border-blue-600'
                              : 'hover:bg-zinc-50 dark:hover:bg-zinc-900/80 border border-transparent'
                          )}
                        >
                          <div className="flex items-center justify-between gap-2 mb-0.5">
                            <span className="font-mono text-xs font-bold text-zinc-600 dark:text-zinc-400 group-hover:text-zinc-950 dark:group-hover:text-zinc-100 transition-colors">
                              {item.tactic_id}
                            </span>
                            <span
                              className={clsx('w-2 h-2 rounded-full shrink-0', classConf.dotColor)}
                              title={`Phân loại: ${classConf.label}`}
                              aria-label={`Phân loại: ${classConf.label}`}
                            />
                          </div>

                          <div className="text-xs font-medium text-zinc-950 dark:text-zinc-50 line-clamp-1 group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors font-sans">
                            {item.name}
                          </div>

                          <div
                            className={clsx(
                              'text-xs text-zinc-600 dark:text-zinc-400 mt-0.5 leading-snug font-sans',
                              isA4Mode ? 'line-clamp-1' : 'line-clamp-2'
                            )}
                          >
                            {item.description}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Slide-over Detail Drawer */}
      {selectedTactic && (
        <>
          <div
            className="fixed inset-0 bg-zinc-950/30 dark:bg-black/60 backdrop-blur-xs z-40 transition-opacity"
            onClick={() => setSelectedTactic(null)}
            aria-hidden="true"
          />

          <aside
            className="fixed right-0 top-0 bottom-0 w-full max-w-[440px] bg-white dark:bg-[#111114] border-l border-zinc-200 dark:border-zinc-800 z-50 flex flex-col shadow-2xl animate-in slide-in-from-right duration-200"
            role="dialog"
            aria-modal="true"
            aria-label={`Chi tiết kỹ thuật ${selectedTactic.tactic_id}`}
          >
            {/* Drawer Header */}
            <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 flex items-start justify-between gap-3 bg-zinc-50/70 dark:bg-zinc-900/70">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="font-mono text-xs font-bold text-blue-700 dark:text-blue-400">
                    {selectedTactic.tactic_id}
                  </span>
                  <span className="text-zinc-400 dark:text-zinc-600" aria-hidden="true">•</span>
                  <span className="font-mono text-xs text-zinc-600 dark:text-zinc-400 uppercase">
                    {(selectedTactic.slot || '').replace('_', ' ')}
                  </span>
                  <span
                    className={clsx(
                      'px-1.5 py-0.5 rounded text-[11px] font-medium border border-zinc-200 dark:border-zinc-700',
                      CLASS_CONFIG[selectedTactic.arm_class || 'naive']?.bgBadge || 'bg-zinc-100',
                      CLASS_CONFIG[selectedTactic.arm_class || 'naive']?.textBadge || 'text-zinc-700'
                    )}
                  >
                    {CLASS_CONFIG[selectedTactic.arm_class || 'naive']?.label || 'Cơ bản'}
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 leading-snug">
                  {selectedTactic.name}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setSelectedTactic(null)}
                aria-label="Đóng chi tiết kỹ thuật"
                className="p-1.5 rounded-md text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
                title="Đóng (Esc)"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 block mb-1.5">
                  1. Nguyên lý hoạt động
                </span>
                <div className="p-3 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-md text-zinc-800 dark:text-zinc-200 leading-relaxed font-sans">
                  {selectedTactic.description}
                </div>
              </div>

              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 block mb-1.5">
                  2. Điểm nghẽn khắc phục
                </span>
                <div className="flex items-center gap-2 p-2.5 bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-800/70 rounded-md">
                  <Info size={14} className="text-blue-700 dark:text-blue-400 shrink-0" aria-hidden="true" />
                  <span className="font-mono text-zinc-900 dark:text-zinc-100 font-medium">
                    {selectedTactic.target_bottleneck}
                  </span>
                </div>
              </div>

              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 block mb-1.5">
                  3. Bỏ qua cảnh báo phát hiện
                </span>
                {selectedTactic.solves_telemetry_alerts && selectedTactic.solves_telemetry_alerts.length > 0 ? (
                  <div className="space-y-1.5">
                    {selectedTactic.solves_telemetry_alerts.map((alert, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-2 p-2 bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/70 rounded-md text-emerald-950 dark:text-emerald-200"
                      >
                        <CheckCircle2 size={13} className="text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                        <span className="font-medium text-xs leading-tight">{alert}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <span className="text-zinc-600 dark:text-zinc-400 italic">Không có cảnh báo cụ thể</span>
                )}
              </div>

              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 block mb-1.5">
                  4. Rủi ro sinh thêm vết giám sát
                </span>
                {selectedTactic.introduces_telemetry_risks && selectedTactic.introduces_telemetry_risks.length > 0 ? (
                  <div className="space-y-1.5">
                    {selectedTactic.introduces_telemetry_risks.map((risk, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-2 p-2 bg-rose-50/70 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-800/70 rounded-md text-rose-950 dark:text-rose-200"
                      >
                        <AlertTriangle size={13} className="text-rose-700 dark:text-rose-400 shrink-0" aria-hidden="true" />
                        <span className="font-medium text-xs leading-tight">{risk}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <span className="text-zinc-600 dark:text-zinc-400 italic">Không ghi nhận rủi ro vết thêm</span>
                )}
              </div>

              {selectedTactic.parameters && Object.keys(selectedTactic.parameters).length > 0 && (
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 block mb-1.5">
                    5. Tham số kỹ thuật
                  </span>
                  <div className="overflow-x-auto border border-zinc-200 dark:border-zinc-800 rounded-md">
                    <table className="w-full text-left font-mono text-xs">
                      <thead className="bg-zinc-50 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 uppercase text-[11px]">
                        <tr>
                          <th className="px-2.5 py-1.5 font-medium">Tham số</th>
                          <th className="px-2.5 py-1.5 font-medium">Kiểu</th>
                          <th className="px-2.5 py-1.5 font-medium">Mặc định</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                        {Object.entries(selectedTactic.parameters).map(([pName, pVal]) => (
                          <tr key={pName} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-900/50">
                            <td className="px-2.5 py-1.5 font-semibold text-zinc-950 dark:text-zinc-100">{pName}</td>
                            <td className="px-2.5 py-1.5 text-zinc-600 dark:text-zinc-400">{pVal.type}</td>
                            <td className="px-2.5 py-1.5 text-blue-700 dark:text-blue-400 font-bold">
                              {String(pVal.default ?? '--')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {selectedTactic.template_snippet_path && (
                <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 text-xs font-mono text-zinc-600 dark:text-zinc-400 flex items-center justify-between gap-2">
                  <span>Mẫu mã nguồn:</span>
                  <span className="text-zinc-800 dark:text-zinc-200 font-medium truncate">{selectedTactic.template_snippet_path}</span>
                </div>
              )}
            </div>

            {/* Drawer Footer */}
            <div className="p-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 flex items-center justify-between">
              <span className="text-xs font-mono text-zinc-600 dark:text-zinc-400">
                Nhấn Esc hoặc click bên ngoài để đóng
              </span>
              <button
                type="button"
                onClick={() => setSelectedTactic(null)}
                className="px-3.5 py-1.5 bg-zinc-900 hover:bg-zinc-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white rounded-md text-xs font-medium cursor-pointer transition-colors"
              >
                Đóng
              </button>
            </div>
          </aside>
        </>
      )}
    </div>
  );
}
