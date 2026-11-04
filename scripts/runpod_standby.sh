#!/usr/bin/env bash
# ==============================================================================
# AI-WATF Standby Daemon for Runpod
# Keeps FastAPI / WebSocket Server running on port 8000 24/7.
# When connected via SSH port forwarding:
#   ssh -L 8000:localhost:8000 root@<runpod-ip> -p <ssh-port>
# The Web Dashboard connects immediately to ws://localhost:8000/ws/live
# and can trigger campaigns with the START CAMPAIGN button.
# ==============================================================================

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
cd "$PROJECT_ROOT"

echo "=========================================================="
echo " Starting AI-WATF Standby Daemon on Runpod"
echo " Working directory: $PROJECT_ROOT"
echo " Host: 0.0.0.0 | Port: 8000"
echo "=========================================================="

# Activate virtual environment if present
if [ -d ".venv" ]; then
    source .venv/bin/activate
elif [ -d "venv" ]; then
    source venv/bin/activate
fi

# Launch standalone uvicorn server
exec python -m uvicorn api_server:app --host 0.0.0.0 --port 8000 --log-level info
