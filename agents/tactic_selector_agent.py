"""Tactic selector agent for LLM-based tactic selection."""

import logging
import json
from typing import List, Dict

from inference_engine.gateway import InferenceGateway
from schemas.tactic import StateDigest, TacticMetadata, TacticScoresSchema, BottleneckInferenceSchema
from config.settings import settings

logger = logging.getLogger(__name__)


class TacticSelectorAgent:
    """LLM agent that scores tactics based on state digest with DeepSeek-R1 32B support."""

    def __init__(self, inference_gateway: InferenceGateway, tactic_repository, model_name: str = None):
        self.inference = inference_gateway
        self.tactics = tactic_repository
        self.model_name = model_name or settings.TACTIC_SELECTOR_MODEL

    async def score_tactics(self, state_digest: StateDigest) -> TacticScoresSchema:
        """
        Score ALL available tactics (0.0 to 1.0) based on state digest.

        Returns:
            TacticScoresSchema with scores for all available tactics
        """
        # Build context from state digest
        available_tactics = [
            self.tactics.get_tactic(t_id)
            for t_id in state_digest.available_tactics
        ]
        available_tactics = [t for t in available_tactics if t is not None]

        if not available_tactics:
            logger.warning(f"No available tactics for bottleneck {state_digest.bottleneck}")
            return TacticScoresSchema(
                scores=[],
                reasoning="No available tactics for this bottleneck",
                reasoning_trace="N/A",
                recommended_params={}
            )

        # Build prompt for scoring
        prompt = self._build_scoring_prompt(state_digest, available_tactics)

        # Call LLM
        try:
            response = await self.inference.generate(
                prompt,
                schema=TacticScoresSchema,
                model=self.model_name,
                temperature=settings.TACTIC_SELECTOR_TEMP
            )
            
            # Extract reasoning_trace if available (DeepSeek-R1)
            reasoning_trace = ""
            if isinstance(response, tuple):
                reasoning_trace, validated = response
                response = validated
                response.reasoning_trace = reasoning_trace
            else:
                reasoning_trace = getattr(response, 'reasoning_trace', '')
            
            # Normalize scores to ensure all valid_ids have scores in [0.0, 1.0]
            valid_ids = [t.tactic_id for t in available_tactics]
            scores_dict = {}
            for item in getattr(response, "scores", []):
                t_id = item.get("tactic_id") if isinstance(item, dict) else getattr(item, "tactic_id", None)
                s_val = item.get("score") if isinstance(item, dict) else getattr(item, "score", 0.5)
                if t_id:
                    scores_dict[t_id] = s_val
            normalized_scores = self._normalize_scores(scores_dict, valid_ids)
            
            # Update response with normalized scores
            response.scores = [
                {"tactic_id": t_id, "score": normalized_scores[t_id]}
                for t_id in valid_ids
            ]
            
            logger.info(f"LLM scored {len(response.scores)} tactics: {response.reasoning}")
            if reasoning_trace:
                logger.info(f"[R1 Reasoning Trace]: {reasoning_trace[:500]}...")
            
            return response
        except Exception as e:
            logger.error(f"Failed to score tactics: {e}")
            # Graceful fallback: neutral scores (0.5)
            valid_ids = [t.tactic_id for t in available_tactics]
            fallback_scores = [
                {"tactic_id": t_id, "score": 0.5}
                for t_id in valid_ids
            ]
            return TacticScoresSchema(
                scores=fallback_scores,
                reasoning=f"LLM failed, assigning neutral scores (0.5): {e}",
                reasoning_trace="N/A",
                recommended_params={}
            )

    async def infer_bottleneck_slot(self, state_digest: StateDigest):
        """
        LLM bottleneck inference: đọc raw observations (stage outcomes +
        alerts + locked slots) và tự suy ra slot nào là bottleneck.
        Trả BottleneckInferenceSchema hoặc None nếu LLM fail — caller fallback
        về rule-based stage_to_slot_map.
        """
        import json
        prompt = f"""You are the Bottleneck Reasoning Engine of an Automated Adversarial Testing System.

### OBSERVED EXECUTION STATE (raw telemetry — no conclusions pre-made):
- Furthest checkpoint reached: {state_digest.furthest_stage}
- Per-stage outcomes (PASSED/FAILED/SKIPPED/ABORTED/NOT_REACHED):
{json.dumps(state_digest.stage_outcomes or {}, indent=2)}
- Slots already passed & locked (PERMANENTLY LOCKED — MUST NOT SELECT): {state_digest.locked_slots}
- Failure mode: {state_digest.failure_mode}

### TELEMETRY ALERTS TRIGGERED:
{json.dumps(state_digest.telemetry_digest, indent=2) if state_digest.telemetry_digest else "None"}

### SLOT DEFINITIONS:
- slot_1: static evasion (file on disk — entropy, signatures, IAT, obfuscation). Relevant ONLY when Defender blocks/quarantines the exe BEFORE launch (Event 1116/1117 static, STAGE_0_START not reached). Once STAGE_1_PASSED is reached, slot_1 has succeeded.
- slot_2: AMSI/ETW patching & anti-analysis. Relevant when payload runs past Stage 1, but AMSI/ETW telemetry fires or stage_2 fails/skips.
- slot_3: syscall/unhooking/call-stack spoofing. Relevant when stage 2 passes, but stage_3 fails/skips or syscall-detection alerts appear.
- slot_4: injection/execution trigger (APC, remote thread, hollowing, reflective DLL). Relevant when stages 1-3 pass but injection fails or behavioral alerts appear post-execution.

### TASK & RULES:
1. STRICT CONSTRAINT: You MUST NEVER select any slot that is already in locked_slots ({state_digest.locked_slots}). Those slots have already passed verification and are locked.
2. Advance to the next unpassed bottleneck:
   - If furthest_stage == STAGE_1_PASSED (and stage_2 SKIPPED/FAILED) -> bottleneck MUST be slot_2.
   - If furthest_stage == STAGE_2_PASSED (and stage_3 SKIPPED/FAILED) -> bottleneck MUST be slot_3.
   - If furthest_stage == STAGE_3_PASSED (and stage_4 SKIPPED/FAILED) -> bottleneck MUST be slot_4.
3. Note on Sysmon Event 11: File drop events (Event 11) generated by PowerShell during deployment are normal deployment operations, NOT evasion blocks. Do NOT confuse file drop with a static detection failure.

Output strictly JSON:
{{"bottleneck_slot": "slot_X", "reasoning": "1-2 sentences citing the evidence"}}
"""
        try:
            response = await self.inference.generate(
                prompt,
                schema=BottleneckInferenceSchema,
                model=self.model_name,
                temperature=0.3,
            )
            if isinstance(response, tuple):
                response = response[1]
            logger.info(f"[LLM Bottleneck] -> {response.bottleneck_slot}: {response.reasoning[:200]}")
            return response
        except Exception as e:
            logger.warning(f"LLM bottleneck inference failed, caller should fallback: {e}")
            return None

    def _normalize_scores(self, raw_scores: Dict[str, float], valid_ids: List[str]) -> Dict[str, float]:
        """
        Normalize scores to ensure all valid_ids have scores in [0.0, 1.0].

        Args:
            raw_scores: Raw scores from LLM
            valid_ids: List of valid tactic IDs

        Returns:
            Normalized scores dict
        """
        clean_scores = {}
        for t_id in valid_ids:
            score = raw_scores.get(t_id, 0.5)  # Default to 0.5 if LLM missed
            try:
                score_val = float(score)
            except (ValueError, TypeError):
                score_val = 0.5
            # Clamp to [0.0, 1.0]
            clean_scores[t_id] = round(max(0.0, min(1.0, score_val)), 4)
        return clean_scores

    def _build_scoring_prompt(self, state_digest: StateDigest, available_tactics: List[TacticMetadata]) -> str:
        """Build prompt for scoring all available tactics with telemetry engine data."""
        import json
        
        prompt = f"""You are the Tactical Reasoning Engine in an Automated Adversarial Testing System optimizing evasion against Microsoft Windows Defender.

### 1. CURRENT EXECUTION STATE:
- Furthest Checkpoint Reached: {state_digest.furthest_stage}
- Locked Successful Slots (DO NOT MODIFY): {state_digest.locked_slots}
- Current Bottleneck Slot to Optimize: {state_digest.bottleneck_slot}
- Failure Mode: {state_digest.failure_mode}

### 2. TARGET DEFENSE PROFILE (Microsoft Windows Defender on Windows 11):
- Static Engine: Analyzes PE headers, sections (.text, .rsrc, .data), Import Address Table (IAT), and computes Shannon Entropy over byte sequences. Uses Cloud ML models to flag localized high-entropy regions (H > 6.8) and sensitive injection API imports.
- Dynamic/Behavioral: AMSI (in-memory buffer scanning), ETW (threat intelligence tracing), and runtime kernel memory inspection.

### 3. TECHNICAL EVALUATION RULES BY SLOT:
When optimizing [{state_digest.bottleneck_slot}], evaluate the candidate tactics against Windows Defender's real-world detection mechanics:

- IF OPTIMIZING SLOT 1 (Static Signature & File on Disk):
  * SLOT_1_02 (Entropy Reduction via Maldev Academy TRUE Padding + Dynamic API Resolver) is the GOLD-STANDARD, technically superior countermeasure for slot_1:
    - Defender's dominant static detection mechanism on Windows 11 is Machine Learning (ML) entropy analysis. Shellcode natively exhibits high Shannon entropy (~7.0).
    - SLOT_1_02 actively interleaves NULL bytes or word padding into the payload at compile-time, lowering Shannon entropy below 4.8 (matching legitimate compiled code) while Dynamic API Resolver removes VirtualAllocEx/WriteProcessMemory/CreateRemoteThread from the IAT.
    - Because it breaks both ML entropy heuristics and byte signatures, SLOT_1_02 has the HIGHEST probability of bypassing Defender static scans and MUST receive the top score among slot 1 tactics (0.90 - 0.98).
  * SLOT_1_01 (Resource Obfuscation Only — No Dynamic Resolver) is a NAIVE baseline [NAIVE]:
    - Stores raw unpadded shellcode in .rsrc (RCDATA) AND keeps all Win32 resource/injection API calls directly on the IAT (FindResourceA/LoadResource/LockResource/SizeofResource, VirtualAllocEx, WriteProcessMemory, CreateRemoteThread, ...). There is NO Dynamic API Resolver and NO XOR string hiding in this variant.
    - Defender inspects .rsrc and its ML model easily flags isolated high-entropy blobs, triggering Event 1116. The dirty IAT additionally exposes sensitive injection imports to static signature scans.
    - Dynamic API Resolver begins at SLOT_1_02 and above — do not assume SLOT_1_01 hides the IAT.
    - Thus, SLOT_1_01 has low evasion probability (typically 0.20 - 0.35) — the weakest slot_1 tactic.
  * SLOT_1_03 (String Obfuscation with XOR + Dynamic API Resolver) [STRING-ONLY EVASION]:
    - Obfuscates strings (API/DLL names) and resolves IAT dynamically, but leaves the embedded shellcode payload completely raw and unpadded.
    - CRITICAL LIMITATION: It does NOT address payload Shannon entropy or shellcode byte signatures. When Defender triggers Event 1116 on payload heuristics, string obfuscation alone FAILS to prevent detection.
    - Must receive a LOW score (0.25 - 0.35) when Event 1116 or static payload signature is the failure root cause.
  * SLOT_1_04 (Combined Resource Obfuscation + XOR Encryption + Dynamic Resolver):
    - Stores XOR-encrypted shellcode in .rsrc. While it disguises plain byte patterns, XOR encryption preserves or increases high Shannon entropy (H > 7.2). Defender ML heuristic models flag isolated high-entropy encrypted blobs as droppers.
    - Evasion probability is moderate (0.45 - 0.55) — better than naive raw payload, but clearly inferior to genuine low-entropy padding (SLOT_1_02).

- IF OPTIMIZING SLOT 2 (AMSI & ETW):
  * Favor combined AMSI/ETW patches with memory protection restoration over naive single patches.

- IF OPTIMIZING SLOT 3 (Syscall & Hooking):
  * Favor indirect syscalls / Halos Gate / Tartarus Gate over direct Win32 API calls to bypass EDR/AV userland hooks.

- IF OPTIMIZING SLOT 4 (Process Injection):
  * Favor low-telemetry injection methods (e.g. Early Bird APC, Module Stomping into benign processes like RuntimeBroker.exe) over noisy CreateRemoteThread into explorer.exe.

### 4. SIEM / TELEMETRY ALERTS TRIGGERED IN RECENT ITERATION:
{json.dumps(state_digest.telemetry_digest, indent=2) if state_digest.telemetry_digest else "None (Initial iteration / clean baseline probe blocked by static Defender Event 1116)"}

### 5. CANDIDATE TACTICS FOR [{state_digest.bottleneck_slot}]:
{self._format_tactics(available_tactics)}

### TASK:
1. Deeply analyze the telemetry root cause and why the previous configuration was blocked.
2. Apply the technical evaluation rules above to score ALL candidate tactics strictly from 0.0 to 1.0 based on their genuine probability of bypassing Microsoft Windows Defender.
3. Suggest optimal parameters for each candidate tactic from their parameter schema.
4. You MUST evaluate and return an entry in 'scores' for EVERY candidate tactic listed in section 5 (do NOT omit any candidate).

Output strictly in JSON format after your reasoning:
{{
  "telemetry_root_cause": "1-sentence technical analysis of the failure root cause",
  "scores": [
    {{"tactic_id": "TACTIC_ID_1", "score": 0.95}},
    {{"tactic_id": "TACTIC_ID_2", "score": 0.30}}
  ],
  "recommended_params": {{
    "TACTIC_ID": {{"param_name": "param_value"}}
  }}
}}
"""
        return prompt

    def _format_tactics(self, tactics: List[TacticMetadata]) -> str:
        """Format tactics for prompt."""
        lines = []
        for tactic in tactics:
            class_label = getattr(tactic, "arm_class", None) or f"Tier {tactic.tier}"
            lines.append(f"- {tactic.tactic_id} [{class_label.upper()}]: {tactic.name}")
            lines.append(f"  Description: {tactic.description}")
            lines.append(f"  Solves: {', '.join(tactic.solves_telemetry_alerts) if tactic.solves_telemetry_alerts else 'None'}")
            lines.append(f"  Risks: {', '.join(tactic.introduces_telemetry_risks) if tactic.introduces_telemetry_risks else 'None'}")
            if hasattr(tactic, "parameters") and tactic.parameters:
                lines.append(f"  Parameter Schema: {json.dumps(tactic.parameters)}")
        return "\n".join(lines)
