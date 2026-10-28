"""Tactic and state digest schemas."""

from pydantic import BaseModel, Field, field_validator
from typing import Literal, Dict, Any, List, Optional


class TacticMetadata(BaseModel):
    """Metadata for a single tactic."""
    tactic_id: str
    slot: Literal["slot_1", "slot_2", "slot_3", "slot_4"]  # Changed from stage to slot
    tier: int = Field(default=1, ge=1, le=3, description="Skill tier (1=basic/weak, 2=intermediate, 3=advanced/strong)")
    arm_class: Optional[str] = Field(default="evasion", description="Flat bandit classification: naive, evasion, or advanced")
    name: str
    description: str
    target_bottleneck: str = Field(
        description="Bottleneck this tactic solves: static_signature, etw_detection, amsi_detection, injection_detection"
    )
    solves_telemetry_alerts: List[str] = Field(
        default_factory=list,
        description="Telemetry alerts this tactic solves"
    )
    introduces_telemetry_risks: List[str] = Field(
        default_factory=list,
        description="Telemetry risks this tactic introduces"
    )
    parameters: Dict[str, Any] = Field(
        default_factory=dict,
        description="Tactic parameters with type, range/options, default"
    )
    template_snippet_path: str = Field(
        default="",
        description="Path to Jinja2 snippet file for this tactic"
    )


class StateDigest(BaseModel):
    """Digest of current execution state."""
    locked_success: Dict[str, Any] = Field(
        default_factory=dict,
        description="Modules that succeeded with their config"
    )
    bottleneck: str = Field(
        description="Current bottleneck: static_signature, etw_detection, amsi_detection, injection_detection"
    )
    bottleneck_details: Dict[str, Any] = Field(
        default_factory=dict,
        description="Telemetry causing failure"
    )
    available_tactics: List[str] = Field(
        default_factory=list,
        description="Tactic IDs that can solve this bottleneck"
    )
    tried_tactics: List[str] = Field(
        default_factory=list,
        description="Tactics already tried at this bottleneck (blacklist)"
    )
    # New fields from TelemetryEngine
    furthest_stage: str = Field(default="BUILD_SUCCESS", description="Furthest checkpoint reached")
    locked_slots: List[str] = Field(default_factory=list, description="Slots that passed successfully")
    bottleneck_slot: Optional[str] = Field(default=None, description="Slot causing bottleneck (slot_1-4)")
    failure_mode: str = Field(default="UNKNOWN", description="EXECUTION_BLOCKED_OR_TERMINATED, COMPLETED_BUT_HIGH_TELEMETRY_ALERT, STEALTH_SUCCESS")
    telemetry_digest: List[Dict[str, Any]] = Field(default_factory=list, description="Top-5 telemetry alerts for LLM")
    current_tier: int = Field(default=1, ge=1, le=3, description="Current escalation tier for bottleneck slot")
    stage_outcomes: Dict[str, str] = Field(
        default_factory=dict,
        description="Per-stage outcome từ payload checkpoints: PASSED/FAILED/SKIPPED/ABORTED/NOT_REACHED"
    )


class TacticScore(BaseModel):
    """Score for a single tactic from LLM."""
    tactic_id: str
    score: float = Field(ge=0.0, le=1.0, description="LLM score from 0.0 to 1.0")

    @field_validator("score", mode="before")
    @classmethod
    def clamp_or_scale_score(cls, v: Any) -> float:
        try:
            val = float(v)
        except (TypeError, ValueError):
            return 0.5
        if 1.0 < val <= 100.0:
            val = val / 100.0
        return max(0.0, min(1.0, val))


class TacticScoresSchema(BaseModel):
    """LLM output for scoring all available tactics."""
    scores: List[TacticScore] = Field(description="List of tactic scores for all available tactics")
    reasoning: str = Field(default="", description="LLM reasoning for the scores")
    telemetry_root_cause: str = Field(default="", description="LLM analysis of telemetry root cause")
    reasoning_trace: str = Field(default="", description="DeepSeek-R1 thinking trace (`` content)")
    recommended_params: Dict[str, Dict[str, Any]] = Field(default_factory=dict, description="Recommended parameters for each tactic")


class BottleneckInferenceSchema(BaseModel):
    """LLM output for bottleneck slot inference from raw observations."""
    bottleneck_slot: Literal["slot_1", "slot_2", "slot_3", "slot_4"] = Field(
        description="Slot gây bottleneck cần mutate ở iteration tới"
    )
    reasoning: str = Field(default="", description="LLM giải thích tại sao slot này là bottleneck")
