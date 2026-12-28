import { useState, useEffect, useRef } from 'react';
import {
  ArrowRight,
  ExternalLink,
  Cpu,
  Layers,
  FlaskConical,
  Sun,
  Moon,
  Menu,
  X,
  Play,
  Pause,
  ShieldCheck,
} from 'lucide-react';
import clsx from 'clsx';
import { ArchitecturalGrid } from '../components/effects/ArchitecturalGrid';
import { useThemeStore } from '../store/themeStore';

interface ConceptTerm {
  key: 'agent' | 'slots' | 'defender';
  index: string;
  title: string;
  subtitle: string;
  evidenceTag: string;
  explanation: string;
  metricLabel: string;
  metricValue: string;
}

const CONCEPT_TERMS: Record<'agent' | 'slots' | 'defender', ConceptTerm> = {
  agent: {
    key: 'agent',
    index: '01',
    title: '01 · Suy luận LLM & Tối ưu Bandit',
    subtitle: 'DeepSeek-R1 phân tích nguyên nhân cảnh báo kết hợp lựa chọn UCB1',
    evidenceTag: 'MÔ-ĐUN SUY LUẬN & LỰA CHỌN KỸ THUẬT',
    explanation:
      'Mô hình ngôn ngữ phân tích nhật ký sự kiện để xác định giai đoạn gây cảnh báo, kết hợp thuật toán Bandit UCB1 nhằm cân bằng giữa khai thác lịch sử và thăm dò kỹ thuật mới.',
    metricLabel: 'Số vòng hội tụ thực nghiệm',
    metricValue: '4–5 vòng lặp',
  },
  slots: {
    key: 'slots',
    index: '02',
    title: '02 · Kiến trúc Payload 4-Slot',
    subtitle: 'Phân tách độc lập 4 giai đoạn thực thi C++ PE64 (21 kỹ thuật)',
    evidenceTag: 'KIẾN TRÚC MÃ NGUỒN MÔ-ĐUN • 4-SLOT PE64',
    explanation:
      'Tổ chức mã nguồn theo mẫu Jinja2 gồm 4 giai đoạn tuần tự: Che giấu tĩnh & giảm Entropy, Vô hiệu hóa AMSI/ETW cục bộ, Cơ chế gọi hàm hệ thống (Syscall) và Kỹ thuật tiêm tiến trình.',
    metricLabel: 'Không gian cấu hình thử nghiệm',
    metricValue: '4 slots · 21 kỹ thuật (700 tổ hợp)',
  },
  defender: {
    key: 'defender',
    index: '03',
    title: '03 · Đánh giá Đa tiêu chí',
    subtitle: 'Định lượng qua 3 thành phần: Chữ ký tĩnh, Hành vi bộ nhớ & Kênh C2',
    evidenceTag: 'ĐO LƯỜNG PHẢN HỒI PHÒNG THỦ • DEFENDER & SIEM',
    explanation:
      'Tổng hợp dữ liệu từ Windows Defender (Event 1116/1117), Sysmon và Wazuh SIEM để lượng hóa mức độ né tránh thành điểm số khách quan trên thang đo 100.',
    metricLabel: 'Điều kiện dừng hội tụ (τ)',
    metricValue: 'S_total ≥ 80.0 đ',
  },
};

const SECTIONS_NAV = [
  { id: 0, title: 'Tổng quan đề tài' },
  { id: 1, title: 'Phương pháp tiếp cận' },
  { id: 2, title: 'Thành phần kỹ thuật' },
  { id: 3, title: 'Môi trường thực nghiệm' },
];

const MOCK_PIPELINE = [
  {
    idx: 0,
    name: 'Pre-flight',
    duration: '1.1s',
    log: '[Pre-flight] Khôi phục snapshot Clean_Baseline & kiểm tra kết nối Win11 VM, Wazuh SIEM, Ollama DeepSeek-R1.',
  },
  {
    idx: 1,
    name: 'Goal',
    duration: '20ms',
    log: '[Goal] Thiết lập hàm mục tiêu đa nhân tố (0.25·S_static + 0.50·S_behavior + 0.25·S_callback) với ngưỡng dừng τ = 80.0đ.',
  },
  {
    idx: 2,
    name: 'Planning',
    duration: '2.8s',
    log: '[Planning] DeepSeek-R1 khoanh vùng điểm nghẽn Sysmon EID 10 & UCB1 chấm điểm ưu tiên SLOT_3_01 (Indirect Syscall = 0.884).',
  },
  {
    idx: 3,
    name: 'Build',
    duration: '12.4s',
    log: '[Build] Sinh mã nguồn C++ từ Jinja2 4-Slot và biên dịch PE64 bằng MSVC cl.exe (/O2 /EHsc /DWATF_DEBUG=1).',
  },
  {
    idx: 4,
    name: 'Deploy',
    duration: '2.9s',
    log: '[Deploy] Truyền mẫu payload_iter3.exe an toàn vào C:\\AgentWorkspace\\src trên Windows 11 qua kênh SSH Tunnel.',
  },
  {
    idx: 5,
    name: 'Execute',
    duration: '4.8s',
    log: '[Execute] Khởi chạy tiến trình mẫu trong sandbox cô lập, thực thi tuần tự Stage 1→4 với bộ ghi checkpoint stdout.',
  },
  {
    idx: 6,
    name: 'Telemetry',
    duration: '6.1s',
    log: '[Telemetry] Truy vấn log phân tán từ Wazuh Indexer & Sysmon (EID 1, 8, 10) kết hợp kiểm tra phiên C2 trên Metasploit RPC.',
  },
  {
    idx: 7,
    name: 'Evaluate',
    duration: '3.2s',
    log: '[Evaluate] S_total đạt 84.2 / 100đ (≥ 80.0) & kênh C2 ổn định 60s — Đạt điều kiện dừng hội tụ ở Vòng #3.',
  },
];

const RESEARCH_HIGHLIGHTS = [
  { value: '700 tổ hợp', label: 'Không gian 4-Slot (5 × 4 × 5 × 7)' },
  { value: '4–5 vòng lặp', label: 'Hội tụ mục tiêu (DeepSeek-R1 + UCB1)' },
  { value: '3 trục định lượng', label: '0.25 Tĩnh · 0.50 Hành vi · 0.25 C2' },
  { value: '3 kịch bản Lab', label: 'Clean · Static · Ground Truth' },
];

const FORMULA_PRESETS = [
  { label: 'Bị chặn tĩnh', sStatic: 0, sBehav: 0, sC2: 0 },
  { label: 'Cảnh báo hành vi', sStatic: 100, sBehav: 45, sC2: 40 },
  { label: 'Hội tụ ≥ 80đ', sStatic: 100, sBehav: 82, sC2: 90 },
];

interface LandingPageProps {
  onOpenDashboard: () => void;
  onOpenArchitecture: (tab?: 'workflow' | 'logical' | 'topology') => void;
}

