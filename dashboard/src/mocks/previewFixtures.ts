import type { WorkflowStep } from '../types/workflow';
import type { CampaignStatus, SystemHealthReport } from '../types/workflow';
import type { ReasoningEntry } from '../types/reasoning';
import type { ParsedEvent, ScoreCard } from '../types/telemetry';
import type { IterationRecord } from '../store/campaignStore';

export const DEFAULT_COMPLETED_STEPS: WorkflowStep[] = [
  { step_index: 0, name: 'Pre-flight', status: 'SUCCESS', duration_ms: 1100 },
  { step_index: 1, name: 'Goal', status: 'SUCCESS', duration_ms: 20 },
  { step_index: 2, name: 'Planning', status: 'SUCCESS', duration_ms: 2800 },
  { step_index: 3, name: 'Build', status: 'SUCCESS', duration_ms: 12400 },
  { step_index: 4, name: 'Deploy', status: 'SUCCESS', duration_ms: 2900 },
  { step_index: 5, name: 'Execute', status: 'SUCCESS', duration_ms: 4800 },
  { step_index: 6, name: 'Telemetry', status: 'SUCCESS', duration_ms: 6100 },
  { step_index: 7, name: 'Evaluate', status: 'SUCCESS', duration_ms: 3200 },
];

export interface PreviewFixtureHandlers {
  setCampaign: (campaign: Partial<CampaignStatus>) => void;
  setSteps: (steps: WorkflowStep[]) => void;
  addIterationRecord: (record: IterationRecord) => void;
  setCurrentScorecard: (scorecard: ScoreCard | null) => void;
  addReasoningEntry: (entry: ReasoningEntry) => void;
  setSecurityEvents: (events: ParsedEvent[]) => void;
  setSystemHealth?: (health: SystemHealthReport | null) => void;
}

export function applyPreviewState(
  reviewState: 'running' | 'completed',
  handlers: PreviewFixtureHandlers
): void {
  const {
    setCampaign,
    setSteps,
    addIterationRecord,
    setCurrentScorecard,
    addReasoningEntry,
    setSecurityEvents,
  } = handlers;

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
    } as unknown as IterationRecord);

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
    } as unknown as IterationRecord);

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
      response_preview:
        '<think>\nQuan sát kết quả vòng lặp 2: Điểm số đã tăng từ 45.0 lên 64.5 nhờ kỹ thuật SLOT_3_02 (Direct Syscall). Tuy nhiên, nhật ký Sysmon Event 10 vẫn ghi nhận cảnh báo khi inject vào RuntimeBroker.exe.\n\nNhóm nghiên cứu quyết định kích hoạt SLOT_4_04 (Early Bird APC Injection). Bằng cách khởi tạo tiến trình đích ở trạng thái SUSPENDED, shellcode được ghi vào hàng đợi APC trước khi luồng chính bắt đầu, giúp vượt qua cơ chế hook kiểm tra bộ nhớ của EDR.\n</think>\n\nĐề xuất: Lựa chọn SLOT_4_04 (Early Bird APC) cho Vòng 3.',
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
      },
    } as unknown as ReasoningEntry);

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
    return;
  }

  // 'completed' state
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
  } as unknown as IterationRecord);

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
  } as unknown as IterationRecord);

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
  } as unknown as IterationRecord);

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
  } as unknown as IterationRecord);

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
  } as unknown as IterationRecord);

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
    response_preview:
      '<think>\nĐánh giá kết quả vòng 4: Điểm số đạt 78.5/80. Cần thêm một bước đột phá ở Slot 1 để vượt ngưỡng hội tụ 80 điểm.\n\nLựa chọn SLOT_1_04 (Section Renaming & Low Entropy Padding) để giảm thiểu phân tích tĩnh từ Windows Defender.\n</think>\n\nQuyết định: Hoàn thiện cấu hình 4 slot tối ưu cho đợt tấn công kiểm thử cuối.',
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
    },
  } as unknown as ReasoningEntry);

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
