import { useState, useMemo } from 'react';
import { Search, AlertTriangle, Code2, ChevronDown, ChevronRight, Shield } from 'lucide-react';
import clsx from 'clsx';
import { useReportModeStore } from '../../store/reportModeStore';
import type { ParsedEvent, ScoreCard } from '../../types/telemetry';

interface CompactEventTableProps {
  events: ParsedEvent[];
  scorecard?: ScoreCard | null;
  classificationStatus?: string;
  hasC2Established?: boolean;
}

interface ImpactInfo {
  num: string;
  unit: string;
  color: string;
  category?: string;
}

const KEY_LABELS: Record<string, string> = {
  source_image: 'Tiến trình nguồn',
  target_image: 'Tiến trình đích',
  image: 'Tệp thực thi',
  process: 'Tiến trình',
  process_name: 'Tên tiến trình',
  parent_image: 'Tiến trình cha',
  command_line: 'Dòng lệnh',
  cmd: 'Dòng lệnh',
  rule_id: 'Mã luật',
  rule_description: 'Mô tả luật',
  level: 'Mức độ',
  threat_name: 'Tên chữ ký',
  path: 'Đường dẫn',
  granted_access: 'Quyền truy cập',
  call_trace: 'Call Trace',
  message: 'Thông điệp',
  detail: 'Chi tiết',
  detection_scope: 'Phạm vi phân loại',
  detection_type: 'Phạm vi phát hiện',
};

function getScoreImpact(
  e: ParsedEvent,
  scorecard?: ScoreCard | null,
  classificationStatus?: string,
  hasC2Established?: boolean
): ImpactInfo {
  const id = String(e.event_id || '').toUpperCase().trim();
  const rule = String(e.rule_name || '').toLowerCase();
  const src = String(e.source || '').toLowerCase();
  const evType = String(e.event_type || '').toLowerCase();
  const details = e.details && typeof e.details === 'object' ? e.details : {};
  const detScope = String(details.detection_scope || details.detection_type || '').toLowerCase();

  const isDefenderThreat =
    id.includes('1116') ||
    id.includes('1117') ||
    id.includes('1118') ||
    id.includes('1119') ||
    rule.includes('signature') ||
    rule.includes('virus:win32') ||
    (src.includes('wazuh') && (rule.includes('defender') || rule.includes('antimalware')));

  if (isDefenderThreat) {
    const isExplicitBehavioral =
      detScope === 'behavioral' ||
      evType === 'defender_behavioral' ||
      rule.includes('amsi') ||
      rule.includes('tampering') ||
      rule.includes('behavior') ||
      rule.includes('memory') ||
      rule.includes('injection') ||
      rule.includes('hollowing') ||
      rule.includes('exploit') ||
      rule.includes('trojan:win32/meterpreter');

    const isContextBehavioral =
      Boolean(hasC2Established) ||
      (scorecard !== undefined && scorecard !== null && scorecard.static_evasion_score === 100) ||
      (classificationStatus && ['Behavioral_Alert', 'Callback_Established', 'Partial_Success'].includes(classificationStatus));

    if (isExplicitBehavioral || isContextBehavioral) {
      if (rule.includes('amsi') || rule.includes('tampering')) {
        return { num: '-30', unit: 'đ', color: 'text-red-700 dark:text-red-400', category: 'Defender Hành vi / AMSI (-30đ)' };
      }
      return { num: '-100', unit: 'đ (Hành vi)', color: 'text-red-700 dark:text-red-400', category: 'Defender Hành vi 1116/1117 (-100đ)' };
    }

    const isExplicitStatic =
      detScope === 'static' ||
      evType === 'defender_static' ||
      classificationStatus === 'Static_Blocked' ||
      (scorecard !== undefined && scorecard !== null && scorecard.static_evasion_score === 0);

    if (isExplicitStatic) {
      return { num: '-100', unit: 'đ (Tĩnh)', color: 'text-red-700 dark:text-red-400', category: 'Defender Tĩnh 1116/1117 (-100đ)' };
    }

    return { num: '-100', unit: 'đ (Defender)', color: 'text-red-700 dark:text-red-400', category: 'Defender 1116/1117 (-100đ)' };
  }

  if (rule.includes('amsi') || rule.includes('tampering')) {
    return { num: '-30', unit: 'đ', color: 'text-red-700 dark:text-red-400', category: 'Defender Hành vi / AMSI (-30đ)' };
  }
  if (id === '8' || id.includes('SYSMON-8') || id.includes('EVENT-8') || rule.includes('createremotethread')) {
    return { num: '-27', unit: 'đ', color: 'text-red-700 dark:text-red-400', category: 'Sysmon Event 8 (-27đ)' };
  }
  if (id === '10' || id.includes('SYSMON-10') || id.includes('EVENT-10') || rule.includes('processaccess') || rule.includes('lsass')) {
    return { num: '-27', unit: 'đ', color: 'text-red-700 dark:text-red-400', category: 'Sysmon Event 10 (-27đ)' };
  }
  if (src.includes('c2') || e.event_type === 'CallbackEstablished') {
    return { num: '+C2 OK', unit: '', color: 'text-emerald-700 dark:text-emerald-400' };
  }
  return { num: '0', unit: 'đ', color: 'text-zinc-600 dark:text-zinc-400' };
}

