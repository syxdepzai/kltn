"""Builds complete render context for slot-based templates.

Handles three classes of missing variables:
  1. Case mismatch (BUFF_SIZE vs buff_size)
  2. Derived values (encoded_size, original_size) computed from config
  3. Global constants not in config (PIPE_NAME_LEN, TIMEOUT_MS)
"""

from __future__ import annotations
import logging

log = logging.getLogger(__name__)


# ============================================================
# LỚP 1: Global constants (không đến từ config)
# ============================================================
TEMPLATE_CONSTANTS: dict[str, int | str] = {
    "BUFF_SIZE": 4,
    "NULL_BYTES": 2,
    # Add more constants as needed
}


# ============================================================
# LỚP 2: Aliases — snippet var -> config key
# ============================================================
# Khi snippet dùng tên khác với config schema, map ở đây.
# KHÔNG sửa snippet — chỉ thêm alias.
EXPLICIT_ALIASES: dict[str, str] = {
    # UPPER -> lower (case mismatch tự động cũng xử lý bên dưới,
    # nhưng liệt kê rõ để dễ audit)
    "BUFF_SIZE": "buff_size",
    "NULL_BYTES": "null_bytes",
    "ORIGINAL_SIZE": "original_shellcode_size",
    "SHELLCODE_HEX": "shellcode_hex",
    "XOR_KEY": "shellcode_xor_key",
}


# ============================================================
# LỚP 3: Derived values — tính từ config
# ============================================================
def _compute_encoded_size(cfg: dict) -> int:
    """Size (bytes) của shellcode sau khi encode — dùng cho buffer allocation."""
    hex_data = cfg.get("shellcode_hex")
    if not hex_data or not isinstance(hex_data, str):
        # Fallback: dùng original size nếu không có shellcode
        return int(cfg.get("original_shellcode_size", 0))

    # Handle C++ array format: "0x00, 0x01, 0x02" -> "000102"
    # Handle pure hex format: "000102" -> "000102"
    cleaned_hex = hex_data.replace("0x", "").replace(", ", "").replace(",", "").replace(" ", "")

    try:
        raw_bytes = bytes.fromhex(cleaned_hex)
    except ValueError:
        # Invalid hex string, fallback to original size
        log.warning("Invalid shellcode_hex format, using original_shellcode_size")
        return int(cfg.get("original_shellcode_size", 0))

    raw_size = len(raw_bytes)

    # Nếu entropy_encoded=True, ước tính overhead
    if cfg.get("entropy_encoded"):
        # Entropy encoding: 4-byte chunks + 2 null bytes per chunk
        buff_size = cfg.get("buff_size", 4)
        null_bytes = cfg.get("null_bytes", 2)
        chunk_count = (raw_size + buff_size - 1) // buff_size
        return raw_size + (chunk_count * null_bytes)

    return raw_size


def _compute_original_size(cfg: dict) -> int:
    return int(cfg.get("original_shellcode_size", 0))


DERIVED_COMPUTERS = {
    "encoded_size": _compute_encoded_size,
    "ENCODED_SIZE": _compute_encoded_size,
    "ORIGINAL_SIZE": _compute_original_size,
}


# ============================================================
# Builder
# ============================================================
class RenderContextBuilder:
    """Xây dựng context đầy đủ cho mọi snippet.

    Thứ tự ưu tiên (sau ghi đè trước):
      1. TEMPLATE_CONSTANTS      (fallback cuối cùng)
      2. config                  (từ Planner)
      3. EXPLICIT_ALIASES        (map tên)
      4. Auto UPPER_CASE aliases (buff_size -> BUFF_SIZE)
      5. Derived values          (encoded_size, ORIGINAL_SIZE)
      6. selected_tactics        (slot_1, slot_2, ...)
    """

    @classmethod
    def build(
        cls,
        config: dict,
        selected_tactics: dict,
    ) -> dict:
        ctx: dict = {}

        # 1. Constants mặc định
        ctx.update(TEMPLATE_CONSTANTS)

        # 2. Config từ Planner
        ctx.update(config)

        # Helper to get config value from root or profile dicts
        def get_cfg_val(key):
            if key in config:
                return config[key]
            for p in ("static_profile", "dynamic_profile", "supporting_profile"):
                if isinstance(config.get(p), dict) and key in config[p]:
                    return config[p][key]
            return None

        # 2.5. Flatten nested profile dicts (static_profile, dynamic_profile, supporting_profile)
        # Config values overwrite defaults
        for profile_key in ["static_profile", "dynamic_profile", "supporting_profile"]:
            if profile_key in config and isinstance(config[profile_key], dict):
                for k, v in config[profile_key].items():
                    ctx[k] = v

        # 3. Explicit aliases (ghi đè nếu có trong config hoặc nested profiles)
        for snippet_var, config_key in EXPLICIT_ALIASES.items():
            val = get_cfg_val(config_key)
            if val is not None:
                ctx[snippet_var] = val

        # 4. Auto UPPER_CASE aliases cho mọi key snake_case
        cls._add_auto_upper_aliases(ctx, config)

        # 5. Derived values
        for name, computer in DERIVED_COMPUTERS.items():
            try:
                ctx[name] = computer(config)
            except Exception as e:
                log.error(
                    "Failed to compute derived value %s: %s", name, e
                )
                ctx[name] = 0

        # 6. Slot params
        ctx.update(selected_tactics)

        return ctx

    @staticmethod
    def _add_auto_upper_aliases(ctx: dict, config: dict = None) -> None:
        """Với mọi key snake_case, thêm biến thể UPPER_CASE."""
        for key in list(ctx.keys()):
            if not isinstance(key, str):
                continue
            if "_" not in key or not key.islower():
                continue
            upper = key.upper()
            if (config and key in config) or upper not in ctx:
                ctx[upper] = ctx[key]
