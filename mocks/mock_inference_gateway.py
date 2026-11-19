"""Mock inference gateway for dry-run mode."""

import logging
import hashlib
from typing import Optional, Type, Union

from schemas.tactic import TacticScoresSchema

logger = logging.getLogger(__name__)


class MockInferenceGateway:
    """Mock inference gateway that returns deterministic responses for dry-run."""

    def __init__(self):
        """Initialize mock inference gateway."""
        self.call_count = 0

    def _log_inference(
        self,
        model_name: str,
        prompt: str,
        response: str,
        schema_name: Optional[str] = None,
    ) -> None:
        """
        Log LLM inference details for debugging and reproducibility.

        Args:
            model_name: Model name used
            prompt: Input prompt
            response: Raw response text
            schema_name: Optional schema name for validation
        """
        prompt_hash = hashlib.sha256(prompt.encode()).hexdigest()[:16]
        response_hash = hashlib.sha256(response.encode()).hexdigest()[:16]
        schema_hash = hashlib.sha256(schema_name.encode()).hexdigest()[:16] if schema_name else "none"

        logger.info(
            f"LLM Inference - Model: {model_name}, "
            f"Prompt Hash: {prompt_hash}, "
            f"Response Hash: {response_hash}, "
            f"Schema: {schema_hash}"
        )
        logger.debug(f"LLM Prompt: {prompt[:500]}...")
        logger.debug(f"LLM Response: {response[:500]}...")

    async def generate(
        self,
        prompt: str,
        schema: Optional[Type] = None,
        model: Optional[str] = None,
        temperature: float = 0.5,
        **kwargs,
    ) -> Union[str, object]:
        """
        Generate response (alias for infer for compatibility).
        
        Args:
            prompt: Input prompt
            schema: Optional Pydantic schema
            model: Model name
            temperature: Sampling temperature (ignored in mock)
            
        Returns:
            Mock response
        """
        return await self.infer(model or "mock", prompt, temperature, schema)

    async def infer(
        self,
        model_name: str,
        prompt: str,
        temperature: float,
        response_schema: Optional[Type] = None,
    ) -> Union[str, object]:
        """
        Return deterministic mock response based on model_name.

        Args:
            model_name: Model name (not used in mock)
            prompt: Prompt (used to parse candidate tactics for slot-aware scoring)
            temperature: Temperature (not used in mock)
            response_schema: Optional Pydantic schema to validate response

        Returns:
            Mock response as string or Pydantic model
        """
        self.call_count += 1
        logger.info(f"Mock inference call #{self.call_count} for model: {model_name}")

        # Handle string output (no schema)
        if response_schema is None or response_schema == str:
            self._log_inference(model_name, prompt, "unknown_execution_error", "string")
            return "unknown_execution_error"

        # Determine response type based on response_schema
        if response_schema:
            if hasattr(response_schema, '__name__'):
                schema_name = response_schema.__name__
            else:
                schema_name = str(response_schema)

            if "TacticScores" in schema_name:
                mock_data = self._mock_tactic_scores_response(prompt)
            else:
                mock_data = self._mock_default_response()

            # Log inference details
            mock_response = str(mock_data)
            self._log_inference(model_name, prompt, mock_response, schema_name)

            return response_schema(**mock_data)

        return self._mock_default_response()

    def _mock_tactic_scores_response(self, prompt: str = "") -> dict:
        """Mock slot-aware response for TacticSelector - returns TacticScoresSchema."""
        import re

        slot_match = re.search(r"CANDIDATE TACTICS FOR \[([^\]]+)\]", prompt)
        slot_name = slot_match.group(1) if slot_match else "slot_1"

        # Parse lines like: "- SLOT_2_03 [ADVANCED]: Combined..." or "- SLOT_2_00_vanilla [NAIVE]: No AMSI/ETW..."
        candidates = re.findall(r"-\s+(SLOT_[^\s\[]+)\s+\[([^\]]+)\]:", prompt)

        scores = []
        best_id = None
        best_score = -1.0
        for t_id, arm_class in candidates:
            cls_upper = arm_class.upper()
            if "NAIVE" in cls_upper or "_00_" in t_id:
                s = 0.15
            elif "ADVANCED" in cls_upper:
                s = 0.90
            else:
                s = 0.78
            scores.append({"tactic_id": t_id, "score": s})
            if s > best_score:
                best_score = s
                best_id = t_id

        if not scores:
            best_id = "SLOT_1_02"
            scores = [
                {"tactic_id": "SLOT_1_01", "score": 0.60},
                {"tactic_id": "SLOT_1_02", "score": 0.85},
                {"tactic_id": "SLOT_1_03", "score": 0.72},
                {"tactic_id": "SLOT_1_04", "score": 0.88},
            ]

        return {
            "scores": scores,
            "telemetry_root_cause": f"Simulated telemetry bottleneck localized at {slot_name}; baseline unguarded arm flagged by Defender.",
            "reasoning": f"Mock DeepSeek-R1 prioritized evasion/advanced tactics for {slot_name} (top: {best_id}) while rejecting naive arms.",
            "reasoning_trace": f"<think>\nEvaluating candidates for {slot_name}. Naive control arms lack evasion coverage and trigger immediate Defender alerts. Prioritizing {best_id} (score={best_score:.2f}) to bypass telemetry signatures at {slot_name}.\n</think>",
            "recommended_params": {
                "SLOT_1_01": {"resource_id": 101, "shellcode_source": "resource"},
                "SLOT_1_02": {"entropy_method": "null_bytes", "buff_size": 8},
                "SLOT_1_03": {"obfuscation_method": "xor_string", "encryption_key": "dynamic"},
                "SLOT_1_04": {"resource_id": 102, "shellcode_source": "resource", "encryption_key": "dynamic"},
                "SLOT_2_03": {"etw_method": "both", "amsi_method": "hwbp", "sleep_duration": 10},
                "SLOT_3_01": {"syscall_method": "indirect", "ssn_resolution": "hells_gate"},
                "SLOT_4_01": {"target_process": "RuntimeBroker.exe"},
            }
        }

    def _mock_default_response(self) -> dict:
        """Mock default response."""
        return {"result": "mock response"}
