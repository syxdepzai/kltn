"""Evaluation logic package."""

from evaluation_logic.wazuh_client import WazuhClient
from evaluation_logic.log_parser import LogParser
from evaluation_logic.scoring_engine import ScoringEngine, clamp

__all__ = [
    "WazuhClient",
    "LogParser",
    "ScoringEngine",
    "clamp",
]
