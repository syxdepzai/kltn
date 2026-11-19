"""Evidence aggregation from 3 independent sources for callback detection."""

import logging
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import List, Dict, Any, Optional

log = logging.getLogger(__name__)

from datetime import datetime, timedelta
from typing import Optional, Union

def _safe_to_datetime(val: Any) -> Optional[datetime]:
    dt: Optional[datetime] = None
    if val is None:
        return None
    if isinstance(val, datetime):
        dt = val
    elif isinstance(val, (int, float)):
        try:
            dt = datetime.fromtimestamp(val)
        except Exception:
            return None
    elif isinstance(val, str):
        s = val.strip()
        if s.endswith("Z"):
            s = s[:-1] + "+00:00"
        try:
            dt = datetime.fromisoformat(s)
        except Exception:
            try:
                dt = datetime.fromtimestamp(float(s))
            except Exception:
                return None
    if dt is not None and dt.tzinfo is not None:
        # Normalize offset-aware datetime to local naive datetime to prevent TypeError on comparison
        dt = dt.astimezone().replace(tzinfo=None)
    return dt



@dataclass
class EvidenceBundle:
    """Aggregated evidence from 3 sources."""
    # Layer 1: PowerShell poll result
    socket_ever_established: bool
    socket_duration_sec: float
    socket_first_ts: Optional[datetime]
    socket_states_observed: List[str]

    # Layer 2A: MSF session evidence
    msf_session_opened: bool
    msf_session_closed_early: bool  # closed < 30s after opened

    # Layer 2B: Wazuh endpoint evidence
    defender_static_events: List[Dict[str, Any]]
    defender_behavioral_events: List[Dict[str, Any]]
    sysmon_behavioral_events: List[Dict[str, Any]]

    # Sanity check
    all_signals_in_window: bool


# Set of benign system background noise processes in Windows 11 to ignore
IGNORED_SYSTEM_PROCESSES = {
    "backgroundtaskhost.exe",
    "mpsigstub.exe",
    "tiworker.exe",
    "trustedinstaller.exe",
    "searchindexer.exe",
    "searchhost.exe",
    "startmenuexperiencehost.exe",
    "w32tm.exe",
}

def is_benign_system_noise(alert_dict: Dict[str, Any]) -> bool:
    """Check if an alert is caused by benign Windows background tasks or harness automation."""
    details = alert_dict.get("details", {})
    image = str(details.get("image", "")).lower()
    cmd = str(details.get("command_line", "")).lower()
    proc = str(details.get("process_name", "")).lower()
    rule_name = str(alert_dict.get("rule_name", "")).lower()

    # Check against known system background processes
    for p in IGNORED_SYSTEM_PROCESSES:
        if image.endswith(p) or proc == p:
            return True

    # Check for Windows Backup / AppX maintenance tasks
    if "windowsbackup" in cmd or "appx" in cmd:
        return True

    # Check for test harness automation commands
    harness_keywords = [
        "start-sleep",
        "exec_probe.ps1",
        "sftp-server",
        "w32tm",
        "wazuhsvc",
        "net accounts",
        "net1 accounts",
        "net1 user",
        "get-process",
    ]
    if any(h in cmd for h in harness_keywords):
        return True

    return False


