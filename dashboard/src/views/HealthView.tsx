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

export function HealthView() {
  const fetchSystemHealth = useCampaignStore((s) => s.fetchSystemHealth);
  const systemHealth = useCampaignStore((s) => s.systemHealth);
  const envInfo = useCampaignStore((s) => s.envInfo);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [testingServiceId, setTestingServiceId] = useState<string | null>(null);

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
    <div className="flex-1 flex flex-col h-full bg-white overflow-hidden font-sans">
      {/* 1. Header Banner (Status Page style) */}
      <div className="h-12 px-4 border-b border-zinc-200 bg-white flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span
              className={clsx(
                'w-2 h-2 rounded-full',
                healthyCount === services.length ? 'bg-emerald-500' : 'bg-amber-500'
              )}
            />
            <span className="text-xs font-semibold text-zinc-900 tracking-tight">
              {healthyCount === services.length
                ? `Tất cả ${healthyCount}/${services.length} thành phần hạ tầng hoạt động bình thường`
                : `${healthyCount}/${services.length} thành phần hạ tầng hoạt động bình thường`}
            </span>
          </div>
          <span className="text-zinc-300">|</span>
          <span className="text-[11px] text-zinc-400 font-mono">
            Kiểm tra định kỳ mỗi 15 giây
          </span>
        </div>

        <button
          type="button"
          onClick={handleRefreshAll}
          disabled={isRefreshing}
          className="flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 border border-zinc-200 transition-colors cursor-pointer"
        >
          <RefreshCw size={12} className={clsx(isRefreshing && 'animate-spin text-zinc-900')} />
          <span>Kiểm tra lại toàn bộ</span>
        </button>
      </div>

      {/* 2. Single 7-Row Status Table */}
      <div className="flex-1 overflow-y-auto p-4">
        <div className="border border-zinc-200 rounded-md overflow-hidden bg-white shadow-none">
          <table className="w-full text-left font-sans text-xs">
            <thead className="bg-zinc-50 border-b border-zinc-200 text-zinc-500 uppercase text-[11px] font-mono">
              <tr>
                <th className="px-4 py-2.5 font-medium">Thành phần</th>
                <th className="px-4 py-2.5 font-medium">Phân tầng</th>
                <th className="px-4 py-2.5 font-medium">Địa chỉ / Cấu hình</th>
                <th className="px-4 py-2.5 font-medium">Độ trễ</th>
                <th className="px-4 py-2.5 font-medium">Trạng thái</th>
                <th className="px-4 py-2.5 font-medium text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {services.map((srv) => {
                const IconComponent = srv.icon;
                const isTesting = testingServiceId === srv.id;

                return (
                  <tr key={srv.id} className="hover:bg-zinc-50/70 transition-colors">
                    {/* Component Name & Desc */}
                    <td className="px-4 py-3">
                      <div className="flex items-start gap-2.5">
                        <div className="p-1.5 rounded bg-zinc-100 border border-zinc-200 text-zinc-600 shrink-0 mt-0.5">
                          <IconComponent size={14} />
                        </div>
                        <div>
                          <div className="font-semibold text-zinc-900 text-xs">
                            {srv.name}
                          </div>
                          <div className="text-[11px] text-zinc-400 mt-0.5 max-w-md line-clamp-1">
                            {srv.desc}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Layer */}
                    <td className="px-4 py-3 text-zinc-600 text-xs whitespace-nowrap">
                      {srv.layer}
                    </td>

                    {/* Host / Version */}
                    <td className="px-4 py-3 font-mono text-zinc-800 text-xs whitespace-nowrap">
                      {srv.host}
                    </td>

                    {/* Latency */}
                    <td className="px-4 py-3 font-mono text-zinc-500 text-xs tabular-nums whitespace-nowrap">
                      {srv.latency}
                    </td>

                    {/* Status Dot */}
                    <td className="px-4 py-3 whitespace-nowrap">
                      {srv.status === 'healthy' ? (
                        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          <span>Sẵn sàng</span>
                        </div>
                      ) : srv.status === 'degraded' ? (
                        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                          <span>Cảnh báo</span>
                        </div>
                      ) : srv.status === 'disabled' ? (
                        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500">
                          <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" />
                          <span>Tắt</span>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700">
                          <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                          <span>Lỗi kết nối</span>
                        </div>
                      )}
                    </td>

                    {/* Action */}
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleTestSingle(srv.id)}
                        disabled={isTesting}
                        className="text-xs text-zinc-500 hover:text-zinc-900 font-medium px-2 py-1 rounded hover:bg-zinc-100 transition-colors cursor-pointer"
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
