"""Configuration validation for AI-WATF."""

import os
import sys
import logging
from pathlib import Path
from dotenv import load_dotenv

logger = logging.getLogger(__name__)


class ConfigValidationError(Exception):
    """Raised when configuration validation fails."""
    pass


def validate_env_file(env_path: str = ".env") -> dict:
    """
    Validate .env file and check required environment variables.

    Args:
        env_path: Path to .env file

    Returns:
        Dictionary of validated environment variables

    Raises:
        ConfigValidationError: If validation fails
    """
    # Load .env file
    env_file = Path(env_path)
    if not env_file.exists():
        raise ConfigValidationError(
            f".env file not found at {env_file.absolute()}. "
            "Please create .env file based on .env.example"
        )

    load_dotenv(env_path)

    # Required variables for dry-run mode
    required_dry_run = [
        "OLLAMA_BASE_URL",
        "OLLAMA_TIMEOUT",
    ]

    # Required variables for live mode
    required_live = [
        "OLLAMA_BASE_URL",
        "OLLAMA_TIMEOUT",
    ]

    # Optional for live mode (only required if not using mocks)
    optional_live = [
        "WAZUH_INDEXER_URL",
        "WAZUH_USERNAME",
        "WAZUH_PASSWORD",
        "WAZUH_AGENT_ID",
        "WINDOWS_VM_HOST",
        "WINDOWS_VM_PORT",
        "WINDOWS_VM_USER",
        "WINDOWS_VM_PASSWORD",
        "KALI_HOST",
        "KALI_PORT",
        "KALI_SSH_HOST",
        "KALI_SSH_PORT",
        "KALI_SSH_USER",
        "KALI_SSH_PASSWORD",
    ]

    # Check .env file exists and is not empty
    if os.path.getsize(env_path) == 0:
        raise ConfigValidationError(
            f".env file is empty at {env_file.absolute()}. "
            "Please configure environment variables based on .env.example"
        )

    # Collect all env vars
    env_vars = {}
    errors = []

    # Check required dry-run variables
    for var in required_dry_run:
        value = os.getenv(var)
        if not value:
            errors.append(f"Missing required variable: {var}")
        else:
            env_vars[var] = value

    # Validate OLLAMA_BASE_URL format
    if "OLLAMA_BASE_URL" in env_vars:
        ollama_url = env_vars["OLLAMA_BASE_URL"]
        if not ollama_url.startswith(("http://", "https://")):
            errors.append(f"OLLAMA_BASE_URL must start with http:// or https://, got: {ollama_url}")

    # Validate OLLAMA_TIMEOUT is numeric
    if "OLLAMA_TIMEOUT" in env_vars:
        try:
            timeout = int(env_vars["OLLAMA_TIMEOUT"])
            if timeout <= 0:
                errors.append(f"OLLAMA_TIMEOUT must be positive, got: {timeout}")
        except ValueError:
            errors.append(f"OLLAMA_TIMEOUT must be numeric, got: {env_vars['OLLAMA_TIMEOUT']}")

    # If live mode, check additional variables
    mode = os.getenv("MODE", "dry-run")
    if mode == "live":
        for var in required_live:
            if var not in env_vars:
                errors.append(f"Missing required variable for live mode: {var}")

        # Optional live variables (only warn if missing)
        for var in optional_live:
            value = os.getenv(var)
            if value:
                env_vars[var] = value
            else:
                logger.warning(f"{var} not set for live mode - using mocks")

        # Validate WAZUH_INDEXER_URL format if provided
        if "WAZUH_INDEXER_URL" in env_vars:
            wazuh_url = env_vars["WAZUH_INDEXER_URL"]
            if wazuh_url and not wazuh_url.startswith(("http://", "https://")):
                errors.append(f"WAZUH_INDEXER_URL must start with http:// or https://, got: {wazuh_url}")

    # Check model configurations (only TACTIC_SELECTOR_MODEL is needed)
    model_vars = [
        "TACTIC_SELECTOR_MODEL",
    ]

    for var in model_vars:
        value = os.getenv(var)
        if value:
            env_vars[var] = value
        else:
            # Warning only, not error (may use defaults)
            logger.warning(f"{var} not set, will use default value")

    # If errors found, raise exception
    if errors:
        error_msg = "Configuration validation failed:\n" + "\n".join(f"  - {e}" for e in errors)
        raise ConfigValidationError(error_msg)

    return env_vars


def validate_knowledge_store(knowledge_dir: str = "knowledge_store") -> bool:
    """
    Validate knowledge store directory and required files.

    Args:
        knowledge_dir: Path to knowledge store directory

    Returns:
        True if validation passes

    Raises:
        ConfigValidationError: If validation fails
    """
    knowledge_path = Path(knowledge_dir)

    if not knowledge_path.exists():
        raise ConfigValidationError(
            f"Knowledge store directory not found: {knowledge_path.absolute()}"
        )

    # Required skill files
    required_skills = [
        "static_evasion.json",
        "etw_patching.json",
        "amsi_bypass.json",
        "syscall_execution.json",
        "process_injection.json",
        "c2_evasion_profile.json",
    ]

    missing_files = []
    for skill_file in required_skills:
        skill_path = knowledge_path / skill_file
        if not skill_path.exists():
            missing_files.append(skill_file)

    if missing_files:
        raise ConfigValidationError(
            f"Missing required knowledge files:\n" +
            "\n".join(f"  - {f}" for f in missing_files)
        )

    return True


def validate_templates(templates_dir: str = "templates/cpp") -> bool:
    """
    Validate templates directory and required files.

    Args:
        templates_dir: Path to templates directory

    Returns:
        True if validation passes

    Raises:
        ConfigValidationError: If validation fails
    """
    templates_path = Path(templates_dir)

    if not templates_path.exists():
        raise ConfigValidationError(
            f"Templates directory not found: {templates_path.absolute()}"
        )

    # Required template files (slot-based architecture)
    required_templates = [
        "base_slot_template.cpp.j2",
        "common_utils.cpp.j2",
    ]

    missing_files = []
    for template_file in required_templates:
        template_path = templates_path / template_file
        if not template_path.exists():
            missing_files.append(template_file)

    if missing_files:
        raise ConfigValidationError(
            f"Missing required template files:\n" +
            "\n".join(f"  - {f}" for f in missing_files)
        )

    return True


def validate_all(mode: str = "dry-run") -> dict:
    """
    Validate all configuration components.

    Args:
        mode: Execution mode (dry-run or live)

    Returns:
        Dictionary of validated environment variables

    Raises:
        ConfigValidationError: If any validation fails
    """
    # Set mode in environment
    os.environ["MODE"] = mode

    # Validate .env file
    env_vars = validate_env_file()

    # Knowledge store validation disabled (not used in current workflow)
    # validate_knowledge_store()

    # Validate templates
    validate_templates()

    return env_vars


if __name__ == "__main__":
    """Test configuration validation."""
    try:
        print("Validating configuration...")
        env_vars = validate_all(mode="dry-run")
        print("Configuration validation PASSED")
        print(f"OLLAMA_BASE_URL: {env_vars.get('OLLAMA_BASE_URL')}")
        print(f"OLLAMA_TIMEOUT: {env_vars.get('OLLAMA_TIMEOUT')}")
    except ConfigValidationError as e:
        print(f"Configuration validation FAILED:")
        print(str(e))
        sys.exit(1)
