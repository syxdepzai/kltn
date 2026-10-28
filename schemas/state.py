"""State schemas for configuration, execution plans, and artifacts."""

from pydantic import BaseModel, Field, model_validator, ConfigDict
from typing import Literal, Optional, Any, List


class StaticProfile(BaseModel):
    """Static analysis configuration profile - maps to static_evasion.json."""
    model_config = ConfigDict(extra="allow")

    encryption_algo: Literal["none", "xor", "aes", "rc4", "custom", "rolling_xor"] = "xor"
    api_hashing_algo: Literal["none", "djb2", "fnv1a", "murmur3", "crc32"] = "djb2"
    api_hash_seed: int = Field(default=42, ge=0, le=2**32 - 1)
    padding_size_kb: int = Field(default=64, ge=0, le=1024)
    target_section: Literal[".text", ".rdata", ".data", ".rsrc"] = ".text"
    packing_method: Literal["upx", "custom", "none"] = "none"
    anti_debug: Literal["enabled", "disabled"] = "disabled"
    string_encoding: Literal["base64", "hex", "rot13", "xor_encoded"] = "xor_encoded"
    resource_stomping: bool = False


class DynamicProfile(BaseModel):
    """Dynamic execution configuration profile - maps to syscall_execution.json and process_injection.json."""
    model_config = ConfigDict(extra="allow")

    # Syscall execution parameters
    syscall_method: Literal["direct", "indirect", "hellsgate", "halosgate", "tartarusgate", "whitelist", "syscall_stub"] = "indirect"
    ssn_resolution: Literal["static", "dynamic", "halo_scan", "tartarus", "hells_gate", "syswhispers2"] = "hells_gate"
    syscall_stub: Literal["jumper", "randomized_jumper", "hwbp"] = "jumper"
    call_stack_spoof: Literal["enabled", "disabled", "hw_breakpoint", "desync_spoof"] = "enabled"

    # Process injection parameters
    injection_method: Literal[
        "remote_thread", "reflective_dll", "module_stomping", "process_hollowing",
        "apc_injection", "early_bird_apc", "mapviewoffile",
        "indirect_syscall_thread", "indirect_syscall_injection"
    ] = "module_stomping"
    target_process: str = "RuntimeBroker.exe"
    benign_dll: str = "mscoree.dll"
    shellcode_source: Literal["embedded", "downloaded", "reflective_load", "resource", "raw_embed"] = "embedded"
    payload_format: Optional[Literal["raw", "reflective_dll"]] = None
    ppid_spoof: bool = True
    spoof_parent: str = "explorer.exe"
    sleep_mask: bool = True
    sleep_mask_method: Literal["ekko", "foliage", "custom"] = "ekko"


class SupportingProfile(BaseModel):
    """Supporting evasion configuration profile - maps to etw_patching.json, amsi_bypass.json, and c2_evasion_profile.json."""
    model_config = ConfigDict(extra="allow")

    # ETW patching parameters
    etw_mode: Literal[
        "enabled", "patch_etweventwrite", "patch_etweventenabled", "disable_provider", "nttracecontrol", "nttraceevent", "both"
    ] = "patch_etweventwrite"
    target_provider: str = "{F4E1897C-BB5D-5668-F1D8-040F4D8DD344}"
    patch_location: Literal["head_patch", "return_patch", "null_ptr", "tail_patch"] = "head_patch"
    patch_bytecode: str = "33C0C3"
    session_control: bool = False
    multiple_providers: List[str] = []

    # AMSI bypass parameters
    amsi_mode: Literal[
        "enabled", "patch_amsiscanbuffer", "patch_amsiinitfailed", "hwbp_bypass", "context_corruption", "reflective_dll", "offset_patch", "hwbp", "memory_patch"
    ] = "patch_amsiscanbuffer"
    patch_method: Literal["memory_patch", "hwbp", "reflection", "inline_patch", "offset_patch"] = "hwbp"
    return_code: str = "0x80070057"
    target_dll: str = "amsi.dll"
    bypass_persistence: bool = False

    # C2 evasion parameters
    c2_profile: Literal["https", "dns", "malleable_c2", "domain_fronting", "dns_tunneling", "smb", "tcp"] = "https"
    sleep_time: int = Field(default=60, ge=10, le=86400)
    jitter_percent: int = Field(default=30, ge=0, le=100)
    user_agent: str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    uri_patterns: List[str] = ["/api/v2/jobs", "/cm/[a-z0-9]+", "/push"]
    custom_headers: dict = Field(default_factory=lambda: {"Accept": "application/json", "Connection": "keep-alive"})
    domain_fronting: bool = False
    cdn_provider: Literal["cloudflare", "azure_frontdoor", "aws_cloudfront", "akamai", "fastly"] = "cloudflare"
    redirector_infrastructure: bool = True
    redirector_type: Literal["filtering", "dumb_pipe", "redwarden"] = "filtering"
    decoy_site: str = "https://www.microsoft.com"
    encoding_method: Literal["base64", "netbios", "hex", "aes", "custom"] = "base64"
    proxy_chain: List[str] = []


