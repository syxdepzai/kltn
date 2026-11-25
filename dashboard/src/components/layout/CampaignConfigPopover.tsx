import { useEffect, useState, type RefObject } from 'react';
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

  return createPortal(
    <>
      {/* Invisible backdrop to dismiss popover on outside click */}
      <div
        className="fixed inset-0 z-40 bg-transparent"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        style={{ top: `${coords.top}px`, right: `${coords.right}px` }}
        className="fixed z-50 w-88 bg-white border border-zinc-200 rounded-lg shadow-xl p-3.5 text-xs text-zinc-700 font-sans animate-in fade-in duration-100"
      >
        <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-zinc-200">
          <span className="font-semibold text-zinc-900 flex items-center gap-1.5 text-xs">
            <Settings2 size={13} className="text-zinc-600" />
            Cấu hình tham số thử nghiệm
          </span>
          <button
            type="button"
            onClick={onClose}
            className="text-zinc-400 hover:text-zinc-700 p-0.5 rounded cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>

      <div className="space-y-3">
        {/* Mode */}
        <div>
          <label className="text-[11px] font-medium text-zinc-500 block mb-1">Chế độ thực thi</label>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setCampaignParams({ mode: 'live' })}
              className={clsx(
                'py-1.5 px-2 rounded-md border text-center transition-colors cursor-pointer text-xs',
                campaignParams.mode === 'live'
                  ? 'bg-zinc-900 text-white font-medium border-zinc-900'
                  : 'bg-white border-zinc-200 text-zinc-600 hover:bg-zinc-50'
              )}
            >
              <span className="font-medium block">Thực tế (Live)</span>
              <span className="text-[10px] opacity-75 font-mono block">Máy ảo & C2 thật</span>
            </button>
            <button
              type="button"
              onClick={() => setCampaignParams({ mode: 'dry-run' })}
              className={clsx(
                'py-1.5 px-2 rounded-md border text-center transition-colors cursor-pointer text-xs',
                campaignParams.mode === 'dry-run'
                  ? 'bg-zinc-900 text-white font-medium border-zinc-900'
                  : 'bg-white border-zinc-200 text-zinc-600 hover:bg-zinc-50'
              )}
            >
              <span className="font-medium block">Mô phỏng (Mock)</span>
              <span className="text-[10px] opacity-75 font-mono block">Giả lập cục bộ</span>
            </button>
          </div>
        </div>

        {/* Target Defense Profile */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-[11px] font-medium text-zinc-500">Môi trường phòng thủ</label>
            {campaignParams.defender_mode === 'unguarded' && (
              <span className="text-[10px] font-mono text-amber-600 font-medium">Đối chứng C2</span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setCampaignParams({ defender_mode: 'active' })}
              className={clsx(
                'py-1.5 px-2 rounded-md border text-left transition-colors cursor-pointer text-xs',
                (campaignParams.defender_mode ?? 'active') === 'active'
                  ? 'bg-zinc-900 text-white font-medium border-zinc-900'
                  : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50 hover:border-zinc-300'
              )}
            >
              <span className="font-medium block truncate">Phòng thủ bật</span>
              <span className={clsx('text-[10px] font-mono block truncate', (campaignParams.defender_mode ?? 'active') === 'active' ? 'text-zinc-300' : 'text-zinc-500')}>
                Clean_Baseline (Guarded)
              </span>
            </button>
            <button
              type="button"
              onClick={() => setCampaignParams({ defender_mode: 'unguarded', min_iterations: 1, target_score: 100 })}
              className={clsx(
                'py-1.5 px-2 rounded-md border text-left transition-colors cursor-pointer text-xs',
                campaignParams.defender_mode === 'unguarded'
                  ? 'bg-zinc-900 text-white font-medium border-zinc-900'
                  : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50 hover:border-zinc-300'
              )}
              title="Payload không mã hóa, Defender TẮT, nghiệm thu hạ tầng C2"
            >
              <span className="font-medium block truncate">Phòng thủ tắt</span>
              <span className={clsx('text-[10px] font-mono block truncate', campaignParams.defender_mode === 'unguarded' ? 'text-zinc-300' : 'text-zinc-500')}>
                Ground_Truth (Unguarded)
              </span>
            </button>
          </div>
        </div>

        {/* Monitoring Scope */}
        <div>
          <label className="text-[11px] font-medium text-zinc-500 block mb-1">Phạm vi giám sát</label>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setCampaignParams({ monitoring_scope: 'all', env_type: 'xdr' })}
              className={clsx(
                'py-1.5 px-2 rounded-md border text-left transition-colors cursor-pointer text-xs',
                (campaignParams.monitoring_scope ?? 'all') === 'all'
                  ? 'bg-zinc-900 text-white font-medium border-zinc-900'
                  : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50 hover:border-zinc-300'
              )}
            >
              <span className="font-medium block truncate">Toàn diện</span>
              <span className={clsx('text-[10px] font-mono block truncate', (campaignParams.monitoring_scope ?? 'all') === 'all' ? 'text-zinc-300' : 'text-zinc-500')}>
                Defender + Sysmon
              </span>
            </button>
            <button
              type="button"
              onClick={() => setCampaignParams({ monitoring_scope: 'static_only', env_type: 'baseline' })}
              className={clsx(
                'py-1.5 px-2 rounded-md border text-left transition-colors cursor-pointer text-xs',
                campaignParams.monitoring_scope === 'static_only'
                  ? 'bg-zinc-900 text-white font-medium border-zinc-900'
                  : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50 hover:border-zinc-300'
              )}
            >
              <span className="font-medium block truncate">Chữ ký tĩnh</span>
              <span className={clsx('text-[10px] font-mono block truncate', campaignParams.monitoring_scope === 'static_only' ? 'text-zinc-300' : 'text-zinc-500')}>
                Static_Baseline
              </span>
            </button>
          </div>
        </div>

        {/* Optimization Algorithm (2 Modes) */}
        <div>
          <label className="text-[11px] font-medium text-zinc-500 block mb-1">Thuật toán lựa chọn</label>
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => setCampaignParams({ algorithm: 'ucb_llm' })}
              className={clsx(
                'w-full py-1.5 px-2.5 rounded-md border text-left transition-colors cursor-pointer flex items-center justify-between',
                (campaignParams.algorithm ?? 'ucb_llm') === 'ucb_llm'
                  ? 'bg-zinc-900 text-white font-medium border-zinc-900'
                  : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50 hover:border-zinc-300'
              )}
            >
              <div>
                <span className="text-xs font-medium block">DeepSeek-R1 + UCB</span>
                <span className={clsx('text-[10px] font-mono block', (campaignParams.algorithm ?? 'ucb_llm') === 'ucb_llm' ? 'text-zinc-300' : 'text-zinc-500')}>
                  w_llm=0.6, w_hist=0.4, c=1.414
                </span>
              </div>
              <span className={clsx('text-[10px] font-mono px-1.5 py-0.5 rounded', (campaignParams.algorithm ?? 'ucb_llm') === 'ucb_llm' ? 'bg-zinc-800 text-zinc-200' : 'text-zinc-600 bg-zinc-100')}>
                Chính
              </span>
            </button>

            <button
              type="button"
              onClick={() => setCampaignParams({ algorithm: 'ucb_only' })}
              className={clsx(
                'w-full py-1.5 px-2.5 rounded-md border text-left transition-colors cursor-pointer flex items-center justify-between',
                campaignParams.algorithm === 'ucb_only'
                  ? 'bg-zinc-900 text-white font-medium border-zinc-900'
                  : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50 hover:border-zinc-300'
              )}
            >
              <div>
                <span className="text-xs font-medium block">UCB1 Only (Đối chứng)</span>
                <span className={clsx('text-[10px] font-mono block', campaignParams.algorithm === 'ucb_only' ? 'text-zinc-300' : 'text-zinc-500')}>
                  w_llm=0.0, w_hist=1.0, c=1.414
                </span>
              </div>
              <span className={clsx('text-[10px] font-mono px-1.5 py-0.5 rounded', campaignParams.algorithm === 'ucb_only' ? 'bg-zinc-800 text-zinc-200' : 'text-zinc-600 bg-zinc-100')}>
                Ablation
              </span>
            </button>
          </div>
        </div>

        {/* Target, Min Iter, Max Iter */}
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="text-[11px] font-medium text-zinc-500 block mb-1">Mục tiêu</label>
            <input
              type="number"
              min="50"
              max="100"
              step="5"
              value={campaignParams.target_score}
              onChange={(e) => setCampaignParams({ target_score: Number(e.target.value) })}
              className="w-full bg-zinc-50 border border-zinc-200 rounded px-2 py-1 font-mono text-zinc-800 text-xs focus:outline-none focus:border-zinc-400"
            />
          </div>
          <div>
            <label className="text-[11px] font-medium text-zinc-500 block mb-1">Vòng tối thiểu</label>
            <input
              type="number"
              min="1"
              max="20"
              value={campaignParams.min_iterations ?? 1}
              onChange={(e) => setCampaignParams({ min_iterations: Math.max(1, Number(e.target.value)) })}
              className="w-full bg-zinc-50 border border-zinc-200 rounded px-2 py-1 font-mono text-zinc-800 text-xs focus:outline-none focus:border-zinc-400"
            />
          </div>
          <div>
            <label className="text-[11px] font-medium text-zinc-500 block mb-1">Vòng tối đa</label>
            <input
              type="number"
              min="1"
              max="20"
              value={campaignParams.max_iterations}
              onChange={(e) => setCampaignParams({ max_iterations: Number(e.target.value) })}
              className="w-full bg-zinc-50 border border-zinc-200 rounded px-2 py-1 font-mono text-zinc-800 text-xs focus:outline-none focus:border-zinc-400"
            />
          </div>
        </div>

        {/* Snapshot Indicator */}
        {(() => {
          const resolvedSnap =
            campaignParams.defender_mode === 'unguarded'
              ? 'Ground_Truth'
              : campaignParams.monitoring_scope === 'static_only'
              ? 'Static_Baseline'
              : 'Clean_Baseline';
          return (
            <div className="flex items-center justify-between px-2.5 py-1.5 rounded bg-zinc-100 text-[11px] font-mono">
              <span className="text-zinc-500 font-sans text-[11px]">Snapshot máy ảo:</span>
              <span className="font-semibold text-zinc-800">{resolvedSnap}</span>
            </div>
          );
        })()}

        {/* Action buttons */}
        <button
          type="button"
          onClick={onLaunch}
          className="w-full py-1.5 bg-zinc-900 hover:bg-zinc-800 text-white rounded-md font-medium text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
        >
          <Play size={11} className="fill-current" />
          <span>Lưu & Chạy với cấu hình này</span>
        </button>

        <button
          type="button"
          onClick={onReset}
          className="w-full py-1 bg-white hover:bg-zinc-100 text-zinc-600 hover:text-zinc-900 rounded-md font-medium text-[11px] transition-colors flex items-center justify-center gap-1.5 border border-zinc-300 cursor-pointer"
        >
          <RotateCcw size={11} />
          <span>Đặt lại dữ liệu phiên (Xóa cache)</span>
        </button>
      </div>
    </div>
  </>,
  document.body
);
}
