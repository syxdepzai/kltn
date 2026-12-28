import { Sidebar, type DashboardView } from './components/layout/Sidebar';
import { Topbar } from './components/layout/Topbar';
import { ReportCaptureBar } from './components/layout/ReportCaptureBar';
import { DashboardView as CampaignDashboardView } from './views/DashboardView';
import { HistoryView } from './views/HistoryView';
import { ScoreProgressionView } from './views/ScoreProgressionView';
import { SkillsCatalogView } from './views/SkillsCatalogView';
import { ArtifactsView } from './views/ArtifactsView';
import { ArchitectureView } from './views/ArchitectureView';
import { HealthView } from './views/HealthView';
import { LandingPage } from './views/LandingPage';
import { CommandPalette } from './components/layout/CommandPalette';
import { useCampaignStore } from './store/campaignStore';
import { useReportModeStore, isA4Url, A4_WIDTH_PX, A4_ROOT_FONT_PX } from './store/reportModeStore';
import { useAIWATFWebSocket } from './api/websocket';
import { deriveStageOutcomes } from './utils/stageOutcomes';
import { DEFAULT_COMPLETED_STEPS, applyPreviewState } from './mocks/previewFixtures';
import { useMemo, useEffect, useState, useRef } from 'react';
import clsx from 'clsx';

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
      if (params.get('landing') === 'true') {
        return true;
      }
      if (
        isA4Url(window.location) ||
        params.get('view') ||
        params.get('state') ||
        params.get('preview') ||
        params.get('mock') ||
        window.location.hash === '#app'
      ) {
        return false;
      }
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
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  const {
    isA4Mode,
    setA4Mode,
    a4Width,
    a4FontScale,
    a4CleanCapture,
    a4FitScreen,
  } = useReportModeStore();

  const a4BarRef = useRef<HTMLDivElement>(null);
  const a4FrameRef = useRef<HTMLDivElement>(null);
  const [a4FitMetrics, setA4FitMetrics] = useState<{ scale: number; heightPx: number | null }>({
    scale: 1,
    heightPx: null,
  });

  // Sync root presentation-mode and A4 capture scaling classes on <html>
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.classList.toggle('presentation-mode', isPresentationMode && !isA4Mode);
    root.classList.toggle('a4-capture-mode', isA4Mode);
    root.classList.toggle('a4-clean-capture', isA4Mode && a4CleanCapture);
    if (isA4Mode) {
      root.style.setProperty('--a4-root-font-size', `${A4_ROOT_FONT_PX[a4FontScale]}px`);
    } else {
      root.style.removeProperty('--a4-root-font-size');
    }
    return () => {
      root.classList.remove('presentation-mode', 'a4-capture-mode', 'a4-clean-capture');
      root.style.removeProperty('--a4-root-font-size');
    };
  }, [isPresentationMode, isA4Mode, a4FontScale, a4CleanCapture]);

  // Synchronize activeView, showLanding & a4 mode to URL and localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);

    if (showLanding) {
      try {
        localStorage.setItem('aiwatf_in_app', 'false');
      } catch {
        /* ignore */
      }
      if (/^\/a4\/?$/i.test(url.pathname)) {
        url.pathname = '/';
      }
      url.searchParams.delete('view');
      url.searchParams.delete('archTab');
      url.searchParams.delete('a4');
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
      if (isA4Mode) {
        url.pathname = '/a4';
      } else if (/^\/a4\/?$/i.test(url.pathname)) {
        url.pathname = '/';
      }
      url.searchParams.delete('a4');
      url.searchParams.delete('landing');
      try {
        window.history.replaceState(null, '', url.pathname + url.search + url.hash);
      } catch {
        /* ignore */
      }
    }
  }, [showLanding, activeView, architectureTab, isA4Mode]);

  useEffect(() => {
    const handlePopState = () => {
      const a4Active = isA4Url(window.location);
      setA4Mode(a4Active);
      if (a4Active) {
        setShowLanding(false);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [setA4Mode]);

  // Global keyboard shortcuts: Ctrl/Cmd+K (Command Palette) & Ctrl/Cmd+B (Sidebar toggle)
  useEffect(() => {
    const handleGlobalKeys = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((p) => !p);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b' && !isEditable && !showLanding) {
        e.preventDefault();
        if (window.innerWidth < 768) {
          setIsMobileSidebarOpen((p) => !p);
        } else {
          setSidebarCollapsed((p) => !p);
        }
      }
    };
    window.addEventListener('keydown', handleGlobalKeys);
    return () => window.removeEventListener('keydown', handleGlobalKeys);
  }, [showLanding]);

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

  useEffect(() => {
    if (!isA4Mode || !a4FitScreen) return;

    const updateScale = () => {
      const el = a4FrameRef.current;
      if (!el) return;
      const contentH = el.scrollHeight;
      const contentW = el.scrollWidth || A4_WIDTH_PX[a4Width];
      const barH = a4BarRef.current?.offsetHeight ?? 44;
      // 16px py-2 padding + 4px safety margin prevents fractional 1-3px body scrollbars
      const availH = Math.max(300, window.innerHeight - barH - 20);
      const availW = Math.max(320, window.innerWidth - 28);
      const nextScale = Math.min(1, availH / contentH, availW / contentW);
      setA4FitMetrics({
        scale: nextScale,
        heightPx: nextScale < 0.999 ? Math.ceil(contentH * nextScale) : null,
      });
    };

    const rafId = requestAnimationFrame(updateScale);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateScale) : null;
    if (ro && a4FrameRef.current) {
      ro.observe(a4FrameRef.current);
    }
    if (ro && a4BarRef.current) {
      ro.observe(a4BarRef.current);
    }
    window.addEventListener('resize', updateScale);
    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', updateScale);
    };
  }, [isA4Mode, a4FitScreen, a4Width, a4FontScale, activeView, selectedIteration, selectedSessionId]);

  const effectiveA4Scale = isA4Mode && a4FitScreen ? a4FitMetrics.scale : 1;
  const effectiveA4HeightPx = isA4Mode && a4FitScreen ? a4FitMetrics.heightPx : null;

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
      if (e.key === 'Escape' && !isCommandPaletteOpen && !isMobileSidebarOpen) {
        if (selectedSessionId !== null) {
          exitHistoricalSession();
        } else if (selectedIteration !== null) {
          setSelectedIteration(null);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    selectedSessionId,
    selectedIteration,
    isCommandPaletteOpen,
    isMobileSidebarOpen,
    exitHistoricalSession,
    setSelectedIteration,
  ]);

  // Review states requested via URL query: ?state=running, ?state=completed, or ?mock=true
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

    if (reviewState === 'running' || reviewState === 'completed') {
      applyPreviewState(reviewState, {
        setCampaign,
        setSteps,
        addIterationRecord,
        setCurrentScorecard,
        addReasoningEntry,
        setSecurityEvents,
      });
    }
    // Run once on initial mount for URL preview parameters
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isHistoricalSession = Boolean(selectedSessionId && historicalSessionData);
  const effectiveCampaign = isHistoricalSession && historicalSessionData ? historicalSessionData.campaign : campaign;
  const effectiveScoreHistory = isHistoricalSession && historicalSessionData ? historicalSessionData.score_history : scoreHistory;
  const effectiveReasoningEntries = isHistoricalSession && historicalSessionData ? historicalSessionData.reasoning_entries : reasoningEntries;
  const effectiveSecurityEvents = isHistoricalSession && historicalSessionData ? historicalSessionData.recent_events : securityEvents;
  const effectiveCurrentScorecard = isHistoricalSession && historicalSessionData ? (historicalSessionData.current_scorecard || null) : currentScorecard;
  const effectiveSteps = isHistoricalSession && historicalSessionData ? historicalSessionData.steps : steps;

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
    const rec = selectedRecord || effectiveScoreHistory.find((r) => r.iteration === activeIteration);
    const locked = activeStageInfo?.locked || [];
    const outcomes = activeStageInfo?.outcomes || {};

    const totalScore = rec?.scorecard?.total_weighted_score ?? activeScorecard?.total_weighted_score ?? 0;
    const callbackScore = rec?.scorecard?.callback_stability_score ?? activeScorecard?.callback_stability_score ?? 0;
    const targetScore = effectiveCampaign.target_score || 80;
    const status = rec?.classification_status || activeClassificationStatus || '';

    // Passed campaigns (Callback_Established / score >= target with stable C2) never have a bottleneck,
    // even if backend telemetry_engine flagged a SKIPPED vanilla slot (e.g. KB1 baseline).
    if (
      (status === 'Callback_Established' && (totalScore >= targetScore || callbackScore >= 80)) ||
      (totalScore >= targetScore && callbackScore >= 80 && outcomes.STAGE_4 === 'PASSED')
    ) {
      return undefined;
    }

    if (rec?.bottleneck_slot) {
      return rec.bottleneck_slot;
    }
    if (rec?.state_update?.failure_slot) {
      return rec.state_update.failure_slot;
    }

    for (const e of activeEvents) {
      const id = String(e.event_id || '').toUpperCase().trim();
      const rule = String(e.rule_name || '').toLowerCase();
      if (id.includes('1116') || id.includes('1117') || rule.includes('signature') || rule.includes('virus:win32')) {
        if (rule.includes('amsi') || rule.includes('etw') || rule.includes('tampering')) {
          if (!locked.includes('slot_2')) return 'slot_2';
        }
        if (!locked.includes('slot_1') && outcomes.STAGE_1 !== 'PASSED') {
          return 'slot_1';
        }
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
  }, [
    activeEvents,
    selectedRecord,
    effectiveScoreHistory,
    activeIteration,
    activeStageInfo,
    activeScorecard,
    effectiveCampaign.target_score,
    activeClassificationStatus,
  ]);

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

  const workspaceContent = (
    <main
      className={clsx(
        'flex-1 flex flex-col min-w-0 bg-white dark:bg-[#09090B]',
        isA4Mode ? 'overflow-visible' : 'min-h-0 overflow-hidden'
      )}
    >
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

      {activeView === 'skills' && <SkillsCatalogView />}

      {activeView === 'history' && (
        <HistoryView
          onInspectSession={() => {
            setActiveView('dashboard');
          }}
        />
      )}

      {/* Persistent Artifacts View - Kept mounted to prevent reload flicker */}
      <div
        className={clsx(
          'flex-1 min-h-0',
          isA4Mode ? 'h-auto' : 'h-full',
          activeView === 'artifacts' ? 'flex flex-col' : 'hidden'
        )}
      >
        <ArtifactsView />
      </div>

      {activeView === 'architecture' && (
        <ArchitectureView
          initialTab={architectureTab}
          onTabChange={(tab) => setArchitectureTab(tab)}
        />
      )}

      {activeView === 'health' && <HealthView />}
    </main>
  );

  return (
    <div
      className={clsx(
        'flex bg-[#F8FAFC] dark:bg-[#09090B] text-zinc-900 dark:text-zinc-100 font-sans antialiased',
        isA4Mode ? 'min-h-screen flex-col overflow-y-auto' : 'h-screen overflow-hidden'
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

      {isA4Mode ? (
        <>
          <div ref={a4BarRef} className="a4-no-print w-full">
            <ReportCaptureBar
              activeView={activeView}
              onSelectView={setActiveView}
              completedIterations={completedIterations}
              activeIteration={activeIteration}
              selectedIteration={selectedIteration}
              onSelectIteration={setSelectedIteration}
              algorithm={effectiveCampaign.algorithm}
              captureTargetRef={a4FrameRef}
              onNotify={addToast}
            />
          </div>

          <div className="a4-capture-backdrop flex-1 bg-zinc-200/75 dark:bg-[#050507] py-2 px-3 flex justify-center items-start">
            <div
              className="a4-capture-scaler flex justify-center"
              style={{
                width: `${A4_WIDTH_PX[a4Width]}px`,
                height: effectiveA4HeightPx ? `${effectiveA4HeightPx}px` : undefined,
              }}
            >
              <div
                ref={a4FrameRef}
                className="a4-capture-frame w-full border border-zinc-300 dark:border-zinc-700 rounded-lg shadow-sm bg-white dark:bg-[#09090B] overflow-hidden flex flex-col shrink-0 h-fit"
                style={{
                  width: `${A4_WIDTH_PX[a4Width]}px`,
                  transform: effectiveA4Scale < 0.999 ? `scale(${effectiveA4Scale})` : undefined,
                  transformOrigin: 'top center',
                }}
              >
                {isHistoricalSession && (
                  <div
                    data-capture-hide="true"
                    className="min-h-8 py-1 bg-zinc-900 dark:bg-zinc-950 text-white px-4 flex flex-wrap items-center justify-between gap-2 text-xs border-b border-zinc-800 shrink-0"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2 h-2 rounded-full bg-blue-400 shrink-0" aria-hidden="true" />
                      <span className="font-mono text-zinc-100 truncate">
                        Phiên lịch sử: {selectedSessionId}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={exitHistoricalSession}
                      className="text-xs text-zinc-200 hover:text-white font-medium cursor-pointer underline-offset-2 hover:underline"
                    >
                      Thoát xem lại (Esc)
                    </button>
                  </div>
                )}

                {workspaceContent}
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          {/* 1. Left Sidebar + Mobile Drawer */}
          <Sidebar
            activeView={activeView}
            onSelectView={setActiveView}
            collapsed={sidebarCollapsed}
            onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
            mobileOpen={isMobileSidebarOpen}
            onCloseMobile={() => setIsMobileSidebarOpen(false)}
            isRunning={campaign.is_running}
            currentIteration={effectiveCampaign.current_iteration}
            bestScore={effectiveCampaign.best_score}
            targetScore={effectiveCampaign.target_score}
            isConnected={isConnected || Boolean(new URLSearchParams(window.location.search).get('state') || new URLSearchParams(window.location.search).get('preview'))}
            onReturnLanding={() => setShowLanding(true)}
            isPresentationMode={isPresentationMode}
          />

          {/* 2. Main Workspace Canvas */}
          <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-white dark:bg-[#09090B] overflow-hidden">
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
              onOpenMobileMenu={() => setIsMobileSidebarOpen(true)}
            />

            {/* Historical Session Inspection Banner */}
            {isHistoricalSession && (
              <div className="min-h-8 py-1 bg-zinc-900 dark:bg-zinc-950 text-white px-4 flex flex-wrap items-center justify-between gap-2 text-xs border-b border-zinc-800 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-blue-400 shrink-0" aria-hidden="true" />
                  <span className="font-mono text-zinc-100 truncate">
                    Đang xem lại phiên lịch sử: {selectedSessionId}
                  </span>
                  <span className="text-zinc-300 font-mono text-xs hidden sm:inline">
                    ({effectiveScoreHistory.length} vòng • Điểm cao nhất: {effectiveCampaign.best_score?.toFixed(1) || '0.0'} đ)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={exitHistoricalSession}
                  className="text-xs text-zinc-200 hover:text-white font-medium cursor-pointer underline-offset-2 hover:underline"
                >
                  Thoát xem lại (Esc)
                </button>
              </div>
            )}

            {/* Dynamic Workspace View Container */}
            {workspaceContent}
          </div>
        </>
      )}

      {/* Toast Notification Overlay */}
      {toasts.length > 0 && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm pointer-events-none"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={clsx(
                'bg-zinc-900 dark:bg-[#18181B] text-white border px-3.5 py-2.5 rounded-lg shadow-lg pointer-events-auto text-xs animate-in slide-in-from-bottom-2 duration-150',
                toast.type === 'success'
                  ? 'border-emerald-600/70'
                  : toast.type === 'warning'
                  ? 'border-amber-500/70'
                  : 'border-zinc-700'
              )}
            >
              <div className="font-semibold text-zinc-50 flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className={clsx(
                    'w-1.5 h-1.5 rounded-full',
                    toast.type === 'success'
                      ? 'bg-emerald-400'
                      : toast.type === 'warning'
                      ? 'bg-amber-400'
                      : 'bg-blue-400'
                  )}
                />
                <span>{toast.title}</span>
              </div>
              <div className="text-zinc-300 mt-0.5">{toast.message}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default App;