class ConfigurationParameters(BaseModel):
    """Complete configuration parameters across all profiles."""
    model_config = ConfigDict(extra="allow")

    static_profile: StaticProfile
    dynamic_profile: DynamicProfile
    supporting_profile: SupportingProfile
    slot_1_tactic: str = "SLOT_1_01"
    slot_2_tactic: str = "SLOT_2_01"
    slot_3_tactic: str = "SLOT_3_01"
    slot_4_tactic: str = "SLOT_4_01"


class ExecutionPlanSchema(BaseModel):
    """Execution plan with configuration, execution chain, and rationale."""
    model_config = ConfigDict(extra="allow")

    # Lớp 1: Trường suy nghĩ đầu tiên để DeepSeek-R1 xả ```` thoughts
    thought_process: str = Field(
        description="Step-by-step reasoning for why this configuration was chosen. Place any detailed analysis here."
    )
    config: ConfigurationParameters
    rationale: str
    expected_bottleneck: Literal[
        "static",
        "behavioral",
        "c2",
        "unknown"
    ]
    execution_chain: Literal["minimal_chain", "full_chain", "powershell_chain", "c2_chain", "meterpreter_chain"] = "minimal_chain"

    @model_validator(mode="before")
    @classmethod
    def auto_fix_flat_structure(cls, data: Any) -> Any:
        """
        Auto-fix flat structure if model forgets to nest config fields.
        If model returns flat JSON without 'config' key, auto-gather non-top-level fields.
        """
        if not isinstance(data, dict):
            return data

        # Normalize expected_bottleneck if it doesn't match literal values
        eb = data.get("expected_bottleneck")
        if eb and eb not in ("static", "behavioral", "c2", "unknown"):
            eb_str = str(eb).lower()
            if "static" in eb_str:
                data["expected_bottleneck"] = "static"
            elif "c2" in eb_str or "network" in eb_str:
                data["expected_bottleneck"] = "c2"
            elif "behav" in eb_str or "dynamic" in eb_str:
                data["expected_bottleneck"] = "behavioral"
            else:
                data["expected_bottleneck"] = "unknown"

        # If model forgot to create 'config' block and left fields at top level
        if "config" not in data:
            top_level_fields = {"thought_process", "rationale", "expected_bottleneck", "execution_chain"}
            extracted_config = {k: v for k, v in data.items() if k not in top_level_fields}

            data["config"] = extracted_config
            # Fill defaults if model also forgot the text fields
            data.setdefault("thought_process", "Analyzing execution parameters based on current iteration.")
            data.setdefault("rationale", "Selected optimal configuration for current environment.")
            data.setdefault("expected_bottleneck", "behavioral")
            data.setdefault("execution_chain", "minimal_chain")

        return data


class CallbackResult(BaseModel):
    """Result of callback monitoring."""

    received: bool
    latency_ms: Optional[float] = None
    host_telemetry: Optional[dict] = Field(default_factory=dict, description="Host telemetry data")


class ArtifactMetadata(BaseModel):
    """Metadata for compiled artifacts."""

    artifact_id: str
    source_path: str
    binary_path: str
    sha256: str
    file_size_bytes: int
    text_entropy: float
    rsrc_entropy: float
    compile_success: bool
    compiler_stderr: Optional[str] = None