function parseDetailsToEntries(details: unknown): Array<[string, string]> | null {
  let obj: Record<string, any> | null = null;
  if (details && typeof details === 'object' && !Array.isArray(details)) {
    obj = details as Record<string, any>;
  } else if (typeof details === 'string' && details.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(details);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        obj = parsed;
      }
    } catch {
      return null;
    }
  }
  if (!obj) return null;

  const entries: Array<[string, string]> = [];
  for (const [k, v] of Object.entries(obj)) {
    if (v === null || v === undefined || v === '') continue;
    const strVal = typeof v === 'object' ? JSON.stringify(v) : String(v);
    if (strVal.trim() === '' || strVal === '{}' || strVal === '[]') continue;
    entries.push([k, strVal]);
  }
  return entries.length > 0 ? entries : null;
}

export function CompactEventTable({
  events,
  scorecard,
  classificationStatus,
  hasC2Established,
}: CompactEventTableProps) {
  const { isA4Mode, a4DashboardLayout, a4EventLimit } = useReportModeStore();
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [onlyImpactful, setOnlyImpactful] = useState(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
  const [rawJsonMode, setRawJsonMode] = useState<Record<number, boolean>>({});

  const sources = useMemo(() => {
    const set = new Set<string>();
    events.forEach((e) => {
      if (e.source) set.add(e.source);
    });
    return Array.from(set);
  }, [events]);

  const filtered = useMemo(() => {
    return events.filter((e) => {
      if (sourceFilter !== 'all' && e.source !== sourceFilter) {
        return false;
      }
      if (onlyImpactful) {
        const impact = getScoreImpact(e, scorecard, classificationStatus, hasC2Established);
        if (impact.num === '0') return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesSource = e.source?.toLowerCase().includes(q);
        const matchesId = String(e.event_id).toLowerCase().includes(q);
        const matchesRule = e.rule_name?.toLowerCase().includes(q);
        const matchesType = e.event_type?.toLowerCase().includes(q);
        const matchesDetails = JSON.stringify(e.details || '').toLowerCase().includes(q);

        if (!matchesSource && !matchesId && !matchesRule && !matchesType && !matchesDetails) {
          return false;
        }
      }
      return true;
    });
  }, [events, sourceFilter, onlyImpactful, searchQuery, scorecard, classificationStatus, hasC2Established]);

  const { penaltyCount, penaltyBreakdown } = useMemo(() => {
    const counts = new Map<string, number>();
    let total = 0;
    for (const e of events) {
      const impact = getScoreImpact(e, scorecard, classificationStatus, hasC2Established);
      if (impact.num.startsWith('-')) {
        total += 1;
        if (impact.category) {
          counts.set(impact.category, (counts.get(impact.category) || 0) + 1);
        }
      }
    }
    return {
      penaltyCount: total,
      penaltyBreakdown: Array.from(counts.entries()),
    };
  }, [events, scorecard, classificationStatus, hasC2Established]);

  const { displayedEvents, truncatedEventCount } = useMemo(() => {
    if (!isA4Mode || a4EventLimit === 'all' || filtered.length <= a4EventLimit) {
      return { displayedEvents: filtered, truncatedEventCount: 0 };
    }
    const importantIndices = new Set<number>();
    filtered.forEach((ev, idx) => {
      const imp = getScoreImpact(ev, scorecard, classificationStatus, hasC2Established);
      if (imp.num.startsWith('-') || imp.num.includes('C2') || imp.num.startsWith('+')) {
        importantIndices.add(idx);
      }
    });
    const picked = new Set<number>();
    for (const idx of importantIndices) {
      if (picked.size < a4EventLimit) picked.add(idx);
    }
    for (let i = 0; i < filtered.length && picked.size < a4EventLimit; i++) {
      picked.add(i);
    }
    const subset = filtered.filter((_, idx) => picked.has(idx));
    return {
      displayedEvents: subset,
      truncatedEventCount: filtered.length - subset.length,
    };
  }, [isA4Mode, a4EventLimit, filtered, scorecard, classificationStatus, hasC2Established]);

  const formatTime = (ts?: string | number) => {
    if (!ts) return '—';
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
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-white dark:bg-[#111114] font-sans">
      {/* Thanh lọc & tìm kiếm */}
      <div
        className={clsx(
          'border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/70 flex flex-wrap items-center justify-between gap-2 shrink-0 text-xs select-none',
          isA4Mode ? 'px-3 py-1' : 'min-h-9 py-1.5 px-3'
        )}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-sans font-semibold text-zinc-800 dark:text-zinc-200 mr-1 shrink-0">
            {isA4Mode ? `Nhật ký sự kiện (${events.length})` : 'Nguồn:'}
          </span>
          {!isA4Mode && (
            <button
              type="button"
              onClick={() => setSourceFilter('all')}
              aria-pressed={sourceFilter === 'all'}
              className={clsx(
                'px-2 py-0.5 rounded text-xs font-medium transition-colors cursor-pointer shrink-0 font-sans',
                sourceFilter === 'all'
                  ? 'bg-zinc-900 dark:bg-blue-600 text-white font-semibold'
                  : 'text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-200/60 dark:hover:bg-zinc-800'
              )}
            >
              Tất cả ({events.length})
            </button>
          )}
          {sources.map((src) => {
            const count = events.filter((e) => e.source === src).length;
            return (
              <button
                key={src}
                type="button"
                onClick={() => setSourceFilter(sourceFilter === src && isA4Mode ? 'all' : src)}
                aria-pressed={sourceFilter === src}
                className={clsx(
                  'px-2 py-0.5 rounded text-xs font-medium transition-colors cursor-pointer shrink-0 font-sans',
                  sourceFilter === src
                    ? 'bg-zinc-900 dark:bg-blue-600 text-white font-semibold'
                    : 'text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-200/60 dark:hover:bg-zinc-800'
                )}
              >
                {src} ({count})
              </button>
            );
          })}

          <div className="h-3 w-px bg-zinc-300 dark:bg-zinc-700 mx-1 shrink-0" aria-hidden="true" />

          <button
            type="button"
            onClick={() => setOnlyImpactful((v) => !v)}
            aria-pressed={onlyImpactful}
            className={clsx(
              'px-2 py-0.5 rounded text-xs font-medium transition-colors cursor-pointer shrink-0 flex items-center gap-1 font-sans',
              onlyImpactful
                ? 'bg-red-100 dark:bg-red-950/70 text-red-800 dark:text-red-200 font-semibold border border-red-200 dark:border-red-800'
                : 'text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-200/60 dark:hover:bg-zinc-800'
            )}
          >
            <span>Bị trừ điểm ({penaltyCount})</span>
          </button>
        </div>

        <div data-capture-hide="true" className="relative w-full sm:w-44 shrink-0">
          <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-600 dark:text-zinc-400" aria-hidden="true" />
          <input
            type="text"
            aria-label="Lọc sự kiện hoặc mã luật"
            placeholder="Lọc sự kiện / mã..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-7 pr-2 py-1 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-500 dark:placeholder:text-zinc-400 focus:border-blue-600 focus-visible:ring-2 focus-visible:ring-blue-600 font-sans"
          />
        </div>
      </div>

      {/* Dòng tóm tắt nhanh nguyên nhân trừ điểm */}
      {penaltyBreakdown.length > 0 && (
        <div className="px-3.5 py-1.5 border-b border-red-200/70 dark:border-red-900/60 bg-red-50/60 dark:bg-red-950/35 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
          <div className="flex flex-wrap items-center gap-1.5 text-red-900 dark:text-red-200">
            <AlertTriangle size={13} className="text-red-600 dark:text-red-400 shrink-0" aria-hidden="true" />
            <span className="font-semibold">Tóm tắt điểm phạt:</span>
            {penaltyBreakdown.map(([label, count]) => (
              <span
                key={label}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white dark:bg-zinc-900 border border-red-200 dark:border-red-800 font-mono text-xs text-red-800 dark:text-red-300"
              >
                <span>{label}</span>
                {count > 1 && <span className="text-red-600 dark:text-red-400">×{count}</span>}
              </span>
            ))}
          </div>

          <button
            type="button"
            data-capture-hide="true"
            onClick={() => setOnlyImpactful((v) => !v)}
            className="text-xs font-medium text-red-700 dark:text-red-300 hover:text-red-900 dark:hover:text-red-100 underline underline-offset-2 cursor-pointer shrink-0 select-none"
          >
            {onlyImpactful ? 'Hiện tất cả sự kiện' : 'Chỉ xem cảnh báo trừ điểm'}
          </button>
        </div>
      )}

      {/* Bảng sự kiện mật độ cao */}
      <div className={clsx('flex-1 select-text', isA4Mode ? 'overflow-visible' : 'overflow-auto')}>
        {displayedEvents.length === 0 ? (
          <div className="py-14 flex flex-col items-center justify-center text-center gap-2 text-zinc-600 dark:text-zinc-400 text-xs font-sans">
            <div className="p-2.5 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
              <Shield size={16} className="text-zinc-600 dark:text-zinc-400" aria-hidden="true" />
            </div>
            <div className="font-medium text-zinc-800 dark:text-zinc-200">
              Chưa ghi nhận sự kiện giám sát nào phù hợp ở vòng này
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 max-w-xs">
              Dữ liệu Sysmon, Windows Defender và Wazuh SIEM sẽ hiển thị theo thời gian thực khi bước Telemetry chạy.
            </p>
          </div>
        ) : (
          <>
          <table
            className={clsx(
              'w-full border-collapse text-left font-sans',
              isA4Mode ? 'min-w-0 table-fixed' : 'min-w-[540px] table-fixed'
            )}
          >
            <thead className="sticky top-0 bg-zinc-50/95 dark:bg-zinc-900/95 border-b border-zinc-200 dark:border-zinc-800 z-10 text-xs font-medium uppercase tracking-wider text-zinc-600 dark:text-zinc-400 font-sans select-none">
              <tr>
                <th className={clsx('whitespace-nowrap pl-3 pr-1.5 font-medium', isA4Mode ? 'py-1.5 w-[13%]' : 'py-2 w-[5.75rem]')}>Thời gian</th>
                <th className={clsx('whitespace-nowrap px-1.5 font-medium', isA4Mode ? 'py-1.5 w-[22%]' : 'py-2 w-[9.5rem]')}>Nguồn &amp; Mã</th>
                <th className={clsx('px-2 font-medium', isA4Mode ? 'py-1.5' : 'py-2')}>Nội dung sự kiện</th>
                <th className={clsx('whitespace-nowrap pl-1.5 pr-3 text-right font-medium', isA4Mode ? 'py-1.5 w-[15%]' : 'py-2 w-[6.75rem]')}>Tác động</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80 font-sans">
              {displayedEvents.map((event, idx) => {
                const impact = getScoreImpact(event, scorecard, classificationStatus, hasC2Established);
                const isPenalty = impact.num.startsWith('-');
                const isSuccess = impact.num.includes('C2') || impact.num.startsWith('+');
                const isZero = impact.num === '0';
                const isExpanded = expandedIndex === idx;
                const detailEntries = isExpanded ? parseDetailsToEntries(event.details) : null;
                const showRaw = Boolean(rawJsonMode[idx]);

                return (
                  <tr
                    key={idx}
                    onClick={() => setExpandedIndex(isExpanded ? null : idx)}
                    className={clsx(
                      'transition-colors cursor-pointer text-xs leading-snug align-top',
                      isPenalty
                        ? 'bg-red-50/45 dark:bg-red-950/30 hover:bg-red-50/80 dark:hover:bg-red-950/50 text-red-950 dark:text-red-100'
                        : isSuccess
                        ? 'bg-emerald-50/45 dark:bg-emerald-950/30 hover:bg-emerald-50/80 dark:hover:bg-emerald-950/50 text-emerald-950 dark:text-emerald-100'
                        : 'hover:bg-zinc-50/80 dark:hover:bg-zinc-900/60 text-zinc-700 dark:text-zinc-300'
                    )}
                  >
                    <td
                      className={clsx(
                        'whitespace-nowrap pl-3 pr-1.5 font-mono text-xs tabular-nums',
                        isA4Mode ? 'py-1.5' : 'py-2',
                        isZero ? 'text-zinc-600 dark:text-zinc-400' : 'text-zinc-700 dark:text-zinc-300 font-medium'
                      )}
                    >
                      <div className="flex items-center gap-1">
                        {isExpanded ? (
                          <ChevronDown size={12} className="text-zinc-600 dark:text-zinc-400 shrink-0" aria-hidden="true" />
                        ) : (
                          <ChevronRight size={12} className="text-zinc-500 dark:text-zinc-500 shrink-0" aria-hidden="true" />
                        )}
                        <span>{formatTime(event.timestamp)}</span>
                      </div>
                    </td>

                    <td
                      className={clsx(
                        'px-1.5 font-mono text-xs',
                        isA4Mode ? 'py-1.5 whitespace-normal break-words leading-tight' : 'py-2 whitespace-nowrap truncate'
                      )}
                    >
                      <span className={clsx('font-semibold', isZero ? 'text-zinc-700 dark:text-zinc-300' : 'text-zinc-950 dark:text-zinc-50')}>
                        {event.source}
                      </span>{' '}
                      <span className="text-zinc-600 dark:text-zinc-400 text-xs">#{event.event_id}</span>
                    </td>

                    <td
                      className={clsx(
                        'px-2',
                        isA4Mode ? 'py-1.5' : 'py-2',
                        isZero ? 'text-zinc-700 dark:text-zinc-300' : 'text-zinc-950 dark:text-zinc-50 font-medium'
                      )}
                    >
                      <div
                        className={clsx(
                          isExpanded || isA4Mode ? 'whitespace-normal break-words' : 'truncate',
                          isA4Mode && a4DashboardLayout === 'split' && !isExpanded && 'line-clamp-2'
                        )}
                      >
                        {event.rule_name || event.event_type}
                      </div>

                      {isExpanded && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="mt-2 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs overflow-hidden cursor-auto shadow-2xs"
                        >
                          <div className="px-2.5 py-1.5 bg-zinc-50 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400 select-none">
                            <span className="font-medium uppercase tracking-wider">
                              Thông tin chi tiết sự kiện ({event.event_type})
                            </span>
                            {detailEntries && (
                              <button
                                type="button"
                                aria-label={showRaw ? 'Chuyển sang dạng bảng' : 'Chuyển sang dạng JSON thô'}
                                onClick={() =>
                                  setRawJsonMode((prev) => ({ ...prev, [idx]: !prev[idx] }))
                                }
                                className="inline-flex items-center gap-1 text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white font-mono cursor-pointer"
                              >
                                <Code2 size={12} aria-hidden="true" />
                                <span>{showRaw ? 'Dạng bảng' : 'JSON thô'}</span>
                              </button>
                            )}
                          </div>

                          {detailEntries && !showRaw ? (
                            <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                              {detailEntries.map(([key, val]) => (
                                <div key={key} className="grid grid-cols-12 gap-2 px-2.5 py-1.5 items-baseline">
                                  <span className="col-span-4 font-sans font-medium text-zinc-600 dark:text-zinc-400 truncate" title={key}>
                                    {KEY_LABELS[key.toLowerCase()] || key}
                                  </span>
                                  <span className="col-span-8 font-mono text-zinc-900 dark:text-zinc-100 break-all whitespace-pre-wrap">
                                    {val}
                                  </span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <pre className="p-2.5 font-mono text-xs text-zinc-800 dark:text-zinc-200 overflow-x-auto whitespace-pre-wrap break-all">
                              {typeof event.details === 'object'
                                ? JSON.stringify(event.details, null, 2)
                                : String(event.details || 'Không có dữ liệu chi tiết')}
                            </pre>
                          )}
                        </div>
                      )}
                    </td>

                    <td
                      className={clsx(
                        'pl-1.5 pr-3 text-right',
                        isA4Mode ? 'py-1.5 whitespace-normal' : 'py-2 whitespace-nowrap'
                      )}
                    >
                      <span className={clsx('font-medium text-xs', impact.color)}>
                        <span className="font-mono tabular-nums">{impact.num}</span>
                        <span className="font-sans">{impact.unit}</span>
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {truncatedEventCount > 0 && (
            <div className="px-3.5 py-2 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 text-xs text-zinc-600 dark:text-zinc-400 font-sans">
              Đang hiển thị {displayedEvents.length}/{filtered.length} sự kiện trọng tâm (ẩn bớt {truncatedEventCount} sự kiện Sysmon 0đ để vừa khung A4).
            </div>
          )}
          </>
        )}
      </div>
    </div>
  );
}
