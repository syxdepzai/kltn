"""Configuration settings loaded from environment variables."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
    )

    # === Runtime Mode ===
    MODE: str = "dry-run"
    ENV_TYPE: str = "baseline"

    # === Ollama Inference Engine ===
    OLLAMA_BASE_URL: str = "http://localhost:11434"
    OLLAMA_NUM_CTX: int = 8192  # Context window per request (avoid over-allocating 32k)
    OLLAMA_NUM_PREDICT: int = 3000  # Max output tokens; <3000 truncates R1 <think>+JSON
    LLM_BOTTLENECK_INFERENCE: bool = True  # LLM tự suy bottleneck_slot từ observations (fallback: stage_to_slot_map)
    OLLAMA_TIMEOUT: int = 120

    # Model assignments (workflow new: only TacticSelector uses LLM)
    TACTIC_SELECTOR_MODEL: str = "deepseek-r1:32b"

    # Model temperatures
    TACTIC_SELECTOR_TEMP: float = 0.4

    # === Build & Deploy Pipeline ===
    COMPILER_PATH: str = "cl.exe"
    COMPILER_FLAGS: str = "/EHsc /O2"
    TARGET_HOST: str = ""
    TARGET_USER: str = ""
    TARGET_PASSWORD: str = ""
    TARGET_WINRM_PORT: int = 5986

    # === Windows VM (MSVC Build) ===
    WINDOWS_VM_HOST: str = "127.0.0.1"  # SSH Reverse Tunnel endpoint
    WINDOWS_VM_PORT: int = 2222  # SSH Reverse Tunnel port
    WINDOWS_VM_USER: str = "agent"
    WINDOWS_VM_PASSWORD: str = ""
    WINDOWS_VM_WORKSPACE: str = "C:/AgentWorkspace/src"

    # === SysWhispers2 (Direct Syscalls) ===
    SYSWHISPERS2_PATH: str = "./SysWhispers2"
    SYSWHISPERS2_VM_PATH: str = "C:\\Users\\agent\\SysWhispers2"

    # === Call Stack Spoofer (SilentMoonwalk DESYNC, SLOT_3_04) ===
    SPOOFER_VM_DIR: str = "C:\\AgentWorkspace\\spoofer"

    # === Telemetry & Monitoring ===
    WAZUH_INDEXER_URL: str = ""  # OpenSearch/Wazuh Indexer URL (port 9200)
    WAZUH_USERNAME: str = "admin"
    WAZUH_PASSWORD: str = ""
    WAZUH_AGENT_ID: str = "001"
    TELEMETRY_DELAY_SECONDS: int = 180
    CALLBACK_TIMEOUT_SECONDS: int = 60
    TELEMETRY_MAX_EVENTS: int = 100
    TELEMETRY_TIME_WINDOW: int = 60

    # === Kali Linux (msfconsole) ===
    KALI_HOST: str = "192.168.152.10"
    KALI_PORT: int = 4444
    KALI_SSH_HOST: str = "127.0.0.1"  # SSH Reverse Tunnel endpoint
    KALI_SSH_PORT: int = 2223  # SSH Reverse Tunnel port (different from Windows VM)
    KALI_SSH_USER: str = "root"
    KALI_SSH_PASSWORD: str = ""

    # === MSF RPC (Metasploit RPC) ===
    MSF_RPC_HOST: str = "127.0.0.1"
    MSF_RPC_PORT: int = 55553
    MSF_RPC_USER: str = "msf"
    MSF_RPC_PASSWORD: str = ""  # Required - fail if empty

    # === Workflow Control ===
    MAX_ITERATIONS: int = 20
    ENABLE_VM_RESET: bool = False

    # === VMware Snapshot Management ===
    VMWARE_TYPE: str = "vmware"  # vmware or virtualbox
    VMWARE_VMX_PATH: str = ""  # Path to .vmx file
    VMWARE_SNAPSHOT_NAME: str = "Clean_Baseline"
    VM_RESET_SERVER_URL: str = "http://127.0.0.1:3333"  # HTTP server for VM reset (for RunPod)
    
    # === Host Machine (for SSH-based VM reset from RunPod) ===
    HOST_IP: str = "127.0.0.1"  # Reverse tunnel endpoint
    HOST_SSH_PORT: int = 2223  # Reverse tunnel port to Host
    HOST_USER: str = "runpod"  # Host username
    HOST_PASSWORD: str = "Th3Anh@2026"  # Host SSH password
    HOST_VMX_PATH: str = r"E:\win11\Windows 11 x64.vmx"  # VMX path on Host
    HOST_VMRUN_PATH: str = r"C:\Program Files (x86)\VMware\VMware Workstation\vmrun.exe"  # vmrun.exe path on Host
    VM_ENCRYPTION_PASSWORD: str = "0937923975"  # VMware VM encryption password
    HOST_ARTIFACT_DIR: str = r"D:\Downloads\kltn\artifacts\built"  # Built artifacts directory on Host

    # === Tactic Selection (UCB) ===
    UCB_W1: float = 0.6  # Weight for LLM score
    UCB_W2: float = 0.4  # Weight for historical success
    UCB_EXPLORATION_WEIGHT: float = 1.414  # Weight for exploration bonus
    UCB_UNVISITED_BONUS: float = 0.0  # Bonus cho tactic chưa từng được thử (đặt 0.0 để điểm LLM score quyết định chính xác)

    # === Storage Paths ===
    ARTIFACT_STORAGE_PATH: str = "./artifacts"
    KNOWLEDGE_STORE_PATH: str = "./knowledge_store"
    EXPERIMENT_DB_PATH: str = "./experiments.db"
    TEMPLATE_PATH: str = "./templates/cpp/base_slot_template.cpp.j2"

    # === Logging ===
    LOG_LEVEL: str = "INFO"
    LOG_FORMAT: str = "json"


def get_settings() -> Settings:
    """Load and return Settings instance."""
    return Settings()


# Global settings instance
settings = get_settings()
