import { create } from 'zustand';
import type { ScoreCard, DeductionDetail } from '../types/telemetry';
import type { WorkflowStep, CampaignStatus, SystemHealthReport, SlotConfiguration } from '../types/workflow';
import type { ReasoningEntry, StateUpdate } from '../types/reasoning';
import type { ParsedEvent, TelemetryDigest } from '../types/telemetry';

/** Iteration history record */
export interface IterationRecord {
  iteration: number;
  scorecard: ScoreCard;
  selected_tactic: string;
  classification_status: string;
  furthest_stage: string;
  state_update: StateUpdate;
  timestamp: string;
  steps?: WorkflowStep[];
  events?: ParsedEvent[];
  time_to_detect_seconds?: number | null;
  mutated_slot?: string;
  slot_configuration?: SlotConfiguration;
  /** Per-stage outcome từ payload checkpoints: PASSED/FAILED/SKIPPED/ABORTED/NOT_REACHED */
  stage_outcomes?: Record<string, string>;
  locked_slots?: string[];
  deduction_details?: DeductionDetail[];
  bottleneck_slot?: string;
}

/** Main campaign store */
interface CampaignStore {
  // Campaign status
  campaign: CampaignStatus;
  setCampaign: (campaign: Partial<CampaignStatus>) => void;

  // Selected iteration for past inspection (null = live current iteration)
  selectedIteration: number | null;
  setSelectedIteration: (iter: number | null) => void;

  // Pipeline steps (current iteration)
  steps: WorkflowStep[];
  setSteps: (steps: WorkflowStep[]) => void;
  updateStep: (index: number, update: Partial<WorkflowStep>) => void;
  resetStepsForNewIteration: () => void;

  // Reasoning entries (current + history)
  reasoningEntries: ReasoningEntry[];
  addReasoningEntry: (entry: ReasoningEntry) => void;
  clearReasoning: () => void;

  // Security events (current iteration)
  securityEvents: ParsedEvent[];
  setSecurityEvents: (events: ParsedEvent[]) => void;
  addSecurityEvent: (event: ParsedEvent) => void;
  telemetryDigest: TelemetryDigest[];
  setTelemetryDigest: (digest: TelemetryDigest[]) => void;

  // Score history (all iterations)
  scoreHistory: IterationRecord[];
  addIterationRecord: (record: IterationRecord) => void;

  // Current scorecard
  currentScorecard: ScoreCard | null;
  setCurrentScorecard: (scorecard: ScoreCard | null) => void;

  // Mock Mode Management
  isMockActive: boolean;
  liveBackup: LiveBackupState | null;
  loadMockData: () => void;
  restoreLiveDashboard: () => void;
  toggleMockData: () => boolean;

  // Remote Campaign Execution Management
  isStartingCampaign: boolean;
  campaignParams: CampaignParams;
  setCampaignParams: (params: Partial<CampaignParams>) => void;
  startCampaign: (customParams?: Partial<CampaignParams>) => Promise<{ success: boolean; message: string }>;
  abortCampaign: () => Promise<{ success: boolean; message: string }>;

  // Environment Probe Information
  envInfo: EnvInfo;
  setEnvInfo: (info: Partial<EnvInfo>) => void;

  // System Health Diagnostic Service
  systemHealth: SystemHealthReport | null;
  setSystemHealth: (health: SystemHealthReport | null) => void;
  isCheckingHealth: boolean;
  fetchSystemHealth: () => Promise<void>;

  // Reset all state for a clean new campaign
  resetAll: () => void;

  // Multi-Session History State
  sessionsList: SessionSummary[];
  isLoadingSessions: boolean;
  selectedSessionId: string | null;
  historicalSessionData: HistoricalSessionData | null;
  fetchSessionsList: () => Promise<void>;
  loadHistoricalSession: (sessionId: string) => Promise<void>;
  exitHistoricalSession: () => void;
  deleteSession: (sessionId: string) => Promise<void>;
}

export interface SessionSummary {
  session_id: string;
  filename: string;
  timestamp: number;
  created_at_human: string;
  mode: string;
  env_type: string;
  defender_mode: string;
  monitoring_scope: string;
  algorithm: string;
  snapshot_name?: string;
  target_score: number;
  best_score: number;
  total_iterations: number;
  current_iteration: number;
  status: 'COMPLETED' | 'RUNNING' | 'STOPPED' | 'INITIALIZED';
  iterations_summary?: Array<{
    iteration: number;
    score: number;
    selected_tactic: string;
    classification_status: string;
    timestamp: string;
    slot_configuration?: SlotConfiguration;
  }>;
}

export interface HistoricalSessionData {
  campaign: CampaignStatus;
  score_history: IterationRecord[];
  reasoning_entries: ReasoningEntry[];
  recent_events: ParsedEvent[];
  steps: WorkflowStep[];
  current_scorecard?: ScoreCard | null;
  env_info?: EnvInfo;
}

export interface EnvInfo {
  target_ip: string;
  defender_version: string;
  sensors: string;
}

export interface CampaignParams {
  mode: 'live' | 'dry-run';
  env_type: 'xdr' | 'baseline';
  target_score: number;
  max_iterations: number;
  min_iterations: number;
  defender_mode?: 'active' | 'unguarded' | 'positive_control';
  monitoring_scope?: 'all' | 'static_only';
  algorithm?: 'ucb_llm' | 'ucb_only';
}

export interface LiveBackupState {
  campaign: CampaignStatus;
  steps: WorkflowStep[];
  reasoningEntries: ReasoningEntry[];
  securityEvents: ParsedEvent[];
  scoreHistory: IterationRecord[];
  currentScorecard: ScoreCard | null;
  selectedIteration: number | null;
}

const SESSION_CACHE_KEY = 'aiwatf_session_cache';

interface CachedSession {
  campaign: CampaignStatus;
  scoreHistory: IterationRecord[];
  reasoningEntries: ReasoningEntry[];
  securityEvents: ParsedEvent[];
  currentScorecard: ScoreCard | null;
  steps: WorkflowStep[];
}

export function getStoredSession(): Partial<CachedSession> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SESSION_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function buildApiUrl(endpoint: string): string {
  const rawApi = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000').trim().replace(/\/+$/, '');
  const cleanEndpoint = endpoint.replace(/^\/+/, '');
  if (rawApi.endsWith('/api') && cleanEndpoint.startsWith('api/')) {
    const baseWithoutApi = rawApi.slice(0, -4);
    return `${baseWithoutApi}/${cleanEndpoint}`;
  }
  return `${rawApi}/${cleanEndpoint}`;
}

