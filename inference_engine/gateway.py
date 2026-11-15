"""Inference gateway for Ollama REST API with retry and validation."""

import asyncio
import json
import logging
import re
import hashlib
from typing import Optional, Type, Union, Tuple
import httpx

from pydantic import BaseModel, ValidationError

from config.settings import settings

logger = logging.getLogger(__name__)


class InferenceGateway:
    """Gateway for Ollama inference with retry logic and schema validation."""

    def __init__(self):
        self.base_url = settings.OLLAMA_BASE_URL
        self.timeout = settings.OLLAMA_TIMEOUT
        self.client = httpx.AsyncClient(timeout=self.timeout)

    async def close(self) -> None:
        """Close the HTTP client."""
        await self.client.aclose()

    async def generate(
        self,
        prompt: str,
        schema: Optional[Type[BaseModel]] = None,
        model: Optional[str] = None,
        temperature: float = 0.7
    ) -> Union[str, BaseModel]:
        """
        Generate response using inference gateway (alias for infer).

        Args:
            prompt: Prompt to send to LLM
            schema: Optional Pydantic schema for structured output
            model: Model name (uses TACTIC_SELECTOR_MODEL if not provided)
            temperature: Temperature for sampling

        Returns:
            String or BaseModel instance
        """
        model_name = model or settings.TACTIC_SELECTOR_MODEL
        return await self.infer(model_name, prompt, temperature, schema)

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

    async def infer(
        self,
        model_name: str,
        prompt: str,
        temperature: float,
        response_schema: Optional[Type[BaseModel]] = None,
    ) -> Union[str, BaseModel]:
        """
        Call Ollama inference with exponential backoff retry.

        Args:
            model_name: Ollama model name
            prompt: Input prompt
            temperature: Sampling temperature
            response_schema: Optional Pydantic schema for validation

        Returns:
            String response or validated Pydantic model

        Raises:
            RuntimeError: If all retry attempts fail
            ValueError: If response doesn't match schema
        """
        max_retries = 3
        base_delay = 1.0

        # Auto-inject schema hint if schema provided
        if response_schema:
            schema_hint = json.dumps(response_schema.model_json_schema(), indent=2)
            prompt += (
                f"\n\n[CRITICAL INSTRUCTION]\n"
                f"You MUST respond with a valid JSON object matching this exact JSON Schema:\n"
                f"{schema_hint}\n"
                f"Do NOT flatten nested objects. Include all required top-level fields."
            )

        for attempt in range(max_retries):
            try:
                response = await self._call_ollama(model_name, prompt, temperature, response_schema=response_schema)
                validated = self._validate_response(response, response_schema)

                # Log inference details
                schema_name = response_schema.__name__ if response_schema else None
                raw_response = response.get("message", {}).get("content", "")
                self._log_inference(model_name, prompt, raw_response, schema_name)

                return validated
            except (httpx.RequestError, httpx.HTTPStatusError) as e:
                delay = base_delay * (2 ** attempt)
                # Ollama not available - planner agent removed, using UCB instead
                logger.debug(f"Ollama request failed (attempt {attempt + 1}/{max_retries}): {e}")
                await asyncio.sleep(delay)
            except Exception as e:
                logger.error(f"Unexpected error during inference: {e}")
                raise

        raise RuntimeError(f"Failed to complete inference after {max_retries} attempts")

    async def _call_ollama(
        self,
        model: str,
        prompt: str,
        temperature: float,
        require_json: bool = False,
        response_schema: Optional[Type[BaseModel]] = None,
    ) -> dict:
        """
        Call Ollama /api/chat endpoint with structured output support.

        Args:
            model: Model name
            prompt: Input prompt
            temperature: Sampling temperature
            require_json: If True, force JSON output (deprecated, use response_schema instead)
            response_schema: Optional Pydantic schema for structured output

        Returns:
            Response dictionary from Ollama

        Raises:
            httpx.RequestError: Network or request error
            httpx.HTTPStatusError: HTTP error response
        """
        url = f"{self.base_url}/api/chat"

        # Use structured output if response_schema provided
        format_schema = response_schema.model_json_schema() if response_schema else None

        # Increase context and output tokens for 32B reflection models (DeepSeek-R1)
        # These models need more space for `` tag + JSON output
        model_lower = model.lower()
        is_reflection_model = ("32b" in model_lower) or ("deepseek" in model_lower) or ("r1" in model_lower)

        # Context/output budget. Reflection models (DeepSeek-R1) emit long
        # <think> traces before the JSON answer — thinking tokens count toward
        # num_predict, so a small cap truncates mid-thought and the JSON never
        # arrives (validation fails -> neutral-score fallback -> wasted call).
        num_ctx = int(getattr(settings, "OLLAMA_NUM_CTX", 8192))
        num_predict = int(getattr(settings, "OLLAMA_NUM_PREDICT", 4096 if is_reflection_model else 2048))
        if is_reflection_model and num_predict < 3000:
            logger.info(
                f"OLLAMA_NUM_PREDICT={num_predict} too small for reflection model "
                f"'{model}' — raising to 3000 so <think> trace + JSON both fit."
            )
            num_predict = 3000

        payload = {
            "model": model,
            "messages": [
                {"role": "system", "content": "You are a helpful assistant that responds with structured JSON output."},
                {"role": "user", "content": prompt}
            ],
            "stream": False,
            "options": {
                "temperature": temperature,
                "num_ctx": num_ctx,
                "num_predict": num_predict,
            },
        }

        if format_schema:
            payload["format"] = format_schema

        logger.debug(f"Calling Ollama: model={model}, temperature={temperature}, schema={response_schema.__name__ if response_schema else None}")
        response = await self.client.post(url, json=payload)
        response.raise_for_status()

        data = response.json()
        logger.debug(f"Ollama response: {data.get('message', {}).get('content', '')[:200]}...")
        return data

    def _validate_response(
        self,
        response: dict,
        schema: Optional[Type[BaseModel]] = None,
    ) -> Union[str, BaseModel, Tuple[str, BaseModel]]:
        """
        Validate Ollama response against Pydantic schema if provided.

        Args:
            response: Raw response from Ollama
            schema: Optional Pydantic schema for validation

        Returns:
            String response, validated Pydantic model, or tuple (thinking_trace, model) for reflection models

        Raises:
            ValueError: If response doesn't match schema
        """
        # Extract content & optional separate thinking channel from /api/chat response format
        msg_obj = response.get("message", {}) or {}
        raw_text = msg_obj.get("content", "")
        msg_thinking = (msg_obj.get("thinking") or "").strip()

        # Check for empty response
        if not raw_text or raw_text.strip() == "":
            logger.error("Ollama returned empty response")
            raise ValueError("Empty response from Ollama")

        # Detect reflection model (DeepSeek-R1 with <think> tag)
        has_think_tag = "<think>" in raw_text.lower() or "</think>" in raw_text.lower()

        if has_think_tag:
            # Extract thinking trace and JSON for reflection models
            thinking_trace, json_str = self._extract_think_and_json(raw_text)
            raw_text = json_str  # Use only JSON for parsing
        else:
            thinking_trace = msg_thinking or None
            # Extract JSON block if enclosed in markdown code fences or plain text
            json_fence = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", raw_text, flags=re.DOTALL)
            if json_fence:
                raw_text = json_fence.group(1).strip()
            else:
                start_idx = raw_text.find("{")
                end_idx = raw_text.rfind("}")
                if start_idx != -1 and end_idx != -1 and end_idx > start_idx:
                    raw_text = raw_text[start_idx : end_idx + 1].strip()

        if not schema:
            if thinking_trace:
                return thinking_trace, raw_text
            return raw_text

        try:
            parsed = json.loads(raw_text)
            validated = schema(**parsed)
            if thinking_trace:
                return thinking_trace, validated
            return validated
        except json.JSONDecodeError as e:
            logger.error(f"Failed to parse JSON from response: {e}")
            logger.error(f"Raw response (first 500 chars): {raw_text[:500]}")
            raise ValueError(f"Failed to parse JSON from response: {e}")
        except Exception as e:
            logger.error(f"Schema validation failed: {e}")
            raise ValueError(f"Schema validation failed: {e}")

    def _extract_think_and_json(self, raw_text: str) -> Tuple[str, str]:
        """
        Bóc tách <think> tag và JSON từ DeepSeek-R1 output.

        Args:
            raw_text: Raw output from DeepSeek-R1

        Returns:
            Tuple of (thinking_trace, json_str)
        """
        think_match = re.search(r"<think>(.*?)(?:</think>|$)", raw_text, flags=re.DOTALL | re.IGNORECASE)
        if think_match:
            thinking_trace = think_match.group(1).strip()
            if "</think>" in raw_text.lower():
                end_pos = raw_text.lower().find("</think>") + len("</think>")
                remainder = raw_text[end_pos:].strip()
            else:
                remainder = raw_text[think_match.end():].strip()
        else:
            thinking_trace = "No explicit <think> tag found."
            remainder = raw_text.strip()

        # Tìm JSON trong ```json ... ``` hoặc { ... }
        json_fence = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", remainder, flags=re.DOTALL)
        if json_fence:
            json_str = json_fence.group(1).strip()
        else:
            # Tìm từ dấu '{' đầu tiên đến dấu '}' cuối cùng
            start_idx = remainder.find("{")
            end_idx = remainder.rfind("}")
            if start_idx != -1 and end_idx != -1 and end_idx > start_idx:
                json_str = remainder[start_idx : end_idx + 1].strip()
            else:
                raise ValueError("No valid JSON block found in model output.")

        return thinking_trace, json_str
