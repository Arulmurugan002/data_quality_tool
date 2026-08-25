"""
constants.py
============
Single source of truth for all static data used across the DQT application.
Keywords, patterns, system notes, labels, colors — everything lives here.
"""

# =============================================================================
# QUALITY INDICATOR KEYWORDS (by category)
# =============================================================================
QUALITY_KEYWORDS: dict[str, list[str]] = {
    "resolution": [
        "resolution", "resolved", "fixed", "completed",
        "implemented", "deployed", "closed",
    ],
    "root_cause": [
        "root", "cause", "reason", "source", "origin",
        "trigger", "due to", "because",
    ],
    "action": [
        "updated", "configured", "installed", "removed",
        "modified", "changed",
    ],
    "validation": [
        "tested", "verified", "confirmed", "validated", "checked",
    ],
    "documentation": [
        "documented", "recorded", "logged", "noted",
    ],
    "communication": [
        "informed", "notified", "communicated", "contacted",
    ],
    "technical": [
        "restarted", "rebooted", "patched", "upgraded", "restored",
    ],
}

# Flattened set of all keywords for quick lookup
ALL_KEYWORDS: set[str] = set()
for _kw_list in QUALITY_KEYWORDS.values():
    ALL_KEYWORDS.update(_kw_list)

# =============================================================================
# SENTIMENT WORDS
# =============================================================================
POSITIVE_WORDS: set[str] = {
    "successful", "working", "resolved", "fixed", "completed", "good",
}

NEGATIVE_WORDS: set[str] = {
    "failed", "broken", "error", "issue", "problem", "critical",
}

NEUTRAL_WORDS: set[str] = {
    "updated", "modified", "configured", "analyzed", "documented",
}

# =============================================================================
# SYSTEM-CLOSED / AUTO-CLOSED NOTES
# =============================================================================
SYSTEM_NOTES: list[str] = [
    # English
    "closed by the caller",
    "closed by caller",
    "auto closed",
    "automatically closed",
    "closed by system",
    "closed by user",
    "caller closed",
    "resolved by caller",
    "autoresolved by flow",
    "access is provided",
    # Portuguese
    "fechado pelo autor da chamada",
    # German (clean + mojibake)
    "geschlossen von aufrufer",
    # Czech (clean + mojibake)
    "zavřeno podle volajícího",
    "zavå™eno podle volajã­cã­ho",
    "zav?eno podle volajcho",
    # French (clean + mojibake)
    "fermé par l'appelant",
    "ferm par l'appelant",
    "fermã© par l'appelant",
    # Swedish (clean + mojibake)
    "stängd av uppringare",
    "stã¤ngd av uppringare",
    "StÃ¤ngd av uppringare",
    "FermÃ© par l'appelant",
    # Spanish
    "cerrado por solicitante",
]

# Value in "Resolved by" column that indicates system closure
SYSTEM_ADMINISTRATOR: str = "system administrator"

# =============================================================================
# REOPEN PHRASES (used only when check_reopen_info feature is enabled)
# =============================================================================
REOPEN_PHRASES: list[str] = [
    "don't reopen",
    "do not reopen",
    "do not reopen the ticket",
    "don't reopen the ticket",
]

# =============================================================================
# ISSUE DETECTION REGEX PATTERNS
# =============================================================================
ISSUE_PATTERNS: dict[str, str] = {
    "generic": r"\b(done|ok|fixed|resolved|completed)\b$",
    "too_short": r"^[a-zA-Z\s]{1,8}$",
    "placeholder": r"(todo|tbd|xxx|\?\?\?|pending)",
    "single_word": r"^\w+$",
    "all_caps": r"^[A-Z\s]+$",
}

# =============================================================================
# QUALITY RATING SCALE (1-5)
# =============================================================================
RATING_LABELS: dict[int, str] = {
    1: "Very Poor",
    2: "Poor",
    3: "Fair",
    4: "Good",
    5: "Excellent",
}

# Score-to-rating thresholds (lower bound inclusive)
RATING_THRESHOLDS: list[tuple[float, int]] = [
    (0.80, 5),  # >= 0.80 -> Excellent
    (0.60, 4),  # >= 0.60 -> Good
    (0.40, 3),  # >= 0.40 -> Fair
    (0.20, 2),  # >= 0.20 -> Poor
    (0.00, 1),  # >= 0.00 -> Very Poor
]

# =============================================================================
# HISTOGRAM COLORS (mapped to quality ratings)
# =============================================================================
RATING_COLORS: dict[int, str] = {
    1: "#d32f2f",   # Red        - Very Poor
    2: "#ff9800",   # Orange     - Poor
    3: "#fbc02d",   # Yellow     - Fair
    4: "#4caf50",   # Green      - Good
    5: "#2e7d32",   # Dark Green - Excellent
}

# =============================================================================
# REOPEN INFO LABELS
# =============================================================================
REOPEN_INFORMED: str = "Informed"
REOPEN_NOT_INFORMED: str = "Not Informed"

# =============================================================================
# DEFAULT VALUES AND LIMITS
# =============================================================================
# Length assessment thresholds (word count based)
LENGTH_TOO_SHORT: int = 10
LENGTH_BRIEF: int = 15
LENGTH_OPTIMAL_MAX: int = 30
LENGTH_VERBOSE: int = 50

# Completeness thresholds
MIN_WORD_COUNT_FOR_COMPLETENESS: int = 5

# Grammar thresholds
MIN_LENGTH_FOR_END_PUNCTUATION: int = 10
MIN_LENGTH_FOR_CAPS_CHECK: int = 5
MIN_WORDS_FOR_DIVERSITY: int = 3
LOW_DIVERSITY_THRESHOLD: float = 0.7

# Needs improvement threshold (ratings below this)
NEEDS_IMPROVEMENT_THRESHOLD: int = 3