"""Build controller for compiling C++ artifacts on Windows VM using MSVC."""

import paramiko
from dataclasses import dataclass
from typing import List, Optional
from pathlib import Path
import logging

from config.settings import settings

logger = logging.getLogger(__name__)


@dataclass
class BuildResult:
    """Result of MSVC compilation."""
    success: bool
    exit_code: int
    executable_path: Optional[str]
    compiler_output: str
    command_executed: str
    skipped_skills: List[str]


class BuildController:
    """Controller for compiling C++ artifacts on Windows VM using MSVC."""

    def __init__(self):
        """Initialize build controller with settings."""
        self.host = settings.WINDOWS_VM_HOST or "127.0.0.1"
        self.port = settings.WINDOWS_VM_PORT or 2222
        self.username = settings.WINDOWS_VM_USER
        self.password = settings.WINDOWS_VM_PASSWORD
        self.vcvars_path = None  # Will be auto-detected

        # Full paths to MSVC tools
        self.cl_exe_path = r"C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Tools\MSVC\14.44.35207\bin\Hostx64\x64\cl.exe"
        self.vcvarsall_path = r"C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvarsall.bat"

        # SysWhispers2 object files (pre-compiled)
        self.syswhispers2_vm_path = settings.SYSWHISPERS2_VM_PATH or r"C:\Users\agent\SysWhispers2"
        self.syscalls_obj = f"{self.syswhispers2_vm_path}\\syscalls.obj"
        self.syscallsstubs_obj = f"{self.syswhispers2_vm_path}\\syscallsstubs.std.x64.obj"

        # SilentMoonwalk DESYNC spoofer (assembled on-demand with ml64)
        self.spoofer_vm_dir = settings.SPOOFER_VM_DIR or r"C:\AgentWorkspace\spoofer"
        self.spoofer_asm_vm = f"{self.spoofer_vm_dir}\\desync_spoofer.asm"
        self.spoofer_obj_vm = f"{self.spoofer_vm_dir}\\desync_spoofer.obj"
        # ml64.exe sits next to cl.exe in the MSVC toolchain dir
        self.ml64_exe_path = str(Path(self.cl_exe_path).with_name("ml64.exe"))

        # Windows API libraries commonly used in Red Team / Process Injection
        self.default_win_libs = [
            "user32.lib",
            "advapi32.lib",
            "shell32.lib",
            "ws2_32.lib",
            "ntdll.lib",
            "dbghelp.lib",
            "wininet.lib"
        ]

    def _exec_ssh(self, command: str, timeout: int = 60) -> tuple[int, str, str]:
        """
        Execute command on Windows VM via SSH.

        Args:
            command: Command to execute
            timeout: Command timeout in seconds

        Returns:
            Tuple of (exit_code, stdout, stderr)
        """
        client = paramiko.SSHClient()
        client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
        client.connect(
            hostname=self.host,
            port=self.port,
            username=self.username,
            password=self.password,
            timeout=15
        )
        try:
            stdin, stdout, stderr = client.exec_command(command, timeout=timeout)
            exit_code = stdout.channel.recv_exit_status()
            out_str = stdout.read().decode("utf-8", errors="replace").strip()
            err_str = stderr.read().decode("utf-8", errors="replace").strip()
            return exit_code, out_str, err_str
        finally:
            client.close()

    def get_vcvars_path(self) -> str:
        """
        Auto-detect vcvars64.bat path using vswhere.exe.

        Returns:
            Path to vcvars64.bat
        """
        find_cmd = r'"C:\Program Files (x86)\Microsoft Visual Studio\Installer\vswhere.exe" -latest -property installationPath'
        exit_code, stdout, _ = self._exec_ssh(find_cmd)

        if exit_code == 0 and stdout:
            path = f'{stdout}\\VC\\Auxiliary\\Build\\vcvars64.bat'
            logger.info(f"Auto-detected vcvars64.bat: {path}")
            return path

        # Fallback to default path
        fallback = r"C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\\Auxiliary\\Build\\vcvars64.bat"
        logger.warning(f"vswhere.exe failed, using fallback path: {fallback}")
        return fallback

    def _detect_rc_exe(self) -> str:
        """
        Auto-detect rc.exe on the Windows VM by picking the newest
        Windows SDK version under Windows Kits\\10\\bin.

        Returns:
            Full path to rc.exe (falls back to a known SDK version).
        """
        fallback = r"C:\Program Files (x86)\Windows Kits\10\bin\10.0.26100.0\x64\rc.exe"
        try:
            # /o-n sorts directory names descending -> newest SDK version first
            cmd = r'cmd.exe /c dir /b /ad /o-n "C:\Program Files (x86)\Windows Kits\10\bin"'
            exit_code, stdout, _ = self._exec_ssh(cmd, timeout=30)
            if exit_code != 0 or not stdout:
                raise RuntimeError("dir listing failed")
            for line in stdout.splitlines():
                ver = line.strip()
                if ver.startswith("10."):
                    candidate = rf"C:\Program Files (x86)\Windows Kits\10\bin\{ver}\x64\rc.exe"
                    # Verify the exe actually exists on the VM
                    chk = self._exec_ssh(f'cmd.exe /c if exist "{candidate}" (echo OK)', timeout=15)
                    if chk[0] == 0 and "OK" in chk[1]:
                        logger.info(f"Auto-detected rc.exe: {candidate}")
                        return candidate
            logger.warning("No usable rc.exe found under Windows Kits\\10\\bin")
        except Exception as e:
            logger.warning(f"rc.exe auto-detect failed: {e}")
        logger.warning(f"Using fallback rc.exe path: {fallback}")
        return fallback

    def _upload_file_sftp(self, local_path: str, remote_path: str) -> None:
        """Upload a local file to the Windows VM via SFTP."""
        import os
        client = paramiko.SSHClient()
        client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
        client.connect(
            hostname=self.host,
            port=self.port,
            username=self.username,
            password=self.password,
            timeout=15
        )
        try:
            sftp = client.open_sftp()
            remote_dir = str(Path(remote_path).parent).replace("/", "\\")
            try:
                sftp.stat(remote_dir)
            except IOError:
                # create directory tree one level at a time
                parts = remote_dir.split("\\")
                cur = parts[0] + "\\" if parts[0].endswith(":") else parts[0]
                for p in parts[1:]:
                    cur = cur.rstrip("\\") + "\\" + p
                    try:
                        sftp.mkdir(cur)
                    except IOError:
                        pass
            sftp.put(local_path, remote_path.replace("/", "\\"))
            sftp.close()
        finally:
            client.close()

    def ensure_spoofer_obj(self) -> str:
        """
        Ensure desync_spoofer.obj exists on the Windows VM.
        Uploads templates/cpp/asm/desync_spoofer.asm and assembles with ml64
        inside the MSVC x64 environment. Returns remote .obj path.
        """
        # Skip re-assembly if obj already present
        chk = self._exec_ssh(f'cmd.exe /c if exist "{self.spoofer_obj_vm}" (echo OK)', timeout=15)
        if chk[0] == 0 and "OK" in chk[1]:
            logger.info(f"Spoofer obj already present: {self.spoofer_obj_vm}")
            return self.spoofer_obj_vm

        asm_local = Path("templates/cpp/asm/desync_spoofer.asm")
        if not asm_local.exists():
            raise RuntimeError(f"Spoofer asm not found: {asm_local}")

        # Ensure remote dir + upload asm
        self._exec_ssh(f'cmd.exe /c if not exist "{self.spoofer_vm_dir}" mkdir "{self.spoofer_vm_dir}"', timeout=15)
        self._upload_file_sftp(str(asm_local.resolve()), self.spoofer_asm_vm)
        logger.info(f"Uploaded spoofer asm to {self.spoofer_asm_vm}")

        # Assemble with ml64 inside vcvars x64 env
        cmd = (
            f'cmd.exe /c "call "{self.vcvarsall_path}" x64 >nul && '
            f'"{self.ml64_exe_path}" /nologo /c /Fo"{self.spoofer_obj_vm}" "{self.spoofer_asm_vm}""'
        )
        exit_code, stdout, stderr = self._exec_ssh(cmd, timeout=60)
        combined = f"{stdout}\n{stderr}".strip()
        if exit_code != 0:
            raise RuntimeError(f"ml64 assembly failed: {combined}")

        chk = self._exec_ssh(f'cmd.exe /c if exist "{self.spoofer_obj_vm}" (echo OK)', timeout=15)
        if chk[0] != 0 or "OK" not in chk[1]:
            raise RuntimeError(f"ml64 produced no obj: {combined}")
        logger.info(f"Spoofer obj built: {self.spoofer_obj_vm}")
        return self.spoofer_obj_vm

    def apply_upx_packing(self, remote_exe_path: str, anti_debug: bool = False) -> BuildResult:
        """
        Apply UPX packing to executable on Windows VM.

        Args:
            remote_exe_path: Remote executable path to pack
            anti_debug: Apply anti-debug options

        Returns:
            BuildResult with packing status
        """
        # UPX options for evasion
        upx_options = ["--best", "--ultra-brute", "--lzma"]
        if anti_debug:
            upx_options.extend(["--compress-icons=0", "--no-reloc"])

        upx_cmd = f'upx {" ".join(upx_options)} "{remote_exe_path}"'
        
        exit_code, stdout, stderr = self._exec_ssh(upx_cmd, timeout=120)
        combined_output = f"{stdout}\n{stderr}".strip()
        success = (exit_code == 0)

        logger.info(f"UPX packing {'succeeded' if success else 'failed'} (exit code: {exit_code})")

        return BuildResult(
            success=success,
            exit_code=exit_code,
            executable_path=remote_exe_path if success else None,
            compiler_output=combined_output,
            command_executed=upx_cmd,
            skipped_skills=[]
        )

    def compile_resource_file(self, remote_rc_path: str, remote_output_path: Optional[str] = None) -> str:
        """
        Compile .rc file to .res on Windows VM using rc.exe via SSH.

        Args:
            remote_rc_path: Remote .rc file path on Windows VM
            remote_output_path: Remote .res file path. Auto-generated if not provided.

        Returns:
            Path to compiled .res file on Windows VM
        """
        if remote_output_path is None:
            remote_output_path = str(Path(remote_rc_path).with_suffix('.res'))

        # Auto-detect rc.exe path on Windows VM (newest installed SDK version)
        rc_exe = self._detect_rc_exe()

        # cd to rc directory first so relative paths in .rc resolve correctly
        rc_dir = str(Path(remote_rc_path).parent)
        rc_filename = Path(remote_rc_path).name
        res_filename = Path(remote_output_path).name

        cmd = f'cmd.exe /c "cd /d "{rc_dir}" && "{rc_exe}" /fo "{res_filename}" "{rc_filename}""'
        exit_code, stdout, stderr = self._exec_ssh(cmd)

        if exit_code == 0:
            logger.info(f"Compiled resource file on VM: {remote_output_path}")
            return remote_output_path
        else:
            combined_output = f"{stdout}\n{stderr}".strip()
            logger.error(f"Failed to compile resource file: {combined_output}")
            raise RuntimeError(f"Resource compilation failed: {combined_output}")

    def compile_msvc_x64(
        self,
        remote_source_path: str,
        remote_output_exe: str,
        extra_compile_flags: Optional[List[str]] = None,
        extra_libs: Optional[List[str]] = None,
        kill_existing_target: bool = True,
        apply_packing: Optional[str] = None,
        anti_debug: bool = False,
        use_syswhispers2: bool = False,
        use_call_stack_spoof: bool = False,
        resource_file_path: Optional[str] = None,
        link_default_libs: bool = True
    ) -> BuildResult:
        """
        Compile C++ source using MSVC x64 Native Tools.

        Args:
            remote_source_path: Remote source file path
            remote_output_exe: Remote output executable path
            extra_compile_flags: Additional compiler flags
            extra_libs: Additional libraries to link
            kill_existing_target: Kill existing process before linking
            use_syswhispers2: Link with SysWhispers2 object files for direct syscalls
            use_call_stack_spoof: Assemble + link desync_spoofer.obj for SLOT_3_04
            resource_file_path: Path to .res resource file to link

        Returns:
            BuildResult with compilation status
        """
        extra_compile_flags = extra_compile_flags or []
        libs = (self.default_win_libs if link_default_libs else []) + (extra_libs or [])

        # Object directory for intermediate files
        obj_dir = r"C:\AgentWorkspace\bin\\"

        # Create bin directory if it doesn't exist
        mkdir_cmd = f'if not exist "{obj_dir.rstrip("\\")}" mkdir "{obj_dir.rstrip("\\")}"'
        exit_code, _, _ = self._exec_ssh(mkdir_cmd)
        if exit_code != 0:
            logger.warning(f"Failed to create bin directory, compilation may fail")

        # MSVC flags for Red Team artifacts:
        # /nologo: Hide copyright banner
        # /O2: Optimize for speed
        # /MT: Static runtime (no VC++ Redistributable dependency)
        # /EHsc: Standard C++ exception handling
        # /W0: Disable warnings (only show errors for LLM)
        base_flags = ["/nologo", "/O2", "/MT", "/EHsc", "/W0", f'/Fo"{obj_dir}"'] + extra_compile_flags
        flags_str = " ".join(base_flags)
        libs_str = " ".join(libs)

        # Add SysWhispers2 object files if requested
        obj_files = ""
        if use_syswhispers2:
            obj_files = f"{self.syscalls_obj} {self.syscallsstubs_obj}"
            logger.info(f"Linking with SysWhispers2 object files: {obj_files}")

        # Add DESYNC call-stack spoofer object (SLOT_3_04)
        if use_call_stack_spoof:
            try:
                spoofer_obj = self.ensure_spoofer_obj()
            except Exception as e:
                logger.error(f"Failed to prepare spoofer obj: {e}")
                return BuildResult(
                    success=False, exit_code=-1, executable_path=None,
                    compiler_output=f"spoofer prep failed: {e}",
                    command_executed="ensure_spoofer_obj", skipped_skills=[]
                )
            obj_files = f"{obj_files} {spoofer_obj}".strip()
            logger.info(f"Linking with spoofer obj: {spoofer_obj}")

        # Compile resource file if .rc file is provided
        resource_link = ""
        if resource_file_path and resource_file_path.endswith('.rc'):
            # Compile .rc to .res
            res_file_path = self.compile_resource_file(resource_file_path)
            resource_link = f'"{res_file_path}"'
            logger.info(f"Compiled and linking with resource file: {res_file_path}")
        elif resource_file_path and resource_file_path.endswith('.res'):
            # Already .res file, just link
            resource_link = f'"{resource_file_path}"'
            logger.info(f"Linking with existing resource file: {resource_file_path}")

        # Kill existing process to avoid LNK1104 (Permission denied)
        exe_name = remote_output_exe.split("\\")[-1]
        kill_cmd = f'taskkill /F /IM "{exe_name}" >nul 2>&1 & ' if kill_existing_target else ""

        # Combined command:
        # 1. Kill old process (if exists)
        # 2. Call vcvarsall.bat (x64 environment)
        # 3. Compile with cl.exe (full path)
        # 4. Link with SysWhispers2 object files if requested
        # 5. Link with resource file if provided
        full_cmd = (
            f'cmd.exe /c "{kill_cmd}'
            f'call "{self.vcvarsall_path}" x64 >nul && '
            f'"{self.cl_exe_path}" {flags_str} "{remote_source_path}" {obj_files} {resource_link} /Fe:"{remote_output_exe}" /link {libs_str}"'
        )

        exit_code, stdout, stderr = self._exec_ssh(full_cmd)

        # MSVC prints errors to stdout, not stderr
        combined_output = f"{stdout}\n{stderr}".strip()
        success = (exit_code == 0)

        logger.info(f"Compilation {'succeeded' if success else 'failed'} (exit code: {exit_code})")

        # Apply UPX packing if requested
        if success and apply_packing == "upx":
            packing_result = self.apply_upx_packing(remote_output_exe, anti_debug)
            if not packing_result.success:
                logger.warning(f"UPX packing failed: {packing_result.compiler_output}")
                # Continue with unpacked binary if packing fails

        return BuildResult(
            success=success,
            exit_code=exit_code,
            executable_path=remote_output_exe if success else None,
            compiler_output=combined_output,
            command_executed=full_cmd,
            skipped_skills=[]
        )

    def compile_incremental(
        self,
        skill_sources: dict,
        remote_output_exe: str,
        iteration: int
    ) -> BuildResult:
        """
        Compile skills incrementally (skip failed skills).

        Args:
            skill_sources: Dict of {skill_name: source_code}
            remote_output_exe: Final output executable path
            iteration: Iteration number for naming

        Returns:
            BuildResult with overall status
        """
        remote_src_dir = settings.WINDOWS_VM_WORKSPACE or "C:/AgentWorkspace/src"
        skipped_skills = []
        successful_skills = []

        # Create main artifact source
        main_source = ""
        for skill_name, source_code in skill_sources.items():
            main_source += f"// Skill: {skill_name}\n"
            main_source += source_code + "\n\n"

        # Upload main source
        from infrastructure.deployment_service import DeploymentService
        deployer = DeploymentService()
        main_filename = f"payload_iter_{iteration}.cpp"
        remote_main_path = deployer.upload_source_code(main_source, main_filename, remote_src_dir)

        # Compile
        result = self.compile_msvc_x64(
            remote_source_path=remote_main_path,
            remote_output_exe=remote_output_exe,
            kill_existing_target=True
        )

        if result.success:
            logger.info(f"Successfully compiled iteration {iteration}")
        else:
            logger.error(f"Compilation failed for iteration {iteration}: {result.compiler_output}")

        result.skipped_skills = skipped_skills
        return result
