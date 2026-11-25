// Types for AI reasoning traces - mirrors ExecutionPlanSchema, TacticScoresSchema, PolicyUpdateSchema

/** Phase of the reasoning pipeline */
export type ReasoningPhase = 'planning' | 'tactic_selection' | 'evaluation' | 'state_update';

/** Single tactic score from LLM */
export interface TacticScore {
  tactic_id: string;
  score: number; // 0.0 - 1.0
}

/** UCB selection result */
export interface UCBResult {
  selected_tactic: string;
  ucb_score: number;
  force_param_mutation: boolean;
}

/** A single reasoning entry in the timeline */
export interface ReasoningEntry {
  id: string;
  iteration: number;
  timestamp: string;
  phase: ReasoningPhase;
  thought_process: string;
  reasoning_trace?: string; // DeepSeek-R1 <think> content
  tactic_scores?: TacticScore[];
  ucb_result?: UCBResult;
  telemetry_root_cause?: string;
  root_cause_analysis?: string;
}

/** State update action after evaluation */
export type StateAction = 'PROMOTED_NEW_BEST' | 'ROLLBACK' | 'BLACKLISTED';

/** State update result */
export interface StateUpdate {
  action: StateAction;
  delta_score: number;
  best_score: number;
  current_score: number;
  blacklisted?: string;
  locked_slots: string[];
  failure_slot?: string;
}