export function LandingPage({ onOpenDashboard, onOpenArchitecture }: LandingPageProps) {
  const theme = useThemeStore((s) => s.theme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const heroRef = useRef<HTMLElement | null>(null);
  const approachRef = useRef<HTMLElement | null>(null);
  const pillarsRef = useRef<HTMLElement | null>(null);
  const labRef = useRef<HTMLElement | null>(null);

  const [activeSectionIndex, setActiveSectionIndex] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const sectionRefs = [heroRef, approachRef, pillarsRef, labRef];

  const scrollToSection = (idx: number) => {
    setMobileMenuOpen(false);
    sectionRefs[idx]?.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const sections = [heroRef.current, approachRef.current, pillarsRef.current, labRef.current];

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const index = sections.indexOf(entry.target as HTMLElement);
            if (index !== -1) {
              setActiveSectionIndex(index);
            }
          }
        });
      },
      {
        root: container,
        threshold: 0.45,
      }
    );

    sections.forEach((sec) => {
      if (sec) observer.observe(sec);
    });

    return () => observer.disconnect();
  }, []);

  // Live Window Mockup: Respect prefers-reduced-motion by default
  const [isPipelinePlaying, setIsPipelinePlaying] = useState(() => {
    if (typeof window === 'undefined') return true;
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [mockStep, setMockStep] = useState(2);

  useEffect(() => {
    if (!isPipelinePlaying) return;
    const timer = setInterval(() => {
      setMockStep((prev) => (prev + 1) % 8);
    }, 1700);
    return () => clearInterval(timer);
  }, [isPipelinePlaying]);

  const mockScore = mockStep >= 7 ? 84.2 : mockStep >= 5 ? 76.5 : 72.0;
  const currentPipelineStep = MOCK_PIPELINE[mockStep] ?? MOCK_PIPELINE[2];

  // Section 2: Interactive Concept Terms
  const [activeTermKey, setActiveTermKey] = useState<'agent' | 'slots' | 'defender'>('agent');
  const [hoveredTermKey, setHoveredTermKey] = useState<'agent' | 'slots' | 'defender' | null>(null);
  const [hasEnteredApproach, setHasEnteredApproach] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (hasEnteredApproach) return;

    const container = scrollContainerRef.current;
    const approachEl = approachRef.current;
    if (!approachEl) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setHasEnteredApproach(true);
          observer.unobserve(approachEl);
        }
      },
      { root: container, threshold: 0.2 }
    );

    observer.observe(approachEl);
    return () => observer.disconnect();
  }, [hasEnteredApproach]);

  const currentTerm = CONCEPT_TERMS[hoveredTermKey || activeTermKey];

  // Section 3: 3 Pillars Interactive State
  const [activeChapter, setActiveChapter] = useState<1 | 2 | 3>(1);
  const [selectedSlotIndex, setSelectedSlotIndex] = useState(2);

  const [sStatic, setSStatic] = useState(88);
  const [sBehav, setSBehav] = useState(76);
  const [sC2, setSC2] = useState(82);
  const calculatedTotal = 0.25 * sStatic + 0.5 * sBehav + 0.25 * sC2;
  const isGoalReached = calculatedTotal >= 80.0;

  return (
    <div className="relative h-screen w-full overflow-hidden bg-[#F8FAFC] dark:bg-[#09090B] text-zinc-900 dark:text-zinc-100 font-sans selection:bg-zinc-200 dark:selection:bg-zinc-800">
      {/* Subtle Background Layer: Swiss Topographic & Architectural Grid */}
      <ArchitecturalGrid className="fixed inset-0 z-0" />
      <div
        className="fixed inset-0 z-0 pointer-events-none"
        style={{
          background:
            theme === 'dark'
              ? 'radial-gradient(ellipse 56% 48% at 50% 48%, rgba(9,9,11,0.78) 0%, rgba(9,9,11,0.34) 60%, rgba(9,9,11,0) 100%)'
              : 'radial-gradient(ellipse 56% 48% at 50% 48%, rgba(248,250,252,0.82) 0%, rgba(248,250,252,0.32) 60%, rgba(248,250,252,0) 100%)',
        }}
      />

      {/* Top Navigation Bar */}
      <header className="fixed top-0 inset-x-0 z-50 h-14 bg-white/90 dark:bg-[#09090B]/90 backdrop-blur-md border-b border-zinc-200/90 dark:border-zinc-800 px-4 sm:px-6 lg:px-10">
        <div className="w-full max-w-[1400px] mx-auto h-full flex items-center justify-between gap-2">
          {/* Left: Academic Identity */}
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-6 h-6 rounded-md bg-zinc-900 dark:bg-blue-600 text-white font-mono text-xs font-semibold flex items-center justify-center tracking-tighter shrink-0">
              W
            </div>
            <span className="font-semibold text-sm text-zinc-950 dark:text-zinc-50 tracking-tight shrink-0">
              AI-WATF
            </span>
            <span className="text-zinc-300 dark:text-zinc-700 hidden sm:inline" aria-hidden="true">/</span>
            <span className="hidden sm:inline-block text-xs font-sans text-zinc-700 dark:text-zinc-300 bg-zinc-100/90 dark:bg-zinc-900 px-2 py-0.5 rounded border border-zinc-200/90 dark:border-zinc-800 font-medium truncate">
              Khóa luận Tốt nghiệp · An toàn Thông tin
            </span>
          </div>

          {/* Center: Section Links (Desktop) */}
          <nav className="hidden lg:flex items-center gap-6 text-xs text-zinc-600 dark:text-zinc-400 font-medium" aria-label="Điều hướng nội dung trang">
            {SECTIONS_NAV.map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => scrollToSection(sec.id)}
                aria-current={activeSectionIndex === sec.id ? 'location' : undefined}
                className={clsx(
                  'transition-colors cursor-pointer py-1 rounded',
                  activeSectionIndex === sec.id
                    ? 'text-zinc-950 dark:text-white font-semibold'
                    : 'hover:text-zinc-950 dark:hover:text-zinc-100'
                )}
              >
                {sec.title}
              </button>
            ))}
          </nav>

          {/* Right: Actions + Theme Toggle + Mobile Menu */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenArchitecture('workflow')}
              className="text-xs text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white font-medium px-2.5 py-1.5 rounded-md hover:bg-zinc-100/80 dark:hover:bg-zinc-800 transition-colors cursor-pointer hidden md:inline-block"
            >
              Kiến trúc hệ thống
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
              title={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
              className="p-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun size={15} aria-hidden="true" /> : <Moon size={15} aria-hidden="true" />}
            </button>

            <button
              type="button"
              onClick={onOpenDashboard}
              className="px-3 sm:px-3.5 py-1.5 rounded-md text-xs font-medium bg-zinc-900 hover:bg-zinc-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white transition-colors cursor-pointer shadow-2xs flex items-center gap-1.5"
            >
              <span className="hidden sm:inline">Bảng điều khiển thực nghiệm</span>
              <span className="sm:hidden">Dashboard</span>
              <ArrowRight size={13} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'}
              className="lg:hidden p-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              {mobileMenuOpen ? <X size={16} aria-hidden="true" /> : <Menu size={16} aria-hidden="true" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Dropdown (< lg) */}
        {mobileMenuOpen && (
          <div className="lg:hidden absolute top-14 inset-x-0 bg-white/95 dark:bg-[#111114]/95 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800 px-4 py-3 shadow-lg space-y-1">
            {SECTIONS_NAV.map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => scrollToSection(sec.id)}
                className={clsx(
                  'w-full text-left px-3 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer block',
                  activeSectionIndex === sec.id
                    ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-950 dark:text-white font-semibold'
                    : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
                )}
              >
                {sec.title}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenArchitecture('workflow');
              }}
              className="w-full text-left px-3 py-2 rounded-md text-xs font-medium text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors cursor-pointer block"
            >
              Xem sơ đồ Kiến trúc hệ thống →
            </button>
          </div>
        )}
      </header>

      {/* Right-side Section Navigator */}
      <div
        className="fixed right-5 top-1/2 -translate-y-1/2 z-40 hidden lg:flex flex-col items-center gap-2.5 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-xs p-1.5 rounded-full border border-zinc-200/90 dark:border-zinc-800 shadow-2xs"
        aria-label="Thanh chuyển nhanh các phần"
      >
        {SECTIONS_NAV.map((sec) => {
          const isActive = activeSectionIndex === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              onClick={() => scrollToSection(sec.id)}
              aria-label={`Đi tới phần: ${sec.title}`}
              aria-current={isActive ? 'location' : undefined}
              title={sec.title}
              className="relative p-1 group cursor-pointer rounded-full"
            >
              <span
                className={clsx(
                  'block rounded-full transition-all duration-200',
                  isActive
                    ? 'w-1.5 h-5 bg-zinc-900 dark:bg-blue-500'
                    : 'w-1.5 h-1.5 bg-zinc-400 dark:bg-zinc-600 group-hover:bg-zinc-700 dark:group-hover:bg-zinc-300'
                )}
              />
              <span className="absolute right-7 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-md bg-zinc-900 dark:bg-zinc-800 text-white text-xs font-medium whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none shadow-sm font-sans border border-zinc-700">
                {sec.title}
              </span>
            </button>
          );
        })}
      </div>

      {/* Main Scroll Container (Safe for 720p/768p laptops & mobile without clipping) */}
      <div
        ref={scrollContainerRef}
        className="h-screen w-full overflow-y-auto md:snap-y md:snap-proximity scroll-smooth relative"
      >
        {/* =========================================================================
            Section 1: Tổng quan đề tài + Research Highlights + Mô phỏng 8 bước
            ========================================================================= */}
        <section
          ref={heroRef}
          id="hero"
          className="relative z-10 min-h-screen w-full md:snap-start flex flex-col justify-center pt-20 pb-10"
        >
          <div className="w-full max-w-6xl xl:max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-12 py-2">
            <div className="w-full text-center space-y-4">
              {/* Academic Topic Pill */}
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-[#111114] shadow-2xs text-xs font-sans font-medium text-zinc-700 dark:text-zinc-300">
                <FlaskConical size={13} className="text-blue-700 dark:text-blue-400" aria-hidden="true" />
                <span>Đề tài Khóa luận Tốt nghiệp · Thực nghiệm An toàn Hệ thống Windows</span>
              </div>

              {/* Main Title */}
              <h1 className="text-2xl sm:text-3xl lg:text-[38px] xl:text-[42px] font-semibold tracking-[-0.025em] text-zinc-950 dark:text-zinc-50 leading-[1.2] max-w-4xl mx-auto">
                Nghiên cứu kỹ thuật tấn công đối kháng vào Windows có hỗ trợ của AI Agent
              </h1>

              {/* Academic Abstract Subtitle */}
              <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-300 max-w-3xl mx-auto leading-relaxed">
                Xây dựng khung thực nghiệm khép kín kết hợp mô hình suy luận <strong className="font-semibold text-zinc-900 dark:text-zinc-100">DeepSeek-R1</strong> và thuật toán <strong className="font-semibold text-zinc-900 dark:text-zinc-100">Bandit UCB1</strong> nhằm tự động điều chỉnh cấu hình payload qua không gian 4 slot (21 kỹ thuật), phục vụ đánh giá định lượng khả năng phát hiện của Windows Defender và hệ thống giám sát SIEM.
              </p>

              {/* Primary & Secondary Action Buttons */}
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onOpenDashboard}
                  className="px-4 py-2 rounded-md text-xs font-medium bg-zinc-900 hover:bg-zinc-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white transition-colors cursor-pointer shadow-2xs flex items-center gap-2"
                >
                  <span>Mở giao diện thực nghiệm</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenArchitecture('workflow')}
                  className="px-4 py-2 rounded-md text-xs font-medium bg-white dark:bg-[#111114] hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 border border-zinc-200/90 dark:border-zinc-700 shadow-2xs transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Layers size={14} className="text-zinc-600 dark:text-zinc-400" aria-hidden="true" />
                  <span>Xem sơ đồ kiến trúc</span>
                </button>
              </div>

              {/* 4-KPI Research Highlights Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 max-w-5xl mx-auto pt-1 text-left">
                {RESEARCH_HIGHLIGHTS.map((item) => (
                  <div
                    key={item.value}
                    className="rounded-lg border border-zinc-200/90 dark:border-zinc-800 bg-white/95 dark:bg-[#111114]/95 px-3.5 py-2.5 shadow-2xs"
                  >
                    <div className="font-mono text-sm font-bold text-zinc-950 dark:text-zinc-50 tabular-nums">
                      {item.value}
                    </div>
                    <div className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5 leading-snug">
                      {item.label}
                    </div>
                  </div>
                ))}
              </div>

              {/* Interactive Pipeline Preview Frame */}
              <div className="mt-3 max-w-5xl w-full mx-auto rounded-xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-[#111114] shadow-[0_8px_30px_rgba(9,9,11,0.05)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.45)] overflow-hidden text-left">
                {/* Window Header */}
                <div className="min-h-9 py-1.5 px-4 bg-zinc-50/90 dark:bg-zinc-900/90 border-b border-zinc-200/90 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs select-none">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
                      <span className="w-2.5 h-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
                      <span className="w-2.5 h-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
                      <span className="w-2.5 h-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
                    </div>
                    <span className="text-xs font-mono text-zinc-600 dark:text-zinc-300 ml-1 truncate">
                      ai-watf — Bấm từng bước để xem chi tiết chu trình 8 bước
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsPipelinePlaying((p) => !p)}
                      aria-label={isPipelinePlaying ? 'Tạm dừng mô phỏng chu trình' : 'Chạy tiếp mô phỏng chu trình'}
                      aria-pressed={isPipelinePlaying}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
                    >
                      {isPipelinePlaying ? <Pause size={11} aria-hidden="true" /> : <Play size={11} aria-hidden="true" />}
                      <span>{isPipelinePlaying ? 'Tạm dừng' : 'Chạy mô phỏng'}</span>
                    </button>
                    <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800/80">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400" aria-hidden="true" />
                      <span className="text-xs font-sans text-blue-800 dark:text-blue-300 font-medium">
                        Mô phỏng trực quan
                      </span>
                    </div>
                  </div>
                </div>

                {/* Window Body */}
                <div className="p-3.5 sm:p-4 bg-white dark:bg-[#111114] space-y-3">
                  {/* 8-step interactive track */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200/90 dark:divide-zinc-800 border border-zinc-200/90 dark:border-zinc-800 rounded-lg bg-zinc-50/60 dark:bg-zinc-900/50 overflow-hidden text-xs">
                    {MOCK_PIPELINE.map((st) => {
                      const isActive = mockStep === st.idx;
                      const isPassed = mockStep > st.idx;
                      return (
                        <button
                          key={st.idx}
                          type="button"
                          onClick={() => {
                            setIsPipelinePlaying(false);
                            setMockStep(st.idx);
                          }}
                          aria-pressed={isActive}
                          aria-label={`Bước 0${st.idx + 1}: ${st.name}`}
                          className={clsx(
                            'p-2.5 text-left flex flex-col justify-between transition-colors relative cursor-pointer',
                            isActive && 'bg-blue-50/75 dark:bg-blue-950/50 font-medium text-blue-950 dark:text-blue-100',
                            isPassed && 'bg-white dark:bg-[#111114] text-zinc-900 dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-900',
                            !isActive && !isPassed && 'text-zinc-600 dark:text-zinc-400 bg-zinc-50/40 dark:bg-zinc-900/30 hover:bg-zinc-100/70 dark:hover:bg-zinc-800/50'
                          )}
                        >
                          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums w-full">
                            <span>0{st.idx + 1}</span>
                            {isPassed && <span className="text-emerald-700 dark:text-emerald-400 font-semibold">✓</span>}
                            {isActive && <span className="w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400 animate-pulse" aria-hidden="true" />}
                          </div>
                          <div className="text-xs font-sans truncate font-medium mt-0.5">{st.name}</div>
                          <div className="text-[11px] font-mono text-zinc-600 dark:text-zinc-400 mt-0.5 tabular-nums">{st.duration}</div>

                          {isActive && <span className="absolute inset-x-0 bottom-0 h-[2px] bg-blue-600 dark:bg-blue-400" />}
                          {isPassed && <span className="absolute inset-x-0 bottom-0 h-[2px] bg-emerald-600/80 dark:bg-emerald-500" />}
                        </button>
                      );
                    })}
                  </div>

                  {/* Metrics Strip */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-2.5 rounded-lg border border-zinc-200/90 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/50">
                      <div className="text-xs font-sans text-zinc-600 dark:text-zinc-400 font-medium">
                        Slot đang điều chỉnh
                      </div>
                      <div className="text-xs font-mono font-semibold text-zinc-950 dark:text-zinc-50 mt-0.5 truncate">
                        SLOT_3_01 · Indirect Syscall
                      </div>
                      <div className="text-xs font-sans text-zinc-600 dark:text-zinc-400 mt-0.5">
                        Giảm cảnh báo hook tại ntdll.dll (Sysmon EID 10)
                      </div>
                    </div>

                    <div className="p-2.5 rounded-lg border border-zinc-200/90 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/50">
                      <div className="text-xs font-sans text-zinc-600 dark:text-zinc-400 font-medium">
                        Điểm đánh giá hợp thành (S<sub>total</sub>)
                      </div>
                      <div className="text-sm font-mono font-bold text-zinc-950 dark:text-zinc-50 mt-0.5 tabular-nums">
                        {mockScore.toFixed(1)}{' '}
                        <span className="text-xs text-zinc-600 dark:text-zinc-400 font-normal">/ 100 (τ = 80.0)</span>
                      </div>
                      <div
                        className={clsx(
                          'text-xs font-sans mt-0.5 font-medium',
                          mockScore >= 80
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        )}
                      >
                        {mockScore >= 80 ? '✓ Đạt điều kiện dừng hội tụ' : 'Đang tiếp tục tối ưu cấu hình'}
                      </div>
                    </div>

                    <div className="p-2.5 rounded-lg border border-zinc-200/90 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/50">
                      <div className="text-xs font-sans text-zinc-600 dark:text-zinc-400 font-medium">
                        Tiến trình đích &amp; Kênh C2
                      </div>
                      <div className="text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5 flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" aria-hidden="true" />
                        <span>RuntimeBroker.exe · Kết nối ổn định</span>
                      </div>
                      <div className="text-xs font-mono text-zinc-600 dark:text-zinc-400 mt-0.5 tabular-nums">
                        Tuân thủ W^X (RW → RX) · Chu kỳ kiểm tra 60s
                      </div>
                    </div>
                  </div>

                  {/* Telemetry Status Footer */}
                  <div className="px-3 py-2 bg-zinc-50 dark:bg-zinc-900/80 border border-zinc-200/80 dark:border-zinc-800 rounded-md text-xs font-mono text-zinc-700 dark:text-zinc-300 flex flex-wrap items-center justify-between gap-2">
                    <span className="truncate">{currentPipelineStep.log}</span>
                    <span className="text-zinc-600 dark:text-zinc-400 shrink-0 tabular-nums">
                      Bước 0{mockStep + 1}/08 · vòng t = 3
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* =========================================================================
            Section 2: Phương pháp tiếp cận
            ========================================================================= */}
        <section
          ref={approachRef}
          id="approach"
          className="relative z-10 min-h-screen w-full md:snap-start flex flex-col justify-center pt-20 pb-10"
        >
          <div className="w-full max-w-6xl xl:max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-12 py-3">
            <div
              className={clsx(
                'w-full transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]',
                hasEnteredApproach ? 'opacity-100 blur-0 translate-y-0' : 'opacity-0 blur-[6px] translate-y-3'
              )}
            >
              <div className="grid grid-cols-12 gap-8 lg:gap-12 xl:gap-14 items-stretch w-full">
                {/* Cột trái */}
                <div className="col-span-12 lg:col-span-4 flex flex-col justify-between space-y-4">
                  <div className="space-y-1">
                    <div className="text-xs font-mono uppercase tracking-wider text-zinc-600 dark:text-zinc-400 font-semibold">
                      Phương pháp tiếp cận
                    </div>
                    <h2 className="text-lg sm:text-xl font-semibold text-zinc-950 dark:text-zinc-50 tracking-tight">
                      Vòng lặp thích ứng cấu hình khép kín
                    </h2>
                  </div>

                  <div className="flex flex-col gap-2.5 py-1">
                    {(Object.values(CONCEPT_TERMS) as ConceptTerm[]).map((item) => {
                      const isCurrent = (hoveredTermKey || activeTermKey) === item.key;
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => setActiveTermKey(item.key)}
                          onMouseEnter={() => setHoveredTermKey(item.key)}
                          onMouseLeave={() => setHoveredTermKey(null)}
                          aria-pressed={isCurrent}
                          className={clsx(
                            'p-3.5 xl:p-4 rounded-xl text-left transition-all cursor-pointer border flex flex-col justify-between gap-1',
                            isCurrent
                              ? 'bg-zinc-900 dark:bg-blue-600 text-white border-zinc-900 dark:border-blue-500 shadow-xs'
                              : 'bg-white dark:bg-[#111114] hover:bg-zinc-50 dark:hover:bg-zinc-900 text-zinc-800 dark:text-zinc-200 border-zinc-200/90 dark:border-zinc-800 shadow-2xs'
                          )}
                        >
                          <div className="flex items-center justify-between w-full">
                            <span className="font-sans text-xs font-semibold tracking-tight">
                              {item.title}
                            </span>
                            <span
                              aria-hidden="true"
                              className={clsx(
                                'w-2 h-2 rounded-full',
                                isCurrent ? 'bg-blue-300 dark:bg-white' : 'bg-zinc-300 dark:bg-zinc-700'
                              )}
                            />
                          </div>
                          <span
                            className={clsx(
                              'text-xs font-sans leading-snug line-clamp-2',
                              isCurrent ? 'text-zinc-200 dark:text-blue-100' : 'text-zinc-600 dark:text-zinc-400'
                            )}
                          >
                            {item.subtitle}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Cột phải */}
                <div className="col-span-12 lg:col-span-8 flex flex-col justify-between gap-6 xl:gap-8">
                  <p
                    className={clsx(
                      'text-xl sm:text-2xl xl:text-[28px] font-medium leading-[1.55] tracking-[-0.018em] transition-colors duration-150',
                      hoveredTermKey !== null ? 'text-zinc-600 dark:text-zinc-400' : 'text-zinc-950 dark:text-zinc-100'
                    )}
                  >
                    Thay vì thử nghiệm vét cạn toàn bộ 700 tổ hợp kỹ thuật, đề tài xây dựng{' '}
                    <button
                      type="button"
                      onMouseEnter={() => setHoveredTermKey('agent')}
                      onMouseLeave={() => setHoveredTermKey(null)}
                      onClick={() => setActiveTermKey('agent')}
                      className={clsx(
                        'inline text-left transition-all duration-150 cursor-pointer font-semibold underline decoration-[1.5px] underline-offset-[6px]',
                        hoveredTermKey === 'agent' || (hoveredTermKey === null && activeTermKey === 'agent')
                          ? 'text-blue-700 dark:text-blue-400 bg-blue-600/8 rounded px-1 decoration-blue-600 dark:decoration-blue-400'
                          : 'text-zinc-950 dark:text-zinc-100 decoration-zinc-400 dark:decoration-zinc-600 hover:text-blue-700 dark:hover:text-blue-400 hover:decoration-blue-600'
                      )}
                    >
                      cơ chế suy luận kết hợp tối ưu Bandit
                    </button>{' '}
                    nhằm tự động điều chỉnh từng thành phần trong{' '}
                    <button
                      type="button"
                      onMouseEnter={() => setHoveredTermKey('slots')}
                      onMouseLeave={() => setHoveredTermKey(null)}
                      onClick={() => setActiveTermKey('slots')}
                      className={clsx(
                        'inline text-left transition-all duration-150 cursor-pointer font-semibold underline decoration-[1.5px] underline-offset-[6px]',
                        hoveredTermKey === 'slots' || (hoveredTermKey === null && activeTermKey === 'slots')
                          ? 'text-blue-700 dark:text-blue-400 bg-blue-600/8 rounded px-1 decoration-blue-600 dark:decoration-blue-400'
                          : 'text-zinc-950 dark:text-zinc-100 decoration-zinc-400 dark:decoration-zinc-600 hover:text-blue-700 dark:hover:text-blue-400 hover:decoration-blue-600'
                      )}
                    >
                      kiến trúc payload 4 slot độc lập
                    </button>
                    , qua đó{' '}
                    <button
                      type="button"
                      onMouseEnter={() => setHoveredTermKey('defender')}
                      onMouseLeave={() => setHoveredTermKey(null)}
                      onClick={() => setActiveTermKey('defender')}
                      className={clsx(
                        'inline text-left transition-all duration-150 cursor-pointer font-semibold underline decoration-[1.5px] underline-offset-[6px]',
                        hoveredTermKey === 'defender' || (hoveredTermKey === null && activeTermKey === 'defender')
                          ? 'text-blue-700 dark:text-blue-400 bg-blue-600/8 rounded px-1 decoration-blue-600 dark:decoration-blue-400'
                          : 'text-zinc-950 dark:text-zinc-100 decoration-zinc-400 dark:decoration-zinc-600 hover:text-blue-700 dark:hover:text-blue-400 hover:decoration-blue-600'
                      )}
                    >
                      đánh giá định lượng phản hồi của Windows Defender
                    </button>{' '}
                    một cách có kiểm soát và tái lập được kết quả.
                  </p>

                  {/* Evidence Bar */}
                  <div className="border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-[#111114] rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs">
                    <div className="space-y-1">
                      <div className="font-mono text-xs uppercase text-blue-700 dark:text-blue-400 font-semibold tracking-wider flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400" aria-hidden="true" />
                        <span>{currentTerm.evidenceTag}</span>
                      </div>
                      <p className="text-xs sm:text-[13px] text-zinc-700 dark:text-zinc-300 max-w-xl leading-relaxed">
                        {currentTerm.explanation}
                      </p>
                    </div>

                    <div className="rounded-lg border border-zinc-200/90 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900 px-4 py-2.5 shrink-0 self-start sm:self-center">
                      <span className="text-xs font-sans text-zinc-600 dark:text-zinc-400 block">
                        {currentTerm.metricLabel}
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-zinc-950 dark:text-zinc-50 text-sm sm:text-base block mt-0.5">
                        {currentTerm.metricValue}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* =========================================================================
            Section 3: 3 Thành phần Kỹ thuật Chính
            ========================================================================= */}
        <section
          ref={pillarsRef}
          id="pillars"
          className="relative z-10 min-h-screen w-full md:snap-start flex flex-col justify-center pt-20 pb-10"
        >
          <div className="w-full max-w-6xl xl:max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-12 py-3">
            <div className="w-full space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-1 pb-2 border-b border-zinc-200/90 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-mono uppercase tracking-wider text-zinc-600 dark:text-zinc-400 font-semibold">
                    Thiết kế hệ thống
                  </div>
                  <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
                    Ba thành phần kỹ thuật cốt lõi
                  </h2>
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 max-w-md text-left sm:text-right">
                  Triển khai và đo lường trong môi trường máy ảo Windows 11 cô lập.
                </p>
              </div>

              <div className="grid grid-cols-12 gap-6 xl:gap-8 items-stretch w-full">
                {/* Cột trái: 3 Thẻ thành phần */}
                <div className="col-span-12 lg:col-span-4 flex flex-col justify-between gap-3">
                  {/* Pillar 1 */}
                  <button
                    type="button"
                    onClick={() => setActiveChapter(1)}
                    aria-pressed={activeChapter === 1}
                    className={clsx(
                      'p-4 rounded-xl border transition-all cursor-pointer text-left w-full',
                      activeChapter === 1
                        ? 'border-zinc-900 dark:border-blue-500 bg-white dark:bg-[#111114] shadow-xs ring-1 ring-zinc-900/15 dark:ring-blue-500/30'
                        : 'border-zinc-200/90 dark:border-zinc-800 bg-white/85 dark:bg-[#111114]/70 hover:bg-white dark:hover:bg-[#111114] shadow-2xs'
                    )}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <span
                        className={clsx(
                          'w-5 h-5 rounded-md font-mono text-xs font-semibold flex items-center justify-center shrink-0',
                          activeChapter === 1
                            ? 'bg-zinc-900 dark:bg-blue-600 text-white'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                        )}
                      >
                        01
                      </span>
                      <h3 className="text-xs font-semibold text-zinc-950 dark:text-zinc-50">
                        Kiến trúc mã nguồn 4-Slot độc lập
                      </h3>
                    </div>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      Tách biệt 4 giai đoạn: Slot 1 (Che giấu tĩnh), Slot 2 (AMSI/ETW), Slot 3 (Syscall/Unhook) và Slot 4 (Tiêm tiến trình tuân thủ W^X).
                    </p>
                  </button>

                  {/* Pillar 2 */}
                  <button
                    type="button"
                    onClick={() => setActiveChapter(2)}
                    aria-pressed={activeChapter === 2}
                    className={clsx(
                      'p-4 rounded-xl border transition-all cursor-pointer text-left w-full',
                      activeChapter === 2
                        ? 'border-zinc-900 dark:border-blue-500 bg-white dark:bg-[#111114] shadow-xs ring-1 ring-zinc-900/15 dark:ring-blue-500/30'
                        : 'border-zinc-200/90 dark:border-zinc-800 bg-white/85 dark:bg-[#111114]/70 hover:bg-white dark:hover:bg-[#111114] shadow-2xs'
                    )}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <span
                        className={clsx(
                          'w-5 h-5 rounded-md font-mono text-xs font-semibold flex items-center justify-center shrink-0',
                          activeChapter === 2
                            ? 'bg-zinc-900 dark:bg-blue-600 text-white'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                        )}
                      >
                        02
                      </span>
                      <h3 className="text-xs font-semibold text-zinc-950 dark:text-zinc-50">
                        Suy luận nguyên nhân &amp; Thuật toán UCB1
                      </h3>
                    </div>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      Phân tích chuỗi suy luận &lt;think&gt; từ cảnh báo SIEM/Defender để khoanh vùng slot gây lỗi; xếp hạng ứng viên bằng công thức UCB1 kết hợp điểm LLM.
                    </p>
                  </button>

                  {/* Pillar 3 */}
                  <button
                    type="button"
                    onClick={() => setActiveChapter(3)}
                    aria-pressed={activeChapter === 3}
                    className={clsx(
                      'p-4 rounded-xl border transition-all cursor-pointer text-left w-full',
                      activeChapter === 3
                        ? 'border-zinc-900 dark:border-blue-500 bg-white dark:bg-[#111114] shadow-xs ring-1 ring-zinc-900/15 dark:ring-blue-500/30'
                        : 'border-zinc-200/90 dark:border-zinc-800 bg-white/85 dark:bg-[#111114]/70 hover:bg-white dark:hover:bg-[#111114] shadow-2xs'
                    )}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <span
                        className={clsx(
                          'w-5 h-5 rounded-md font-mono text-xs font-semibold flex items-center justify-center shrink-0',
                          activeChapter === 3
                            ? 'bg-zinc-900 dark:bg-blue-600 text-white'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                        )}
                      >
                        03
                      </span>
                      <h3 className="text-xs font-semibold text-zinc-950 dark:text-zinc-50">
                        Hàm mục tiêu 3 thành phần &amp; Ngưỡng dừng
                      </h3>
                    </div>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      Lượng hóa kết quả theo trọng số: Tĩnh (25%), Hành vi (50%) và C2 (25%). Vòng lặp dừng khi đạt S<sub>total</sub> ≥ 80.0 và kết nối C2 ổn định.
                    </p>
                  </button>
                </div>

                {/* Cột phải: Khung tương tác */}
                <div className="col-span-12 lg:col-span-8 bg-white dark:bg-[#111114] border border-zinc-200/90 dark:border-zinc-800 rounded-xl shadow-2xs p-5 flex flex-col justify-between">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-zinc-200/90 dark:border-zinc-800">
                    <span className="text-xs font-semibold text-zinc-950 dark:text-zinc-50">
                      {activeChapter === 1 && 'Minh họa cấu trúc template C++ theo từng Slot'}
                      {activeChapter === 2 && 'Ví dụ phân tích nguyên nhân gốc & xếp hạng UCB1'}
                      {activeChapter === 3 && 'Mô phỏng hàm tính điểm đa nhân tố'}
                    </span>
                    <span className="text-xs font-mono text-zinc-600 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 rounded border border-zinc-200/80 dark:border-zinc-700">
                      Thành phần 0{activeChapter} / 03
                    </span>
                  </div>

                  {/* Chapter 1: 4-Slot Explorer */}
                  {activeChapter === 1 && (
                    <div className="space-y-3 pt-3">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {[
                          { idx: 0, title: 'Slot 1', tactic: 'SLOT_1_04 · Resource + XOR' },
                          { idx: 1, title: 'Slot 2', tactic: 'SLOT_2_01 · ETW + AMSI' },
                          { idx: 2, title: 'Slot 3', tactic: 'SLOT_3_01 · Indirect Syscall' },
                          { idx: 3, title: 'Slot 4', tactic: 'SLOT_4_01 · Remote Thread' },
                        ].map((slot) => (
                          <button
                            key={slot.idx}
                            type="button"
                            onClick={() => setSelectedSlotIndex(slot.idx)}
                            aria-pressed={selectedSlotIndex === slot.idx}
                            className={clsx(
                              'p-2.5 rounded-lg border text-left transition-colors cursor-pointer text-xs',
                              selectedSlotIndex === slot.idx
                                ? 'bg-zinc-900 dark:bg-blue-600 border-zinc-900 dark:border-blue-500 text-white shadow-2xs'
                                : 'bg-zinc-50/70 dark:bg-zinc-900 border-zinc-200/90 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                            )}
                          >
                            <div
                              className={clsx(
                                'text-[11px] uppercase font-mono',
                                selectedSlotIndex === slot.idx ? 'text-zinc-200 dark:text-blue-100' : 'text-zinc-600 dark:text-zinc-400'
                              )}
                            >
                              Giai đoạn 0{slot.idx + 1}
                            </div>
                            <div className="font-semibold truncate text-xs mt-0.5">{slot.title}</div>
                            <div
                              className={clsx(
                                'text-[11px] font-mono truncate mt-0.5',
                                selectedSlotIndex === slot.idx ? 'text-zinc-200 dark:text-blue-100' : 'text-zinc-600 dark:text-zinc-400'
                              )}
                            >
                              {slot.tactic}
                            </div>
                          </button>
                        ))}
                      </div>

                      <div className="p-3.5 bg-zinc-950 text-zinc-100 rounded-lg font-mono text-xs leading-relaxed max-h-52 overflow-y-auto border border-zinc-800">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-300 border-b border-zinc-800 pb-1.5 mb-2">
                          <span>templates/cpp/snippets/slot_{selectedSlotIndex + 1}_preview.cpp.j2</span>
                          <span>MSVC x64 · /O2 /EHsc /DWATF_DEBUG=0</span>
                        </div>
                        {selectedSlotIndex === 0 && (
                          <pre className="text-zinc-100 overflow-x-auto">
                            {`// Slot 1: Nạp RCDATA Resource & giải mã XOR trên vùng nhớ RW (Dynamic Resolver)
ctx->shellcode = (unsigned char*)ctx->alloc_local(sz, PAGE_READWRITE);
memcpy(ctx->shellcode, pResData, sz);
for (size_t i = 0; i < sz; i++) ctx->shellcode[i] ^= SHELLCODE_XOR_KEY;`}
                          </pre>
                        )}
                        {selectedSlotIndex === 1 && (
                          <pre className="text-zinc-100 overflow-x-auto">
                            {`// Slot 2: Kiểm tra hostname lab & vá cục bộ AmsiScanBuffer (không ép nạp DLL)
if (check_hostname()) { ctx->sandbox_detected = true; return; }
HMODULE amsi = GetModuleHandleA("amsi.dll");
if (amsi) { /* Vá trả về E_INVALIDARG & khôi phục quyền trang nhớ + FlushInstructionCache */ }`}
                          </pre>
                        )}
                        {selectedSlotIndex === 2 && (
                          <pre className="text-zinc-100 overflow-x-auto">
                            {`// Slot 3: Phân giải động SSN (Hell's / Halo's Gate) & tìm lệnh syscall; ret trong ntdll
ctx->ssn_alloc   = resolve_ssn("NtAllocateVirtualMemory");
ctx->ssn_protect = resolve_ssn("NtProtectVirtualMemory");
ctx->syscall_gadget = find_syscall_gadget(hNtdll); // Chuyển tiếp gián tiếp hợp lệ`}
                          </pre>
                        )}
                        {selectedSlotIndex === 3 && (
                          <pre className="text-zinc-100 overflow-x-auto">
                            {`// Slot 4: Cấp phát vào RuntimeBroker.exe tuân thủ nghiêm ngặt W^X (RW -> RX)
sysAlloc(hProcess, &remoteMem, 0, &regionSize, MEM_COMMIT | MEM_RESERVE, PAGE_READWRITE);
sysWrite(hProcess, remoteMem, ctx->shellcode, ctx->shellcode_size, &written);
sysProtect(hProcess, &remoteMem, &regionSize, PAGE_EXECUTE_READ, &oldProt);`}
                          </pre>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Chapter 2: CoT Reasoning Preview */}
                  {activeChapter === 2 && (
                    <div className="space-y-3 pt-3">
                      <div className="p-3 bg-zinc-50/80 dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 rounded-lg text-xs space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-zinc-950 dark:text-zinc-50 flex items-center gap-1.5">
                            <Cpu size={13} className="text-blue-700 dark:text-blue-400" aria-hidden="true" />
                            <span>Trích xuất suy luận DeepSeek-R1 (Vòng #2 → #3)</span>
                          </span>
                          <span className="font-mono text-xs text-zinc-700 dark:text-zinc-200 bg-white dark:bg-zinc-800 px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-700">
                            Điểm kết hợp: 0.88
                          </span>
                        </div>

                        <div className="p-2.5 bg-white dark:bg-zinc-950 border border-zinc-200/90 dark:border-zinc-800 rounded-md font-mono text-xs text-zinc-800 dark:text-zinc-200 space-y-1">
                          <div className="text-zinc-600 dark:text-zinc-400">&lt;think&gt;</div>
                          <p className="leading-relaxed">
                            1. Quan sát: Sysmon ghi nhận Event ID 8 &amp; 10 khi mở tiến trình RuntimeBroker.exe qua Win32 API tiêu chuẩn (-27đ hành vi).
                          </p>
                          <p className="leading-relaxed">
                            2. Nguyên nhân gốc: Lời gọi hàm đi qua user-mode hook đặt tại bảng xuất của ntdll.dll.
                          </p>
                          <p className="leading-relaxed">
                            3. Đề xuất điều chỉnh: Giữ nguyên Slot 1–2, chuyển Slot 3 sang SLOT_3_01 (Indirect Syscall) kết hợp SLOT_4_01 (kế thừa Syscall tự động qua con trỏ ctx).
                          </p>
                          <div className="text-zinc-600 dark:text-zinc-400">&lt;/think&gt;</div>
                        </div>
                      </div>

                      <div className="p-3 bg-zinc-50/80 dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 rounded-lg text-xs space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-sans text-zinc-700 dark:text-zinc-300">
                          <span className="font-medium">Xếp hạng ứng viên theo công thức UCB1 + LLM:</span>
                          <span className="font-mono text-zinc-600 dark:text-zinc-400">w_llm = 0.6 · w_hist = 0.4</span>
                        </div>
                        <div className="space-y-1 pt-0.5">
                          <div className="flex items-center justify-between text-xs font-mono">
                            <span className="text-blue-700 dark:text-blue-400 font-semibold">1. SLOT_3_01 · Indirect Syscall Bypass</span>
                            <span className="text-zinc-950 dark:text-zinc-50 font-bold tabular-nums">0.884</span>
                          </div>
                          <div className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                            <div className="h-full bg-blue-600 dark:bg-blue-500 rounded-full" style={{ width: '88.4%' }} />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Chapter 3: Formula Calculator + Quick Presets */}
                  {activeChapter === 3 && (
                    <div className="space-y-3 pt-3">
                      <div className="px-3 py-2 bg-zinc-50 dark:bg-zinc-900 rounded-md border border-zinc-200/90 dark:border-zinc-800 font-mono text-xs text-zinc-900 dark:text-zinc-100 flex flex-wrap items-center justify-between gap-2">
                        <span>
                          S<sub>total</sub> = 0.25 · S<sub>static</sub> + 0.50 · S<sub>behavior</sub> + 0.25 · S<sub>callback</sub>
                        </span>
                        <span className="text-xs text-zinc-600 dark:text-zinc-400">Thang điểm [0, 100]</span>
                      </div>

                      {/* Scenario Quick Presets */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mr-1">Kịch bản nhanh:</span>
                        {FORMULA_PRESETS.map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => {
                              setSStatic(preset.sStatic);
                              setSBehav(preset.sBehav);
                              setSC2(preset.sC2);
                            }}
                            className="px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>

                      <div className="space-y-2.5">
                        <div>
                          <div className="flex items-center justify-between text-xs mb-0.5">
                            <span className="text-zinc-700 dark:text-zinc-300">
                              1. Điểm né tránh chữ ký tĩnh — S<sub>static</sub> (25%)
                            </span>
                            <span className="font-mono font-semibold text-zinc-950 dark:text-zinc-50 tabular-nums">{sStatic} đ</span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="100"
                            value={sStatic}
                            aria-label="Điểm né tránh chữ ký tĩnh S_static"
                            onChange={(e) => setSStatic(Number(e.target.value))}
                            className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-zinc-900 dark:accent-blue-500"
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-xs mb-0.5">
                            <span className="text-zinc-700 dark:text-zinc-300">
                              2. Mức độ né tránh giám sát hành vi — S<sub>behavior</sub> (50%)
                            </span>
                            <span className="font-mono font-semibold text-zinc-950 dark:text-zinc-50 tabular-nums">{sBehav} đ</span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="100"
                            value={sBehav}
                            aria-label="Điểm né tránh giám sát hành vi S_behavior"
                            onChange={(e) => setSBehav(Number(e.target.value))}
                            className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-zinc-900 dark:accent-blue-500"
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-xs mb-0.5">
                            <span className="text-zinc-700 dark:text-zinc-300">
                              3. Độ ổn định kết nối C2 — S<sub>callback</sub> (25%)
                            </span>
                            <span className="font-mono font-semibold text-zinc-950 dark:text-zinc-50 tabular-nums">{sC2} đ</span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="100"
                            value={sC2}
                            aria-label="Điểm ổn định kết nối C2 S_callback"
                            onChange={(e) => setSC2(Number(e.target.value))}
                            className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-zinc-900 dark:accent-blue-500"
                          />
                        </div>
                      </div>

                      <div className="pt-2.5 border-t border-zinc-200/90 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="text-xs uppercase font-sans tracking-wider text-zinc-600 dark:text-zinc-400 block">
                            Điểm hợp thành (S<sub>total</sub>)
                          </span>
                          <span className="text-xl font-mono font-bold text-zinc-950 dark:text-zinc-50 tabular-nums">
                            {calculatedTotal.toFixed(1)}
                          </span>
                          <span className="text-xs font-mono text-zinc-600 dark:text-zinc-400 ml-1">/ 100 (ngưỡng τ = 80.0)</span>
                        </div>

                        <span
                          className={clsx(
                            'px-2.5 py-1 rounded-md text-xs font-medium border font-sans',
                            isGoalReached
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                              : 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                          )}
                        >
                          {isGoalReached ? '✓ Đạt ngưỡng dừng (≥ 80.0)' : 'Chưa đạt ngưỡng — Tiếp tục vòng lặp'}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* =========================================================================
            Section 4: Môi trường thực nghiệm & Truy cập hệ thống
            ========================================================================= */}
        <section
          ref={labRef}
          id="lab-cta"
          className="relative z-10 min-h-screen w-full md:snap-start flex flex-col justify-center pt-20 pb-10"
        >
          <div className="w-full max-w-6xl xl:max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-12 py-3">
            <div className="w-full space-y-4">
              {/* Lab Specs Strip */}
              <div className="bg-white dark:bg-[#111114] border border-zinc-200/90 dark:border-zinc-800 rounded-xl p-5 shadow-2xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-mono uppercase tracking-wider text-zinc-600 dark:text-zinc-400 font-semibold">
                      Hạ tầng triển khai
                    </div>
                    <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 mt-0.5">
                      Cấu hình môi trường kiểm thử cô lập (Isolated Testbed)
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenArchitecture('topology')}
                    className="text-xs text-blue-700 dark:text-blue-400 hover:text-blue-900 dark:hover:text-blue-300 font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <span>Xem sơ đồ mạng phòng lab</span>
                    <ExternalLink size={12} aria-hidden="true" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs font-mono">
                  {[
                    { label: 'Đối tượng đánh giá', val: 'Windows Defender' },
                    { label: 'Máy ảo mục tiêu', val: 'Windows 11 x64 VM' },
                    { label: 'Giám sát sự kiện', val: 'Sysmon + Wazuh SIEM' },
                    { label: 'Mô hình suy luận', val: 'DeepSeek-R1' },
                    { label: 'Trình biên dịch', val: 'MSVC cl.exe x64' },
                    { label: 'Xác thực kết nối', val: 'Metasploit RPC' },
                  ].map((item, idx) => (
                    <div key={idx} className="p-2.5 rounded-lg border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900">
                      <span className="text-xs text-zinc-600 dark:text-zinc-400 block font-sans">{item.label}</span>
                      <span className="text-zinc-950 dark:text-zinc-50 font-semibold text-xs truncate block mt-0.5">
                        {item.val}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Isolated Lab Ethics & Reproducibility Notice */}
                <div className="flex items-start sm:items-center gap-2.5 px-3 py-2 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-900/60 text-xs text-emerald-900 dark:text-emerald-200">
                  <ShieldCheck size={16} className="text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
                  <span>
                    <strong className="font-semibold">Cam kết an toàn &amp; tái lập (Isolated Lab Ethics):</strong> Toàn bộ quá trình biên dịch và thực thi chỉ diễn ra trong subnet VMware cô lập (192.168.152.0/24), tự động khôi phục snapshot sạch sau mỗi thử nghiệm.
                  </span>
                </div>
              </div>

              {/* Refined Academic Summary & Workspace Entry Card */}
              <div className="bg-white dark:bg-[#111114] border border-zinc-200/90 dark:border-zinc-800 rounded-2xl p-6 sm:p-8 shadow-sm">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                  <div className="lg:col-span-7 space-y-3 text-left">
                    <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 text-xs font-sans font-medium text-zinc-700 dark:text-zinc-300">
                      <span className="w-2 h-2 rounded-full bg-emerald-600 dark:bg-emerald-400" aria-hidden="true" />
                      <span>Giao diện giám sát &amp; phân tích thực nghiệm</span>
                    </div>

                    <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
                      Truy cập Bảng điều khiển Thực nghiệm AI-WATF
                    </h2>

                    <p className="text-zinc-600 dark:text-zinc-300 text-xs sm:text-sm leading-relaxed">
                      Quan sát trực tiếp tiến trình 8 bước của từng vòng lặp, đối chiếu sự thay đổi cấu hình 4-slot, đọc nhật ký suy luận của mô hình ngôn ngữ và xuất bảng số liệu định dạng LaTeX / Markdown phục vụ báo cáo khóa luận.
                    </p>

                    <div className="flex flex-wrap items-center gap-2.5 pt-1.5">
                      <button
                        type="button"
                        onClick={onOpenDashboard}
                        className="px-4 py-2.5 rounded-lg text-xs font-medium bg-zinc-900 hover:bg-zinc-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white transition-colors cursor-pointer shadow-2xs flex items-center gap-2"
                      >
                        <span>Vào bảng điều khiển</span>
                        <ArrowRight size={14} aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenArchitecture('logical')}
                        className="px-4 py-2.5 rounded-lg text-xs font-medium bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 border border-zinc-200/90 dark:border-zinc-700 transition-colors cursor-pointer"
                      >
                        Xem mô hình kiến trúc 5 tầng
                      </button>
                    </div>
                  </div>

                  {/* Formal Experimental Parameters Summary Box */}
                  <div className="lg:col-span-5 bg-zinc-50/80 dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 rounded-xl p-4 space-y-2.5">
                    <div className="text-xs font-sans font-semibold text-zinc-800 dark:text-zinc-200 pb-1.5 border-b border-zinc-200/80 dark:border-zinc-800">
                      Thông số thiết lập mặc định của khóa luận
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <div className="p-2.5 bg-white dark:bg-[#111114] rounded-lg border border-zinc-200/80 dark:border-zinc-800">
                        <span className="text-xs text-zinc-600 dark:text-zinc-400 block">Không gian kỹ thuật</span>
                        <span className="font-mono font-semibold text-zinc-950 dark:text-zinc-50 mt-0.5 block tabular-nums">4 Slots · 21 Tactics</span>
                      </div>
                      <div className="p-2.5 bg-white dark:bg-[#111114] rounded-lg border border-zinc-200/80 dark:border-zinc-800">
                        <span className="text-xs text-zinc-600 dark:text-zinc-400 block">Ngưỡng dừng hội tụ</span>
                        <span className="font-mono font-semibold text-zinc-950 dark:text-zinc-50 mt-0.5 block tabular-nums">S_total ≥ 80.0 đ</span>
                      </div>
                      <div className="p-2.5 bg-white dark:bg-[#111114] rounded-lg border border-zinc-200/80 dark:border-zinc-800">
                        <span className="text-xs text-zinc-600 dark:text-zinc-400 block">Giới hạn vòng chạy</span>
                        <span className="font-mono font-semibold text-zinc-950 dark:text-zinc-50 mt-0.5 block tabular-nums">T_max = 10 vòng</span>
                      </div>
                      <div className="p-2.5 bg-white dark:bg-[#111114] rounded-lg border border-zinc-200/80 dark:border-zinc-800">
                        <span className="text-xs text-zinc-600 dark:text-zinc-400 block">Tiến trình đích mặc định</span>
                        <span className="font-mono font-semibold text-zinc-950 dark:text-zinc-50 mt-0.5 block truncate">RuntimeBroker.exe</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Modest Academic Footer Line */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-1 text-xs text-zinc-600 dark:text-zinc-400 px-1 pt-1">
                <span>AI-WATF · Khung thực nghiệm đánh giá cơ chế phòng thủ điểm cuối trên Windows</span>
                <span className="font-mono">Phục vụ nghiên cứu &amp; báo cáo Khóa luận Tốt nghiệp</span>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
