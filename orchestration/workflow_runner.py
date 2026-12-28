"""Workflow runner for orchestrating the 8-step AI-WATF workflow."""

import asyncio
import logging
import time
import random
from typing import Optional, List

from agents.execution_agent import ExecutionAgent
from evaluation_logic.wazuh_client import WazuhClient
from evaluation_logic.log_parser import LogParser
from evaluation_logic.scoring_engine import ScoringEngine
from evaluation_logic.evidence_aggregator import EvidenceAggregator
from evaluation_logic.classifier import classify
from infrastructure.artifact_builder import ArtifactBuilder
from infrastructure.build_controller import BuildController
from infrastructure.artifact_storage import ArtifactStorage
from infrastructure.deployment_service import DeploymentService
from infrastructure.shellcode_generator import ShellcodeGenerator
from infrastructure.victim_vm_reset import VictimVMResetService
from infrastructure.positive_control import PositiveControlService
from infrastructure.environment_probe import EnvironmentProbe
from infrastructure.uplink_listener import MsfRpcListener
from config.settings import settings
from config.config_validator import ConfigValidator
from tactics.tactic_repository import TacticRepository
from agents.tactic_selector_agent import TacticSelectorAgent
from tactics.ucb_selector import UCBSelector
from knowledge_layer.tactic_stats_db import TacticStatsDB
from tactics.evolutionary_state_tracker import EvolutionaryStateTracker
from utils.event_emitter import (
    safe_emit_campaign,
    safe_emit_step,
    safe_emit_step_reset,
    safe_emit_reasoning,
    safe_emit_security_event,
    safe_emit_iteration_complete,
    safe_emit_env_info,
    safe_emit_system_health,
)

logger = logging.getLogger(__name__)


