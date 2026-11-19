"""Scoring engine for computing evaluation scores."""

import logging
from typing import Optional

from schemas.state import ArtifactMetadata
from schemas.telemetry import (
    TelemetryReportSchema,
    EvaluationResultSchema,
    ScoreCardSchema,
)

logger = logging.getLogger(__name__)


def clamp(value: float, min_val: float, max_val: float) -> float:
    """
    Clamp value to range [min_val, max_val].

    Args:
        value: Value to clamp
        min_val: Minimum value
        max_val: Maximum value

    Returns:
        Clamped value
    """
    return max(min_val, min(value, max_val))


class ScoringEngine:
    """Engine for computing multi-criteria scores."""

    def __init__(self):
        """Initialize scoring engine."""
        pass

    def compute_scorecard(
        self,
        artifact: ArtifactMetadata,
        telemetry: TelemetryReportSchema,
        evaluation: EvaluationResultSchema,
        monitoring_scope: str = "all",
    ) -> ScoreCardSchema:
        """
        Compute multi-criteria scorecard (25% static, 50% behavioral, 25% callback).

        Args:
            artifact: Artifact metadata
            telemetry: Telemetry report
            evaluation: Evaluation result
            monitoring_scope: Monitoring scope ("all" or "static_only")

        Returns:
            Score card with computed scores
        """
        defender_static_events = getattr(telemetry, 'static_defender_events', []) if telemetry else []

        # 1. Static Evasion Score
        static_evasion_score = self._compute_static_evasion(
            artifact.compile_success,
            evaluation.status,
            defender_static_events=defender_static_events,
        )

        # 2. Behavioral Stealth Score
        defender_behavioral_events = getattr(telemetry, 'behavioral_defender_events', []) if telemetry else []
        # Sysmon events (from wazuh_alerts) for behavioral penalty
        sysmon_behavioral_events = []
        if telemetry and hasattr(telemetry, 'wazuh_alerts'):
            for a in (telemetry.wazuh_alerts or []):
                ev_id = getattr(a, "event_id", None) if hasattr(a, "event_id") else (a.get("event_id", "") if isinstance(a, dict) else "")
                ev_id_str = str(ev_id).upper().replace("SYSMON-", "").replace("SYSMON_", "").strip()
                ev_source = getattr(a, "source", "") if hasattr(a, "source") else (a.get("source", "") if isinstance(a, dict) else "")
                if ev_id_str in ("8", "10") or (str(ev_source).lower() == "sysmon" and ev_id_str in ("8", "10")):
                    sysmon_behavioral_events.append(a)

        behavioral_stealth_score = self._compute_behavioral_stealth(
            defender_behavioral_events,
            evaluation.status,
            sysmon_events=sysmon_behavioral_events,
        )

        # 3. Callback Stability Score
        latency = getattr(telemetry, 'callback_latency_ms', None) if telemetry else None
        callback_stability_score = self._compute_callback_stability(
            evaluation.status,
            latency,
        )

        # 4. Total Weighted Score
        if monitoring_scope == "static_only":
            total_weighted_score = static_evasion_score
            weights = {"static": 1.0, "behavioral": 0.0, "callback": 0.0}
        else:
            weights = {"static": 0.25, "behavioral": 0.50, "callback": 0.25}
            total_weighted_score = (
                weights["static"] * static_evasion_score
                + weights["behavioral"] * behavioral_stealth_score
                + weights["callback"] * callback_stability_score
            )

        # 5. Deduction breakdown — ghi rõ telemetry source gây trừ điểm
        # (minh bạch cho FE + thesis: điểm trừ truy vết được về Defender/Sysmon/C2)
        deduction_details = []
        if static_evasion_score < 100:
            deduction_details.append({
                "source": "defender_static",
                "points_lost": round(weights["static"] * (100 - static_evasion_score), 2),
                "detail": (
                    f"Defender static detection: {len(defender_static_events)} event(s) "
                    f"(EID 1116/1117) -> S_static={static_evasion_score:.0f}"
                ),
            })
        if weights["behavioral"] > 0 and behavioral_stealth_score < 100:
            if defender_behavioral_events or evaluation.status in ("Behavioral_Alert",):
                b_detail = f"Defender behavioral alert (status={evaluation.status}) -> S_behavior={behavioral_stealth_score:.0f}"
            else:
                b_detail = f"Defender behavioral monitoring alert -> S_behavior={behavioral_stealth_score:.0f}"
            deduction_details.append({
                "source": "behavioral_telemetry",
                "points_lost": round(weights["behavioral"] * (100 - behavioral_stealth_score), 2),
                "detail": b_detail,
            })
        if weights["callback"] > 0 and callback_stability_score < 100:
            deduction_details.append({
                "source": "c2_callback",
                "points_lost": round(weights["callback"] * (100 - callback_stability_score), 2),
                "detail": (
                    f"C2 callback stability={callback_stability_score:.0f} "
                    f"(status={evaluation.status}, latency={latency}ms)"
                ),
            })

        return ScoreCardSchema(
            static_evasion_score=static_evasion_score,
            behavioral_stealth_score=behavioral_stealth_score,
            callback_stability_score=callback_stability_score,
            total_weighted_score=round(total_weighted_score, 2),
            deduction_details=deduction_details,
        )

    def _compute_static_evasion(
        self,
        compile_success: bool,
        status: str,
        defender_static_events: list = None,
    ) -> float:
        """
        Compute static evasion score against Windows Defender.

        Formula: 100 if compile_success and status != "Static_Blocked" and no Defender static events, else 0

        Args:
            compile_success: Whether compilation succeeded
            status: Evaluation status
            defender_static_events: List of Defender static detection events

        Returns:
            Static evasion score (0-100)
        """
        if compile_success and status != "Static_Blocked":
            if defender_static_events and len(defender_static_events) > 0:
                return 0.0
            return 100.0
        return 0.0

    def _compute_behavioral_stealth(
        self,
        defender_behavioral_events: list,
        status: str,
        sysmon_events: list = None,
    ) -> float:
        """
        Compute behavioral stealth score against Windows Defender + Sysmon/Wazuh.

        Formula:
        S_behavior = max(0, 100 - P_Defender - P_Sysmon)

        Defender Penalty:
        - Any behavioral event (1116/1117): full block -> 0.0 immediately
        - Behavioral_Alert status: 0.0

        Sysmon Penalty (applied when Defender did NOT block but Wazuh flagged):
        - Sysmon Event 8 (CreateRemoteThread): -27
        - Sysmon Event 10 (ProcessAccess PROCESS_VM_WRITE): -27

        Args:
            defender_behavioral_events: List of Windows Defender behavioral detection events
            status: Evaluation status
            sysmon_events: List of Sysmon/Wazuh event dicts with 'event_id' key

        Returns:
            Behavioral stealth score (0-100)
        """
        if status == "Behavioral_Alert" or (defender_behavioral_events and len(defender_behavioral_events) > 0):
            return 0.0
        elif status in ("Static_Blocked", "Runtime_Error"):
            return 0.0
        elif status == "Partial_Success":
            return 20.0

        # For Callback_Established and no Defender events: check Sysmon penalty
        base_score = 100.0
        if sysmon_events:
            sysmon_penalty_map = {
                "8": 27,    # Sysmon Event 8: CreateRemoteThread
                "10": 27,   # Sysmon Event 10: ProcessAccess with PROCESS_VM_WRITE / ALL_ACCESS
            }
            total_sysmon_penalty = 0
            for evt in sysmon_events:
                ev_id = getattr(evt, "event_id", None) if hasattr(evt, "event_id") else (evt.get("event_id", "") if isinstance(evt, dict) else "")
                evt_id = str(ev_id).upper().replace("SYSMON-", "").replace("SYSMON_", "").strip()
                penalty = sysmon_penalty_map.get(evt_id, 0)
                if penalty > 0:
                    total_sysmon_penalty += penalty
            base_score = max(0.0, base_score - total_sysmon_penalty)

        return base_score

    def _compute_callback_stability(
        self,
        status: str,
        callback_latency_ms: Optional[float],
    ) -> float:
        """
        Compute callback stability score.

        Formula:
        - if status == "Callback_Established": 100 if latency < 5000 else 70
        - elif status == "Partial_Success": 50
        - else: 0

        Args:
            status: Evaluation status
            callback_latency_ms: Callback latency in milliseconds

        Returns:
            Callback stability score (0-100)
        """
        if status == "Callback_Established":
            if callback_latency_ms is not None and callback_latency_ms < 5000:
                return 100.0
            return 70.0
        elif status == "Partial_Success":
            return 20.0
        return 0.0

