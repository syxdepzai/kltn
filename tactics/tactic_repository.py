"""Repository for loading and managing tactics."""

import json
import logging
from pathlib import Path
from typing import Dict, List, Optional
from jinja2 import Environment, FileSystemLoader

from schemas.tactic import TacticMetadata

logger = logging.getLogger(__name__)


class TacticRepository:
    """Repository for loading tactics from tactics.json."""

    def __init__(self, tactics_path: str = "tactics/tactics.json"):
        self.tactics_path = Path(tactics_path)
        self.tactics: Dict[str, TacticMetadata] = {}
        self.snippets: Dict[str, str] = {}  # tactic_id -> snippet code
        self.jinja_env = Environment(loader=FileSystemLoader("templates/cpp"))
        self._load_tactics()

    def _load_tactics(self):
        """Load tactics from tactics.json."""
        try:
            with open(self.tactics_path, "r") as f:
                data = json.load(f)

            tactics_data = data.get("tactics", [])

            for tactic_data in tactics_data:
                tactic = self._dict_to_tactic(tactic_data)
                if tactic:
                    self.tactics[tactic.tactic_id] = tactic
                    # Load snippet code
                    if tactic.template_snippet_path:
                        self._load_snippet(tactic.tactic_id, tactic.template_snippet_path)

            logger.info(f"Loaded {len(self.tactics)} tactics from {self.tactics_path}")
        except Exception as e:
            logger.error(f"Failed to load tactics: {e}")

    def _load_snippet(self, tactic_id: str, snippet_path: str):
        """Load snippet code from file."""
        try:
            full_path = Path("templates/cpp") / snippet_path
            if full_path.exists():
                with open(full_path, "r") as f:
                    self.snippets[tactic_id] = f.read()
                logger.info(f"Loaded snippet for {tactic_id} from {snippet_path}")
            else:
                logger.warning(f"Snippet file not found: {full_path}")
        except Exception as e:
            logger.error(f"Failed to load snippet for {tactic_id}: {e}")

    def _dict_to_tactic(self, data: Dict) -> Optional[TacticMetadata]:
        """Convert dict to tactic metadata."""
        return TacticMetadata(
            tactic_id=data.get("tactic_id"),
            slot=data.get("slot"),  # Changed from stage to slot
            tier=data.get("tier", 1),  # Add tier field with default
            name=data.get("name"),
            description=data.get("description"),
            target_bottleneck=data.get("target_bottleneck"),
            solves_telemetry_alerts=data.get("solves_telemetry_alerts", []),
            introduces_telemetry_risks=data.get("introduces_telemetry_risks", []),
            parameters=data.get("parameters", {}),
            template_snippet_path=data.get("template_snippet_path"),  # Add snippet path
            arm_class=data.get("arm_class", "evasion"),
        )

    def get_tactic(self, tactic_id: str) -> Optional[TacticMetadata]:
        """Get tactic by ID."""
        return self.tactics.get(tactic_id)

    def get_tactics_for_bottleneck(self, bottleneck: str) -> List[str]:
        """Get tactic IDs that can solve a specific bottleneck."""
        return [
            tactic_id
            for tactic_id, tactic in self.tactics.items()
            if tactic.target_bottleneck == bottleneck
        ]

    def get_all_tactics(self) -> Dict[str, TacticMetadata]:
        """Get all tactics."""
        return self.tactics

    def get_tactics_for_slot(self, slot: str) -> List[str]:
        """Get tactic IDs for a specific slot."""
        return [
            tactic_id
            for tactic_id, tactic in self.tactics.items()
            if tactic.slot == slot
        ]

    def get_tactics_for_slot_and_tier(self, slot: str, tier: int) -> List[str]:
        """Get tactic IDs for a specific slot and tier."""
        return [
            tactic_id
            for tactic_id, tactic in self.tactics.items()
            if tactic.slot == slot and tactic.tier == tier
        ]