class WorkflowRunner:
    """Orchestrates the 8-step ACTF workflow."""

    def __init__(
        self,
        execution: ExecutionAgent,
        wazuh_client: WazuhClient,
        log_parser: LogParser,
        scoring_engine: ScoringEngine,
        artifact_builder: ArtifactBuilder,
        build_controller: BuildController,
        artifact_storage: ArtifactStorage,
        deployment_service: DeploymentService,
        shellcode_generator: ShellcodeGenerator = None,
        vm_reset: VictimVMResetService = None,
        positive_control: PositiveControlService = None,
        env_probe: EnvironmentProbe = None,
        tactic_repository = None,
        tactic_selector = None,
        ucb_selector = None,
        tactic_stats_db = None,
    ):
        """
        Initialize workflow runner.

        Args:
            execution: Execution agent
            wazuh_client: Wazuh client
            log_parser: Log parser
            scoring_engine: Scoring engine
            artifact_builder: Artifact builder
            build_controller: Build controller
            artifact_storage: Artifact storage
            deployment_service: Deployment service
            shellcode_generator: Shellcode generator for msfvenom
            vm_reset: VM reset service
            positive_control: Positive control service
        """
        self.execution = execution
        self.wazuh_client = wazuh_client
        self.log_parser = log_parser
        self.scoring_engine = scoring_engine
        self.artifact_builder = artifact_builder
        self.build_controller = build_controller
        self.artifact_storage = artifact_storage
        self.deployment_service = deployment_service
        self.shellcode_generator = shellcode_generator
        self.vm_reset = vm_reset
        self.positive_control = positive_control
        self.env_probe = env_probe

        # Tactic components
        self.tactic_repository = tactic_repository
        self.tactic_selector = tactic_selector
        self.ucb_selector = ucb_selector
        self.tactic_stats_db = tactic_stats_db

        # Evidence aggregation (3-layer callback detection)
        self.evidence_aggregator = EvidenceAggregator(window_sec=90)
        from config.settings import settings
        try:
            self.msf_listener = MsfRpcListener(settings)
        except Exception as msf_err:
            logger.warning(f"MSF RPC listener unavailable: {msf_err} (continuing in fallback mode)")
            self.msf_listener = None

        # Config validator
        from config.config_validator import ConfigValidator
        self.config_validator = ConfigValidator()

        # Phase 1: Best state tracking with EvolutionaryStateTracker
        self.state_tracker = EvolutionaryStateTracker(initial_config={})
        self.current_tactic = None  # Track tactic used in current iteration

        # Phase 1 & 2: Tactic-driven components
        self.tactic_repository = tactic_repository if tactic_repository else TacticRepository()
        self.tactic_selector = tactic_selector if tactic_selector else None
        self.ucb_selector = ucb_selector if ucb_selector else UCBSelector()
        self.tactic_stats_db = tactic_stats_db if tactic_stats_db else TacticStatsDB()
        self.abort_requested = False
        self.current_mutated_slot = "slot_1"
        self.current_slot_configuration = {}
        self.defender_mode = "active"
        self.monitoring_scope = "all"
        self.algorithm = "ucb_llm"
        self.snapshot_name = None
        try:
            import api_server
            api_server._active_workflow = self
        except Exception:
            pass

    def _build_slot_configuration(self, config_dict: dict, mutated_slot: str, locked_slots: list = None) -> dict:
        """Construct structured 4-slot configuration metadata for frontend and telemetry."""
        slots_meta = {
            "slot_1": {"label": "Static Signature Evasion", "default": "SLOT_1_01"},
            "slot_2": {"label": "AMSI / ETW Memory Patching", "default": "SLOT_2_01"},
            "slot_3": {"label": "Syscall & Hook Bypass", "default": "SLOT_3_01"},
            "slot_4": {"label": "Process Injection Technique", "default": "SLOT_4_01"},
        }
        locked_set = set(locked_slots or [])
        res = {}
        for s_id, s_info in slots_meta.items():
            t_id = config_dict.get(f"{s_id}_tactic") or s_info["default"]
            t_meta = self.tactic_repository.get_tactic(t_id) if self.tactic_repository else None

            if s_id == mutated_slot:
                status = "MUTATED"
            elif s_id in locked_set:
                status = "LOCKED"
            else:
                status = "ACTIVE"

            res[s_id] = {
                "slot_id": s_id,
                "slot_label": s_info["label"],
                "tactic_id": t_id,
                "name": t_meta.name if t_meta else t_id,
                "tier": getattr(t_meta, "tier", 1) if t_meta else 1,
                "description": getattr(t_meta, "description", "") if t_meta else "",
                "target_bottleneck": getattr(t_meta, "target_bottleneck", "") if t_meta else "",
                "status": status,
            }
        return res

    async def run_campaign(self, target_score: Optional[float] = None, max_iterations: Optional[int] = None, min_iterations: Optional[int] = None) -> None:
        """Run the full campaign through MAX_ITERATIONS with abort & min_iterations support."""
        logger.info("Starting ACTF campaign")

        self.abort_requested = False
        target_score = target_score if target_score is not None else 80.0
        self.target_score = target_score
        max_iterations = max_iterations if max_iterations is not None else settings.MAX_ITERATIONS
        min_iterations = min_iterations if min_iterations is not None else 1
        logger.info(f"Campaign goal: target_score={target_score}, max_iterations={max_iterations}, min_iterations={min_iterations}")

        campaign_started_at = time.time() * 1000

        # Reset tactic stats DB at start of new campaign for clean evaluation
        if hasattr(self, "tactic_stats_db") and self.tactic_stats_db:
            try:
                self.tactic_stats_db.clear_all()
                logger.info("Cleared tactic_stats_db for fresh campaign")
            except Exception as e:
                logger.warning(f"Could not clear tactic_stats_db: {e}")

        for iteration in range(1, max_iterations + 1):
            if getattr(self, "abort_requested", False):
                logger.info(f"Campaign aborted by user request before iteration {iteration}")
                break

            logger.info(f"=== Iteration {iteration} ===")
            await safe_emit_campaign(
                mode=getattr(settings, "MODE", "live"),
                current_iteration=iteration,
                max_iterations=max_iterations,
                target_score=target_score,
                best_score=self.state_tracker.best_score if hasattr(self, "state_tracker") else 0.0,
                is_running=True,
                started_at=campaign_started_at,
            )
            try:
                completed = await self.run_iteration(iteration, target_score)

                if getattr(self, "abort_requested", False):
                    logger.info(f"Campaign aborted by user request after iteration {iteration}")
                    break

                # Early stopping: only if target score achieved AND iteration >= min_iterations
                if completed:
                    if iteration >= min_iterations:
                        logger.info(f"Campaign completed successfully (early stopping at iteration {iteration} >= min_iterations {min_iterations})")
                        break
                    else:
                        logger.info(f"Target score reached at iteration {iteration}, but continuing to satisfy min_iterations={min_iterations}...")
            except Exception as e:
                # Log and continue to next iteration
                logger.error(f"Iteration {iteration} failed with exception: {e}", exc_info=True)
                logger.info(f"Continuing to iteration {iteration + 1} after failure...")
                continue

        logger.info("Campaign completed")

    async def run_iteration(self, iteration: int, target_score: float = 80.0) -> bool:
        """
        Run a single iteration with tactic-driven workflow.

        Args:
            iteration: Iteration number
            target_score: Target score for early stopping

        Returns:
            True if campaign completed (target achieved), False otherwise
        """
        # Save iteration start
        import time
        timestamp_start = time.time()

        # Step 0: Pre-flight (every iteration)
        await safe_emit_step_reset()
        t0 = time.time()
        await safe_emit_step(0, "RUNNING")
        try:
            await self._step_preflight()
            if getattr(self, "abort_requested", False):
                logger.info("Campaign aborted during Step 0 (Pre-flight).")
                await safe_emit_step(0, "FAILED", error="Aborted by user")
                return False
            await safe_emit_step(0, "SUCCESS", duration_ms=int((time.time() - t0) * 1000))
        except Exception as e:
            await safe_emit_step(0, "FAILED", error=str(e))
            raise

        if getattr(self, "abort_requested", False):
            logger.info("Campaign aborted before Step 1")
            return False

        # Lightweight cleanup every iteration
        self.iter_start_time = time.time()
        await self._step_lightweight_cleanup()

        # Step 1: Goal (use target_score parameter)
        await safe_emit_step(1, "RUNNING")
        goal = {"target_score": target_score, "max_iterations": 20}
        await safe_emit_step(1, "SUCCESS", duration_ms=10)

        if getattr(self, "abort_requested", False):
            logger.info("Campaign aborted before Step 2")
            return False

        # Step 2: Planning (Tactic-driven)
        t2 = time.time()
        await safe_emit_step(2, "RUNNING")
        algo = getattr(self, "algorithm", "ucb_llm")
        is_positive_control = getattr(self, "defender_mode", "active") in ("unguarded", "positive_control")

        # Iteration 1 Baseline probe: Runs for ucb_llm_tier, ucb_only, or positive_control
        if iteration == 1 and (algo in ("ucb_llm_tier", "ucb_llm", "ucb_only") or is_positive_control):
            # Naive baseline: all 4 slots start unprotected
            self.current_tactic = "SLOT_1_00_raw"
            self.current_mutated_slot = "slot_1"
            baseline_config = {
                "static_profile": {"encryption_algo": "none", "api_hashing_algo": "none", "padding_size_kb": 0},
                "dynamic_profile": {"injection_method": "remote_thread", "target_process": "RuntimeBroker.exe"},
                "supporting_profile": {},
                "slot_1_tactic": "SLOT_1_00_raw",
                "slot_2_tactic": "SLOT_2_00_vanilla",
                "slot_3_tactic": "SLOT_3_00_winapi",
                "slot_4_tactic": "SLOT_4_00_remotethread",
            }
            self.current_slot_configuration = self._build_slot_configuration(baseline_config, "slot_1", [])
            from schemas.state import ExecutionPlanSchema
            if is_positive_control:
                thought_str = "[Positive Control] Baseline probe execution (SLOT_1_00_raw). Target Defender is OFF. Verifying network C2 pipeline."
                trace_str = "Ground Truth Positive Control active. Target Defender is OFF. Testing end-to-end pipeline baseline."
            elif algo == "ucb_only":
                thought_str = "[UCB1 Only] Naive baseline probe (SLOT_1_00_raw / no-bypass). DeepSeek-R1 inference disabled. Exploration via UCB1 bandit."
                trace_str = "Ablation Study Active: DeepSeek-R1 inference disabled. Selection determined purely by UCB1 bandit."
            else:
                thought_str = "[UCB + LLM] Naive baseline probe (SLOT_1_00_raw / no-bypass). Awaiting Defender telemetry to identify bottleneck."
                trace_str = "UCB+LLM Flat Bandit: Executing naive unprotected baseline (all 4 slots unguarded). Defender will block at first slot, triggering sequential bottleneck resolution."

            plan = ExecutionPlanSchema(
                thought_process=thought_str,
                config=baseline_config,
                rationale="Baseline configuration for first iteration",
                expected_bottleneck="static",
                execution_chain="meterpreter_chain" if settings.MODE == "live" else "minimal_chain"
            )
            await safe_emit_reasoning(
                phase="tactic_selection",
                thought_process=thought_str,
                reasoning_trace=trace_str,
                tactic_scores=[{"tactic_id": "SLOT_1_01", "score": 1.0}],
                ucb_result={"selected_tactic": "SLOT_1_01", "ucb_score": 1.0, "force_param_mutation": False}
            )
        else:
            plan = await self._step_planning_tactic_driven(goal, iteration)

        await safe_emit_reasoning(
            phase="planning",
            thought_process=plan.thought_process if hasattr(plan, "thought_process") else "Planning configuration",
            reasoning_trace=getattr(plan, "thought_process", ""),
        )
        await safe_emit_step(2, "SUCCESS", duration_ms=int((time.time() - t2) * 1000))

        if getattr(self, "abort_requested", False):
            logger.info("Campaign aborted before Step 3")
            return False

        # Step 3: Build (render_and_compile only)
        t3 = time.time()
        await safe_emit_step(3, "RUNNING")
        try:
            artifact, remote_exe_path, build_output = await self._step_build_render_compile(plan, iteration)
            await safe_emit_step(3, "SUCCESS", duration_ms=int((time.time() - t3) * 1000))
        except Exception as e:
            await safe_emit_step(3, "FAILED", error=str(e))
            await self._record_infra_failure(plan, iteration, "build", e)
            return False

        if getattr(self, "abort_requested", False):
            logger.info("Campaign aborted before Step 4")
            return False

        # Step 4: Deploy
        t4 = time.time()
        await safe_emit_step(4, "RUNNING")
        try:
            timestamp_start = await self._step_deploy(artifact, remote_exe_path)
            await safe_emit_step(4, "SUCCESS", duration_ms=int((time.time() - t4) * 1000))
        except Exception as e:
            await safe_emit_step(4, "FAILED", error=str(e))
            await self._record_infra_failure(plan, iteration, "deploy", e)
            return False

        if getattr(self, "abort_requested", False):
            logger.info("Campaign aborted before Step 5")
            return False

        # Step 5: Execute
        t5 = time.time()
        await safe_emit_step(5, "RUNNING")
        try:
            callback_result = await self._step_execute(remote_exe_path)
            await safe_emit_step(5, "SUCCESS", duration_ms=int((time.time() - t5) * 1000))
        except Exception as e:
            await safe_emit_step(5, "FAILED", error=str(e))
            await self._record_infra_failure(plan, iteration, "execute", e)
            return False

        if getattr(self, "abort_requested", False):
            logger.info("Campaign aborted before Step 6")
            return False

        # Step 6: Collect Telemetry
        t6 = time.time()
        await safe_emit_step(6, "RUNNING")
        try:
            telemetry = await self._step_collect_telemetry(timestamp_start, callback_result)
        except Exception as e:
            await safe_emit_step(6, "FAILED", error=str(e))
            await self._record_infra_failure(plan, iteration, "telemetry", e)
            return False
        if telemetry:
            all_events = (
                getattr(telemetry, "static_defender_events", [])
                + getattr(telemetry, "behavioral_defender_events", [])
                + getattr(telemetry, "behavioral_sysmon_events", [])
            )
            for ev in all_events:
                try:
                    await safe_emit_security_event(ev.model_dump())
                except Exception:
                    pass
        await safe_emit_step(6, "SUCCESS", duration_ms=int((time.time() - t6) * 1000))

        if getattr(self, "abort_requested", False):
            logger.info("Campaign aborted before Step 7")
            return False

        # Step 7: Evaluate
        t7 = time.time()
        await safe_emit_step(7, "RUNNING")

        # Step 7: Evaluate (TelemetryEngine only)
        telemetry_result = await self._step_evaluate(artifact, telemetry, iteration, plan, callback_result)

        # Step 7.5: Evidence aggregation and classification (3-layer callback detection)
        # Build socket probe data from host telemetry
        socket_probe = {
            "ever_established": callback_result.host_telemetry.get("socket_connected", False),
            "duration_sec": float(callback_result.host_telemetry.get("duration_sec", 0.0) or 0.0),
            "first_ts": callback_result.host_telemetry.get("first_ts", None),
            "states_list": callback_result.host_telemetry.get("states_seen", "")
        }

        # Get MSF session data (stub - returns empty if MSF RPC not configured)
        import datetime
        msf_sessions = self.msf_listener.get_recent_sessions(
            since_ts=datetime.datetime.fromtimestamp(timestamp_start),
            window_sec=90
        ) if self.msf_listener else []
        msf_lifecycle = self.msf_listener.get_session_lifecycle(
            since_ts=datetime.datetime.fromtimestamp(timestamp_start)
        ) if self.msf_listener else []
        msf_data = {
            "sessions": msf_sessions,
            "lifecycle": msf_lifecycle
        }

        # Aggregate evidence
        evidence_bundle = self.evidence_aggregator.aggregate(
            timestamp_start=datetime.datetime.fromtimestamp(timestamp_start),
            socket_probe=socket_probe,
            msf_data=msf_data,
            wazuh_alerts=telemetry.wazuh_alerts if telemetry else [],
            monitoring_scope=getattr(self, "monitoring_scope", "all")
        )

        # Classify status
        classification_status, classification_reasoning = classify(evidence_bundle)
        logger.info(f"Classification: {classification_status} - {classification_reasoning}")

        # Emit C2 established event ONLY if classification confirms active callback
        if classification_status in ("Callback_Established", "Partial_Success"):
            latency = getattr(callback_result, 'latency_ms', 0) or 1200
            await safe_emit_security_event({
                "timestamp": time.time(),
                "source": "C2 Server",
                "event_id": f"C2-SESSION-ITER-{iteration}",
                "event_type": "CallbackEstablished",
                "rule_name": f"Đã tạo thành công kênh liên lạc C2 (Reverse TCP Session Active, Latency: {latency}ms)",
                "details": {
                    "rule_level": 1,
                    "status": "CONNECTED",
                    "latency_ms": latency,
                    "channel": "Meterpreter / Reverse TCP"
                }
            })

        # Add classification to telemetry_result and use it for scoring
        telemetry_result["classification_status"] = classification_status
        telemetry_result["classification_reasoning"] = classification_reasoning

        # Re-evaluate score with classification status
        from schemas.telemetry import EvaluationResultSchema, ScoreCardSchema
        evaluation = EvaluationResultSchema(
            status=classification_status,
            thought_process=classification_reasoning,
            triggered_rules=[],
            summary_analysis=classification_reasoning
        )

        # Compute scorecard with classification status
        scorecard = self.scoring_engine.compute_scorecard(
            artifact=artifact,
            telemetry=telemetry,
            evaluation=evaluation,
            monitoring_scope=getattr(self, "monitoring_scope", "all")
        )

        # Update telemetry_result with scorecard score
        telemetry_result["score"] = scorecard.total_weighted_score
        if classification_status == "Callback_Established" and (
            scorecard.total_weighted_score >= getattr(self, "target_score", 80.0)
            or scorecard.callback_stability_score >= 80.0
        ):
            telemetry_result["bottleneck_slot"] = None
            telemetry_result["failure_mode"] = "SUCCESS_CLEAN_RUN"
        logger.info(f"Updated score with classification: {scorecard.total_weighted_score:.2f}")

        # Create state digest directly from telemetry_result
        from schemas.tactic import StateDigest

        # Map bottleneck_slot to bottleneck type
        slot_to_bottleneck = {
            "slot_1": "static_signature",
            "slot_2": "etw_detection",
            "slot_3": "syscall_detection",
            "slot_4": "injection_detection",
        }
        if telemetry_result.get("bottleneck_slot"):
            bottleneck = slot_to_bottleneck.get(telemetry_result["bottleneck_slot"], "static_signature")
        elif telemetry_result.get("furthest_stage") == "STAGE_4_PASSED":
            bottleneck = "injection_detection"
        else:
            bottleneck = "static_signature"

        state_digest_dict = {
            "locked_success": {},
            "bottleneck": bottleneck,
            "bottleneck_details": {},
            "available_tactics": self.tactic_repository.get_tactics_for_bottleneck(bottleneck),
            "tried_tactics": [],
            "furthest_stage": telemetry_result["furthest_stage"],
            "locked_slots": telemetry_result["locked_slots"],
            "bottleneck_slot": telemetry_result["bottleneck_slot"],
            "failure_mode": telemetry_result["failure_mode"],
            "telemetry_digest": telemetry_result["telemetry_digest"],
            "stage_outcomes": telemetry_result.get("stage_outcomes", {}),
            "current_tier": getattr(self.state_tracker, "slot_active_tier", {}).get(telemetry_result["bottleneck_slot"] or "slot_1", 1)
        }
        state_digest = StateDigest(**state_digest_dict)

        # Use classification-based score
        telemetry_score = telemetry_result["score"]
        logger.info(f"State digest: bottleneck={state_digest.bottleneck}, bottleneck_slot={state_digest.bottleneck_slot}, available_tactics={state_digest.available_tactics}, score={telemetry_score:.2f}")

        # Phase 1 Refined: Best state tracking with rollback logic
        # Use classification-based score for fine-grained gradient
        delta_score = telemetry_score - self.state_tracker.best_score

        # Update state tracker
        mutated_slot = getattr(self, "current_mutated_slot", None) or state_digest.bottleneck_slot or "slot_1"
        
        # Get all tactics for this slot for escalation check
        slot_tactics_ids = self.tactic_repository.get_tactics_for_slot(mutated_slot)
        all_tactics_in_slot = [
            self.tactic_repository.get_tactic(t_id)
            for t_id in slot_tactics_ids
        ]
        all_tactics_in_slot = [t for t in all_tactics_in_slot if t is not None]
        
        is_blocked = classification_status in ("Static_Blocked", "Dynamic_Blocked", "Execution_Failed", "Execution_Crash")
        state_update = self.state_tracker.update_state(
            current_config=plan.config.model_dump(),
            current_score=telemetry_score,
            current_digest=state_digest.model_dump(),
            mutated_slot=mutated_slot,
            tried_tactic_id=self.current_tactic or "unknown",
            stats_db=self.tactic_stats_db,
            all_tactics_in_slot=all_tactics_in_slot,
            is_blocked=is_blocked,
            target_score=getattr(self, "target_score", 90.0)
        )

        logger.info(f"State update: action={state_update['action']}, delta_score={state_update['delta_score']:.2f}")

        # Mark Step 7 Evaluate as SUCCESS FIRST so that iteration snapshot records SUCCESS, not RUNNING
        await safe_emit_step(7, "SUCCESS", duration_ms=int((time.time() - t7) * 1000))

        # Emit evaluation reasoning & iteration complete
        await safe_emit_reasoning(
            phase="evaluation",
            thought_process=evaluation.thought_process if hasattr(evaluation, "thought_process") else classification_reasoning,
            root_cause=classification_reasoning,
        )
        import datetime
        await safe_emit_iteration_complete({
            "iteration": iteration,
            "scorecard": scorecard.model_dump(),
            "selected_tactic": self.current_tactic or "unknown",
            "mutated_slot": getattr(self, "current_mutated_slot", "slot_1"),
            "slot_configuration": getattr(self, "current_slot_configuration", {}),
            "classification_status": classification_status,
            "furthest_stage": telemetry_result.get("furthest_stage", "UNKNOWN"),
            "stage_outcomes": telemetry_result.get("stage_outcomes", {}),
            "locked_slots": telemetry_result.get("locked_slots", []),
            "bottleneck_slot": telemetry_result.get("bottleneck_slot") or state_update.get("failure_slot"),
            "deduction_details": getattr(scorecard, "deduction_details", []),
            "state_update": state_update,
            "timestamp": datetime.datetime.now().isoformat(),
            "time_to_detect_seconds": getattr(telemetry, "time_to_detect_seconds", None),
        })
        await safe_emit_reasoning(
            phase="state_update",
            thought_process=f"State update: {state_update.get('action')}, delta: {state_update.get('delta_score', 0.0):.2f}",
        )

        if state_update["action"] in ("PROMOTED_NEW_BEST", "KEPT_BEST"):
            # Evolution success: tactic stats already updated by state_tracker.update_state
            logger.info(f"Tactic {self.current_tactic} marked as success (action={state_update['action']}, delta_score: {delta_score:.2f})")
        else:
            # Evolution failure: rollback already handled by state_tracker
            logger.info(f"Evolution failed: {state_update['delta_score']:.2f}, blacklisted: {state_update.get('blacklisted', 'N/A')}")

        # Define metadata for iteration end (needed for early stopping)
        telemetry_start = timestamp_start
        telemetry_end = time.time()
        artifact_hash = artifact.sha256

        # Early stopping condition
        c2_duration_sec = getattr(evidence_bundle, "socket_duration_sec", 0.0) or 0.0
        if (telemetry_score >= target_score
                and classification_status == "Callback_Established"
                and (c2_duration_sec >= 15.0 or (callback_result.received and c2_duration_sec > 0.0))):
            logger.info(f"Target achieved with stable callback (c2={c2_duration_sec:.1f}s)! Score={telemetry_score:.2f}. Finishing loop.")
            return True  # Campaign completed successfully
        elif telemetry_score >= target_score and classification_status == "Callback_Established":
            logger.info(f"Score OK but c2_duration={c2_duration_sec:.1f}s < 15s. Continuing for stable callback.")

        if telemetry_score >= target_score:
            logger.info(f"Target score achieved but classification={classification_status} ({classification_reasoning}). Continuing iteration.")


        # Step 8-12: State & Stats Updater (Code-based, no LLM reflection)
        # Reflection is now handled by delta_score + blacklist logic above
        logger.info("State & Stats Update complete (delta_score-based, no LLM reflection)")

        return False  # Campaign not completed yet

    async def _step_preflight(self) -> None:
        """Step 0: Pre-flight checks (VM revert -> health -> probe -> positive control -> MSF RPC)."""
        logger.info("Step 0: Pre-flight")
        if getattr(self, "abort_requested", False):
            logger.info("Pre-flight cancelled: Abort requested.")
            return

        # 1. VM reset FIRST so subsequent probes verify the clean target snapshot (not stale/dirty VM state)
        if settings.ENABLE_VM_RESET and self.vm_reset:
            target_snap = getattr(self, "snapshot_name", None)
            logger.info(f"Initiating VM revert to snapshot: {target_snap or 'default Clean_Baseline'}")
            success = self.vm_reset.revert(
                snapshot_name=target_snap,
                abort_checker=lambda: getattr(self, "abort_requested", False)
            )
            if getattr(self, "abort_requested", False):
                logger.info("VM reset cancelled by user abort request.")
                return
            if not success:
                raise RuntimeError("VM reset failed")

        if getattr(self, "abort_requested", False):
            logger.info("Pre-flight cancelled after VM reset: Abort requested.")
            return

        # 2. Pre-flight system health probe
        try:
            from infrastructure.system_health import SystemHealthChecker
            checker = SystemHealthChecker()
            health_report = await checker.check_all(mode=getattr(settings, "MODE", "live"))
            await safe_emit_system_health(health_report)
            logger.info(f"Pre-flight system health check: {health_report['overall_status'].upper()} ({health_report['duration_ms']}ms)")
        except Exception as health_err:
            logger.warning(f"Pre-flight health check probe skipped: {health_err}")

        if getattr(self, "abort_requested", False):
            logger.info("Pre-flight cancelled after health check: Abort requested.")
            return

        # 3. Dynamic environment detection for Dashboard (skip remote SSH retry in dry-run mode)
        try:
            if getattr(settings, "MODE", "live") == "dry-run":
                probe_data = self.env_probe.probe() if self.env_probe else EnvironmentProbe().probe()
                env_info = {
                    "target_ip": probe_data.get("target_ip", f"{settings.WINDOWS_VM_HOST}:{settings.WINDOWS_VM_PORT}"),
                    "defender_version": "Active (Simulated)",
                    "sensors": "Wazuh + Sysmon (Simulated)"
                }
            else:
                probe = EnvironmentProbe(
                    ssh_host=getattr(settings, "WINDOWS_VM_HOST", "127.0.0.1"),
                    ssh_port=int(getattr(settings, "WINDOWS_VM_PORT", 2222)),
                    ssh_user=getattr(settings, "WINDOWS_VM_USER", "agent"),
                    ssh_password=getattr(settings, "WINDOWS_VM_PASSWORD", "0101")
                )
                probe_data = probe.probe()
                env_info = {
                    "target_ip": probe_data.get("target_ip", f"{settings.WINDOWS_VM_HOST}:{settings.WINDOWS_VM_PORT}"),
                    "defender_version": probe_data.get("defender_version", "Active"),
                    "sensors": probe_data.get("sensors", "Wazuh + Sysmon")
                }
            await safe_emit_env_info(env_info)
            logger.info(f"Environment auto-detected: {env_info}")
        except Exception as probe_err:
            logger.warning(f"Pre-flight dynamic probe skipped: {probe_err}")

        if getattr(self, "abort_requested", False):
            logger.info("Pre-flight cancelled after probe: Abort requested.")
            return

        # 4. Positive control check against clean reverted VM (skip in dry-run or unguarded mode)
        if self.positive_control:
            if getattr(self, "defender_mode", "active") == "unguarded":
                logger.info("Skipping positive control check (defender_mode=unguarded, Ground Truth mode)")
            else:
                defender_active, error = self.positive_control.run()
                if not defender_active:
                    raise RuntimeError(f"Positive control failed: {error}")
        else:
            logger.info("Skipping positive control check (dry-run mode)")

        if getattr(self, "abort_requested", False):
            logger.info("Pre-flight cancelled before MSF RPC check: Abort requested.")
            return

        # 5. MSF RPC health check
        if self.msf_listener:
            try:
                from datetime import datetime, timedelta
                recent_sessions = self.msf_listener.get_recent_sessions(
                    since_ts=datetime.now() - timedelta(minutes=5)
                )
                logger.info(f"MSF RPC health check passed - {len(recent_sessions)} recent sessions")
            except Exception as e:
                raise RuntimeError(f"MSF RPC health check failed: {e}")

    async def _step_lightweight_cleanup(self) -> None:
        """Lightweight cleanup: kill stale processes, remove old artifacts."""
        logger.info("Lightweight cleanup: removing stale artifacts")
        from pathlib import Path

        # Remove old artifacts (keep recent ones)
        artifacts_dir = Path(settings.ARTIFACT_STORAGE_PATH)
        if artifacts_dir.exists():
            for file in artifacts_dir.glob("*.cpp"):
                try:
                    file.unlink()
                    logger.debug(f"Removed old artifact: {file}")
                except Exception as e:
                    logger.warning(f"Failed to remove {file}: {e}")

    def _apply_tactic_parameters(self, tactic_id: str, config_dict: dict, llm_params: dict = None, force_mutation: bool = False) -> dict:
        """Apply tactic parameters to config based on tactic stage (with random variation)."""
        tactic = self.tactic_repository.get_tactic(tactic_id)
        if not tactic:
            logger.warning(f"Tactic {tactic_id} not found in repository")
            return config_dict

        logger.info(f"Applying tactic {tactic_id} parameters: {tactic.parameters}")
        logger.info(f"LLM recommended params: {llm_params}")
        logger.info(f"Force param mutation: {force_mutation}")

        # Initialize config_dict if not present
        if "static_profile" not in config_dict:
            config_dict["static_profile"] = {}
        if "dynamic_profile" not in config_dict:
            config_dict["dynamic_profile"] = {}
        if "supporting_profile" not in config_dict:
            config_dict["supporting_profile"] = {}

        # Set slot tactic ID based on tactic slot
        slot = tactic.slot  # slot_1, slot_2, slot_3, slot_4
        config_dict[f"{slot}_tactic"] = tactic_id
        logger.info(f"DEBUG: slot_tactic key = {slot}_tactic = {tactic_id}")

        # Apply parameters without stage dependency
        for param_name, param_config in tactic.parameters.items():
            # If force_mutation, randomize value instead of keeping LLM default
            if force_mutation:
                if "options" in param_config:
                    value = random.choice(param_config["options"])
                    logger.info(f"Force mutation: randomizing {param_name} = {value}")
                elif "range" in param_config:
                    value = random.randint(param_config["range"][0], param_config["range"][1])
                    logger.info(f"Force mutation: randomizing {param_name} = {value}")
                else:
                    value = param_config.get("default")
                    logger.info(f"Force mutation: using default {param_name} = {value}")
            # Prioritize LLM recommendation if available and valid
            elif llm_params and param_name in llm_params:
                param_value = llm_params[param_name]
                # Validate LLM recommendation against options
                if "options" in param_config and param_value in param_config["options"]:
                    value = param_value
                    logger.info(f"Using LLM recommendation for {param_name}: {value}")
                elif "range" in param_config:
                    # LLM might suggest a number within range
                    try:
                        value = int(param_value)
                        if param_config["range"][0] <= value <= param_config["range"][1]:
                            logger.info(f"Using LLM recommendation for {param_name}: {value}")
                        else:
                            value = random.randint(param_config["range"][0], param_config["range"][1])
                            logger.warning(f"LLM recommendation out of range, using random: {value}")
                    except (ValueError, TypeError):
                        value = random.randint(param_config["range"][0], param_config["range"][1])
                        logger.warning(f"LLM recommendation invalid, using random: {value}")
                else:
                    # Use LLM value if it matches default type, otherwise fallback
                    value = param_value if param_value == param_config.get("default") else param_config.get("default")
            elif "options" in param_config:
                value = random.choice(param_config["options"])
            elif "range" in param_config:
                value = random.randint(param_config["range"][0], param_config["range"][1])
            else:
                value = param_config.get("default")

            # Save directly into config_dict so templates and render_context receive all parameters
            config_dict[param_name] = value

            if param_name in ("syscall_method", "ssn_resolution", "call_stack_spoof", "injection_method", "target_process", "target_exe", "target_dll", "benign_dll", "sleep_mask_method", "shellcode_source", "ppid_spoof"):
                config_dict["dynamic_profile"][param_name] = value
            elif param_name in ("encryption_algo", "api_hashing_algo", "padding_size_kb", "packing_method", "anti_debug", "target_section"):
                config_dict["static_profile"][param_name] = value
            elif param_name in ("etw_mode", "amsi_mode", "patch_location", "patch_bytecode", "target_provider", "patch_method", "return_code"):
                config_dict["supporting_profile"][param_name] = value
                if param_name == "patch_location":
                    config_dict["supporting_profile"]["etw_patch_location"] = value
                elif param_name == "patch_bytecode":
                    config_dict["supporting_profile"]["etw_patch_bytecode"] = value
                elif param_name == "target_provider":
                    config_dict["supporting_profile"]["etw_provider"] = value
                elif param_name == "patch_method":
                    config_dict["supporting_profile"]["amsi_patch_method"] = value
                elif param_name == "return_code":
                    config_dict["supporting_profile"]["amsi_return_code"] = value

        # 1. Lưu lại các slot_tactic do UCB/LLM chọn
        saved_slot_tactics = {
            "slot_1_tactic": config_dict.get("slot_1_tactic"),
            "slot_2_tactic": config_dict.get("slot_2_tactic"),
            "slot_3_tactic": config_dict.get("slot_3_tactic"),
            "slot_4_tactic": config_dict.get("slot_4_tactic")
        }

        # 2. Validate
        try:
            validated_config = ConfigValidator.validate_config(config_dict)
            dumped = validated_config.model_dump()
            # Deep merge to retain custom keys in config_dict
            for pk in ("static_profile", "dynamic_profile", "supporting_profile"):
                if pk in dumped and isinstance(dumped[pk], dict):
                    config_dict[pk].update(dumped[pk])
            for k, v in dumped.items():
                if k not in ("static_profile", "dynamic_profile", "supporting_profile"):
                    config_dict[k] = v

            # 3. KHÔI PHỤC lại slot_tactic (vì Pydantic có thể đã reset về mặc định)
            for k, v in saved_slot_tactics.items():
                if v is not None:
                    config_dict[k] = v
            logger.info(f"Config validated and restored slot tactics: {config_dict.get('slot_1_tactic')}")
        except Exception as e:
            logger.warning(f"Config validation error, retaining unvalidated config: {e}")

        return config_dict

    async def _step_build_render_compile(self, plan, iteration):
        """Step 3: Render and compile only (no deploy/execute)."""
        logger.info("Step 3: Build (render_and_compile)")
        try:
            if hasattr(self.execution, "render_and_build"):
                artifact, remote_exe_path, build_output = await self.execution.render_and_build(plan, iteration)
            else:
                artifact, callback_result, build_output = await self.execution.execute_plan(plan, iteration)
                remote_exe_path = getattr(artifact, "binary_path", r"C:\AgentWorkspace\bin\payload_iter_{}.exe".format(iteration))
            self.artifact_storage.save(artifact)
            return artifact, remote_exe_path, build_output
        except RuntimeError as e:
            # Layer 3: Compile error - blacklist current tactic in current bottleneck slot
            if self.current_tactic:
                # FIX: plan is Pydantic model, use .config.model_dump() instead of .get()
                config_dict = plan.config.model_dump() if hasattr(plan, 'config') else {}
                mutated_slot = None
                for slot_name in ["slot_1", "slot_2", "slot_3", "slot_4"]:
                    if config_dict.get(f"{slot_name}_tactic") == self.current_tactic:
                        mutated_slot = slot_name
                        break

                if not mutated_slot:
                    # Fallback: use slot_1 if tactic slot not found
                    mutated_slot = "slot_1"

                self.state_tracker.slot_blacklist[mutated_slot].add(self.current_tactic)
                logger.info(f"Layer 3 Build Error: Blacklisted tactic {self.current_tactic} for slot {mutated_slot} (compile error: {str(e)[:100]})")
            raise

    async def _record_infra_failure(self, plan, iteration: int, step_name: str, error: Exception):
        """
        Ghi nhận infra failure (SSH/VM/build/deploy/execute crash trước Step 7)
        vào UCB stats — soft penalty, blacklist chỉ khi >= 2 lần liên tiếp.
        """
        logger.error(f"Infrastructure failure at step '{step_name}' (iter {iteration}): {error}")
        try:
            config_dict = plan.config.model_dump() if hasattr(plan, 'config') else {}
            digest = {
                "locked_success": {},
                "bottleneck": "infra_failure",
                "bottleneck_details": {"step": step_name, "error": str(error)[:300]},
                "available_tactics": [],
                "tried_tactics": [],
                "furthest_stage": "BUILD_FAILED",
                "locked_slots": [],
                "bottleneck_slot": getattr(self, "current_mutated_slot", None) or "slot_1",
                "failure_mode": "INFRA_FAILURE",
                "telemetry_digest": [],
                "current_tier": 1,
            }
            update = self.state_tracker.update_state(
                current_config=config_dict,
                current_score=0.0,
                current_digest=digest,
                mutated_slot=getattr(self, "current_mutated_slot", None) or "slot_1",
                tried_tactic_id=self.current_tactic or "unknown",
                stats_db=self.tactic_stats_db,
                is_blocked=True,
                infra_failure=True,
            )
            logger.info(
                f"Infra failure recorded: action={update.get('action')}, "
                f"tactic={self.current_tactic}, count={update.get('infra_failures', 0)}"
            )
            await safe_emit_reasoning(
                phase="state_update",
                thought_process=f"Infra failure at {step_name}: {str(error)[:200]} — soft penalty recorded (blacklist at 2 consecutive failures)",
            )
        except Exception as inner:
            logger.error(f"Failed to record infra failure: {inner}")

    async def _step_deploy(self, artifact, remote_exe_path):
        """Step 4: Deploy (environment prep, Wazuh restart, baseline timestamp)."""
        logger.info("Step 4: Deploy")
        if hasattr(self.execution, "deploy_artifact"):
            timestamp_start = self.execution.deploy_artifact(remote_exe_path)
        else:
            timestamp_start = time.time()
        logger.info(f"Deployment and environment prep completed at {timestamp_start}")
        return timestamp_start

    async def _step_planning_tactic_driven(self, goal, iteration):
        """Step 2: Tactic-driven planning for iteration >= 2."""
        logger.info("Step 2: Tactic-driven Planning")

        env_context = self.env_probe.probe()
        logger.info(f"Environment context: OS={env_context['os']}, Arch={env_context['architecture']}")

        # Bottleneck phải phản ánh RUN GẦN NHẤT (latest_digest), không phải best_digest —
        # nếu run vừa rồi bị detect lại ở upstream slot, hệ thống phải quay lại slot đó
        # thay vì tiếp tục roll slot hạ nguồn của best run.
        planning_digest = getattr(self.state_tracker, "latest_digest", None) or self.state_tracker.best_digest
        if planning_digest:
            state_digest = planning_digest
            # Ensure state_digest is StateDigest object, not dict
            if isinstance(state_digest, dict):
                from schemas.tactic import StateDigest
                state_digest = StateDigest(**state_digest)
        else:
            from schemas.tactic import StateDigest
            state_digest = StateDigest(
                locked_success={}, bottleneck="static_signature", bottleneck_details={},
                available_tactics=self.tactic_repository.get_tactics_for_slot("slot_1"), tried_tactics=[],
                current_tier=1, furthest_stage="STAGE_0_CLEAN", failure_mode="INITIAL_PROBING",
                telemetry_digest=[]
            )

        bottleneck_slot = state_digest.bottleneck_slot

        # Debug: Log bottleneck_slot value
        logger.info(f"DEBUG: bottleneck_slot from state_digest = {bottleneck_slot}")

        # Override bottleneck if static_only scope is specified
        if getattr(self, "monitoring_scope", "all") == "static_only":
            bottleneck_slot = "slot_1"
            state_digest.bottleneck = "static_signature"
            logger.info("Static Only mode active: Locking mutation bottleneck to slot_1 (Static Signature Evasion)")
        elif not bottleneck_slot:
            bottleneck_type = state_digest.bottleneck
            if state_digest.furthest_stage == "STAGE_4_PASSED":
                bottleneck_slot = "slot_4"
            elif bottleneck_type == "static_signature":
                bottleneck_slot = "slot_1"
            elif bottleneck_type in ["etw_detection", "amsi_detection"]:
                bottleneck_slot = "slot_2"
            elif bottleneck_type == "syscall_detection":
                bottleneck_slot = "slot_3"
            elif bottleneck_type == "injection_detection":
                bottleneck_slot = "slot_4"
            else:
                bottleneck_slot = "slot_1"
            logger.info(f"DEBUG: Inferred bottleneck_slot = {bottleneck_slot} from bottleneck_type = {bottleneck_type}, furthest_stage = {state_digest.furthest_stage}")

        state_digest.bottleneck_slot = bottleneck_slot

        # LLM bottleneck inference: LLM tự suy bottleneck_slot từ raw observations
        # (stage_outcomes + alerts + locked_slots). Rule-based map ở trên chỉ là
        # fallback khi LLM fail/timeout hoặc feature flag tắt.
        if (
            getattr(self, "tactic_selector", None) is not None
            and getattr(settings, "LLM_BOTTLENECK_INFERENCE", False)
            and getattr(self, "algorithm", "ucb_llm") != "ucb_only"
            and getattr(self, "monitoring_scope", "all") != "static_only"
        ):
            try:
                llm_inference = await self.tactic_selector.infer_bottleneck_slot(state_digest)
                if llm_inference and llm_inference.bottleneck_slot in ("slot_1", "slot_2", "slot_3", "slot_4"):
                    locked = state_digest.locked_slots or []
                    if llm_inference.bottleneck_slot in locked:
                        logger.warning(
                            f"[LLM Bottleneck] Rejected {llm_inference.bottleneck_slot} because it is already locked "
                            f"in locked_slots: {locked}. Maintaining rule-based progression: {state_digest.bottleneck_slot}"
                        )
                    elif llm_inference.bottleneck_slot != state_digest.bottleneck_slot:
                        logger.info(
                            f"[LLM Bottleneck] Overriding rule-based {state_digest.bottleneck_slot} "
                            f"-> {llm_inference.bottleneck_slot}: {llm_inference.reasoning}"
                        )
                        await safe_emit_reasoning(
                            phase="planning",
                            thought_process=f"LLM bottleneck inference: {llm_inference.reasoning}",
                            root_cause=f"bottleneck_slot={llm_inference.bottleneck_slot} (LLM), "
                                       f"rule-based was {state_digest.bottleneck_slot}",
                        )
                        state_digest.bottleneck_slot = llm_inference.bottleneck_slot
                        bottleneck_slot = llm_inference.bottleneck_slot
                else:
                    logger.warning("LLM bottleneck inference returned invalid/None — keeping rule-based slot")
            except Exception as e:
                logger.warning(f"LLM bottleneck inference exception, keeping rule-based: {e}")

        algo = getattr(self, "algorithm", "ucb_llm")
        is_tier_constrained = algo == "ucb_llm_tier"
        slot_key = bottleneck_slot or "slot_1"
        slot_blacklist = self.state_tracker.get_blacklist_for_slot(slot_key)

        if is_tier_constrained:
            current_tier = getattr(self.state_tracker, "slot_active_tier", {}).get(slot_key, 1)
            available = []
            # Try current tier, then escalate up to tier 3 before wrapping
            for tier_candidate in range(current_tier, 4):
                tier_pool = self.tactic_repository.get_tactics_for_slot_and_tier(slot_key, tier_candidate)
                unblacklisted = [t for t in tier_pool if t not in slot_blacklist]
                if unblacklisted:
                    if tier_candidate != current_tier and hasattr(self.state_tracker, "slot_active_tier"):
                        self.state_tracker.slot_active_tier[slot_key] = tier_candidate
                        logger.info(f"[{algo}] Escalated {slot_key} tier {current_tier} -> {tier_candidate}")
                    current_tier = tier_candidate
                    available = unblacklisted
                    break
            if not available:
                self.state_tracker.slot_blacklist[slot_key].clear()
                available = self.tactic_repository.get_tactics_for_slot(slot_key)
            state_digest.available_tactics = available
            logger.info(f"[{algo}] Slot {slot_key} tier {current_tier}: {state_digest.available_tactics}")
        else:
            full_pool = self.tactic_repository.get_tactics_for_slot(slot_key)
            unblacklisted = [t for t in full_pool if t not in slot_blacklist]
            if not unblacklisted:
                self.state_tracker.slot_blacklist[slot_key].clear()
                unblacklisted = full_pool
            state_digest.available_tactics = unblacklisted
            logger.info(f"[{algo}] Full flat tactics pool for {slot_key}: {state_digest.available_tactics}")

        def _uses_module_stomping(tactic_id):
            t = self.tactic_repository.get_tactic(tactic_id)
            if not t or "injection_method" not in t.parameters:
                return False
            opts = t.parameters["injection_method"].get("options", [])
            default = t.parameters["injection_method"].get("default")
            return "module_stomping" in opts and default == "module_stomping"

        filtered = [t for t in state_digest.available_tactics if not _uses_module_stomping(t)]
        if filtered:
            state_digest.available_tactics = filtered
            logger.info(f"Filtered out module_stomping tactics: {len(state_digest.available_tactics)} remaining")
        else:
            logger.warning("All tactics use module_stomping, allowing anyway")

        if getattr(self, "algorithm", "ucb_llm") == "ucb_only":
            logger.info("Ablation Study (UCB Only): Skipping LLM scoring, utilizing pure UCB1 historical bandit selection")
            llm_scores = {}
            tactic_scores = None
            self.ucb_selector.w_llm = 0.0
            self.ucb_selector.w_hist = 1.0
        else:
            tactic_scores = await self.tactic_selector.score_tactics(state_digest)
            if hasattr(tactic_scores, 'scores'):
                scores_list = tactic_scores.scores
                if scores_list and isinstance(scores_list[0], dict):
                    llm_scores = {s['tactic_id']: s['score'] for s in scores_list}
                else:
                    llm_scores = {score.tactic_id: score.score for score in scores_list}
            elif isinstance(tactic_scores, dict):
                llm_scores = tactic_scores
            else:
                llm_scores = {}

        ucb_result = self.ucb_selector.select_best_tactic(
            slot=bottleneck_slot or "slot_1",
            candidate_tactics=state_digest.available_tactics,
            llm_scores=llm_scores,
            stats_db=self.tactic_stats_db,
            state_tracker=self.state_tracker,
            total_iteration=iteration
        )
        selected_tactic = ucb_result["selected_tactic"]
        force_param_mutation = ucb_result["force_param_mutation"]
        self.current_tactic = selected_tactic

        # Emit tactic scores and UCB choice to dashboard
        algo = getattr(self, "algorithm", "ucb_llm")
        if algo == "ucb_only":
            all_rankings = ucb_result.get("all_rankings", {})
            max_v = max(all_rankings.values()) if all_rankings else 1.0
            scores_for_emit = [
                {"tactic_id": k, "score": float(max(0.0, min(1.0, v / max_v if max_v > 0 else v)))}
                for k, v in all_rankings.items()
            ]
            thought_text = f"[UCB1 Only] Selected {selected_tactic} (score: {ucb_result.get('ucb_score', 0.0):.2f}, w_hist=1.0, LLM skipped)"
            trace_text = "Ablation Study Active: DeepSeek-R1 inference disabled. Selection determined purely by UCB1 bandit equation over historical win rate and exploration bonus."
            root_cause_text = ""
        elif algo == "ucb_llm_tier":
            scores_for_emit = [{"tactic_id": k, "score": float(v)} for k, v in llm_scores.items()]
            curr_tier = getattr(self.state_tracker, "slot_active_tier", {}).get(bottleneck_slot or "slot_1", 1)
            thought_text = f"[UCB + LLM Tier {curr_tier}] Selected {selected_tactic} (score: {ucb_result.get('ucb_score', 0.0):.2f}, force_mutation: {force_param_mutation})"
            trace_text = getattr(tactic_scores, "reasoning_trace", "")
            if not trace_text:
                trace_text = getattr(tactic_scores, "reasoning", "")
            root_cause_text = getattr(tactic_scores, "telemetry_root_cause", "") if tactic_scores else ""
        else:
            scores_for_emit = [{"tactic_id": k, "score": float(v)} for k, v in llm_scores.items()]
            thought_text = f"[UCB + LLM Flat Bandit] Selected {selected_tactic} (score: {ucb_result.get('ucb_score', 0.0):.2f}, force_mutation: {force_param_mutation})"
            trace_text = getattr(tactic_scores, "reasoning_trace", "")
            if not trace_text:
                trace_text = getattr(tactic_scores, "reasoning", "")
            root_cause_text = getattr(tactic_scores, "telemetry_root_cause", "") if tactic_scores else ""

        await safe_emit_reasoning(
            phase="tactic_selection",
            thought_process=thought_text,
            reasoning_trace=trace_text,
            tactic_scores=scores_for_emit,
            ucb_result={
                "selected_tactic": selected_tactic,
                "ucb_score": float(ucb_result.get("ucb_score", 0.0)) if isinstance(ucb_result, dict) else 0.0,
                "force_param_mutation": force_param_mutation,
            },
            root_cause=root_cause_text,
        )

        tactic_metadata = self.tactic_repository.get_tactic(selected_tactic)
        if tactic_scores and hasattr(tactic_scores, "recommended_params"):
            recommended_params = tactic_scores.recommended_params.get(selected_tactic, {}) if tactic_metadata else {}
        else:
            recommended_params = {}
        
        # Create base config from best_config to preserve locked slots and previously tuned parameters
        import copy
        if getattr(self.state_tracker, "best_config", None):
            base_config = copy.deepcopy(self.state_tracker.best_config)
        else:
            base_config = {
                "static_profile": {"encryption_algo": "xor", "api_hashing_algo": "djb2"},
                "dynamic_profile": {"injection_method": "remote_thread", "target_process": "RuntimeBroker.exe"},
                "supporting_profile": {"etw_mode": "patch_etweventwrite", "amsi_mode": "patch_amsiscanbuffer"}
            }
        config_dict = {**base_config, **recommended_params}

        config_dict = self._apply_tactic_parameters(selected_tactic, config_dict, recommended_params, force_param_mutation)

        # Map selected tactic to its slot for template rendering
        config_dict[f"{bottleneck_slot or 'slot_1'}_tactic"] = selected_tactic

        locked_slots = state_digest.locked_slots if state_digest else []

        DEFAULT_SLOT_TACTICS = {
            "slot_1": "SLOT_1_01",
            "slot_2": "SLOT_2_01",
            "slot_3": "SLOT_3_01",
            "slot_4": "SLOT_4_01"
        }

        def get_locked_or_fixed(slot_name, config_key):
            """Keep tactic if slot locked or preserve previous configuration to isolate experimental variable."""
            # Bottleneck slot: already set by UCB, don't touch
            if bottleneck_slot == slot_name:
                return

            # Locked slot or previous slot: restore from best_config
            if self.state_tracker.best_config and config_key in self.state_tracker.best_config:
                config_dict[config_key] = self.state_tracker.best_config[config_key]
            elif config_key not in config_dict:
                config_dict[config_key] = DEFAULT_SLOT_TACTICS.get(slot_name, "SLOT_1_01")

        get_locked_or_fixed("slot_1", "slot_1_tactic")
        get_locked_or_fixed("slot_2", "slot_2_tactic")
        get_locked_or_fixed("slot_3", "slot_3_tactic")
        get_locked_or_fixed("slot_4", "slot_4_tactic")

        # Debug: Log config_dict keys to verify slot_tactic is set
        logger.info(f"DEBUG: config_dict keys = {list(config_dict.keys())}")
        logger.info(f"DEBUG: slot_tactic key = {f'{bottleneck_slot or 'slot_1'}_tactic'} = {config_dict.get(f'{bottleneck_slot or 'slot_1'}_tactic')}")

        # === Auto-fix invalid config values to match schema ===
        if "dynamic_profile" in config_dict:
            dp = config_dict["dynamic_profile"]
            # Fix shellcode_source: if 'msfvenom' or invalid, default to 'embedded'
            if dp.get("shellcode_source") not in ["embedded", "downloaded", "reflective_load", "resource", "raw_embed"]:
                logger.warning(f"Invalid shellcode_source '{dp.get('shellcode_source')}', defaulting to 'embedded'")
                dp["shellcode_source"] = "embedded"
            # Fix ppid_spoof: if None, default to True
            if dp.get("ppid_spoof") is None:
                logger.warning(f"ppid_spoof is None, defaulting to True")
                dp["ppid_spoof"] = True

        self.current_mutated_slot = bottleneck_slot or "slot_1"
        self.current_slot_configuration = self._build_slot_configuration(
            config_dict,
            self.current_mutated_slot,
            locked_slots
        )

        from schemas.state import ExecutionPlanSchema
        algo = getattr(self, "algorithm", "ucb_llm")
        algo_label = "UCB1 Only" if algo == "ucb_only" else ("UCB + LLM Tier" if algo == "ucb_llm_tier" else "UCB + LLM Flat Bandit")
        plan = ExecutionPlanSchema(
            execution_chain="meterpreter_chain" if settings.MODE == "live" else "minimal_chain",
            config=config_dict,
            rationale=f"[{algo_label}] Tactic-driven plan using {selected_tactic} targeting {self.current_mutated_slot}",
            thought_process=f"[{algo_label}] Selected {selected_tactic} for {self.current_mutated_slot} based on {algo_label} optimization",
            expected_bottleneck="static"
        )

        return plan

    async def _step_execute(self, remote_exe_path):
        """Step 5: Execute remote binary on victim VM and check preliminary socket callback."""
        logger.info("Step 5: Execute")
        if hasattr(self.execution, "execute_artifact"):
            callback_result = await self.execution.execute_artifact(remote_exe_path)
        else:
            from schemas.state import CallbackResult
            callback_result = CallbackResult(received=False, latency_ms=0)
            callback_result.host_telemetry = {}
        logger.info(f"Execution phase complete - preliminary callback={callback_result.received}")
        return callback_result

    async def _step_collect_telemetry(self, timestamp_start, callback_result):
        """Step 6: Collect Telemetry."""
        logger.info("Step 6: Collect Telemetry")

        # Wait for telemetry delay to allow Wazuh ingestion (interruptible by abort)
        if settings.MODE != "dry-run":
            delay_sec = int(settings.TELEMETRY_DELAY_SECONDS or 30)
            for _ in range(delay_sec):
                if getattr(self, "abort_requested", False):
                    logger.info("Telemetry delay aborted early by user request.")
                    break
                await asyncio.sleep(1)

        # Query events with intelligent filtering (returns tuple: structured_events, llm_summary)
        structured_events, llm_summary = self.wazuh_client.query_events(timestamp_start)
        logger.info(f"Fetched {len(structured_events)} structured events from Wazuh Indexer")

        # Separate real defender threat detections and sysmon events (ignore informational Event 5007)
        all_defender = [
            e for e in structured_events
            if str(getattr(e, "event_id", "")) in ("1116", "1117", "1118", "1119", "1006", "1007")
            or (
                (getattr(e, "event_type", "") == "defender" or getattr(e, "source", "") == "Wazuh")
                and str(getattr(e, "event_id", "")) != "5007"
                and int(getattr(e, "details", {}).get("rule_level", 0) if isinstance(getattr(e, "details", {}), dict) else 0) >= 7
            )
        ]
        # Phân biệt static vs behavioral dựa trên nội dung rule HOẶC trạng thái runtime (socket/thời lượng chạy)
        host_telemetry = getattr(callback_result, 'host_telemetry', {}) if callback_result else {}
        socket_ever_established = bool(
            getattr(callback_result, 'received', False)
            or host_telemetry.get('socket_connected')
            or float(host_telemetry.get('duration_sec', 0.0) or 0.0) > 3.0
        )
        defender_behavioral = []
        defender_static = []
        for e in all_defender:
            desc = (str(getattr(e, "rule_name", "")) + " " + str(getattr(e, "details", {}))).lower()
            if any(k in desc for k in ["behavior", "amsi", "memory", "injection", "hollowing", "exploit", "trojan:win32/meterpreter"]) or socket_ever_established:
                e.event_type = "defender_behavioral"
                if isinstance(getattr(e, "details", None), dict):
                    e.details["detection_scope"] = "behavioral"
                    e.details["detection_type"] = "behavioral"
                defender_behavioral.append(e)
            else:
                e.event_type = "defender_static"
                if isinstance(getattr(e, "details", None), dict):
                    e.details["detection_scope"] = "static"
                    e.details["detection_type"] = "static"
                defender_static.append(e)

        sysmon_events = [
            e for e in structured_events
            if e not in all_defender
        ]
        logger.info(
            f"Events breakdown: {len(defender_static)} defender static, {len(defender_behavioral)} defender behavioral, "
            f"{len(sysmon_events)} sysmon (monitoring_scope={getattr(self, 'monitoring_scope', 'all')})"
        )

        # Log LLM summary for debugging
        logger.info(f"LLM Telemetry Summary:\n{llm_summary}")

        # Build telemetry report
        from schemas.telemetry import TelemetryReportSchema

        # Extract host telemetry from callback_result if available
        host_telemetry = getattr(callback_result, 'host_telemetry', {})

        # Dynamically compute Time to Detect (TTD) from first detection event
        calculated_ttd = None
        if structured_events:
            event_timestamps = [
                getattr(e, 'timestamp', None) for e in structured_events
                if getattr(e, 'timestamp', None) and isinstance(getattr(e, 'timestamp', None), (int, float))
            ]
            if event_timestamps:
                first_ts = min(event_timestamps)
                if first_ts >= timestamp_start:
                    calculated_ttd = round(first_ts - timestamp_start, 1)
                else:
                    calculated_ttd = round(time.time() - timestamp_start, 1)

        telemetry = TelemetryReportSchema(
            callback_received=callback_result.received,
            callback_latency_ms=callback_result.latency_ms,
            static_defender_events=defender_static,
            behavioral_defender_events=defender_behavioral,
            behavioral_sysmon_events=sysmon_events,
            time_to_detect_seconds=calculated_ttd,
            host_exit_code=host_telemetry.get('exit_code'),
            host_stdout=host_telemetry.get('stdout'),
            host_stderr=host_telemetry.get('stderr'),
            process_alive=host_telemetry.get('process_alive'),
            socket_connected=host_telemetry.get('socket_connected')
        )

        # Attach raw wazuh_alerts for evidence aggregation
        telemetry.wazuh_alerts = structured_events

        return telemetry

    async def _step_evaluate(self, artifact, telemetry, iteration, plan, callback_result):
        """Step 7: Evaluate."""
        logger.info("Step 7: Evaluate")

        # Use TelemetryEngine for comprehensive evaluation
        from evaluation_logic.telemetry_engine import TelemetryEngine

        telemetry_engine = TelemetryEngine()

        # Convert telemetry to alerts format
        wazuh_alerts = []
        for event in telemetry.static_defender_events:
            wazuh_alerts.append({
                "rule": {"id": f"defender_{event.event_id}", "level": 10, "description": getattr(event, "rule_name", None) or f"Defender event {event.event_id}"},
                "data": {"win": {"system": {"eventID": event.event_id}}}
            })
        if getattr(self, "monitoring_scope", "all") != "static_only":
            for event in getattr(telemetry, "behavioral_defender_events", []):
                details = event.details if isinstance(event.details, dict) else {}
                level = details.get("rule_level", 8)
                desc = getattr(event, "rule_name", None) or f"Defender behavioral event {event.event_id}"
                wazuh_alerts.append({
                    "rule": {"id": f"defender_{event.event_id}", "level": level, "description": desc},
                    "data": {
                        "win": {
                            "system": {"eventID": event.event_id, "providerName": "Microsoft-Windows-Defender"},
                            "eventdata": {
                                "image": details.get("image") or details.get("process_name", ""),
                                "commandLine": details.get("command_line", ""),
                                "targetImage": details.get("target_image", "")
                            }
                        }
                    }
                })
            for event in telemetry.behavioral_sysmon_events:
                details = event.details if isinstance(event.details, dict) else {}
                level = details.get("rule_level", 5)
                desc = getattr(event, "rule_name", None) or f"Sysmon event {event.event_id}"
                wazuh_alerts.append({
                    "rule": {"id": f"sysmon_{event.event_id}", "level": level, "description": desc},
                    "data": {
                        "win": {
                            "system": {"eventID": event.event_id},
                            "eventdata": {
                                "image": details.get("image") or details.get("process_name", ""),
                                "commandLine": details.get("command_line", ""),
                                "targetImage": details.get("target_image", "")
                            }
                        }
                    }
                })

        # Get stdout from host telemetry (real stdout from execution)
        host_stdout = callback_result.host_telemetry.get("stdout", "") if callback_result and callback_result.host_telemetry else ""

        # Evaluate with TelemetryEngine
        telemetry_result = telemetry_engine.evaluate_run(
            process_stdout=host_stdout,
            wazuh_alerts=wazuh_alerts,
            compile_success=True  # Assume compile success (build already checked)
        )

        logger.info(f"Telemetry evaluation: score={telemetry_result['score']}, furthest_stage={telemetry_result['furthest_stage']}")
        logger.info(f"Bottleneck slot: {telemetry_result['bottleneck_slot']}, failure_mode: {telemetry_result['failure_mode']}")

        return telemetry_result
