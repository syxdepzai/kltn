"""Mock build controller for dry-run mode."""

import logging
from pathlib import Path
from typing import Optional

from infrastructure.build_controller import BuildResult

logger = logging.getLogger(__name__)


class MockBuildController:
    """Mock build controller that simulates successful compilation."""

    def __init__(self):
        """Initialize mock build controller."""

    def compile(self, source_path: str, output_path: Optional[str] = None) -> BuildResult:
        """
        Simulate successful compilation.

        Args:
            source_path: Source file path (not used in mock)
            output_path: Output file path (not used in mock)

        Returns:
            Mock build result indicating success
        """
        logger.info(f"Mock compile: {source_path}")

        # Create mock binary file
        if output_path:
            Path(output_path).parent.mkdir(parents=True, exist_ok=True)
            Path(output_path).write_bytes(b"MOCK_BINARY")
        else:
            # Default output path
            artifacts_dir = Path("artifacts")
            artifacts_dir.mkdir(parents=True, exist_ok=True)
            default_path = artifacts_dir / "probe.exe"
            default_path.write_bytes(b"MOCK_BINARY")
            output_path = str(default_path)

        return BuildResult(
            success=True,
            binary_path=output_path,
            file_size_bytes=1024,
            stderr=None,
        )

    def compile_msvc_x64(self, remote_source_path: str = None, remote_output_exe: str = None, source_path: str = None, output_path: str = None, flags: str = "/O2 /EHsc", *args, **kwargs) -> BuildResult:
        """
        Simulate MSVC x64 compilation.

        Args:
            remote_source_path: Remote source path
            remote_output_exe: Remote output path
            source_path: Local source path (not used in mock)
            output_path: Local output path (not used in mock)
            flags: Compiler flags

        Returns:
            Mock build result indicating success
        """
        logger.info(f"Mock MSVC compile: {remote_source_path} -> {remote_output_exe}")
        
        # Create mock binary file
        if remote_output_exe:
            Path(remote_output_exe).parent.mkdir(parents=True, exist_ok=True)
            Path(remote_output_exe).write_bytes(b"MOCK_BINARY")
            output = remote_output_exe
        elif output_path:
            Path(output_path).parent.mkdir(parents=True, exist_ok=True)
            Path(output_path).write_bytes(b"MOCK_BINARY")
            output = output_path
        else:
            # Default output path
            artifacts_dir = Path("artifacts")
            artifacts_dir.mkdir(parents=True, exist_ok=True)
            default_path = artifacts_dir / "probe.exe"
            default_path.write_bytes(b"MOCK_BINARY")
            output = str(default_path)
        
        return BuildResult(
            success=True,
            exit_code=0,
            executable_path=output,
            compiler_output="Mock build success",
            command_executed=f"cl.exe {flags} {remote_source_path or source_path}",
            skipped_skills=[]
        )
