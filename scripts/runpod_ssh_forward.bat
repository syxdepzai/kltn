@echo off
REM ==============================================================================
REM AI-WATF SSH Port Forwarding Helper for Windows
REM Forwards Runpod port 8000 to local machine port 8000.
REM Usage: runpod_ssh_forward.bat <runpod_ip> <ssh_port>
REM Example: runpod_ssh_forward.bat 194.26.196.22 34212
REM ==============================================================================

IF "%~1"=="" (
    echo [!] Missing Runpod IP address.
    echo Usage: %~nx0 ^<runpod_ip^> ^<ssh_port^>
    echo Example: %~nx0 194.26.196.22 34212
    exit /b 1
)

IF "%~2"=="" (
    echo [!] Missing SSH Port.
    echo Usage: %~nx0 ^<runpod_ip^> ^<ssh_port^>
    exit /b 1
)

set RUNPOD_HOST=%~1
set SSH_PORT=%~2

echo ==========================================================
echo  AI-WATF SSH Tunnel: Forwarding Runpod:8000 -^> localhost:8000
echo  Target: root@%RUNPOD_HOST%:%SSH_PORT%
echo  Open Dashboard: http://localhost:5173
echo ==========================================================
ssh -N -L 8000:localhost:8000 root@%RUNPOD_HOST% -p %SSH_PORT%
