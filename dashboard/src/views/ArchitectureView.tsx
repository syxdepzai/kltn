import { useState, useEffect } from 'react';
import { GitBranch, Layers, Network } from 'lucide-react';
import clsx from 'clsx';
import { VisualWorkflowDiagram } from '../components/architecture/VisualWorkflowDiagram';
import { VisualLogicalDiagram } from '../components/architecture/VisualLogicalDiagram';
import { VisualTopologyDiagram } from '../components/architecture/VisualTopologyDiagram';

export type ArchTab = 'workflow' | 'logical' | 'topology';

interface ArchitectureViewProps {
  initialTab?: ArchTab;
  onTabChange?: (tab: ArchTab) => void;
}

export function ArchitectureView({ initialTab = 'workflow', onTabChange }: ArchitectureViewProps) {
  const [activeTab, setActiveTab] = useState<ArchTab>(initialTab);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  const handleSelectTab = (tab: ArchTab) => {
    setActiveTab(tab);
    onTabChange?.(tab);
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-white overflow-hidden font-sans">
      {/* 1. Tab Switcher Header (48px, border-b) */}
      <div className="h-12 px-4 border-b border-zinc-200 bg-white flex items-center justify-between shrink-0">
        <div className="flex items-center gap-1 bg-zinc-100 p-0.5 rounded-md text-xs">
          <button
            type="button"
            onClick={() => handleSelectTab('workflow')}
            className={clsx(
              'flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium transition-colors cursor-pointer',
              activeTab === 'workflow'
                ? 'bg-white text-zinc-900 shadow-none'
                : 'text-zinc-600 hover:text-zinc-900'
            )}
          >
            <GitBranch size={13} className={activeTab === 'workflow' ? 'text-zinc-900' : 'text-zinc-400'} />
            <span>Luồng khép kín 8 bước</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectTab('logical')}
            className={clsx(
              'flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium transition-colors cursor-pointer',
              activeTab === 'logical'
                ? 'bg-white text-zinc-900 shadow-none'
                : 'text-zinc-600 hover:text-zinc-900'
            )}
          >
            <Layers size={13} className={activeTab === 'logical' ? 'text-zinc-900' : 'text-zinc-400'} />
            <span>Mô hình 5 tầng logic</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectTab('topology')}
            className={clsx(
              'flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium transition-colors cursor-pointer',
              activeTab === 'topology'
                ? 'bg-white text-zinc-900 shadow-none'
                : 'text-zinc-600 hover:text-zinc-900'
            )}
          >
            <Network size={13} className={activeTab === 'topology' ? 'text-zinc-900' : 'text-zinc-400'} />
            <span>Cấu trúc mạng máy trạm</span>
          </button>
        </div>

        <div className="text-xs font-mono text-zinc-400 hidden sm:block">
          Môi trường kiểm nghiệm: <span className="text-zinc-700 font-medium">Windows 11 Target VM</span>
        </div>
      </div>

      {/* 2. Diagram Canvas */}
      <div className="flex-1 overflow-y-auto p-4 bg-white">
        <div className="border border-zinc-200 rounded-md p-4 bg-white">
          {activeTab === 'workflow' && <VisualWorkflowDiagram />}
          {activeTab === 'logical' && <VisualLogicalDiagram />}
          {activeTab === 'topology' && <VisualTopologyDiagram />}
        </div>
      </div>
    </div>
  );
}
