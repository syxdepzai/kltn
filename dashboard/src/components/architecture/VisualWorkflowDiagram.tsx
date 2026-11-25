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
    color: 'border-slate-300 bg-slate-50 text-slate-800',
    role: 'Kiểm tra hạ tầng & Thăm dò trực tiếp mục tiêu',
    input: 'SSH credentials, IP phòng lab (192.168.152.0/24)',
    output: 'Bản đồ hệ thống: Target IP, Windows Defender AMProductVersion, Active Sensors',
    details: 'Mở kết nối SSH thăm dò thật, đọc phiên bản Defender hiện hành (ví dụ: v4.18.23110.2009) và trạng thái các sensor Sysmon/Wazuh.',
  },
  {
    step: 1,
    name: 'Goal Specification',
    category: 'Requirements',
    badge: 'Step 1',
    color: 'border-blue-300 bg-blue-50 text-blue-800',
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
    color: 'border-indigo-300 bg-indigo-50 text-indigo-800',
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
    color: 'border-emerald-300 bg-emerald-50 text-emerald-800',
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
    color: 'border-cyan-300 bg-cyan-50 text-cyan-800',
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
    color: 'border-amber-300 bg-amber-50 text-amber-800',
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
    color: 'border-purple-300 bg-purple-50 text-purple-800',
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
    color: 'border-rose-300 bg-rose-50 text-rose-800',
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
      <div className="bg-white border border-zinc-200 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedStep((prev) => Math.max(0, prev - 1))}
            disabled={selectedStep <= 0}
            className="px-2.5 py-1.5 rounded-md border border-zinc-200 bg-white hover:bg-zinc-50 disabled:opacity-40 disabled:pointer-events-none text-zinc-700 font-medium transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
            title="Bước trước"
          >
            <ChevronLeft size={12} />
            <span>Bước trước</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedStep((prev) => Math.min(7, prev + 1))}
            disabled={selectedStep >= 7}
            className="px-2.5 py-1.5 rounded-md border border-zinc-200 bg-white hover:bg-zinc-50 disabled:opacity-40 disabled:pointer-events-none text-zinc-700 font-medium transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
            title="Bước tiếp"
          >
            <span>Bước tiếp</span>
            <ChevronRight size={12} />
          </button>

          <button
            type="button"
            onClick={() => setSelectedStep(0)}
            className="px-2.5 py-1.5 rounded-md border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-600 hover:text-zinc-900 transition-colors cursor-pointer flex items-center gap-1"
            title="Đặt lại về Bước 0"
          >
            <RotateCcw size={12} />
            <span>Đặt lại</span>
          </button>
        </div>

        {/* Live Step Status Indicator */}
        <div className="flex items-center gap-2 font-mono text-xs">
          <span className="text-zinc-400">Đang chọn:</span>
          <span className="font-semibold px-2 py-0.5 rounded bg-zinc-100 text-zinc-900 border border-zinc-200">
            Bước {selectedStep}: {current.name}
          </span>
          {selectedStep === 7 && (
            <span className="text-[11px] font-semibold text-rose-600 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
              ⟲ Phản hồi: Chuyển về Bước 2
            </span>
          )}
        </div>
      </div>

      {/* Interactive 8 Steps Flow Chart Visual */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-2xs relative overflow-hidden space-y-4">
        {/* Row 1: Preparation & Weaponization (Phase 0 to 3) */}
        <div className="space-y-2">
          <div className="text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-blue-500" />
              Tầng 1: Lập Kế Hoạch & Biên Dịch Vũ Khí (Bước 0 ➔ Bước 3)
            </span>
            <span className="text-[10px] font-mono text-slate-400">Preparation & Cross-Compilation</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 relative z-10">
            {STEPS.slice(0, 4).map((s, idx) => {
              const isSelected = selectedStep === s.step;
              return (
                <div
                  key={s.step}
                  onClick={() => setSelectedStep(s.step)}
                  className={clsx(
                    'p-3.5 rounded-xl border transition-all cursor-pointer relative bg-white',
                    isSelected
                      ? 'border-indigo-600 ring-2 ring-indigo-500/20 shadow-sm'
                      : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/50 shadow-2xs'
                  )}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className={clsx('text-[10px] font-bold px-2 py-0.5 rounded border', s.color)}>
                      {s.badge}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">Phase {s.step}</span>
                  </div>
                  <h4 className="text-xs font-bold text-slate-900 truncate mb-1">{s.name}</h4>
                  <p className="text-[11px] text-slate-500 leading-snug line-clamp-2">{s.role}</p>

                  {/* Flow arrow to next step in row 1 */}
                  {idx < 3 && (
                    <div className="hidden lg:flex absolute -right-2.5 top-1/2 -translate-y-1/2 z-20 w-5 h-5 rounded-full bg-slate-100 border border-slate-200 items-center justify-center text-slate-400 shadow-2xs pointer-events-none">
                      <ArrowRight size={11} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Clear Transition Connector: Step 3 ➔ Step 4 */}
        <div className="px-4 py-2 bg-blue-50/80 border border-blue-200 rounded-lg flex items-center justify-between text-xs text-blue-950">
          <div className="flex items-center gap-2">
            <span className="font-mono font-bold text-[10px] bg-blue-200/80 text-blue-800 px-2 py-0.5 rounded border border-blue-300">
              Bước 3 hoàn thành (.exe)
            </span>
            <ArrowRight size={13} className="text-blue-600 animate-pulse shrink-0" />
            <span className="font-medium text-[11px] text-blue-900">
              Chuyển giao tệp thực thi qua SSH Tunnel sang máy ảo nạn nhân để bắt đầu <strong>Bước 4 (Staging & Transfer)</strong>
            </span>
          </div>
          <span className="text-[10px] font-mono font-bold text-blue-700 bg-white px-2 py-0.5 rounded border border-blue-200 shrink-0">
            Bước 3 ➔ Bước 4
          </span>
        </div>

        {/* Row 2: Target Execution & Telemetry Evaluation (Phase 4 to 7) */}
        <div className="space-y-2">
          <div className="text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              Tầng 2: Triển Khai Máy Ảo & Đánh Giá Định Lượng (Bước 4 ➔ Bước 7)
            </span>
            <span className="text-[10px] font-mono text-slate-400">Execution, Telemetry & Scoring</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 relative z-10">
            {STEPS.slice(4, 8).map((s, idx) => {
              const isSelected = selectedStep === s.step;
              return (
                <div
                  key={s.step}
                  onClick={() => setSelectedStep(s.step)}
                  className={clsx(
                    'p-3.5 rounded-xl border transition-all cursor-pointer relative bg-white',
                    isSelected
                      ? 'border-indigo-600 ring-2 ring-indigo-500/20 shadow-sm'
                      : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/50 shadow-2xs'
                  )}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className={clsx('text-[10px] font-bold px-2 py-0.5 rounded border', s.color)}>
                      {s.badge}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">Phase {s.step}</span>
                  </div>
                  <h4 className="text-xs font-bold text-slate-900 truncate mb-1">{s.name}</h4>
                  <p className="text-[11px] text-slate-500 leading-snug line-clamp-2">{s.role}</p>

                  {/* Flow arrow to next step in row 2 */}
                  {idx < 3 && (
                    <div className="hidden lg:flex absolute -right-2.5 top-1/2 -translate-y-1/2 z-20 w-5 h-5 rounded-full bg-slate-100 border border-slate-200 items-center justify-center text-slate-400 shadow-2xs pointer-events-none">
                      <ArrowRight size={11} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Highlighted Closed Loop Arrow Banner */}
        <div className="pt-3.5 border-t border-slate-200/80 bg-slate-50/70 -mx-5 -mb-5 p-3.5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center font-bold text-xs shrink-0">
              ⟲
            </div>
            <div>
              <span className="font-bold text-slate-900 text-xs">
                Vòng phản hồi thích ứng:
              </span>
              <span className="text-slate-600 ml-1 text-[11px]">
                Nếu S_total &lt; 80.0, dữ liệu sự kiện và nguyên nhân cảnh báo được chuyển ngược về Bước 2 (DeepSeek-R1 + UCB1) để điều chỉnh cấu hình ở vòng kế tiếp.
              </span>
            </div>
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200 font-semibold shrink-0">
            Score ≥ Target ➔ Campaign Succeeded
          </span>
        </div>
      </div>

      {/* Step Detailed Inspector */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <span className={clsx('px-2.5 py-0.5 rounded text-xs font-bold border', current.color)}>
              {current.badge}
            </span>
            <h4 className="text-xs font-bold text-slate-900">{current.name}</h4>
            <span className="text-[11px] font-mono text-slate-400">({current.category})</span>
          </div>
          <span className="text-xs text-slate-600 font-medium">{current.role}</span>
        </div>

        <p className="text-xs text-slate-700 leading-relaxed bg-slate-50 p-3 rounded-lg border border-slate-200">
          {current.details}
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs font-mono">
          <div className="p-3 bg-blue-50/50 rounded-lg border border-blue-200">
            <strong className="text-blue-900 font-bold block mb-1 font-sans text-xs">
              Dữ liệu Đầu vào (Input):
            </strong>
            <span className="text-slate-700 text-[11px]">{current.input}</span>
          </div>

          <div className="p-3 bg-emerald-50/50 rounded-lg border border-emerald-200">
            <strong className="text-emerald-900 font-bold block mb-1 font-sans text-xs">
              Dữ liệu Đầu ra (Output):
            </strong>
            <span className="text-slate-700 text-[11px]">{current.output}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
