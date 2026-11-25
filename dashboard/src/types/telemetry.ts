// Types for telemetry data - mirrors ParsedEventSchema, TelemetryReportSchema, ScoreCardSchema, EvaluationResultSchema

/** Event source */
export type EventSource = 'Wazuh' | 'Sysmon';

/** Severity level ranges */
export type SeverityLevel = 'critical' | 'high' | 'medium' | 'low';

/** Parsed security event from Wazuh/Sysmon - mirrors ParsedEventSchema */
export interface ParsedEvent {
  event_id: string;
  timestamp: number; // epoch
  event_type: string;
  rule_name: string | null;
  source: EventSource;
  details: Record<string, any>;
}

/** Telemetry report for an iteration - mirrors TelemetryReportSchema */
export interface TelemetryReport {
  callback_received: boolean;
  callback_latency_ms: number | null;
  static_defender_events: ParsedEvent[];
  behavioral_sysmon_events: ParsedEvent[];
  time_to_detect_seconds: number | null;
  host_exit_code: number | null;
  host_stdout: string | null;
  host_stderr: string | null;
  process_alive: boolean | null;
  socket_connected: boolean | null;
  wazuh_alerts: any[];
}

/** Telemetry digest entry (top-5 compressed alerts) */
export interface TelemetryDigest {
  rule_id: string;
  level: number;
  description: string;
  mitre_techniques: string[];
  sysmon_event_id: string;
  count: number;
}

/** Evaluation status - mirrors EvaluationResultSchema.status */
export type EvaluationStatus =
  | 'Static_Blocked'
  | 'Behavioral_Alert'
  | 'Callback_Established'
  | 'Runtime_Error'
  | 'Partial_Success'
  | 'Network_Failed';

/** Evaluation result - mirrors EvaluationResultSchema */
export interface EvaluationResult {
  thought_process: string;
  status: EvaluationStatus;
  triggered_rules: string[];
  summary_analysis: string;
  failed_skill_id: string;
  triggered_siem_signatures: string[];
}

/** Score card - mirrors ScoreCardSchema */
export interface ScoreCard {
  static_evasion_score: number;      // 0 or 100
  behavioral_stealth_score: number;  // 0-100
  callback_stability_score: number;  // 0/30/70/100
  total_weighted_score: number;      // weighted sum (30% + 40% + 30%)
  /** Breakdown of where points were deducted — telemetry source per deduction */
  deduction_details?: DeductionDetail[];
}

/** Single score deduction with its telemetry source (Defender/Sysmon/C2) */
export interface DeductionDetail {
  source: 'defender_static' | 'behavioral_telemetry' | 'c2_callback' | string;
  points_lost: number;
  detail: string;
}

/** Detailed score from ScoringEngine.compute_score() */
export interface DetailedScore {
  total_score: number;
  progress_score: number;  // 0-70 checkpoint-based
  stealth_score: number;   // 0-30
  noise_penalty: number;
}

/** Helper: get severity level from numeric level */
export function getSeverityLevel(level: number): SeverityLevel {
  if (level >= 10) return 'critical';
  if (level >= 7) return 'high';
  if (level >= 4) return 'medium';
  return 'low';
}
