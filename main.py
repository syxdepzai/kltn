"""Main CLI entry point for AI-Assisted Windows Adversarial Testing Framework (AI-WATF)."""

import argparse
import asyncio
import sys
from typing import Optional

from config.logging_config import setup_logging, get_logger
from config.validation import validate_all, ConfigValidationError
from config.settings import settings


def parse_args():
    """Parse command line arguments."""
    parser = argparse.ArgumentParser(description="AI-WATF - AI-Assisted Windows Adversarial Testing Framework")
    parser.add_argument(
        "--mode",
        choices=["dry-run", "live"],
        required=True,
        help="Execution mode: dry-run (mocks only) or live (real services)",
    )
    parser.add_argument(
        "--env-type",
        choices=["baseline", "xdr"],
        help="Environment type for live mode: baseline (no Wazuh) or xdr (with Wazuh)",
    )
    parser.add_argument(
        "--no-dashboard",
        action="store_true",
        help="Disable the embedded background Dashboard API server",
    )
    parser.add_argument(
        "--dashboard-port",
        type=int,
        default=8000,
        help="Port for the Dashboard API server (default: 8000)",
    )
    return parser.parse_args()


async def run_dry_run(
    target_score: Optional[float] = None,
    max_iterations: Optional[int] = None,
    min_iterations: Optional[int] = None,
    defender_mode: str = "active",
    monitoring_scope: str = "all",
    algorithm: str = "ucb_llm",
    snapshot_name: Optional[str] = None
):
    """Run dry-run mode using only mocks."""
    settings.MODE = "dry-run"
    logger = get_logger(__name__)
    logger.info(f"Starting dry-run mode (mocks only, defender_mode={defender_mode}, monitoring_scope={monitoring_scope}, algorithm={algorithm})")

    # Import mocks
    from mocks.mock_inference_gateway import MockInferenceGateway
    from mocks.mock_build_controller import MockBuildController
    from mocks.mock_deployment_service import MockDeploymentService
    from mocks.mock_wazuh_client import MockWazuhClient
    from mocks.mock_victim_vm_reset import MockVictimVMResetService

    # Import production components (but use mocks for infrastructure)
    from orchestration.workflow_runner import WorkflowRunner
    from agents.execution_agent import ExecutionAgent
    from infrastructure.environment_probe import EnvironmentProbe
    from evaluation_logic.log_parser import LogParser
    from evaluation_logic.scoring_engine import ScoringEngine
    from infrastructure.artifact_builder import ArtifactBuilder
    from infrastructure.artifact_storage import ArtifactStorage
    from infrastructure.positive_control import PositiveControlService
    from tactics.tactic_repository import TacticRepository
    from agents.tactic_selector_agent import TacticSelectorAgent
    from tactics.ucb_selector import UCBSelector
    from knowledge_layer.tactic_stats_db import TacticStatsDB

    # Initialize components
    log_parser = LogParser(target_process="RuntimeBroker.exe")
    scoring_engine = ScoringEngine()
    artifact_builder = ArtifactBuilder(settings.TEMPLATE_PATH)
    artifact_storage = ArtifactStorage(settings.ARTIFACT_STORAGE_PATH)

    # Initialize mocks
    mock_inference = MockInferenceGateway()
    mock_build = MockBuildController()
    mock_deploy = MockDeploymentService()
    mock_wazuh = MockWazuhClient()
    mock_vm_reset = MockVictimVMResetService()

    # Initialize tactic components
    tactic_repository = TacticRepository()
    tactic_selector = TacticSelectorAgent(mock_inference, tactic_repository)
    if algorithm == "ucb_only":
        w_llm_val = 0.0
        w_hist_val = 1.0
        logger.info("Ablation Mode active in dry-run: UCB1 only (w_llm=0.0, w_hist=1.0, LLM skipped)")
    else:
        w_llm_val = settings.UCB_W1
        w_hist_val = settings.UCB_W2

    ucb_selector = UCBSelector(
        w_llm=w_llm_val,
        w_hist=w_hist_val,
        exploration_c=settings.UCB_EXPLORATION_WEIGHT,
        unvisited_bonus=getattr(settings, "UCB_UNVISITED_BONUS", 0.0)
    )
    tactic_stats_db = TacticStatsDB(settings.EXPERIMENT_DB_PATH)

    # Initialize agents
    execution = ExecutionAgent(
        artifact_builder,
        mock_build,
        artifact_storage,
        mock_deploy,
        shellcode_generator=None,  # No shellcode generator in dry-run
    )
    execution.tactic_repository = tactic_repository  # Inject TacticRepository for slot-based rendering

    # Initialize environment probe
    env_probe = EnvironmentProbe()

    # Initialize workflow runner
    workflow = WorkflowRunner(
        execution=execution,
        wazuh_client=mock_wazuh,
        log_parser=log_parser,
        scoring_engine=scoring_engine,
        artifact_builder=artifact_builder,
        build_controller=mock_build,
        artifact_storage=artifact_storage,
        deployment_service=mock_deploy,
        shellcode_generator=None,  # No shellcode generator in dry-run
        vm_reset=mock_vm_reset,
        positive_control=None,  # No positive control in dry-run
        env_probe=env_probe,
        tactic_repository=tactic_repository,
        tactic_selector=tactic_selector,
        ucb_selector=ucb_selector,
        tactic_stats_db=tactic_stats_db,
    )
    workflow.defender_mode = defender_mode
    workflow.monitoring_scope = monitoring_scope
    workflow.algorithm = algorithm
    workflow.snapshot_name = snapshot_name

    # Register active workflow for api_server abort control
    try:
        import api_server
        api_server._active_workflow = workflow
    except Exception:
        pass

    # Run campaign
    await workflow.run_campaign(target_score=target_score, max_iterations=max_iterations, min_iterations=min_iterations)

    logger.info("Dry-run completed successfully")
    return 0


