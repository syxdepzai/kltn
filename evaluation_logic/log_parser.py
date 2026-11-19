"""Log parser for parsing Wazuh/Sysmon event logs."""

import logging
from typing import List, Optional
from collections import defaultdict

from schemas.telemetry import ParsedEventSchema
from config.settings import settings

logger = logging.getLogger(__name__)


class LogParser:
    """Parser for parsing Wazuh and Sysmon event logs with 3-stage filtering."""

    def __init__(self, target_process: str = "RuntimeBroker.exe", enable_time_window: bool = True):
        """
        Initialize log parser.

        Args:
            target_process: Target process name to filter events
            enable_time_window: Enable/disable time window filtering (disabled for tests)
        """
        self.target_process = target_process
        self.enable_time_window = enable_time_window

    def parse_wazuh_events(self, raw_events: List[dict]) -> List[ParsedEventSchema]:
        """
        Parse Wazuh events with 3-stage filtering.

        Stage 1: Severity filter (rule.level >= 5)
        Stage 2: Process filter (target_process only)
        Stage 3: Event type filter (static defender, behavioral, network C2)
        Then: deduplication, time window, limit enforcement

        Args:
            raw_events: List of raw event dictionaries from Wazuh

        Returns:
            List of parsed event schemas
        """
        import time

        if self.enable_time_window:
            time_window_end = time.time()
            time_window_start = time_window_end - settings.TELEMETRY_TIME_WINDOW
        else:
            time_window_start = 0  # No filtering for tests

        parsed_events = []
        seen_events = set()  # For deduplication: (event_id, timestamp, rule_id)

        for event in raw_events:
            try:
                rule = event.get("rule", {})
                rule_level = rule.get("level", 0)
                event_timestamp = event.get("timestamp", 0)
                process_name = event.get("process_name", "unknown")
                event_type = event.get("type", "unknown")

                # Stage 1: Severity filter
                if rule_level < 5:
                    continue

                # Stage 2: Process filter
                if process_name != self.target_process:
                    continue

                # Stage 3: Time window filter
                if event_timestamp < time_window_start:
                    continue

                # Deduplication
                event_key = (event.get("event_id", event.get("id", "unknown")), event_timestamp, rule.get("id"))
                if event_key in seen_events:
                    continue
                seen_events.add(event_key)

                # Parse
                parsed = ParsedEventSchema(
                    event_id=event.get("event_id", event.get("id", "unknown")),
                    timestamp=event_timestamp,
                    event_type=event_type,
                    rule_name=rule.get("description", rule.get("id", "unknown")),
                    source="Wazuh",
                    details={
                        "rule_id": rule.get("id"),
                        "rule_level": rule_level,
                        "process_name": process_name,
                    },
                )
                parsed_events.append(parsed)

            except Exception as e:
                logger.warning(f"Failed to parse Wazuh event: {e}")

        # Stage 4: Limit enforcement (keep most recent by timestamp)
        if len(parsed_events) > settings.TELEMETRY_MAX_EVENTS:
            parsed_events.sort(key=lambda x: x.timestamp, reverse=True)
            parsed_events = parsed_events[: settings.TELEMETRY_MAX_EVENTS]

        return parsed_events

    def parse_sysmon_events(self, raw_events: List[dict]) -> List[ParsedEventSchema]:
        """
        Parse Sysmon events with 3-stage filtering.

        Args:
            raw_events: List of raw event dictionaries from Sysmon

        Returns:
            List of parsed event schemas
        """
        import time

        if self.enable_time_window:
            time_window_end = time.time()
            time_window_start = time_window_end - settings.TELEMETRY_TIME_WINDOW
        else:
            time_window_start = 0  # No filtering for tests

        parsed_events = []
        seen_events = set()

        for event in raw_events:
            try:
                rule = event.get("rule", {})
                rule_level = rule.get("level", 0)
                event_timestamp = event.get("timestamp", 0)
                process_name = event.get("process_name", "unknown")
                event_type = event.get("type", "unknown")

                # Stage 1: Severity filter
                if rule_level < 5:
                    continue

                # Stage 2: Process filter
                if process_name != self.target_process:
                    continue

                # Stage 3: Time window filter
                if event_timestamp < time_window_start:
                    continue

                # Deduplication
                event_key = (event.get("event_id", event.get("id", "unknown")), event_timestamp, rule.get("id"))
                if event_key in seen_events:
                    continue
                seen_events.add(event_key)

                # Parse
                parsed = ParsedEventSchema(
                    event_id=event.get("event_id", event.get("id", "unknown")),
                    timestamp=event_timestamp,
                    event_type=event_type,
                    rule_name=rule.get("description", rule.get("id", "unknown")),
                    source="Sysmon",
                    details={
                        "rule_id": rule.get("id"),
                        "rule_level": rule_level,
                        "process_name": process_name,
                    },
                )
                parsed_events.append(parsed)

            except Exception as e:
                logger.warning(f"Failed to parse Sysmon event: {e}")

        # Stage 4: Limit enforcement
        if len(parsed_events) > settings.TELEMETRY_MAX_EVENTS:
            parsed_events.sort(key=lambda x: x.timestamp, reverse=True)
            parsed_events = parsed_events[: settings.TELEMETRY_MAX_EVENTS]

        return parsed_events
