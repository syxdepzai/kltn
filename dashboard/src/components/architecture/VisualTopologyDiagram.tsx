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
    badgeColor: 'bg-indigo-100 text-indigo-800 border-indigo-200',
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
    badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-200',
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
    badgeColor: 'bg-rose-100 text-rose-800 border-rose-200',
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
    badgeColor: 'bg-blue-100 text-blue-800 border-blue-200',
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
    badgeColor: 'bg-slate-100 text-slate-800 border-slate-300',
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
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs flex items-center justify-between">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-2">
            <Network size={14} className="text-emerald-600" />
            <span>Sơ đồ Đấu nối Vật lý & Topology Mạng (5 Máy Thực tế)</span>
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Bản đồ hạ tầng phòng lab thực chiến: Mạng nội bộ 192.168.152.0/24 đấu nối RunPod Cloud qua SSH Reverse Tunnels
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 status-pulse" />
            Lab Subnet: 192.168.152.0/24
          </span>
        </div>
      </div>

      {/* Visual Interactive Network Graph (Vector Flow Representation) */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-2xs relative overflow-hidden">
        {/* Background Network Grid Pattern */}
        <div className="absolute inset-0 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:16px_16px] opacity-40 pointer-events-none" />

        {/* Central Core: RunPod Cloud Node */}
        <div className="relative z-10 flex flex-col items-center mb-8">
          <div
            onClick={() => setSelectedMachine('runpod')}
            className={clsx(
              'p-4 rounded-xl border-2 transition-all cursor-pointer text-center max-w-md w-full shadow-md bg-white',
              selectedMachine === 'runpod'
                ? 'border-indigo-600 ring-4 ring-indigo-500/10 scale-105'
                : 'border-slate-300 hover:border-indigo-400'
            )}
          >
            <div className="flex items-center justify-center gap-2 mb-1">
              <Cpu size={18} className="text-indigo-600" />
              <span className="font-bold text-xs text-slate-900">RunPod AI Cloud Container</span>
              <span className="px-2 py-0.5 rounded text-[10px] bg-indigo-100 text-indigo-800 font-semibold border border-indigo-200">
                Core Brain
              </span>
            </div>
            <div className="font-mono text-[11px] text-slate-500 mb-2">
              Public IP • FastAPI Daemon :8000 • Ollama DeepSeek-R1 :11434
            </div>
            <div className="flex flex-wrap justify-center gap-1.5 text-[10px] font-mono">
              <span className="bg-slate-100 px-1.5 py-0.5 rounded border">Tunnel: 2222 (Win11)</span>
              <span className="bg-slate-100 px-1.5 py-0.5 rounded border">Tunnel: 9200 (Wazuh)</span>
              <span className="bg-slate-100 px-1.5 py-0.5 rounded border">Tunnel: 55553 (MSF)</span>
            </div>
          </div>

          {/* Bus Connector Arrows */}
          <div className="h-8 w-0.5 bg-gradient-to-b from-indigo-500 to-slate-400 my-1" />
          <div className="w-3/4 h-0.5 bg-slate-300 relative">
            <div className="absolute -top-2 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-white border border-slate-300 rounded text-[10px] font-mono text-slate-500 shadow-2xs">
              SSH Reverse Tunnels (ssh -R)
            </div>
          </div>
        </div>

        {/* 4 Bottom Satellite Nodes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 relative z-10">
          {/* Node 1: Target Windows 11 VM */}
          <div
            onClick={() => setSelectedMachine('win11')}
            className={clsx(
              'p-3.5 rounded-xl border transition-all cursor-pointer bg-white shadow-2xs flex flex-col justify-between',
              selectedMachine === 'win11'
                ? 'border-emerald-600 ring-2 ring-emerald-500/20 shadow-sm'
                : 'border-slate-200 hover:border-slate-400'
            )}
          >
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-1.5">
                  <Shield size={16} className="text-emerald-600" />
                  <span className="font-bold text-xs text-slate-900">Target Win11 VM</span>
                </div>
                <span className="text-[10px] px-1.5 py-0.5 bg-emerald-100 text-emerald-800 rounded font-semibold border border-emerald-200">
                  Victim
                </span>
              </div>
              <div className="font-mono text-[11px] text-slate-600 font-semibold mb-1">
                192.168.152.137:2222
              </div>
              <p className="text-[10px] text-slate-500 leading-tight mb-2">
                Defender v4.18 (Active) + Sysmon v15 + Wazuh Agent 002
              </p>
            </div>
            <div className="text-[10px] font-mono text-slate-400 bg-slate-50 p-1 rounded border border-slate-100">
              ➔ Reverse TCP Beacon 4444
            </div>
          </div>

          {/* Node 2: Wazuh Server */}
          <div
            onClick={() => setSelectedMachine('wazuh')}
            className={clsx(
              'p-3.5 rounded-xl border transition-all cursor-pointer bg-white shadow-2xs flex flex-col justify-between',
              selectedMachine === 'wazuh'
                ? 'border-blue-600 ring-2 ring-blue-500/20 shadow-sm'
                : 'border-slate-200 hover:border-slate-400'
            )}
          >
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-1.5">
                  <Network size={16} className="text-blue-600" />
                  <span className="font-bold text-xs text-slate-900">Wazuh SIEM</span>
                </div>
                <span className="text-[10px] px-1.5 py-0.5 bg-blue-100 text-blue-800 rounded font-semibold border border-blue-200">
                  SIEM/EDR
                </span>
              </div>
              <div className="font-mono text-[11px] text-slate-600 font-semibold mb-1">
                192.168.152.134:9200
              </div>
              <p className="text-[10px] text-slate-500 leading-tight mb-2">
                Wazuh Indexer + Rule Engine đối sánh MITRE ATT&CK
              </p>
            </div>
            <div className="text-[10px] font-mono text-slate-400 bg-slate-50 p-1 rounded border border-slate-100">
              ← Syslog 1514 / REST API 9200
            </div>
          </div>

          {/* Node 3: Kali Linux */}
          <div
            onClick={() => setSelectedMachine('kali')}
            className={clsx(
              'p-3.5 rounded-xl border transition-all cursor-pointer bg-white shadow-2xs flex flex-col justify-between',
              selectedMachine === 'kali'
                ? 'border-rose-600 ring-2 ring-rose-500/20 shadow-sm'
                : 'border-slate-200 hover:border-slate-400'
            )}
          >
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-1.5">
                  <Terminal size={16} className="text-rose-600" />
                  <span className="font-bold text-xs text-slate-900">Kali Linux C2</span>
                </div>
                <span className="text-[10px] px-1.5 py-0.5 bg-rose-100 text-rose-800 rounded font-semibold border border-rose-200">
                  C2 Handler
                </span>
              </div>
              <div className="font-mono text-[11px] text-slate-600 font-semibold mb-1">
                192.168.152.10:4444
              </div>
              <p className="text-[10px] text-slate-500 leading-tight mb-2">
                Metasploit Multi/Handler + msfrpcd daemon port 55553
              </p>
            </div>
            <div className="text-[10px] font-mono text-slate-400 bg-slate-50 p-1 rounded border border-slate-100">
              ← Inbound Meterpreter Beacon
            </div>
          </div>

          {/* Node 4: Local Host Workstation */}
          <div
            onClick={() => setSelectedMachine('host')}
            className={clsx(
              'p-3.5 rounded-xl border transition-all cursor-pointer bg-white shadow-2xs flex flex-col justify-between',
              selectedMachine === 'host'
                ? 'border-slate-600 ring-2 ring-slate-500/20 shadow-sm'
                : 'border-slate-200 hover:border-slate-400'
            )}
          >
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-1.5">
                  <Laptop size={16} className="text-slate-600" />
                  <span className="font-bold text-xs text-slate-900">Host Workstation</span>
                </div>
                <span className="text-[10px] px-1.5 py-0.5 bg-slate-100 text-slate-800 rounded font-semibold border border-slate-200">
                  Hypervisor
                </span>
              </div>
              <div className="font-mono text-[11px] text-slate-600 font-semibold mb-1">
                Localhost / 192.168.152.1
              </div>
              <p className="text-[10px] text-slate-500 leading-tight mb-2">
                VMware Workstation Pro NAT Router + SSH Tunnel Forwarder
              </p>
            </div>
            <div className="text-[10px] font-mono text-slate-400 bg-slate-50 p-1 rounded border border-slate-100">
              ➔ Dashboard UI :5173
            </div>
          </div>
        </div>
      </div>

      {/* Selected Node Detailed Specification Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <span className={clsx('px-2.5 py-0.5 rounded text-xs font-bold border', current.badgeColor)}>
              {current.badge}
            </span>
            <h4 className="text-xs font-bold text-slate-900">{current.name}</h4>
            <span className="text-[11px] font-mono text-slate-400">({current.ip})</span>
          </div>
          <span className="text-xs text-slate-500 font-medium">{current.role}</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          {/* Ports & Services */}
          <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-2">
            <div className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
              Cổng Mạng & Dịch vụ (Ports)
            </div>
            <div className="space-y-1">
              {current.ports.map((p) => (
                <div key={p.port} className="flex items-center justify-between text-[11px] font-mono">
                  <span className="font-bold text-blue-700 bg-blue-50 px-1 rounded border border-blue-200">
                    :{p.port}
                  </span>
                  <span className="text-slate-600 truncate ml-2 font-sans">{p.name}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Traffic Connections */}
          <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-2">
            <div className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
              Luồng Dữ liệu Liên kết (Traffic)
            </div>
            <div className="space-y-1.5">
              {current.connections.map((c, i) => (
                <div key={i} className="text-[11px] flex items-start gap-1.5">
                  <span className="text-slate-400 shrink-0 mt-0.5">
                    {c.direction === 'out' ? '➔' : c.direction === 'in' ? '←' : '⇄'}
                  </span>
                  <div>
                    <span className="font-semibold text-slate-800">{c.desc}</span>
                    <span className="text-slate-400 block text-[10px] font-mono">({c.protocol})</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Input & Output Description */}
          <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-2">
            <div className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
              Đầu vào & Đầu ra (Input / Output)
            </div>
            <div className="space-y-1.5 text-[11px] leading-tight">
              <div>
                <strong className="text-slate-700">Input:</strong>{' '}
                <span className="text-slate-600">{current.io.input}</span>
              </div>
              <div>
                <strong className="text-slate-700">Output:</strong>{' '}
                <span className="text-slate-600">{current.io.output}</span>
              </div>
              <div className="pt-1 border-t border-slate-200/60 text-[10px] font-mono text-slate-400">
                Tech: {current.techStack}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
