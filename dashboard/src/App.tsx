import { Sidebar, type DashboardView } from './components/layout/Sidebar';
import { Topbar } from './components/layout/Topbar';
import { DashboardView as CampaignDashboardView } from './views/DashboardView';
import { HistoryView } from './views/HistoryView';
import { ScoreProgressionView, deriveStageOutcomes } from './views/ScoreProgressionView';
import { SkillsCatalogView } from './views/SkillsCatalogView';
import { ArtifactsView } from './views/ArtifactsView';
import { ArchitectureView } from './views/ArchitectureView';
import { HealthView } from './views/HealthView';
import { LandingPage } from './views/LandingPage';
import { CommandPalette } from './components/layout/CommandPalette';
import { useCampaignStore } from './store/campaignStore';
import { useAIWATFWebSocket } from './api/websocket';
import { useMemo, useEffect, useState } from 'react';
import clsx from 'clsx';
import type { WorkflowStep } from './types/workflow';

const DEFAULT_COMPLETED_STEPS: WorkflowStep[] = [
  { step_index: 0, name: 'Pre-flight', status: 'SUCCESS', duration_ms: 1100 },
  { step_index: 1, name: 'Goal', status: 'SUCCESS', duration_ms: 20 },
  { step_index: 2, name: 'Planning', status: 'SUCCESS', duration_ms: 2800 },
  { step_index: 3, name: 'Build', status: 'SUCCESS', duration_ms: 12400 },
  { step_index: 4, name: 'Deploy', status: 'SUCCESS', duration_ms: 2900 },
  { step_index: 5, name: 'Execute', status: 'SUCCESS', duration_ms: 4800 },
  { step_index: 6, name: 'Telemetry', status: 'SUCCESS', duration_ms: 6100 },
  { step_index: 7, name: 'Evaluate', status: 'SUCCESS', duration_ms: 3200 },
];

interface ToastItem {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning';
}

