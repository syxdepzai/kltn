import { useState, useMemo } from 'react';
import { Search, AlertTriangle, Code2, ChevronDown, ChevronRight } from 'lucide-react';
import clsx from 'clsx';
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
    // Windows Defender log sự kiện chung 1116/1117 cho cả phát hiện tĩnh trên đĩa lẫn phát hiện động/hành vi trong RAM.
    // Phân loại chính xác dựa trên siêu dữ liệu sự kiện hoặc ngữ cảnh phiên chạy thực tế:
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
        return { num: '-30', unit: 'đ', color: 'text-red-600', category: 'Defender Hành vi / AMSI (-30đ)' };
      }
      return { num: '-100', unit: 'đ (Hành vi)', color: 'text-red-600', category: 'Defender Hành vi 1116/1117 (-100đ)' };
    }

    const isExplicitStatic =
      detScope === 'static' ||
      evType === 'defender_static' ||
      classificationStatus === 'Static_Blocked' ||
      (scorecard !== undefined && scorecard !== null && scorecard.static_evasion_score === 0);

    if (isExplicitStatic) {
      return { num: '-100', unit: 'đ (Tĩnh)', color: 'text-red-600', category: 'Defender Tĩnh 1116/1117 (-100đ)' };
    }

    // Trạng thái ban đầu khi chưa hoàn thành chu trình đánh giá
    return { num: '-100', unit: 'đ (Defender)', color: 'text-red-600', category: 'Defender 1116/1117 (-100đ)' };
  }

  if (rule.includes('amsi') || rule.includes('tampering')) {
    return { num: '-30', unit: 'đ', color: 'text-red-600', category: 'Defender Hành vi / AMSI (-30đ)' };
  }
  if (id === '8' || id.includes('SYSMON-8') || id.includes('EVENT-8') || rule.includes('createremotethread')) {
    return { num: '-27', unit: 'đ', color: 'text-red-600', category: 'Sysmon Event 8 (-27đ)' };
  }
  if (id === '10' || id.includes('SYSMON-10') || id.includes('EVENT-10') || rule.includes('processaccess') || rule.includes('lsass')) {
    return { num: '-27', unit: 'đ', color: 'text-red-600', category: 'Sysmon Event 10 (-27đ)' };
  }
  if (src.includes('c2') || e.event_type === 'CallbackEstablished') {
    return { num: '+C2 OK', unit: '', color: 'text-emerald-600' };
  }
  return { num: '0', unit: 'đ', color: 'text-zinc-400' };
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
    <div className="flex-1 flex flex-col min-h-0 bg-white font-sans">
      {/* Thanh lọc & tìm kiếm siêu gọn (h-9, border-b) */}
      <div className="h-9 px-3 border-b border-zinc-200 bg-zinc-50/80 flex items-center justify-between shrink-0 text-xs select-none">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          <span className="text-[11px] font-sans font-medium text-zinc-500 uppercase tracking-wider mr-1 shrink-0">Nguồn:</span>
          <button
            type="button"
            onClick={() => setSourceFilter('all')}
            className={clsx(
              'px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer shrink-0 font-sans',
              sourceFilter === 'all'
                ? 'bg-zinc-200 text-zinc-950 font-semibold'
                : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100'
            )}
          >
            Tất cả ({events.length})
          </button>
          {sources.map((src) => {
            const count = events.filter((e) => e.source === src).length;
            return (
              <button
                key={src}
                type="button"
                onClick={() => setSourceFilter(src)}
                className={clsx(
                  'px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer shrink-0 font-sans',
                  sourceFilter === src
                    ? 'bg-zinc-200 text-zinc-950 font-semibold'
                    : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100'
                )}
              >
                {src} ({count})
              </button>
            );
          })}

          <div className="h-3 w-px bg-zinc-300 mx-1 shrink-0" />

          <button
            type="button"
            onClick={() => setOnlyImpactful((v) => !v)}
            className={clsx(
              'px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer shrink-0 flex items-center gap-1 font-sans',
              onlyImpactful
                ? 'bg-red-100 text-red-800 font-semibold border border-red-200'
                : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100'
            )}
          >
            <span>Bị trừ điểm ({penaltyCount})</span>
          </button>
        </div>

        <div className="relative w-44 shrink-0 ml-2">
          <Search size={12} className="absolute left-2 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            placeholder="Lọc sự kiện / mã..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-6 pr-2 py-0.5 bg-white border border-zinc-200 rounded text-[11px] text-zinc-800 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-400 font-sans"
          />
        </div>
      </div>

      {/* Dòng tóm tắt nhanh nguyên nhân trừ điểm */}
      {penaltyBreakdown.length > 0 && (
        <div className="px-3.5 py-1.5 border-b border-red-200/70 bg-red-50/50 flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
          <div className="flex flex-wrap items-center gap-1.5 text-red-900">
            <AlertTriangle size={12} className="text-red-600 shrink-0" />
            <span className="font-semibold">Tóm tắt điểm phạt:</span>
            {penaltyBreakdown.map(([label, count]) => (
              <span
                key={label}
                className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-white border border-red-200 font-mono text-[10.5px] text-red-700"
              >
                <span>{label}</span>
                {count > 1 && <span className="text-red-500">×{count}</span>}
              </span>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setOnlyImpactful((v) => !v)}
            className="text-[10.5px] font-medium text-red-700 hover:text-red-900 underline underline-offset-2 cursor-pointer shrink-0 select-none"
          >
            {onlyImpactful ? 'Hiện tất cả sự kiện' : 'Chỉ xem cảnh báo trừ điểm'}
          </button>
        </div>
      )}

      {/* Bảng sự kiện mật độ cao với table-fixed khóa kích thước cột */}
      <div className="flex-1 overflow-y-auto select-text">
        {filtered.length === 0 ? (
          <div className="py-16 text-center text-zinc-400 text-xs font-sans">
            Chưa ghi nhận sự kiện giám sát nào phù hợp ở vòng này.
          </div>
        ) : (
          <table className="w-full table-fixed border-collapse text-left font-sans">
            <thead className="sticky top-0 bg-zinc-50/95 border-b border-zinc-200 z-10 text-[11px] font-medium uppercase tracking-wider text-zinc-500 font-sans select-none">
              <tr>
                <th className="w-[82px] whitespace-nowrap py-2 pl-4 pr-2 font-medium">Thời gian</th>
                <th className="w-[152px] whitespace-nowrap px-2 py-2 font-medium">Nguồn & Mã</th>
                <th className="px-2 py-2 font-medium">Nội dung sự kiện</th>
                <th className="w-[104px] whitespace-nowrap py-2 pl-2 pr-4 text-right font-medium">Tác động</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 font-sans">
              {filtered.map((event, idx) => {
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
                      'transition-colors cursor-pointer text-[12px] leading-snug align-top',
                      isPenalty
                        ? 'bg-red-50/40 hover:bg-red-50/70 text-red-950'
                        : isSuccess
                        ? 'bg-emerald-50/40 hover:bg-emerald-50/70 text-emerald-950'
                        : 'hover:bg-zinc-50/80 text-zinc-500'
                    )}
                  >
                    <td
                      className={clsx(
                        'w-[82px] whitespace-nowrap py-2 pl-4 pr-2 font-mono text-[11px] tabular-nums',
                        isZero ? 'text-zinc-400' : 'text-zinc-500 font-medium'
                      )}
                    >
                      <div className="flex items-center gap-1">
                        {isExpanded ? (
                          <ChevronDown size={11} className="text-zinc-400 shrink-0" />
                        ) : (
                          <ChevronRight size={11} className="text-zinc-300 shrink-0" />
                        )}
                        <span>{formatTime(event.timestamp)}</span>
                      </div>
                    </td>

                    <td className="w-[152px] whitespace-nowrap px-2 py-2 font-mono text-[11.5px] truncate">
                      <span className={clsx('font-semibold', isZero ? 'text-zinc-600' : 'text-zinc-900')}>
                        {event.source}
                      </span>{' '}
                      <span className="text-zinc-400 text-[10.5px]">#{event.event_id}</span>
                    </td>

                    <td className={clsx('px-2 py-2', isZero ? 'text-zinc-600' : 'text-zinc-900 font-medium')}>
                      <div className={clsx(isExpanded ? 'whitespace-normal break-words' : 'truncate')}>
                        {event.rule_name || event.event_type}
                      </div>

                      {isExpanded && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="mt-2 rounded-md border border-zinc-200 bg-white text-[11px] overflow-hidden cursor-auto shadow-2xs"
                        >
                          <div className="px-2.5 py-1 bg-zinc-50 border-b border-zinc-200 flex items-center justify-between text-[10px] text-zinc-500 select-none">
                            <span className="font-medium uppercase tracking-wider">
                              Thông tin chi tiết sự kiện ({event.event_type})
                            </span>
                            {detailEntries && (
                              <button
                                type="button"
                                onClick={() =>
                                  setRawJsonMode((prev) => ({ ...prev, [idx]: !prev[idx] }))
                                }
                                className="inline-flex items-center gap-1 text-zinc-500 hover:text-zinc-900 font-mono cursor-pointer"
                              >
                                <Code2 size={11} />
                                <span>{showRaw ? 'Dạng bảng' : 'JSON thô'}</span>
                              </button>
                            )}
                          </div>

                          {detailEntries && !showRaw ? (
                            <div className="divide-y divide-zinc-100">
                              {detailEntries.map(([key, val]) => (
                                <div key={key} className="grid grid-cols-12 gap-2 px-2.5 py-1.5 items-baseline">
                                  <span className="col-span-4 font-sans font-medium text-zinc-500 truncate" title={key}>
                                    {KEY_LABELS[key.toLowerCase()] || key}
                                  </span>
                                  <span className="col-span-8 font-mono text-zinc-800 break-all whitespace-pre-wrap">
                                    {val}
                                  </span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <pre className="p-2.5 font-mono text-[10.5px] text-zinc-700 overflow-x-auto whitespace-pre-wrap break-all">
                              {typeof event.details === 'object'
                                ? JSON.stringify(event.details, null, 2)
                                : String(event.details || 'Không có dữ liệu chi tiết')}
                            </pre>
                          )}
                        </div>
                      )}
                    </td>

                    <td className="w-[104px] whitespace-nowrap py-2 pl-2 pr-4 text-right">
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
        )}
      </div>
    </div>
  );
}
