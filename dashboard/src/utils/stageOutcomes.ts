import type { IterationRecord } from '../store/campaignStore';

// Per-stage outcome deduction / fallback derivation
export function deriveStageOutcomes(record?: IterationRecord | null): Record<string, string> {
  if (record?.stage_outcomes && Object.keys(record.stage_outcomes).length > 0) {
    return record.stage_outcomes;
  }
  const outcomes: Record<string, string> = {
    STAGE_1: 'NOT_REACHED',
    STAGE_2: 'NOT_REACHED',
    STAGE_3: 'NOT_REACHED',
    STAGE_4: 'NOT_REACHED',
  };
  const locked = record?.locked_slots || [];
  if (!record || (!record.scorecard && !record.classification_status)) {
    if (locked.includes('slot_1')) outcomes.STAGE_1 = 'PASSED';
    if (locked.includes('slot_2')) outcomes.STAGE_2 = 'PASSED';
    if (locked.includes('slot_3')) outcomes.STAGE_3 = 'PASSED';
    if (locked.includes('slot_4')) outcomes.STAGE_4 = 'PASSED';
    return outcomes;
  }

  const fs = record.furthest_stage || '';
  const status = record.classification_status || '';
  const staticScore = record.scorecard?.static_evasion_score ?? 0;
  const behaviorScore = record.scorecard?.behavioral_stealth_score ?? 0;
  const callbackScore = record.scorecard?.callback_stability_score ?? 0;

  if (fs === 'STAGE_4_PASSED' || callbackScore >= 80 || status === 'Callback_Established') {
    outcomes.STAGE_1 = 'PASSED';
    outcomes.STAGE_2 = 'PASSED';
    outcomes.STAGE_3 = 'PASSED';
    outcomes.STAGE_4 = 'PASSED';
  } else if (fs === 'STAGE_3_PASSED' || (behaviorScore > 50 && staticScore >= 100)) {
    outcomes.STAGE_1 = 'PASSED';
    outcomes.STAGE_2 = 'PASSED';
    outcomes.STAGE_3 = 'PASSED';
    outcomes.STAGE_4 = status === 'Behavioral_Alert' ? 'FAILED' : 'NOT_REACHED';
  } else if (fs === 'STAGE_2_PASSED' || (behaviorScore > 0 && staticScore >= 100)) {
    outcomes.STAGE_1 = 'PASSED';
    outcomes.STAGE_2 = 'PASSED';
    outcomes.STAGE_3 = 'FAILED';
    outcomes.STAGE_4 = 'NOT_REACHED';
  } else if (fs === 'STAGE_1_PASSED' || staticScore >= 100 || locked.includes('slot_1')) {
    outcomes.STAGE_1 = 'PASSED';
    outcomes.STAGE_2 = status === 'Static_Blocked' ? 'NOT_REACHED' : 'FAILED';
    outcomes.STAGE_3 = 'NOT_REACHED';
    outcomes.STAGE_4 = 'NOT_REACHED';
  } else if (status === 'Static_Blocked' || fs === 'BUILD_FAILED' || (record.scorecard && staticScore === 0 && status)) {
    outcomes.STAGE_1 = 'FAILED';
    outcomes.STAGE_2 = 'NOT_REACHED';
    outcomes.STAGE_3 = 'NOT_REACHED';
    outcomes.STAGE_4 = 'NOT_REACHED';
  } else {
    outcomes.STAGE_1 = locked.includes('slot_1') ? 'PASSED' : staticScore > 0 ? 'PASSED' : 'SKIPPED';
    outcomes.STAGE_2 = locked.includes('slot_2') ? 'PASSED' : 'SKIPPED';
    outcomes.STAGE_3 = locked.includes('slot_3') ? 'PASSED' : 'SKIPPED';
    outcomes.STAGE_4 = locked.includes('slot_4') ? 'PASSED' : 'SKIPPED';
  }
  return outcomes;
}
