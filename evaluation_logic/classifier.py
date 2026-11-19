"""Classification of execution status from aggregated evidence."""

import logging
from evaluation_logic.evidence_aggregator import EvidenceBundle

log = logging.getLogger(__name__)


def classify(ev: EvidenceBundle) -> tuple[str, str]:
    """Classify execution status from evidence bundle.

    Returns:
        (status, reasoning) tuple
        Status: Static_Blocked | Behavioral_Alert | Partial_Success |
                Callback_Established | Runtime_Error
    """
    has_callback = ev.socket_ever_established or ev.msf_session_opened

    # Only flag Runtime_Error if signals are outside window AND no valid callback was established
    if not ev.all_signals_in_window and not has_callback:
        return "Runtime_Error", (
            "Timestamps not within measurement window - possible clock skew "
            "or reading alerts from previous iteration."
        )

    has_defender_static = len(ev.defender_static_events) > 0
    has_defender_behavioral = len(getattr(ev, 'defender_behavioral_events', [])) > 0

    # 1. Defender Static Block
    if has_defender_static and not has_callback:
        return "Static_Blocked", (
            f"Windows Defender statically detected and blocked payload "
            f"({len(ev.defender_static_events)} static events), no callback."
        )

    # 2. Defender Behavioral Alert / Active Kill
    if has_defender_behavioral:
        if ev.msf_session_closed_early or not has_callback:
            return "Behavioral_Alert", (
                f"Windows Defender real-time behavioral protection detected threat "
                f"({len(ev.defender_behavioral_events)} behavioral events) and terminated execution."
            )
        else:
            return "Partial_Success", (
                f"Windows Defender triggered behavioral warning ({len(ev.defender_behavioral_events)} events) "
                f"but callback briefly survived {ev.socket_duration_sec}s."
            )

    # 3. Clean Evasion of Windows Defender (0 Defender events)
    if has_callback:
        if ev.msf_session_closed_early:
            return "Partial_Success", (
                f"Callback established but closed early (<30s) due to payload error/timeout. "
                f"Windows Defender completely evaded (0 alerts)."
            )
        return "Callback_Established", (
            f"Windows Defender completely evaded (0 static, 0 behavioral alerts). "
            f"Callback stable for {ev.socket_duration_sec}s."
        )

    # 4. No callback, Defender didn't alert -> Runtime crash or execution failed
    return "Runtime_Error", (
        "No callback, no Defender alerts - payload crashed or failed to execute."
    )
