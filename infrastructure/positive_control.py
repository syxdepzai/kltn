"""Positive control service for verifying Windows Defender status."""

import logging
from typing import Optional

from config.settings import settings

logger = logging.getLogger(__name__)


class PositiveControlService:
    """Service for positive control testing (Windows Defender check)."""

    def run(self) -> tuple[bool, Optional[str]]:
        """
        Run positive control test to verify Windows Defender is active.

        Returns:
            Tuple of (defender_active, error_message)

        Raises:
            NotImplementedError: If live mode positive control not configured
        """
        if settings.MODE == "dry-run":
            logger.info("Dry-run: simulating Windows Defender active")
            return True, None

        # Live mode: check Windows Defender status on remote Windows VM
        last_error = None
        for attempt in range(1, 4):
            ssh = None
            try:
                import paramiko
                logger.info(f"Connecting to victim VM {settings.WINDOWS_VM_HOST}:{settings.WINDOWS_VM_PORT} to verify Defender (attempt {attempt}/3)")
                ssh = paramiko.SSHClient()
                ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
                ssh.connect(
                    hostname=settings.WINDOWS_VM_HOST,
                    port=settings.WINDOWS_VM_PORT,
                    username=settings.WINDOWS_VM_USER,
                    password=settings.WINDOWS_VM_PASSWORD,
                    timeout=25,
                    look_for_keys=False,
                    allow_agent=False,
                )
                # Dùng sc.exe native cực nhanh (<10ms) thay vì powershell (không tốn tài nguyên CLR)
                stdin, stdout, stderr = ssh.exec_command(
                    'cmd.exe /c sc query WinDefend',
                    timeout=25
                )
                status = stdout.read().decode('utf-8', errors='ignore')
                ssh.close()
                ssh = None
                logger.info(f"Victim WinDefend service query result: {status.strip()[:100]}")
                if "RUNNING" in status.upper() or "STATE              : 4" in status:
                    return True, None
                else:
                    return False, f"WinDefend service is not running (status: {status.strip()[:50]})"
            except Exception as e:
                err_msg = f"{type(e).__name__}: {e}" if str(e) else type(e).__name__
                last_error = err_msg
                logger.warning(f"Positive control check attempt {attempt} failed ({err_msg}), retrying in 3s...")
                if ssh:
                    try:
                        ssh.close()
                    except Exception:
                        pass
                import time
                time.sleep(3)

        logger.error(f"Positive control check failed after 3 attempts: {last_error}")
        return False, last_error
