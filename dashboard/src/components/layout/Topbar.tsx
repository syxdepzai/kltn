import { useState, useRef } from 'react';
import { Play, Square, Settings2, Clock, Monitor, Search } from 'lucide-react';
import clsx from 'clsx';
import { CampaignConfigPopover } from './CampaignConfigPopover';
import { useCampaignStore, buildApiUrl } from '../../store/campaignStore';
import type { DashboardView } from './Sidebar';

interface TopbarProps {
  activeView: DashboardView;
  completedIterations?: number[];
  selectedIteration: number | null;
  onSelectIteration: (iter: number | null) => void;
  hasC2Established?: boolean;
  uptimeSeconds: number;
  formatUptime: (sec: number) => string;
  onAddToast: (title: string, message: string, type?: 'info' | 'success' | 'warning') => void;
  isPresentationMode?: boolean;
  onTogglePresentationMode?: () => void;
  onOpenCommandPalette?: () => void;
}

const VIEW_TITLES: Record<DashboardView, { title: string; subtitle: string }> = {
  dashboard: { title: 'Bảng điều khiển thực nghiệm', subtitle: 'Tiến trình 8 bước, cấu hình 4 slot và dữ liệu giám sát thời gian thực' },
  score: { title: 'Tiến trình điểm số', subtitle: 'Đánh giá đa yếu tố, điều kiện dừng và kết quả từng vòng lặp' },
  skills: { title: 'Danh mục kỹ thuật', subtitle: 'Tập 21 kỹ thuật né tránh được phân bổ qua 4 slot độc lập' },
  history: { title: 'Lịch sử thực nghiệm', subtitle: 'Tra cứu và so sánh kết quả các phiên kiểm thử đã thực hiện' },
  artifacts: { title: 'Tệp tạo ra (Artifacts)', subtitle: 'Quản lý mã nguồn C++, tệp PE64 và xem trước mã sinh ra' },
  architecture: { title: 'Kiến trúc hệ thống', subtitle: 'Quy trình thực nghiệm 8 bước, mô hình logic và sơ đồ mạng' },
  health: { title: 'Trạng thái hạ tầng', subtitle: 'Kiểm tra kết nối máy ảo, SIEM Wazuh và API suy luận AI' },
};

