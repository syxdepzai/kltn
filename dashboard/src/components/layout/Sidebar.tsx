import React, { useEffect } from 'react';
import {
  LayoutDashboard,
  TrendingUp,
  Shield,
  History,
  FolderArchive,
  Layers,
  Activity,
  PanelLeftClose,
  PanelLeft,
  Database,
  RotateCcw,
  X,
} from 'lucide-react';
import clsx from 'clsx';
import { useCampaignStore } from '../../store/campaignStore';
import allTacticsData from '../../data_tactics.json';

export type DashboardView =
  | 'dashboard'
  | 'score'
  | 'skills'
  | 'history'
  | 'artifacts'
  | 'architecture'
  | 'health';

interface SidebarProps {
  activeView: DashboardView;
  onSelectView: (view: DashboardView) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  isRunning?: boolean;
  currentIteration?: number;
  bestScore?: number;
  targetScore?: number;
  isConnected?: boolean;
  onReturnLanding?: () => void;
  isPresentationMode?: boolean;
}

interface NavItem {
  id: DashboardView;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  badge?: string;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

export function Sidebar({
  activeView,
  onSelectView,
  collapsed,
  onToggleCollapse,
  mobileOpen = false,
  onCloseMobile,
  isRunning = false,
  currentIteration = 0,
  bestScore = 0,
  targetScore: _targetScore = 80,
  isConnected = false,
  onReturnLanding,
  isPresentationMode = false,
}: SidebarProps) {
  const effectiveCollapsed = mobileOpen ? false : isPresentationMode ? true : collapsed;
  const campaign = useCampaignStore((s) => s.campaign);
  const envInfo = useCampaignStore((s) => s.envInfo);
  const systemHealth = useCampaignStore((s) => s.systemHealth);
  const sessionsList = useCampaignStore((s) => s.sessionsList);
  const isMockActive = useCampaignStore((s) => s.isMockActive);
  const toggleMockData = useCampaignStore((s) => s.toggleMockData);

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseMobile?.();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [mobileOpen, onCloseMobile]);

  const navSections: NavSection[] = [
    {
      title: 'Thử nghiệm',
      items: [
        {
          id: 'dashboard',
          label: 'Bảng điều khiển',
          icon: LayoutDashboard,
          badge: isRunning ? 'Đang chạy' : currentIteration > 0 ? `#${currentIteration}` : undefined,
        },
        {
          id: 'score',
          label: 'Tiến trình điểm',
          icon: TrendingUp,
          badge: bestScore > 0 ? `${bestScore.toFixed(0)}đ` : undefined,
        },
      ],
    },
    {
      title: 'Dữ liệu',
      items: [
        {
          id: 'skills',
          label: 'Danh mục',
          icon: Shield,
          badge: String(Array.isArray(allTacticsData?.tactics) ? allTacticsData.tactics.length : 21),
        },
        {
          id: 'history',
          label: 'Lịch sử',
          icon: History,
          badge: sessionsList.length > 0 ? `${sessionsList.length}` : undefined,
        },
      ],
    },
    {
      title: 'Hệ thống',
      items: [
        {
          id: 'artifacts',
          label: 'Tệp thực thi',
          icon: FolderArchive,
        },
        {
          id: 'architecture',
          label: 'Kiến trúc',
          icon: Layers,
        },
        {
          id: 'health',
          label: 'Hạ tầng',
          icon: Activity,
          badge: systemHealth?.overall_status === 'healthy' ? '7/7' : undefined,
        },
      ],
    },
  ];

  const handleSelectNav = (view: DashboardView) => {
    onSelectView(view);
    onCloseMobile?.();
  };

