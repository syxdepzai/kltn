"""Deployment service for transferring artifacts to Windows VM via SFTP."""

import os
import paramiko
import logging

from config.settings import settings

logger = logging.getLogger(__name__)


class DeploymentService:
    """Service for deploying source code and binaries to Windows VM via SFTP."""

    def __init__(self):
        """Initialize deployment service with settings."""
        self.host = settings.WINDOWS_VM_HOST or "127.0.0.1"
        self.port = settings.WINDOWS_VM_PORT or 2222
        self.username = settings.WINDOWS_VM_USER
        self.password = settings.WINDOWS_VM_PASSWORD
        self.remote_dir = settings.WINDOWS_VM_WORKSPACE or "C:/AgentWorkspace/src"

    def _get_ssh_client(self) -> paramiko.SSHClient:
        """
        Create and connect SSH client.

        Returns:
            Connected SSH client
        """
        client = paramiko.SSHClient()
        client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
        client.connect(
            hostname=self.host,
            port=self.port,
            username=self.username,
            password=self.password,
            timeout=60
        )
        return client

    def upload_source_code(self, code_content: str, filename: str, remote_dir: str = None) -> str:
        """
        Upload C/C++ source code from Runpod to Windows VM.

        Args:
            code_content: Source code string from LLM
            filename: Remote filename
            remote_dir: Remote directory (optional, uses default if not provided)

        Returns:
            Remote file path with Windows backslashes
        """
        remote_dir = remote_dir or self.remote_dir
        ssh = self._get_ssh_client()
        try:
            sftp = ssh.open_sftp()

            # Create remote directory if it doesn't exist
            try:
                sftp.stat(remote_dir)
            except IOError:
                logger.info(f"Remote directory {remote_dir} does not exist, creating...")
                sftp.mkdir(remote_dir)

            remote_full_path = f"{remote_dir.rstrip('/')}/{filename}"

            # Write code content with UTF-8 encoding
            with sftp.file(remote_full_path, "w") as f:
                f.write(code_content)

            sftp.close()
            # Return Windows-style path for cl.exe
            logger.info(f"Uploaded source code to {remote_full_path}")
            return remote_full_path.replace("/", "\\")
        except Exception as e:
            logger.error(f"Failed to upload source code: {e}")
            raise
        finally:
            ssh.close()

    def upload_binary(self, local_path: str, remote_path: str) -> dict:
        """
        Upload binary file (e.g., shellcode.bin) to Windows VM.

        Args:
            local_path: Local file path on Runpod
            remote_path: Remote file path on Windows VM

        Returns:
            Dict with status, remote_path, and size_bytes
        """
        if not os.path.exists(local_path):
            raise FileNotFoundError(f"File not found on Runpod: {local_path}")

        ssh = self._get_ssh_client()
        try:
            sftp = ssh.open_sftp()
            norm_remote = remote_path.replace("\\", "/")
            sftp.put(local_path, norm_remote)
            size = sftp.stat(norm_remote).st_size
            sftp.close()
            logger.info(f"Uploaded binary to {remote_path} ({size} bytes)")
            return {"status": "success", "remote_path": remote_path, "size_bytes": size}
        except Exception as e:
            logger.error(f"Failed to upload binary: {e}")
            raise
        finally:
            ssh.close()

    def download_artifact(self, remote_path: str, local_path: str) -> str:
        """
        Download compiled artifact (exe/dll) from Windows VM to local.

        Args:
            remote_path: Remote file path on Windows VM
            local_path: Local file path to save artifact

        Returns:
            Local file path
        """
        ssh = self._get_ssh_client()
        try:
            sftp = ssh.open_sftp()
            norm_remote = remote_path.replace("\\", "/")

            # Ensure local directory exists
            os.makedirs(os.path.dirname(local_path), exist_ok=True)

            # Download file
            sftp.get(norm_remote, local_path)
            size = os.path.getsize(local_path)
            sftp.close()
            logger.info(f"Downloaded artifact from {remote_path} to {local_path} ({size} bytes)")
            return local_path
        except Exception as e:
            logger.error(f"Failed to download artifact: {e}")
            raise
        finally:
            ssh.close()

    def create_remote_directory(self, remote_dir: str) -> bool:
        """
        Create remote directory if it doesn't exist.

        Args:
            remote_dir: Remote directory path

        Returns:
            True if successful
        """
        ssh = self._get_ssh_client()
        try:
            norm_dir = remote_dir.replace("\\", "/")
            cmd = f'if not exist "{norm_dir}" mkdir "{norm_dir}"'
            stdin, stdout, stderr = ssh.exec_command(cmd)
            exit_code = stdout.channel.recv_exit_status()
            ssh.close()
            if exit_code == 0:
                logger.info(f"Created remote directory: {remote_dir}")
            return exit_code == 0
        except Exception as e:
            logger.error(f"Failed to create remote directory: {e}")
            return False
        finally:
            ssh.close()

    def download_binary(self, remote_path: str, local_path: str) -> dict:
        """
        Download binary file from Windows VM to local for analysis.

        Args:
            remote_path: Remote file path on Windows VM
            local_path: Local file path to save

        Returns:
            Dict with status, local_path, and size_bytes
        """
        ssh = self._get_ssh_client()
        try:
            sftp = ssh.open_sftp()
            norm_remote = remote_path.replace("\\", "/")
            
            # Create local directory if needed
            local_dir = os.path.dirname(local_path)
            if local_dir:
                os.makedirs(local_dir, exist_ok=True)
            
            sftp.get(norm_remote, local_path)
            size = os.path.getsize(local_path)
            sftp.close()
            logger.info(f"Downloaded binary from {remote_path} to {local_path} ({size} bytes)")
            return {"status": "success", "local_path": local_path, "size_bytes": size}
        except Exception as e:
            logger.error(f"Failed to download binary: {e}")
            raise
        finally:
            ssh.close()

    def execute_remote_binary(self, exe_path: str) -> dict:
        """Execute binary synchronously via SSH, poll network in background.

        Fix: Runs payload foreground (stream stdout), polls network in background job.
        This avoids stdio buffering issues with -RedirectStandardOutput.
        """
        ssh = self._get_ssh_client()
        try:
            norm_path = exe_path.replace("/", "\\")
            exe_name = norm_path.split("\\")[-1]
            exe_dir = "\\".join(norm_path.split("\\")[:-1])
            clean_name = exe_name.replace(".exe", "")

            # Script PowerShell: redirect stdout/stderr to file, poll network background
            ps_script = f'''
$ErrorActionPreference = "Continue"
Set-Location "{exe_dir}"
Get-Process -Name "{clean_name}" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue

# Background job: poll TCP connections
$pollJob = Start-Job -ScriptBlock {{
    $everConnected = $false
    $statesSeen = @{{}}
    $firstSeen = $null
    $lastSeen = $null
    $deadline = (Get-Date).AddSeconds(30)
    while ((Get-Date) -lt $deadline) {{
        try {{
            $conns = Get-NetTCPConnection -RemoteAddress {settings.KALI_HOST} -RemotePort {settings.KALI_PORT} -ErrorAction Stop
            foreach ($c in $conns) {{
                $s = $c.State.ToString()
                $statesSeen[$s] = $true
                if ($s -eq "Established") {{
                    $everConnected = $true
                    if (-not $firstSeen) {{ $firstSeen = Get-Date }}
                    $lastSeen = Get-Date
                }}
            }}
        }} catch {{
            $ns = netstat -ano | Select-String "{settings.KALI_HOST}`:{settings.KALI_PORT}\\s+ESTABLISHED"
            if ($ns) {{
                $everConnected = $true
                $statesSeen["ESTABLISHED"] = $true
                if (-not $firstSeen) {{ $firstSeen = Get-Date }}
                $lastSeen = Get-Date
            }}
        }}
        Start-Sleep -Milliseconds 500
    }}
    $durationSec = 0.0
    $firstTsStr = ""
    if ($firstSeen -and $lastSeen) {{
        $durationSec = [math]::Round(($lastSeen - $firstSeen).TotalSeconds, 2)
        $firstTsStr = $firstSeen.ToString("o")
    }}
    return [PSCustomObject]@{{
        EverConnected = $everConnected
        StatesSeen = ($statesSeen.Keys -join ",")
        DurationSec = $durationSec
        FirstTs = $firstTsStr
    }}
}}

# Chạy payload với stdout/stderr redirect ra file (xóa log cũ tránh đọc nhầm checkpoint)
$stdoutFile = "C:\\AgentWorkspace\\payload_stdout.txt"
$stderrFile = "C:\\AgentWorkspace\\payload_stderr.txt"
Remove-Item $stdoutFile, $stderrFile -Force -ErrorAction SilentlyContinue
$proc = Start-Process -FilePath "{norm_path}" `
    -RedirectStandardOutput $stdoutFile `
    -RedirectStandardError $stderrFile `
    -PassThru -WindowStyle Hidden
$proc.WaitForExit(30000) | Out-Null

$wasAlive = -not $proc.HasExited
$targetExitCode = if ($proc.HasExited) {{ $proc.ExitCode }} else {{ -1 }}
if ($wasAlive) {{ Stop-Process -Id $proc.Id -Force }}

$pollResult = Receive-Job -Job $pollJob -Wait

# Đọc stdout file và in ra với markers
$stdout = Get-Content $stdoutFile -Raw -ErrorAction SilentlyContinue
Write-Host "===STDOUT_START==="
Write-Host $stdout
Write-Host "===STDOUT_END==="

Write-Host "---SERVICE_MARKERS_START---"
Write-Host "PROCESS_ALIVE_BEFORE_KILL:$wasAlive"
Write-Host "EXIT_CODE:$targetExitCode"
Write-Host "SOCKET_CONNECTED:$($pollResult.EverConnected)"
Write-Host "STATES_SEEN:$($pollResult.StatesSeen)"
Write-Host "SOCKET_DURATION:$($pollResult.DurationSec)"
Write-Host "SOCKET_FIRST_TS:$($pollResult.FirstTs)"
'''
            # Ghi script ra file tạm trên VM
            ps_file = "C:\\AgentWorkspace\\exec_probe.ps1"
            sftp = ssh.open_sftp()
            with sftp.file(ps_file.replace("\\", "/"), "w") as f:
                f.write(ps_script)
            sftp.close()

            cmd = f'powershell -ExecutionPolicy Bypass -File "{ps_file}"'
            stdin, stdout, stderr = ssh.exec_command(cmd, timeout=60)

            exit_code = stdout.channel.recv_exit_status()
            stdout_data = stdout.read().decode('utf-8', errors='ignore')
            stderr_data = stderr.read().decode('utf-8', errors='ignore')

            # Parse stdout block from ===STDOUT_START=== ... ===STDOUT_END===
            payload_stdout = ""
            if "===STDOUT_START===" in stdout_data and "===STDOUT_END===" in stdout_data:
                start_idx = stdout_data.index("===STDOUT_START===") + len("===STDOUT_START===")
                end_idx = stdout_data.index("===STDOUT_END===")
                payload_stdout = stdout_data[start_idx:end_idx].strip()

            # Parse kết quả markers
            process_alive = "PROCESS_ALIVE_BEFORE_KILL:True" in stdout_data
            socket_connected = "SOCKET_CONNECTED:True" in stdout_data

            target_exit_code = -1
            for line in stdout_data.split('\n'):
                if line.startswith("EXIT_CODE:"):
                    try: target_exit_code = int(line.split("EXIT_CODE:")[1].strip())
                    except ValueError: pass
                    break

            states_seen = ""
            duration_sec = 0.0
            first_ts = None
            for line in stdout_data.split('\n'):
                if line.startswith("STATES_SEEN:"):
                    states_seen = line.split("STATES_SEEN:")[1].strip()
                elif line.startswith("SOCKET_DURATION:"):
                    try:
                        duration_sec = float(line.split("SOCKET_DURATION:")[1].strip())
                    except ValueError:
                        pass
                elif line.startswith("SOCKET_FIRST_TS:"):
                    first_ts = line.split("SOCKET_FIRST_TS:")[1].strip() or None

            ssh.close()

            logger.info(
                f"Executed: {exe_path} | target_exit={target_exit_code} | "
                f"alive={process_alive} | connected={socket_connected} | "
                f"duration={duration_sec}s | states={states_seen}"
            )

            return {
                "status": "success" if target_exit_code == 0 else "failed",
                "exit_code": target_exit_code,
                "stdout": payload_stdout,  # Payload stdout (not PowerShell wrapper)
                "stderr": stderr_data,
                "process_alive": process_alive,
                "socket_connected": socket_connected,
                "duration_sec": duration_sec,
                "first_ts": first_ts,
                "states_seen": states_seen,
            }
        except Exception as e:
            logger.error(f"Failed to execute: {e}")
            ssh.close()
            return {
                "status": "error",
                "exit_code": -1,
                "stdout": "",
                "stderr": str(e),
                "process_alive": False,
                "socket_connected": False,
                "states_seen": "",
            }

    def execute_powershell_command(self, command: str, timeout: int = 30) -> dict:
        """
        Execute a PowerShell command on Windows VM.

        Args:
            command: PowerShell command to execute
            timeout: Command timeout in seconds

        Returns:
            Dict with status, exit_code, stdout, stderr
        """
        ssh = self._get_ssh_client()
        try:
            ps_cmd = f'powershell -Command "{command}"'
            stdin, stdout, stderr = ssh.exec_command(ps_cmd, timeout=timeout)
            exit_code = stdout.channel.recv_exit_status()

            stdout_data = stdout.read().decode('utf-8', errors='ignore')
            stderr_data = stderr.read().decode('utf-8', errors='ignore')

            ssh.close()

            logger.info(f"Executed PowerShell command: {command[:100]}... (exit code: {exit_code})")
            if stdout_data:
                logger.debug(f"stdout: {stdout_data}")
            if stderr_data:
                logger.debug(f"stderr: {stderr_data}")

            return {
                "status": "success" if exit_code == 0 else "failed",
                "exit_code": exit_code,
                "stdout": stdout_data,
                "stderr": stderr_data
            }
        except Exception as e:
            logger.error(f"Failed to execute PowerShell command: {e}")
            ssh.close()
            return {
                "status": "error",
                "exit_code": -1,
                "stdout": "",
                "stderr": str(e)
            }
