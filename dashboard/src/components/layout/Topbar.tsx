import { useState, useRef } from 'react';
import { Play, Square, Settings2, Clock, Monitor, Search, Menu, Sun, Moon } from 'lucide-react';
import clsx from 'clsx';
import { CampaignConfigPopover } from './CampaignConfigPopover';
import { useCampaignStore, buildApiUrl } from '../../store/campaignStore';
import { useThemeStore } from '../../store/themeStore';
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
  onOpenMobileMenu?: () => void;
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
  onOpenMobileMenu,
}: TopbarProps) {
  const [showConfigPopover, setShowConfigPopover] = useState(false);
  const settingsButtonRef = useRef<HTMLButtonElement>(null);
  const campaign = useCampaignStore((s) => s.campaign);
  const startCampaign = useCampaignStore((s) => s.startCampaign);
  const abortCampaign = useCampaignStore((s) => s.abortCampaign);
  const theme = useThemeStore((s) => s.theme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);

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
    <header className="relative z-30 h-12 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] px-3 sm:px-4 flex items-center justify-between gap-2 shrink-0 select-none">
      {/* Left: Mobile Menu + View Title & Subtitle */}
      <div className="flex items-center gap-2 min-w-0">
        {onOpenMobileMenu && (
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Mở menu điều hướng"
            className="md:hidden p-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
          >
            <Menu size={16} aria-hidden="true" />
          </button>
        )}

        <h1 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 tracking-tight truncate">
          {viewMeta.title}
        </h1>
        <span className="text-zinc-300 dark:text-zinc-700 hidden lg:inline" aria-hidden="true">|</span>
        <span className="text-xs text-zinc-600 dark:text-zinc-400 truncate hidden xl:inline">
          {viewMeta.subtitle}
        </span>

        {hasC2Established && (
          <span className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-medium bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/80 ml-1 shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" aria-hidden="true" />
            C2 đã kết nối
          </span>
        )}
      </div>

      {/* Right: Controls & Actions */}
      <div className="flex items-center gap-1.5 sm:gap-2 relative shrink-0">
        {/* Uptime */}
        <div className="hidden xl:flex items-center gap-1 font-mono text-xs text-zinc-600 dark:text-zinc-400 mr-1 tabular-nums">
          <Clock size={12} className="text-zinc-600 dark:text-zinc-400" aria-hidden="true" />
          <span>{formatUptime(uptimeSeconds)}</span>
        </div>

        {/* Iteration Switcher (Pinned Live + scrollable #1..#N) */}
        {completedIterations.length > 0 && (
          <div className="flex items-center gap-1.5 mr-0.5">
            {selectedIteration !== null && (
              <button
                type="button"
                onClick={() => onSelectIteration(null)}
                aria-label={`Đang xem Vòng ${selectedIteration}, bấm để quay lại luồng trực tiếp`}
                className="hidden lg:flex px-2 py-0.5 rounded text-xs font-sans font-medium bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors cursor-pointer items-center gap-1 whitespace-nowrap"
                title="Quay lại luồng trực tiếp (Esc)"
              >
                <span>Vòng #{selectedIteration}</span>
                <span aria-hidden="true">•</span>
                <span>Live</span>
              </button>
            )}

            <div
              className="flex items-center gap-0.5 max-w-[140px] sm:max-w-[200px] lg:max-w-[260px] xl:max-w-[340px] overflow-x-auto no-scrollbar rounded-md bg-zinc-100 dark:bg-zinc-900 p-0.5 border border-zinc-200 dark:border-zinc-800"
              role="group"
              aria-label="Chọn vòng lặp hiển thị"
            >
              <button
                type="button"
                onClick={() => onSelectIteration(null)}
                aria-pressed={selectedIteration === null}
                className={clsx(
                  'px-2 py-0.5 rounded text-xs font-mono tabular-nums transition-colors cursor-pointer shrink-0',
                  selectedIteration === null
                    ? 'bg-zinc-900 dark:bg-blue-600 text-white font-semibold'
                    : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
                )}
              >
                Live
              </button>
              {completedIterations.map((it) => (
                <button
                  key={it}
                  type="button"
                  onClick={() => onSelectIteration(it)}
                  aria-pressed={selectedIteration === it}
                  aria-label={`Xem vòng lặp ${it}`}
                  className={clsx(
                    'px-2 py-0.5 rounded text-xs font-mono tabular-nums transition-colors cursor-pointer shrink-0',
                    selectedIteration === it
                      ? 'bg-zinc-900 dark:bg-blue-600 text-white font-semibold'
                      : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
                  )}
                >
                  #{it}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Command Palette Button (Ctrl+K) */}
        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label="Mở thanh lệnh nhanh (Ctrl+K)"
          className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-sans transition-colors cursor-pointer"
          title="Mở thanh lệnh nhanh (Ctrl+K)"
        >
          <Search size={13} className="text-zinc-600 dark:text-zinc-400" aria-hidden="true" />
          <span>Lệnh...</span>
          <kbd className="text-[11px] bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded px-1 font-mono text-zinc-600 dark:text-zinc-300">
            ⌘K
          </kbd>
        </button>

        {/* Presentation Mode Toggle */}
        <button
          type="button"
          onClick={onTogglePresentationMode}
          aria-pressed={isPresentationMode}
          aria-label={isPresentationMode ? 'Tắt chế độ trình chiếu hội đồng' : 'Bật chế độ trình chiếu hội đồng'}
          className={clsx(
            'px-2.5 py-1 rounded-md border text-xs font-sans font-medium transition-colors cursor-pointer flex items-center gap-1.5',
            isPresentationMode
              ? 'bg-blue-700 text-white border-blue-700 shadow-xs'
              : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200'
          )}
          title="Chế độ Trình chiếu hội đồng (Phóng to cỡ chữ, thu gọn thanh bên)"
        >
          <Monitor size={13} aria-hidden="true" />
          <span className="hidden md:inline">{isPresentationMode ? 'Đang trình chiếu' : 'Trình chiếu'}</span>
        </button>

        {/* Theme Toggle Button */}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
          title={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
          className="p-1.5 border border-zinc-300 dark:border-zinc-700 rounded-md bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
        >
          {theme === 'dark' ? (
            <Sun size={14} aria-hidden="true" />
          ) : (
            <Moon size={14} aria-hidden="true" />
          )}
        </button>

        {/* Settings gear */}
        <div className="relative">
          <button
            ref={settingsButtonRef}
            type="button"
            onClick={() => setShowConfigPopover((p) => !p)}
            aria-label="Cấu hình tham số thử nghiệm"
            aria-expanded={showConfigPopover}
            className={clsx(
              'p-1.5 border rounded-md transition-colors cursor-pointer text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800',
              showConfigPopover
                ? 'bg-zinc-100 dark:bg-zinc-800 border-zinc-400 dark:border-zinc-600'
                : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900'
            )}
            title="Cấu hình tham số"
          >
            <Settings2 size={14} aria-hidden="true" />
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

        {/* Primary CTA */}
        {campaign.is_running ? (
          <button
            type="button"
            onClick={handleAbort}
            aria-label="Dừng tiến trình thử nghiệm"
            className="px-3 py-1.5 rounded-md text-xs font-medium bg-red-600 hover:bg-red-700 text-white transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs"
          >
            <Square size={11} className="fill-current" aria-hidden="true" />
            <span>Dừng (Abort)</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={handleStart}
            aria-label="Bắt đầu chạy thử nghiệm"
            className="px-3 py-1.5 rounded-md text-xs font-medium bg-zinc-900 hover:bg-zinc-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs"
          >
            <Play size={11} className="fill-current" aria-hidden="true" />
            <span>Bắt đầu</span>
          </button>
        )}
      </div>
    </header>
  );
}
