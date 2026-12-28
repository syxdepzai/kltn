import { useState } from 'react';
import clsx from 'clsx';
import { Shield, Network, Terminal, Laptop, Cpu } from 'lucide-react';

interface MachineNode {
  id: string;
  name: string;
  role: string;
  ip: string;
  badge: string;
  badgeColor: string;
  icon: any;
  ports: { port: string; name: string }[];
  connections: { target: string; desc: string; protocol: string; direction: 'out' | 'in' | 'bi' }[];
  techStack: string;
  io: { input: string; output: string };
}

const MACHINES: MachineNode[] = [
  {
    id: 'runpod',
    name: 'RunPod AI Cloud Container',
    role: 'Central AI Engine, Web Server & Cross-Compiler',
    ip: 'Public IP / Container localhost',
    badge: 'Central Brain',
    badgeColor: 'bg-indigo-100 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-200 border-indigo-200 dark:border-indigo-800',
    icon: Cpu,
    ports: [
      { port: '8000', name: 'FastAPI / WebSocket (/ws/live)' },
      { port: '11434', name: 'Ollama (DeepSeek-R1-32B)' },
      { port: '2222', name: 'SSH Tunnel ➔ Win11 VM' },
      { port: '9200', name: 'SSH Tunnel ➔ Wazuh Indexer' },
      { port: '55553', name: 'SSH Tunnel ➔ Kali msfrpcd' },
    ],
    connections: [
      { target: 'win11', desc: 'Deploy & Execute Payload', protocol: 'SSH:2222', direction: 'out' },
      { target: 'wazuh', desc: 'Query Sysmon Alerts', protocol: 'REST:9200', direction: 'out' },
      { target: 'kali', desc: 'Verify C2 Session', protocol: 'MSF RPC:55553', direction: 'out' },
      { target: 'host', desc: 'Reverse Tunnel Broker', protocol: 'SSH Reverse', direction: 'in' },
    ],
    techStack: 'Ubuntu Linux, Python 3.10+, PyTorch, Ollama, Asyncio (MSVC cl.exe on Win Build Worker)',
    io: {
      input: 'Reverse SSH tunnels từ mạng phòng lab (192.168.152.0/24), REST start/abort triggers',
      output: 'Payload biên dịch (.exe), telemetry queries, dashboard WebSocket events',
    },
  },
  {
    id: 'win11',
    name: 'Target Windows 11 VM',
    role: 'Victim Execution Sandbox & Security Sensors',
    ip: '192.168.152.137 (Tunnel: 127.0.0.1:2222)',
    badge: 'Victim Sandbox',
    badgeColor: 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800',
    icon: Shield,
    ports: [
      { port: '22', name: 'OpenSSH Server (agent:0101)' },
      { port: '1514', name: 'Wazuh Agent Syslog Out' },
    ],
    connections: [
      { target: 'runpod', desc: 'Receive & Staging Payload', protocol: 'SSH Port 22', direction: 'in' },
      { target: 'wazuh', desc: 'Send Sysmon & Event Logs', protocol: 'Encrypted Syslog:1514', direction: 'out' },
      { target: 'kali', desc: 'Reverse TCP Meterpreter Beacon', protocol: 'TCP:4444', direction: 'out' },
    ],
    techStack: 'Windows 11 x64, Windows Defender v4.18, Sysmon v15, Wazuh Agent 002',
    io: {
      input: 'File thực thi loader.exe vào C:\\AgentWorkspace\\src qua OpenSSH',
      output: 'Sysmon Event IDs (1, 8, 10, 25) bắn sang Wazuh; beacon TCP sang Kali',
    },
  },
  {
    id: 'kali',
    name: 'Kali Linux Machine',
    role: 'Exploit Listener & Metasploit Handler Server',
    ip: '192.168.152.10 (msfrpcd: 127.0.0.1:55553)',
    badge: 'C2 / Handler',
    badgeColor: 'bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-800',
    icon: Terminal,
    ports: [
      { port: '4444', name: 'Metasploit Multi/Handler' },
      { port: '55553', name: 'msfrpcd API (msf:0101)' },
      { port: '22', name: 'OpenSSH Tunnel' },
    ],
    connections: [
      { target: 'win11', desc: 'Catch Inbound Beacon', protocol: 'TCP:4444', direction: 'in' },
      { target: 'runpod', desc: 'Provide Session Metrics', protocol: 'MSF RPC:55553', direction: 'out' },
    ],
    techStack: 'Kali Linux 2024.x, Metasploit Framework 6.x, msfrpcd daemon',
    io: {
      input: 'Reverse TCP beacon từ Windows 11 target tới 192.168.152.10:4444',
      output: 'Session status, uptime, latency metrics gửi về RunPod Scoring Engine',
    },
  },
  {
    id: 'wazuh',
    name: 'Wazuh Security Server',
    role: 'Centralized SIEM & Telemetry Analytics',
    ip: '192.168.152.134 (Tunnel: 127.0.0.1:9200)',
    badge: 'SIEM / EDR',
    badgeColor: 'bg-blue-100 dark:bg-blue-950/70 text-blue-800 dark:text-blue-200 border-blue-200 dark:border-blue-800',
    icon: Network,
    ports: [
      { port: '9200', name: 'Wazuh Indexer (Elasticsearch)' },
      { port: '55000', name: 'Wazuh Manager REST API' },
      { port: '1514', name: 'Agent Event Transport' },
    ],
    connections: [
      { target: 'win11', desc: 'Ingest Sysmon Logs', protocol: 'Port 1514', direction: 'in' },
      { target: 'runpod', desc: 'Serve Alert Queries', protocol: 'HTTPS REST:9200', direction: 'out' },
    ],
    techStack: 'Wazuh Manager 4.8.x, OpenSearch / Elasticsearch Indexer',
    io: {
      input: 'Syslog, Sysmon, Rootcheck alerts từ Windows 11 Agent ID 002',
      output: 'Query kết quả vi phạm EDR (rule_level, MITRE TTPs) cho Scoring Engine',
    },
  },
  {
    id: 'host',
    name: 'Local Host Workstation',
    role: 'Hypervisor Host, SSH Tunnel Broker & Operator GUI',
    ip: 'Localhost / 192.168.152.1',
    badge: 'Hypervisor Host',
    badgeColor: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 border-zinc-300 dark:border-zinc-700',
    icon: Laptop,
    ports: [
      { port: '5173', name: 'Vite Dashboard Web UI' },
      { port: '22 (Host)', name: 'SSH Reverse Broker Client' },
    ],
    connections: [
      { target: 'runpod', desc: 'Reverse Tunnel Port Forwarding', protocol: 'SSH:22 -R', direction: 'out' },
      { target: 'win11', desc: 'VMware NAT Bridge', protocol: 'VMware Workstation', direction: 'bi' },
      { target: 'kali', desc: 'VMware NAT Bridge', protocol: 'VMware Workstation', direction: 'bi' },
      { target: 'wazuh', desc: 'VMware NAT Bridge', protocol: 'VMware Workstation', direction: 'bi' },
    ],
    techStack: 'Windows 11 Host, VMware Workstation Pro, OpenSSH Client, Node.js',
    io: {
      input: 'Reverse SSH tunnels kết nối từ host sang RunPod cloud',
      output: 'Bản đồ ảo hóa hạ tầng lab, bảng điều khiển Operator',
    },
  },
];

