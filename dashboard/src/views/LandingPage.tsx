import { useState, useEffect, useRef } from 'react';
import {
  ArrowRight,
  ExternalLink,
  Cpu,
  Layers,
  FlaskConical,
} from 'lucide-react';
import clsx from 'clsx';
import { ArchitecturalGrid } from '../components/effects/ArchitecturalGrid';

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
    metricValue: '4 slots · 21 kỹ thuật',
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

interface LandingPageProps {
  onOpenDashboard: () => void;
  onOpenArchitecture: (tab?: 'workflow' | 'logical' | 'topology') => void;
}

export function LandingPage({ onOpenDashboard, onOpenArchitecture }: LandingPageProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const heroRef = useRef<HTMLDivElement | null>(null);
  const approachRef = useRef<HTMLDivElement | null>(null);
  const pillarsRef = useRef<HTMLDivElement | null>(null);
  const labRef = useRef<HTMLDivElement | null>(null);

  const [activeSectionIndex, setActiveSectionIndex] = useState(0);

  const sectionRefs = [heroRef, approachRef, pillarsRef, labRef];

  const scrollToSection = (idx: number) => {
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
            const index = sections.indexOf(entry.target as HTMLDivElement);
            if (index !== -1) {
              setActiveSectionIndex(index);
            }
          }
        });
      },
      {
        root: container,
        threshold: 0.5,
      }
    );

    sections.forEach((sec) => {
      if (sec) observer.observe(sec);
    });

    return () => observer.disconnect();
  }, []);

  // Live Window Mockup: Automatic step stepper
  const [mockStep, setMockStep] = useState(2);
  const [mockScore, setMockScore] = useState(72.0);

  const MOCK_PIPELINE = [
    { idx: 0, name: 'Pre-flight', duration: '1.1s' },
    { idx: 1, name: 'Goal', duration: '20ms' },
    { idx: 2, name: 'Planning', duration: '2.8s' },
    { idx: 3, name: 'Build', duration: '12.4s' },
    { idx: 4, name: 'Deploy', duration: '2.9s' },
    { idx: 5, name: 'Execute', duration: '4.8s' },
    { idx: 6, name: 'Telemetry', duration: '6.1s' },
    { idx: 7, name: 'Evaluate', duration: '3.2s' },
  ];

  useEffect(() => {
    const timer = setInterval(() => {
      setMockStep((prev) => {
        const next = (prev + 1) % 8;
        if (next === 7) {
          setMockScore(84.2);
        } else if (next === 2) {
          setMockScore(72.0);
        }
        return next;
      });
    }, 1500);
    return () => clearInterval(timer);
  }, []);

  // Section 2: Interactive Concept Terms
  const [activeTermKey, setActiveTermKey] = useState<'agent' | 'slots' | 'defender'>('agent');
  const [hoveredTermKey, setHoveredTermKey] = useState<'agent' | 'slots' | 'defender' | null>(null);
  const [hasEnteredApproach, setHasEnteredApproach] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setHasEnteredApproach(true);
      return;
    }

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
      { root: container, threshold: 0.25 }
    );

    observer.observe(approachEl);
    return () => observer.disconnect();
  }, []);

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
    <div className="relative h-screen w-full overflow-hidden bg-[#FAFAFA] text-zinc-900 font-sans selection:bg-zinc-200">
      {/* Subtle Background Layer: Projector-Grade Swiss Topographic & Architectural Grid */}
      <ArchitecturalGrid className="fixed inset-0 z-0" />
      <div
        className="fixed inset-0 z-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 52% 44% at 50% 48%, rgba(250,250,250,0.78) 0%, rgba(250,250,250,0.28) 58%, rgba(250,250,250,0) 100%)',
        }}
      />

      {/* Top Navigation Bar */}
      <header className="fixed top-0 inset-x-0 z-50 h-14 bg-white/90 backdrop-blur-md border-b border-zinc-200/90 px-6 lg:px-10">
        <div className="w-full max-w-[1400px] mx-auto h-full flex items-center justify-between">
          {/* Left: Academic Identity */}
          <div className="flex items-center gap-2.5">
            <div className="w-6 h-6 rounded-md bg-zinc-900 text-white font-mono text-[11px] font-semibold flex items-center justify-center tracking-tighter">
              W
            </div>
            <span className="font-semibold text-sm text-zinc-950 tracking-tight">AI-WATF</span>
            <span className="text-zinc-300">/</span>
            <span className="text-[11px] font-sans text-zinc-600 bg-zinc-100/90 px-2 py-0.5 rounded border border-zinc-200/90 font-medium">
              Khóa luận Tốt nghiệp · An toàn Thông tin
            </span>
          </div>

          {/* Center: Section Links */}
          <nav className="hidden md:flex items-center gap-7 text-xs text-zinc-500 font-medium">
            {SECTIONS_NAV.map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => scrollToSection(sec.id)}
                className={clsx(
                  'transition-colors cursor-pointer py-1',
                  activeSectionIndex === sec.id
                    ? 'text-zinc-950 font-semibold'
                    : 'hover:text-zinc-900'
                )}
              >
                {sec.title}
              </button>
            ))}
          </nav>

          {/* Right: Actions */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onOpenArchitecture('workflow')}
              className="text-xs text-zinc-600 hover:text-zinc-950 font-medium px-2.5 py-1.5 rounded-md hover:bg-zinc-100/80 transition-colors cursor-pointer hidden sm:inline-block"
            >
              Kiến trúc hệ thống
            </button>
            <button
              type="button"
              onClick={onOpenDashboard}
              className="px-3.5 py-1.5 rounded-md text-xs font-medium bg-zinc-900 hover:bg-zinc-800 text-white transition-colors cursor-pointer shadow-2xs flex items-center gap-1.5"
            >
              <span>Bảng điều khiển thực nghiệm</span>
              <ArrowRight size={13} />
            </button>
          </div>
        </div>
      </header>

      {/* Right-side Section Navigator */}
      <div className="fixed right-6 top-1/2 -translate-y-1/2 z-40 hidden md:flex flex-col items-center gap-2.5 bg-white/90 backdrop-blur-xs p-1.5 rounded-full border border-zinc-200/90 shadow-2xs">
        {SECTIONS_NAV.map((sec) => {
          const isActive = activeSectionIndex === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              onClick={() => scrollToSection(sec.id)}
              title={sec.title}
              className="relative p-1 group cursor-pointer"
            >
              <span
                className={clsx(
                  'block rounded-full transition-all duration-200',
                  isActive
                    ? 'w-1.5 h-5 bg-zinc-900'
                    : 'w-1.5 h-1.5 bg-zinc-300 group-hover:bg-zinc-500'
                )}
              />
              <span className="absolute right-7 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-md bg-zinc-900 text-white text-[11px] font-medium whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none shadow-sm font-sans">
                {sec.title}
              </span>
            </button>
          );
        })}
      </div>

      {/* Main Scroll Container */}
      <div
        ref={scrollContainerRef}
        className="h-screen w-full overflow-y-auto snap-y snap-mandatory scroll-smooth relative"
      >
        {/* =========================================================================
            Section 1: Tổng quan đề tài + Mô phỏng chu trình 8 bước
            ========================================================================= */}
        <section
          ref={heroRef}
          id="hero"
          className="relative z-10 h-screen w-full snap-start snap-always flex flex-col justify-center pt-14 pb-4 overflow-hidden"
        >
          <div className="w-full max-w-6xl xl:max-w-[1200px] mx-auto px-6 lg:px-12 py-2">
            <div className="w-full text-center space-y-3.5">
              {/* Academic Topic Pill */}
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-zinc-200/90 bg-white shadow-2xs text-[11px] font-sans font-medium text-zinc-600">
                <FlaskConical size={12} className="text-blue-600" />
                <span>Đề tài Khóa luận Tốt nghiệp · Thực nghiệm An toàn Hệ thống Windows</span>
              </div>

              {/* Main Title — Clean Sentence/Title Case (No heavy uppercase) */}
              <h1 className="text-2xl sm:text-3xl lg:text-[38px] xl:text-[42px] font-semibold tracking-[-0.025em] text-zinc-950 leading-[1.2] max-w-4xl mx-auto">
                Nghiên cứu kỹ thuật tấn công đối kháng vào Windows có hỗ trợ của AI Agent
              </h1>

              {/* Academic Abstract Subtitle */}
              <p className="text-xs sm:text-[13.5px] text-zinc-600 max-w-3xl mx-auto leading-relaxed">
                Xây dựng khung thực nghiệm khép kín kết hợp mô hình suy luận DeepSeek-R1 và thuật toán Bandit UCB1 nhằm tự động điều chỉnh cấu hình payload qua không gian 4 slot (21 kỹ thuật), phục vụ đánh giá định lượng khả năng phát hiện của Windows Defender và hệ thống giám sát SIEM.
              </p>

              {/* Calm, Commercial-grade Action Buttons */}
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onOpenDashboard}
                  className="px-4 py-2 rounded-md text-xs font-medium bg-zinc-900 hover:bg-zinc-800 text-white transition-colors cursor-pointer shadow-2xs flex items-center gap-2"
                >
                  <span>Mở giao diện thực nghiệm</span>
                  <ArrowRight size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenArchitecture('workflow')}
                  className="px-4 py-2 rounded-md text-xs font-medium bg-white hover:bg-zinc-50 text-zinc-700 border border-zinc-200/90 shadow-2xs transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Layers size={13} className="text-zinc-500" />
                  <span>Xem sơ đồ kiến trúc</span>
                </button>
              </div>

              {/* Interactive Pipeline Preview Frame */}
              <div className="mt-4 max-w-5xl w-full mx-auto rounded-xl border border-zinc-200/90 bg-white shadow-[0_8px_30px_rgba(9,9,11,0.05)] overflow-hidden text-left">
                {/* Window Header */}
                <div className="h-8 px-4 bg-zinc-50/90 border-b border-zinc-200/90 flex items-center justify-between text-xs select-none">
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-zinc-200 border border-zinc-300/80" />
                      <span className="w-2.5 h-2.5 rounded-full bg-zinc-200 border border-zinc-300/80" />
                      <span className="w-2.5 h-2.5 rounded-full bg-zinc-200 border border-zinc-300/80" />
                    </div>
                    <span className="text-[11px] font-mono text-zinc-500 ml-2">
                      ai-watf — Minh họa chu trình thực nghiệm 8 bước
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-blue-50/80 border border-blue-200/70">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
                    <span className="text-[10.5px] font-sans text-blue-700 font-medium">
                      Mô phỏng trực quan
                    </span>
                  </div>
                </div>

                {/* Window Body */}
                <div className="p-3.5 sm:p-4 bg-white space-y-3">
                  {/* 8-step mini track */}
                  <div className="grid grid-cols-4 sm:grid-cols-8 divide-x divide-zinc-200/90 border border-zinc-200/90 rounded-lg bg-zinc-50/60 overflow-hidden text-xs">
                    {MOCK_PIPELINE.map((st) => {
                      const isActive = mockStep === st.idx;
                      const isPassed = mockStep > st.idx;
                      return (
                        <div
                          key={st.idx}
                          className={clsx(
                            'p-2.5 flex flex-col justify-between transition-colors relative',
                            isActive && 'bg-blue-50/60 font-medium text-blue-950',
                            isPassed && 'bg-white text-zinc-800',
                            !isActive && !isPassed && 'text-zinc-400 bg-zinc-50/40'
                          )}
                        >
                          <div className="flex items-center justify-between text-[10px] font-mono tabular-nums">
                            <span>0{st.idx + 1}</span>
                            {isPassed && <span className="text-emerald-600 font-semibold">✓</span>}
                            {isActive && <span className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-pulse" />}
                          </div>
                          <div className="text-[11px] font-sans truncate font-medium mt-0.5">{st.name}</div>
                          <div className="text-[9.5px] font-mono text-zinc-400 mt-0.5 tabular-nums">{st.duration}</div>

                          {isActive && <span className="absolute inset-x-0 bottom-0 h-[2px] bg-blue-600" />}
                          {isPassed && <span className="absolute inset-x-0 bottom-0 h-[2px] bg-emerald-500/80" />}
                        </div>
                      );
                    })}
                  </div>

                  {/* Metrics Strip */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-2.5 rounded-lg border border-zinc-200/90 bg-zinc-50/40">
                      <div className="text-[10.5px] font-sans text-zinc-500 font-medium">
                        Slot đang điều chỉnh
                      </div>
                      <div className="text-xs font-mono font-semibold text-zinc-900 mt-0.5 truncate">
                        SLOT_3_01 · Indirect Syscall
                      </div>
                      <div className="text-[10.5px] font-sans text-zinc-500 mt-0.5">
                        Giảm cảnh báo hook tại ntdll.dll (Sysmon EID 10)
                      </div>
                    </div>

                    <div className="p-2.5 rounded-lg border border-zinc-200/90 bg-zinc-50/40">
                      <div className="text-[10.5px] font-sans text-zinc-500 font-medium">
                        Điểm đánh giá hợp thành (S<sub>total</sub>)
                      </div>
                      <div className="text-sm font-mono font-bold text-zinc-950 mt-0.5 tabular-nums">
                        {mockScore.toFixed(1)}{' '}
                        <span className="text-[11px] text-zinc-400 font-normal">/ 100 (τ = 80.0)</span>
                      </div>
                      <div className={clsx('text-[10.5px] font-sans mt-0.5 font-medium', mockScore >= 80 ? 'text-emerald-700' : 'text-amber-700')}>
                        {mockScore >= 80 ? '✓ Đạt điều kiện dừng hội tụ' : 'Đang tiếp tục tối ưu cấu hình'}
                      </div>
                    </div>

                    <div className="p-2.5 rounded-lg border border-zinc-200/90 bg-zinc-50/40">
                      <div className="text-[10.5px] font-sans text-zinc-500 font-medium">
                        Tiến trình đích & Kênh C2
                      </div>
                      <div className="text-xs font-mono font-semibold text-emerald-700 mt-0.5 flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        <span>RuntimeBroker.exe · Kết nối ổn định</span>
                      </div>
                      <div className="text-[10.5px] font-mono text-zinc-400 mt-0.5 tabular-nums">
                        Tuân thủ W^X (RW → RX) · Chu kỳ kiểm tra 60s
                      </div>
                    </div>
                  </div>

                  {/* Telemetry Status Footer */}
                  <div className="px-3 py-1.5 bg-zinc-50 border border-zinc-200/70 rounded-md text-[11px] font-mono text-zinc-600 flex items-center justify-between">
                    <span className="truncate">
                      [Nhật ký vòng #3] Thực thi mẫu thử nghiệm trên RuntimeBroker.exe qua Indirect Syscall · Không ghi nhận Event 1116/1117
                    </span>
                    <span className="text-zinc-400 shrink-0 ml-2 tabular-nums">vòng t = 3</span>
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
          className="relative z-10 h-screen w-full snap-start snap-always flex flex-col justify-center pt-14 pb-4 overflow-hidden"
        >
          <div className="w-full max-w-6xl xl:max-w-[1200px] mx-auto px-6 lg:px-12 py-3">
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
                    <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-400 font-semibold">
                      Phương pháp tiếp cận
                    </div>
                    <h2 className="text-lg sm:text-xl font-semibold text-zinc-900 tracking-tight">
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
                          className={clsx(
                            'p-3.5 xl:p-4 rounded-xl text-left transition-all cursor-pointer border flex flex-col justify-between gap-1',
                            isCurrent
                              ? 'bg-zinc-900 text-white border-zinc-900 shadow-xs'
                              : 'bg-white hover:bg-zinc-50 text-zinc-700 border-zinc-200/90 shadow-2xs'
                          )}
                        >
                          <div className="flex items-center justify-between w-full">
                            <span className="font-sans text-xs font-semibold tracking-tight">
                              {item.title}
                            </span>
                            <span
                              className={clsx(
                                'w-1.5 h-1.5 rounded-full',
                                isCurrent ? 'bg-blue-400' : 'bg-zinc-300'
                              )}
                            />
                          </div>
                          <span
                            className={clsx(
                              'text-[11.5px] font-sans leading-snug line-clamp-2',
                              isCurrent ? 'text-zinc-300' : 'text-zinc-500'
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
                      'text-xl sm:text-2xl xl:text-[28px] font-medium leading-[1.52] tracking-[-0.018em] transition-colors duration-150 select-none',
                      hoveredTermKey !== null ? 'text-zinc-500' : 'text-zinc-900'
                    )}
                  >
                    Thay vì thử nghiệm vét cạn toàn bộ tổ hợp kỹ thuật, đề tài xây dựng{' '}
                    <span
                      onMouseEnter={() => setHoveredTermKey('agent')}
                      onMouseLeave={() => setHoveredTermKey(null)}
                      onClick={() => setActiveTermKey('agent')}
                      className={clsx(
                        'transition-all duration-150 cursor-pointer font-semibold',
                        hoveredTermKey === 'agent' || (hoveredTermKey === null && activeTermKey === 'agent')
                          ? 'text-blue-600 bg-blue-600/5 rounded px-1 underline decoration-blue-600 decoration-[1.5px] underline-offset-[6px]'
                          : 'text-zinc-900 underline decoration-zinc-300 decoration-[1.5px] underline-offset-[6px] hover:text-blue-600 hover:decoration-blue-600'
                      )}
                    >
                      cơ chế suy luận kết hợp tối ưu Bandit
                    </span>{' '}
                    nhằm tự động điều chỉnh từng thành phần trong{' '}
                    <span
                      onMouseEnter={() => setHoveredTermKey('slots')}
                      onMouseLeave={() => setHoveredTermKey(null)}
                      onClick={() => setActiveTermKey('slots')}
                      className={clsx(
                        'transition-all duration-150 cursor-pointer font-semibold',
                        hoveredTermKey === 'slots' || (hoveredTermKey === null && activeTermKey === 'slots')
                          ? 'text-blue-600 bg-blue-600/5 rounded px-1 underline decoration-blue-600 decoration-[1.5px] underline-offset-[6px]'
                          : 'text-zinc-900 underline decoration-zinc-300 decoration-[1.5px] underline-offset-[6px] hover:text-blue-600 hover:decoration-blue-600'
                      )}
                    >
                      kiến trúc payload 4 slot độc lập
                    </span>
                    , qua đó{' '}
                    <span
                      onMouseEnter={() => setHoveredTermKey('defender')}
                      onMouseLeave={() => setHoveredTermKey(null)}
                      onClick={() => setActiveTermKey('defender')}
                      className={clsx(
                        'transition-all duration-150 cursor-pointer font-semibold',
                        hoveredTermKey === 'defender' || (hoveredTermKey === null && activeTermKey === 'defender')
                          ? 'text-blue-600 bg-blue-600/5 rounded px-1 underline decoration-blue-600 decoration-[1.5px] underline-offset-[6px]'
                          : 'text-zinc-900 underline decoration-zinc-300 decoration-[1.5px] underline-offset-[6px] hover:text-blue-600 hover:decoration-blue-600'
                      )}
                    >
                      đánh giá định lượng phản hồi của Windows Defender
                    </span>{' '}
                    một cách có kiểm soát và tái lập được kết quả.
                  </p>

                  {/* Evidence Bar */}
                  <div className="border border-zinc-200/90 bg-white rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs">
                    <div className="space-y-1">
                      <div className="font-mono text-[10.5px] uppercase text-blue-700 font-semibold tracking-wider flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
                        <span>{currentTerm.evidenceTag}</span>
                      </div>
                      <p className="text-xs text-zinc-600 max-w-xl leading-relaxed">
                        {currentTerm.explanation}
                      </p>
                    </div>

                    <div className="rounded-lg border border-zinc-200/90 bg-zinc-50/70 px-4 py-2.5 shrink-0 self-start sm:self-center">
                      <span className="text-[10.5px] font-sans text-zinc-500 block">
                        {currentTerm.metricLabel}
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-zinc-950 text-sm sm:text-base block mt-0.5">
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
          className="relative z-10 h-screen w-full snap-start snap-always flex flex-col justify-center pt-14 pb-4 overflow-hidden"
        >
          <div className="w-full max-w-6xl xl:max-w-[1200px] mx-auto px-6 lg:px-12 py-3">
            <div className="w-full space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-1 pb-2 border-b border-zinc-200/90">
                <div>
                  <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-400 font-semibold">
                    Thiết kế hệ thống
                  </div>
                  <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-950">
                    Ba thành phần kỹ thuật cốt lõi
                  </h2>
                </div>
                <p className="text-xs text-zinc-500 max-w-md text-left sm:text-right">
                  Triển khai và đo lường trong môi trường máy ảo Windows 11 cô lập.
                </p>
              </div>

              <div className="grid grid-cols-12 gap-6 xl:gap-8 items-stretch w-full">
                {/* Cột trái: 3 Thẻ thành phần */}
                <div className="col-span-12 lg:col-span-4 flex flex-col justify-between gap-3">
                  {/* Pillar 1 */}
                  <div
                    onClick={() => setActiveChapter(1)}
                    className={clsx(
                      'p-4 rounded-xl border transition-all cursor-pointer text-left',
                      activeChapter === 1
                        ? 'border-zinc-900 bg-white shadow-xs ring-1 ring-zinc-900/10'
                        : 'border-zinc-200/90 bg-white/80 hover:bg-white shadow-2xs'
                    )}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <span className={clsx(
                        'w-5 h-5 rounded-md font-mono text-[11px] font-semibold flex items-center justify-center shrink-0',
                        activeChapter === 1 ? 'bg-zinc-900 text-white' : 'bg-zinc-100 text-zinc-600'
                      )}>
                        01
                      </span>
                      <h3 className="text-xs font-semibold text-zinc-900">
                        Kiến trúc mã nguồn 4-Slot độc lập
                      </h3>
                    </div>
                    <p className="text-[11.5px] text-zinc-600 leading-relaxed">
                      Tách biệt 4 giai đoạn: Slot 1 (Che giấu tĩnh), Slot 2 (AMSI/ETW), Slot 3 (Syscall/Unhook) và Slot 4 (Tiêm tiến trình tuân thủ W^X).
                    </p>
                  </div>

                  {/* Pillar 2 */}
                  <div
                    onClick={() => setActiveChapter(2)}
                    className={clsx(
                      'p-4 rounded-xl border transition-all cursor-pointer text-left',
                      activeChapter === 2
                        ? 'border-zinc-900 bg-white shadow-xs ring-1 ring-zinc-900/10'
                        : 'border-zinc-200/90 bg-white/80 hover:bg-white shadow-2xs'
                    )}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <span className={clsx(
                        'w-5 h-5 rounded-md font-mono text-[11px] font-semibold flex items-center justify-center shrink-0',
                        activeChapter === 2 ? 'bg-zinc-900 text-white' : 'bg-zinc-100 text-zinc-600'
                      )}>
                        02
                      </span>
                      <h3 className="text-xs font-semibold text-zinc-900">
                        Suy luận nguyên nhân & Thuật toán UCB1
                      </h3>
                    </div>
                    <p className="text-[11.5px] text-zinc-600 leading-relaxed">
                      Phân tích chuỗi suy luận &lt;think&gt; từ cảnh báo SIEM/Defender để khoanh vùng slot gây lỗi; xếp hạng ứng viên bằng công thức UCB1 kết hợp điểm LLM.
                    </p>
                  </div>

                  {/* Pillar 3 */}
                  <div
                    onClick={() => setActiveChapter(3)}
                    className={clsx(
                      'p-4 rounded-xl border transition-all cursor-pointer text-left',
                      activeChapter === 3
                        ? 'border-zinc-900 bg-white shadow-xs ring-1 ring-zinc-900/10'
                        : 'border-zinc-200/90 bg-white/80 hover:bg-white shadow-2xs'
                    )}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <span className={clsx(
                        'w-5 h-5 rounded-md font-mono text-[11px] font-semibold flex items-center justify-center shrink-0',
                        activeChapter === 3 ? 'bg-zinc-900 text-white' : 'bg-zinc-100 text-zinc-600'
                      )}>
                        03
                      </span>
                      <h3 className="text-xs font-semibold text-zinc-900">
                        Hàm mục tiêu 3 thành phần & Ngưỡng dừng
                      </h3>
                    </div>
                    <p className="text-[11.5px] text-zinc-600 leading-relaxed">
                      Lượng hóa kết quả theo trọng số: Tĩnh (25%), Hành vi (50%) và C2 (25%). Vòng lặp dừng khi đạt S<sub>total</sub> ≥ 80.0 và kết nối C2 ổn định.
                    </p>
                  </div>
                </div>

                {/* Cột phải: Khung tương tác */}
                <div className="col-span-12 lg:col-span-8 bg-white border border-zinc-200/90 rounded-xl shadow-2xs p-5 flex flex-col justify-between">
                  <div className="flex items-center justify-between pb-2.5 border-b border-zinc-200/90">
                    <span className="text-xs font-semibold text-zinc-900">
                      {activeChapter === 1 && 'Minh họa cấu trúc template C++ theo từng Slot'}
                      {activeChapter === 2 && 'Ví dụ phân tích nguyên nhân gốc & xếp hạng UCB1'}
                      {activeChapter === 3 && 'Mô phỏng hàm tính điểm đa nhân tố'}
                    </span>
                    <span className="text-[10.5px] font-mono text-zinc-500 bg-zinc-100 px-2 py-0.5 rounded border border-zinc-200/80">
                      Thành phần 0{activeChapter} / 03
                    </span>
                  </div>

                  {/* Chapter 1: 4-Slot Explorer (Synced 100% with real C++ templates) */}
                  {activeChapter === 1 && (
                    <div className="space-y-3 pt-2">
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
                            className={clsx(
                              'p-2.5 rounded-lg border text-left transition-colors cursor-pointer text-xs',
                              selectedSlotIndex === slot.idx
                                ? 'bg-zinc-900 border-zinc-900 text-white shadow-2xs'
                                : 'bg-zinc-50/70 border-zinc-200/90 text-zinc-700 hover:bg-zinc-100'
                            )}
                          >
                            <div className={clsx('text-[9.5px] uppercase font-mono', selectedSlotIndex === slot.idx ? 'text-zinc-400' : 'text-zinc-400')}>
                              Giai đoạn 0{slot.idx + 1}
                            </div>
                            <div className="font-semibold truncate text-[11.5px] mt-0.5">{slot.title}</div>
                            <div className={clsx('text-[10px] font-mono truncate mt-0.5', selectedSlotIndex === slot.idx ? 'text-zinc-300' : 'text-zinc-500')}>
                              {slot.tactic}
                            </div>
                          </button>
                        ))}
                      </div>

                      <div className="p-3.5 bg-zinc-950 text-zinc-100 rounded-lg font-mono text-[11px] leading-relaxed max-h-48 overflow-y-auto border border-zinc-800">
                        <div className="flex items-center justify-between text-[10px] text-zinc-400 border-b border-zinc-800 pb-1.5 mb-2">
                          <span>templates/cpp/snippets/slot_{selectedSlotIndex + 1}_preview.cpp.j2</span>
                          <span>MSVC x64 · /O2 /EHsc /DWATF_DEBUG=0</span>
                        </div>
                        {selectedSlotIndex === 0 && (
                          <pre className="text-zinc-200 overflow-x-auto">
                            {`// Slot 1: Nạp RCDATA Resource & giải mã XOR trên vùng nhớ RW (Dynamic Resolver)
ctx->shellcode = (unsigned char*)ctx->alloc_local(sz, PAGE_READWRITE);
memcpy(ctx->shellcode, pResData, sz);
for (size_t i = 0; i < sz; i++) ctx->shellcode[i] ^= SHELLCODE_XOR_KEY;`}
                          </pre>
                        )}
                        {selectedSlotIndex === 1 && (
                          <pre className="text-zinc-200 overflow-x-auto">
                            {`// Slot 2: Kiểm tra hostname lab & vá cục bộ AmsiScanBuffer (không ép nạp DLL)
if (check_hostname()) { ctx->sandbox_detected = true; return; }
HMODULE amsi = GetModuleHandleA("amsi.dll");
if (amsi) { /* Vá trả về E_INVALIDARG & khôi phục quyền trang nhớ + FlushInstructionCache */ }`}
                          </pre>
                        )}
                        {selectedSlotIndex === 2 && (
                          <pre className="text-zinc-200 overflow-x-auto">
                            {`// Slot 3: Phân giải động SSN (Hell's / Halo's Gate) & tìm lệnh syscall; ret trong ntdll
ctx->ssn_alloc   = resolve_ssn("NtAllocateVirtualMemory");
ctx->ssn_protect = resolve_ssn("NtProtectVirtualMemory");
ctx->syscall_gadget = find_syscall_gadget(hNtdll); // Chuyển tiếp gián tiếp hợp lệ`}
                          </pre>
                        )}
                        {selectedSlotIndex === 3 && (
                          <pre className="text-zinc-200 overflow-x-auto">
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
                    <div className="space-y-3 pt-2">
                      <div className="p-3 bg-zinc-50/80 border border-zinc-200/90 rounded-lg text-xs space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-zinc-900 flex items-center gap-1.5">
                            <Cpu size={13} className="text-blue-600" />
                            <span>Trích xuất suy luận DeepSeek-R1 (Vòng #2 → #3)</span>
                          </span>
                          <span className="font-mono text-[10.5px] text-zinc-600 bg-white px-2 py-0.5 rounded border border-zinc-200">
                            Điểm kết hợp: 0.88
                          </span>
                        </div>

                        <div className="p-2.5 bg-white border border-zinc-200/90 rounded-md font-mono text-[11px] text-zinc-700 space-y-1">
                          <div className="text-zinc-400">&lt;think&gt;</div>
                          <p className="text-zinc-800 leading-relaxed">
                            1. Quan sát: Sysmon ghi nhận Event ID 8 &amp; 10 khi mở tiến trình RuntimeBroker.exe qua Win32 API tiêu chuẩn (-27đ hành vi).
                          </p>
                          <p className="text-zinc-800 leading-relaxed">
                            2. Nguyên nhân gốc: Lời gọi hàm đi qua user-mode hook đặt tại bảng xuất của ntdll.dll.
                          </p>
                          <p className="text-zinc-800 leading-relaxed">
                            3. Đề xuất điều chỉnh: Giữ nguyên Slot 1–2, chuyển Slot 3 sang SLOT_3_01 (Indirect Syscall) kết hợp SLOT_4_01 (kế thừa Syscall tự động qua con trỏ ctx).
                          </p>
                          <div className="text-zinc-400">&lt;/think&gt;</div>
                        </div>
                      </div>

                      <div className="p-3 bg-zinc-50/80 border border-zinc-200/90 rounded-lg text-xs space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-sans text-zinc-600">
                          <span className="font-medium">Xếp hạng ứng viên theo công thức UCB1 + LLM:</span>
                          <span className="font-mono text-zinc-400">w_llm = 0.6 · w_hist = 0.4</span>
                        </div>
                        <div className="space-y-1 pt-0.5">
                          <div className="flex items-center justify-between text-[11px] font-mono">
                            <span className="text-blue-700 font-semibold">1. SLOT_3_01 · Indirect Syscall Bypass</span>
                            <span className="text-zinc-900 font-bold tabular-nums">0.884</span>
                          </div>
                          <div className="w-full h-1.5 bg-zinc-200 rounded-full overflow-hidden">
                            <div className="h-full bg-blue-600 rounded-full" style={{ width: '88.4%' }} />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Chapter 3: Formula Calculator */}
                  {activeChapter === 3 && (
                    <div className="space-y-3 pt-2">
                      <div className="px-3 py-2 bg-zinc-50 rounded-md border border-zinc-200/90 font-mono text-[11.5px] text-zinc-800 flex items-center justify-between">
                        <span>
                          S<sub>total</sub> = 0.25 · S<sub>static</sub> + 0.50 · S<sub>behavior</sub> + 0.25 · S<sub>callback</sub>
                        </span>
                        <span className="text-[10.5px] text-zinc-400">Thang điểm [0, 100]</span>
                      </div>

                      <div className="space-y-2.5">
                        <div>
                          <div className="flex items-center justify-between text-xs mb-0.5">
                            <span className="text-zinc-600 text-[11.5px]">
                              1. Điểm né tránh chữ ký tĩnh — S<sub>static</sub> (25%)
                            </span>
                            <span className="font-mono font-semibold text-zinc-900 text-xs tabular-nums">{sStatic} đ</span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="100"
                            value={sStatic}
                            onChange={(e) => setSStatic(Number(e.target.value))}
                            className="w-full h-1.5 bg-zinc-200 rounded-lg appearance-none cursor-pointer accent-zinc-900"
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-xs mb-0.5">
                            <span className="text-zinc-600 text-[11.5px]">
                              2. Mức độ né tránh giám sát hành vi — S<sub>behavior</sub> (50%)
                            </span>
                            <span className="font-mono font-semibold text-zinc-900 text-xs tabular-nums">{sBehav} đ</span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="100"
                            value={sBehav}
                            onChange={(e) => setSBehav(Number(e.target.value))}
                            className="w-full h-1.5 bg-zinc-200 rounded-lg appearance-none cursor-pointer accent-zinc-900"
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-xs mb-0.5">
                            <span className="text-zinc-600 text-[11.5px]">
                              3. Độ ổn định kết nối C2 — S<sub>callback</sub> (25%)
                            </span>
                            <span className="font-mono font-semibold text-zinc-900 text-xs tabular-nums">{sC2} đ</span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="100"
                            value={sC2}
                            onChange={(e) => setSC2(Number(e.target.value))}
                            className="w-full h-1.5 bg-zinc-200 rounded-lg appearance-none cursor-pointer accent-zinc-900"
                          />
                        </div>
                      </div>

                      <div className="pt-2.5 border-t border-zinc-200/90 flex items-center justify-between">
                        <div>
                          <span className="text-[10px] uppercase font-sans tracking-wider text-zinc-400 block">
                            Điểm hợp thành (S<sub>total</sub>)
                          </span>
                          <span className="text-xl font-mono font-bold text-zinc-950 tabular-nums">
                            {calculatedTotal.toFixed(1)}
                          </span>
                          <span className="text-[11px] font-mono text-zinc-400 ml-1">/ 100 (ngưỡng τ = 80.0)</span>
                        </div>

                        <span
                          className={clsx(
                            'px-2.5 py-1 rounded-md text-xs font-medium border font-sans',
                            isGoalReached
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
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
          className="relative z-10 h-screen w-full snap-start snap-always flex flex-col justify-center pt-14 pb-4 overflow-hidden"
        >
          <div className="w-full max-w-6xl xl:max-w-[1200px] mx-auto px-6 lg:px-12 py-3">
            <div className="w-full space-y-4">
              {/* Lab Specs Strip */}
              <div className="bg-white border border-zinc-200/90 rounded-xl p-5 shadow-2xs space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[10.5px] font-mono uppercase tracking-wider text-zinc-400 font-semibold">
                      Hạ tầng triển khai
                    </div>
                    <h3 className="text-sm font-semibold text-zinc-950 mt-0.5">
                      Cấu hình môi trường kiểm thử cô lập (Isolated Testbed)
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenArchitecture('topology')}
                    className="text-xs text-blue-600 hover:text-blue-800 font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <span>Xem sơ đồ mạng phòng lab</span>
                    <ExternalLink size={12} />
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
                    <div key={idx} className="p-2.5 rounded-lg border border-zinc-200/80 bg-zinc-50/60">
                      <span className="text-[10.5px] text-zinc-500 block font-sans">{item.label}</span>
                      <span className="text-zinc-900 font-semibold text-[11px] truncate block mt-0.5">
                        {item.val}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Refined Academic Summary & Workspace Entry Card (Replaces flashy marketing banner) */}
              <div className="bg-white border border-zinc-200/90 rounded-2xl p-6 sm:p-8 shadow-sm">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                  <div className="lg:col-span-7 space-y-3 text-left">
                    <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-md bg-zinc-100 border border-zinc-200/90 text-[11px] font-sans font-medium text-zinc-700">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      <span>Giao diện giám sát &amp; phân tích thực nghiệm</span>
                    </div>

                    <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-950">
                      Truy cập Bảng điều khiển Thực nghiệm AI-WATF
                    </h2>

                    <p className="text-zinc-600 text-xs sm:text-[13px] leading-relaxed">
                      Quan sát trực tiếp tiến trình 8 bước của từng vòng lặp, đối chiếu sự thay đổi cấu hình 4-slot, đọc nhật ký suy luận của mô hình ngôn ngữ và xuất bảng số liệu định dạng LaTeX / Markdown phục vụ báo cáo khóa luận.
                    </p>

                    <div className="flex flex-wrap items-center gap-2.5 pt-1.5">
                      <button
                        type="button"
                        onClick={onOpenDashboard}
                        className="px-4 py-2.5 rounded-lg text-xs font-medium bg-zinc-900 text-white hover:bg-zinc-800 transition-colors cursor-pointer shadow-2xs flex items-center gap-2"
                      >
                        <span>Vào bảng điều khiển</span>
                        <ArrowRight size={14} />
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenArchitecture('logical')}
                        className="px-4 py-2.5 rounded-lg text-xs font-medium bg-white text-zinc-700 hover:bg-zinc-50 border border-zinc-200/90 transition-colors cursor-pointer"
                      >
                        Xem mô hình kiến trúc 5 tầng
                      </button>
                    </div>
                  </div>

                  {/* Formal Experimental Parameters Summary Box */}
                  <div className="lg:col-span-5 bg-zinc-50/80 border border-zinc-200/90 rounded-xl p-4 space-y-2.5">
                    <div className="text-[11px] font-sans font-semibold text-zinc-700 pb-1.5 border-b border-zinc-200/80">
                      Thông số thiết lập mặc định của khóa luận
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <div className="p-2.5 bg-white rounded-lg border border-zinc-200/80">
                        <span className="text-[10.5px] text-zinc-500 block">Không gian kỹ thuật</span>
                        <span className="font-mono font-semibold text-zinc-900 mt-0.5 block tabular-nums">4 Slots · 21 Tactics</span>
                      </div>
                      <div className="p-2.5 bg-white rounded-lg border border-zinc-200/80">
                        <span className="text-[10.5px] text-zinc-500 block">Ngưỡng dừng hội tụ</span>
                        <span className="font-mono font-semibold text-zinc-900 mt-0.5 block tabular-nums">S_total ≥ 80.0 đ</span>
                      </div>
                      <div className="p-2.5 bg-white rounded-lg border border-zinc-200/80">
                        <span className="text-[10.5px] text-zinc-500 block">Giới hạn vòng chạy</span>
                        <span className="font-mono font-semibold text-zinc-900 mt-0.5 block tabular-nums">T_max = 10 vòng</span>
                      </div>
                      <div className="p-2.5 bg-white rounded-lg border border-zinc-200/80">
                        <span className="text-[10.5px] text-zinc-500 block">Tiến trình đích mặc định</span>
                        <span className="font-mono font-semibold text-zinc-900 mt-0.5 block truncate">RuntimeBroker.exe</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Modest Academic Footer Line */}
              <div className="flex flex-col sm:flex-row items-center justify-between text-[11px] text-zinc-400 px-1 pt-1">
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
