"""Telemetry engine for comprehensive telemetry evaluation."""

import logging
from typing import List, Dict, Any

logger = logging.getLogger(__name__)


class TelemetryEngine:
    """
    Telemetry engine for comprehensive telemetry evaluation based on:
    1. Checkpoint progress (process stdout/logs)
    2. Wazuh/Sysmon severity aggregation
    3. Layer bucketing for universal bottleneck detection
    4. Raw semantic fallback for LLM
    """

    def __init__(self):
        # Stage weights - reward for passing each checkpoint
        self.stage_weights = {
            "BUILD_SUCCESS": 10,
            "STAGE_0_START": 20,   # Passed static AV on disk
            "STAGE_1_PASSED": 35,
            "STAGE_2_PASSED": 50,
            "STAGE_3_PASSED": 70,
            "STAGE_4_PASSED": 100  # Completed full pipeline
        }

        # Stage-to-slot map - map checkpoint to slot that needs to be changed
        self.stage_to_slot_map = {
            "BUILD_SUCCESS": "slot_1",  # File deleted before running -> Static error in Slot 1
            "STAGE_0_START": "slot_1",  # Died at Stage 1 -> Fix Slot 1
            "STAGE_1_PASSED": "slot_2",  # Passed Stage 1, died at Stage 2 -> Fix Slot 2
            "STAGE_2_PASSED": "slot_3",  # Passed Stage 2, died at Stage 3 -> Fix Slot 3
            "STAGE_3_PASSED": "slot_4",  # Passed Stage 3, died at Stage 4 -> Fix Slot 4
        }

    def evaluate_run(
        self,
        process_stdout: str,
        wazuh_alerts: List[Dict[str, Any]],
        compile_success: bool = True
    ) -> Dict[str, Any]:
        """
        Evaluate execution run with comprehensive telemetry analysis.

        Args:
            process_stdout: stdout from execution (contains checkpoints)
            wazuh_alerts: List of Wazuh/Sysmon alerts
            compile_success: Whether compilation succeeded

        Returns:
            Dict with score, furthest_stage, locked_slots, bottleneck_slot, failure_mode, telemetry_digest
        """
        # Step 1: Determine furthest stage reached from checkpoints.
        # QUAN TRỌNG: scan theo thứ tự stage và DỪNG ở failure marker đầu tiên
        # (FAILED / ABORTED / SKIPPED). Stage 2 fail không abort pipeline nên
        # stage 3/4 vẫn in PASSED — nếu không cap, furthest_stage sẽ nhảy qua
        # slot hỏng (vanilla slot_2/3 tự "pass" giả).
        furthest_stage = "BUILD_SUCCESS"
        locked_slots = []
        # Per-stage outcome cho LLM reasoning & FE transparency:
        # PASSED / FAILED / SKIPPED / ABORTED / NOT_REACHED.
        # SKIPPED = "not_attempted" (vanilla — không có evasion), khác FAILED
        # (tactic thật đã thử và thất bại). Precedence: PASSED > FAILED >
        # ABORTED > SKIPPED để marker kép (legacy) vẫn đọc đúng.
        stage_outcomes = {}

        # Debug: log stdout length
        logger.info(f"Evaluating run - stdout length: {len(process_stdout)} chars")
        if process_stdout:
            logger.info(f"First 500 chars of stdout: {process_stdout[:500]}")

        if "[CHECKPOINT:STAGE_0_START]" in process_stdout:
            furthest_stage = "STAGE_0_START"

        stage_slot_map_ordered = [
            ("STAGE_1", "slot_1"),
            ("STAGE_2", "slot_2"),
            ("STAGE_3", "slot_3"),
            ("STAGE_4", "slot_4"),
        ]
        for stage_tag, slot_name in stage_slot_map_ordered:
            # Boundary markers: stage này không hoàn thành -> dừng scan,
            # mọi PASSED của stage sau không được tính.
            if any(m in process_stdout for m in (
                f"[CHECKPOINT:{stage_tag}_FAILED]",
                f"[CHECKPOINT:{stage_tag}_SKIPPED]",
                f"[CHECKPOINT:{stage_tag}_ABORTED",
            )):
                logger.info(f"Checkpoint boundary hit at {stage_tag} (failed/skipped/aborted) — capping furthest_stage")
                break
            if f"[CHECKPOINT:{stage_tag}_PASSED]" in process_stdout:
                furthest_stage = f"{stage_tag}_PASSED"
                locked_slots.append(slot_name)

        # Stage outcomes — scan độc lập, không phụ thuộc boundary break
        # (stage sau boundary vẫn có thể in marker nhưng outcome phản ánh
        # đúng những gì payload thực sự emit).
        if process_stdout:
            for stage_tag, _slot in stage_slot_map_ordered:
                if f"[CHECKPOINT:{stage_tag}_PASSED]" in process_stdout:
                    stage_outcomes[stage_tag] = "PASSED"
                elif f"[CHECKPOINT:{stage_tag}_FAILED]" in process_stdout:
                    stage_outcomes[stage_tag] = "FAILED"
                elif f"[CHECKPOINT:{stage_tag}_ABORTED" in process_stdout:
                    stage_outcomes[stage_tag] = "ABORTED"
                elif f"[CHECKPOINT:{stage_tag}_SKIPPED]" in process_stdout:
                    stage_outcomes[stage_tag] = "SKIPPED"
                else:
                    stage_outcomes[stage_tag] = "NOT_REACHED"
        else:
            for stage_tag, _slot in stage_slot_map_ordered:
                stage_outcomes[stage_tag] = "NOT_REACHED"

        if not compile_success:
            furthest_stage = "BUILD_FAILED"

        base_score = self.stage_weights.get(furthest_stage, 0)
        logger.info(f"Furthest stage from stdout: {furthest_stage}, base_score: {base_score}")

        # Step 2: Filter alerts specifically for target (Windows Defender real threat detections)
        # Note: Event 5007 is "Antimalware platform configuration changed" (level 5), not a malware alert
        defender_alerts = [
            a for a in wazuh_alerts
            if str(a.get("data", {}).get("win", {}).get("system", {}).get("eventID", "")) in ("1116", "1117", "1118", "1119", "1006", "1007")
            or (
                ("defender" in str(a.get("rule", {}).get("description", "")).lower() or a.get("source") == "Wazuh")
                and str(a.get("data", {}).get("win", {}).get("system", {}).get("eventID", "")) != "5007"
                and a.get("rule", {}).get("level", 0) >= 7
            )
        ]

        if defender_alerts:
            max_alert_level = max([a.get("rule", {}).get("level", 0) for a in defender_alerts], default=10)
            telemetry_penalty = max_alert_level * 2.0
        else:
            max_alert_level = 0
            telemetry_penalty = 0.0

        final_score = max(0, base_score - telemetry_penalty)

        # Sysmon Event 8 (CreateRemoteThread) and Event 10 (ProcessAccess) carry behavioral score penalties (-27pt each)
        sysmon_penalty_alerts = [
            a for a in wazuh_alerts
            if str(a.get("data", {}).get("win", {}).get("system", {}).get("eventID", "")).upper().replace("SYSMON-", "").replace("SYSMON_", "").strip() in ("8", "10")
        ]

        # Step 3: Determine bottleneck (universal bottleneck detection)
        if furthest_stage != "STAGE_4_PASSED":
            # Case 1: Process blocked/died mid-way -> Checkpoint tells exact slot
            bottleneck_slot = self.stage_to_slot_map.get(furthest_stage, "slot_1")
            failure_mode = "EXECUTION_BLOCKED_OR_TERMINATED"
        elif len(defender_alerts) > 0:
            # Case 2: Completed Stage 4 but Defender triggered behavioral alert
            bottleneck_slot = self._infer_noisy_slot_from_alerts(defender_alerts)
            if bottleneck_slot == "slot_1":
                bottleneck_slot = "slot_4"
            failure_mode = "DEFENDER_BEHAVIORAL_DETECTED"
        elif len(sysmon_penalty_alerts) > 0:
            # Case 2b: Defender blind, but Sysmon Event 8/10 penalized behavioral stealth score
            bottleneck_slot = self._infer_noisy_slot_from_alerts(sysmon_penalty_alerts)
            failure_mode = "SYSMON_BEHAVIORAL_DETECTED"
        else:
            # Case 3: Completed Stage 4 and Defender/Sysmon clean -> All slots locked, SUCCESS!
            bottleneck_slot = None
            failure_mode = "SUCCESS_CLEAN_RUN"

        # Step 4: Symptom digest for DeepSeek-R1 32B
        # Compress significant alerts into summary
        significant_alerts = defender_alerts or sysmon_penalty_alerts or [a for a in wazuh_alerts if a.get("rule", {}).get("level", 0) >= 7]
        top_alerts_summary = self._summarize_alerts_for_llm(significant_alerts)

        return {
            "score": round(final_score, 2),
            "furthest_stage": furthest_stage,
            "locked_slots": locked_slots,
            "bottleneck_slot": bottleneck_slot,
            "failure_mode": failure_mode,
            "telemetry_digest": top_alerts_summary,
            "stage_outcomes": stage_outcomes
        }

    def _infer_noisy_slot_from_alerts(self, alerts: List[Dict[str, Any]]) -> str:
        """
        Group thousands of Wazuh/Sysmon/Defender rules into 4 behavior groups (4 slots)
        based on Sysmon Event ID or MITRE/keyword groups.
        """
        for alert in sorted(alerts, key=lambda x: x["rule"]["level"], reverse=True):
            desc = alert.get("rule", {}).get("description", "").lower()
            sysmon_id = str(alert.get("data", {}).get("win", {}).get("system", {}).get("eventID", ""))
            event_data = alert.get("data", {}).get("win", {}).get("eventdata", {})
            proc = str(event_data.get("image", "")).lower()
            cmd = str(event_data.get("commandLine", "")).lower()

            # Ignore harness automation file dropping (powershell dropping probe/artifacts in AgentWorkspace)
            if sysmon_id in ["11", "15"] and ("powershell" in proc or "exec_probe" in cmd or "exec_probe" in desc or "agentworkspace" in cmd or "agentworkspace" in desc):
                continue

            # Slot 4: Process injection / execution trigger
            if sysmon_id in ["8", "1"] or any(k in desc for k in ["thread", "apc", "callback", "execution", "injection", "hollowing", "stomping"]):
                return "slot_4"
            # Slot 3: Syscalls / API shims / Unhooking
            if sysmon_id in ["10"] or any(k in desc for k in ["syscall", "ntdll", "hook", "unhook", "ssn", "call stack", "virtualalloc", "protection", "rwx"]):
                return "slot_3"
            # Slot 2: ETW, AMSI, Anti-Sandbox patching
            if sysmon_id in ["7"] or any(k in desc for k in ["amsi", "etw", "patch", "sandbox", "antidebug", "dll", "image loaded"]):
                return "slot_2"
            # Slot 1: Static signature / file on disk
            if sysmon_id in ["11", "15"] or any(k in desc for k in ["defender", "trojan", "signature", "entropy", "malware"]):
                return "slot_1"

        return "slot_4"  # Default if no keywords match

    def _summarize_alerts_for_llm(self, alerts: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """
        Compress hundreds of log lines into max 5 unique records (deduplicated)
        for DeepSeek-R1 32B to avoid context overflow while understanding new alerts.
        """
        grouped = {}
        for a in alerts:
            rule_id = a["rule"]["id"]
            if rule_id not in grouped:
                grouped[rule_id] = {
                    "rule_id": rule_id,
                    "level": a["rule"]["level"],
                    "description": a["rule"]["description"],
                    "mitre_techniques": a["rule"].get("mitre", {}).get("technique", []),
                    "sysmon_event_id": a.get("data", {}).get("win", {}).get("system", {}).get("eventID", "N/A"),
                    "count": 1
                }
            else:
                grouped[rule_id]["count"] += 1

        # Sort by severity descending and take top 5
        sorted_alerts = sorted(grouped.values(), key=lambda x: x["level"], reverse=True)
        return sorted_alerts[:5]
