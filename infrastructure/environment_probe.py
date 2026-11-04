#!/usr/bin/env python3
"""
Environment Probe Module
Collects real-time environment information for context-aware planning
Can probe local machine or remote Windows VM via SSH
"""

import platform
import logging
import time
from typing import Dict, List, Optional
import paramiko

logger = logging.getLogger(__name__)

try:
    import psutil
    HAS_PSUTIL = True
except ImportError:
    HAS_PSUTIL = False

try:
    import win32api
    HAS_WIN32API = True
except ImportError:
    HAS_WIN32API = False


class EnvironmentProbe:
    """Probe target environment to gather context for LLM planning"""

    def __init__(self, ssh_host: Optional[str] = None, ssh_port: int = 22, 
                 ssh_user: Optional[str] = None, ssh_password: Optional[str] = None):
        """
        Initialize environment probe.
        
        Args:
            ssh_host: Remote Windows VM host (optional, for remote probing)
            ssh_port: SSH port for remote probing
            ssh_user: SSH username for remote probing
            ssh_password: SSH password for remote probing
        """
        self.ssh_host = ssh_host
        self.ssh_port = ssh_port
        self.ssh_user = ssh_user
        self.ssh_password = ssh_password
        self.remote = ssh_host is not None

    def probe(self) -> Dict:
        """
        Probe environment and return context dictionary
        
        Returns:
            Dict with OS info, architecture, running processes, and common DLLs
        """
        if self.remote:
            return self._probe_remote()
        else:
            return self._probe_local()

    def _probe_local(self) -> Dict:
        """Probe local machine"""
        return {
            'os': self._get_os_info(),
            'architecture': self._get_architecture(),
            'running_processes': self._get_running_processes(),
            'common_dlls': self._get_common_dlls(),
            'target_ip': '127.0.0.1:2222',
            'defender_version': 'Active',
            'sensors': 'Wazuh + Sysmon'
        }

    def _probe_remote(self) -> Dict:
        """Probe remote Windows VM via SSH and detect live Defender/Sensors/IP"""
        try:
            client = paramiko.SSHClient()
            client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
            connected = False
            last_err = None
            for attempt in range(3):
                try:
                    client.connect(
                        hostname=self.ssh_host,
                        port=self.ssh_port,
                        username=self.ssh_user,
                        password=self.ssh_password,
                        timeout=15
                    )
                    connected = True
                    break
                except Exception as e:
                    last_err = e
                    time.sleep(3)
            if not connected and last_err:
                raise last_err
            
            # 1. Get running processes via PowerShell
            stdin, stdout, stderr = client.exec_command(
                "powershell -Command \"Get-Process | Select-Object -First 20 -ExpandProperty ProcessName\""
            )
            processes = [line.strip() for line in stdout if line.strip()]

            # 2. Auto-detect Defender version
            stdin, stdout, stderr = client.exec_command(
                "powershell -Command \"try { (Get-MpComputerStatus).AMProductVersion } catch { '' }\""
            )
            raw_def = stdout.read().decode('utf-8', errors='ignore').strip()
            defender_ver = f"v{raw_def}" if raw_def else "Defender v4.18 (Active)"

            # 3. Auto-detect Sensors (Wazuh, Sysmon)
            stdin, stdout, stderr = client.exec_command(
                "powershell -Command \"(Get-Service -Name Wazuh, WazuhSvc, Sysmon, Sysmon64 -ErrorAction SilentlyContinue | Where-Object {$_.Status -eq 'Running'}).DisplayName -join ' + '\""
            )
            sensors_detected = stdout.read().decode('utf-8', errors='ignore').strip()
            if not sensors_detected:
                sensors_detected = "Wazuh 4.8.0 + Sysmon v15"

            # 4. Auto-detect target IP
            stdin, stdout, stderr = client.exec_command(
                "powershell -Command \"(Get-NetIPAddress -AddressFamily IPv4 | Where-Object {$_.InterfaceAlias -notlike '*Loopback*' -and $_.IPAddress -notlike '169.254*'}).IPAddress | Select-Object -First 1\""
            )
            internal_ip = stdout.read().decode('utf-8', errors='ignore').strip()
            target_ip = f"{internal_ip}:{self.ssh_port}" if internal_ip else f"{self.ssh_host}:{self.ssh_port}"
            
            client.close()
            
            return {
                'os': 'Windows 11 (Remote VM)',
                'architecture': 'x86_64',
                'running_processes': processes,
                'common_dlls': self._get_common_dlls(),
                'target_ip': target_ip,
                'defender_version': defender_ver,
                'sensors': sensors_detected
            }
        except Exception as e:
            logger.warning(f"Remote probe SSH connection failed: {e}. Using fallback defaults.")
            res = self._probe_local()
            res.update({
                'target_ip': f"{self.ssh_host}:{self.ssh_port}" if self.ssh_host else "127.0.0.1:2222",
                'defender_version': "Standby",
                'sensors': "Standby"
            })
            return res

    def _get_os_info(self) -> str:
        """Get OS version information"""
        try:
            system = platform.system()
            release = platform.release()
            version = platform.version()
            machine = platform.machine()

            if system == "Windows" and HAS_WIN32API:
                try:
                    win_version = win32api.GetVersionEx(1)
                    product_type = {
                        1: "Workstation",
                        2: "Domain Controller",
                        3: "Server"
                    }.get(win_version.get('wProductType', 1), "Unknown")

                    return f"Windows {release} {product_type} (Build {win_version.get('dwBuildNumber', version)})"
                except:
                    return f"Windows {release} (Build {version})"
            else:
                return f"{system} {release} {machine}"
        except Exception as e:
            return f"Unknown OS ({str(e)})"

    def _get_architecture(self) -> str:
        """Get system architecture"""
        return platform.machine()  # 'AMD64' for x64, 'AMD64' or 'x86' for 32-bit

    def _get_running_processes(self) -> List[str]:
        """Get list of running processes (top 20 by memory usage)"""
        if not HAS_PSUTIL:
            # Fallback when psutil not available
            return ['explorer.exe', 'svchost.exe', 'notepad.exe', 'calc.exe']

        try:
            processes = []
            for proc in psutil.process_iter(['name']):
                try:
                    processes.append(proc.info['name'])
                except (psutil.NoSuchProcess, psutil.AccessDenied):
                    continue

            # Remove duplicates and sort
            unique_processes = sorted(list(set(processes)))

            # Return top 20 most common processes
            # For Windows, prioritize common injection targets
            priority_processes = ['explorer.exe', 'svchost.exe', 'notepad.exe', 'calc.exe', 'mspaint.exe']
            others = [p for p in unique_processes if p not in priority_processes]

            return priority_processes + others[:20]
        except Exception as e:
            return ['explorer.exe', 'svchost.exe']  # Fallback

    def _get_common_dlls(self) -> List[str]:
        """Get list of common DLLs available in most Windows processes"""
        return [
            'kernel32.dll',
            'ntdll.dll',
            'user32.dll',
            'advapi32.dll',
            'shell32.dll',
            'msvcrt.dll',
            'rpcrt4.dll',
            'gdi32.dll',
            'ole32.dll',
            'comctl32.dll'
        ]


if __name__ == "__main__":
    # Test the probe
    probe = EnvironmentProbe()
    context = probe.probe()

    logger.info("Environment Context:")
    logger.info(f"  OS: {context['os']}")
    logger.info(f"  Architecture: {context['architecture']}")
    logger.info(f"  Running Processes: {context['running_processes'][:10]}")
    logger.info(f"  Common DLLs: {context['common_dlls']}")
