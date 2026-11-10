"""Database for tracking tactic performance."""

import sqlite3
import logging
from typing import Dict, Optional

logger = logging.getLogger(__name__)


class TacticStatsDB:
    """Database for tracking tactic performance."""

    def __init__(self, db_path: Optional[str] = None):
        if db_path is None:
            try:
                from config.settings import settings
                self.db_path = getattr(settings, "EXPERIMENT_DB_PATH", "tactic_stats.db")
            except Exception:
                self.db_path = "tactic_stats.db"
        else:
            self.db_path = db_path
        self._init_db()

    def _init_db(self):
        """Initialize database schema."""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS tactic_stats (
                tactic_id TEXT PRIMARY KEY,
                wins INTEGER DEFAULT 0,
                total INTEGER DEFAULT 0,
                win_rate REAL DEFAULT 0.0,
                avg_delta REAL DEFAULT 0.0
            )
        """)
        conn.commit()
        conn.close()
        logger.info(f"Tactic stats DB initialized at {self.db_path}")

    def get_stats(self, tactic_id: str) -> Dict[str, int]:
        """Get tactic statistics."""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("SELECT wins, total, avg_delta FROM tactic_stats WHERE tactic_id = ?", (tactic_id,))
        row = cursor.fetchone()
        conn.close()

        if row:
            return {"wins": row[0], "total": row[1], "avg_delta": row[2]}
        return {"wins": 0, "total": 0, "avg_delta": 0.0}

    def get_win_rate(self, tactic_id: str) -> float:
        """
        Get win rate with Laplace smoothing.

        Formula: (wins + 1) / (total + 2)
        Returns 0.5 for untried tactics (neutral prior).
        """
        stats = self.get_stats(tactic_id)
        if stats["total"] == 0:
            return 0.5  # Neutral prior for untried tactics
        # Laplace smoothing to avoid 0% or 100% extremes
        return (stats["wins"] + 1.0) / (stats["total"] + 2.0)

    def get_trials(self, tactic_id: str) -> int:
        """Get number of trials for a tactic."""
        return self.get_stats(tactic_id)["total"]

    def get_avg_delta(self, tactic_id: str) -> float:
        """Get average delta score for a tactic."""
        return self.get_stats(tactic_id)["avg_delta"]

    def clear_all(self):
        """Clear all historical stats for a clean new campaign run."""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("DELETE FROM tactic_stats")
        conn.commit()
        conn.close()
        logger.info(f"Tactic stats DB cleared at {self.db_path}")

    def update_stats(self, tactic_id: str, success: bool, delta_score: float = 0.0):
        """
        Update tactic statistics after execution.

        Args:
            tactic_id: Tactic ID
            success: Whether the tactic succeeded
            delta_score: Score improvement (current - best before mutation)
        """
        stats = self.get_stats(tactic_id)
        stats["total"] += 1
        if success:
            stats["wins"] += 1

        # Update avg_delta (running average)
        if stats["total"] == 1:
            stats["avg_delta"] = delta_score
        else:
            stats["avg_delta"] = (stats["avg_delta"] * (stats["total"] - 1) + delta_score) / stats["total"]

        # Compute win_rate directly from updated stats (Laplace smoothing)
        win_rate = (stats["wins"] + 1.0) / (stats["total"] + 2.0)

        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("""
            INSERT OR REPLACE INTO tactic_stats (tactic_id, wins, total, win_rate, avg_delta)
            VALUES (?, ?, ?, ?, ?)
        """, (tactic_id, stats["wins"], stats["total"], win_rate, stats["avg_delta"]))
        conn.commit()
        conn.close()

        logger.info(
            f"Updated tactic {tactic_id}: "
            f"wins={stats['wins']}, total={stats['total']}, win_rate={win_rate:.2f}, avg_delta={stats['avg_delta']:.2f}, delta_score={delta_score:.2f}"
        )

    def get_all_stats(self) -> Dict[str, Dict[str, int]]:
        """Get all tactic statistics."""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("SELECT tactic_id, wins, total FROM tactic_stats")
        rows = cursor.fetchall()
        conn.close()

        return {row[0]: {"wins": row[1], "total": row[2]} for row in rows}
