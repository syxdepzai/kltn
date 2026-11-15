"""Evolutionary state tracker for Flat Bandit slot optimization."""

import logging
from typing import Dict, List, Set, Optional

logger = logging.getLogger(__name__)


DEFAULT_SLOT_TACTICS = {
    "slot_1": "SLOT_1_02",
    "slot_2": "SLOT_2_01",
    "slot_3": "SLOT_3_02",
    "slot_4": "SLOT_4_04",
}


class EvolutionaryStateTracker:
    """Quản lý Best Config, Rollback và Contextual Blacklist theo slot (Flat Bandit)."""

    def __init__(self, initial_config: Dict[str, str]):
        """
        Initialize state tracker.

        Args:
            initial_config: Initial configuration to start with
        """
        self.best_config: Dict[str, str] = initial_config.copy()
        self.best_score: float = 0.0
        self.best_digest: Optional[Dict] = None
        # Digest của run được evaluate gần nhất (kể cả khi không promote).
        # Planning dùng cái này để bottleneck phản ánh run mới nhất,
        # tránh đông cứng ở best_digest khi upstream slot bị detect lại.
        self.latest_digest: Optional[Dict] = None

        # Blacklist theo từng slot: {"slot_1": {"T1", "T2"}, "slot_2": set()}
        self.slot_blacklist: Dict[str, Set[str]] = {
            "slot_1": set(), "slot_2": set(), "slot_3": set(), "slot_4": set()
        }

        # Backward compatibility for slot_active_tier
        self.slot_active_tier: Dict[str, int] = {
            "slot_1": 1, "slot_2": 1, "slot_3": 1, "slot_4": 1
        }

        # Đếm số lần thất bại liên tiếp của mỗi tactic trong phiên hiện tại
        self.session_failures: Dict[str, int] = {}

    def update_state(
        self,
        current_config: Dict[str, str],
        current_score: float,
        current_digest: Dict,
        mutated_slot: str,
        tried_tactic_id: str,
        stats_db,
        all_tactics_in_slot: List = None,
        is_blocked: bool = False,
        target_score: float = 90.0,
        infra_failure: bool = False,
    ) -> Dict[str, any]:
        """
        Update state based on execution result (Flat Bandit — no tier logic).

        Args:
            current_config: Current configuration
            current_score: Current score
            current_digest: Current state digest
            mutated_slot: Slot that was mutated
            tried_tactic_id: Tactic that was tried
            stats_db: TacticStatsDB instance
            all_tactics_in_slot: List of all tactics in slot (kept for API compat, not used for tier)
            is_blocked: True if the payload was blocked or execution/callback failed
            target_score: Target score threshold (kept for API compat)

        Returns:
            Dict with action, delta_score, and updated state
        """
        # Luôn ghi lại digest của run vừa evaluate — planning đọc latest_digest
        self.latest_digest = current_digest

        delta_score = round(current_score - self.best_score, 2)

        # TRƯỜNG HỢP 0: INFRA FAILURE (SSH/VM/build crash trước khi evaluate)
        # Ghi stats failure nhưng KHÔNG blacklist ngay — chỉ blacklist khi tactic
        # gây lỗi >= 2 lần liên tiếp trong phiên (tránh phạt oan vì flake môi trường).
        if infra_failure:
            stats_db.update_stats(tried_tactic_id, success=False, delta_score=min(0.0, delta_score))
            self.session_failures[tried_tactic_id] = self.session_failures.get(tried_tactic_id, 0) + 1
            fail_count = self.session_failures[tried_tactic_id]
            if fail_count >= 2:
                blame_slot = current_digest.get("bottleneck_slot") or "slot_1"
                self.slot_blacklist[blame_slot].add(tried_tactic_id)
                logger.warning(f"Infra failure x{fail_count}: blacklisted {tried_tactic_id} at {blame_slot}")
            else:
                logger.warning(f"Infra failure recorded for {tried_tactic_id} (count={fail_count}/2, not blacklisted yet)")
            return {
                "action": "INFRA_FAILURE_RECORDED",
                "delta_score": delta_score,
                "infra_failures": fail_count,
                "active_config": self.best_config.copy() if self.best_config else current_config.copy(),
                "active_digest": self.best_digest if self.best_digest else current_digest,
                "current_tier": 1
            }

        STAGE_ORDER = {
            "NONE": 0,
            "BUILD_FAILED": 0,
            "STAGE_0": 1,
            "STAGE_0_CLEAN": 1,
            "STAGE_0_START": 1,
            "BUILD_SUCCESS": 1,
            "STAGE_1_FAILED": 1,
            "STAGE_1_PASSED": 2,
            "STAGE_2_FAILED": 2,
            "STAGE_2_PASSED": 3,
            "STAGE_3_FAILED": 3,
            "STAGE_3_PASSED": 4,
            "STAGE_4_FAILED": 4,
            "STAGE_4_PASSED": 5,
            "C2_ESTABLISHED": 6,
        }

        old_stage = self.best_digest.get("furthest_stage", "NONE") if self.best_digest else "NONE"
        new_stage = current_digest.get("furthest_stage", "NONE") if current_digest else "NONE"

        old_locked = len(self.best_digest.get("locked_slots", [])) if self.best_digest else 0
        new_locked = len(current_digest.get("locked_slots", [])) if current_digest else 0

        old_stage_val = STAGE_ORDER.get(old_stage, 0)
        new_stage_val = STAGE_ORDER.get(new_stage, 0)

        # Tiến trình stage vượt trội hoặc khóa thêm được slot mới
        is_stage_progress = (new_stage_val > old_stage_val) or (new_locked > old_locked)
        # Điểm số thực tế cao hơn kỷ lục cũ
        is_score_progress = current_score > self.best_score

        # TRƯỜNG HỢP 1: ĐIỂM TIẾN BỘ HOẶC TIẾN TRÌNH STAGE VƯỢT TRỘI -> PROMOTE THÀNH CÔNG
        # Kể cả khi chưa đạt callback cuối (vẫn bị chặn ở slot hạ nguồn), kỹ thuật ở mutated_slot đã giúp tiến bộ
        if is_score_progress or is_stage_progress:
            self.best_score = max(self.best_score, current_score)
            self.best_config = current_config.copy()
            self.best_digest = current_digest
            self.session_failures[tried_tactic_id] = 0
            stats_db.update_stats(tried_tactic_id, success=True, delta_score=max(0.0, delta_score))

            # Nếu đã vượt qua được hẳn 1 Stage mới và có slot được khóa -> Xóa blacklist của các slot HẠ NGUỒN
            if current_digest.get("locked_slots"):
                self._reset_downstream_blacklists(current_digest["locked_slots"])

            return {
                "action": "PROMOTED_NEW_BEST",
                "delta_score": delta_score,
                "active_config": self.best_config,
                "active_digest": self.best_digest,
                "current_tier": 1  # kept for backward compat
            }

        # TRƯỜNG HỢP 1.5: ĐÃ ĐẠT ĐỈNH STAGE_4_PASSED & KHÔNG BỊ CHẶN, GIỮ NGUYÊN ĐIỂM TỐI ĐA
        # Khi chạy thêm vòng để đạt min_iterations hoặc kiểm tra ổn định C2, tactic cùng đạt kết quả sạch
        # không phải thất bại và không được đưa nhầm vào blacklist.
        if new_stage_val >= STAGE_ORDER["STAGE_4_PASSED"] and not is_blocked and current_score >= self.best_score:
            self.session_failures[tried_tactic_id] = 0
            stats_db.update_stats(tried_tactic_id, success=True, delta_score=max(0.0, delta_score))
            return {
                "action": "KEPT_BEST",
                "delta_score": delta_score,
                "active_config": self.best_config.copy() if self.best_config else current_config.copy(),
                "active_digest": self.best_digest if self.best_digest else current_digest,
                "current_tier": 1  # kept for backward compat
            }

        # TRƯỜNG HỢP 2: DẬM CHÂN TẠI CHỖ HOẶC TỤT LÙI (Score <= Best Score) -> ROLLBACK & BLACKLIST
        # Blame slot THỰC SỰ fail (từ telemetry digest), không phải mutated_slot —
        # mutation ở slot hạ nguồn không có lỗi khi upstream slot bị detect lại.
        failure_slot, blamed_tactic = self._infer_failure_slot(current_digest, current_config, tried_tactic_id)
        logger.warning(
            f"Tactic {tried_tactic_id} (mutated {mutated_slot}) did not improve score "
            f"(current={current_score:.2f}, best={self.best_score:.2f}, is_blocked={is_blocked}). "
            f"Blaming {blamed_tactic} at {failure_slot}."
        )
        stats_db.update_stats(blamed_tactic, success=False, delta_score=min(0.0, delta_score))
        self.slot_blacklist[failure_slot].add(blamed_tactic)
        self.session_failures[blamed_tactic] = self.session_failures.get(blamed_tactic, 0) + 1

        return {
            "action": "ROLLBACK_AND_BLACKLIST",
            "delta_score": delta_score,
            "blacklisted": f"{blamed_tactic} (at {failure_slot})",
            "failure_slot": failure_slot,
            "active_config": self.best_config.copy() if self.best_config else current_config.copy(),
            "active_digest": self.best_digest if self.best_digest else current_digest,
            "current_tier": 1  # kept for backward compat
        }

    @staticmethod
    def _infer_failure_slot(current_digest: Dict, current_config: Dict, tried_tactic_id: str):
        """
        Xác định slot thực sự gây failure từ telemetry digest:
        1. bottleneck_slot do telemetry_engine suy ra (chính xác nhất)
        2. fallback: map furthest_stage -> slot tiếp theo chưa pass
        Trả về (failure_slot, tactic_id_bị_blame) — tactic lấy từ config của slot đó.
        """
        stage_to_slot = {
            "BUILD_SUCCESS": "slot_1",
            "BUILD_FAILED": "slot_1",
            "STAGE_0_START": "slot_1",
            "STAGE_0_CLEAN": "slot_1",
            "STAGE_1_PASSED": "slot_2",
            "STAGE_2_PASSED": "slot_3",
            "STAGE_3_PASSED": "slot_4",
            "STAGE_4_PASSED": "slot_4",
        }
        failure_slot = current_digest.get("bottleneck_slot") if isinstance(current_digest, dict) else None
        if not failure_slot:
            furthest = current_digest.get("furthest_stage", "NONE") if isinstance(current_digest, dict) else "NONE"
            failure_slot = stage_to_slot.get(furthest, "slot_1")
        blamed_tactic = (current_config or {}).get(f"{failure_slot}_tactic") or tried_tactic_id
        return failure_slot, blamed_tactic

    def get_blacklist_for_slot(self, slot: str) -> List[str]:
        """
        Get blacklist for a specific slot.

        Args:
            slot: Slot identifier (slot_1, slot_2, slot_3, slot_4)

        Returns:
            List of blacklisted tactic IDs for this slot
        """
        return list(self.slot_blacklist.get(slot, set()))

    def _reset_downstream_blacklists(self, locked_slots: List[str]):
        """
        Reset blacklists only for slots that are strictly downstream
        of the highest locked slot.

        Args:
            locked_slots: List of slots that have been successfully locked
        """
        slots_order = ["slot_1", "slot_2", "slot_3", "slot_4"]
        highest_locked_idx = -1
        for s in locked_slots:
            if s in slots_order:
                highest_locked_idx = max(highest_locked_idx, slots_order.index(s))

        if highest_locked_idx < 0:
            return

        for idx, slot in enumerate(slots_order):
            if idx > highest_locked_idx and slot in self.slot_blacklist:
                self.slot_blacklist[slot].clear()
                logger.info(f"Reset downstream blacklist for {slot} (locked upstream: {locked_slots})")
