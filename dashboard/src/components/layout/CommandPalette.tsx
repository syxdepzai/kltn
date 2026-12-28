import { useState, useEffect, useRef } from 'react';
import {
  Search,
  LayoutDashboard,
  TrendingUp,
  Shield,
  History,
  FolderArchive,
  Layers,
  Activity,
  Monitor,
  Play,
  RotateCcw,
  Sparkles,
  Command,
  ArrowRight,
  Database,
  Sun,
  Moon,
} from 'lucide-react';
import clsx from 'clsx';
import { useCampaignStore } from '../../store/campaignStore';
import { useThemeStore } from '../../store/themeStore';
import type { DashboardView } from './Sidebar';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectView: (view: DashboardView) => void;
  onSelectIteration: (iter: number | null) => void;
  isPresentationMode: boolean;
  onTogglePresentationMode: () => void;
  onLaunchCampaign: () => void;
  onSelectArchitectureTab?: (tab: 'workflow' | 'logical' | 'topology') => void;
}

interface CommandItem {
  id: string;
  category: 'Điều hướng' | 'Hành động' | 'Vòng chạy' | 'Kỹ thuật';
  title: string;
  subtitle?: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  shortcut?: string;
  action: () => void;
}

function CommandPaletteDialog({
  onClose,
  onSelectView,
  onSelectIteration,
  isPresentationMode,
  onTogglePresentationMode,
  onLaunchCampaign,
  onSelectArchitectureTab,
}: Omit<CommandPaletteProps, 'isOpen'>) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const campaign = useCampaignStore((s) => s.campaign);
  const scoreHistory = useCampaignStore((s) => s.scoreHistory);
  const resetAll = useCampaignStore((s) => s.resetAll);
  const toggleMockData = useCampaignStore((s) => s.toggleMockData);
  const theme = useThemeStore((s) => s.theme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);

  useEffect(() => {
    const timer = setTimeout(() => inputRef.current?.focus(), 30);
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [onClose]);

  const commands: CommandItem[] = [
    {
      id: 'view-dashboard',
      category: 'Điều hướng',
      title: 'Bảng điều khiển tác chiến (Dashboard)',
      subtitle: 'Tiến trình luồng, 4 slot và telemetry thời gian thực',
      icon: LayoutDashboard,
      shortcut: '1',
      action: () => {
        onSelectView('dashboard');
        onClose();
      },
    },
    {
      id: 'view-score',
      category: 'Điều hướng',
      title: 'Tiến trình điểm số & Ma trận biến thiên cấu hình',
      subtitle: 'Xem biểu đồ hội tụ, điều kiện dừng và ma trận 4-Slot',
      icon: TrendingUp,
      shortcut: '2',
      action: () => {
        onSelectView('score');
        onClose();
      },
    },
    {
      id: 'view-skills',
      category: 'Điều hướng',
      title: 'Danh mục 21 kỹ thuật né tránh EDR',
      subtitle: 'Không gian tìm kiếm kỹ thuật qua 4 slot',
      icon: Shield,
      shortcut: '3',
      action: () => {
        onSelectView('skills');
        onClose();
      },
    },
    {
      id: 'view-history',
      category: 'Điều hướng',
      title: 'Lịch sử phiên chạy (Time-Travel)',
      subtitle: 'Phát lại tiến trình và đối chứng song song các đợt chạy',
      icon: History,
      shortcut: '4',
      action: () => {
        onSelectView('history');
        onClose();
      },
    },
    {
      id: 'view-artifacts',
      category: 'Điều hướng',
      title: 'Tệp thực thi PE64 & Shellcode',
      subtitle: 'Mã nguồn C++ và tệp nhị phân đã biên dịch',
      icon: FolderArchive,
      shortcut: '5',
      action: () => {
        onSelectView('artifacts');
        onClose();
      },
    },
    {
      id: 'view-architecture-workflow',
      category: 'Điều hướng',
      title: 'Kiến trúc: Luồng khép kín 8 bước',
      subtitle: 'Sơ đồ tiến trình đối kháng khép kín từ Step 0 tới Step 7',
      icon: Layers,
      shortcut: '6',
      action: () => {
        onSelectArchitectureTab?.('workflow');
        onSelectView('architecture');
        onClose();
      },
    },
    {
      id: 'view-architecture-logical',
      category: 'Điều hướng',
      title: 'Kiến trúc: Mô hình 5 tầng logic',
      subtitle: 'Tầng Presentation, Orchestration, Engine, Target VM và Target Defense',
      icon: Layers,
      action: () => {
        onSelectArchitectureTab?.('logical');
        onSelectView('architecture');
        onClose();
      },
    },
    {
      id: 'view-architecture-topology',
      category: 'Điều hướng',
      title: 'Kiến trúc: Cấu trúc mạng máy trạm',
      subtitle: 'Topology phân bố 4 node: RunPod AI, Win11 VM, Wazuh, Kali MSF',
      icon: Layers,
      action: () => {
        onSelectArchitectureTab?.('topology');
        onSelectView('architecture');
        onClose();
      },
    },
    {
      id: 'view-health',
      category: 'Điều hướng',
      title: 'Kiểm tra hạ tầng (7/7 Components)',
      subtitle: 'Chẩn đoán kết nối Windows VM, MSVC, Wazuh, Kali, Ollama',
      icon: Activity,
      shortcut: '7',
      action: () => {
        onSelectView('health');
        onClose();
      },
    },
    {
      id: 'action-theme',
      category: 'Hành động',
      title: theme === 'dark' ? 'Chuyển giao diện Sáng (Light Mode)' : 'Chuyển giao diện Tối (SOC Dark Mode)',
      subtitle: theme === 'dark' ? 'Phù hợp trình chiếu trên máy chiếu hội đồng' : 'Giao diện tối giảm mỏi mắt chuẩn Security Operations',
      icon: theme === 'dark' ? Sun : Moon,
      action: () => {
        toggleTheme();
        onClose();
      },
    },
    {
      id: 'action-presentation',
      category: 'Hành động',
      title: isPresentationMode ? 'Tắt Chế độ Trình chiếu' : 'Bật Chế độ Trình chiếu hội đồng (Presentation Mode)',
      subtitle: isPresentationMode ? 'Khôi phục cỡ chữ và thanh bên mặc định' : 'Phóng to chữ, thu gọn thanh bên tối đa góc nhìn',
      icon: Monitor,
      shortcut: 'P',
      action: () => {
        onTogglePresentationMode();
        onClose();
      },
    },
    {
      id: 'action-launch',
      category: 'Hành động',
      title: campaign.is_running ? 'Dừng tiến trình thử nghiệm' : 'Khởi chạy thử nghiệm (Launch Campaign)',
      subtitle: campaign.is_running ? 'Gửi tín hiệu Abort an toàn' : 'Kích hoạt vòng lặp tối ưu hóa né tránh',
      icon: Play,
      action: () => {
        onLaunchCampaign();
        onClose();
      },
    },
    {
      id: 'action-mock',
      category: 'Hành động',
      title: 'Chuyển đổi dữ liệu mô phỏng (Toggle Mock Data)',
      subtitle: 'Bơm dữ liệu mẫu Vòng 3 để demo tức thời',
      icon: Database,
      action: () => {
        toggleMockData();
        onClose();
      },
    },
    {
      id: 'action-reset',
      category: 'Hành động',
      title: 'Đặt lại toàn bộ trạng thái (Reset All)',
      subtitle: 'Xóa cache bộ nhớ tạm và làm mới phiên',
      icon: RotateCcw,
      action: () => {
        resetAll();
        onClose();
      },
    },
    ...scoreHistory.map((rec) => ({
      id: `iter-${rec.iteration}`,
      category: 'Vòng chạy' as const,
      title: `Xem chi tiết Vòng #${rec.iteration} (${rec.scorecard?.total_weighted_score?.toFixed(1) || '0.0'} đ)`,
      subtitle: `Kỹ thuật điều chỉnh: ${rec.selected_tactic} • ${rec.classification_status}`,
      icon: Sparkles,
      action: () => {
        onSelectIteration(rec.iteration);
        onSelectView('dashboard');
        onClose();
      },
    })),
    {
      id: 'tactic-direct-syscall',
      category: 'Kỹ thuật',
      title: 'SLOT_3_02 • Direct Syscall (SysWhispers2)',
      subtitle: 'Gọi syscall trực tiếp kernel boundary, vượt ntdll hook',
      icon: Shield,
      action: () => {
        onSelectView('skills');
        onClose();
      },
    },
    {
      id: 'tactic-early-bird',
      category: 'Kỹ thuật',
      title: 'SLOT_4_04 • Early Bird APC Injection',
      subtitle: 'Xếp hàng shellcode vào APC trước khi tiến trình chạy, né Sysmon 10',
      icon: Shield,
      action: () => {
        onSelectView('skills');
        onClose();
      },
    },
    {
      id: 'tactic-etw-patch',
      category: 'Kỹ thuật',
      title: 'SLOT_2_02 • ETW Tail Patch + AMSI ScanBuffer',
      subtitle: 'Ghi đè lệnh RET vào EtwEventWrite và AmsiScanBuffer trong RAM',
      icon: Shield,
      action: () => {
        onSelectView('skills');
        onClose();
      },
    },
    {
      id: 'tactic-rcdata',
      category: 'Kỹ thuật',
      title: 'SLOT_1_01 • Resource Obfuscation (RCDATA)',
      subtitle: 'Nhúng shellcode mã hóa XOR vào phần tài nguyên PE file',
      icon: Shield,
      action: () => {
        onSelectView('skills');
        onClose();
      },
    },
  ];

  const filtered = query.trim()
    ? commands.filter(
        (c) =>
          c.title.toLowerCase().includes(query.toLowerCase()) ||
          (c.subtitle && c.subtitle.toLowerCase().includes(query.toLowerCase())) ||
          c.category.toLowerCase().includes(query.toLowerCase())
      )
    : commands;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % Math.max(1, filtered.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + Math.max(1, filtered.length)) % Math.max(1, filtered.length));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filtered[selectedIndex]) {
        filtered[selectedIndex].action();
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-20 px-4 select-none animate-in fade-in duration-100 font-sans">
      <div
        className="fixed inset-0 bg-zinc-950/45 dark:bg-black/70 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Thanh lệnh nhanh"
        onKeyDown={handleKeyDown}
        className="relative z-50 w-full max-w-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[75vh]"
      >
        {/* Search Input Bar */}
        <div className="h-12 px-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-3 shrink-0 bg-white dark:bg-[#111114]">
          <Search size={16} className="text-zinc-600 dark:text-zinc-400 shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            aria-label="Tìm kiếm lệnh, kỹ thuật hoặc vòng chạy"
            placeholder="Tìm kiếm tác vụ, kỹ thuật (SLOT...), chế độ trình chiếu hoặc vòng chạy..."
            className="w-full text-xs text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-500 dark:placeholder:text-zinc-400 bg-transparent focus:outline-none font-sans"
          />
          <kbd className="hidden sm:inline-block px-1.5 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 font-mono text-[11px] text-zinc-600 dark:text-zinc-300 shrink-0">
            Esc
          </kbd>
        </div>

        {/* Command Results List */}
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-xs text-zinc-600 dark:text-zinc-400">
              Không tìm thấy lệnh hoặc kỹ thuật nào phù hợp với &quot;{query}&quot;.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              const Icon = item.icon;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => item.action()}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={clsx(
                    'w-full text-left px-3 py-2 rounded-lg flex items-center justify-between text-xs cursor-pointer transition-colors',
                    isSelected
                      ? 'bg-zinc-900 dark:bg-blue-600 text-white'
                      : 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/80'
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon
                      size={15}
                      className={clsx(
                        'shrink-0',
                        isSelected ? 'text-zinc-200 dark:text-blue-100' : 'text-zinc-600 dark:text-zinc-400'
                      )}
                    />
                    <div className="min-w-0">
                      <div className={clsx('font-medium truncate', isSelected ? 'text-white' : 'text-zinc-950 dark:text-zinc-100')}>
                        {item.title}
                      </div>
                      {item.subtitle && (
                        <div
                          className={clsx(
                            'text-xs truncate mt-0.5',
                            isSelected ? 'text-zinc-200 dark:text-blue-100' : 'text-zinc-600 dark:text-zinc-400'
                          )}
                        >
                          {item.subtitle}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 ml-2">
                    <span
                      className={clsx(
                        'text-[11px] font-mono px-1.5 py-0.5 rounded',
                        isSelected
                          ? 'bg-zinc-800 dark:bg-blue-700 text-zinc-100'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                      )}
                    >
                      {item.category}
                    </span>
                    {isSelected && <ArrowRight size={12} className="text-zinc-200" aria-hidden="true" />}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer shortcuts hint */}
        <div className="h-8 px-4 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400 font-mono shrink-0">
          <div className="flex items-center gap-3">
            <span>↑↓ di chuyển</span>
            <span>↵ chọn</span>
            <span>Esc đóng</span>
          </div>
          <div className="flex items-center gap-1">
            <Command size={11} aria-hidden="true" />
            <span>K</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CommandPalette({ isOpen, ...props }: CommandPaletteProps) {
  if (!isOpen) return null;
  return <CommandPaletteDialog {...props} />;
}
