import React, { useState } from 'react';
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
  isRunning = false,
  currentIteration = 0,
  bestScore = 0,
  targetScore: _targetScore = 80,
  isConnected = false,
  onReturnLanding,
  isPresentationMode = false,
}: SidebarProps) {
  const [collapsed, setCollapsed] = useState(false);
  const effectiveCollapsed = isPresentationMode ? true : collapsed;
  const campaign = useCampaignStore((s) => s.campaign);
  const envInfo = useCampaignStore((s) => s.envInfo);
  const systemHealth = useCampaignStore((s) => s.systemHealth);
  const sessionsList = useCampaignStore((s) => s.sessionsList);
  const isMockActive = useCampaignStore((s) => s.isMockActive);
  const toggleMockData = useCampaignStore((s) => s.toggleMockData);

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

  return (
    <aside
      className={clsx(
        'bg-[#F8F9FA] text-zinc-700 border-r border-zinc-200 flex flex-col justify-between shrink-0 select-none z-20 transition-all duration-150',
        effectiveCollapsed ? 'w-14' : 'w-[232px]'
      )}
    >
      {/* 1. Header: Brand (48px) */}
      <div className="h-12 border-b border-zinc-200 px-3.5 flex items-center justify-between shrink-0">
        {!effectiveCollapsed ? (
          <button
            type="button"
            onClick={onReturnLanding}
            className="flex items-center gap-2 min-w-0 text-left hover:opacity-80 transition-opacity cursor-pointer group"
            title="Quay lại Trang giới thiệu"
          >
            <span className="font-semibold text-sm text-zinc-900 tracking-tight group-hover:text-blue-600 transition-colors">
              AI-WATF
            </span>
            <span
              className={clsx(
                'w-1.5 h-1.5 rounded-full shrink-0',
                isConnected ? 'bg-emerald-500' : 'bg-zinc-400'
              )}
              title={isConnected ? 'Đã kết nối backend' : 'Backend ngoại tuyến'}
            />
          </button>
        ) : (
          <button
            type="button"
            onClick={onReturnLanding}
            className="mx-auto p-1 hover:bg-zinc-200/60 rounded cursor-pointer"
            title="Quay lại Trang giới thiệu"
          >
            <span
              className={clsx(
                'w-2 h-2 rounded-full block',
                isConnected ? 'bg-emerald-500' : 'bg-zinc-400'
              )}
            />
          </button>
        )}

        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="p-1 text-zinc-400 hover:text-zinc-700 hover:bg-zinc-200/60 rounded transition-colors cursor-pointer"
          title={effectiveCollapsed ? 'Mở rộng (Ctrl+B)' : 'Thu gọn (Ctrl+B)'}
        >
          {effectiveCollapsed ? <PanelLeft size={15} /> : <PanelLeftClose size={15} />}
        </button>
      </div>

      {/* 2. Navigation items */}
      <div className="flex-1 overflow-y-auto p-2 space-y-4">
        {navSections.map((section, sIdx) => (
          <div key={sIdx} className="space-y-0.5">
            {!effectiveCollapsed && (
              <div className="px-2.5 pb-1 text-[11px] font-medium uppercase tracking-wider text-zinc-400">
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
                    onClick={() => onSelectView(item.id)}
                    className={clsx(
                      'w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-left transition-colors cursor-pointer text-[13px]',
                      isActive
                        ? 'bg-zinc-200/70 text-zinc-950 font-medium'
                        : 'text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100'
                    )}
                    title={effectiveCollapsed ? item.label : undefined}
                  >
                    <Icon size={16} className={clsx('shrink-0', isActive ? 'text-zinc-900' : 'text-zinc-500')} />

                    {!effectiveCollapsed && (
                      <div className="flex-1 min-w-0 flex items-center justify-between gap-1">
                        <span className="truncate">{item.label}</span>
                        {item.badge && (
                          <span className="text-xs font-mono text-zinc-400 tabular-nums shrink-0">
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
      </div>

      {/* 3. Footer: Target VM & Quiet Mock Scenario toggle */}
      <div className="p-3 border-t border-zinc-200 bg-[#F4F4F5]/60 text-xs font-sans space-y-1.5">
        {!effectiveCollapsed ? (
          <>
            <div className="space-y-0.5 text-[11px] font-mono text-zinc-500">
              <div className="flex items-center gap-1.5 text-zinc-700 font-medium font-sans">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <span>Môi trường mục tiêu</span>
              </div>
              <div className="truncate text-zinc-600">IP: {envInfo?.target_ip || '192.168.152.137'}</div>
              <div className="truncate text-zinc-500">
                Chế độ: {campaign.algorithm === 'ucb_only' ? 'UCB1 Only' : 'R1 + UCB'}
              </div>
            </div>

            <button
              type="button"
              onClick={toggleMockData}
              className="text-[11px] text-zinc-400 hover:text-zinc-700 transition-colors cursor-pointer flex items-center gap-1.5 pt-1 border-t border-zinc-200/60 w-full"
            >
              {isMockActive ? (
                <>
                  <RotateCcw size={11} />
                  <span>Dữ liệu thực tế</span>
                </>
              ) : (
                <>
                  <Database size={11} />
                  <span>Nạp dữ liệu mẫu</span>
                </>
              )}
            </button>
          </>
        ) : (
          <div className="flex flex-col items-center gap-2 py-0.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" title="Môi trường sẵn sàng" />
            <button
              type="button"
              onClick={toggleMockData}
              className="text-zinc-400 hover:text-zinc-700 p-0.5"
              title="Dữ liệu mẫu"
            >
              <Database size={13} />
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
