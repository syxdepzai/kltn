"""Telemetry and evaluation schemas."""

from pydantic import BaseModel, Field, model_validator
from typing import Literal, Optional, Any


class ParsedEventSchema(BaseModel):
    """Parsed security event from monitoring systems."""

    event_id: str
    timestamp: float
    event_type: str
    rule_name: Optional[str] = None
    source: str
    details: dict


class TelemetryReportSchema(BaseModel):
    """Collected telemetry from monitoring systems."""

    callback_received: bool
    callback_latency_ms: Optional[float] = None
    static_defender_events: list[ParsedEventSchema]
    behavioral_defender_events: list[ParsedEventSchema] = Field(default_factory=list)
    behavioral_sysmon_events: list[ParsedEventSchema]
    time_to_detect_seconds: Optional[float] = None
    
    # Host runner telemetry from SSH execution
    host_exit_code: Optional[int] = None
    host_stdout: Optional[str] = None
    host_stderr: Optional[str] = None
    process_alive: Optional[bool] = None
    socket_connected: Optional[bool] = None

    # Raw wazuh alerts for evidence aggregation
    wazuh_alerts: list = Field(default_factory=list)


class EvaluationResultSchema(BaseModel):
    """Evaluation result classification."""

    # Lớp 1: Trường suy nghĩ đầu tiên
    thought_process: str = Field(
        description="Analysis of why this execution result was classified this way. Include reasoning about triggered rules and telemetry patterns."
    )
    status: Literal[
        "Static_Blocked",
        "Behavioral_Alert",
        "Callback_Established",
        "Runtime_Error",
        "Partial_Success",
        "Network_Failed"
    ]
    triggered_rules: list[str]
    summary_analysis: str
    failed_skill_id: str = Field(
        default="unknown",
        description="Skill ID that failed (e.g., 'static_evasion', 'etw_patching', 'amsi_bypass', 'syscall_execution', 'process_injection', 'c2_evasion_profile')"
    )
    triggered_siem_signatures: list[str] = Field(
        default_factory=list,
        description="List of specific SIEM signatures/rules that were triggered"
    )

    @model_validator(mode="before")
    @classmethod
    def auto_fix_missing_fields(cls, data: Any) -> Any:
        """Auto-fill defaults if model forgets required fields."""
        if not isinstance(data, dict):
            return data

        data.setdefault("thought_process", "Analyzing telemetry and detection patterns.")
        data.setdefault("summary_analysis", "Evaluation result based on telemetry analysis.")
        data.setdefault("failed_skill_id", "unknown")
        data.setdefault("triggered_siem_signatures", [])

        return data


class ScoreCardSchema(BaseModel):
    """Scoring metrics with weighted total."""

    static_evasion_score: float
    behavioral_stealth_score: float
    callback_stability_score: float
    total_weighted_score: float
    # Minh bạch nguồn trừ điểm cho FE: mỗi entry ghi rõ telemetry source
    # (defender_static / defender_behavioral / sysmon_8 / sysmon_10 / c2_callback)
    # gây mất bao nhiêu điểm weighted — không phải "điểm trừ mơ hồ".
    deduction_details: list = Field(default_factory=list)
