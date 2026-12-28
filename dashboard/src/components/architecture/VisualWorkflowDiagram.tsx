import { useState } from 'react';
import clsx from 'clsx';
import { ArrowRight, RotateCcw, ChevronLeft, ChevronRight } from 'lucide-react';

interface WorkflowStepItem {
  step: number;
  name: string;
  category: string;
  badge: string;
  color: string;
  role: string;
  input: string;
  output: string;
  details: string;
}

const STEPS: WorkflowStepItem[] = [
  {
    step: 0,
    name: 'Pre-flight & Dynamic Probe',
    category: 'Initialization',
    badge: 'Step 0',
    color: 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200',
    role: 'Kiểm tra hạ tầng & Thăm dò trực tiếp mục tiêu',
    input: 'SSH credentials, IP phòng lab (192.168.152.0/24)',
    output: 'Bản đồ hệ thống: Target IP, Windows Defender AMProductVersion, Active Sensors',
    details: 'Mở kết nối SSH thăm dò thật, đọc phiên bản Defender hiện hành và trạng thái các sensor Sysmon/Wazuh.',
  },
  {
    step: 1,
    name: 'Goal Specification',
    category: 'Requirements',
    badge: 'Step 1',
    color: 'border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-200',
    role: 'Xác định Mục tiêu Thử nghiệm & Tham số Giới hạn',
    input: 'Mode (Live/Dry-run), Target Score (e.g. 80.0), Max Iterations (e.g. 10)',
    output: 'Campaign execution profile, Baseline score requirements',
    details: 'Định hình tiêu chuẩn đánh giá và ngưỡng vượt qua của hệ thống (Target Threshold).',
  },
  {
    step: 2,
    name: 'AI Reasoning & Tactic Selection',
    category: 'AI Planning',
    badge: 'Step 2',
    color: 'border-indigo-300 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200',
    role: 'DeepSeek-R1 Suy luận Chain-of-Thought & Thuật toán Bandit',
    input: 'Telemetry digest từ vòng lặp trước, danh sách luật EDR bị kích hoạt, lịch sử chiến thuật',
    output: 'Reasoning trace (<think>), phân hạng xác suất và tổ hợp 4 Slot tối ưu',
    details: 'DeepSeek-R1 phân tích tại sao mẫu trước bị chặn; UCB1 cân bằng giữa khai thác chiến thuật thắng và khám phá tactic mới.',
  },
  {
    step: 3,
    name: 'Weaponization & MSVC Build',
    category: 'Compilation',
    badge: 'Step 3',
    color: 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200',
    role: 'Sinh mã Tự động Jinja2 & Trình biên dịch C++ PE64 MSVC',
    input: 'Tổ hợp mã 4 slot (XOR, ETW/AMSI patch, Syscall, Injection), Shellcode',
    output: 'Source code loader.cpp, file nhị phân compiled payload.exe, resource.rc',
    details: 'Sinh mã C++ đa giai đoạn, giảm entropy, nhúng tài nguyên rc.exe và biên dịch bằng MSVC cl.exe (/O2 /MT).',
  },
  {
    step: 4,
    name: 'Staging & Remote Transfer',
    category: 'Deployment',
    badge: 'Step 4',
    color: 'border-cyan-300 dark:border-cyan-800 bg-cyan-50 dark:bg-cyan-950/60 text-cyan-800 dark:text-cyan-200',
    role: 'Chuyển mẫu thử nghiệm sang Máy ảo Đích qua SSH Tunnel',
    input: 'payload.exe từ máy biên dịch, đường dẫn C:\\AgentWorkspace\\src',
    output: 'Tệp thực thi được đặt tại thư mục kiểm thử trên máy ảo Windows 11',
    details: 'Sử dụng giao thức SFTP/SCP qua kết nối SSH nội bộ phục vụ tự động hóa quá trình triển khai mẫu thử.',
  },
  {
    step: 5,
    name: 'Testbed Execution Trigger',
    category: 'Execution',
    badge: 'Step 5',
    color: 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200',
    role: 'Khởi chạy Mẫu thử nghiệm trong Môi trường Máy ảo Cô lập',
    input: 'Lệnh thực thi từ bộ điều phối qua Paramiko SSH',
    output: 'Tiến trình thực thi (PID mới), cơ chế Syscall & tiêm tiến trình đích',
    details: 'Thực thi tuần tự 4 slot: giải mã vùng nhớ RW, vô hiệu hóa AMSI/ETW cục bộ, phân giải Syscall và tiêm vào tiến trình đích.',
  },
  {
    step: 6,
    name: 'Telemetry Monitoring & Collection',
    category: 'Monitoring',
    badge: 'Step 6',
    color: 'border-purple-300 dark:border-purple-800 bg-purple-50 dark:bg-purple-950/60 text-purple-800 dark:text-purple-200',
    role: 'Thu thập Nhật ký Sự kiện từ Windows Defender, Sysmon & C2',
    input: 'Cửa sổ quan sát 60s, Event logs Defender/Sysmon, trạng thái phiên C2',
    output: 'Cảnh báo Defender (Event 1116/1117), dữ liệu Sysmon/Wazuh, thời gian duy trì C2',
    details: 'Ghi nhận các sự kiện phát hiện từ Windows Defender và Sysmon; đồng thời xác minh tính ổn định của kết nối callback.',
  },
  {
    step: 7,
    name: 'Multi-Factor Evaluation & Scoring',
    category: 'Scoring',
    badge: 'Step 7',
    color: 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200',
    role: 'Định lượng Điểm 3 Thành phần & Điều kiện Dừng Vòng lặp',
    input: 'Dữ liệu sự kiện Defender, Sysmon/Wazuh và thời gian duy trì C2',
    output: 'ScoreCard (Tĩnh 25% + Hành vi 50% + C2 25%), quyết định dừng hoặc lặp tiếp',
    details: 'Nếu S_total ≥ 80.0 và C2 ổn định: kết thúc hội tụ. Ngược lại: phản hồi dữ liệu cảnh báo về Bước 2 để điều chỉnh cấu hình vòng kế tiếp.',
  },
];

