import math
import logging
from typing import Dict, List, Optional

logger = logging.getLogger(__name__)

DEFAULT_SLOT_TACTICS = {
    "slot_1": "SLOT_1_01",
    "slot_2": "SLOT_2_01",
    "slot_3": "SLOT_3_01",
    "slot_4": "SLOT_4_01"
}


class UCBSelector:
    """UCB selector with weights w_llm and w_hist."""

    def __init__(
        self,
        w_llm: float = 0.6,
        w_hist: float = 0.4,
        c: float = 1.414,
        exploration_c: Optional[float] = None,
        unvisited_bonus: float = 0.0,
        **kwargs
    ):
        """
        Initialize UCB selector.

        Args:
            w_llm: Weight for LLM score (default: 0.6)
            w_hist: Weight for historical score (default: 0.4)
            c: UCB exploration parameter (default: 1.414)
            exploration_c: Alias for c (UCB_EXPLORATION_WEIGHT)
            unvisited_bonus: Bonus cộng vào tactic có 0 trials (mặc định 0.0
                để giữ cân bằng với điểm suy luận LLM w_llm * llm_score)
        """
        self.w_llm = w_llm
        self.w_hist = w_hist
        self.c = exploration_c if exploration_c is not None else c
        self.unvisited_bonus = unvisited_bonus

    def select_best_tactic(
        self,
        slot: str,
        candidate_tactics: List[str],
        llm_scores: Dict[str, float],
        stats_db,
        state_tracker,
        total_iteration: int
    ) -> Dict[str, any]:
        """
        Select best tactic using enhanced UCB formula with force_param_mutation.

        Formula: S(T) = w_llm * LLM_Score + w_hist * WinRate + c * sqrt(ln(N+1)/(n_T+1)) - Penalty

        Args:
            slot: Slot identifier (slot_1, slot_2, slot_3, slot_4)
            candidate_tactics: List of candidate tactic IDs
            llm_scores: Dict of tactic_id -> LLM score (0.0-1.0)
            stats_db: TacticStatsDB instance
            state_tracker: EvolutionaryStateTracker instance
            total_iteration: Total iteration count for exploration bonus

        Returns:
            Dict with selected_tactic, ucb_score, all_rankings, force_param_mutation
        """
        blacklisted = set(state_tracker.get_blacklist_for_slot(slot)) if hasattr(state_tracker, "get_blacklist_for_slot") else set()
        valid_candidates = [t for t in candidate_tactics if t not in blacklisted]
        force_param_mutation = False

        # FALLBACK AN TOÀN: Nếu tất cả Tactic trong Slot đều đã nằm trong Blacklist hoặc candidate_tactics rỗng
        if not valid_candidates:
            if hasattr(state_tracker, "slot_blacklist") and slot in state_tracker.slot_blacklist:
                state_tracker.slot_blacklist[slot].clear()
            valid_candidates = candidate_tactics if candidate_tactics else [DEFAULT_SLOT_TACTICS.get(slot, "SLOT_1_00_raw")]
            force_param_mutation = True
            logger.warning(f"All tactics blacklisted or candidate list empty for {slot}, forcing fallback")

        scored_ranking = {}
        for t_id in valid_candidates:
            llm_s = llm_scores.get(t_id, 0.5)
            # Laplace smoothing: WinRate = (wins+1) / (trials+2)
            if hasattr(stats_db, "get_wins") and hasattr(stats_db, "get_trials"):
                wins = stats_db.get_wins(t_id) if hasattr(stats_db, "get_wins") else 0
                n_laplace = stats_db.get_trials(t_id) if hasattr(stats_db, "get_trials") else 0
                hist_w = (wins + 1) / (n_laplace + 2)
            elif hasattr(stats_db, "get_win_rate"):
                hist_w = stats_db.get_win_rate(t_id)
            else:
                hist_w = 0.5
            n_trials = stats_db.get_trials(t_id) if hasattr(stats_db, "get_trials") else 0

            # Bonus cho tactic chưa từng được thử (mặc định 0.0 để điểm LLM score giữ vai trò dẫn dắt)
            unvisited_bonus = self.unvisited_bonus if n_trials == 0 else 0.0

            # Phần thưởng khám phá UCB (Ưu tiên nhẹ cho các tactic ít được thử)
            ucb_explore = self.c * math.sqrt(math.log(total_iteration + 1) / (n_trials + 1))

            # Điểm phạt nếu từng thất bại trong phiên chạy hiện tại
            fail_count = state_tracker.session_failures.get(t_id, 0) if hasattr(state_tracker, "session_failures") else 0
            penalty = fail_count * 0.25

            final_ucb_score = (self.w_llm * llm_s) + (self.w_hist * hist_w) + ucb_explore + unvisited_bonus - penalty
            scored_ranking[t_id] = round(final_ucb_score, 4)

            logger.debug(
                f"Tactic {t_id}: LLM={llm_s:.2f}, Hist={hist_w:.2f}, "
                f"Exp={ucb_explore:.2f}, Penalty={penalty:.2f}, UCB={final_ucb_score:.2f}"
            )

        if not scored_ranking:
            fallback = DEFAULT_SLOT_TACTICS.get(slot, "SLOT_1_00_raw")
            scored_ranking[fallback] = 0.5

        # Chọn Tactic có điểm tổng hợp cao nhất
        selected_tactic = max(scored_ranking, key=scored_ranking.get)

        # Nếu tactic này đã từng được thử trước đó trong phiên (hoặc đang active trong best_config),
        # bật force_param_mutation = True để thử bộ tham số mới thay vì lặp lại y hệt tham số cũ.
        current_active_tactic = state_tracker.best_config.get(f"{slot}_tactic") if hasattr(state_tracker, "best_config") else None
        prior_trials = stats_db.get_trials(selected_tactic) if hasattr(stats_db, "get_trials") else 0
        if selected_tactic == current_active_tactic or prior_trials > 0:
            force_param_mutation = True
            logger.info(f"Tactic {selected_tactic} has prior trials ({prior_trials}) or is active in best_config. Setting force_param_mutation=True.")

        logger.info(f"UCB selected tactic for {slot}: {selected_tactic} (score: {scored_ranking[selected_tactic]:.2f}, force_mutation={force_param_mutation})")

        return {
            "selected_tactic": selected_tactic,
            "ucb_score": scored_ranking[selected_tactic],
            "all_rankings": scored_ranking,
            "force_param_mutation": force_param_mutation
        }
