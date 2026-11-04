"""Artifact builder for saving rendered source code."""

import logging
from pathlib import Path
from typing import Optional

from config.settings import settings

logger = logging.getLogger(__name__)


def generate_resource_file(shellcode_bytes: bytes, resource_id: int = 101, output_path: Optional[str] = None) -> str:
    """
    Generate .rc resource file from shellcode bytes.

    Args:
        shellcode_bytes: Raw shellcode bytes
        resource_id: Resource ID (default: 101)
        output_path: Output .rc file path. Auto-generated if not provided.

    Returns:
        Path to generated .rc file
    """
    if output_path is None:
        output_path = str(Path(settings.ARTIFACT_STORAGE_PATH) / "resources" / "shellcode.rc")

    output_file = Path(output_path)
    output_file.parent.mkdir(parents=True, exist_ok=True)

    # Write shellcode bytes to binary file
    bin_file_path = output_file.with_suffix('.bin')
    bin_file_path.write_bytes(shellcode_bytes)

    # Generate .rc file content - reference binary file
    rc_content = f"{resource_id} RCDATA \"{bin_file_path.name}\"\n"

    output_file.write_text(rc_content, encoding='utf-8')
    logger.info(f"Generated resource file: {output_file}")
    logger.info(f"Generated binary file: {bin_file_path}")
    return str(output_file)


class ArtifactBuilder:
    """Builder for saving rendered source code to file."""

    def __init__(self, template_path: Optional[str] = None):
        """
        Initialize artifact builder.

        Args:
            template_path: Path to Jinja2 template file (deprecated, unused).
        """
        self.template_path = template_path or settings.TEMPLATE_PATH
        logger.info(f"ArtifactBuilder initialized (template_path unused, kept for compatibility)")

    def save_source(self, content: str, output_path: Optional[str] = None) -> str:
        """
        Save rendered source code to file.

        Args:
            content: Rendered source code
            output_path: Output file path. Auto-generated if not provided.

        Returns:
            Path to saved file
        """
        if output_path is None:
            output_path = str(Path(settings.ARTIFACT_STORAGE_PATH) / "loader.cpp")

        output_file = Path(output_path)
        output_file.parent.mkdir(parents=True, exist_ok=True)

        output_file.write_text(content, encoding="utf-8")
        logger.info(f"Saved source to: {output_file}")

        return output_path