function App() {
  const { isConnected } = useAIWATFWebSocket();
  const [activeView, setActiveView] = useState<DashboardView>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const v = params.get('view');
      const validViews = ['dashboard', 'score', 'skills', 'history', 'artifacts', 'architecture', 'health'];
      if (v && validViews.includes(v)) {
        return v as DashboardView;
      }
      try {
        const saved = localStorage.getItem('aiwatf_active_view');
        if (saved && validViews.includes(saved)) {
          return saved as DashboardView;
        }
      } catch {
        /* ignore */
      }
    }
    return 'dashboard';
  });

  const [architectureTab, setArchitectureTab] = useState<'workflow' | 'logical' | 'topology'>(() => {
    if (typeof window !== 'undefined') {
      const t = new URLSearchParams(window.location.search).get('archTab');
      if (t === 'logical' || t === 'topology' || t === 'workflow') {
        return t;
      }
      try {
        const savedTab = localStorage.getItem('aiwatf_arch_tab');
        if (savedTab === 'logical' || savedTab === 'topology' || savedTab === 'workflow') {
          return savedTab;
        }
      } catch {
        /* ignore */
      }
    }
    return 'workflow';
  });

  const [showLanding, setShowLanding] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      // Explicit landing query parameter
      if (params.get('landing') === 'true') {
        return true;
      }
      if (
        params.get('view') ||
        params.get('state') ||
        params.get('preview') ||
        params.get('mock') ||
        window.location.hash === '#app'
      ) {
        return false;
      }
      // Check if user previously entered the workspace
      try {
        const inApp = localStorage.getItem('aiwatf_in_app');
        if (inApp === 'true') {
          return false;
        }
      } catch {
        /* ignore */
      }
    }
    return true;
  });

  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isPresentationMode, setIsPresentationMode] = useState(false);

  // Synchronize activeView & showLanding to URL and localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);

    if (showLanding) {
      try {
        localStorage.setItem('aiwatf_in_app', 'false');
      } catch {
        /* ignore */
      }
      url.searchParams.delete('view');
      url.searchParams.delete('archTab');
      if (window.location.hash === '#app') {
        url.hash = '';
      }
      try {
        window.history.replaceState(null, '', url.pathname + (url.search ? url.search : '') + url.hash);
      } catch {
        /* ignore */
      }
    } else {
      try {
        localStorage.setItem('aiwatf_in_app', 'true');
        localStorage.setItem('aiwatf_active_view', activeView);
        localStorage.setItem('aiwatf_arch_tab', architectureTab);
      } catch {
        /* ignore */
      }
      url.searchParams.set('view', activeView);
      if (activeView === 'architecture') {
        url.searchParams.set('archTab', architectureTab);
      } else {
        url.searchParams.delete('archTab');
      }
      url.searchParams.delete('landing');
      try {
        window.history.replaceState(null, '', url.pathname + url.search + url.hash);
      } catch {
        /* ignore */
      }
    }
  }, [showLanding, activeView, architectureTab]);

  useEffect(() => {
    const handleGlobalKeys = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((p) => !p);
      }
    };
    window.addEventListener('keydown', handleGlobalKeys);
    return () => window.removeEventListener('keydown', handleGlobalKeys);
  }, []);

  const {
    campaign,
    steps,
    reasoningEntries,
    securityEvents,
    scoreHistory,
    currentScorecard,
    selectedIteration,
    setCampaign,
    setSteps,
    addReasoningEntry,
    setSecurityEvents,
    addIterationRecord,
    setCurrentScorecard,
    setSelectedIteration,
    fetchSystemHealth,
    selectedSessionId,
    historicalSessionData,
    exitHistoricalSession,
  } = useCampaignStore();

  // Uptime counter
  const [uptimeSeconds, setUptimeSeconds] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setUptimeSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const formatUptime = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Toast notifications
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const addToast = (title: string, message: string, type: 'info' | 'success' | 'warning' = 'info') => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, title, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  };

  useEffect(() => {
    fetchSystemHealth();
  }, [fetchSystemHealth]);

  // Global Esc listener to exit historical session or iteration review
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedSessionId !== null) {
          exitHistoricalSession();
        } else if (selectedIteration !== null) {
          setSelectedIteration(null);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedSessionId, selectedIteration, exitHistoricalSession, setSelectedIteration]);

  // Check for review states requested by user: ?state=running, ?state=completed, or ?mock=true
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reviewState = params.get('state') || params.get('preview');

    if (params.get('mock') === 'true' || reviewState === 'mock') {
      useCampaignStore.getState().loadMockData();
      const iterParam = params.get('iter');
      if (iterParam) {
        setSelectedIteration(Number(iterParam));
      }
      return;
    }

    if (reviewState === 'running') {
      setCampaign({
        mode: 'live',
        current_iteration: 3,
        max_iterations: 10,
        target_score: 80.0,
        best_score: 64.5,
        is_running: true,
      });

      setSteps([
        { step_index: 0, name: 'Pre-flight', status: 'SUCCESS', duration_ms: 1200 },
        { step_index: 1, name: 'Goal', status: 'SUCCESS', duration_ms: 15 },
        { step_index: 2, name: 'Planning', status: 'SUCCESS', duration_ms: 3100 },
        { step_index: 3, name: 'Build', status: 'RUNNING', duration_ms: 8500 },
        { step_index: 4, name: 'Deploy', status: 'PENDING' },
        { step_index: 5, name: 'Execute', status: 'PENDING' },
        { step_index: 6, name: 'Telemetry', status: 'PENDING' },
        { step_index: 7, name: 'Evaluate', status: 'PENDING' },
      ]);

      addIterationRecord({
        iteration: 1,
        selected_tactic: 'SLOT_1_01',
        mutated_slot: 'slot_1',
        slot_configuration: {
          slot_1: 'SLOT_1_01',
          slot_2: 'SLOT_2_01',
          slot_3: 'SLOT_3_01',
          slot_4: 'SLOT_4_01',
        },
        scorecard: {
          static_evasion_score: 60.0,
          behavioral_stealth_score: 40.0,
          callback_stability_score: 50.0,
          total_weighted_score: 45.0,
        },
        time_to_detect_seconds: 3.5,
        classification_status: 'Early_Terminated',
      } as any);

      addIterationRecord({
        iteration: 2,
        selected_tactic: 'SLOT_3_02',
        mutated_slot: 'slot_3',
        slot_configuration: {
          slot_1: 'SLOT_1_01',
          slot_2: 'SLOT_2_01',
          slot_3: 'SLOT_3_02',
          slot_4: 'SLOT_4_01',
        },
        scorecard: {
          static_evasion_score: 75.0,
          behavioral_stealth_score: 65.0,
          callback_stability_score: 70.0,
          total_weighted_score: 64.5,
        },
        time_to_detect_seconds: 7.2,
        classification_status: 'Partial_Success',
      } as any);

      setCurrentScorecard({
        static_evasion_score: 78.0,
        behavioral_stealth_score: 70.0,
        callback_stability_score: 75.0,
        total_weighted_score: 71.2,
      });

      addReasoningEntry({
        id: 'mock-reasoning-3',
        thought_process: 'Early Bird APC né tránh Event 10 bằng cách xếp hàng luồng trước khi tiến trình chạy',
        iteration: 3,
        phase: 'planning',
        prompt_preview: 'Phân tích điểm nghẽn Sysmon Event 10 (Remote Process Memory Handle)',
        response_preview: '<think>\nQuan sát kết quả vòng lặp 2: Điểm số đã tăng từ 45.0 lên 64.5 nhờ kỹ thuật SLOT_3_02 (Direct Syscall). Tuy nhiên, nhật ký Sysmon Event 10 vẫn ghi nhận cảnh báo khi inject vào RuntimeBroker.exe.\n\nNhóm nghiên cứu quyết định kích hoạt SLOT_4_04 (Early Bird APC Injection). Bằng cách khởi tạo tiến trình đích ở trạng thái SUSPENDED, shellcode được ghi vào hàng đợi APC trước khi luồng chính bắt đầu, giúp vượt qua cơ chế hook kiểm tra bộ nhớ của EDR.\n</think>\n\nĐề xuất: Lựa chọn SLOT_4_04 (Early Bird APC) cho Vòng 3.',
        timestamp: new Date().toISOString(),
        ucb_result: {
          selected_tactic: 'SLOT_4_04',
          mutated_slot: 'slot_4',
          predicted_bottleneck: 'process_injection',
          reasoning_notes: 'Early Bird APC né tránh Event 10 bằng cách xếp hàng luồng trước khi tiến trình chạy',
          candidates_ranking: [
            { tactic_id: 'SLOT_4_04', ucb_score: 0.884, visits: 2, estimated_value: 0.72 },
            { tactic_id: 'SLOT_4_02', ucb_score: 0.812, visits: 3, estimated_value: 0.65 },
            { tactic_id: 'SLOT_4_01', ucb_score: 0.620, visits: 4, estimated_value: 0.45 },
          ],
        } as any,
      } as any);

      setSecurityEvents([
        {
          event_id: 'SYSMON-1',
          timestamp: Date.now() / 1000 - 30,
          event_type: 'ProcessCreate',
          rule_name: 'Sysmon ID 1: Khởi tạo tiến trình con msbuild.exe trong quá trình biên dịch MSVC',
          source: 'Sysmon',
          details: { rule_level: 2 },
        },
        {
          event_id: 'WAZUH-LOG-01',
          timestamp: Date.now() / 1000 - 15,
          event_type: 'FileIntegrity',
          rule_name: 'Wazuh Agent: Đã nhận diện tệp payload_iter3.exe tại staging directory',
          source: 'Wazuh',
          details: { rule_level: 2 },
        },
      ]);
    } else if (reviewState === 'completed') {
      setCampaign({
        mode: 'live',
        current_iteration: 5,
        max_iterations: 10,
        target_score: 80.0,
        best_score: 84.2,
        is_running: false,
      });

      setSteps(DEFAULT_COMPLETED_STEPS);

      addIterationRecord({
        iteration: 1,
        selected_tactic: 'SLOT_1_01',
        mutated_slot: 'slot_1',
        slot_configuration: {
          slot_1: 'SLOT_1_01',
          slot_2: 'SLOT_2_01',
          slot_3: 'SLOT_3_01',
          slot_4: 'SLOT_4_01',
        },
        scorecard: {
          static_evasion_score: 55.0,
          behavioral_stealth_score: 40.0,
          callback_stability_score: 45.0,
          total_weighted_score: 42.5,
        },
        time_to_detect_seconds: 3.2,
        classification_status: 'Early_Terminated',
      } as any);

      addIterationRecord({
        iteration: 2,
        selected_tactic: 'SLOT_3_02',
        mutated_slot: 'slot_3',
        slot_configuration: {
          slot_1: 'SLOT_1_01',
          slot_2: 'SLOT_2_01',
          slot_3: 'SLOT_3_02',
          slot_4: 'SLOT_4_01',
        },
        scorecard: {
          static_evasion_score: 70.0,
          behavioral_stealth_score: 60.0,
          callback_stability_score: 65.0,
          total_weighted_score: 61.2,
        },
        time_to_detect_seconds: 7.1,
        classification_status: 'Partial_Success',
      } as any);

      addIterationRecord({
        iteration: 3,
        selected_tactic: 'SLOT_4_04',
        mutated_slot: 'slot_4',
        slot_configuration: {
          slot_1: 'SLOT_1_01',
          slot_2: 'SLOT_2_01',
          slot_3: 'SLOT_3_02',
          slot_4: 'SLOT_4_04',
        },
        scorecard: {
          static_evasion_score: 75.0,
          behavioral_stealth_score: 72.0,
          callback_stability_score: 75.0,
          total_weighted_score: 72.0,
        },
        time_to_detect_seconds: 14.8,
        classification_status: 'Partial_Success',
      } as any);

      addIterationRecord({
        iteration: 4,
        selected_tactic: 'SLOT_2_02',
        mutated_slot: 'slot_2',
        slot_configuration: {
          slot_1: 'SLOT_1_01',
          slot_2: 'SLOT_2_02',
          slot_3: 'SLOT_3_02',
          slot_4: 'SLOT_4_04',
        },
        scorecard: {
          static_evasion_score: 82.0,
          behavioral_stealth_score: 78.0,
          callback_stability_score: 80.0,
          total_weighted_score: 78.5,
        },
        time_to_detect_seconds: 28.5,
        classification_status: 'Callback_Established',
      } as any);

      addIterationRecord({
        iteration: 5,
        selected_tactic: 'SLOT_1_04',
        mutated_slot: 'slot_1',
        slot_configuration: {
          slot_1: 'SLOT_1_04',
          slot_2: 'SLOT_2_02',
          slot_3: 'SLOT_3_02',
          slot_4: 'SLOT_4_04',
        },
        scorecard: {
          static_evasion_score: 88.0,
          behavioral_stealth_score: 84.0,
          callback_stability_score: 85.0,
          total_weighted_score: 84.2,
        },
        time_to_detect_seconds: null,
        classification_status: 'Callback_Established',
      } as any);

      setCurrentScorecard({
        static_evasion_score: 88.0,
        behavioral_stealth_score: 84.0,
        callback_stability_score: 85.0,
        total_weighted_score: 84.2,
      });

      addReasoningEntry({
        id: 'mock-reasoning-5',
        thought_process: 'Tối ưu hóa entropy và tên section PE',
        iteration: 5,
        phase: 'planning',
        prompt_preview: 'Tối ưu hóa chữ ký tĩnh và entropy phần header cho vòng 5',
        response_preview: '<think>\nĐánh giá kết quả vòng 4: Điểm số đạt 78.5/80. Cần thêm một bước đột phá ở Slot 1 để vượt ngưỡng hội tụ 80 điểm.\n\nLựa chọn SLOT_1_04 (Section Renaming & Low Entropy Padding) để giảm thiểu phân tích tĩnh từ Windows Defender.\n</think>\n\nQuyết định: Hoàn thiện cấu hình 4 slot tối ưu cho đợt tấn công kiểm thử cuối.',
        timestamp: new Date().toISOString(),
        ucb_result: {
          selected_tactic: 'SLOT_1_04',
          mutated_slot: 'slot_1',
          predicted_bottleneck: 'static_signature',
          reasoning_notes: 'Tối ưu hóa entropy và tên section PE',
          candidates_ranking: [
            { tactic_id: 'SLOT_1_04', ucb_score: 0.942, visits: 3, estimated_value: 0.85 },
            { tactic_id: 'SLOT_1_02', ucb_score: 0.810, visits: 2, estimated_value: 0.70 },
          ],
        } as any,
      } as any);

      setSecurityEvents([
        {
          event_id: 'MSF-SESSION-05',
          timestamp: Date.now() / 1000 - 15,
          event_type: 'CallbackEstablished',
          rule_name: 'MSF Meterpreter: Reverse TCP session opened on 192.168.152.10:4444 (Latency: 1.4s)',
          source: 'Sysmon',
          details: { rule_level: 2 },
        },
        {
          event_id: 'SYSMON-1',
          timestamp: Date.now() / 1000 - 35,
          event_type: 'ProcessCreate',
          rule_name: 'Sysmon ID 1: Clean process spawn under RuntimeBroker.exe via Indirect Syscall',
          source: 'Sysmon',
          details: { rule_level: 1 },
        },
        {
          event_id: 'WAZUH-FIM-OK',
          timestamp: Date.now() / 1000 - 60,
          event_type: 'Syscheck',
          rule_name: 'Wazuh Agent: Memory integrity check clean, zero DLL hook tampering alerted',
          source: 'Wazuh',
          details: { rule_level: 2 },
        },
      ]);
    }
  }, []);

  // Check if user is inspecting a past session
  const isHistoricalSession = Boolean(selectedSessionId && historicalSessionData);
  const effectiveCampaign = isHistoricalSession && historicalSessionData ? historicalSessionData.campaign : campaign;
  const effectiveScoreHistory = isHistoricalSession && historicalSessionData ? historicalSessionData.score_history : scoreHistory;
  const effectiveReasoningEntries = isHistoricalSession && historicalSessionData ? historicalSessionData.reasoning_entries : reasoningEntries;
  const effectiveSecurityEvents = isHistoricalSession && historicalSessionData ? historicalSessionData.recent_events : securityEvents;
  const effectiveCurrentScorecard = isHistoricalSession && historicalSessionData ? (historicalSessionData.current_scorecard || null) : currentScorecard;
  const effectiveSteps = isHistoricalSession && historicalSessionData ? historicalSessionData.steps : steps;

  // Selected past iteration record
  const selectedRecord = useMemo(() => {
    if (selectedIteration === null) return null;
    return effectiveScoreHistory.find((r) => r.iteration === selectedIteration) || null;
  }, [effectiveScoreHistory, selectedIteration]);

  const latestRecordedIteration = useMemo(() => {
    if (effectiveScoreHistory.length === 0) return 1;
    return effectiveScoreHistory[effectiveScoreHistory.length - 1].iteration;
  }, [effectiveScoreHistory]);

  const activeIteration = useMemo(() => {
    if (selectedIteration !== null) return selectedIteration;
    if (effectiveCampaign.is_running) return effectiveCampaign.current_iteration || 1;
    return effectiveCampaign.current_iteration > 0 ? effectiveCampaign.current_iteration : latestRecordedIteration;
  }, [selectedIteration, effectiveCampaign.is_running, effectiveCampaign.current_iteration, latestRecordedIteration]);

  const activeScorecard = useMemo(() => {
    if (selectedRecord) return selectedRecord.scorecard;
    if (effectiveCurrentScorecard) return effectiveCurrentScorecard;
    if (effectiveScoreHistory.length > 0) {
      return effectiveScoreHistory[effectiveScoreHistory.length - 1].scorecard;
    }
    return null;
  }, [selectedRecord, effectiveCurrentScorecard, effectiveScoreHistory]);

  const activeSteps = useMemo(() => {
    if (selectedIteration !== null) {
      if (selectedRecord?.steps && selectedRecord.steps.length > 0) {
        return selectedRecord.steps.map((s) => (s.status === 'RUNNING' ? { ...s, status: 'SUCCESS' as const } : s));
      }
      return DEFAULT_COMPLETED_STEPS;
    }
    // Live mode:
    if (!effectiveCampaign.is_running) {
      const allPending = effectiveSteps.every((s) => s.status === 'PENDING');
      if (allPending && effectiveScoreHistory.length > 0) {
        const lastRecord = effectiveScoreHistory[effectiveScoreHistory.length - 1];
        if (lastRecord?.steps && lastRecord.steps.length > 0) {
          return lastRecord.steps.map((s) => (s.status === 'RUNNING' ? { ...s, status: 'SUCCESS' as const } : s));
        }
        return DEFAULT_COMPLETED_STEPS;
      }
    }
    return effectiveSteps;
  }, [selectedRecord, selectedIteration, effectiveSteps, effectiveCampaign.is_running, effectiveScoreHistory]);

  const activeEvents = useMemo(() => {
    if (selectedIteration !== null) {
      if (selectedRecord?.events && selectedRecord.events.length > 0) {
        return selectedRecord.events;
      }
      const matching = effectiveSecurityEvents.filter((e) => (e as any).iteration === selectedIteration);
      if (matching.length > 0) return matching;

      const hasIterTags = effectiveSecurityEvents.some((e) => (e as any).iteration !== undefined);
      if (!hasIterTags && selectedIteration === latestRecordedIteration) {
        return effectiveSecurityEvents;
      }
      return [];
    }

    // In Live mode:
    const hasIterTags = effectiveSecurityEvents.some((e) => (e as any).iteration !== undefined);
    if (hasIterTags) {
      return effectiveSecurityEvents.filter((e) => (e as any).iteration === activeIteration);
    }
    return effectiveSecurityEvents;
  }, [selectedIteration, selectedRecord, effectiveSecurityEvents, activeIteration, latestRecordedIteration]);

  const activeSlotConfig = useMemo(() => {
    if (selectedRecord?.slot_configuration) {
      return selectedRecord.slot_configuration;
    }
    if (activeIteration > 0) {
      const matchingRecord = effectiveScoreHistory.find((r) => r.iteration === activeIteration);
      if (matchingRecord?.slot_configuration) {
        return matchingRecord.slot_configuration;
      }
      const lastRecord = [...effectiveScoreHistory].reverse()[0];
      if (lastRecord?.slot_configuration) {
        return lastRecord.slot_configuration;
      }
    }
    return undefined;
  }, [selectedRecord, effectiveScoreHistory, activeIteration]);

  const activeMutatedSlot = useMemo(() => {
    if (selectedRecord?.mutated_slot) {
      return selectedRecord.mutated_slot;
    }
    if (activeIteration > 0) {
      const matchingRecord = effectiveScoreHistory.find((r) => r.iteration === activeIteration);
      if (matchingRecord?.mutated_slot) {
        return matchingRecord.mutated_slot;
      }
      const lastRecord = [...effectiveScoreHistory].reverse()[0];
      if (lastRecord?.mutated_slot) {
        return lastRecord.mutated_slot;
      }
    }
    return undefined;
  }, [selectedRecord, effectiveScoreHistory, activeIteration]);

  const previousSlotConfig = useMemo(() => {
    if (activeIteration <= 1) return undefined;
    const prevRecord = effectiveScoreHistory.find((r) => r.iteration === activeIteration - 1);
    return prevRecord?.slot_configuration;
  }, [effectiveScoreHistory, activeIteration]);

  const activeClassificationStatus = useMemo(() => {
    if (selectedRecord?.classification_status) return selectedRecord.classification_status;
    const matchingRecord = effectiveScoreHistory.find((r) => r.iteration === activeIteration);
    return matchingRecord?.classification_status;
  }, [selectedRecord, effectiveScoreHistory, activeIteration]);

  // Per-stage checkpoint outcomes (PASSED/FAILED/SKIPPED/ABORTED/NOT_REACHED)
  // từ payload stdout — nguồn minh bạch cho biết slot nào pass/fail/skip.
  const activeStageInfo = useMemo(() => {
    const pick = (r?: (typeof effectiveScoreHistory)[number] | null) => {
      if (!r || (!r.scorecard && !r.classification_status && !r.stage_outcomes)) return undefined;
      return r.stage_outcomes && Object.keys(r.stage_outcomes).length > 0
        ? { outcomes: r.stage_outcomes, locked: r.locked_slots ?? [] }
        : { outcomes: deriveStageOutcomes(r), locked: r.locked_slots ?? [] };
    };
    const direct = pick(selectedRecord ?? undefined);
    if (direct) return direct;
    const matching = effectiveScoreHistory.find((r) => r.iteration === activeIteration);
    const fromMatching = pick(matching);
    if (fromMatching) return fromMatching;

    // Vòng hiện tại đang chạy hoặc mới bắt đầu (chưa có kết quả scorecard):
    // Các stage chưa chạy phải hiển thị NOT_REACHED (trừ các slot đã được khóa trước đó)
    const prevLocked = effectiveScoreHistory.length > 0
      ? [...effectiveScoreHistory].reverse()[0]?.locked_slots ?? []
      : [];
    const pendingOutcomes: Record<string, string> = {
      STAGE_1: prevLocked.includes('slot_1') ? 'PASSED' : 'NOT_REACHED',
      STAGE_2: prevLocked.includes('slot_2') ? 'PASSED' : 'NOT_REACHED',
      STAGE_3: prevLocked.includes('slot_3') ? 'PASSED' : 'NOT_REACHED',
      STAGE_4: prevLocked.includes('slot_4') ? 'PASSED' : 'NOT_REACHED',
    };
    return { outcomes: pendingOutcomes, locked: prevLocked };
  }, [selectedRecord, effectiveScoreHistory, activeIteration]);

  const activeBottleneckSlot = useMemo(() => {
    // 1. Ưu tiên số 1: Thông tin bottleneck_slot hoặc failure_slot chính xác từ backend
    const rec = selectedRecord || effectiveScoreHistory.find((r) => r.iteration === activeIteration);
    if (rec?.bottleneck_slot) {
      return rec.bottleneck_slot;
    }
    if (rec?.state_update?.failure_slot) {
      return rec.state_update.failure_slot;
    }

    const locked = activeStageInfo?.locked || [];
    const outcomes = activeStageInfo?.outcomes || {};

    // 2. Suy luận từ các cảnh báo telemetry trong activeEvents có tính đến các slot đã bị khóa
    for (const e of activeEvents) {
      const id = String(e.event_id || '').toUpperCase().trim();
      const rule = String(e.rule_name || '').toLowerCase();
      // Defender Threat detections: 1116 (Phát hiện) và 1117 (Hành động cách ly/xóa)
      if (id.includes('1116') || id.includes('1117') || rule.includes('signature') || rule.includes('virus:win32')) {
        if (rule.includes('amsi') || rule.includes('etw') || rule.includes('tampering')) {
          if (!locked.includes('slot_2')) return 'slot_2';
        }
        // Nếu slot 1 chưa locked và chưa pass stage 1 -> chữ ký tĩnh (Slot 1)
        if (!locked.includes('slot_1') && outcomes.STAGE_1 !== 'PASSED') {
          return 'slot_1';
        }
        // Nếu slot 1 đã pass/locked mà Defender can thiệp lúc runtime -> nghẽn ở slot 4 (injection/runtime)
        if (!locked.includes('slot_4')) {
          return 'slot_4';
        }
      }
      if (rule.includes('amsi') || rule.includes('etw') || rule.includes('tampering')) {
        if (!locked.includes('slot_2')) return 'slot_2';
      }
      if (rule.includes('syscall') || rule.includes('ntdll') || rule.includes('hook')) {
        if (!locked.includes('slot_3')) return 'slot_3';
      }
      if (id === '8' || id === '10' || id.includes('SYSMON-8') || id.includes('SYSMON-10') || rule.includes('createremotethread') || rule.includes('processaccess')) {
        if (!locked.includes('slot_4')) return 'slot_4';
      }
    }

    // 3. Fallback dựa trên checkpoint outcomes: slot nào thất bại hoặc slot tiếp theo chưa pass
    if (outcomes.STAGE_4 === 'FAILED' || (outcomes.STAGE_3 === 'PASSED' && !locked.includes('slot_4'))) {
      return 'slot_4';
    }
    if (outcomes.STAGE_3 === 'FAILED' || (outcomes.STAGE_2 === 'PASSED' && !locked.includes('slot_3'))) {
      return 'slot_3';
    }
    if (outcomes.STAGE_2 === 'FAILED' || (outcomes.STAGE_1 === 'PASSED' && !locked.includes('slot_2'))) {
      return 'slot_2';
    }
    if (outcomes.STAGE_1 === 'FAILED' && !locked.includes('slot_1')) {
      return 'slot_1';
    }

    return undefined;
  }, [activeEvents, selectedRecord, effectiveScoreHistory, activeIteration, activeStageInfo]);

  const completedIterations = useMemo(() => {
    return effectiveScoreHistory.map((r) => r.iteration).sort((a, b) => a - b);
  }, [effectiveScoreHistory]);

  const isCampaignActiveOrInspecting = Boolean(
    effectiveCampaign.current_iteration > 0 || selectedIteration !== null || effectiveCampaign.is_running
  );

  const hasC2Established = Boolean(
    isCampaignActiveOrInspecting &&
    (selectedRecord
      ? selectedRecord.classification_status === 'Callback_Established'
      : (activeScorecard?.callback_stability_score !== undefined &&
         activeScorecard.callback_stability_score >= 50 &&
         (effectiveCampaign.is_running || activeEvents.some((e) => e.event_type === 'CallbackEstablished' || e.source?.toLowerCase().includes('c2') || String(e.rule_name).toLowerCase().includes('session opened')))))
  );

  if (showLanding) {
    return (
      <LandingPage
        onOpenDashboard={() => {
          setShowLanding(false);
          setActiveView('dashboard');
        }}
        onOpenArchitecture={(tab = 'workflow') => {
          setShowLanding(false);
          setArchitectureTab(tab);
          setActiveView('architecture');
        }}
      />
    );
  }

  return (
    <div
      className={clsx(
        'h-screen flex bg-white text-zinc-900 font-sans overflow-hidden antialiased',
        isPresentationMode && 'presentation-mode text-[14.5px]'
      )}
    >
      {/* ⌘K Command Palette Modal */}
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        onSelectView={setActiveView}
        onSelectIteration={setSelectedIteration}
        onSelectArchitectureTab={(tab) => setArchitectureTab(tab)}
        isPresentationMode={isPresentationMode}
        onTogglePresentationMode={() => setIsPresentationMode((p) => !p)}
        onLaunchCampaign={() => {
          useCampaignStore.getState().startCampaign();
        }}
      />

      {/* 1. Left Sidebar (Fixed 232px, bg-[#F8F9FA], border-r border-zinc-200) */}
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        isRunning={campaign.is_running}
        currentIteration={effectiveCampaign.current_iteration}
        bestScore={effectiveCampaign.best_score}
        targetScore={effectiveCampaign.target_score}
        isConnected={isConnected || Boolean(new URLSearchParams(window.location.search).get('state') || new URLSearchParams(window.location.search).get('preview'))}
        onReturnLanding={() => setShowLanding(true)}
        isPresentationMode={isPresentationMode}
      />

      {/* 2. Main Workspace Canvas */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-white overflow-hidden">
        {/* Global Topbar (48px, border-b border-zinc-200 bg-white) */}
        <Topbar
          activeView={activeView}
          completedIterations={completedIterations}
          selectedIteration={selectedIteration}
          onSelectIteration={setSelectedIteration}
          hasC2Established={hasC2Established}
          uptimeSeconds={uptimeSeconds}
          formatUptime={formatUptime}
          onAddToast={addToast}
          isPresentationMode={isPresentationMode}
          onTogglePresentationMode={() => setIsPresentationMode((p) => !p)}
          onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
        />

        {/* Historical Session Inspection Banner */}
        {isHistoricalSession && (
          <div className="h-8 bg-zinc-900 text-white px-4 flex items-center justify-between text-xs border-b border-zinc-800 shrink-0">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-400" />
              <span className="font-mono text-zinc-200">Đang xem lại phiên lịch sử: {selectedSessionId}</span>
              <span className="text-zinc-400 font-mono text-[11px]">
                ({effectiveScoreHistory.length} vòng • Điểm cao nhất: {effectiveCampaign.best_score?.toFixed(1) || '0.0'} đ)
              </span>
            </div>
            <button
              type="button"
              onClick={exitHistoricalSession}
              className="text-xs text-zinc-300 hover:text-white font-medium cursor-pointer"
            >
              Thoát xem lại (Esc)
            </button>
          </div>
        )}

        {/* Dynamic Workspace View Container */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0 bg-white overflow-hidden">
          {activeView === 'dashboard' && (
            <CampaignDashboardView
              activeSteps={activeSteps}
              activeIteration={activeIteration}
              maxIterations={effectiveCampaign.max_iterations}
              slotConfig={activeSlotConfig}
              previousSlotConfig={previousSlotConfig}
              mutatedSlot={activeMutatedSlot}
              bottleneckSlot={activeBottleneckSlot}
              activeEvents={activeEvents}
              reasoningEntries={effectiveReasoningEntries}
              currentScorecard={activeScorecard}
              targetScore={effectiveCampaign.target_score}
              hasC2Established={hasC2Established}
              isRunning={effectiveCampaign.is_running}
              classificationStatus={activeClassificationStatus}
              stageOutcomes={activeStageInfo?.outcomes}
              lockedSlots={activeStageInfo?.locked}
              isHistorical={selectedIteration !== null}
            />
          )}

          {activeView === 'score' && (
            <ScoreProgressionView
              history={effectiveScoreHistory}
              currentScorecard={activeScorecard}
              targetScore={effectiveCampaign.target_score}
              bestScore={effectiveCampaign.best_score > 0 ? effectiveCampaign.best_score : undefined}
              currentIteration={activeIteration}
              isRunning={campaign.is_running}
              selectedIteration={selectedIteration}
              onSelectIteration={setSelectedIteration}
            />
          )}

          {activeView === 'skills' && (
            <SkillsCatalogView />
          )}

          {activeView === 'history' && (
            <HistoryView
              onInspectSession={() => {
                setActiveView('dashboard');
              }}
            />
          )}

          {/* Persistent Artifacts View - Kept mounted to prevent reload flicker */}
          <div className={clsx('flex-1 min-h-0 h-full', activeView === 'artifacts' ? 'flex flex-col' : 'hidden')}>
            <ArtifactsView />
          </div>

          {activeView === 'architecture' && (
            <ArchitectureView
              initialTab={architectureTab}
              onTabChange={(tab) => setArchitectureTab(tab)}
            />
          )}

          {activeView === 'health' && (
            <HealthView />
          )}
        </main>
      </div>

      {/* Toast Notification Overlay */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm pointer-events-none">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="bg-zinc-900 text-white border border-zinc-700 px-3.5 py-2.5 rounded-md shadow-lg pointer-events-auto text-xs animate-in slide-in-from-bottom-2 duration-150"
            >
              <div className="font-semibold text-zinc-100">{toast.title}</div>
              <div className="text-zinc-300 mt-0.5">{toast.message}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default App;
