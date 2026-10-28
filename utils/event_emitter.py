"""
Event Emitter Bridge for AI-WATF.
Connects WorkflowRunner to the WebSocket Dashboard API Server.
Safe against errors: If api_server is not imported or inactive, all emissions safely no-op.
"""

import logging
from typing import Dict, Any, Optional

logger = logging.getLogger("event_emitter")


async def safe_emit_campaign(mode: str, current_iteration: int, max_iterations: int, target_score: float, best_score: float, is_running: bool = True, started_at: Optional[float] = None):
    try:
        import time
        from api_server import state_store, manager
        camp_update = {
            "mode": mode,
            "current_iteration": current_iteration,
            "max_iterations": max_iterations,
            "target_score": target_score,
            "best_score": best_score,
            "is_running": is_running,
        }
        if started_at is not None:
            camp_update["started_at"] = started_at
        elif state_store["campaign"].get("started_at") is None and is_running and current_iteration >= 1:
            camp_update["started_at"] = time.time()

        state_store["campaign"].update(camp_update)
        manager.broadcast({
            "type": "campaign_status",
            "data": state_store["campaign"]
        })
    except Exception as e:
        logger.debug(f"Event emitter campaign status skipped: {e}")


async def safe_emit_step(step_index: int, status: str, duration_ms: Optional[int] = None, error: Optional[str] = None):
    try:
        from api_server import emit_step_update
        emit_step_update(step_index=step_index, status=status, duration_ms=duration_ms, error=error)
    except Exception as e:
        logger.debug(f"Event emitter step skipped: {e}")


async def safe_emit_step_reset():
    """Reset all 8 pipeline steps to clean PENDING status for new iteration."""
    try:
        from api_server import emit_step_reset
        emit_step_reset()
    except Exception as e:
        logger.debug(f"Event emitter step reset skipped: {e}")


async def safe_emit_reasoning(phase: str, thought_process: str, reasoning_trace: str = "", tactic_scores: list = None, ucb_result: dict = None, root_cause: str = ""):
    try:
        from api_server import emit_reasoning
        emit_reasoning(
            phase=phase,
            thought_process=thought_process,
            reasoning_trace=reasoning_trace,
            tactic_scores=tactic_scores,
            ucb_result=ucb_result,
            root_cause=root_cause
        )
    except Exception as e:
        logger.debug(f"Event emitter reasoning skipped: {e}")


async def safe_emit_security_event(event_dict: Dict[str, Any]):
    try:
        from api_server import emit_security_event
        emit_security_event(event_dict)
    except Exception as e:
        logger.debug(f"Event emitter event skipped: {e}")


async def safe_emit_iteration_complete(record: Dict[str, Any]):
    try:
        from api_server import emit_iteration_complete
        emit_iteration_complete(record)
    except Exception as e:
        logger.debug(f"Event emitter iteration complete skipped: {e}")


async def safe_emit_env_info(env_info: Dict[str, Any]):
    try:
        from api_server import emit_env_info
        emit_env_info(env_info)
    except Exception as e:
        logger.debug(f"Event emitter env info skipped: {e}")


async def safe_emit_system_health(health_report: Dict[str, Any]):
    try:
        from api_server import state_store, manager
        state_store["system_health"] = health_report
        manager.broadcast({
            "type": "system_health",
            "data": health_report
        })
    except Exception as e:
        logger.debug(f"Event emitter system health skipped: {e}")
