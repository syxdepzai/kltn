"""Mock Wazuh client for dry-run mode."""

import logging
import time
from typing import List, Tuple

logger = logging.getLogger(__name__)

# Global counter to track iterations for progressive event simulation
_query_count = 0


def reset_query_count():
    """Reset global mock query counter."""
    global _query_count
    _query_count = 0


class MockWazuhClient:
    """Mock Wazuh client that returns mock events with realistic filtering."""

    def __init__(self):
        """Initialize mock Wazuh client."""
        self.reset()

    def reset(self):
        """Reset internal query count."""
        reset_query_count()

    def query_events(self, since_timestamp: float) -> Tuple[List, str]:
        """
        Return mock security events for testing filtering logic.

        Events follow Wazuh/SIEM rule levels (0-15):
        - Level >= 7: High/Critical severity
        - Level < 7: Low/Medium severity

        Args:
            since_timestamp: Timestamp (not used in mock)

        Returns:
            Tuple of (List of ParsedEventSchema, LLM summary string)
        """
        global _query_count
        _query_count += 1

        logger.info(f"Mock Wazuh query since {since_timestamp} (call #{_query_count})")

        from schemas.telemetry import ParsedEventSchema

        current_time = time.time()

        # Progressive event simulation for best-config tracking test:
        # - Call 1 (Iteration 1): HAS defender events (level 10) + 10 high-severity sysmon events (level 8) → Behavioral_Alert
        # - Call 2 (Iteration 2): NO defender events + 2 low-severity sysmon events (level 5) → Callback_Established
        # - Call 3 (Iteration 3): NO defender events + 1 low-severity sysmon event (level 5) → Callback_Established
        # - Call 4 (Iteration 4): NO defender events + 0 events → Callback_Established
        # - Call 5 (Iteration 5): NO defender events + 0 events → Callback_Established

        event_counts = [10, 2, 1, 0, 0]
        num_behavioral_events = event_counts[min(_query_count - 1, len(event_counts) - 1)]

        structured_events = []

        # Only add defender events in first iteration (call #1)
        # Defender alerts always count as high severity (level >= 7)
        if _query_count == 1:
            structured_events.append(ParsedEventSchema(
                event_id="1116",
                timestamp=current_time - 10,
                event_type="defender",
                rule_name="AMSI scan detected",
                source="Wazuh",
                details={
                    "rule_id": "1116",
                    "rule_level": 10,
                    "process_name": "notepad.exe",
                    "image": "C:\\Windows\\System32\\notepad.exe",
                    "target_image": "",
                    "command_line": "",
                    "granted_access": "",
                    "mitre_ids": [],
                    "mitre_tactics": [],
                    "count": 1,
                },
            ))
            structured_events.append(ParsedEventSchema(
                event_id="1117",
                timestamp=current_time - 20,
                event_type="defender",
                rule_name="Suspicious API call",
                source="Wazuh",
                details={
                    "rule_id": "def-1",
                    "rule_level": 8,
                    "process_name": "notepad.exe",
                    "image": "C:\\Windows\\System32\\notepad.exe",
                    "target_image": "",
                    "command_line": "",
                    "granted_access": "",
                    "mitre_ids": [],
                    "mitre_tactics": [],
                    "count": 1,
                },
            ))

        # Add progressive behavioral events to simulate improvement
        # First iteration: high-severity events with Event ID 8/10 (process_injection)
        # Later iterations: low-severity events
        event_types = ["process_creation", "image_load", "network_connection", "process_access", "thread_creation", "dll_load"]
        for i in range(num_behavioral_events):
            event_type = event_types[i % len(event_types)]
            # High severity in iteration 1, low severity in later iterations
            level = 8 if _query_count == 1 else 5

            # Assign Event IDs for reverse correlation testing
            if _query_count == 1 and i < 2:
                # First 2 events in iteration 1 get Event ID 8 or 10
                event_id_num = "8" if i == 0 else "10"
                event_id = event_id_num
            else:
                event_id = f"evt-behavioral-{i}"

            structured_events.append(ParsedEventSchema(
                event_id=event_id,
                timestamp=current_time - (i + 1) * 5,
                event_type="behavioral",
                rule_name=f"Behavioral {event_type}",
                source="Sysmon",
                details={
                    "rule_id": f"sysmon-behavioral-{i}",
                    "rule_level": level,
                    "process_name": "notepad.exe",
                    "image": "C:\\temp\\loader.exe",
                    "target_image": "C:\\Windows\\System32\\notepad.exe",
                    "command_line": f"loader.exe -{event_type}",
                    "granted_access": "0x1FFFFF",
                    "mitre_ids": ["T1055"] if _query_count == 1 else [],
                    "mitre_tactics": ["Defense Evasion"] if _query_count == 1 else [],
                    "count": 1,
                },
            ))

        logger.info(
            f"Generated {len(structured_events)} events ({num_behavioral_events} behavioral events, "
            f"{'has defender events' if _query_count == 1 else 'no defender events'})"
        )

        # Build LLM summary
        llm_lines = ["=== WAZUH SIEM TELEMETRY SUMMARY ==="]
        for event in structured_events:
            details = event.details
            mitre_str = f"[{', '.join(details['mitre_ids'])}]" if details['mitre_ids'] else ""
            line = f"- [Lvl {details['rule_level']} | EventID {event.event_id}]{mitre_str} {event.rule_name}"
            if details['image'] or details['target_image']:
                flow = f"{details['image']} -> {details['target_image']}" if details['target_image'] else details['image']
                line += f"\n  Process: {flow}"
            if details['command_line']:
                line += f"\n  Detail/Cmd: {details['command_line']}"
            llm_lines.append(line)

        llm_summary = "\n".join(llm_lines)

        return structured_events, llm_summary
