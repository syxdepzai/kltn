"""
FastAPI Server with WebSockets for AI-WATF Frontend Dashboard.
Runs in a dedicated background daemon thread to ensure zero blocking
from synchronous Paramiko SSH, MSF RPC, or VMware snapshot reverts.
"""

import asyncio
import base64
import json
import logging
import mimetypes
import os
import re
import sqlite3
import sys
import threading
import time
import hashlib
from pathlib import Path, PurePosixPath
from typing import List, Dict, Any, Optional

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel
from fastapi.middleware.cors import CORSMiddleware

logger = logging.getLogger("api_server")
logging.basicConfig(level=logging.INFO)

app = FastAPI(title="AI-WATF Dashboard API", version="1.0.0")

# Enable CORS for Vite frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ConnectionManager:
    """Thread-safe WebSocket Connection Manager."""

    def __init__(self):
        self.active_connections: List[WebSocket] = []
        self.loop: Optional[asyncio.AbstractEventLoop] = None

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)
        self.loop = asyncio.get_running_loop()
        logger.info(f"WebSocket client connected. Total clients: {len(self.active_connections)}")

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)
            logger.info(f"WebSocket client disconnected. Total clients: {len(self.active_connections)}")

    def broadcast(self, message: Dict[str, Any]):
        """Thread-safe broadcast JSON message to all connected clients."""
        if not self.active_connections or not self.loop:
            return

        payload = json.dumps(message)

        async def _send_all():
            dead = []
            for ws in list(self.active_connections):
                try:
                    await ws.send_text(payload)
                except Exception:
                    dead.append(ws)
            for d in dead:
                self.disconnect(d)

        try:
            if self.loop.is_running():
                asyncio.run_coroutine_threadsafe(_send_all(), self.loop)
        except Exception as e:
            logger.debug(f"Broadcast threadsafe error: {e}")


manager = ConnectionManager()

STEP_NAMES = ["Pre-flight", "Goal", "Planning", "Build", "Deploy", "Execute", "Telemetry", "Evaluate"]

# In-memory state storage (Thread-safe single source of truth)
state_store = {
    "campaign": {
        "mode": "live",
        "current_iteration": 0,
        "max_iterations": 20,
        "target_score": 80.0,
        "best_score": 0.0,
        "is_running": False,
        "started_at": None,
    },
    "steps": [
        {"step_index": i, "name": name, "status": "PENDING", "duration_ms": None, "error": None}
        for i, name in enumerate(STEP_NAMES)
    ],
    "current_scorecard": None,
    "score_history": [],
    "recent_events": [],
    "reasoning_entries": [],
    "env_info": {
        "target_ip": "127.0.0.1:2222",
        "defender_version": "Standby",
        "sensors": "Standby",
    },
    "system_health": None,
}

# Monotonic start timestamps per running step_index (kept out of state_store JSON persistence)
_step_started_at: Dict[int, float] = {}


def _get_steps_for_sync() -> List[Dict[str, Any]]:
    """Return step copies annotated with clock-skew-free elapsed_ms for RUNNING steps."""
    now_mono = time.monotonic()
    synced: List[Dict[str, Any]] = []
    for s in state_store["steps"]:
        item = dict(s)
        idx = item.get("step_index")
        if item.get("status") == "RUNNING" and idx in _step_started_at:
            item["elapsed_ms"] = max(0, int((now_mono - _step_started_at[idx]) * 1000))
        synced.append(item)
    return synced

SESSION_FILE = Path(__file__).parent / "artifacts" / "campaign_session.json"
SESSIONS_DIR = Path(__file__).parent / "artifacts" / "history"
SESSIONS_DIR.mkdir(parents=True, exist_ok=True)
BUILT_ARTIFACTS_DIR = (Path(__file__).parent / "artifacts" / "built").resolve()
BUILT_ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)

_REPO_PARENT_FIGURES = (Path(__file__).resolve().parent.parent / "figures")
if not _REPO_PARENT_FIGURES.exists():
    _downloads_figures = Path.home() / "Downloads" / "figures"
    if _downloads_figures.exists():
        _REPO_PARENT_FIGURES = _downloads_figures
FIGURES_DIR = Path(os.environ.get("AIWATF_FIGURES_DIR", str(_REPO_PARENT_FIGURES))).resolve()
_FIGURE_FILENAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,120}\.png$")
_PNG_MAGIC = b"\x89PNG\r\n\x1a\n"
_MAX_FIGURE_BYTES = 25 * 1024 * 1024

current_session_id: Optional[str] = None

def generate_session_id(params: Optional[Any] = None) -> str:
    """Generate standardized session ID reflecting timestamp and custom parameters."""
    from datetime import datetime
    now_str = datetime.now().strftime("%Y%m%d_%H%M%S")
    if params:
        mode = getattr(params, "mode", "live")
        env = getattr(params, "env_type", "xdr")
        def_mode = getattr(params, "defender_mode", "active")
        scope = getattr(params, "monitoring_scope", "all")
        algo = getattr(params, "algorithm", "ucb_llm")
    else:
        camp = state_store.get("campaign", {})
        mode = camp.get("mode", "live")
        env = camp.get("env_type", "xdr")
        def_mode = camp.get("defender_mode", "active")
        scope = camp.get("monitoring_scope", "all")
        algo = camp.get("algorithm", "ucb_llm")
    return f"session_{now_str}_{mode}_{env}_{def_mode}_{scope}_{algo}"

