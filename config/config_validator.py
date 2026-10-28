"""Config validator with Pydantic for auto-fallback on parameter errors."""

from pydantic import BaseModel, Field, validator, ConfigDict
from typing import Literal, Optional, Any, Dict


class StaticProfile(BaseModel):
    """Static evasion profile."""
    model_config = ConfigDict(extra="allow")
    encryption_algo: str = Field(default="xor")
    api_hashing_algo: str = Field(default="djb2")
    padding_size_kb: int = Field(default=64, ge=0, le=1024)
    packing_method: str = Field(default="none")
    anti_debug: str = Field(default="disabled")
    target_section: str = Field(default=".text")
    string_encoding: str = Field(default="xor_encoded")
    resource_stomping: bool = Field(default=False)


class DynamicProfile(BaseModel):
    """Dynamic execution profile."""
    model_config = ConfigDict(extra="allow")
    injection_method: str = Field(default="remote_thread")
    target_process: str = Field(default="RuntimeBroker.exe")
    benign_dll: str = Field(default="kernel32.dll")
    syscall_method: str = Field(default="indirect")
    ssn_resolution: str = Field(default="hells_gate")
    call_stack_spoof: str = Field(default="disabled")
    sleep_mask_method: str = Field(default="ekko")
    shellcode_source: str = Field(default="embedded")
    ppid_spoof: bool = Field(default=True)
    target_exe: Optional[str] = Field(default=None)
    target_dll: Optional[str] = Field(default=None)


class SupportingProfile(BaseModel):
    """Supporting telemetry profile."""
    model_config = ConfigDict(extra="allow")
    amsi_mode: str = Field(default="patch_amsiscanbuffer")
    patch_method: str = Field(default="inline_patch")
    target_dll: str = Field(default="amsi.dll")
    etw_mode: str = Field(default="patch_etweventwrite")
    etw_target_dll: str = Field(default="ntdll.dll")
    target_provider: str = Field(default="{F4E1897C-BB5D-5668-F1D8-040F4D8DD344}")
    etw_provider: str = Field(default="{F4E1897C-BB5D-5668-F1D8-040F4D8DD344}")
    etw_patch_location: str = Field(default="head_patch")
    etw_patch_bytecode: str = Field(default="33C0C3")
    amsi_return_code: str = Field(default="0x80070057")
    amsi_patch_method: str = Field(default="inline_patch")


class TacticConfig(BaseModel):
    """Complete tactic configuration with auto-fallback validation."""
    model_config = ConfigDict(extra="allow")
    static_profile: StaticProfile = Field(default_factory=StaticProfile)
    dynamic_profile: DynamicProfile = Field(default_factory=DynamicProfile)
    supporting_profile: SupportingProfile = Field(default_factory=SupportingProfile)

    # Slot tactic IDs
    slot_1_tactic: str = Field(default="SLOT_1_01")
    slot_2_tactic: str = Field(default="SLOT_2_01")
    slot_3_tactic: str = Field(default="SLOT_3_01")
    slot_4_tactic: str = Field(default="SLOT_4_01")

    # Additional fields
    kali_host: str = Field(default="192.168.152.10")
    kali_port: int = Field(default=4444, ge=1, le=65535)
    shellcode_hex: Optional[str] = None
    shellcode_xor_key: Optional[int] = Field(default=None, ge=1, le=255)
    resource_id: int = Field(default=101, ge=1, le=65535)
    sleep_duration: int = Field(default=5, ge=1, le=300)
    
    @validator('shellcode_xor_key', pre=True, always=True)
    def validate_xor_key(cls, v):
        if v is not None and (not isinstance(v, int) or v < 1 or v > 255):
            return 42  # Safe fallback
        return v


class ConfigValidator:
    """Validator for tactic configurations with auto-fallback."""
    
    @staticmethod
    def validate_config(config_dict: dict) -> TacticConfig:
        """
        Validate and normalize config with auto-fallback.
        
        Args:
            config_dict: Raw config dictionary from tactic parameters
            
        Returns:
            Validated TacticConfig with safe defaults applied
        """
        try:
            return TacticConfig(**config_dict)
        except Exception as e:
            # Fallback to safe defaults if validation fails
            return TacticConfig()