export function VisualTopologyDiagram() {
  const [selectedMachine, setSelectedMachine] = useState<string>('runpod');

  const current = MACHINES.find((m) => m.id === selectedMachine) || MACHINES[0];

  return (
    <div className="space-y-6">
      {/* Topology Header */}
      <div className="bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
            <Network size={14} className="text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span>Sơ đồ Đấu nối Vật lý &amp; Topology Mạng (5 Máy Thực tế)</span>
          </h3>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
            Bản đồ hạ tầng phòng lab thực chiến: Mạng nội bộ 192.168.152.0/24 đấu nối RunPod Cloud qua SSH Reverse Tunnels
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-mono">
            <span className="w-2 h-2 rounded-full bg-emerald-600 dark:bg-emerald-400" aria-hidden="true" />
            Lab Subnet: 192.168.152.0/24
          </span>
        </div>
      </div>

      {/* Visual Interactive Network Graph */}
      <div className="bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 shadow-2xs relative overflow-hidden">
        <div className="absolute inset-0 dot-grid-subtle opacity-60 pointer-events-none" />

        {/* Central Core: RunPod Cloud Node */}
        <div className="relative z-10 flex flex-col items-center mb-8">
          <button
            type="button"
            onClick={() => setSelectedMachine('runpod')}
            aria-pressed={selectedMachine === 'runpod'}
            className={clsx(
              'p-4 rounded-xl border-2 transition-all cursor-pointer text-center max-w-md w-full shadow-md bg-white dark:bg-zinc-900',
              selectedMachine === 'runpod'
                ? 'border-indigo-600 dark:border-blue-500 ring-4 ring-indigo-500/15 dark:ring-blue-500/25'
                : 'border-zinc-300 dark:border-zinc-700 hover:border-indigo-400 dark:hover:border-blue-400'
            )}
          >
            <div className="flex flex-wrap items-center justify-center gap-2 mb-1">
              <Cpu size={18} className="text-indigo-600 dark:text-blue-400" aria-hidden="true" />
              <span className="font-bold text-xs text-zinc-950 dark:text-zinc-50">RunPod AI Cloud Container</span>
              <span className="px-2 py-0.5 rounded text-[11px] bg-indigo-100 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-200 font-semibold border border-indigo-200 dark:border-indigo-800">
                Core Brain
              </span>
            </div>
            <div className="font-mono text-xs text-zinc-600 dark:text-zinc-400 mb-2">
              Public IP • FastAPI Daemon :8000 • Ollama DeepSeek-R1 :11434
            </div>
            <div className="flex flex-wrap justify-center gap-1.5 text-[11px] font-mono text-zinc-800 dark:text-zinc-200">
              <span className="bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 rounded border border-zinc-200 dark:border-zinc-700">Tunnel: 2222 (Win11)</span>
              <span className="bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 rounded border border-zinc-200 dark:border-zinc-700">Tunnel: 9200 (Wazuh)</span>
              <span className="bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 rounded border border-zinc-200 dark:border-zinc-700">Tunnel: 55553 (MSF)</span>
            </div>
          </button>

          <div className="h-8 w-0.5 bg-gradient-to-b from-indigo-500 to-zinc-400 dark:to-zinc-600 my-1" />
          <div className="w-3/4 h-0.5 bg-zinc-300 dark:bg-zinc-700 relative">
            <div className="absolute -top-2.5 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded text-[11px] font-mono text-zinc-600 dark:text-zinc-300 shadow-2xs whitespace-nowrap">
              SSH Reverse Tunnels (ssh -R)
            </div>
          </div>
        </div>

        {/* 4 Bottom Satellite Nodes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 relative z-10">
          {[
            {
              id: 'win11',
              title: 'Target Win11 VM',
              tag: 'Victim',
              ip: '192.168.152.137:2222',
              desc: 'Defender v4.18 (Active) + Sysmon v15 + Wazuh Agent 002',
              foot: '➔ Reverse TCP Beacon 4444',
              icon: Shield,
              iconColor: 'text-emerald-600 dark:text-emerald-400',
              activeBorder: 'border-emerald-600 dark:border-emerald-500 ring-2 ring-emerald-500/20',
              tagCls: 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
            },
            {
              id: 'wazuh',
              title: 'Wazuh SIEM',
              tag: 'SIEM/EDR',
              ip: '192.168.152.134:9200',
              desc: 'Wazuh Indexer + Rule Engine đối sánh MITRE ATT&CK',
              foot: '← Syslog 1514 / REST API 9200',
              icon: Network,
              iconColor: 'text-blue-600 dark:text-blue-400',
              activeBorder: 'border-blue-600 dark:border-blue-500 ring-2 ring-blue-500/20',
              tagCls: 'bg-blue-100 dark:bg-blue-950/70 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800',
            },
            {
              id: 'kali',
              title: 'Kali Linux C2',
              tag: 'C2 Handler',
              ip: '192.168.152.10:4444',
              desc: 'Metasploit Multi/Handler + msfrpcd daemon port 55553',
              foot: '← Inbound Meterpreter Beacon',
              icon: Terminal,
              iconColor: 'text-rose-600 dark:text-rose-400',
              activeBorder: 'border-rose-600 dark:border-rose-500 ring-2 ring-rose-500/20',
              tagCls: 'bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800',
            },
            {
              id: 'host',
              title: 'Host Workstation',
              tag: 'Hypervisor',
              ip: 'Localhost / 192.168.152.1',
              desc: 'VMware Workstation Pro NAT Router + SSH Tunnel Forwarder',
              foot: '➔ Dashboard UI :5173',
              icon: Laptop,
              iconColor: 'text-zinc-600 dark:text-zinc-300',
              activeBorder: 'border-zinc-700 dark:border-zinc-400 ring-2 ring-zinc-500/20',
              tagCls: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 border-zinc-200 dark:border-zinc-700',
            },
          ].map((node) => {
            const IconComp = node.icon;
            const isSelected = selectedMachine === node.id;
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => setSelectedMachine(node.id)}
                aria-pressed={isSelected}
                className={clsx(
                  'p-3.5 rounded-xl border transition-all cursor-pointer bg-white dark:bg-zinc-900 shadow-2xs flex flex-col justify-between text-left',
                  isSelected
                    ? `${node.activeBorder} shadow-sm`
                    : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                )}
              >
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-1.5">
                      <IconComp size={16} className={node.iconColor} aria-hidden="true" />
                      <span className="font-bold text-xs text-zinc-950 dark:text-zinc-50">{node.title}</span>
                    </div>
                    <span className={clsx('text-[11px] px-1.5 py-0.5 rounded font-semibold border', node.tagCls)}>
                      {node.tag}
                    </span>
                  </div>
                  <div className="font-mono text-xs text-zinc-700 dark:text-zinc-300 font-semibold mb-1">
                    {node.ip}
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-tight mb-2">
                    {node.desc}
                  </p>
                </div>
                <div className="text-[11px] font-mono text-zinc-600 dark:text-zinc-400 bg-zinc-50 dark:bg-zinc-950 p-1.5 rounded border border-zinc-200/70 dark:border-zinc-800">
                  {node.foot}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Node Detailed Specification Card */}
      <div className="bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className={clsx('px-2.5 py-0.5 rounded text-xs font-bold border', current.badgeColor)}>
              {current.badge}
            </span>
            <h4 className="text-xs font-bold text-zinc-950 dark:text-zinc-50">{current.name}</h4>
            <span className="text-xs font-mono text-zinc-600 dark:text-zinc-400">({current.ip})</span>
          </div>
          <span className="text-xs text-zinc-600 dark:text-zinc-300 font-medium">{current.role}</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="bg-zinc-50 dark:bg-zinc-900 p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 space-y-2">
            <div className="font-bold text-zinc-800 dark:text-zinc-200 uppercase tracking-wider text-[11px]">
              Cổng Mạng &amp; Dịch vụ (Ports)
            </div>
            <div className="space-y-1.5">
              {current.ports.map((p) => (
                <div key={p.port} className="flex items-center justify-between text-xs font-mono">
                  <span className="font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 px-1.5 py-0.5 rounded border border-blue-200 dark:border-blue-800">
                    :{p.port}
                  </span>
                  <span className="text-zinc-700 dark:text-zinc-300 truncate ml-2 font-sans">{p.name}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-zinc-50 dark:bg-zinc-900 p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 space-y-2">
            <div className="font-bold text-zinc-800 dark:text-zinc-200 uppercase tracking-wider text-[11px]">
              Luồng Dữ liệu Liên kết (Traffic)
            </div>
            <div className="space-y-1.5">
              {current.connections.map((c, i) => (
                <div key={i} className="text-xs flex items-start gap-1.5">
                  <span className="text-zinc-600 dark:text-zinc-400 shrink-0 mt-0.5">
                    {c.direction === 'out' ? '➔' : c.direction === 'in' ? '←' : '⇄'}
                  </span>
                  <div>
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">{c.desc}</span>
                    <span className="text-zinc-600 dark:text-zinc-400 block text-[11px] font-mono">({c.protocol})</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-zinc-50 dark:bg-zinc-900 p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 space-y-2">
            <div className="font-bold text-zinc-800 dark:text-zinc-200 uppercase tracking-wider text-[11px]">
              Đầu vào &amp; Đầu ra (Input / Output)
            </div>
            <div className="space-y-1.5 text-xs leading-snug">
              <div>
                <strong className="text-zinc-800 dark:text-zinc-200">Input:</strong>{' '}
                <span className="text-zinc-700 dark:text-zinc-300">{current.io.input}</span>
              </div>
              <div>
                <strong className="text-zinc-800 dark:text-zinc-200">Output:</strong>{' '}
                <span className="text-zinc-700 dark:text-zinc-300">{current.io.output}</span>
              </div>
              <div className="pt-1.5 border-t border-zinc-200/70 dark:border-zinc-800 text-[11px] font-mono text-zinc-600 dark:text-zinc-400">
                Tech: {current.techStack}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