def save_session_to_disk():
    """Auto-persist campaign state to disk (both active session file and fallback campaign_session.json)."""
    global current_session_id
    try:
        SESSIONS_DIR.mkdir(parents=True, exist_ok=True)
        if not state_store["campaign"].get("session_id"):
            if not current_session_id:
                current_session_id = generate_session_id()
            state_store["campaign"]["session_id"] = current_session_id
        else:
            current_session_id = state_store["campaign"]["session_id"]

        # 1. Save timestamped session file
        session_file = SESSIONS_DIR / f"{current_session_id}.json"
        with open(session_file, "w", encoding="utf-8") as f:
            json.dump(state_store, f, indent=2, default=str)

        # 2. Save active session pointer / legacy file
        with open(SESSION_FILE, "w", encoding="utf-8") as f:
            json.dump(state_store, f, indent=2, default=str)
    except Exception as e:
        logger.debug(f"Could not persist session to disk: {e}")

def load_session_from_disk():
    """Restore campaign state from disk on startup and auto-migrate legacy sessions."""
    global state_store, current_session_id
    SESSIONS_DIR.mkdir(parents=True, exist_ok=True)

    session_files = sorted(
        SESSIONS_DIR.glob("*.json"),
        key=lambda x: (int(x.stat().st_mtime) // 10, x.name),
        reverse=True,
    )
    target_file = session_files[0] if session_files else (SESSION_FILE if SESSION_FILE.exists() else None)

    if target_file and target_file.exists():
        try:
            with open(target_file, "r", encoding="utf-8") as f:
                loaded = json.load(f)
                if isinstance(loaded, dict) and "campaign" in loaded:
                    for k, v in loaded.items():
                        if k in state_store:
                            state_store[k] = v
                    if isinstance(state_store.get("campaign"), dict):
                        state_store["campaign"]["is_running"] = False
                        current_session_id = state_store["campaign"].get("session_id") or target_file.stem
                        state_store["campaign"]["session_id"] = current_session_id
                    logger.info(f"Restored campaign session from {target_file.name} (Iteration {state_store['campaign'].get('current_iteration')})")
        except Exception as e:
            logger.warning(f"Could not load previous session: {e}")

load_session_from_disk()


@app.get("/api/health")
@app.get("/api/api/health")
@app.get("/health")
async def health_check():
    return {"status": "ok", "active_clients": len(manager.active_connections)}


@app.get("/api/health/system")
@app.get("/api/api/health/system")
@app.get("/system_health")
async def get_system_health(mode: Optional[str] = None):
    """Run comprehensive system health check across all 7 infrastructure components."""
    from infrastructure.system_health import SystemHealthChecker
    checker = SystemHealthChecker()
    active_mode = mode or state_store["campaign"].get("mode", "live")
    report = await checker.check_all(mode=active_mode)
    state_store["system_health"] = report
    manager.broadcast({
        "type": "system_health",
        "data": report
    })
    return report


@app.post("/api/health/system/probe")
@app.post("/api/api/health/system/probe")
async def trigger_system_probe():
    """Trigger an active live diagnostic probe across all components."""
    from infrastructure.system_health import SystemHealthChecker
    checker = SystemHealthChecker()
    mode = state_store["campaign"].get("mode", "live")
    report = await checker.check_all(mode=mode)
    state_store["system_health"] = report
    manager.broadcast({
        "type": "system_health",
        "data": report
    })
    return report


@app.get("/api/campaign/status")
@app.get("/api/api/campaign/status")
@app.get("/campaign/status")
async def get_campaign_status():
    return state_store["campaign"]


@app.get("/api/tactics")
@app.get("/api/api/tactics")
@app.get("/tactics")
async def get_tactics():
    tactics_file = Path(__file__).parent / "tactics" / "tactics.json"
    if tactics_file.exists():
        with open(tactics_file, "r", encoding="utf-8") as f:
            return json.load(f)
    return {"tactics": []}


@app.get("/api/iterations")
@app.get("/api/api/iterations")
@app.get("/iterations")
async def get_iterations():
    return state_store["score_history"]


class CampaignStartRequest(BaseModel):
    mode: str = "live"
    env_type: str = "xdr"
    target_score: float = 80.0
    max_iterations: int = 10
    min_iterations: int = 1
    defender_mode: str = "active"
    monitoring_scope: str = "all"
    algorithm: str = "ucb_llm"


_active_campaign_thread: Optional[threading.Thread] = None
_active_workflow: Optional[Any] = None


@app.get("/api/sessions")
@app.get("/api/api/sessions")
@app.get("/sessions")
async def list_sessions():
    """List all historical sessions with metadata summaries for the history modal."""
    results = []
    if SESSIONS_DIR.exists():
        for f in SESSIONS_DIR.glob("*.json"):
            try:
                with open(f, "r", encoding="utf-8") as fp:
                    data = json.load(fp)
                camp = data.get("campaign", {})
                sess_id = camp.get("session_id") or f.stem
                started_at = camp.get("started_at")
                created_at_human = "N/A"
                mtime = f.stat().st_mtime
                from datetime import datetime
                if started_at:
                    try:
                        epoch_s = started_at / 1000 if started_at > 1e11 else started_at
                        created_at_human = datetime.fromtimestamp(epoch_s).strftime("%Y-%m-%d %H:%M:%S")
                    except Exception:
                        created_at_human = datetime.fromtimestamp(mtime).strftime("%Y-%m-%d %H:%M:%S")
                else:
                    created_at_human = datetime.fromtimestamp(mtime).strftime("%Y-%m-%d %H:%M:%S")

                score_history = data.get("score_history", [])
                best_score = camp.get("best_score", 0.0)
                target_score = camp.get("target_score", 80.0)
                total_iters = len(score_history)

                # Determine completion status
                if camp.get("is_running"):
                    status = "RUNNING"
                elif best_score >= target_score:
                    status = "COMPLETED"
                elif total_iters > 0:
                    status = "STOPPED"
                else:
                    status = "INITIALIZED"

                iter_summaries = []
                for rec in score_history:
                    iter_summaries.append({
                        "iteration": rec.get("iteration"),
                        "score": rec.get("scorecard", {}).get("total_weighted_score", 0.0),
                        "selected_tactic": rec.get("selected_tactic", ""),
                        "classification_status": rec.get("classification_status", ""),
                        "timestamp": rec.get("timestamp", ""),
                        "slot_configuration": rec.get("slot_configuration"),
                    })

                results.append({
                    "session_id": sess_id,
                    "filename": f.name,
                    "timestamp": mtime,
                    "created_at_human": created_at_human,
                    "mode": camp.get("mode", "live"),
                    "env_type": camp.get("env_type", "xdr"),
                    "defender_mode": camp.get("defender_mode", "active"),
                    "monitoring_scope": camp.get("monitoring_scope", "all"),
                    "algorithm": camp.get("algorithm", "ucb_llm"),
                    "snapshot_name": camp.get("snapshot_name", "Clean_Baseline"),
                    "target_score": target_score,
                    "best_score": best_score,
                    "total_iterations": total_iters,
                    "current_iteration": camp.get("current_iteration", total_iters),
                    "status": status,
                    "iterations_summary": iter_summaries,
                })
            except Exception as e:
                logger.warning(f"Error reading session file {f}: {e}")
    results.sort(key=lambda x: (int(x["timestamp"]) // 10, x["session_id"]), reverse=True)
    return {"sessions": results}


@app.get("/api/sessions/{session_id}")
@app.get("/api/api/sessions/{session_id}")
@app.get("/sessions/{session_id}")
async def get_session_detail(session_id: str):
    """Retrieve full historical session data for inspecting past dashboard iterations."""
    clean_id = session_id.replace(".json", "")
    target_file = SESSIONS_DIR / f"{clean_id}.json"
    if not target_file.is_file():
        # Check active state_store
        if state_store.get("campaign", {}).get("session_id") == clean_id:
            return state_store
        return {"error": f"Session {clean_id} not found", "status_code": 404}
    try:
        with open(target_file, "r", encoding="utf-8") as fp:
            return json.load(fp)
    except Exception as e:
        return {"error": str(e), "status_code": 500}


@app.delete("/api/sessions/{session_id}")
@app.delete("/api/api/sessions/{session_id}")
@app.delete("/sessions/{session_id}")
async def delete_session(session_id: str):
    """Delete a historical session file."""
    clean_id = session_id.replace(".json", "")
    target_file = SESSIONS_DIR / f"{clean_id}.json"
    if target_file.is_file():
        try:
            target_file.unlink()
            return {"status": "ok", "message": f"Session {clean_id} deleted successfully"}
        except Exception as e:
            return {"error": str(e)}
    return {"error": "Session not found", "status_code": 404}


@app.get("/api/env_info")
@app.get("/api/api/env_info")
@app.get("/env_info")
async def get_env_info():
    """Get detected environment telemetry (Target IP, Defender version, Sensors)."""
    return state_store.get("env_info", {})


class FigureSaveRequest(BaseModel):
    filename: str
    data_url: str


@app.get("/api/figures/status")
@app.get("/api/api/figures/status")
async def get_figures_status():
    """Report target LaTeX figures directory availability."""
    return {
        "status": "ok",
        "figures_dir": str(FIGURES_DIR),
        "exists": FIGURES_DIR.is_dir(),
    }


@app.post("/api/figures/save")
@app.post("/api/api/figures/save")
async def save_figure_png(payload: FigureSaveRequest):
    """Overwrite or create a PNG screenshot inside the configured LaTeX figures directory."""
    clean_name = (payload.filename or "").strip()
    if not _FIGURE_FILENAME_RE.match(clean_name) or ".." in clean_name:
        raise HTTPException(status_code=400, detail="Invalid PNG filename")

    target_path = (FIGURES_DIR / clean_name).resolve()
    if not target_path.is_relative_to(FIGURES_DIR) or target_path.parent != FIGURES_DIR:
        raise HTTPException(status_code=400, detail="Target path outside figures directory")

    encoded = (payload.data_url or "").strip()
    if "," in encoded and encoded.startswith("data:"):
        encoded = encoded.split(",", 1)[1]

    try:
        raw_bytes = base64.b64decode(encoded, validate=True)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid base64 image payload")

    if len(raw_bytes) > _MAX_FIGURE_BYTES or not raw_bytes.startswith(_PNG_MAGIC):
        raise HTTPException(status_code=400, detail="Payload is not a valid PNG under 25MB")

    FIGURES_DIR.mkdir(parents=True, exist_ok=True)
    target_path.write_bytes(raw_bytes)
    logger.info(f"Saved LaTeX figure: {target_path} ({len(raw_bytes)} bytes)")
    return {
        "status": "ok",
        "filename": clean_name,
        "path": str(target_path),
        "bytes": len(raw_bytes),
    }


_SHELL_UNSAFE_CHARS = set("'\"`$;|&<>()\r\n\t\0")
_TEXT_ARTIFACT_EXTENSIONS = {
    ".cpp", ".c", ".h", ".hpp", ".rc", ".log", ".txt", ".json", ".bat", ".sh", ".md", ".ps1", ".py"
}


def _get_host_artifact_settings() -> Dict[str, Any]:
    """Return Host SSH and built-artifact directory configuration."""
    from config.settings import settings
    return {
        "host_ip": getattr(settings, "HOST_IP", "127.0.0.1"),
        "host_port": int(getattr(settings, "HOST_SSH_PORT", 2223)),
        "host_user": getattr(settings, "HOST_USER", "runpod"),
        "host_password": getattr(settings, "HOST_PASSWORD", ""),
        "host_artifact_dir": getattr(settings, "HOST_ARTIFACT_DIR", r"D:\Downloads\kltn\artifacts\built"),
    }


def _sanitize_artifact_rel_path(raw: str) -> Optional[str]:
    """Validate and normalize a relative path inside the built artifacts directory."""
    cleaned = (raw or "").strip().replace("\\", "/").lstrip("/")
    if not cleaned or ":" in cleaned or ".." in cleaned:
        return None
    if any(ord(ch) < 32 or ch in _SHELL_UNSAFE_CHARS for ch in cleaned):
        return None
    if cleaned.startswith("built/"):
        cleaned = cleaned[len("built/"):]
    parts = PurePosixPath(cleaned).parts
    if not parts or any(part in ("", ".", "..", "/") for part in parts):
        return None
    return "/".join(parts)


def _format_size_human(size_bytes: int) -> str:
    """Format file size in KB/MB."""
    size_kb = size_bytes / 1024
    return f"{size_kb:.1f} KB" if size_kb < 1024 else f"{size_kb / 1024:.2f} MB"


def _encode_ps_command(script: str) -> str:
    """Encode a PowerShell script as UTF-16LE Base64 for -EncodedCommand."""
    return base64.b64encode(script.encode("utf-16-le")).decode("ascii")


def _list_local_built_artifacts() -> List[Dict[str, Any]]:
    """List artifacts located inside local BUILT_ARTIFACTS_DIR and artifacts root."""
    from datetime import datetime

    BUILT_ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    results: List[Dict[str, Any]] = []
    seen_files = set()

    candidate_dirs = [BUILT_ARTIFACTS_DIR, Path(__file__).parent / "artifacts"]
    for base_dir in candidate_dirs:
        if not base_dir.is_dir():
            continue
        for f in base_dir.glob("**/*"):
            if not f.is_file() or f.name.startswith("."):
                continue
            # Skip session/history files, databases, and logs
            if f.name.endswith((".db", ".db-journal")) or "sessions" in f.parts or "history" in f.parts:
                continue
            if f.name in ("campaign_session.json", "package.json"):
                continue

            canonical_path = str(f.resolve()).lower()
            if canonical_path in seen_files:
                continue
            seen_files.add(canonical_path)
            stat = f.stat()
            try:
                rel_path = f.relative_to(BUILT_ARTIFACTS_DIR).as_posix()
            except ValueError:
                rel_path = f.relative_to(Path(__file__).parent / "artifacts").as_posix()

            hasher = hashlib.sha256()
            try:
                with open(f, "rb") as fp:
                    while chunk := fp.read(65536):
                        hasher.update(chunk)
                sha256 = hasher.hexdigest()
            except Exception:
                sha256 = "N/A"

            time_str = datetime.fromtimestamp(stat.st_mtime).strftime("%Y-%m-%d %H:%M:%S")
            results.append({
                "name": f.name,
                "path": rel_path,
                "relative_path": rel_path,
                "size_bytes": stat.st_size,
                "size_human": _format_size_human(stat.st_size),
                "modified_at": stat.st_mtime,
                "modified_time_str": time_str,
                "sha256": sha256,
                "extension": f.suffix.lower(),
            })

    results.sort(key=lambda x: x["modified_at"], reverse=True)
    return results


def _run_host_ps_encoded(cfg: Dict[str, Any], script: str, timeout: int = 20) -> tuple[int, str, str]:
    """Run an encoded PowerShell script on the Windows Host via SSH."""
    import paramiko

    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    try:
        client.connect(
            hostname=cfg["host_ip"],
            port=cfg["host_port"],
            username=cfg["host_user"],
            password=cfg["host_password"],
            timeout=10,
        )
        encoded = _encode_ps_command(script)
        cmd = f"powershell.exe -NoProfile -NonInteractive -EncodedCommand {encoded}"
        _, stdout, stderr = client.exec_command(cmd, timeout=timeout)
        exit_code = stdout.channel.recv_exit_status()
        out = stdout.read().decode("utf-8", errors="replace").strip()
        err = stderr.read().decode("utf-8", errors="replace").strip()
        return exit_code, out, err
    finally:
        client.close()


def _list_host_artifacts_via_ssh(cfg: Dict[str, Any]) -> List[Dict[str, Any]]:
    """List built artifacts directly from Windows Host HOST_ARTIFACT_DIR via SSH."""
    ps_base = cfg["host_artifact_dir"].replace("'", "''")
    script = f"""
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$baseRaw = '{ps_base}'
if (-not (Test-Path -LiteralPath $baseRaw -PathType Container)) {{
    Write-Output '[]'
    exit 0
}}
$baseDir = (Get-Item -LiteralPath $baseRaw).FullName.TrimEnd('\\')
$prefixLen = $baseDir.Length + 1
$epoch = [datetime]'1970-01-01T00:00:00Z'
$items = @(
    Get-ChildItem -LiteralPath $baseDir -Recurse -File | Where-Object {{ -not $_.Name.StartsWith('.') }} | ForEach-Object {{
        $hash = 'N/A'
        try {{
            $hash = (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
        }} catch {{}}
        $rel = $_.FullName.Substring($prefixLen).Replace('\\', '/')
        $mtime = [Math]::Round(($_.LastWriteTimeUtc - $epoch).TotalSeconds, 3)
        [PSCustomObject]@{{
            name = $_.Name
            relative_path = $rel
            size_bytes = [int64]$_.Length
            modified_at = $mtime
            modified_time_str = $_.LastWriteTime.ToString('yyyy-MM-dd HH:mm:ss')
            sha256 = $hash
            extension = $_.Extension.ToLowerInvariant()
        }}
    }}
)
ConvertTo-Json -InputObject $items -Compress -Depth 3
"""
    exit_code, out, err = _run_host_ps_encoded(cfg, script, timeout=25)
    if exit_code != 0:
        raise RuntimeError(f"SSH list artifacts failed (exit {exit_code}): {err or out}")

    parsed = json.loads(out) if out else []
    if isinstance(parsed, dict):
        parsed = [parsed]

    results: List[Dict[str, Any]] = []
    for item in parsed:
        size_bytes = int(item.get("size_bytes") or 0)
        rel_path = str(item.get("relative_path") or "")
        results.append({
            "name": str(item.get("name") or ""),
            "path": rel_path,
            "relative_path": rel_path,
            "size_bytes": size_bytes,
            "size_human": _format_size_human(size_bytes),
            "modified_at": float(item.get("modified_at") or 0.0),
            "modified_time_str": str(item.get("modified_time_str") or ""),
            "sha256": str(item.get("sha256") or "N/A"),
            "extension": str(item.get("extension") or "").lower(),
        })

    results.sort(key=lambda x: x["modified_at"], reverse=True)
    return results


def _read_host_artifact_bytes_via_ssh(cfg: Dict[str, Any], rel_path: str) -> Optional[bytes]:
    """Read raw artifact bytes from Windows Host HOST_ARTIFACT_DIR via SSH."""
    ps_base = cfg["host_artifact_dir"].replace("'", "''")
    ps_rel = rel_path.replace("/", "\\").replace("'", "''")
    script = f"""
$ErrorActionPreference = 'Stop'
$baseRaw = '{ps_base}'
$relWin = '{ps_rel}'
if (-not (Test-Path -LiteralPath $baseRaw -PathType Container)) {{ exit 3 }}
$baseDir = (Get-Item -LiteralPath $baseRaw).FullName.TrimEnd('\\')
$candidate = [System.IO.Path]::GetFullPath([System.IO.Path]::Combine($baseDir, $relWin))
if (-not $candidate.StartsWith($baseDir + '\\', [System.StringComparison]::OrdinalIgnoreCase)) {{ exit 2 }}
if (-not (Test-Path -LiteralPath $candidate -PathType Leaf)) {{ exit 3 }}
$info = Get-Item -LiteralPath $candidate
if ($info.Length -gt 52428800) {{ exit 4 }}
[Convert]::ToBase64String([System.IO.File]::ReadAllBytes($candidate))
"""
    exit_code, out, err = _run_host_ps_encoded(cfg, script, timeout=30)
    if exit_code in (2, 3):
        return None
    if exit_code == 4:
        raise HTTPException(status_code=413, detail="Artifact exceeds 50 MB download limit")
    if exit_code != 0:
        raise RuntimeError(f"SSH artifact read failed (exit {exit_code}): {err or out}")
    return base64.b64decode(out) if out else b""


async def _load_artifact_bytes(rel: str) -> Optional[bytes]:
    """Load artifact bytes from local BUILT_ARTIFACTS_DIR, artifacts root, Windows Host SSH, or Windows VM SFTP."""
    target_file = (BUILT_ARTIFACTS_DIR / rel).resolve()
    if target_file.is_relative_to(BUILT_ARTIFACTS_DIR) and target_file.is_file():
        return target_file.read_bytes()

    base_target = (Path(__file__).parent / "artifacts" / rel).resolve()
    if base_target.is_file():
        return base_target.read_bytes()

    if sys.platform != "win32":
        cfg = _get_host_artifact_settings()
        try:
            data = await asyncio.to_thread(_read_host_artifact_bytes_via_ssh, cfg, rel)
            if data:
                return data
        except Exception:
            pass

    # Fallback trực tiếp từ máy ảo Windows VM qua SFTP nếu là tệp thực thi .exe hoặc .cpp
    try:
        from infrastructure.deployment_service import DeploymentService
        deploy = DeploymentService()
        import tempfile
        filename = PurePosixPath(rel).name
        remote_vm_dir = "bin" if filename.endswith(".exe") else "src"
        remote_path = f"C:/AgentWorkspace/{remote_vm_dir}/{filename}"
        with tempfile.NamedTemporaryFile(delete=False) as tmp:
            tmp_path = tmp.name
        try:
            deploy.download_artifact(remote_path, tmp_path)
            data = Path(tmp_path).read_bytes()
            Path(tmp_path).unlink(missing_ok=True)
            return data
        except Exception:
            Path(tmp_path).unlink(missing_ok=True)
    except Exception:
        pass

    return None


@app.get("/api/artifacts")
@app.get("/api/artifacts/list")
@app.get("/api/api/artifacts")
@app.get("/api/api/artifacts/list")
@app.get("/artifacts")
async def list_artifacts():
    """List generated build artifacts from Host built directory (or local artifacts/built)."""
    if sys.platform == "win32":
        results = _list_local_built_artifacts()
        return {
            "artifacts": results,
            "artifacts_dir": str(BUILT_ARTIFACTS_DIR),
            "source": "local",
        }

    cfg = _get_host_artifact_settings()
    try:
        results = await asyncio.to_thread(_list_host_artifacts_via_ssh, cfg)
        return {
            "artifacts": results,
            "artifacts_dir": cfg["host_artifact_dir"],
            "source": "host_ssh",
        }
    except Exception as e:
        logger.warning(f"Host SSH artifact listing failed, falling back to local built dir: {e}")
        results = _list_local_built_artifacts()
        return {
            "artifacts": results,
            "artifacts_dir": str(BUILT_ARTIFACTS_DIR),
            "source": "local_fallback",
        }


@app.get("/api/artifacts/download")
@app.get("/api/api/artifacts/download")
async def download_artifact(file: Optional[str] = None, path: Optional[str] = None):
    """Download an artifact file from built artifacts directory."""
    rel = _sanitize_artifact_rel_path(path or file or "")
    if not rel:
        raise HTTPException(status_code=404, detail="File not found")

    target_file = (BUILT_ARTIFACTS_DIR / rel).resolve()
    if target_file.is_relative_to(BUILT_ARTIFACTS_DIR) and target_file.is_file():
        return FileResponse(target_file, filename=target_file.name)

    base_file = (Path(__file__).parent / "artifacts" / rel).resolve()
    if base_file.is_file():
        return FileResponse(base_file, filename=base_file.name)

    # Thử tải thông qua _load_artifact_bytes (bao gồm Host SSH và máy ảo Windows VM)
    data = await _load_artifact_bytes(rel)
    if data is not None:
        filename = PurePosixPath(rel).name
        media_type = mimetypes.guess_type(filename)[0] or "application/octet-stream"
        return Response(
            content=data,
            media_type=media_type,
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )

    raise HTTPException(status_code=404, detail="File not found")


@app.get("/api/artifacts/content")
@app.get("/api/api/artifacts/content")
async def get_artifact_content(
    file_path: Optional[str] = None,
    path: Optional[str] = None,
    file: Optional[str] = None,
):
    """Retrieve text content of an artifact (e.g. C++ source, build log, json)."""
    rel = _sanitize_artifact_rel_path(path or file_path or file or "")
    if not rel:
        return {"error": "Invalid file path"}

    try:
        raw_bytes = await _load_artifact_bytes(rel)
    except HTTPException as exc:
        return {"error": exc.detail}
    except Exception as e:
        return {"error": str(e)}

    if raw_bytes is None:
        return {"error": "Invalid file path"}

    ext = PurePosixPath(rel).suffix.lower()
    if ext in _TEXT_ARTIFACT_EXTENSIONS:
        return {
            "type": "text",
            "content": raw_bytes[:50000].decode("utf-8", errors="replace"),
        }
    return {"type": "binary", "size": len(raw_bytes)}


@app.post("/api/campaign/start")
@app.post("/api/api/campaign/start")
@app.post("/campaign/start")
async def start_campaign_endpoint(req: Optional[CampaignStartRequest] = None):
    """Start or trigger an AI-WATF campaign in an isolated worker thread."""
    global _active_campaign_thread, _active_workflow
    if _active_campaign_thread and _active_campaign_thread.is_alive():
        if _active_workflow and getattr(_active_workflow, "abort_requested", False):
            _active_campaign_thread.join(timeout=1.5)
        if _active_campaign_thread.is_alive():
            return {"status": "error", "message": "Campaign is already running"}

    global current_session_id
    params = req or CampaignStartRequest()
    emit_step_reset()

    # Generate new standardized session ID for this campaign run
    new_sess_id = generate_session_id(params)
    current_session_id = new_sess_id

    state_store["campaign"]["session_id"] = new_sess_id
    state_store["campaign"]["is_running"] = True
    state_store["campaign"]["mode"] = params.mode
    state_store["campaign"]["current_iteration"] = 1
    state_store["campaign"]["max_iterations"] = params.max_iterations
    state_store["campaign"]["min_iterations"] = params.min_iterations
    state_store["campaign"]["target_score"] = params.target_score
    state_store["campaign"]["defender_mode"] = params.defender_mode
    state_store["campaign"]["monitoring_scope"] = params.monitoring_scope
    state_store["campaign"]["algorithm"] = params.algorithm
    state_store["campaign"]["started_at"] = time.time() * 1000
    state_store["campaign"]["best_score"] = 0.0

    # Clear active live history for the new session (previous session was safely flushed to disk)
    state_store["score_history"] = []
    state_store["reasoning_entries"] = []
    state_store["recent_events"] = []
    state_store["current_scorecard"] = None
    state_store["score_progression"] = []
    state_store["iterations_history"] = []

    # Reset persistent tactic stats DB so new campaign evaluates candidate tactics cleanly based on LLM scores
    try:
        from knowledge_layer.tactic_stats_db import TacticStatsDB
        from config.settings import settings
        TacticStatsDB("tactic_stats.db").clear_all()
        exp_db_path = getattr(settings, "EXPERIMENT_DB_PATH", "./experiments.db")
        if exp_db_path:
            TacticStatsDB(exp_db_path).clear_all()
        logger.info("Successfully reset tactic stats DBs for clean campaign start.")
    except Exception as db_err:
        logger.debug(f"Could not clear tactic_stats_db on new campaign: {db_err}")

    # Resolve snapshot name dynamically based on experimental configuration
    if params.defender_mode in ("unguarded", "positive_control"):
        resolved_snapshot = "Ground_Truth"
    elif params.monitoring_scope == "static_only":
        resolved_snapshot = "Static_Baseline"
    else:
        resolved_snapshot = "Clean_Baseline"
    state_store["campaign"]["snapshot_name"] = resolved_snapshot

    save_session_to_disk()
    manager.broadcast({
        "type": "initial_sync",
        "data": {
            "campaign": state_store["campaign"],
            "steps": state_store["steps"],
            "score_history": [],
            "current_scorecard": None,
            "recent_events": [],
            "reasoning_entries": [],
            "env_info": state_store.get("env_info", {}),
            "system_health": state_store.get("system_health"),
        }
    })

    def _worker_thread_func():
        global _active_workflow
        worker_loop = asyncio.new_event_loop()
        asyncio.set_event_loop(worker_loop)
        try:
            logger.info(
                f"Worker thread running: mode={params.mode}, env={params.env_type}, "
                f"defender_mode={params.defender_mode}, monitoring_scope={params.monitoring_scope}, "
                f"algorithm={params.algorithm}, snapshot={resolved_snapshot}, "
                f"target={params.target_score}, min={params.min_iterations}"
            )
            if params.mode == "dry-run":
                from main import run_dry_run
                worker_loop.run_until_complete(
                    run_dry_run(
                        target_score=params.target_score,
                        max_iterations=params.max_iterations,
                        min_iterations=params.min_iterations,
                        defender_mode=params.defender_mode,
                        monitoring_scope=params.monitoring_scope,
                        algorithm=params.algorithm,
                        snapshot_name=resolved_snapshot
                    )
                )
            else:
                from main import run_live
                worker_loop.run_until_complete(
                    run_live(
                        env_type=params.env_type,
                        target_score=params.target_score,
                        max_iterations=params.max_iterations,
                        min_iterations=params.min_iterations,
                        defender_mode=params.defender_mode,
                        monitoring_scope=params.monitoring_scope,
                        algorithm=params.algorithm,
                        snapshot_name=resolved_snapshot
                    )
                )
        except Exception as e:
            logger.error(f"Worker thread execution error: {e}", exc_info=True)
        finally:
            state_store["campaign"]["is_running"] = False
            save_session_to_disk()
            manager.broadcast({
                "type": "campaign_status",
                "data": state_store["campaign"]
            })
            try:
                worker_loop.close()
            except Exception:
                pass

    _active_campaign_thread = threading.Thread(target=_worker_thread_func, daemon=True)
    _active_campaign_thread.start()
    return {
        "status": "ok",
        "message": f"Campaign started successfully (mode: {params.mode}, env: {params.env_type})"
    }


@app.post("/api/campaign/abort")
@app.post("/api/api/campaign/abort")
@app.post("/campaign/abort")
async def abort_campaign_endpoint():
    """Abort an actively running campaign safely."""
    global _active_campaign_thread, _active_workflow
    logger.info(f"Abort requested by user: _active_workflow={_active_workflow}")
    if _active_workflow:
        _active_workflow.abort_requested = True
    state_store["campaign"]["is_running"] = False

    # Immediately mark running steps as aborted so UI updates immediately
    _step_started_at.clear()
    for s in state_store.get("steps", []):
        if s.get("status") == "RUNNING":
            s["status"] = "FAILED"
            s["error"] = "Aborted by operator"
    manager.broadcast({
        "type": "steps_update",
        "data": state_store["steps"]
    })

    save_session_to_disk()
    manager.broadcast({
        "type": "campaign_status",
        "data": state_store["campaign"]
    })
    return {"status": "ok", "message": "Campaign abort requested successfully"}


@app.post("/api/campaign/reset")
@app.post("/api/api/campaign/reset")
@app.post("/campaign/reset")
async def reset_campaign_endpoint():
    """Reset campaign state, clear SQLite tactic_stats, and broadcast clean state."""
    global _active_workflow
    if _active_workflow:
        _active_workflow.abort_requested = True

    try:
        conn = sqlite3.connect("experiments.db")
        cursor = conn.cursor()
        cursor.execute("DELETE FROM tactic_stats")
        conn.commit()
        conn.close()
        logger.info("Cleared experiments.db tactic_stats.")
    except Exception as e:
        logger.warning(f"Error resetting experiments.db: {e}")

    state_store["campaign"]["is_running"] = False
    state_store["campaign"]["current_iteration"] = 0
    state_store["campaign"]["best_score"] = 0.0
    state_store["campaign"]["started_at"] = None
    state_store["recent_events"] = []
    state_store["score_history"] = []
    state_store["reasoning_entries"] = []
    state_store["current_scorecard"] = None

    emit_step_reset()
    save_session_to_disk()
    manager.broadcast({
        "type": "initial_sync",
        "data": {
            "campaign": state_store["campaign"],
            "steps": state_store["steps"],
            "score_history": [],
            "current_scorecard": None,
            "recent_events": [],
            "reasoning_entries": [],
            "env_info": state_store.get("env_info", {}),
            "system_health": state_store.get("system_health"),
        }
    })
    return {"status": "ok", "message": "Campaign and database reset successfully"}


@app.websocket("/ws/live")
@app.websocket("/api/ws/live")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        # Send full initial state immediately on connect so client never misses past events/steps
        await websocket.send_text(json.dumps({
            "type": "initial_sync",
            "data": {
                "campaign": state_store["campaign"],
                "steps": _get_steps_for_sync(),
                "score_history": state_store["score_history"],
                "current_scorecard": state_store["current_scorecard"],
                "recent_events": state_store["recent_events"][-100:],
                "reasoning_entries": state_store["reasoning_entries"][-20:],
                "env_info": state_store.get("env_info", {}),
                "system_health": state_store.get("system_health"),
            }
        }))

        while True:
            data = await websocket.receive_text()
            try:
                msg = json.loads(data)
                if msg.get("action") == "ping":
                    await websocket.send_text(json.dumps({"type": "pong"}))
                elif msg.get("action") == "sync":
                    await websocket.send_text(json.dumps({
                        "type": "initial_sync",
                        "data": {
                            "campaign": state_store["campaign"],
                            "steps": _get_steps_for_sync(),
                            "score_history": state_store["score_history"],
                            "current_scorecard": state_store["current_scorecard"],
                            "recent_events": state_store["recent_events"][-100:],
                            "reasoning_entries": state_store["reasoning_entries"][-20:],
                            "env_info": state_store.get("env_info", {}),
                            "system_health": state_store.get("system_health"),
                        }
                    }))
                elif msg.get("action") in ["probe_system_health", "check_health"]:
                    res = await trigger_system_probe()
                    await websocket.send_text(json.dumps({"type": "system_health", "data": res}))
                elif msg.get("action") == "start_campaign":
                    req_data = msg.get("params", {})
                    req = CampaignStartRequest(**req_data)
                    res = await start_campaign_endpoint(req)
                    await websocket.send_text(json.dumps({"type": "campaign_action_response", "data": res}))
                elif msg.get("action") == "abort_campaign":
                    res = await abort_campaign_endpoint()
                    await websocket.send_text(json.dumps({"type": "campaign_action_response", "data": res}))
            except json.JSONDecodeError:
                pass
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception as e:
        logger.error(f"WebSocket unexpected error: {e}")
        manager.disconnect(websocket)


# Safe emission functions
def emit_env_info(env_info: Dict[str, Any]):
    """Emit environment probe information (target_ip, defender_version, sensors)."""
    state_store["env_info"] = env_info
    manager.broadcast({
        "type": "env_info",
        "data": env_info
    })

def emit_step_reset():
    """Reset all 8 pipeline steps to clean PENDING status for a new iteration."""
    _step_started_at.clear()
    for s in state_store["steps"]:
        s["status"] = "PENDING"
        s["duration_ms"] = None
        s["error"] = None
    manager.broadcast({
        "type": "step_reset",
        "data": {
            "steps": state_store["steps"]
        }
    })


def emit_step_update(step_index: int, status: str, duration_ms: Optional[int] = None, error: Optional[str] = None):
    """
    Emit a workflow step change (e.g. RUNNING, SUCCESS, FAILED).
    Crucial Rule: When step k starts RUNNING, all subsequent steps k+1..7
    are forced to PENDING so stale green checkmarks never show.
    """
    if 0 <= step_index < len(state_store["steps"]):
        prev_status = state_store["steps"][step_index].get("status")
        state_store["steps"][step_index]["status"] = status
        if duration_ms is not None:
            state_store["steps"][step_index]["duration_ms"] = duration_ms
        if error is not None:
            state_store["steps"][step_index]["error"] = error

        if status == "RUNNING":
            if prev_status != "RUNNING" or step_index not in _step_started_at:
                _step_started_at[step_index] = time.monotonic()
            for next_idx in range(step_index + 1, len(state_store["steps"])):
                state_store["steps"][next_idx]["status"] = "PENDING"
                state_store["steps"][next_idx]["duration_ms"] = None
                state_store["steps"][next_idx]["error"] = None
                _step_started_at.pop(next_idx, None)
        else:
            _step_started_at.pop(step_index, None)

    manager.broadcast({
        "type": "step_update",
        "data": {
            "step_index": step_index,
            "status": status,
            "duration_ms": duration_ms,
            "error": error
        }
    })


def emit_reasoning(phase: str, thought_process: str, reasoning_trace: str = "", tactic_scores: list = None, ucb_result: dict = None, root_cause: str = ""):
    """Emit an AI reasoning trace."""
    import time
    entry = {
        "id": f"reasoning_{int(time.time() * 1000)}",
        "iteration": state_store["campaign"]["current_iteration"],
        "timestamp": time.time(),
        "phase": phase,
        "thought_process": thought_process,
        "reasoning_trace": reasoning_trace,
        "tactic_scores": tactic_scores or [],
        "ucb_result": ucb_result,
        "root_cause_analysis": root_cause,
    }
    state_store["reasoning_entries"].append(entry)
    manager.broadcast({
        "type": "reasoning",
        "data": entry
    })


def emit_security_event(event: Dict[str, Any]):
    """Emit a single security event (Sysmon / Wazuh) with iteration stamp."""
    if "iteration" not in event:
        event["iteration"] = state_store["campaign"]["current_iteration"]
    state_store["recent_events"].append(event)
    manager.broadcast({
        "type": "security_event",
        "data": event
    })


def emit_iteration_complete(record: Dict[str, Any]):
    """Emit iteration completion with scorecard, snapshotting steps and events."""
    current_iter = record.get("iteration", state_store["campaign"]["current_iteration"])
    # Crucial Fix: Ensure step 7 Evaluate is marked SUCCESS in state_store if completed
    if len(state_store["steps"]) > 7:
        if state_store["steps"][7]["status"] == "RUNNING":
            state_store["steps"][7]["status"] = "SUCCESS"
    # Snapshot completed steps and matching events into record
    record["steps"] = [dict(s) for s in state_store["steps"]]
    record["events"] = [e for e in state_store["recent_events"] if e.get("iteration") == current_iter]
    
    state_store["current_scorecard"] = record.get("scorecard")
    state_store["score_history"].append(record)
    state_store["campaign"]["best_score"] = max(
        state_store["campaign"]["best_score"],
        record.get("scorecard", {}).get("total_weighted_score", 0.0)
    )
    save_session_to_disk()
    manager.broadcast({
        "type": "iteration_complete",
        "data": record
    })


_server_thread = None

def start_api_server_thread(host: str = "0.0.0.0", port: int = 8000):
    """
    Launch Uvicorn in a dedicated daemon thread.
    Never blocks the main workflow runner thread.
    """
    global _server_thread
    if _server_thread and _server_thread.is_alive():
        logger.info("Dashboard API Server is already running.")
        return _server_thread

    import uvicorn
    config = uvicorn.Config(app=app, host=host, port=port, log_level="warning")
    server = uvicorn.Server(config)

    def _worker():
        try:
            server.run()
        except Exception as err:
            logger.warning(f"Dashboard API server thread stopped: {err}")

    _server_thread = threading.Thread(target=_worker, daemon=True)
    _server_thread.start()
    logger.info(f"Dashboard API Server started in background thread at http://{host}:{port}")
    return _server_thread


# Standalone runner for testing: python api_server.py
if __name__ == "__main__":
    import uvicorn
    uvicorn.run("api_server:app", host="0.0.0.0", port=8000, reload=True)
