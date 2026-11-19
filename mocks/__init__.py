"""Mocks package for dry-run mode."""

from mocks.mock_inference_gateway import MockInferenceGateway
from mocks.mock_build_controller import MockBuildController
from mocks.mock_deployment_service import MockDeploymentService
from mocks.mock_wazuh_client import MockWazuhClient
from mocks.mock_victim_vm_reset import MockVictimVMResetService

__all__ = [
    "MockInferenceGateway",
    "MockBuildController",
    "MockDeploymentService",
    "MockWazuhClient",
    "MockVictimVMResetService",
]
