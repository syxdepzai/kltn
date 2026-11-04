"""Download artifacts from Windows VM to local Windows using vmrun via SSH from Host."""

import sys
import os
import ntpath
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import paramiko
import time
import logging

from config.settings import settings

logger = logging.getLogger(__name__)


class HostArtifactDownloader:
    """Download artifacts from Windows VM to local Windows using vmrun via SSH from Host."""

    def __init__(self):
        """Initialize downloader with settings."""
        # SSH to Host Windows via reverse tunnel
        self.host_host = getattr(settings, 'HOST_IP', '127.0.0.1')
        self.host_port = getattr(settings, 'HOST_SSH_PORT', 2223)
        self.host_user = getattr(settings, 'HOST_USER', 'runpod')
        self.host_password = getattr(settings, 'HOST_PASSWORD', 'Th3Anh@2026')

        # VMware paths and credentials on Host
        self.host_vmx_path = getattr(settings, 'HOST_VMX_PATH', r'E:\win11\Windows 11 x64.vmx')
        self.host_vmrun_path = getattr(settings, 'HOST_VMRUN_PATH', r'C:\Program Files (x86)\VMware\VMware Workstation\vmrun.exe')
        self.vm_encryption_password = getattr(settings, 'VM_ENCRYPTION_PASSWORD', '0937923975')
        
        # Guest VM OS credentials (required by vmrun to access guest filesystem)
        self.vm_user = getattr(settings, 'WINDOWS_VM_USER', 'agent')
        self.vm_password = getattr(settings, 'WINDOWS_VM_PASSWORD', '0101')

        # Local path on Windows Host
        self.local_artifact_dir = getattr(
            settings, 'HOST_ARTIFACT_DIR', r"D:\Downloads\kltn\artifacts\built"
        )

    def _run_host_ps(self, client, ps_script: str, timeout: int = 30) -> tuple[int, str, str]:
        """Execute a PowerShell command on the Windows Host and wait for completion."""
        ps_cmd = f'powershell.exe -Command "{ps_script}"'
        _, stdout, stderr = client.exec_command(ps_cmd, timeout=timeout)
        exit_code = stdout.channel.recv_exit_status()
        out = stdout.read().decode(errors="replace").strip()
        err = stderr.read().decode(errors="replace").strip()
        return exit_code, out, err

    def download_all_artifacts(self, iteration: int, include_exe: bool = True) -> dict:
        r"""
        Download build artifacts from Windows VM to local Windows Host for a given iteration.

        Downloads:
        - .cpp from C:\AgentWorkspace\src\
        - .rc, .res, .bin from C:\AgentWorkspace\resources\ (if resource obfuscation used)
        - .exe from C:\AgentWorkspace\bin\ (always enabled by default so PE64 binary is available)

        Args:
            iteration: Iteration number
            include_exe: Whether to copy the compiled .exe (defaults to True)

        Returns:
            Dict with paths of downloaded files
        """
        timestamp = int(time.time())
        iteration_dir = ntpath.join(self.local_artifact_dir, f"payload_iter_{iteration}_{timestamp}")
        if sys.platform == "win32":
            try:
                os.makedirs(iteration_dir, exist_ok=True)
            except Exception:
                pass

        downloaded_files = {}

        client = paramiko.SSHClient()
        client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
        try:
            client.connect(
                hostname=self.host_host,
                port=self.host_port,
                username=self.host_user,
                password=self.host_password,
                timeout=30
            )

            # Wait for iteration_dir creation on Host Windows machine before vmrun copies files
            m_exit, _, m_err = self._run_host_ps(
                client,
                f"New-Item -ItemType Directory -Path '{iteration_dir}' -Force | Out-Null",
                timeout=30,
            )
            if m_exit != 0:
                logger.warning(f"mkdir warning on Host (exit {m_exit}): {m_err}")

            # 1. Download .cpp from src directory
            cpp_remote = f"C:\\AgentWorkspace\\src\\payload_iter_{iteration}.cpp"
            cpp_local = ntpath.join(iteration_dir, f"payload_iter_{iteration}.cpp")
            try:
                self._download_single_file(client, cpp_remote, cpp_local)
                downloaded_files["cpp"] = cpp_local
                logger.info(f"Downloaded .cpp: {cpp_local}")
            except Exception as e:
                logger.warning(f"Failed to download .cpp: {e}")

            # 2. Download resource files (.rc, .res, .bin) if they exist
            resource_remote_dir = "C:\\AgentWorkspace\\resources"
            for ext in [".rc", ".res", ".bin"]:
                resource_remote = f"{resource_remote_dir}\\shellcode{ext}"
                resource_local = ntpath.join(iteration_dir, f"shellcode{ext}")
                try:
                    self._download_single_file(client, resource_remote, resource_local)
                    downloaded_files[f"resource_{ext}"] = resource_local
                    logger.info(f"Downloaded resource {ext}: {resource_local}")
                except Exception as e:
                    logger.debug(f"Resource {ext} not found or failed: {e}")

            # 3. Optionally download .exe from bin directory (skipped by default)
            if include_exe:
                exe_remote = f"C:\\AgentWorkspace\\bin\\payload_iter_{iteration}.exe"
                exe_local = ntpath.join(iteration_dir, f"payload_iter_{iteration}.exe")
                try:
                    self._download_single_file(client, exe_remote, exe_local)
                    downloaded_files["exe"] = exe_local
                    logger.info(f"Downloaded .exe: {exe_local}")
                    # Sao chép thêm bản trực tiếp tại thư mục gốc local_artifact_dir để API server và UI luôn tìm thấy ngay
                    exe_root = ntpath.join(self.local_artifact_dir, f"payload_iter_{iteration}.exe")
                    self._run_host_ps(client, f"Copy-Item -LiteralPath '{exe_local}' -Destination '{exe_root}' -Force", timeout=15)
                except Exception as e:
                    logger.warning(f"Failed to download .exe: {e}")

            # Đảm bảo sao chép file mã nguồn .cpp ra thư mục gốc để hiển thị
            if "cpp" in downloaded_files:
                try:
                    cpp_root = ntpath.join(self.local_artifact_dir, f"payload_iter_{iteration}.cpp")
                    loader_root = ntpath.join(self.local_artifact_dir, "loader.cpp")
                    self._run_host_ps(client, f"Copy-Item -LiteralPath '{downloaded_files['cpp']}' -Destination '{cpp_root}' -Force", timeout=15)
                    self._run_host_ps(client, f"Copy-Item -LiteralPath '{downloaded_files['cpp']}' -Destination '{loader_root}' -Force", timeout=15)
                except Exception as e:
                    logger.debug(f"Non-critical root copy warning: {e}")

            logger.info(f"All artifacts downloaded to: {iteration_dir}")
            return downloaded_files

        except Exception as e:
            logger.error(f"Failed to download all artifacts: {e}")
            raise
        finally:
            client.close()

    def _download_single_file(self, client, remote_path: str, local_path: str) -> str:
        """
        Download a single file from VM to Host using vmrun.

        Args:
            client: SSH client
            remote_path: Remote file path on VM
            local_path: Local file path on Host

        Returns:
            File size in bytes as string
        """
        # Use ntpath.dirname so Windows backslash paths work even when called from Linux RunPod
        local_dir = ntpath.dirname(local_path)
        if local_dir:
            m_exit, _, m_err = self._run_host_ps(
                client,
                f"New-Item -ItemType Directory -Path '{local_dir}' -Force | Out-Null",
                timeout=30,
            )
            if m_exit != 0:
                logger.warning(f"mkdir warning for {local_dir} (exit {m_exit}): {m_err}")

        # Use vmrun to copy file from Guest to Host
        vmrun_cmd = (
            f"& '{self.host_vmrun_path}' -T ws -vp '{self.vm_encryption_password}' "
            f"-gu '{self.vm_user}' -gp '{self.vm_password}' "
            f"copyFileFromGuestToHost '{self.host_vmx_path}' '{remote_path}' '{local_path}'"
        )
        exit_code, out, err = self._run_host_ps(client, vmrun_cmd, timeout=60)

        if exit_code != 0:
            # vmrun.exe often writes error diagnostics to stdout rather than stderr
            combined_error = " | ".join(part for part in (out, err) if part) or "unknown vmrun error"
            raise RuntimeError(f"vmrun copy failed (exit code {exit_code}): {combined_error}")

        # Verify file was copied
        _, verify_output, _ = self._run_host_ps(client, f"Test-Path '{local_path}'", timeout=10)
        if verify_output != "True":
            raise RuntimeError(f"File not found on Host after vmrun copy: {local_path}")

        _, size, _ = self._run_host_ps(client, f"(Get-Item '{local_path}').Length", timeout=10)
        logger.debug(f"Downloaded: {local_path} ({size} bytes)")
        return size

    def download_from_vm_to_host(self, vm_remote_path: str, local_filename: str) -> str:
        r"""
        Download artifact from Windows VM to local Windows using vmrun copyFileFromGuestToHost.

        Args:
            vm_remote_path: Remote file path on Windows VM (e.g., C:\AgentWorkspace\bin\payload_iter_1.exe)
            local_filename: Local filename to save (e.g., payload_iter_1.exe)

        Returns:
            Local file path
        """
        # Add timestamp to filename to avoid file lock conflicts
        timestamp = int(time.time())
        base_name, ext = ntpath.splitext(local_filename)
        local_filename = f"{base_name}_{timestamp}{ext}"
        local_path = ntpath.join(self.local_artifact_dir, local_filename)

        client = paramiko.SSHClient()
        client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
        try:
            client.connect(
                hostname=self.host_host,
                port=self.host_port,
                username=self.host_user,
                password=self.host_password,
                timeout=30
            )

            logger.info("Executing vmrun copy on Host...")
            size = self._download_single_file(client, vm_remote_path, local_path)
            logger.info(f"Downloaded artifact from VM to local: {local_path} ({size} bytes)")
            return local_path

        except Exception as e:
            logger.error(f"Failed to download artifact: {e}")
            raise
        finally:
            client.close()


if __name__ == "__main__":
    """Test the downloader."""
    logging.basicConfig(level=logging.INFO)
    downloader = HostArtifactDownloader()
    
    # Test with sample paths
    vm_path = r"C:\AgentWorkspace\bin\payload_iter_1.exe"
    local_filename = "payload_iter_1.exe"
    
    try:
        result = downloader.download_from_vm_to_host(vm_path, local_filename)
        print(f"Test successful: {result}")
    except Exception as e:
        print(f"Test failed: {e}")