export function Topbar({
  activeView,
  completedIterations = [],
  selectedIteration,
  onSelectIteration,
  hasC2Established = false,
  uptimeSeconds,
  formatUptime,
  onAddToast,
  isPresentationMode = false,
  onTogglePresentationMode,
  onOpenCommandPalette,
}: TopbarProps) {
  const [showConfigPopover, setShowConfigPopover] = useState(false);
  const settingsButtonRef = useRef<HTMLButtonElement>(null);
  const campaign = useCampaignStore((s) => s.campaign);
  const startCampaign = useCampaignStore((s) => s.startCampaign);
  const abortCampaign = useCampaignStore((s) => s.abortCampaign);

  const handleStart = async () => {
    setShowConfigPopover(false);
    onAddToast('Khởi chạy thử nghiệm', 'Đang gửi tín hiệu khởi động đến máy chủ...', 'info');
    const res = await startCampaign();
    if (res.success) {
      onAddToast('Đã bắt đầu', 'Hệ thống AI-WATF đang thực thi.', 'success');
    } else {
      onAddToast('Trạng thái', res.message, 'warning');
    }
  };

  const handleAbort = async () => {
    const res = await abortCampaign();
    if (res.success) {
      onAddToast('Đã dừng', res.message || 'Tiến trình đã được dừng an toàn.', 'warning');
    } else {
      onAddToast('Trạng thái', res.message, 'info');
    }
  };

  const viewMeta = VIEW_TITLES[activeView] || VIEW_TITLES.dashboard;

  return (
    <header className="relative z-30 h-12 border-b border-zinc-200 bg-white px-4 flex items-center justify-between shrink-0 select-none">
      {/* Left: View Title & Subtitle */}
      <div className="flex items-center gap-2.5 min-w-0">
        <h1 className="text-sm font-semibold text-zinc-900 tracking-tight whitespace-nowrap">
          {viewMeta.title}
        </h1>
        <span className="text-zinc-300 hidden sm:inline">|</span>
        <span className="text-xs text-zinc-400 truncate hidden md:inline">
          {viewMeta.subtitle}
        </span>

        {hasC2Established && (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 ml-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            C2 đã kết nối
          </span>
        )}
      </div>

      {/* Right: Controls & Actions */}
      <div className="flex items-center gap-2 relative">
        {/* Uptime */}
        <div className="hidden lg:flex items-center gap-1 font-mono text-xs text-zinc-400 mr-1 tabular-nums">
          <Clock size={12} className="text-zinc-400" />
          <span>{formatUptime(uptimeSeconds)}</span>
        </div>

        {/* Iteration Switcher */}
        {completedIterations.length > 0 && (
          <div className="flex items-center gap-1.5 mr-1">
            {selectedIteration !== null && (
              <button
                type="button"
                onClick={() => onSelectIteration(null)}
                className="px-2 py-0.5 rounded text-[11px] font-sans font-medium bg-amber-50 text-amber-900 border border-amber-300 hover:bg-amber-100 transition-colors cursor-pointer flex items-center gap-1 shadow-none"
                title="Quay lại luồng trực tiếp (Esc)"
              >
                <span>Đang xem Vòng #{selectedIteration}</span>
                <span className="text-amber-400">•</span>
                <span className="text-amber-700 font-normal">Quay lại Live</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onSelectIteration(null)}
              className={clsx(
                'px-2 py-1 rounded text-xs font-mono tabular-nums transition-colors cursor-pointer',
                selectedIteration === null
                  ? 'bg-zinc-900 text-white font-medium'
                  : 'text-zinc-600 hover:bg-zinc-100'
              )}
            >
              Live
            </button>
            {completedIterations.map((it) => (
              <button
                key={it}
                type="button"
                onClick={() => onSelectIteration(it)}
                className={clsx(
                  'px-2 py-1 rounded text-xs font-mono tabular-nums transition-colors cursor-pointer',
                  selectedIteration === it
                    ? 'bg-zinc-900 text-white font-medium'
                    : 'text-zinc-600 hover:bg-zinc-100'
                )}
              >
                #{it}
              </button>
            ))}
          </div>
        )}

        {/* Command Palette Button (Ctrl+K) */}
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="hidden sm:flex items-center gap-1.5 px-2 py-1 rounded border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-zinc-600 hover:text-zinc-950 text-xs font-sans transition-colors cursor-pointer"
          title="Mở thanh lệnh nhanh (Ctrl+K)"
        >
          <Search size={12} className="text-zinc-400" />
          <span className="text-[11px]">Lệnh...</span>
          <kbd className="text-[10px] bg-white border border-zinc-200 rounded px-1 font-mono text-zinc-500">⌘K</kbd>
        </button>

        {/* Presentation Mode Toggle */}
        <button
          type="button"
          onClick={onTogglePresentationMode}
          className={clsx(
            'px-2 py-1 rounded border text-xs font-sans font-medium transition-colors cursor-pointer flex items-center gap-1',
            isPresentationMode
              ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
              : 'border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700'
          )}
          title="Chế độ Trình chiếu hội đồng (Phóng to cỡ chữ, tối đa chiều ngang)"
        >
          <Monitor size={12} />
          <span className="hidden md:inline text-[11px]">{isPresentationMode ? 'Đang trình chiếu' : 'Trình chiếu'}</span>
        </button>

        {/* Settings gear */}
        <div className="relative">
          <button
            ref={settingsButtonRef}
            type="button"
            onClick={() => setShowConfigPopover((p) => !p)}
            className={clsx(
              'p-1.5 border rounded-md transition-colors cursor-pointer text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900',
              showConfigPopover ? 'bg-zinc-100 border-zinc-400 text-zinc-900' : 'border-zinc-300'
            )}
            title="Cấu hình tham số"
          >
            <Settings2 size={14} />
          </button>

          <CampaignConfigPopover
            isOpen={showConfigPopover}
            onClose={() => setShowConfigPopover(false)}
            anchorRef={settingsButtonRef}
            onLaunch={handleStart}
            onReset={() => {
              useCampaignStore.getState().resetAll();
              fetch(buildApiUrl('/api/campaign/reset'), { method: 'POST' }).catch(() => {});
              setShowConfigPopover(false);
              onAddToast('Đặt lại dữ liệu', 'Đã xóa bộ nhớ tạm và làm mới trạng thái.', 'info');
            }}
          />
        </div>

        {/* Primary CTA (Vercel/Linear dark button) */}
        {campaign.is_running ? (
          <button
            type="button"
            onClick={handleAbort}
            className="px-3 py-1.5 rounded-md text-xs font-medium bg-red-600 hover:bg-red-700 text-white transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs"
          >
            <Square size={11} className="fill-current" />
            <span>Dừng (Abort)</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={handleStart}
            className="px-3 py-1.5 rounded-md text-xs font-medium bg-zinc-900 hover:bg-zinc-800 text-white transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs"
          >
            <Play size={11} className="fill-current" />
            <span>Bắt đầu</span>
          </button>
        )}
      </div>
    </header>
  );
}