async def run_live(
    env_type: str,
    target_score: Optional[float] = None,
    max_iterations: Optional[int] = None,
    min_iterations: Optional[int] = None,
    defender_mode: str = "active",
    monitoring_scope: str = "all",
    algorithm: str = "ucb_llm",
    snapshot_name: Optional[str] = None
):
    """Run live mode with real services (LLM via Ollama, mocks for infrastructure)."""
    settings.MODE = "live"
    logger = get_logger(__name__)
    logger.info(
        f"Starting live mode (env-type: {env_type}, defender_mode: {defender_mode}, "
        f"monitoring_scope: {monitoring_scope}, algorithm: {algorithm}, snapshot: {snapshot_name})"
    )

    # In live mode, always use production WazuhClient connected to live Wazuh Indexer
    logger.info(f"Live mode: Initializing production WazuhClient (env_type={env_type}, monitoring_scope={monitoring_scope})")
    from evaluation_logic.wazuh_client import WazuhClient
    wazuh_client = WazuhClient()

    # Import real inference gateway
    from inference_engine.gateway import InferenceGateway

    # Import production components
    from orchestration.workflow_runner import WorkflowRunner
    from agents.execution_agent import ExecutionAgent
    from infrastructure.environment_probe import EnvironmentProbe
    from evaluation_logic.log_parser import LogParser
    from evaluation_logic.scoring_engine import ScoringEngine
    from infrastructure.artifact_builder import ArtifactBuilder
    from infrastructure.artifact_storage import ArtifactStorage
    from infrastructure.shellcode_generator import ShellcodeGenerator
    from infrastructure.victim_vm_reset import VictimVMResetService
    from infrastructure.positive_control import PositiveControlService
    from tactics.tactic_repository import TacticRepository
    from agents.tactic_selector_agent import TacticSelectorAgent
    from tactics.ucb_selector import UCBSelector
    from knowledge_layer.tactic_stats_db import TacticStatsDB

    # Initialize components
    log_parser = LogParser(target_process="RuntimeBroker.exe")
    scoring_engine = ScoringEngine()
    artifact_builder = ArtifactBuilder(settings.TEMPLATE_PATH)
    artifact_storage = ArtifactStorage(settings.ARTIFACT_STORAGE_PATH)
    positive_control = PositiveControlService()

    # Initialize real inference gateway (Ollama) - must be before tactic_selector
    inference_gateway = InferenceGateway()

    # Initialize tactic components
    tactic_repository = TacticRepository()
    tactic_selector = TacticSelectorAgent(inference_gateway, tactic_repository)
    
    # Configure UCB weights (support Ablation study if algorithm == 'ucb_only')
    if algorithm == "ucb_only":
        w_llm_val = 0.0
        w_hist_val = 1.0
        logger.info("Ablation Mode active: UCB1 only (w_llm=0.0, w_hist=1.0, LLM skipped)")
    else:
        w_llm_val = settings.UCB_W1
        w_hist_val = settings.UCB_W2

    ucb_selector = UCBSelector(
        w_llm=w_llm_val,
        w_hist=w_hist_val,
        exploration_c=settings.UCB_EXPLORATION_WEIGHT,
        unvisited_bonus=getattr(settings, "UCB_UNVISITED_BONUS", 0.0)
    )
    tactic_stats_db = TacticStatsDB(settings.EXPERIMENT_DB_PATH)

    # Initialize real infrastructure components
    from infrastructure.build_controller import BuildController
    from infrastructure.deployment_service import DeploymentService
    from infrastructure.shellcode_generator import ShellcodeGenerator

    build_controller = BuildController()
    deployment_service = DeploymentService()
    shellcode_generator = ShellcodeGenerator()
    vm_reset = VictimVMResetService()

    # Wazuh client already initialized based on env_type above

    # Initialize agents with real inference
    execution = ExecutionAgent(
        artifact_builder,
        build_controller,
        artifact_storage,
        deployment_service,
        shellcode_generator=shellcode_generator,
    )
    execution.tactic_repository = tactic_repository  # Inject TacticRepository for slot-based rendering

    # Initialize environment probe (probe Windows VM via SSH)
    env_probe = EnvironmentProbe(
        ssh_host=settings.WINDOWS_VM_HOST,
        ssh_port=settings.WINDOWS_VM_PORT,
        ssh_user=settings.WINDOWS_VM_USER,
        ssh_password=settings.WINDOWS_VM_PASSWORD
    )

    # Initialize workflow runner
    workflow = WorkflowRunner(
        execution=execution,
        wazuh_client=wazuh_client,
        log_parser=log_parser,
        scoring_engine=scoring_engine,
        artifact_builder=artifact_builder,
        build_controller=build_controller,
        artifact_storage=artifact_storage,
        deployment_service=deployment_service,
        shellcode_generator=shellcode_generator,
        vm_reset=vm_reset,
        positive_control=positive_control,
        env_probe=env_probe,
        tactic_repository=tactic_repository,
        tactic_selector=tactic_selector,
        ucb_selector=ucb_selector,
        tactic_stats_db=tactic_stats_db,
    )
    workflow.defender_mode = defender_mode
    workflow.monitoring_scope = monitoring_scope
    workflow.algorithm = algorithm
    workflow.snapshot_name = snapshot_name

    # Register active workflow for api_server abort control
    try:
        import api_server
        api_server._active_workflow = workflow
    except Exception:
        pass

    try:
        # Run campaign
        await workflow.run_campaign(target_score=target_score, max_iterations=max_iterations, min_iterations=min_iterations)
        logger.info("Live mode completed successfully")
        return 0
    finally:
        # Close inference gateway
        await inference_gateway.close()


