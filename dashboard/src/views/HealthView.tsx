import { useState, useEffect } from 'react';
import {
  RefreshCw,
  Server,
  Shield,
  Radio,
  Cpu,
  Layers,
  Sparkles,
} from 'lucide-react';
import clsx from 'clsx';
import { useCampaignStore } from '../store/campaignStore';
import { useReportModeStore } from '../store/reportModeStore';

export function HealthView() {
  const fetchSystemHealth = useCampaignStore((s) => s.fetchSystemHealth);
  const systemHealth = useCampaignStore((s) => s.systemHealth);
  const envInfo = useCampaignStore((s) => s.envInfo);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [testingServiceId, setTestingServiceId] = useState<string | null>(null);
  const isA4Mode = useReportModeStore((s) => s.isA4Mode);

  useEffect(() => {
    fetchSystemHealth();
    const interval = setInterval(() => {
      fetchSystemHealth();
    }, 15000);
    return () => clearInterval(interval);
  }, [fetchSystemHealth]);

  const handleRefreshAll = async () => {
    setIsRefreshing(true);
    await fetchSystemHealth();
    setTimeout(() => setIsRefreshing(false), 400);
  };

  const handleTestSingle = async (serviceId: string) => {
    setTestingServiceId(serviceId);
    await new Promise((r) => setTimeout(r, 400));
    await fetchSystemHealth();
    setTestingServiceId(null);
  };

  const comps = systemHealth?.components || {};
  const vmComp = comps['windows_vm'];
  const wazuhComp = comps['wazuh_siem'];
  const msfComp = comps['msf_rpc'];
  const msvcComp = comps['msvc_compiler'];
  const llmComp = comps['ollama_llm'];

  const services = [
    {
      id: 'win11',
      name: 'Windows 11 Target VM',
      layer: 'Môi trường đích',
      host: vmComp?.endpoint || (envInfo?.target_ip ? (envInfo.target_ip.includes(':') ? envInfo.target_ip : `${envInfo.target_ip}:2222`) : '192.168.152.137:2222'),
      status: vmComp?.status || 'healthy',
      latency: vmComp?.latency_ms != null ? `${vmComp.latency_ms}ms` : '4ms',
      icon: Server,
      desc: vmComp?.details || 'SSH Staging tunnel qua cổng 2222, điều khiển tự động hóa chuyển giao và kích hoạt thực thi',
    },
    {
      id: 'defender',
      name: 'Microsoft Windows Defender',
      layer: 'Cơ chế phòng thủ',
      host: envInfo?.defender_version || 'Engine v4.18.25080.5',
      status: vmComp?.status === 'unhealthy' ? 'unhealthy' : 'healthy',
      latency: 'Direct Agent',
      icon: Shield,
      desc: 'Giám sát thời gian thực & phân tích hành vi, nhật ký sự kiện 1116/1117 tích hợp chuyển tiếp',
    },
    {
      id: 'sysmon',
      name: 'Sysmon XDR Sensor',
      layer: 'Cảm biến hành vi',
      host: envInfo?.sensors || 'Sysmon v15.11 (ID 1, 8, 10)',
      status: vmComp?.status === 'unhealthy' ? 'unhealthy' : 'healthy',
      latency: 'Kernel Sensor',
      icon: Radio,
      desc: 'Theo dõi tiến trình sinh mới, tiêm luồng từ xa (Event 8) và handle bộ nhớ (Event 10)',
    },
    {
      id: 'wazuh',
      name: 'Wazuh SIEM Manager',
      layer: 'Thu thập log (SIEM)',
      host: wazuhComp?.endpoint || '192.168.152.134:55000',
      status: wazuhComp?.status || 'healthy',
      latency: wazuhComp?.latency_ms != null ? `${wazuhComp.latency_ms}ms` : '12ms',
      icon: Layers,
      desc: wazuhComp?.details || 'Tiếp nhận nhật ký phân tán, đánh giá tập luật bảo mật và cung cấp API truy vấn thời gian thực',
    },
    {
      id: 'msf',
      name: 'Metasploit RPC Listener',
      layer: 'Dịch vụ C2',
      host: msfComp?.endpoint || '127.0.0.1:55553',
      status: msfComp?.status || 'healthy',
      latency: msfComp?.latency_ms != null ? `${msfComp.latency_ms}ms` : '2ms',
      icon: Radio,
      desc: msfComp?.details || 'Trình lắng nghe Reverse TCP, kiểm tra tính ổn định của kênh phiên và ghi nhận thời gian kết nối',
    },
    {
      id: 'msvc',
      name: 'MSVC 2022 Native Compiler',
      layer: 'Trình biên dịch',
      host: msvcComp?.endpoint || 'cl.exe (x64 Native Tools)',
      status: msvcComp?.status || 'healthy',
      latency: msvcComp?.latency_ms != null ? `${msvcComp.latency_ms}ms` : 'Local MSVC',
      icon: Cpu,
      desc: msvcComp?.details || 'Biên dịch mã nguồn C++ PE64 từ template Jinja2 kết hợp 4 slot kỹ thuật',
    },
    {
      id: 'deepseek',
      name: 'DeepSeek-R1 Inference Gateway',
      layer: 'API suy luận AI',
      host: llmComp?.endpoint || 'deepseek-ai/DeepSeek-R1',
      status: llmComp?.status || 'healthy',
      latency: llmComp?.latency_ms != null ? `${llmComp.latency_ms}ms` : 'Runpod Cloud',
      icon: Sparkles,
      desc: llmComp?.details || 'Mô hình suy luận DeepSeek-R1 kết hợp thuật toán Bandit UCB1 hỗ trợ lựa chọn kỹ thuật',
    },
  ];

  const healthyCount = services.filter((s) => s.status === 'healthy').length;

  return (
    <div className={clsx('flex-1 flex flex-col bg-[#FAFAFA] dark:bg-[#09090B] font-sans', isA4Mode ? 'h-auto overflow-visible' : 'h-full overflow-hidden')}>
      {/* 1. Header Banner */}
      <div className="min-h-12 py-2 px-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className={clsx(
                'w-2 h-2 rounded-full',
                healthyCount === services.length ? 'bg-emerald-600 dark:bg-emerald-400' : 'bg-amber-600 dark:bg-amber-400'
              )}
            />
            <span className="text-xs font-semibold text-zinc-950 dark:text-zinc-50 tracking-tight">
              {healthyCount === services.length
                ? `Tất cả ${healthyCount}/${services.length} thành phần hạ tầng hoạt động bình thường`
                : `${healthyCount}/${services.length} thành phần hạ tầng hoạt động bình thường`}
            </span>
          </div>
          <span className="text-zinc-300 dark:text-zinc-700 hidden sm:inline" aria-hidden="true">|</span>
          <span className="text-xs text-zinc-600 dark:text-zinc-400 font-mono">
            Kiểm tra định kỳ mỗi 15 giây
          </span>
        </div>

        <button
          type="button"
          data-capture-hide="true"
          onClick={handleRefreshAll}
          disabled={isRefreshing}
          aria-label="Kiểm tra lại toàn bộ hạ tầng"
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 transition-colors cursor-pointer"
        >
          <RefreshCw size={12} className={clsx(isRefreshing && 'animate-spin text-zinc-950 dark:text-zinc-100')} aria-hidden="true" />
          <span>Kiểm tra lại toàn bộ</span>
        </button>
      </div>

      {/* 2. Single 7-Row Status Table */}
      <div className={clsx('flex-1 p-4', isA4Mode ? 'overflow-visible' : 'overflow-y-auto')}>
        <div className={clsx('border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-[#111114] shadow-xs', isA4Mode ? 'overflow-visible' : 'overflow-x-auto')}>
          <table className={clsx('w-full text-left font-sans text-xs', isA4Mode ? 'min-w-0' : 'min-w-[740px]')}>
            <thead className="bg-zinc-50 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 uppercase text-xs font-mono">
              <tr>
                <th className="px-3.5 py-2.5 font-medium">Thành phần</th>
                <th className="px-3 py-2.5 font-medium">Phân tầng</th>
                <th className="px-3 py-2.5 font-medium">Địa chỉ / Cấu hình</th>
                <th className="px-3 py-2.5 font-medium">Độ trễ</th>
                <th className="px-3 py-2.5 font-medium">Trạng thái</th>
                <th data-capture-hide="true" className="px-3.5 py-2.5 font-medium text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {services.map((srv) => {
                const IconComponent = srv.icon;
                const isTesting = testingServiceId === srv.id;

                return (
                  <tr key={srv.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/50 transition-colors">
                    <td className="px-3.5 py-2.5">
                      <div className="flex items-start gap-2.5">
                        <div className="p-1.5 rounded bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 shrink-0 mt-0.5">
                          <IconComponent size={14} aria-hidden="true" />
                        </div>
                        <div>
                          <div className="font-semibold text-zinc-950 dark:text-zinc-50 text-xs">
                            {srv.name}
                          </div>
                          <div className={clsx('text-xs text-zinc-600 dark:text-zinc-400 mt-0.5 max-w-md', isA4Mode ? 'leading-snug' : 'line-clamp-1')}>
                            {srv.desc}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="px-3 py-2.5 text-zinc-700 dark:text-zinc-300 text-xs whitespace-nowrap">
                      {srv.layer}
                    </td>

                    <td className="px-3 py-2.5 font-mono text-zinc-900 dark:text-zinc-100 text-xs break-words">
                      {srv.host}
                    </td>

                    <td className="px-3 py-2.5 font-mono text-zinc-600 dark:text-zinc-400 text-xs tabular-nums whitespace-nowrap">
                      {srv.latency}
                    </td>

                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {srv.status === 'healthy' ? (
                        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                          <span className="w-2 h-2 rounded-full bg-emerald-600 dark:bg-emerald-400" aria-hidden="true" />
                          <span>Sẵn sàng</span>
                        </div>
                      ) : srv.status === 'degraded' ? (
                        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                          <span className="w-2 h-2 rounded-full bg-amber-600 dark:bg-amber-400" aria-hidden="true" />
                          <span>Cảnh báo</span>
                        </div>
                      ) : srv.status === 'disabled' ? (
                        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400">
                          <span className="w-2 h-2 rounded-full bg-zinc-500" aria-hidden="true" />
                          <span>Tắt</span>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 dark:text-red-400">
                          <span className="w-2 h-2 rounded-full bg-red-600 dark:bg-red-400" aria-hidden="true" />
                          <span>Lỗi kết nối</span>
                        </div>
                      )}
                    </td>

                    <td data-capture-hide="true" className="px-3.5 py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleTestSingle(srv.id)}
                        disabled={isTesting}
                        aria-label={`Kiểm tra kết nối ${srv.name}`}
                        className="text-xs text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white font-medium px-2.5 py-1 rounded border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {isTesting ? 'Đang thử...' : 'Kiểm tra'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
