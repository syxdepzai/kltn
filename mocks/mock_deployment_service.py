"""Mock deployment service for dry-run mode."""

import logging
from dataclasses import dataclass

logger = logging.getLogger(__name__)


@dataclass
class DeploymentResult:
    """Mock deployment result."""
    success: bool
    error: str = None


class MockDeploymentService:
    """Mock deployment service that simulates successful deployment."""

    def __init__(self):
        """Initialize mock deployment service."""

    def deploy(self, artifact_path: str) -> DeploymentResult:
        """
        Simulate successful deployment.

        Args:
            artifact_path: Artifact path (not used in mock)

        Returns:
            Mock deployment result indicating success
        """
        logger.info(f"Mock deploy: {artifact_path}")
        return DeploymentResult(success=True, error=None)

    def upload_source_code(self, source_path: str, remote_path: str) -> str:
        """
        Simulate uploading source code to remote VM.

        Args:
            source_path: Local source path
            remote_path: Remote destination path

        Returns:
            Remote path
        """
        logger.info(f"Mock upload: {source_path} -> {remote_path}")
        return remote_path

    def deploy_binary(self, binary_path: str, remote_path: str) -> str:
        """
        Simulate deploying binary to remote VM.

        Args:
            binary_path: Local binary path
            remote_path: Remote destination path

        Returns:
            Remote path
        """
        logger.info(f"Mock deploy binary: {binary_path} -> {remote_path}")
        return remote_path

    def execute_remote_binary(self, remote_path: str) -> dict:
        """
        Simulate executing binary on remote VM.

        Args:
            remote_path: Remote binary path

        Returns:
            Mock execution result
        """
        logger.info(f"Mock execute: {remote_path}")
        return {
            "status": "Callback_Established",
            "exit_code": 0,
            "stdout": (
                "[CHECKPOINT:STAGE_1_PASSED]\n"
                "[CHECKPOINT:STAGE_2_PASSED]\n"
                "[CHECKPOINT:STAGE_3_PASSED]\n"
                "[CHECKPOINT:STAGE_4_PASSED]\n"
                "Mock execution success"
            ),
            "stderr": None,
            "process_alive": True,
            "socket_connected": True,
            "duration_sec": 30.0,
            "states_seen": "ESTABLISHED"
        }
