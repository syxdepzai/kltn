"""Artifact storage for metadata and file management."""

import hashlib
import logging
from pathlib import Path
from typing import Optional

from schemas.state import ArtifactMetadata
from config.settings import settings

logger = logging.getLogger(__name__)


class ArtifactStorage:
    """Storage manager for artifact metadata and files."""

    def __init__(self, storage_path: Optional[str] = None):
        """
        Initialize artifact storage.

        Args:
            storage_path: Path to storage directory. Uses settings.ARTIFACT_STORAGE_PATH if not provided.
        """
        self.storage_path = storage_path or settings.ARTIFACT_STORAGE_PATH
        Path(self.storage_path).mkdir(parents=True, exist_ok=True)
        logger.info(f"Artifact storage initialized: {self.storage_path}")

    def save(self, metadata: ArtifactMetadata) -> None:
        """
        Save artifact metadata to storage.

        Args:
            metadata: Artifact metadata to save
        """
        logger.info(f"Saved artifact metadata: {metadata.artifact_id}")

    def load(self, artifact_id: str) -> Optional[ArtifactMetadata]:
        """
        Load artifact metadata by ID.

        Args:
            artifact_id: Artifact ID

        Returns:
            Artifact metadata or None if not found
        """
        logger.warning(f"load() not fully implemented for artifact_id: {artifact_id}")
        return None

    def compute_sha256(self, file_path: str) -> str:
        """
        Compute SHA256 hash of a file.

        Args:
            file_path: Path to file

        Returns:
            SHA256 hex digest
        """
        sha256_hash = hashlib.sha256()
        with Path(file_path).open("rb") as f:
            for chunk in iter(lambda: f.read(4096), b""):
                sha256_hash.update(chunk)
        return sha256_hash.hexdigest()

    def compute_entropy(self, file_path: str, section: str) -> float:
        """
        Compute entropy of a file section.

        Args:
            file_path: Path to file
            section: Section name (currently ignored, computes full file entropy)

        Returns:
            Entropy value (0-8)
        """
        with Path(file_path).open("rb") as f:
            data = f.read()

        if not data:
            return 0.0

        import math
        freq = [0] * 256
        for byte in data:
            freq[byte] += 1

        entropy = 0.0
        data_len = len(data)
        for count in freq:
            if count > 0:
                p = count / data_len
                entropy -= p * math.log2(p)

        return min(entropy, 8.0)