  return (
    <>
      {/* Mobile Backdrop (< md) */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-zinc-950/50 dark:bg-black/70 backdrop-blur-xs md:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Điều hướng chính"
        className={clsx(
          'bg-[#F8F9FA] dark:bg-[#0C0C0F] text-zinc-700 dark:text-zinc-300 border-r border-zinc-200 dark:border-zinc-800 flex-col justify-between shrink-0 select-none transition-all duration-150',
          mobileOpen
            ? 'fixed inset-y-0 left-0 z-50 flex w-[256px] shadow-2xl md:static md:z-20 md:shadow-none'
            : 'hidden md:flex md:z-20',
          !mobileOpen && (effectiveCollapsed ? 'md:w-14' : 'md:w-[232px]')
        )}
      >
        {/* 1. Header: Brand (48px) */}
        <div className="h-12 border-b border-zinc-200 dark:border-zinc-800 px-3.5 flex items-center justify-between shrink-0">
          {!effectiveCollapsed ? (
            <button
              type="button"
              onClick={() => {
                onCloseMobile?.();
                onReturnLanding?.();
              }}
              aria-label="Quay lại Trang giới thiệu AI-WATF"
              className="flex items-center gap-2 min-w-0 text-left hover:opacity-85 transition-opacity cursor-pointer group rounded px-1 py-0.5"
              title="Quay lại Trang giới thiệu"
            >
              <span className="font-semibold text-sm text-zinc-950 dark:text-zinc-50 tracking-tight group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors">
                AI-WATF
              </span>
              <span
                className={clsx(
                  'w-2 h-2 rounded-full shrink-0',
                  isConnected ? 'bg-emerald-600 dark:bg-emerald-400' : 'bg-zinc-500 dark:bg-zinc-500'
                )}
                title={isConnected ? 'Đã kết nối backend' : 'Backend ngoại tuyến'}
                aria-hidden="true"
              />
            </button>
          ) : (
            <button
              type="button"
              onClick={onReturnLanding}
              aria-label="Quay lại Trang giới thiệu AI-WATF"
              className="mx-auto p-1.5 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 rounded cursor-pointer"
              title="Quay lại Trang giới thiệu"
            >
              <span
                className={clsx(
                  'w-2 h-2 rounded-full block',
                  isConnected ? 'bg-emerald-600 dark:bg-emerald-400' : 'bg-zinc-500 dark:bg-zinc-500'
                )}
                aria-hidden="true"
              />
            </button>
          )}

          {/* Mobile close button */}
          {mobileOpen && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Đóng thanh điều hướng"
              className="md:hidden p-1.5 text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 rounded transition-colors cursor-pointer"
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}

          {/* Desktop collapse toggle */}
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={effectiveCollapsed ? 'Mở rộng thanh bên (Ctrl+B)' : 'Thu gọn thanh bên (Ctrl+B)'}
            aria-expanded={!effectiveCollapsed}
            className="hidden md:inline-flex p-1.5 text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 rounded transition-colors cursor-pointer"
            title={effectiveCollapsed ? 'Mở rộng (Ctrl+B)' : 'Thu gọn (Ctrl+B)'}
          >
            {effectiveCollapsed ? (
              <PanelLeft size={15} aria-hidden="true" />
            ) : (
              <PanelLeftClose size={15} aria-hidden="true" />
            )}
          </button>
        </div>

        {/* 2. Navigation items */}
        <nav className="flex-1 overflow-y-auto p-2 space-y-4" aria-label="Danh mục màn hình">
          {navSections.map((section, sIdx) => (
            <div key={sIdx} className="space-y-1">
              {!effectiveCollapsed && (
                <div className="px-2.5 pb-0.5 text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                  {section.title}
                </div>
              )}

              <div className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeView === item.id;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectNav(item.id)}
                      aria-label={item.label}
                      aria-current={isActive ? 'page' : undefined}
                      className={clsx(
                        'relative w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-left transition-colors cursor-pointer text-[0.8125rem]',
                        isActive
                          ? 'bg-zinc-200/80 dark:bg-zinc-800/90 text-zinc-950 dark:text-zinc-50 font-medium'
                          : 'text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-zinc-50 hover:bg-zinc-200/45 dark:hover:bg-zinc-800/50'
                      )}
                      title={effectiveCollapsed ? item.label : undefined}
                    >
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-r bg-blue-600 dark:bg-blue-400"
                        />
                      )}

                      <Icon
                        size={16}
                        className={clsx(
                          'shrink-0',
                          isActive
                            ? 'text-blue-700 dark:text-blue-400'
                            : 'text-zinc-600 dark:text-zinc-400'
                        )}
                      />

                      {!effectiveCollapsed && (
                        <div className="flex-1 min-w-0 flex items-center justify-between gap-1.5">
                          <span className="truncate">{item.label}</span>
                          {item.badge && (
                            <span
                              className={clsx(
                                'text-xs font-mono tabular-nums shrink-0',
                                isActive
                                  ? 'text-zinc-800 dark:text-zinc-200 font-medium'
                                  : 'text-zinc-600 dark:text-zinc-400'
                              )}
                            >
                              {item.badge}
                            </span>
                          )}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* 3. Footer: Target VM & Quiet Mock Scenario toggle */}
        <div className="p-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-100/75 dark:bg-zinc-900/70 text-xs font-sans space-y-2">
          {!effectiveCollapsed ? (
            <>
              <div className="space-y-0.5 text-xs font-mono text-zinc-600 dark:text-zinc-400">
                <div className="flex items-center gap-1.5 text-zinc-800 dark:text-zinc-200 font-semibold font-sans">
                  <span className="w-2 h-2 rounded-full bg-emerald-600 dark:bg-emerald-400" aria-hidden="true" />
                  <span>Môi trường mục tiêu</span>
                </div>
                <div className="truncate text-zinc-700 dark:text-zinc-300">
                  IP: {envInfo?.target_ip || '192.168.152.137'}
                </div>
                <div className="truncate text-zinc-600 dark:text-zinc-400">
                  Chế độ: {campaign.algorithm === 'ucb_only' ? 'UCB1 Only' : 'R1 + UCB'}
                </div>
              </div>

              <button
                type="button"
                onClick={toggleMockData}
                aria-label={isMockActive ? 'Chuyển về dữ liệu thực tế' : 'Nạp dữ liệu mẫu'}
                className="text-xs text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white transition-colors cursor-pointer flex items-center gap-1.5 pt-1.5 border-t border-zinc-200/80 dark:border-zinc-800 w-full font-medium"
              >
                {isMockActive ? (
                  <>
                    <RotateCcw size={12} aria-hidden="true" />
                    <span>Dữ liệu thực tế</span>
                  </>
                ) : (
                  <>
                    <Database size={12} aria-hidden="true" />
                    <span>Nạp dữ liệu mẫu</span>
                  </>
                )}
              </button>
            </>
          ) : (
            <div className="flex flex-col items-center gap-2 py-0.5">
              <span
                className="w-2 h-2 rounded-full bg-emerald-600 dark:bg-emerald-400"
                title="Môi trường sẵn sàng"
                aria-hidden="true"
              />
              <button
                type="button"
                onClick={toggleMockData}
                aria-label={isMockActive ? 'Chuyển về dữ liệu thực tế' : 'Nạp dữ liệu mẫu'}
                className="text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white p-1 rounded hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                title={isMockActive ? 'Dữ liệu thực tế' : 'Nạp dữ liệu mẫu'}
              >
                <Database size={14} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