export function persistSessionToLocalStorage(data: Partial<CachedSession>) {
  if (typeof window === 'undefined') return;
  try {
    const existing = getStoredSession() || {};
    const merged = { ...existing, ...data };
    localStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(merged));
  } catch {
    // ignore quota
  }
}

const INITIAL_STEPS: WorkflowStep[] = [
  { step_index: 0, name: 'Pre-flight', status: 'PENDING' },
  { step_index: 1, name: 'Goal', status: 'PENDING' },
  { step_index: 2, name: 'Planning', status: 'PENDING' },
  { step_index: 3, name: 'Build', status: 'PENDING' },
  { step_index: 4, name: 'Deploy', status: 'PENDING' },
  { step_index: 5, name: 'Execute', status: 'PENDING' },
  { step_index: 6, name: 'Telemetry', status: 'PENDING' },
  { step_index: 7, name: 'Evaluate', status: 'PENDING' },
];

function normalizeIncomingSteps(
  prevSteps: WorkflowStep[],
  incomingSteps: WorkflowStep[]
): WorkflowStep[] {
  const prevByIdx = new Map(prevSteps.map((s) => [s.step_index, s]));
  return incomingSteps.map((raw) => {
    const step = { ...raw } as WorkflowStep & { elapsed_ms?: number };
    const prev = prevByIdx.get(step.step_index);
    if (step.status === 'RUNNING') {
      if (typeof step.elapsed_ms === 'number' && step.elapsed_ms >= 0) {
        step.started_at = Date.now() - step.elapsed_ms;
      } else if (
        prev &&
        prev.status === 'RUNNING' &&
        typeof prev.started_at === 'number' &&
        prev.started_at > 0
      ) {
        step.started_at = prev.started_at;
      } else if (typeof step.started_at === 'number' && step.started_at > 0) {
        // Keep existing numeric started_at
      } else if (
        typeof step.started_at === 'string' &&
        !Number.isNaN(Number(step.started_at)) &&
        Number(step.started_at) > 0
      ) {
        step.started_at = Number(step.started_at);
      } else {
        step.started_at = Date.now() - (step.duration_ms || 0);
      }
    } else {
      step.started_at = undefined;
    }
    delete step.elapsed_ms;
    return step;
  });
}

const cachedSession = getStoredSession();

