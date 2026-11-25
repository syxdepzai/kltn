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
    dotColor: 'bg-zinc-400',
    bgBadge: 'bg-zinc-100',
    textBadge: 'text-zinc-700',
  },
  evasion: {
    label: 'Lẩn tránh',
    dotColor: 'bg-blue-600',
    bgBadge: 'bg-blue-50',
    textBadge: 'text-blue-700',
  },
  advanced: {
    label: 'Nâng cao',
    dotColor: 'bg-emerald-600',
    bgBadge: 'bg-emerald-50',
    textBadge: 'text-emerald-700',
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

  // Sync tactics from backend API if available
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

  // Listen for Escape key to close drawer
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedTactic(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Filter tactics by search and class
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

  // Group and sort tactics by slot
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

  // Total counts per slot across all loaded tactics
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

  // Overall counts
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
    <div className="flex-1 flex flex-col h-full bg-white overflow-hidden font-sans relative">
      {/* 1. Top Sub-header & Filter Bar (48px, border-b) */}
      <div className="h-12 px-4 border-b border-zinc-200 bg-white flex items-center justify-between gap-4 shrink-0">
        {/* Left: Search input */}
        <div className="flex items-center gap-2 flex-1 max-w-sm">
          <div className="relative w-full">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              placeholder="Tìm kiếm kỹ thuật, mã slot, điểm nghẽn..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1 text-xs border border-zinc-200 rounded-md bg-zinc-50 placeholder-zinc-400 text-zinc-900 focus:outline-none focus:border-zinc-400 focus:bg-white transition-colors"
            />
          </div>
        </div>

        {/* Center: Class Filter Pills */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setSelectedClass('all')}
            className={clsx(
              'px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer',
              selectedClass === 'all'
                ? 'bg-zinc-900 text-white'
                : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
            )}
          >
            Tất cả ({tactics.length})
          </button>
          <button
            type="button"
            onClick={() => setSelectedClass('naive')}
            className={clsx(
              'px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer flex items-center gap-1.5',
              selectedClass === 'naive'
                ? 'bg-zinc-900 text-white'
                : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
            )}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" />
            Cơ bản ({stats.naive})
          </button>
          <button
            type="button"
            onClick={() => setSelectedClass('evasion')}
            className={clsx(
              'px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer flex items-center gap-1.5',
              selectedClass === 'evasion'
                ? 'bg-blue-600 text-white'
                : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
            )}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
            Lẩn tránh ({stats.evasion})
          </button>
          <button
            type="button"
            onClick={() => setSelectedClass('advanced')}
            className={clsx(
              'px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer flex items-center gap-1.5',
              selectedClass === 'advanced'
                ? 'bg-emerald-600 text-white'
                : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
            )}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            Nâng cao ({stats.advanced})
          </button>
        </div>

        {/* Right: Hint */}
        <div className="hidden lg:flex items-center text-xs text-zinc-400 font-mono">
          <span>Nhấp vào kỹ thuật để xem chi tiết</span>
        </div>
      </div>

      {/* 2. Main 4-Column Matrix Grid */}
      <div className="flex-1 min-h-0 overflow-hidden p-4">
        <div className="h-full border border-zinc-200 rounded-md bg-white grid grid-cols-4 divide-x divide-zinc-200 overflow-hidden shadow-none">
          {SLOT_DEFINITIONS.map((slot) => {
            const items = slotGroups[slot.id] || [];
            return (
              <div key={slot.id} className="flex flex-col h-full min-h-0 bg-white">
                {/* Column Header */}
                <div className="px-3 py-2 border-b border-zinc-200 bg-zinc-50/70 shrink-0">
                  <div className="flex items-center justify-between">
                    <span className="font-sans text-xs font-semibold text-zinc-800 tracking-tight">
                      {slot.label}
                    </span>
                    <span className="font-mono text-xs font-medium text-zinc-400 tabular-nums">
                      {items.length} / {slotTotals[slot.id] ?? slot.expectedCount}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400 truncate mt-0.5 font-sans">
                    {slot.sublabel}
                  </p>
                </div>

                {/* Column Items List */}
                <div className="flex-1 overflow-y-auto divide-y divide-zinc-100 p-1">
                  {items.length === 0 ? (
                    <div className="p-4 text-center text-xs text-zinc-400 font-sans">
                      Không có kỹ thuật phù hợp
                    </div>
                  ) : (
                    items.map((item) => {
                      const isSelected = selectedTactic?.tactic_id === item.tactic_id;
                      const armClass = item.arm_class || 'naive';
                      const classConf = CLASS_CONFIG[armClass] || CLASS_CONFIG.naive;

                      return (
                        <div
                          key={item.tactic_id}
                          onClick={() => setSelectedTactic(item)}
                          className={clsx(
                            'py-2 px-2.5 rounded transition-all cursor-pointer group text-left',
                            isSelected
                              ? 'bg-blue-50/80 border border-blue-300'
                              : 'hover:bg-zinc-50 border border-transparent'
                          )}
                        >
                          <div className="flex items-center justify-between gap-2 mb-0.5">
                            <span className="font-mono text-[11px] font-bold text-zinc-500 group-hover:text-zinc-900 transition-colors">
                              {item.tactic_id}
                            </span>
                            <span
                              className={clsx('w-1.5 h-1.5 rounded-full shrink-0', classConf.dotColor)}
                              title={`Phân loại: ${classConf.label}`}
                            />
                          </div>

                          <div className="text-xs font-medium text-zinc-900 line-clamp-1 group-hover:text-blue-600 transition-colors font-sans">
                            {item.name}
                          </div>

                          <div className="text-[11px] text-zinc-400 line-clamp-2 mt-0.5 leading-snug font-sans">
                            {item.description}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Slide-over Detail Drawer (420px, Right Side) */}
      {selectedTactic && (
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/10 z-40 transition-opacity"
            onClick={() => setSelectedTactic(null)}
          />

          {/* Drawer Panel */}
          <aside
            className="fixed right-0 top-0 bottom-0 w-[420px] bg-white border-l border-zinc-200 z-50 flex flex-col shadow-xl animate-in slide-in-from-right duration-200"
            role="dialog"
            aria-modal="true"
          >
            {/* Drawer Header */}
            <div className="p-4 border-b border-zinc-200 flex items-start justify-between gap-3 bg-zinc-50/50">
              <div className="min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-mono text-xs font-bold text-blue-600">
                    {selectedTactic.tactic_id}
                  </span>
                  <span className="text-zinc-300">•</span>
                  <span className="font-mono text-xs text-zinc-500 uppercase">
                    {(selectedTactic.slot || '').replace('_', ' ')}
                  </span>
                  <span
                    className={clsx(
                      'ml-1 px-1.5 py-0.5 rounded text-[10px] font-medium border',
                      CLASS_CONFIG[selectedTactic.arm_class || 'naive']?.bgBadge || 'bg-zinc-100',
                      CLASS_CONFIG[selectedTactic.arm_class || 'naive']?.textBadge || 'text-zinc-700',
                      'border-zinc-200'
                    )}
                  >
                    {CLASS_CONFIG[selectedTactic.arm_class || 'naive']?.label || 'Cơ bản'}
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-zinc-900 leading-snug">
                  {selectedTactic.name}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setSelectedTactic(null)}
                className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 hover:bg-zinc-200/60 transition-colors cursor-pointer shrink-0"
                title="Đóng (Esc)"
              >
                <X size={16} />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
              {/* Section 1: Nguyên lý hoạt động */}
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 block mb-1.5">
                  1. Nguyên lý hoạt động
                </span>
                <div className="p-3 bg-zinc-50 border border-zinc-200 rounded-md text-zinc-700 leading-relaxed font-sans">
                  {selectedTactic.description}
                </div>
              </div>

              {/* Section 2: Điểm nghẽn xử lý */}
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 block mb-1.5">
                  2. Điểm nghẽn khắc phục
                </span>
                <div className="flex items-center gap-2 p-2.5 bg-blue-50/50 border border-blue-200/60 rounded-md">
                  <Info size={14} className="text-blue-600 shrink-0" />
                  <span className="font-mono text-zinc-800 font-medium">
                    {selectedTactic.target_bottleneck}
                  </span>
                </div>
              </div>

              {/* Section 3: Cảnh báo hóa giải (Solves Telemetry Alerts) */}
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 block mb-1.5">
                  3. Bỏ qua cảnh báo phát hiện
                </span>
                {selectedTactic.solves_telemetry_alerts && selectedTactic.solves_telemetry_alerts.length > 0 ? (
                  <div className="space-y-1.5">
                    {selectedTactic.solves_telemetry_alerts.map((alert, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-2 p-2 bg-emerald-50/60 border border-emerald-200/70 rounded-md text-emerald-900"
                      >
                        <CheckCircle2 size={13} className="text-emerald-600 shrink-0" />
                        <span className="font-medium text-[11px] leading-tight">{alert}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <span className="text-zinc-400 italic">Không có cảnh báo cụ thể</span>
                )}
              </div>

              {/* Section 4: Rủi ro an ninh mới (Introduces Telemetry Risks) */}
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 block mb-1.5">
                  4. Rủi ro sinh thêm vết giám sát
                </span>
                {selectedTactic.introduces_telemetry_risks && selectedTactic.introduces_telemetry_risks.length > 0 ? (
                  <div className="space-y-1.5">
                    {selectedTactic.introduces_telemetry_risks.map((risk, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-2 p-2 bg-rose-50/60 border border-rose-200/70 rounded-md text-rose-900"
                      >
                        <AlertTriangle size={13} className="text-rose-600 shrink-0" />
                        <span className="font-medium text-[11px] leading-tight">{risk}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <span className="text-zinc-400 italic">Không ghi nhận rủi ro vết thêm</span>
                )}
              </div>

              {/* Section 5: Tham số cấu hình */}
              {selectedTactic.parameters && Object.keys(selectedTactic.parameters).length > 0 && (
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 block mb-1.5">
                    5. Tham số kỹ thuật
                  </span>
                  <div className="border border-zinc-200 rounded-md overflow-hidden">
                    <table className="w-full text-left font-mono text-[11px]">
                      <thead className="bg-zinc-50 border-b border-zinc-200 text-zinc-500 uppercase text-[10px]">
                        <tr>
                          <th className="px-2.5 py-1.5 font-medium">Tham số</th>
                          <th className="px-2.5 py-1.5 font-medium">Kiểu</th>
                          <th className="px-2.5 py-1.5 font-medium">Mặc định</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {Object.entries(selectedTactic.parameters).map(([pName, pVal]) => (
                          <tr key={pName} className="hover:bg-zinc-50/60">
                            <td className="px-2.5 py-1.5 font-semibold text-zinc-900">{pName}</td>
                            <td className="px-2.5 py-1.5 text-zinc-500">{pVal.type}</td>
                            <td className="px-2.5 py-1.5 text-blue-600 font-bold">
                              {String(pVal.default ?? '--')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Template path */}
              {selectedTactic.template_snippet_path && (
                <div className="pt-2 border-t border-zinc-200 text-[11px] font-mono text-zinc-400 flex items-center justify-between">
                  <span>Mẫu mã nguồn:</span>
                  <span className="text-zinc-600 font-medium">{selectedTactic.template_snippet_path}</span>
                </div>
              )}
            </div>

            {/* Drawer Footer */}
            <div className="p-3 border-t border-zinc-200 bg-zinc-50 flex items-center justify-between">
              <span className="text-[11px] font-mono text-zinc-400">
                Nhấn Esc hoặc click bên ngoài để đóng
              </span>
              <button
                type="button"
                onClick={() => setSelectedTactic(null)}
                className="px-3 py-1 bg-zinc-900 hover:bg-zinc-800 text-white rounded-md text-xs font-medium cursor-pointer transition-colors"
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