export function VisualWorkflowDiagram() {
  const [selectedStep, setSelectedStep] = useState<number>(2);

  const current = STEPS.find((s) => s.step === selectedStep) || STEPS[2];

  return (
    <div className="space-y-4 font-sans select-none">
      {/* Navigation & Step Status Toolbar */}
      <div className="bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedStep((prev) => Math.max(0, prev - 1))}
            disabled={selectedStep <= 0}
            aria-label="Chuyển tới bước trước"
            className="px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:pointer-events-none text-zinc-700 dark:text-zinc-200 font-medium transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
            title="Bước trước"
          >
            <ChevronLeft size={12} aria-hidden="true" />
            <span>Bước trước</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedStep((prev) => Math.min(7, prev + 1))}
            disabled={selectedStep >= 7}
            aria-label="Chuyển tới bước tiếp theo"
            className="px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:pointer-events-none text-zinc-700 dark:text-zinc-200 font-medium transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
            title="Bước tiếp"
          >
            <span>Bước tiếp</span>
            <ChevronRight size={12} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setSelectedStep(0)}
            aria-label="Đặt lại về Bước 0"
            className="px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white transition-colors cursor-pointer flex items-center gap-1"
            title="Đặt lại về Bước 0"
          >
            <RotateCcw size={12} aria-hidden="true" />
            <span>Đặt lại</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          <span className="text-zinc-600 dark:text-zinc-400">Đang chọn:</span>
          <span className="font-semibold px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-900 text-zinc-950 dark:text-zinc-50 border border-zinc-200 dark:border-zinc-700">
            Bước {selectedStep}: {current.name}
          </span>
          {selectedStep === 7 && (
            <span className="text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 px-2 py-0.5 rounded border border-rose-200 dark:border-rose-800">
              ⟲ Phản hồi: Chuyển về Bước 2
            </span>
          )}
        </div>
      </div>

      {/* Interactive 8 Steps Flow Chart Visual */}
      <div className="bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 shadow-2xs relative overflow-hidden space-y-4">
        {/* Row 1 */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-blue-600 dark:bg-blue-400" aria-hidden="true" />
              Tầng 1: Lập Kế Hoạch &amp; Biên Dịch Vũ Khí (Bước 0 ➔ Bước 3)
            </span>
            <span className="text-[11px] font-mono text-zinc-600 dark:text-zinc-400">Preparation &amp; Cross-Compilation</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 relative z-10">
            {STEPS.slice(0, 4).map((s, idx) => {
              const isSelected = selectedStep === s.step;
              return (
                <button
                  key={s.step}
                  type="button"
                  onClick={() => setSelectedStep(s.step)}
                  aria-pressed={isSelected}
                  className={clsx(
                    'p-3.5 rounded-xl border transition-all cursor-pointer relative bg-white dark:bg-zinc-900/90 text-left',
                    isSelected
                      ? 'border-indigo-600 dark:border-blue-500 ring-2 ring-indigo-500/20 dark:ring-blue-500/30 shadow-sm'
                      : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-600 hover:bg-zinc-50/70 dark:hover:bg-zinc-800/70 shadow-2xs'
                  )}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className={clsx('text-[11px] font-bold px-2 py-0.5 rounded border', s.color)}>
                      {s.badge}
                    </span>
                    <span className="text-[11px] font-mono text-zinc-600 dark:text-zinc-400">Phase {s.step}</span>
                  </div>
                  <h4 className="text-xs font-bold text-zinc-950 dark:text-zinc-50 truncate mb-1">{s.name}</h4>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-snug line-clamp-2">{s.role}</p>

                  {idx < 3 && (
                    <div className="hidden lg:flex absolute -right-2.5 top-1/2 -translate-y-1/2 z-20 w-5 h-5 rounded-full bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 items-center justify-center text-zinc-600 dark:text-zinc-300 shadow-2xs pointer-events-none">
                      <ArrowRight size={11} aria-hidden="true" />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Transition Connector */}
        <div className="px-4 py-2 bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/70 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs text-blue-950 dark:text-blue-100">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono font-bold text-[11px] bg-blue-200/80 dark:bg-blue-900 text-blue-900 dark:text-blue-200 px-2 py-0.5 rounded border border-blue-300 dark:border-blue-700">
              Bước 3 hoàn thành (.exe)
            </span>
            <ArrowRight size={13} className="text-blue-700 dark:text-blue-400 animate-pulse shrink-0" aria-hidden="true" />
            <span className="font-medium text-xs text-blue-950 dark:text-blue-100">
              Chuyển giao tệp thực thi qua SSH Tunnel sang máy ảo nạn nhân để bắt đầu <strong>Bước 4 (Staging &amp; Transfer)</strong>
            </span>
          </div>
          <span className="text-[11px] font-mono font-bold text-blue-800 dark:text-blue-300 bg-white dark:bg-zinc-900 px-2 py-0.5 rounded border border-blue-200 dark:border-blue-800 shrink-0">
            Bước 3 ➔ Bước 4
          </span>
        </div>

        {/* Row 2 */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-600 dark:bg-emerald-400" aria-hidden="true" />
              Tầng 2: Triển Khai Máy Ảo &amp; Đánh Giá Định Lượng (Bước 4 ➔ Bước 7)
            </span>
            <span className="text-[11px] font-mono text-zinc-600 dark:text-zinc-400">Execution, Telemetry &amp; Scoring</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 relative z-10">
            {STEPS.slice(4, 8).map((s, idx) => {
              const isSelected = selectedStep === s.step;
              return (
                <button
                  key={s.step}
                  type="button"
                  onClick={() => setSelectedStep(s.step)}
                  aria-pressed={isSelected}
                  className={clsx(
                    'p-3.5 rounded-xl border transition-all cursor-pointer relative bg-white dark:bg-zinc-900/90 text-left',
                    isSelected
                      ? 'border-indigo-600 dark:border-blue-500 ring-2 ring-indigo-500/20 dark:ring-blue-500/30 shadow-sm'
                      : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-600 hover:bg-zinc-50/70 dark:hover:bg-zinc-800/70 shadow-2xs'
                  )}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className={clsx('text-[11px] font-bold px-2 py-0.5 rounded border', s.color)}>
                      {s.badge}
                    </span>
                    <span className="text-[11px] font-mono text-zinc-600 dark:text-zinc-400">Phase {s.step}</span>
                  </div>
                  <h4 className="text-xs font-bold text-zinc-950 dark:text-zinc-50 truncate mb-1">{s.name}</h4>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-snug line-clamp-2">{s.role}</p>

                  {idx < 3 && (
                    <div className="hidden lg:flex absolute -right-2.5 top-1/2 -translate-y-1/2 z-20 w-5 h-5 rounded-full bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 items-center justify-center text-zinc-600 dark:text-zinc-300 shadow-2xs pointer-events-none">
                      <ArrowRight size={11} aria-hidden="true" />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Closed Loop Banner */}
        <div className="pt-3.5 border-t border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/70 -mx-5 -mb-5 p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 rounded-full bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 flex items-center justify-center font-bold text-xs shrink-0">
              ⟲
            </div>
            <div>
              <span className="font-bold text-zinc-950 dark:text-zinc-50 text-xs">
                Vòng phản hồi thích ứng:
              </span>
              <span className="text-zinc-700 dark:text-zinc-300 ml-1 text-xs">
                Nếu S_total &lt; 80.0, dữ liệu sự kiện và nguyên nhân cảnh báo được chuyển ngược về Bước 2 (DeepSeek-R1 + UCB1) để điều chỉnh cấu hình ở vòng kế tiếp.
              </span>
            </div>
          </div>
          <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-semibold shrink-0">
            Score ≥ Target ➔ Campaign Succeeded
          </span>
        </div>
      </div>

      {/* Step Detailed Inspector */}
      <div className="bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className={clsx('px-2.5 py-0.5 rounded text-xs font-bold border', current.color)}>
              {current.badge}
            </span>
            <h4 className="text-xs font-bold text-zinc-950 dark:text-zinc-50">{current.name}</h4>
            <span className="text-xs font-mono text-zinc-600 dark:text-zinc-400">({current.category})</span>
          </div>
          <span className="text-xs text-zinc-700 dark:text-zinc-300 font-medium">{current.role}</span>
        </div>

        <p className="text-xs text-zinc-800 dark:text-zinc-200 leading-relaxed bg-zinc-50 dark:bg-zinc-900 p-3 rounded-lg border border-zinc-200 dark:border-zinc-800">
          {current.details}
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs font-mono">
          <div className="p-3 bg-blue-50/60 dark:bg-blue-950/35 rounded-lg border border-blue-200 dark:border-blue-800/70">
            <strong className="text-blue-950 dark:text-blue-200 font-bold block mb-1 font-sans text-xs">
              Dữ liệu Đầu vào (Input):
            </strong>
            <span className="text-zinc-800 dark:text-zinc-200 text-xs">{current.input}</span>
          </div>

          <div className="p-3 bg-emerald-50/60 dark:bg-emerald-950/35 rounded-lg border border-emerald-200 dark:border-emerald-800/70">
            <strong className="text-emerald-950 dark:text-emerald-200 font-bold block mb-1 font-sans text-xs">
              Dữ liệu Đầu ra (Output):
            </strong>
            <span className="text-zinc-800 dark:text-zinc-200 text-xs">{current.output}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