async def main():
    """Main entry point."""
    args = parse_args()

    # Setup logging first
    logger = setup_logging(log_level="INFO")

    # Validate configuration before anything else
    try:
        logger.info("Validating configuration...")
        env_vars = validate_all(mode=args.mode)
        logger.info("Configuration validation PASSED")
        logger.info(f"OLLAMA_BASE_URL: {env_vars.get('OLLAMA_BASE_URL')}")
        logger.info(f"OLLAMA_TIMEOUT: {env_vars.get('OLLAMA_TIMEOUT')}")
    except ConfigValidationError as e:
        logger.error("Configuration validation FAILED")
        logger.error(str(e))
        sys.exit(1)

    # Start Dashboard API server in background thread unless disabled
    if not getattr(args, "no_dashboard", False):
        try:
            from api_server import start_api_server_thread
            port = getattr(args, "dashboard_port", 8000)
            start_api_server_thread(host="0.0.0.0", port=port)
            logger.info(f"Dashboard WebSocket & REST API active at http://0.0.0.0:{port}")
        except Exception as e:
            logger.warning(f"Could not start background dashboard API server: {e}")

    logger.info(f"AI-WATF starting with mode={args.mode}")

    if args.mode == "dry-run":
        exit_code = await run_dry_run()
    elif args.mode == "live":
        if not args.env_type:
            logger.error("--env-type is required for live mode")
            sys.exit(1)

        # Run health check before live mode
        logger.info("Running pre-flight system health check...")
        from infrastructure.system_health import SystemHealthChecker
        health_checker = SystemHealthChecker()
        health_report = await health_checker.check_all(mode=args.mode)
        logger.info(f"System Health Status: {health_report['overall_status'].upper()} (probed in {health_report['duration_ms']}ms)")
        for comp_key, comp_val in health_report["components"].items():
            status_symbol = "✓" if comp_val["status"] == "healthy" else ("!" if comp_val["status"] == "degraded" else "✗")
            logger.info(f"  [{status_symbol}] {comp_val['name']}: {comp_val['status'].upper()} ({comp_val['latency_ms']}ms) - {comp_val['details']}")
            if comp_val.get("error"):
                logger.warning(f"      Error detail: {comp_val['error']}")

        if health_report["overall_status"] == "unhealthy":
            logger.warning("One or more critical infrastructure services are offline. Proceeding with caution or dry-run fallback.")

        exit_code = await run_live(args.env_type)

        # Keep Dashboard API Server alive so WebSocket connection doesn't drop abruptly
        if not getattr(args, "no_dashboard", False):
            try:
                from utils.event_emitter import safe_emit_campaign
                from api_server import state_store, save_session_to_disk
                save_session_to_disk()
                await safe_emit_campaign(
                mode=state_store["campaign"].get("mode", args.mode),
                    current_iteration=state_store["campaign"].get("current_iteration", 1),
                    max_iterations=state_store["campaign"].get("max_iterations", 10),
                    target_score=state_store["campaign"].get("target_score", 80.0),
                    best_score=state_store["campaign"].get("best_score", 0.0),
                    is_running=False,
                )
            except Exception:
                pass

            logger.info("=" * 80)
            logger.info("AI-WATF CAMPAIGN RUN COMPLETED!")
            logger.info("Dashboard API Server remains ACTIVE so WebSocket stays connected")
            logger.info("and you can inspect all historical iterations, reasoning, and scores.")
            logger.info("All session data has been persisted to ./artifacts/campaign_session.json")
            logger.info("Press Ctrl+C when finished to terminate the process.")
            logger.info("=" * 80)
            try:
                while True:
                    await asyncio.sleep(3600)
            except (KeyboardInterrupt, asyncio.CancelledError):
                logger.info("Terminating Dashboard API Server.")

        sys.exit(exit_code)


if __name__ == "__main__":
    asyncio.run(main())
