import { useState } from 'react';
import { GitBranch, Layers, Network } from 'lucide-react';
import clsx from 'clsx';
import { VisualWorkflowDiagram } from '../components/architecture/VisualWorkflowDiagram';
import { VisualLogicalDiagram } from '../components/architecture/VisualLogicalDiagram';
import { VisualTopologyDiagram } from '../components/architecture/VisualTopologyDiagram';
import { useReportModeStore } from '../store/reportModeStore';

export type ArchTab = 'workflow' | 'logical' | 'topology';

interface ArchitectureViewProps {
  initialTab?: ArchTab;
  onTabChange?: (tab: ArchTab) => void;
}

export function ArchitectureView({ initialTab = 'workflow', onTabChange }: ArchitectureViewProps) {
  const isA4Mode = useReportModeStore((s) => s.isA4Mode);
  const [internalTab, setInternalTab] = useState<ArchTab>(initialTab);
  const activeTab = onTabChange ? initialTab : internalTab;

  const handleSelectTab = (tab: ArchTab) => {
    if (!onTabChange) {
      setInternalTab(tab);
    }
    onTabChange?.(tab);
  };

  return (
    <div className={clsx('flex-1 flex flex-col bg-[#FAFAFA] dark:bg-[#09090B] font-sans', isA4Mode ? 'h-auto overflow-visible' : 'h-full overflow-hidden')}>
      {/* 1. Tab Switcher Header */}
      <div className="min-h-12 py-2 px-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div
          role="tablist"
          aria-label="Chế độ xem sơ đồ kiến trúc"
          className="flex flex-wrap items-center gap-1 bg-zinc-100 dark:bg-zinc-900 p-0.5 rounded-md border border-zinc-200/80 dark:border-zinc-800 text-xs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'workflow'}
            onClick={() => handleSelectTab('workflow')}
            className={clsx(
              'flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium transition-colors cursor-pointer',
              activeTab === 'workflow'
                ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-2xs font-semibold'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
            )}
          >
            <GitBranch
              size={13}
              className={activeTab === 'workflow' ? 'text-blue-700 dark:text-blue-400' : 'text-zinc-600 dark:text-zinc-400'}
              aria-hidden="true"
            />
            <span>Luồng khép kín 8 bước</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'logical'}
            onClick={() => handleSelectTab('logical')}
            className={clsx(
              'flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium transition-colors cursor-pointer',
              activeTab === 'logical'
                ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-2xs font-semibold'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
            )}
          >
            <Layers
              size={13}
              className={activeTab === 'logical' ? 'text-blue-700 dark:text-blue-400' : 'text-zinc-600 dark:text-zinc-400'}
              aria-hidden="true"
            />
            <span>Mô hình 5 tầng logic</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'topology'}
            onClick={() => handleSelectTab('topology')}
            className={clsx(
              'flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium transition-colors cursor-pointer',
              activeTab === 'topology'
                ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-2xs font-semibold'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
            )}
          >
            <Network
              size={13}
              className={activeTab === 'topology' ? 'text-blue-700 dark:text-blue-400' : 'text-zinc-600 dark:text-zinc-400'}
              aria-hidden="true"
            />
            <span>Cấu trúc mạng máy trạm</span>
          </button>
        </div>

        <div className="text-xs font-mono text-zinc-600 dark:text-zinc-400 hidden sm:block">
          Môi trường kiểm nghiệm: <span className="text-zinc-900 dark:text-zinc-100 font-medium">Windows 11 Target VM</span>
        </div>
      </div>

      {/* 2. Diagram Canvas */}
      <div className={clsx('flex-1 p-4 bg-[#FAFAFA] dark:bg-[#09090B]', isA4Mode ? 'overflow-visible' : 'overflow-y-auto')}>
        <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg p-4 bg-white dark:bg-[#111114]">
          {activeTab === 'workflow' && <VisualWorkflowDiagram />}
          {activeTab === 'logical' && <VisualLogicalDiagram />}
          {activeTab === 'topology' && <VisualTopologyDiagram />}
        </div>
      </div>
    </div>
  );
}