class EvidenceAggregator:
    """Aggregate evidence from 3 independent sources with timestamp cross-check."""

    def __init__(self, window_sec: int = 90):
        self.window_sec = window_sec

    def aggregate(
        self,
        timestamp_start: datetime,
        socket_probe: Dict[str, Any],
        msf_data: Dict[str, Any],
        wazuh_alerts: List[Dict[str, Any]],
        monitoring_scope: str = "all",
    ) -> EvidenceBundle:
        """Aggregate evidence from 3 sources with timestamp cross-check.

        Args:
            timestamp_start: Iteration start time
            socket_probe: Result from socket_probe.ps1 (JSON dict)
            msf_data: MSF session data from uplink_listener
            wazuh_alerts: Wazuh alerts from monitoring_client
            monitoring_scope: Monitoring scope ("all" or "static_only")

        Returns:
            EvidenceBundle with aggregated evidence
        """
        timestamp_start = _safe_to_datetime(timestamp_start) or datetime.now()
        window_end = timestamp_start + timedelta(seconds=self.window_sec)

        # Parse socket probe result
        socket_ever_established = socket_probe.get("ever_established", False)
        socket_duration_sec = socket_probe.get("duration_sec", 0.0)
        socket_first_ts = _safe_to_datetime(socket_probe.get("first_ts"))
        if socket_probe.get("first_ts") and socket_first_ts is None:
            log.warning(f"Invalid socket_first_ts: {socket_probe.get('first_ts')}")
        socket_states = socket_probe.get("states_list", "").split(",") if socket_probe.get("states_list") else []

        # Layer 2A - MSF session evidence (with safe datetime coercion & clock skew tolerance)
        sessions = msf_data.get("sessions", [])
        in_window_sessions = []
        for s in sessions:
            opened_at_dt = _safe_to_datetime(s.get("opened_at"))
            if opened_at_dt:
                if (timestamp_start - timedelta(seconds=60)) <= opened_at_dt <= (window_end + timedelta(seconds=60)):
                    in_window_sessions.append(s)
            else:
                in_window_sessions.append(s)
        msf_opened = len(in_window_sessions) > 0

        raw_lifecycle = msf_data.get("lifecycle", [])
        if isinstance(raw_lifecycle, dict):
            lifecycle_events = raw_lifecycle.get("events", [])
        elif isinstance(raw_lifecycle, list):
            lifecycle_events = raw_lifecycle
        else:
            lifecycle_events = []
        msf_closed_early = False
        if msf_opened and lifecycle_events:
            # Check if closed within 30s of opening
            opened_ts = None
            for e in lifecycle_events:
                if e.get("event") == "opened" and e.get("timestamp"):
                    opened_ts = _safe_to_datetime(e.get("timestamp"))
                elif e.get("event") == "closed" and opened_ts:
                    closed_ts = _safe_to_datetime(e.get("timestamp"))
                    if closed_ts and opened_ts:
                        duration = (closed_ts - opened_ts).total_seconds()
                        if duration < 30:
                            msf_closed_early = True

        # Layer 2B - Wazuh endpoint evidence
        # Wazuh query already filters by timestamp, so no need to filter again
        in_window_alerts = wazuh_alerts
        defender_static = []
        defender_behavioral = []
        sysmon_behavioral = []
        for a in in_window_alerts:
            alert_dict = a.model_dump() if hasattr(a, 'model_dump') else a
            
            # Lấy event_id từ nhiều nguồn có thể có
            event_id = str(alert_dict.get("event_id", ""))
            if not event_id and "data" in alert_dict:
                event_id = str(alert_dict["data"].get("win", {}).get("system", {}).get("eventID", ""))
            
            # Extract severity level
            details = alert_dict.get("details", {})
            level = int(details.get("rule_level", 0)) if isinstance(details, dict) else 0

            # Extract provider & rule details
            provider_name = ""
            if "data" in alert_dict:
                provider_name = str(alert_dict["data"].get("win", {}).get("system", {}).get("providerName", ""))
            elif isinstance(details, dict):
                provider_name = str(details.get("provider_name", ""))
            
            rule_desc = (
                str(alert_dict.get("rule_name", "")) + " " +
                str(alert_dict.get("desc", "")) + " " +
                str(details.get("threat_name", "") if isinstance(details, dict) else "") + " " +
                str(details.get("desc", "") if isinstance(details, dict) else "")
            ).lower()
            src_str = str(alert_dict.get("source", "")).lower()

            # Real Windows Defender threat detections: Event 1116, 1117, 1118, 1119, 1006, 1007
            # Note: Event 5007 is "Antimalware platform configuration changed" (informational, level 5)
            # and MUST NEVER be treated as a threat detection or behavioral alert.
            is_defender_threat = (
                event_id in ("1116", "1117", "1118", "1119", "1006", "1007")
                or (
                    ("defender" in provider_name.lower() or src_str == "wazuh" or "defender" in rule_desc)
                    and event_id != "5007"
                    and level >= 7
                    and any(k in rule_desc for k in ["detected", "threat", "malware", "quarantined", "blocked", "amsi", "virtool", "trojan"])
                )
            )

            # Defender threat events: evaluation target
            if is_defender_threat:
                # Distinguish static vs behavioral Defender detection
                is_behavioral_pattern = any(k in rule_desc for k in ["behavior", "amsi", "memory", "injection", "hollowing", "exploit", "trojan:win32/meterpreter"])
                if is_behavioral_pattern or (socket_ever_established and level >= 7):
                    defender_behavioral.append(alert_dict)
                    log.info(f"Windows Defender BEHAVIORAL detection: event_id={event_id}, rule={alert_dict.get('rule_name', '')}")
                else:
                    defender_static.append(alert_dict)
                    log.info(f"Windows Defender STATIC detection: event_id={event_id}, rule={alert_dict.get('rule_name', '')}")
            # Sysmon events: stored for telemetry logging & UI dashboard display (observability only)
            elif monitoring_scope != "static_only" and level >= 7 and event_id in ("1", "8", "10", "25"):
                if is_benign_system_noise(alert_dict):
                    log.debug(f"Ignoring benign system/harness alert from behavioral scoring: {alert_dict.get('rule_name', '')}")
                else:
                    sysmon_behavioral.append(alert_dict)
                    log.info(f"Sysmon telemetry (observability only): event_id={event_id}, level={level}")
            # else: skip (level < 7 = workflow noise / informational)

        # Sanity check: all timestamps must be within [start, start + window + 30s]
        all_in_window = True
        if socket_first_ts:
            if not ((timestamp_start - timedelta(seconds=60)) <= socket_first_ts <= (window_end + timedelta(seconds=60))):
                all_in_window = False
                log.warning(f"Socket timestamp {socket_first_ts} outside window with skew tolerance")

        return EvidenceBundle(
            socket_ever_established=socket_ever_established,
            socket_duration_sec=socket_duration_sec,
            socket_first_ts=socket_first_ts,
            socket_states_observed=socket_states,
            msf_session_opened=msf_opened,
            msf_session_closed_early=msf_closed_early,
            defender_static_events=defender_static,
            defender_behavioral_events=defender_behavioral,
            sysmon_behavioral_events=sysmon_behavioral,
            all_signals_in_window=all_in_window,
        )
