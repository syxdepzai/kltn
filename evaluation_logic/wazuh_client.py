"""Wazuh client for querying security events with noise filtering."""

import logging
import requests
import urllib3
import time
from datetime import datetime, timedelta
from collections import Counter
from typing import List

from config.settings import settings

logger = logging.getLogger(__name__)

# Disable SSL warnings for self-signed certificates
urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)


class WazuhClient:
    """Client for querying Wazuh security events with intelligent filtering."""

    def __init__(self):
        """Initialize Wazuh client with settings."""
        # Use Indexer URL for direct OpenSearch query (port 9200)
        self.indexer_url = settings.WAZUH_INDEXER_URL
        self.username = settings.WAZUH_USERNAME
        self.password = settings.WAZUH_PASSWORD
        self.agent_id = settings.WAZUH_AGENT_ID

        # Critical EventIDs for Red Team / Process Injection / Evasion
        # Sysmon: 1 (Process Create), 3 (Network), 7 (Image Load), 8 (CreateRemoteThread),
        #        10 (ProcessAccess), 11 (FileCreate)
        # Defender: 1116 (Malware Detected), 1117 (Action Taken)
        # PowerShell: 4104 (ScriptBlock Logging)
        self.critical_event_ids = ["1", "3", "7", "8", "10", "11", "1116", "1117", "4104"]

        # Noise processes to ignore if level is low
        self.noise_processes = (
            "\\svchost.exe", "\\SearchIndexer.exe", "\\ossec-agent.exe",
            "\\wazuh-agent.exe", "\\MsMpEng.exe", "\\conhost.exe", "\\backgroundTaskHost.exe"
        )

    def query_events(self, since_timestamp: float) -> tuple[List, str]:
        """
        Query security events from Wazuh after timestamp.

        Args:
            since_timestamp: Unix timestamp to query events after

        Returns:
            Tuple of (List of ParsedEventSchema, LLM summary string)
        """
        if settings.MODE == "dry-run":
            logger.info(f"Dry-run: returning mock telemetry since {since_timestamp}")
            return self._get_mock_telemetry()

        if not self.indexer_url:
            logger.warning("WAZUH_INDEXER_URL not configured, using mock telemetry")
            return self._get_mock_telemetry()

        # Live mode: query Wazuh Indexer with intelligent filtering
        try:
            logger.info(f"Querying Wazuh Indexer since {since_timestamp}")
            lookback_seconds = 15  # Only compensate for clock skew, avoid overlap with previous iteration
            max_results = settings.TELEMETRY_MAX_EVENTS or 100

            # Retry once after a delay: right after VM revert the Wazuh agent
            # reconnects and the indexer can be briefly overloaded -> read timeouts.
            raw_events = None
            for attempt in range(2):
                try:
                    raw_events = self.fetch_recent_telemetry(since_timestamp, lookback_seconds, max_results)
                    break
                except Exception as fetch_err:
                    if attempt == 0:
                        logger.warning(f"Wazuh Indexer query attempt 1 failed ({fetch_err}), retrying in 15s...")
                        time.sleep(15)
                    else:
                        raise
            logger.info(f"Fetched {len(raw_events)} events from Wazuh Indexer")

            structured_events = self._parse_to_schema_and_dedup(raw_events)
            llm_summary = self.format_for_llm(structured_events)

            return structured_events, llm_summary
        except Exception as e:
            logger.error(f"Failed to query Wazuh Indexer: {e}")
            if settings.MODE == "live":
                raise RuntimeError(f"Wazuh Indexer communication failure in live mode: {e}")
            return self._get_mock_telemetry()

    def fetch_recent_telemetry(self, since_timestamp: float, lookback_seconds=45, max_results=100) -> List[dict]:
        """
        Fetch events from Wazuh Indexer within execution time window.

        Args:
            since_timestamp: Unix timestamp to query events after (from workflow)
            lookback_seconds: Time window in seconds to look back (fallback)
            max_results: Maximum number of events to return

        Returns:
            List of raw event dictionaries
        """
        # Convert Unix timestamp to UTC datetime string
        # Use lookback_seconds to account for clock drift
        start_time = datetime.utcfromtimestamp(since_timestamp - lookback_seconds).strftime("%Y-%m-%dT%H:%M:%S.000Z")
        logger.info(f"Querying Wazuh Indexer from {start_time} (timestamp: {since_timestamp}, lookback: {lookback_seconds}s)")

        query = {
            "size": max_results,
            "sort": [{"timestamp": {"order": "asc"}}],
            # Server-side field pruning: only return essential fields
            "_source": [
                "timestamp",
                "rule.id",
                "rule.level",
                "rule.description",
                "rule.mitre.id",
                "rule.mitre.tactic",
                "data.win.system.eventID",
                "data.win.system.providerName",
                "data.win.eventdata.image",
                "data.win.eventdata.commandLine",
                "data.win.eventdata.sourceImage",
                "data.win.eventdata.targetImage",
                "data.win.eventdata.grantedAccess",
                "data.win.eventdata.scriptBlockText",
                "data.win.eventdata.threatName"
            ],
            "query": {
                "bool": {
                    "filter": [
                        {"term": {"agent.id": self.agent_id}},
                        {"range": {"timestamp": {"gte": start_time}}}
                    ],
                    # Intelligent filter: (Level >= 5) OR (Has MITRE tag) OR (Critical EventID) OR (Defender events)
                    "should": [
                        {"range": {"rule.level": {"gte": 5}}},
                        {"exists": {"field": "rule.mitre.id"}},
                        {"terms": {"data.win.system.eventID": self.critical_event_ids}},
                        {"terms": {"data.win.system.providerName": ["Microsoft-Windows-Defender"]}}
                    ],
                    "minimum_should_match": 1
                }
            }
        }

        try:
            response = requests.post(
                f"{self.indexer_url}/wazuh-alerts-*/_search",
                auth=(self.username, self.password),
                json=query,
                verify=False,
                timeout=10
            )
            response.raise_for_status()
            hits = response.json().get("hits", {}).get("hits", [])
            return [hit["_source"] for hit in hits]
        except Exception as e:
            logger.error(f"Wazuh Indexer query error: {e}")
            if settings.MODE == "live":
                raise RuntimeError(f"Wazuh Indexer query failed: {e}")
            return []

    def _parse_to_schema_and_dedup(self, raw_events: List[dict]) -> List:
        """
        Parse raw events into ParsedEventSchema with deduplication.

        Args:
            raw_events: List of raw event dictionaries

        Returns:
            List of ParsedEventSchema objects with deduplication
        """
        from schemas.telemetry import ParsedEventSchema

        signature_counter = Counter()
        parsed_records = {}

        for ev in raw_events:
            if self._is_benign_noise(ev):
                continue

            # PARSE TIMESTAMP from raw event (ISO8601 format "2026-10-30T17:21:48.000Z")
            ts_str = ev.get("timestamp", "")
            try:
                if ts_str.endswith("Z"):
                    ts_str = ts_str[:-1] + "+00:00"
                ts_unix = datetime.fromisoformat(ts_str).timestamp()
            except (ValueError, AttributeError, TypeError):
                ts_unix = time.time()  # Fallback to now

            rule = ev.get("rule", {})
            win_sys = ev.get("data", {}).get("win", {}).get("system", {})
            ev_data = ev.get("data", {}).get("win", {}).get("eventdata", {})

            # Extract event_id with multiple fallbacks
            event_id = win_sys.get("eventID")
            if not event_id or event_id == "N/A":
                # Fallback: try other positions in raw event
                event_id = (
                    ev.get("event_id")
                    or ev.get("data", {}).get("win", {}).get("eventdata", {}).get("eventID")
                    or ev_data.get("eventID")
                    or "N/A"
                )
            event_id = str(event_id)
            level = rule.get("level", 0)
            desc = rule.get("description", "Unknown Event")
            mitre_ids = rule.get("mitre", {}).get("id", [])
            mitre_tactics = rule.get("mitre", {}).get("tactic", [])

            # Flexibly extract Image/Target based on EventID type
            src_img = ev_data.get("sourceImage") or ev_data.get("image") or ""
            tgt_img = ev_data.get("targetImage") or ""
            cmd = ev_data.get("commandLine") or ev_data.get("scriptBlockText") or ev_data.get("threatName") or ""

            # Truncate long PowerShell scripts
            if len(cmd) > 250:
                cmd = cmd[:250] + "...[TRUNCATED]"

            # Create signature key for deduplication (using behavior, not timestamp)
            sig_key = (event_id, desc, src_img, tgt_img, cmd)
            signature_counter[sig_key] += 1

            if sig_key not in parsed_records:
                # Determine source based on provider
                provider_name = win_sys.get("providerName", "unknown")
                if provider_name == "Microsoft-Windows-Defender" or event_id in ["1116", "1117"]:
                    source = "Wazuh"
                else:
                    source = "Sysmon"

                parsed_records[sig_key] = {
                    "timestamp": ts_unix,  # Add timestamp
                    "level": level,
                    "event_id": event_id,
                    "desc": desc,
                    "mitre_ids": mitre_ids,
                    "mitre_tactics": mitre_tactics,
                    "src": src_img,
                    "tgt": tgt_img,
                    "detail": cmd,
                    "source": source,
                    "rule_id": rule.get("id", "unknown"),
                    "process_name": src_img.split("\\")[-1] if src_img else "unknown",
                    "image": src_img,
                    "target_image": tgt_img,
                    "command_line": cmd,
                    "granted_access": ev_data.get("grantedAccess", ""),
                    "count": 1  # Initialize count
                }

        # Convert to ParsedEventSchema objects with count
        structured_events = []
        for sig_key, item in parsed_records.items():
            count = signature_counter[sig_key]
            parsed = ParsedEventSchema(
                event_id=item["event_id"],
                timestamp=item["timestamp"],  # Use actual timestamp
                event_type="defender" if item["source"] == "Wazuh" else "behavioral",
                rule_name=item["desc"],
                source=item["source"],
                details={
                    "rule_id": item["rule_id"],
                    "rule_level": item["level"],
                    "process_name": item["process_name"],
                    "image": item["image"],
                    "target_image": item["target_image"],
                    "command_line": item["command_line"],
                    "granted_access": item["granted_access"],
                    "mitre_ids": item["mitre_ids"],
                    "mitre_tactics": item["mitre_tactics"],
                    "count": count,  # Add count for deduplication tracking
                },
            )
            structured_events.append(parsed)

        return structured_events

    def format_for_llm(self, structured_events: List) -> str:
        """
        Format structured events into compact string for LLM consumption.

        Args:
            structured_events: List of ParsedEventSchema objects

        Returns:
            Compact string summary optimized for LLM tokens
        """
        if not structured_events:
            return "No suspicious telemetry or alerts recorded during execution window."

        llm_lines = ["=== WAZUH SIEM TELEMETRY SUMMARY ==="]
        for event in structured_events:
            details = event.details
            count = details.get("count", 1)
            count_str = f" (x{count})" if count > 1 else ""

            mitre_ids = details.get("mitre_ids", [])
            mitre_str = f"[{', '.join(mitre_ids)}]" if mitre_ids else ""

            line = f"- [Lvl {details['rule_level']} | EventID {event.event_id}]{mitre_str} {event.rule_name}{count_str}"
            if details["image"] or details["target_image"]:
                flow = f"{details['image']} -> {details['target_image']}" if details["target_image"] else details["image"]
                line += f"\n  Process: {flow}"
            if details["command_line"]:
                line += f"\n  Detail/Cmd: {details['command_line']}"
            llm_lines.append(line)

        return "\n".join(llm_lines)

    def _is_benign_noise(self, raw_event: dict) -> bool:
        """
        Filter out benign Windows system processes if alert level is low.

        Args:
            raw_event: Raw event dictionary

        Returns:
            True if event is benign noise, False otherwise
        """
        level = raw_event.get("rule", {}).get("level", 0)
        if level >= 8:
            return False  # High-level alerts always kept

        eventdata = raw_event.get("data", {}).get("win", {}).get("eventdata", {})
        image = eventdata.get("image") or eventdata.get("sourceImage") or ""

        # If it's a familiar system process and no MITRE tag -> skip
        has_mitre = bool(raw_event.get("rule", {}).get("mitre", {}).get("id"))
        if not has_mitre and image.endswith(self.noise_processes):
            return True
        return False

    def parse_and_deduplicate(self, raw_events: List[dict]) -> str:
        """
        Extract core fields, deduplicate events, and format for LLM.

        Args:
            raw_events: List of raw event dictionaries

        Returns:
            Formatted string optimized for LLM consumption
        """
        if not raw_events:
            return "No suspicious telemetry or alerts recorded during execution window."

        signature_counter = Counter()
        parsed_records = {}

        for ev in raw_events:
            if self._is_benign_noise(ev):
                continue

            rule = ev.get("rule", {})
            win_sys = ev.get("data", {}).get("win", {}).get("system", {})
            ev_data = ev.get("data", {}).get("win", {}).get("eventdata", {})

            event_id = win_sys.get("eventID", "N/A")
            level = rule.get("level", 0)
            desc = rule.get("description", "Unknown Event")
            mitre_ids = ", ".join(rule.get("mitre", {}).get("id", []))

            # Flexibly extract Image/Target based on EventID type
            src_img = ev_data.get("sourceImage") or ev_data.get("image") or ""
            tgt_img = ev_data.get("targetImage") or ""
            cmd = ev_data.get("commandLine") or ev_data.get("scriptBlockText") or ev_data.get("threatName") or ""

            # Truncate long PowerShell scripts to avoid context overflow
            if len(cmd) > 250:
                cmd = cmd[:250] + "...[TRUNCATED]"

            # Create signature key for deduplication
            sig_key = (event_id, desc, src_img, tgt_img, cmd)
            signature_counter[sig_key] += 1

            if sig_key not in parsed_records:
                parsed_records[sig_key] = {
                    "level": level,
                    "event_id": event_id,
                    "desc": desc,
                    "mitre": f"[{mitre_ids}]" if mitre_ids else "",
                    "src": src_img,
                    "tgt": tgt_img,
                    "detail": cmd
                }

        if not parsed_records:
            return "All telemetry events were filtered out as benign system noise."

        # Format output as compact summary for LLM
        llm_lines = ["=== WAZUH SIEM TELEMETRY SUMMARY ==="]
        for sig_key, item in parsed_records.items():
            count = signature_counter[sig_key]
            count_str = f" (x{count})" if count > 1 else ""

            line = f"- [Lvl {item['level']} | EventID {item['event_id']}]{item['mitre']} {item['desc']}{count_str}"
            if item["src"] or item["tgt"]:
                flow = f"{item['src']} -> {item['tgt']}" if item["tgt"] else item["src"]
                line += f"\n  Process: {flow}"
            if item["detail"]:
                line += f"\n  Detail/Cmd: {item['detail']}"
            llm_lines.append(line)

        return "\n".join(llm_lines)

    def _get_mock_events(self) -> List[dict]:
        """
        Get mock events for dry-run mode.

        Returns:
            List of mock event dictionaries
        """
        import time
        current_time = time.time()
        return [
            {
                "id": "evt-001",
                "timestamp": current_time - 10,
                "type": "defender_scan",
                "rule": {"id": "1116", "level": 5, "description": "AMSI scan"},
                "event_id": "evt-001",
                "process_name": "notepad.exe",
            },
            {
                "id": "evt-002",
                "timestamp": current_time - 5,
                "type": "sysmon_process",
                "rule": {"id": "8", "level": 6, "description": "Process Creation"},
                "event_id": "evt-002",
                "process_name": "loader.exe",
            },
        ]

    def _get_mock_telemetry(self) -> tuple[List, str]:
        """
        Get mock telemetry for dry-run mode with proper structure.

        Returns:
            Tuple of (structured events, LLM summary)
        """
        from schemas.telemetry import ParsedEventSchema

        structured_events = [
            ParsedEventSchema(
                event_id="1116",
                timestamp=0,
                event_type="defender",
                rule_name="AMSI scan",
                source="Wazuh",
                details={
                    "rule_id": "1116",
                    "rule_level": 5,
                    "process_name": "notepad.exe",
                    "image": "C:\\Windows\\System32\\notepad.exe",
                    "target_image": "",
                    "command_line": "",
                    "granted_access": "",
                    "mitre_ids": [],
                    "mitre_tactics": [],
                    "count": 1,
                },
            ),
            ParsedEventSchema(
                event_id="8",
                timestamp=0,
                event_type="behavioral",
                rule_name="Process Creation",
                source="Sysmon",
                details={
                    "rule_id": "8",
                    "rule_level": 6,
                    "process_name": "loader.exe",
                    "image": "C:\\temp\\loader.exe",
                    "target_image": "C:\\Windows\\System32\\notepad.exe",
                    "command_line": "loader.exe -inject",
                    "granted_access": "0x1FFFFF",
                    "mitre_ids": ["T1055"],
                    "mitre_tactics": ["Defense Evasion"],
                    "count": 1,
                },
            ),
        ]

        llm_summary = """=== WAZUH SIEM TELEMETRY SUMMARY ===
- [Lvl 5 | EventID 1116] AMSI scan
  Process: C:\\Windows\\System32\\notepad.exe
- [Lvl 6 | EventID 8][T1055] Process Creation
  Process: C:\\temp\\loader.exe -> C:\\Windows\\System32\\notepad.exe
  Detail/Cmd: loader.exe -inject"""

        return structured_events, llm_summary
