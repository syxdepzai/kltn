"""Policy schemas for campaign goals and updates."""

from pydantic import BaseModel, Field, model_validator
from typing import Literal, Optional, Any


class CampaignGoalSchema(BaseModel):
    """Campaign goal for optimization."""

    target_score: float = Field(ge=0, le=100)
    max_iterations: int = Field(ge=1)
    focus_areas: list[str] = Field(default_factory=list)


class PolicyUpdateSchema(BaseModel):
    """Policy update from reflection agent."""

    # Lớp 1: Trường suy nghĩ đầu tiên
    thought_process: str = Field(
        description="Detailed analysis of why the previous configuration performed this way. Include reasoning about what worked and what didn't."
    )
    strategy: dict = Field(
        default_factory=dict,
        description="Strategy for next iteration (e.g., {'dimension': 'encryption', 'action': 'rotate'})"
    )
    confidence: float = Field(ge=0, le=1)
    reasoning: str
    priority_areas: list[str] = Field(default_factory=list)
    root_cause_analysis: str = Field(
        default="",
        description="Explanation of which defense mechanism (Defender/EDR/Sysmon) detected the behavior"
    )
    parameter_mutations: dict = Field(
        default_factory=dict,
        description="Specific parameter changes to try in next iteration (e.g., {'syscall_method': 'indirect'})"
    )
    recommended_chain: str = Field(
        default="minimal_chain",
        description="Recommended execution chain or fallback path for next iteration"
    )
    
    # Hard constraints for cumulative learning
    locked_parameters: dict = Field(
        default_factory=dict,
        description="Parameters to preserve from successful config (e.g., {'encryption_algo': 'xor'})"
    )
    mutable_parameters: list[str] = Field(
        default_factory=list,
        description="Parameters allowed to vary in next iteration (e.g., ['injection_method', 'api_hashing_algo'])"
    )
    avoid_parameters: dict = Field(
        default_factory=dict,
        description="Parameters to avoid due to known failures (e.g., {'injection_method': 'module_stomping'})"
    )
    exploitation_ratio: float = Field(
        default=0.8,
        ge=0,
        le=1,
        description="Ratio of exploitation (0.8 = 80% exploit, 20% explore)"
    )

    @model_validator(mode="before")
    @classmethod
    def auto_fix_missing_fields(cls, data: Any) -> Any:
        """Auto-fill defaults if model forgets required fields."""
        if not isinstance(data, dict):
            return data

        data.setdefault("thought_process", "Analyzing configuration performance and identifying improvement areas.")
        data.setdefault("reasoning", "Configuration reflection based on execution results.")
        data.setdefault("priority_areas", [])
        data.setdefault("root_cause_analysis", "")
        data.setdefault("parameter_mutations", {})
        data.setdefault("recommended_chain", "minimal_chain")
        data.setdefault("strategy", {})
        data.setdefault("locked_parameters", {})
        data.setdefault("mutable_parameters", [])
        data.setdefault("avoid_parameters", {})
        data.setdefault("exploitation_ratio", 0.8)

        return data
