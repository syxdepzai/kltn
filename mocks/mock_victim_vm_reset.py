"""Mock victim VM reset service for dry-run mode."""

import logging

logger = logging.getLogger(__name__)


class MockVictimVMResetService:
    """Mock VM reset service that simulates successful reset."""

    def __init__(self):
        """Initialize mock VM reset service."""

    def revert(self, *args, **kwargs) -> bool:
        """
        Simulate successful VM revert.

        Returns:
            True indicating success
        """
        logger.info("Mock VM revert")
        return True
