// Types for workflow pipeline - mirrors WorkflowRunner 8-step process

/** Step execution status */
export type StepStatus = 'PENDING' | 'RUNNING' | 'SUCCESS' | 'FAILED' | 'SKIPPED';

/** Pipeline step names matching WorkflowRunner methods */
export const PIPELINE_STEPS = [
  { index: 0, name: 'Pre-flight', method: '_step_preflight' },
  { index: 1, name: 'Goal', method: 'goal_definition' },
  { index: 2, name: 'Planning', method: '_step_planning_tactic_driven' },
  { index: 3, name: 'Build', method: '_step_build_render_compile' },
  { index: 4, name: 'Deploy', method: '_step_deploy' },
  { index: 5, name: 'Execute', method: '_step_execute' },
  { index: 6, name: 'Telemetry', method: '_step_collect_telemetry' },
  { index: 7, name: 'Evaluate', method: '_step_evaluate' },
] as const;

/** Single workflow step */
export interface WorkflowStep {
  step_index: number;
  name: string;
  status: StepStatus;
  started_at?: string | number;
  completed_at?: string;
  duration_ms?: number;
  details?: Record<string, any>;
  error?: string;
}

/** Furthest stage reached */
export type FurthestStage =
  | 'BUILD_FAILED'
  | 'BUILD_SUCCESS'
  | 'STAGE_0_START'
  | 'STAGE_1_PASSED'
  | 'STAGE_2_PASSED'
  | 'STAGE_3_PASSED'
  | 'STAGE_4_PASSED';

/** Failure mode from TelemetryEngine */
export type FailureMode =
  | 'EXECUTION_BLOCKED_OR_TERMINATED'
  | 'COMPLETED_BUT_HIGH_TELEMETRY_ALERT'
  | 'STEALTH_SUCCESS';

/** Artifact metadata - mirrors ArtifactMetadata */
export interface ArtifactMetadata {
  artifact_id: string;
  source_path: string;
  binary_path: string;
  sha256: string;
  file_size_bytes: number;
  text_entropy: number;
  rsrc_entropy: number;
  compile_success: boolean;
  compiler_stderr?: string;
}

/** Campaign execution mode */
export type ExecutionMode = 'dry-run' | 'live';

/** Environment type for live mode */
export type EnvironmentType = 'baseline' | 'xdr';

/** Campaign status */
export interface CampaignStatus {
  mode: ExecutionMode;
  env_type?: EnvironmentType;
  current_iteration: number;
  max_iterations: number;
  target_score: number;
  best_score: number;
  is_running: boolean;
  started_at?: string | number;
  algorithm?: string;
  defender_mode?: string;
  monitoring_scope?: string;
  snapshot_name?: string;
  session_id?: string;
}

/** Component health status */
export interface ComponentHealth {
  name: string;
  status: 'healthy' | 'degraded' | 'unhealthy' | 'disabled';
  endpoint: string;
  latency_ms: number;
  details: string;
  error?: string | null;
}

/** Comprehensive system health diagnostic report */
export interface SystemHealthReport {
  overall_status: 'healthy' | 'degraded' | 'unhealthy';
  mode: string;
  timestamp: number;
  duration_ms: number;
  components: Record<string, ComponentHealth>;
}

/** Detailed slot status within an iteration */
export interface SlotDetail {
  slot_id: string; // 'slot_1' | 'slot_2' | 'slot_3' | 'slot_4'
  slot_label: string;
  tactic_id: string;
  name: string;
  tier?: number;
  arm_class?: 'naive' | 'evasion' | 'advanced' | string;
  description: string;
  target_bottleneck: string;
  status: 'MUTATED' | 'LOCKED' | 'ACTIVE';
}

/** 4-Slot architecture configuration for an iteration */
export type SlotConfiguration = Record<string, SlotDetail>;

