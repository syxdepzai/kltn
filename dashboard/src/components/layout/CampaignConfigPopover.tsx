import { useEffect, useId, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Settings2, X, Play, RotateCcw } from 'lucide-react';
import clsx from 'clsx';
import { useCampaignStore } from '../../store/campaignStore';

interface CampaignConfigPopoverProps {
  isOpen: boolean;
  onClose: () => void;
  onLaunch: () => void;
  onReset: () => void;
  anchorRef?: RefObject<HTMLElement | null>;
}

export function CampaignConfigPopover({
  isOpen,
  onClose,
  onLaunch,
  onReset,
  anchorRef,
}: CampaignConfigPopoverProps) {
  const campaignParams = useCampaignStore((s) => s.campaignParams);
  const setCampaignParams = useCampaignStore((s) => s.setCampaignParams);
  const targetInputId = useId();
  const minIterInputId = useId();
  const maxIterInputId = useId();

  const [coords, setCoords] = useState<{ top: number; right: number }>({ top: 54, right: 16 });

  useEffect(() => {
    if (!isOpen) return;

    const updatePosition = () => {
      if (anchorRef?.current) {
        const rect = anchorRef.current.getBoundingClientRect();
        setCoords({
          top: rect.bottom + 6,
          right: Math.max(16, window.innerWidth - rect.right),
        });
      }
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen, anchorRef]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const activeBtnCls =
    'bg-zinc-900 dark:bg-blue-600 text-white font-medium border-zinc-900 dark:border-blue-600';
  const inactiveBtnCls =
    'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-600';

  const resolvedSnap =
    campaignParams.defender_mode === 'unguarded'
      ? 'Ground_Truth'
      : campaignParams.monitoring_scope === 'static_only'
      ? 'Static_Baseline'
      : 'Clean_Baseline';

  return createPortal(
    <>
      <div
        className="fixed inset-0 z-40 bg-transparent"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-label="Cấu hình tham số thử nghiệm"
        style={{ top: `${coords.top}px`, right: `${coords.right}px` }}
        className="fixed z-50 w-[22rem] max-w-[calc(100vw-2rem)] max-h-[calc(100vh-5rem)] overflow-y-auto bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-lg shadow-xl p-3.5 text-xs text-zinc-700 dark:text-zinc-200 font-sans animate-in fade-in duration-100"
      >
        <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-zinc-200 dark:border-zinc-800">
          <span className="font-semibold text-zinc-950 dark:text-zinc-50 flex items-center gap-1.5 text-xs">
            <Settings2 size={13} className="text-zinc-600 dark:text-zinc-400" aria-hidden="true" />
            <span>Cấu hình tham số thử nghiệm</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng cấu hình"
            className="text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 p-1 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer transition-colors"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-3">
          {/* Mode */}
          <div>
            <div className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">Chế độ thực thi</div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setCampaignParams({ mode: 'live' })}
                aria-pressed={campaignParams.mode === 'live'}
                className={clsx(
                  'py-1.5 px-2 rounded-md border text-center transition-colors cursor-pointer text-xs',
                  campaignParams.mode === 'live' ? activeBtnCls : inactiveBtnCls
                )}
              >
                <span className="font-medium block">Thực tế (Live)</span>
                <span className="text-[11px] opacity-85 font-mono block">Máy ảo &amp; C2 thật</span>
              </button>
              <button
                type="button"
                onClick={() => setCampaignParams({ mode: 'dry-run' })}
                aria-pressed={campaignParams.mode === 'dry-run'}
                className={clsx(
                  'py-1.5 px-2 rounded-md border text-center transition-colors cursor-pointer text-xs',
                  campaignParams.mode === 'dry-run' ? activeBtnCls : inactiveBtnCls
                )}
              >
                <span className="font-medium block">Mô phỏng (Mock)</span>
                <span className="text-[11px] opacity-85 font-mono block">Giả lập cục bộ</span>
              </button>
            </div>
          </div>

          {/* Target Defense Profile */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Môi trường phòng thủ</span>
              {campaignParams.defender_mode === 'unguarded' && (
                <span className="text-[11px] font-mono text-amber-700 dark:text-amber-400 font-medium">
                  Đối chứng C2
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setCampaignParams({ defender_mode: 'active' })}
                aria-pressed={(campaignParams.defender_mode ?? 'active') === 'active'}
                className={clsx(
                  'py-1.5 px-2 rounded-md border text-left transition-colors cursor-pointer text-xs',
                  (campaignParams.defender_mode ?? 'active') === 'active' ? activeBtnCls : inactiveBtnCls
                )}
              >
                <span className="font-medium block truncate">Phòng thủ bật</span>
                <span
                  className={clsx(
                    'text-[11px] font-mono block truncate',
                    (campaignParams.defender_mode ?? 'active') === 'active'
                      ? 'text-zinc-200 dark:text-blue-100'
                      : 'text-zinc-600 dark:text-zinc-400'
                  )}
                >
                  Clean_Baseline
                </span>
              </button>
              <button
                type="button"
                onClick={() => setCampaignParams({ defender_mode: 'unguarded', min_iterations: 1, target_score: 100 })}
                aria-pressed={campaignParams.defender_mode === 'unguarded'}
                className={clsx(
                  'py-1.5 px-2 rounded-md border text-left transition-colors cursor-pointer text-xs',
                  campaignParams.defender_mode === 'unguarded' ? activeBtnCls : inactiveBtnCls
                )}
                title="Payload không mã hóa, Defender TẮT, nghiệm thu hạ tầng C2"
              >
                <span className="font-medium block truncate">Phòng thủ tắt</span>
                <span
                  className={clsx(
                    'text-[11px] font-mono block truncate',
                    campaignParams.defender_mode === 'unguarded'
                      ? 'text-zinc-200 dark:text-blue-100'
                      : 'text-zinc-600 dark:text-zinc-400'
                  )}
                >
                  Ground_Truth
                </span>
              </button>
            </div>
          </div>

          {/* Monitoring Scope */}
          <div>
            <div className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">Phạm vi giám sát</div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setCampaignParams({ monitoring_scope: 'all', env_type: 'xdr' })}
                aria-pressed={(campaignParams.monitoring_scope ?? 'all') === 'all'}
                className={clsx(
                  'py-1.5 px-2 rounded-md border text-left transition-colors cursor-pointer text-xs',
                  (campaignParams.monitoring_scope ?? 'all') === 'all' ? activeBtnCls : inactiveBtnCls
                )}
              >
                <span className="font-medium block truncate">Toàn diện</span>
                <span
                  className={clsx(
                    'text-[11px] font-mono block truncate',
                    (campaignParams.monitoring_scope ?? 'all') === 'all'
                      ? 'text-zinc-200 dark:text-blue-100'
                      : 'text-zinc-600 dark:text-zinc-400'
                  )}
                >
                  Defender + Sysmon
                </span>
              </button>
              <button
                type="button"
                onClick={() => setCampaignParams({ monitoring_scope: 'static_only', env_type: 'baseline' })}
                aria-pressed={campaignParams.monitoring_scope === 'static_only'}
                className={clsx(
                  'py-1.5 px-2 rounded-md border text-left transition-colors cursor-pointer text-xs',
                  campaignParams.monitoring_scope === 'static_only' ? activeBtnCls : inactiveBtnCls
                )}
              >
                <span className="font-medium block truncate">Chữ ký tĩnh</span>
                <span
                  className={clsx(
                    'text-[11px] font-mono block truncate',
                    campaignParams.monitoring_scope === 'static_only'
                      ? 'text-zinc-200 dark:text-blue-100'
                      : 'text-zinc-600 dark:text-zinc-400'
                  )}
                >
                  Static_Baseline
                </span>
              </button>
            </div>
          </div>

          {/* Optimization Algorithm */}
          <div>
            <div className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">Thuật toán lựa chọn</div>
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => setCampaignParams({ algorithm: 'ucb_llm' })}
                aria-pressed={(campaignParams.algorithm ?? 'ucb_llm') === 'ucb_llm'}
                className={clsx(
                  'w-full py-1.5 px-2.5 rounded-md border text-left transition-colors cursor-pointer flex items-center justify-between',
                  (campaignParams.algorithm ?? 'ucb_llm') === 'ucb_llm' ? activeBtnCls : inactiveBtnCls
                )}
              >
                <div>
                  <span className="text-xs font-medium block">DeepSeek-R1 + UCB</span>
                  <span
                    className={clsx(
                      'text-[11px] font-mono block',
                      (campaignParams.algorithm ?? 'ucb_llm') === 'ucb_llm'
                        ? 'text-zinc-200 dark:text-blue-100'
                        : 'text-zinc-600 dark:text-zinc-400'
                    )}
                  >
                    w_llm=0.6, w_hist=0.4, c=1.414
                  </span>
                </div>
                <span
                  className={clsx(
                    'text-[11px] font-mono px-1.5 py-0.5 rounded',
                    (campaignParams.algorithm ?? 'ucb_llm') === 'ucb_llm'
                      ? 'bg-zinc-800 dark:bg-blue-700 text-zinc-100'
                      : 'text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800'
                  )}
                >
                  Chính
                </span>
              </button>

              <button
                type="button"
                onClick={() => setCampaignParams({ algorithm: 'ucb_only' })}
                aria-pressed={campaignParams.algorithm === 'ucb_only'}
                className={clsx(
                  'w-full py-1.5 px-2.5 rounded-md border text-left transition-colors cursor-pointer flex items-center justify-between',
                  campaignParams.algorithm === 'ucb_only' ? activeBtnCls : inactiveBtnCls
                )}
              >
                <div>
                  <span className="text-xs font-medium block">UCB1 Only (Đối chứng)</span>
                  <span
                    className={clsx(
                      'text-[11px] font-mono block',
                      campaignParams.algorithm === 'ucb_only'
                        ? 'text-zinc-200 dark:text-blue-100'
                        : 'text-zinc-600 dark:text-zinc-400'
                    )}
                  >
                    w_llm=0.0, w_hist=1.0, c=1.414
                  </span>
                </div>
                <span
                  className={clsx(
                    'text-[11px] font-mono px-1.5 py-0.5 rounded',
                    campaignParams.algorithm === 'ucb_only'
                      ? 'bg-zinc-800 dark:bg-blue-700 text-zinc-100'
                      : 'text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800'
                  )}
                >
                  Ablation
                </span>
              </button>
            </div>
          </div>

          {/* Target, Min Iter, Max Iter */}
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label htmlFor={targetInputId} className="text-xs font-medium text-zinc-600 dark:text-zinc-400 block mb-1">
                Mục tiêu
              </label>
              <input
                id={targetInputId}
                type="number"
                min="50"
                max="100"
                step="5"
                value={campaignParams.target_score}
                onChange={(e) => setCampaignParams({ target_score: Number(e.target.value) })}
                className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded px-2 py-1 font-mono text-zinc-900 dark:text-zinc-100 text-xs focus:border-blue-600 focus-visible:ring-2 focus-visible:ring-blue-600"
              />
            </div>
            <div>
              <label htmlFor={minIterInputId} className="text-xs font-medium text-zinc-600 dark:text-zinc-400 block mb-1">
                Vòng tối thiểu
              </label>
              <input
                id={minIterInputId}
                type="number"
                min="1"
                max="20"
                value={campaignParams.min_iterations ?? 1}
                onChange={(e) => setCampaignParams({ min_iterations: Math.max(1, Number(e.target.value)) })}
                className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded px-2 py-1 font-mono text-zinc-900 dark:text-zinc-100 text-xs focus:border-blue-600 focus-visible:ring-2 focus-visible:ring-blue-600"
              />
            </div>
            <div>
              <label htmlFor={maxIterInputId} className="text-xs font-medium text-zinc-600 dark:text-zinc-400 block mb-1">
                Vòng tối đa
              </label>
              <input
                id={maxIterInputId}
                type="number"
                min="1"
                max="20"
                value={campaignParams.max_iterations}
                onChange={(e) => setCampaignParams({ max_iterations: Number(e.target.value) })}
                className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded px-2 py-1 font-mono text-zinc-900 dark:text-zinc-100 text-xs focus:border-blue-600 focus-visible:ring-2 focus-visible:ring-blue-600"
              />
            </div>
          </div>

          {/* Snapshot Indicator */}
          <div className="flex items-center justify-between px-2.5 py-1.5 rounded bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800 text-xs font-mono">
            <span className="text-zinc-600 dark:text-zinc-400 font-sans">Snapshot máy ảo:</span>
            <span className="font-semibold text-zinc-900 dark:text-zinc-100">{resolvedSnap}</span>
          </div>

          {/* Action buttons */}
          <button
            type="button"
            onClick={onLaunch}
            className="w-full py-2 bg-zinc-900 hover:bg-zinc-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white rounded-md font-medium text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Play size={12} className="fill-current" aria-hidden="true" />
            <span>Lưu &amp; Chạy với cấu hình này</span>
          </button>

          <button
            type="button"
            onClick={onReset}
            className="w-full py-1.5 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 rounded-md font-medium text-xs transition-colors flex items-center justify-center gap-1.5 border border-zinc-300 dark:border-zinc-700 cursor-pointer"
          >
            <RotateCcw size={12} aria-hidden="true" />
            <span>Đặt lại dữ liệu phiên (Xóa cache)</span>
          </button>
        </div>
      </div>
    </>,
    document.body
  );
}