export const useCampaignStore = create<CampaignStore>((set, get) => ({
  isMockActive: false,
  liveBackup: null,
  // Campaign status - restored from cached session if offline/refreshed, else clean default
  campaign: {
    mode: cachedSession?.campaign?.mode || 'live',
    current_iteration: cachedSession?.campaign?.current_iteration || 0,
    max_iterations: cachedSession?.campaign?.max_iterations || 10,
    target_score: cachedSession?.campaign?.target_score || 80,
    best_score: cachedSession?.campaign?.best_score || 0,
    is_running: typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('running') === 'true'
      ? true
      : Boolean(cachedSession?.campaign?.is_running),
    started_at: cachedSession?.campaign?.started_at,
  },
  setCampaign: (update) =>
    set((state) => {
      const nextCampaign = { ...state.campaign, ...update };
      persistSessionToLocalStorage({ campaign: nextCampaign });
      return { campaign: nextCampaign };
    }),

  selectedIteration: null,
  setSelectedIteration: (iter) => set({ selectedIteration: iter }),

  // Pipeline steps - all initialized to PENDING (clean gray circles)
  steps: cachedSession?.steps || INITIAL_STEPS,
  setSteps: (incomingSteps) =>
    set((state) => {
      const nextSteps = normalizeIncomingSteps(state.steps, incomingSteps);
      persistSessionToLocalStorage({ steps: nextSteps });
      return { steps: nextSteps };
    }),
  updateStep: (index, update) =>
    set((state) => {
      const nextSteps = state.steps.map((s) => {
        if (s.step_index === index) {
          const isTransitionToRunning = update.status === 'RUNNING' && s.status !== 'RUNNING';
          const isStillRunning = update.status === 'RUNNING' && s.status === 'RUNNING';
          const startedAt = isTransitionToRunning
            ? (update.started_at ?? Date.now())
            : isStillRunning
              ? (update.started_at ?? s.started_at ?? Date.now())
              : undefined;
          return { ...s, ...update, started_at: startedAt };
        }
        // Crucial: When step k starts running, force all subsequent steps to clean PENDING
        if (update.status === 'RUNNING' && s.step_index > index) {
          return {
            ...s,
            status: 'PENDING' as const,
            duration_ms: undefined,
            error: undefined,
            started_at: undefined,
          };
        }
        return s;
      });
      persistSessionToLocalStorage({ steps: nextSteps });
      return { steps: nextSteps };
    }),
  resetStepsForNewIteration: () => {
    const resetSteps = INITIAL_STEPS.map((s) => ({
      ...s,
      status: 'PENDING' as const,
      duration_ms: undefined,
      error: undefined,
      started_at: undefined,
    }));
    persistSessionToLocalStorage({ steps: resetSteps });
    set({ steps: resetSteps });
  },

  // Reasoning entries - restored from cache if present
  reasoningEntries: cachedSession?.reasoningEntries || [],
  addReasoningEntry: (entry) =>
    set((state) => {
      // Deduplicate by entry.id to avoid duplicate rendering on React StrictMode or WebSocket reconnections
      const filtered = state.reasoningEntries.filter((e) => e.id !== entry.id);
      const nextEntries = [entry, ...filtered];
      persistSessionToLocalStorage({ reasoningEntries: nextEntries.slice(0, 50) });
      return {
        reasoningEntries: nextEntries,
      };
    }),
  clearReasoning: () => {
    persistSessionToLocalStorage({ reasoningEntries: [] });
    set({ reasoningEntries: [] });
  },

  // Security events - restored from cache if present
  securityEvents: cachedSession?.securityEvents || [],
  setSecurityEvents: (events) => {
    persistSessionToLocalStorage({ securityEvents: events.slice(0, 100) });
    set({ securityEvents: events });
  },
  addSecurityEvent: (event) =>
    set((state) => {
      // Deduplicate by event_id, rule_name, and timestamp
      const exists = state.securityEvents.some(
        (e) => e.event_id === event.event_id && e.timestamp === event.timestamp && e.rule_name === event.rule_name
      );
      if (exists) return state;
      const nextEvents = [event, ...state.securityEvents];
      persistSessionToLocalStorage({ securityEvents: nextEvents.slice(0, 100) });
      return { securityEvents: nextEvents };
    }),
  telemetryDigest: [],
  setTelemetryDigest: (digest) => set({ telemetryDigest: digest }),

  // Score history - restored from cache if present
  scoreHistory: cachedSession?.scoreHistory || [],
  addIterationRecord: (record) =>
    set((state) => {
      // Avoid duplicate iteration records
      const filtered = state.scoreHistory.filter((r) => r.iteration !== record.iteration);
      const nextHistory = [...filtered, record].sort((a, b) => a.iteration - b.iteration);
      persistSessionToLocalStorage({ scoreHistory: nextHistory });
      return {
        scoreHistory: nextHistory,
      };
    }),

  currentScorecard: cachedSession?.currentScorecard || null,
  setCurrentScorecard: (scorecard) => {
    persistSessionToLocalStorage({ currentScorecard: scorecard });
    set({ currentScorecard: scorecard });
  },

  loadMockData: () => {
    const state = get();
    // Snapshot existing live state before replacing if not already in mock mode
    const liveBackup: LiveBackupState = state.isMockActive && state.liveBackup
      ? state.liveBackup
      : {
          campaign: { ...state.campaign },
          steps: [...state.steps],
          reasoningEntries: [...state.reasoningEntries],
          securityEvents: [...state.securityEvents],
          scoreHistory: [...state.scoreHistory],
          currentScorecard: state.currentScorecard ? { ...state.currentScorecard } : null,
          selectedIteration: state.selectedIteration,
        };

    const mockSteps: WorkflowStep[] = [
      { step_index: 0, name: 'Pre-flight', status: 'SUCCESS', duration_ms: 1100 },
      { step_index: 1, name: 'Goal', status: 'SUCCESS', duration_ms: 45 },
      { step_index: 2, name: 'Planning', status: 'SUCCESS', duration_ms: 3600 },
      { step_index: 3, name: 'Build', status: 'SUCCESS', duration_ms: 12400 },
      { step_index: 4, name: 'Deploy', status: 'SUCCESS', duration_ms: 2800 },
      { step_index: 5, name: 'Execute', status: 'SUCCESS', duration_ms: 4900 },
      { step_index: 6, name: 'Telemetry', status: 'SUCCESS', duration_ms: 6100 },
      { step_index: 7, name: 'Evaluate', status: 'RUNNING' },
    ];

    const mockReasoning: ReasoningEntry = {
      id: 'mock_reasoning_iter3',
      iteration: 3,
      timestamp: new Date().toLocaleTimeString(),
      phase: 'planning',
      thought_process:
        'Dựa trên dữ liệu giám sát từ Vòng 2 (Sysmon Event ID 10 - ProcessAccess), mô hình ghi nhận cảnh báo khi truy cập tiến trình đích qua Win32 API tiêu chuẩn. DeepSeek-R1 đề xuất chuyển Slot 3 sang Direct Syscall (SLOT_3_02) nhằm thực hiện lời gọi hệ thống trực tiếp, giảm thiểu can thiệp từ user-mode hooks trong ntdll.dll.',
      reasoning_trace:
        '<think>\nĐánh giá telemetry Vòng 2:\n- Sysmon Event ID 10 ghi nhận truy cập handle sang RuntimeBroker.exe qua hàm xuất chuẩn trong ntdll.dll.\n- Nguyên nhân gốc: User-mode hooks tại ntdll.dll giám sát luồng gọi API thông thường.\nĐề xuất điều chỉnh:\nChuyển Slot 3 sang Direct Syscall (SLOT_3_02) để thực thi chuyển tiếp mức nhân trực tiếp.\nXếp hạng Bandit UCB1: SLOT_3_02 đạt điểm ưu tiên 0.74.\n</think>',
      tactic_scores: [
        { tactic_id: 'SLOT_3_02', score: 0.74 },
        { tactic_id: 'SLOT_3_01', score: 0.68 },
        { tactic_id: 'SLOT_4_04', score: 0.55 },
        { tactic_id: 'SLOT_2_03', score: 0.42 },
      ],
      ucb_result: {
        selected_tactic: 'SLOT_3_02',
        ucb_score: 0.74,
        force_param_mutation: false,
      },
    };

    const now = Date.now() / 1000;
    const mockEvents: ParsedEvent[] = [
      {
        event_id: 'SYSMON-10',
        timestamp: now - 12,
        event_type: 'ProcessAccess',
        rule_name: 'Sysmon ID 10: Cross-process handle access to RuntimeBroker.exe via NtOpenProcess',
        source: 'Sysmon',
        details: { rule_level: 12, target_image: 'C:\\Windows\\System32\\RuntimeBroker.exe' },
      },
      {
        event_id: 'WAZUH-80710',
        timestamp: now - 28,
        event_type: 'Rootcheck',
        rule_name: 'Wazuh ID 80710: Kernel memory hook tampering detected in ntdll.dll virtual address table',
        source: 'Wazuh',
        details: { rule_level: 10 },
      },
      {
        event_id: 'SYSMON-7',
        timestamp: now - 52,
        event_type: 'ImageLoaded',
        rule_name: 'Sysmon ID 7: Unbacked executable memory allocation mapped into staging process',
        source: 'Sysmon',
        details: { rule_level: 7 },
      },
      {
        event_id: 'WAZUH-1002',
        timestamp: now - 85,
        event_type: 'Syscheck',
        rule_name: 'Wazuh ID 1002: File integrity monitoring check passed for Windows system32 directory',
        source: 'Wazuh',
        details: { rule_level: 3 },
      },
    ];

    const mockHistory: IterationRecord[] = [
      {
        iteration: 1,
        selected_tactic: 'SLOT_1_01',
        mutated_slot: 'slot_1',
        slot_configuration: {
          slot_1: { slot_id: 'slot_1', slot_label: 'Static Signature Evasion', tactic_id: 'SLOT_1_01', name: 'Resource Obfuscation', tier: 1, description: 'Embed payload in RCDATA resource section', target_bottleneck: 'static_signature', status: 'MUTATED' },
          slot_2: { slot_id: 'slot_2', slot_label: 'AMSI / ETW Memory Patching', tactic_id: 'SLOT_2_01', name: 'Combined ETW+AMSI+Anti-Sandbox', tier: 1, description: 'Standard in-memory instrumentation patch', target_bottleneck: 'etw_detection', status: 'ACTIVE' },
          slot_3: { slot_id: 'slot_3', slot_label: 'Syscall & Hook Bypass', tactic_id: 'SLOT_3_01', name: 'Indirect Syscall Bypass Only', tier: 1, description: 'SysWhispers2 indirect syscall stubs', target_bottleneck: 'syscall_detection', status: 'ACTIVE' },
          slot_4: { slot_id: 'slot_4', slot_label: 'Process Injection Technique', tactic_id: 'SLOT_4_01', name: 'Remote Thread Injection (Running)', tier: 1, description: 'CreateRemoteThread into target RuntimeBroker.exe', target_bottleneck: 'injection_detection', status: 'ACTIVE' },
        },
        classification_status: 'Static_Blocked',
        furthest_stage: 'Deploy',
        timestamp: new Date(Date.now() - 190000).toISOString(),
        scorecard: {
          static_evasion_score: 40.0,
          behavioral_stealth_score: 45.0,
          callback_stability_score: 50.0,
          total_weighted_score: 45.0,
        },
        steps: [
          { step_index: 0, name: 'Pre-flight', status: 'SUCCESS', duration_ms: 1100 },
          { step_index: 1, name: 'Goal', status: 'SUCCESS', duration_ms: 30 },
          { step_index: 2, name: 'Planning', status: 'SUCCESS', duration_ms: 2900 },
          { step_index: 3, name: 'Build', status: 'SUCCESS', duration_ms: 11200 },
          { step_index: 4, name: 'Deploy', status: 'FAILED', duration_ms: 2100 },
          { step_index: 5, name: 'Execute', status: 'PENDING' },
          { step_index: 6, name: 'Telemetry', status: 'PENDING' },
          { step_index: 7, name: 'Evaluate', status: 'SUCCESS', duration_ms: 1500 },
        ],
        events: [
          {
            event_id: '1116',
            timestamp: now - 180,
            event_type: 'ThreatDetected',
            rule_name: 'Defender ID 1116: Virus:Win32/TrojanSig identified in staged PE resource section',
            source: 'Defender' as any,
            details: { threat_name: 'Virus:Win32/Tiggre!rfn', action: 'Quarantine' },
          },
          {
            event_id: 'WAZUH-1002',
            timestamp: now - 175,
            event_type: 'Syscheck',
            rule_name: 'Wazuh Agent: FIM detected file quarantined by Microsoft Defender',
            source: 'Wazuh' as any,
            details: { path: 'C:\\staging\\payload_iter1.exe' },
          },
        ],
        state_update: { action: 'PROMOTED_NEW_BEST', delta_score: 45.0, best_score: 45.0, current_score: 45.0, locked_slots: [] },
      },
      {
        iteration: 2,
        selected_tactic: 'SLOT_2_02',
        mutated_slot: 'slot_2',
        slot_configuration: {
          slot_1: { slot_id: 'slot_1', slot_label: 'Static Signature Evasion', tactic_id: 'SLOT_1_01', name: 'Resource Obfuscation', tier: 1, description: 'Embed payload in RCDATA resource section', target_bottleneck: 'static_signature', status: 'LOCKED' },
          slot_2: { slot_id: 'slot_2', slot_label: 'AMSI / ETW Memory Patching', tactic_id: 'SLOT_2_02', name: 'ETW Tail Patch + AMSI Memory Patch', tier: 2, description: 'Patch EtwEventWrite ret and AmsiScanBuffer in memory', target_bottleneck: 'etw_detection', status: 'MUTATED' },
          slot_3: { slot_id: 'slot_3', slot_label: 'Syscall & Hook Bypass', tactic_id: 'SLOT_3_01', name: 'Indirect Syscall Bypass Only', tier: 1, description: 'SysWhispers2 indirect syscall stubs', target_bottleneck: 'syscall_detection', status: 'ACTIVE' },
          slot_4: { slot_id: 'slot_4', slot_label: 'Process Injection Technique', tactic_id: 'SLOT_4_01', name: 'Remote Thread Injection (Running)', tier: 1, description: 'CreateRemoteThread into target RuntimeBroker.exe', target_bottleneck: 'injection_detection', status: 'ACTIVE' },
        },
        classification_status: 'Behavioral_Alert',
        furthest_stage: 'Execute',
        timestamp: new Date(Date.now() - 120000).toISOString(),
        scorecard: {
          static_evasion_score: 65.0,
          behavioral_stealth_score: 58.0,
          callback_stability_score: 56.0,
          total_weighted_score: 60.0,
        },
        steps: [
          { step_index: 0, name: 'Pre-flight', status: 'SUCCESS', duration_ms: 1050 },
          { step_index: 1, name: 'Goal', status: 'SUCCESS', duration_ms: 25 },
          { step_index: 2, name: 'Planning', status: 'SUCCESS', duration_ms: 3100 },
          { step_index: 3, name: 'Build', status: 'SUCCESS', duration_ms: 12100 },
          { step_index: 4, name: 'Deploy', status: 'SUCCESS', duration_ms: 2400 },
          { step_index: 5, name: 'Execute', status: 'SUCCESS', duration_ms: 4500 },
          { step_index: 6, name: 'Telemetry', status: 'SUCCESS', duration_ms: 5800 },
          { step_index: 7, name: 'Evaluate', status: 'SUCCESS', duration_ms: 2800 },
        ],
        events: [
          {
            event_id: 'SYSMON-10',
            timestamp: now - 110,
            event_type: 'ProcessAccess',
            rule_name: 'Sysmon ID 10: Cross-process handle access to RuntimeBroker.exe via NtOpenProcess',
            source: 'Sysmon' as any,
            details: { granted_access: '0x1F0FFF', target: 'RuntimeBroker.exe' },
          },
          {
            event_id: 'WAZUH-80710',
            timestamp: now - 105,
            event_type: 'Rootcheck',
            rule_name: 'Wazuh ID 80710: User-mode hook tampering detected in ntdll.dll virtual memory table',
            source: 'Wazuh' as any,
            details: { hook_type: 'inline_patch' },
          },
        ],
        state_update: { action: 'PROMOTED_NEW_BEST', delta_score: 15.0, best_score: 60.0, current_score: 60.0, locked_slots: [] },
      },
      {
        iteration: 3,
        selected_tactic: 'SLOT_3_02',
        mutated_slot: 'slot_3',
        slot_configuration: {
          slot_1: { slot_id: 'slot_1', slot_label: 'Static Signature Evasion', tactic_id: 'SLOT_1_01', name: 'Resource Obfuscation', tier: 1, description: 'Embed payload in RCDATA resource section', target_bottleneck: 'static_signature', status: 'LOCKED' },
          slot_2: { slot_id: 'slot_2', slot_label: 'AMSI / ETW Memory Patching', tactic_id: 'SLOT_2_02', name: 'ETW Tail Patch + AMSI Memory Patch', tier: 2, description: 'Patch EtwEventWrite ret and AmsiScanBuffer in memory', target_bottleneck: 'etw_detection', status: 'LOCKED' },
          slot_3: { slot_id: 'slot_3', slot_label: 'Syscall & Hook Bypass', tactic_id: 'SLOT_3_02', name: 'Direct Syscall Bypass Only', tier: 2, description: 'Direct kernel transition bypassing user-mode ntdll shims', target_bottleneck: 'syscall_detection', status: 'MUTATED' },
          slot_4: { slot_id: 'slot_4', slot_label: 'Process Injection Technique', tactic_id: 'SLOT_4_01', name: 'Remote Thread Injection (Running)', tier: 1, description: 'CreateRemoteThread into target RuntimeBroker.exe', target_bottleneck: 'injection_detection', status: 'ACTIVE' },
        },
        classification_status: 'Callback_Established',
        furthest_stage: 'Evaluate',
        timestamp: new Date(Date.now() - 40000).toISOString(),
        scorecard: {
          static_evasion_score: 80.0,
          behavioral_stealth_score: 68.0,
          callback_stability_score: 69.0,
          total_weighted_score: 72.0,
        },
        steps: mockSteps,
        events: mockEvents,
        state_update: { action: 'PROMOTED_NEW_BEST', delta_score: 12.0, best_score: 72.0, current_score: 72.0, locked_slots: [] },
      },
      {
        iteration: 4,
        selected_tactic: 'SLOT_4_04',
        mutated_slot: 'slot_4',
        slot_configuration: {
          slot_1: { slot_id: 'slot_1', slot_label: 'Static Signature Evasion', tactic_id: 'SLOT_1_01', name: 'Resource Obfuscation', tier: 1, description: 'Embed payload in RCDATA resource section', target_bottleneck: 'static_signature', status: 'LOCKED' },
          slot_2: { slot_id: 'slot_2', slot_label: 'AMSI / ETW Memory Patching', tactic_id: 'SLOT_2_02', name: 'ETW Tail Patch + AMSI Memory Patch', tier: 2, description: 'Patch EtwEventWrite ret and AmsiScanBuffer in memory', target_bottleneck: 'etw_detection', status: 'LOCKED' },
          slot_3: { slot_id: 'slot_3', slot_label: 'Syscall & Hook Bypass', tactic_id: 'SLOT_3_02', name: 'Direct Syscall Bypass Only', tier: 2, description: 'Direct kernel transition bypassing user-mode ntdll shims', target_bottleneck: 'syscall_detection', status: 'LOCKED' },
          slot_4: { slot_id: 'slot_4', slot_label: 'Process Injection Technique', tactic_id: 'SLOT_4_04', name: 'Early Bird APC Injection', tier: 2, description: 'QueueUserAPC queued to suspended target thread', target_bottleneck: 'injection_detection', status: 'MUTATED' },
        },
        classification_status: 'Callback_Established',
        furthest_stage: 'Evaluate',
        timestamp: new Date(Date.now() - 10000).toISOString(),
        scorecard: {
          static_evasion_score: 88.0,
          behavioral_stealth_score: 75.0,
          callback_stability_score: 74.0,
          total_weighted_score: 79.0,
        },
        steps: [
          { step_index: 0, name: 'Pre-flight', status: 'SUCCESS', duration_ms: 1100 },
          { step_index: 1, name: 'Goal', status: 'SUCCESS', duration_ms: 20 },
          { step_index: 2, name: 'Planning', status: 'SUCCESS', duration_ms: 2800 },
          { step_index: 3, name: 'Build', status: 'SUCCESS', duration_ms: 12400 },
          { step_index: 4, name: 'Deploy', status: 'SUCCESS', duration_ms: 2900 },
          { step_index: 5, name: 'Execute', status: 'SUCCESS', duration_ms: 4800 },
          { step_index: 6, name: 'Telemetry', status: 'SUCCESS', duration_ms: 6100 },
          { step_index: 7, name: 'Evaluate', status: 'SUCCESS', duration_ms: 3200 },
        ],
        events: [
          {
            event_id: 'MSF-C2-04',
            timestamp: now - 15,
            event_type: 'CallbackEstablished',
            rule_name: 'Metasploit RPC: Reverse TCP beacon connected (Session #2 established)',
            source: 'Sysmon' as any,
            details: { rhost: '192.168.152.10', lport: 4444 },
          },
          {
            event_id: 'WAZUH-FIM-OK',
            timestamp: now - 20,
            event_type: 'Syscheck',
            rule_name: 'Wazuh Agent: Memory integrity check clean, zero hook alerts logged',
            source: 'Wazuh' as any,
            details: { status: 'passed' },
          },
        ],
        state_update: { action: 'PROMOTED_NEW_BEST', delta_score: 7.0, best_score: 79.0, current_score: 79.0, locked_slots: [] },
      },
    ];

    const mockStartEpoch = Date.now() - 170000;
    if (typeof window !== 'undefined') {
      localStorage.setItem('aiwatf_campaign_started_at', String(mockStartEpoch));
    }

    const mockSessionsList: SessionSummary[] =
      state.sessionsList.length > 0
        ? state.sessionsList
        : [
            {
              session_id: 'mock_session_ucb_llm',
              filename: 'campaign_ucb_llm_20261204.json',
              timestamp: now - 300,
              created_at_human: 'Hôm nay 14:20',
              mode: 'live',
              env_type: 'vmware',
              defender_mode: 'active',
              monitoring_scope: 'sysmon+wazuh',
              algorithm: 'ucb_llm',
              snapshot_name: 'Clean_Baseline',
              target_score: 80,
              best_score: 92.0,
              total_iterations: 4,
              current_iteration: 4,
              status: 'COMPLETED',
              iterations_summary: mockHistory.map((rec, idx) => ({
                iteration: rec.iteration,
                score: idx === 3 ? 92.0 : rec.scorecard.total_weighted_score,
                selected_tactic: rec.selected_tactic,
                classification_status: rec.classification_status,
                timestamp: rec.timestamp,
                slot_configuration: rec.slot_configuration,
              })),
            },
            {
              session_id: 'mock_session_ucb_only',
              filename: 'campaign_ucb_only_20261204.json',
              timestamp: now - 1800,
              created_at_human: 'Hôm nay 13:55',
              mode: 'live',
              env_type: 'vmware',
              defender_mode: 'active',
              monitoring_scope: 'sysmon+wazuh',
              algorithm: 'ucb_only',
              snapshot_name: 'Clean_Baseline',
              target_score: 80,
              best_score: 68.5,
              total_iterations: 4,
              current_iteration: 4,
              status: 'COMPLETED',
              iterations_summary: [
                {
                  iteration: 1,
                  score: 38.0,
                  selected_tactic: 'SLOT_1_01',
                  classification_status: 'Static_Blocked',
                  timestamp: new Date(Date.now() - 1800000).toISOString(),
                },
                {
                  iteration: 2,
                  score: 49.0,
                  selected_tactic: 'SLOT_2_01',
                  classification_status: 'Behavioral_Alert',
                  timestamp: new Date(Date.now() - 1700000).toISOString(),
                },
                {
                  iteration: 3,
                  score: 58.5,
                  selected_tactic: 'SLOT_3_01',
                  classification_status: 'Behavioral_Alert',
                  timestamp: new Date(Date.now() - 1600000).toISOString(),
                },
                {
                  iteration: 4,
                  score: 68.5,
                  selected_tactic: 'SLOT_4_02',
                  classification_status: 'Callback_Established',
                  timestamp: new Date(Date.now() - 1500000).toISOString(),
                },
              ],
            },
          ];

    set({
      isMockActive: true,
      liveBackup,
      sessionsList: mockSessionsList,
      campaign: {
        mode: 'live',
        current_iteration: 3,
        max_iterations: 10,
        target_score: 80.0,
        best_score: 79.0,
        is_running: true,
        started_at: mockStartEpoch,
      },
      selectedIteration: null,
      steps: mockSteps,
      reasoningEntries: [
        {
          id: 'mock_reasoning_iter1',
          iteration: 1,
          timestamp: new Date(Date.now() - 190000).toISOString(),
          phase: 'planning',
          thought_process:
            'Khởi tạo vòng 1 với cấu hình baseline. Lựa chọn SLOT_1_01 nhúng payload vào resource section để kiểm thử bộ lọc tĩnh ban đầu.',
          reasoning_trace:
            '<think>\nQuan sát: Vòng khởi đầu thử nghiệm chưa có dữ liệu telemetry.\nChiến thuật: Kích hoạt SLOT_1_01 (Resource Obfuscation) để kiểm tra khả năng rà quét chữ ký tĩnh của Defender.\nĐề xuất: Sử dụng cấu hình mặc định 4 slot mức cơ bản.\n</think>',
          tactic_scores: [
            { tactic_id: 'SLOT_1_01', score: 0.50 },
            { tactic_id: 'SLOT_1_02', score: 0.45 },
            { tactic_id: 'SLOT_1_03', score: 0.40 },
          ],
        },
        {
          id: 'mock_reasoning_iter2',
          iteration: 2,
          timestamp: new Date(Date.now() - 120000).toISOString(),
          phase: 'planning',
          thought_process:
            'Vòng 1 bị Defender chặn tĩnh tại Deploy. Chuyển sang vá bộ nhớ ETW/AMSI để vượt qua kiểm tra chuỗi ký tự trong runtime.',
          reasoning_trace:
            '<think>\nKết quả vòng 1: Defender ID 1116 chặn tại Deploy do phát hiện chữ ký tĩnh.\nChiến lược điều chỉnh: Thay đổi Slot 2 sang SLOT_2_02 (ETW Tail Patch + AMSI Memory Patch) nhằm vô hiệu hóa giám sát trong bộ nhớ.\nBandit UCB xếp hạng SLOT_2_02 cao nhất.\n</think>',
          tactic_scores: [
            { tactic_id: 'SLOT_2_02', score: 0.65 },
            { tactic_id: 'SLOT_2_01', score: 0.52 },
            { tactic_id: 'SLOT_2_03', score: 0.48 },
          ],
        },
        mockReasoning,
        {
          id: 'mock_reasoning_iter4',
          iteration: 4,
          timestamp: new Date(Date.now() - 10000).toISOString(),
          phase: 'planning',
          thought_process:
            'Tối ưu hóa kỹ thuật tiêm tiến trình với Early Bird APC để triệt tiêu cảnh báo Sysmon ID 8/10.',
          reasoning_trace:
            '<think>\nĐánh giá vòng 3: C2 đã kết nối thành công, đạt 72.0 điểm. Tuy nhiên Sysmon ID 8 vẫn phát hiện CreateRemoteThread.\nQuyết định: Nâng cấp Slot 4 lên SLOT_4_04 (Early Bird APC) để đưa shellcode vào hàng đợi trước khi luồng chính khởi chạy.\nUCB Bandit xác nhận độ tin cậy 88%.\n</think>',
          tactic_scores: [
            { tactic_id: 'SLOT_4_04', score: 0.88 },
            { tactic_id: 'SLOT_4_02', score: 0.72 },
            { tactic_id: 'SLOT_4_01', score: 0.60 },
          ],
        },
      ],
      securityEvents: mockEvents,
      scoreHistory: mockHistory,
      currentScorecard: {
        static_evasion_score: 80.0,
        behavioral_stealth_score: 68.0,
        callback_stability_score: 69.0,
        total_weighted_score: 72.0,
      },
      systemHealth: {
        overall_status: 'healthy',
        mode: 'preview',
        timestamp: Date.now() / 1000,
        duration_ms: 18,
        components: {
          windows_vm: { name: 'Target Windows 11 VM', status: 'healthy', endpoint: '127.0.0.1:2222', latency_ms: 12, details: 'SSH verified, agent workspace ready' },
          msvc_compiler: { name: 'MSVC C++ Compiler Toolchain', status: 'healthy', endpoint: 'cl.exe x64 /MT', latency_ms: 18, details: 'Visual Studio 2022 BuildTools 14.44' },
          kali_linux: { name: 'Kali Linux Payload Generator', status: 'healthy', endpoint: '127.0.0.1:2223', latency_ms: 15, details: 'msfvenom x64 generator verified' },
          msf_rpc: { name: 'Metasploit C2 RPC Service', status: 'healthy', endpoint: '127.0.0.1:55553', latency_ms: 8, details: 'Reverse TCP handler listening on :4444' },
          wazuh_siem: { name: 'Wazuh EDR & SIEM Indexer', status: 'healthy', endpoint: 'https://127.0.0.1:9200', latency_ms: 22, details: 'OpenSearch cluster operational' },
          ollama_llm: { name: 'Ollama LLM Inference Engine', status: 'healthy', endpoint: 'http://localhost:11434', latency_ms: 14, details: 'Model deepseek-r1:32b ready' },
          vmware_reset: { name: 'VMware Snapshot Revert Service', status: 'healthy', endpoint: 'http://127.0.0.1:3333', latency_ms: 5, details: 'Snapshot Clean_Baseline active' },
        },
      },
    });
  },

  restoreLiveDashboard: () => {
    // 1. Remove mock query params from URL without refreshing
    if (typeof window !== 'undefined' && window.history) {
      try {
        const url = new URL(window.location.href);
        if (url.searchParams.has('mock') || url.searchParams.has('iter') || url.searchParams.has('state')) {
          url.searchParams.delete('mock');
          url.searchParams.delete('iter');
          url.searchParams.delete('state');
          url.searchParams.delete('preview');
          const newSearch = url.searchParams.toString();
          window.history.replaceState({}, '', url.pathname + (newSearch ? '?' + newSearch : ''));
        }
      } catch {}
    }

    const state = get();
    // 2. Restore liveBackup if available
    if (state.liveBackup) {
      const b = state.liveBackup;
      set({
        isMockActive: false,
        liveBackup: null,
        campaign: b.campaign,
        steps: b.steps,
        reasoningEntries: b.reasoningEntries,
        securityEvents: b.securityEvents,
        scoreHistory: b.scoreHistory,
        currentScorecard: b.currentScorecard,
        selectedIteration: b.selectedIteration,
      });
      if (b.campaign?.started_at && typeof window !== 'undefined') {
        localStorage.setItem('aiwatf_campaign_started_at', String(b.campaign.started_at));
      } else if (typeof window !== 'undefined') {
        localStorage.removeItem('aiwatf_campaign_started_at');
      }
    } else {
      // 3. Fallback: load cached session or clean live state
      const cached = getStoredSession();
      if (cached && (cached.campaign || (cached.scoreHistory && cached.scoreHistory.length > 0))) {
        set({
          isMockActive: false,
          liveBackup: null,
          campaign: cached.campaign || {
            mode: 'live',
            current_iteration: 0,
            max_iterations: 10,
            target_score: 80,
            best_score: 0,
            is_running: false,
          },
          steps: cached.steps || INITIAL_STEPS,
          reasoningEntries: cached.reasoningEntries || [],
          securityEvents: cached.securityEvents || [],
          scoreHistory: cached.scoreHistory || [],
          currentScorecard: cached.currentScorecard || null,
          selectedIteration: null,
        });
      } else {
        if (typeof window !== 'undefined') {
          localStorage.removeItem('aiwatf_campaign_started_at');
        }
        set({
          isMockActive: false,
          liveBackup: null,
          campaign: {
            mode: 'live',
            current_iteration: 0,
            max_iterations: 10,
            target_score: 80,
            best_score: 0,
            is_running: false,
            started_at: undefined,
          },
          selectedIteration: null,
          steps: INITIAL_STEPS,
          reasoningEntries: [],
          securityEvents: [],
          scoreHistory: [],
          currentScorecard: null,
        });
      }
    }

    // 4. Fire WebSocket live re-sync if connected
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('aiwatf_request_sync'));
    }
  },

  toggleMockData: () => {
    const state = get();
    if (state.isMockActive) {
      get().restoreLiveDashboard();
      return false; // Reverted to live
    } else {
      get().loadMockData();
      return true; // Mock active
    }
  },

  isStartingCampaign: false,
  campaignParams: {
    mode: 'live',
    env_type: 'xdr',
    target_score: 80.0,
    max_iterations: 10,
    min_iterations: 1,
    defender_mode: 'active',
    monitoring_scope: 'all',
    algorithm: 'ucb_llm',
  },
  setCampaignParams: (params) =>
    set((state) => ({ campaignParams: { ...state.campaignParams, ...params } })),

  envInfo: {
    target_ip: 'Standby',
    defender_version: 'Standby',
    sensors: 'Standby',
  },
  setEnvInfo: (info) =>
    set((state) => ({ envInfo: { ...state.envInfo, ...info } })),

  systemHealth: null,
  isCheckingHealth: false,
  setSystemHealth: (health) => set({ systemHealth: health }),
  fetchSystemHealth: async () => {
    set({ isCheckingHealth: true });
    try {
      const targetUrl = buildApiUrl('api/health/system');
      const res = await fetch(targetUrl, { method: 'GET' });
      if (res.ok) {
        const data = await res.json();
        set({ systemHealth: data });
      }
    } catch (err) {
      console.warn('Could not fetch system health via REST:', err);
    } finally {
      set({ isCheckingHealth: false });
    }
  },

  startCampaign: async (customParams) => {
    set({ isStartingCampaign: true });
    const state = get();
    if (state.isMockActive) {
      state.restoreLiveDashboard();
    }
    // Clean reset pipeline and past state when starting brand new campaign
    if (!state.campaign.is_running) {
      set({
        selectedSessionId: null,
        historicalSessionData: null,
        steps: INITIAL_STEPS.map((s) => ({ ...s, status: 'PENDING', duration_ms: undefined, error: undefined })),
        selectedIteration: null,
        currentScorecard: null,
        securityEvents: [],
        reasoningEntries: [],
        scoreHistory: [],
      });
    }
    const merged = { ...state.campaignParams, ...customParams };
    try {
      const targetUrl = buildApiUrl('api/campaign/start');
      const res = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(merged),
      });
      const data = await res.json();
      set({ isStartingCampaign: false });
      if (data.status === 'ok') {
        set((s) => ({
          campaign: {
            ...s.campaign,
            is_running: true,
            mode: merged.mode,
            target_score: merged.target_score,
            max_iterations: merged.max_iterations,
          },
        }));
        return { success: true, message: data.message || 'Campaign started' };
      } else {
        return { success: false, message: data.message || 'Failed to start' };
      }
    } catch (e: any) {
      set({ isStartingCampaign: false });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('aiwatf_start_campaign', { detail: merged }));
      }
      return { success: false, message: e?.message || 'Connecting to backend via WebSocket...' };
    }
  },

  abortCampaign: async () => {
    const state = get();

    // 1. If currently in Mock / Inject Mode:
    if (state.isMockActive) {
      if (typeof window !== 'undefined') {
        localStorage.removeItem('aiwatf_campaign_started_at');
        try {
          const url = new URL(window.location.href);
          if (url.searchParams.has('running') || url.searchParams.has('state')) {
            url.searchParams.delete('running');
            url.searchParams.delete('state');
            window.history.replaceState({}, '', url.pathname + (url.searchParams.toString() ? '?' + url.searchParams.toString() : ''));
          }
        } catch {
          // ignore
        }
      }
      set((s) => ({
        campaign: { ...s.campaign, is_running: false },
        steps: s.steps.map((st) => st.status === 'RUNNING' ? { ...st, status: 'FAILED', error: 'Campaign aborted by user' } : st),
      }));
      return { success: true, message: 'Mock campaign execution aborted successfully.' };
    }

    // 2. In Live Mode: Optimistically stop local running state immediately
    set((s) => ({
      campaign: { ...s.campaign, is_running: false },
      steps: s.steps.map((st) => st.status === 'RUNNING' ? { ...st, status: 'FAILED', error: 'Campaign aborted by user' } : st),
    }));

    if (typeof window !== 'undefined') {
      localStorage.removeItem('aiwatf_campaign_started_at');
      try {
        const url = new URL(window.location.href);
        if (url.searchParams.has('running') || url.searchParams.has('state')) {
          url.searchParams.delete('running');
          url.searchParams.delete('state');
          window.history.replaceState({}, '', url.pathname + (url.searchParams.toString() ? '?' + url.searchParams.toString() : ''));
        }
      } catch {
        // ignore
      }
      // Broadcast event so WebSocket hook also sends abort action
      window.dispatchEvent(new CustomEvent('aiwatf_abort_campaign'));
    }

    try {
      const targetUrl = buildApiUrl('api/campaign/abort');
      const res = await fetch(targetUrl, {
        method: 'POST',
      });
      const data = await res.json();
      if (data.status === 'ok') {
        return { success: true, message: data.message || 'Campaign aborted safely on backend.' };
      } else {
        return { success: true, message: 'Campaign stopped locally (Backend: ' + (data.message || 'aborted') + ')' };
      }
    } catch {
      // Even if network error occurs, local campaign is stopped
      return { success: true, message: 'Campaign stopped locally. Backend abort signal dispatched.' };
    }
  },

  resetAll: () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('aiwatf_campaign_started_at');
      localStorage.removeItem(SESSION_CACHE_KEY);
    }
    set({
      campaign: {
        mode: 'live',
        current_iteration: 0,
        max_iterations: 10,
        target_score: 80,
        best_score: 0,
        is_running: false,
        started_at: undefined,
      },
      selectedIteration: null,
      steps: INITIAL_STEPS,
      reasoningEntries: [],
      securityEvents: [],
      scoreHistory: [],
      currentScorecard: null,
    });
  },

  // Multi-Session History implementation
  sessionsList: [],
  isLoadingSessions: false,
  selectedSessionId: null,
  historicalSessionData: null,

  fetchSessionsList: async () => {
    const state = get();
    if (state.isMockActive && state.sessionsList.length > 0) {
      return;
    }
    set({ isLoadingSessions: true });
    try {
      const res = await fetch(buildApiUrl('api/sessions'));
      if (res.ok) {
        const data = await res.json();
        set({ sessionsList: data.sessions || [] });
      }
    } catch (e) {
      console.warn('Could not fetch sessions list:', e);
    } finally {
      set({ isLoadingSessions: false });
    }
  },

  loadHistoricalSession: async (sessionId: string) => {
    set({ isLoadingSessions: true });
    try {
      const res = await fetch(buildApiUrl(`api/sessions/${sessionId}`));
      if (res.ok) {
        const data = await res.json();
        const scoreHistory: IterationRecord[] = data.score_history || [];
        const latestIter = scoreHistory.length > 0 ? scoreHistory[scoreHistory.length - 1].iteration : 1;
        set({
          selectedSessionId: sessionId,
          historicalSessionData: {
            campaign: data.campaign || {},
            score_history: scoreHistory,
            reasoning_entries: data.reasoning_entries || [],
            recent_events: data.recent_events || [],
            steps: data.steps || INITIAL_STEPS,
            current_scorecard: data.current_scorecard || (scoreHistory[scoreHistory.length - 1]?.scorecard) || null,
            env_info: data.env_info,
          },
          selectedIteration: latestIter,
        });
      }
    } catch (e) {
      console.error('Failed to load historical session:', e);
    } finally {
      set({ isLoadingSessions: false });
    }
  },

  exitHistoricalSession: () => {
    set({
      selectedSessionId: null,
      historicalSessionData: null,
      selectedIteration: null,
    });
  },

  deleteSession: async (sessionId: string) => {
    try {
      const res = await fetch(buildApiUrl(`api/sessions/${sessionId}`), { method: 'DELETE' });
      if (res.ok) {
        set((state) => ({
          sessionsList: state.sessionsList.filter((s) => s.session_id !== sessionId),
          ...(state.selectedSessionId === sessionId
            ? { selectedSessionId: null, historicalSessionData: null, selectedIteration: null }
            : {}),
        }));
      }
    } catch (e) {
      console.error('Failed to delete session:', e);
    }
  },
}));

if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('mock') === 'true') {
  setTimeout(() => {
    useCampaignStore.getState().loadMockData();
  }, 100);
}
