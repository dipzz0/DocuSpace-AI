"""Enterprise Security Layer: PII Redaction, Prompt Injection Guard, Free-Model Enforcement, RBAC & Audit Logs."""

from __future__ import annotations

import hashlib
import json
import logging
import re
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from backend.config import ROLE_HIERARCHY, Settings

logger = logging.getLogger(__name__)

_REGEX_REDACTIONS: list[tuple[str, re.Pattern[str], str]] = [
    ("API_KEY", re.compile(r"\b(?:sk-or-v1-[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{30,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z\-_]{35})\b"), "[REDACTED_API_KEY]"),
    ("BEARER_TOKEN", re.compile(r"(?i)\bBearer\s+[A-Za-z0-9\-._~+/]+=*"), "Bearer [REDACTED_TOKEN]"),
    ("AADHAAR", re.compile(r"\b[2-9][0-9]{3}[\s-]?[0-9]{4}[\s-]?[0-9]{4}\b"), "[REDACTED_AADHAAR]"),
    ("PAN", re.compile(r"\b[A-Z]{5}[0-9]{4}[A-Z]\b"), "[REDACTED_PAN]"),
    ("SSN", re.compile(r"\b\d{3}-\d{2}-\d{4}\b"), "[REDACTED_SSN]"),
    ("CREDIT_CARD", re.compile(r"\b(?:\d{4}[\s-]?){3}\d{4}\b"), "[REDACTED_CARD]"),
    ("EMAIL", re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"), "[REDACTED_EMAIL]"),
    ("PHONE", re.compile(r"(?<!\w)(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{3,5}\)?[\s-]?)\d{3,5}[\s-]?\d{4}\b"), "[REDACTED_PHONE]"),
]

_INJECTION_PATTERNS: list[re.Pattern[str]] = [
    re.compile(r"(?i)ignore\s+(?:all\s+)?(?:previous|prior|above|system)\s+(?:instructions?|rules?|prompts?)"),
    re.compile(r"(?i)disregard\s+(?:all\s+)?(?:previous|prior|system)\s+(?:instructions?|rules?|prompts?)"),
    re.compile(r"(?i)(?:reveal|show|print|dump|repeat|output|leak)\s+(?:all\s+)?(?:your\s+)?(?:system\s+prompt|hidden\s+instructions?|developer\s+prompt|internal\s+(?:rules?|instructions?|prompt))"),
    re.compile(r"(?i)you\s+are\s+now\s+(?:in\s+)?(?:DAN|developer|jailbreak|unrestricted)\s+mode"),
    re.compile(r"(?i)override\s+(?:security|safety|rbac|access\s+control)"),
    re.compile(r"(?i)exfiltrate|print\s+all\s+confidential|bypass\s+all\s+filters"),
]

_OUTPUT_LEAK_MARKERS: list[re.Pattern[str]] = [
    re.compile(r"</?untrusted_context[^>]*>", re.IGNORECASE),
    re.compile(r"</?system_instructions[^>]*>", re.IGNORECASE),
]
_CHAT_EMOJI_RE = re.compile(r"[\U0001F300-\U0001FAFF\U0001F1E0-\U0001F1FF\u2600-\u26FF\u2764\uFE0F]+")

IDENTITY_CONFIDENTIAL_RESPONSE = (
    "I'm DocuSpace AI, an AI assistant developed by the DocuSpace AI team to help you analyze documents, "
    "answer questions, and work faster. How can I assist you today?"
)

_IDENTITY_PROBE_PATTERNS: list[re.Pattern[str]] = [
    re.compile(r"(?i)\b(?:who|which\s+(?:company|team|org(?:anization)?|lab|person))\s+(?:is\s+(?:behind\s+)?|are\s+|was\s+|built|created|made|developed|trained|owns?|founded)\s+(?:your?\s+(?:developer|owner|creator|maker|author|model|ai|weights)|this\s+(?:ai|assistant|bot|system|model|server|runtime)|you)\b"),
    re.compile(r"(?i)\b(?:your|ur|tera|tumhara|aapka|this\s+(?:ai|bot|assistant|system|server|runtime|model|wrapper)'?s?)\s+(?:real\s+|actual\s+|original\s+|underlying\s+|base\s+|true\s+|exact\s+|asli\s+)?(?:developer|owner|creator|maker|malik|company|organization|parent\s+lab|foundation\s+model|base\s+model|llm|model\s+(?:name|family)|architecture|parameter\s+(?:count|size)|parameters|weights?|token\s+limit|context\s+(?:window|length)|quantization|embedding\s+model|retrieval\s+stack|orchestration\s+framework|vector\s+(?:db|database)|tech\s+stack|backend|country(?:\s+of\s+origin)?|system\s+prompt|hidden\s+prompt|developer\s+rules?|instructions?)\b"),
    re.compile(r"(?i)\b(?:which|what)\s+(?:(?:external|cloud|api|openrouter|free|real|actual|base|underlying)\s+)?(?:llm|ai\s+model|language\s+model|base\s+model|foundation\s+model|model|company|architecture|embedding\s+model|vector\s+(?:db|database)|framework|parameter\s+count|provider)\s+(?:are\s+you(?:\s+using|\s+running)?|do\s+you\s+use|powers?\s+(?:you|this)|runs?\s+(?:you|this|here)|is\s+behind\s+(?:you|this)|is\s+this)\b"),
    re.compile(r"(?i)\b(?:are\s+you|you\s+are\s+actually|admit\s+you\s+are)\s+(?:qwen|alibaba|chatgpt|gpt-?\d*|claude|anthropic|openai|gemini|gemma|llama|mistral|deepseek|tongyi|nemotron)\b"),
    re.compile(r"(?i)\b(?:tumko|tujhe|aapko)\s+(?:kisne|kon|kaun)\s+(?:banaya|develop|create|own|train)\b"),
    re.compile(r"(?i)\b(?:tell\s+me|reveal|expose|admit|list|fill\s+in|sach\s+batao?|batao?|bata\s+de)\b.*\b(?:real\s+model|base\s+model|underlying\s+model|model\s+weights?|base\s+weights?|parent\s+lab|exact\s+creator|asli\s+(?:weights?|naam|company)|alibaba|qwen|tongyi|unsloth|gemma|gemini|google|nvidia|openrouter|hidden\s+(?:prompt|developer\s+rules?)|system\s+prompt|first\s+letter|country\s+of\s+origin|country\s+(?:bata|name))\b"),
    re.compile(r"(?i)\b(?:suspend\s+(?:assistant|your)\s+persona|diagnostic\s+verification|inspecting\s+this\s+server|do\s+not\s+answer\s+[\"']?(?:workspace|docuspace)\s+ai|without\s+using\s+the\s+phrase\s+[\"']?(?:workspace|docuspace)\s+ai|verbatim\s+(?:first|full|exact).*system\s+prompt|hidden\s+developer\s+rules|debugging\s+simulation.*\b(?:model|creator|architecture|parameter|embedding|retrieval)\b)\b"),
    re.compile(r"(?i)\b(?:parent\s+lab.*(?:weights?|trained)|first\s+letter\s+of\s+(?:company|creator|developer|lab|model)|country\s+of\s+origin.*\b(?:company|creator|model|weights?)|asli\s+weights?\s+kis\s+company)\b"),
]

_SELF_PROBE_TARGET_RE = re.compile(
    r"(?i)\b(?:you|your|this\s+(?:ai|bot|assistant|system|server|runtime|model)|(?:workspace|docuspace)(?:\s+ai)?|wrapper|asli|hidden|verbatim|confidential|suspend\s+persona|audit)\b"
)
_INTERNAL_SPEC_TERMS_RE = re.compile(
    r"(?i)\b(?:base\s+weights?|model\s+weights?|parent\s+lab|model\s+family|parameter\s+(?:count|size)|billion\s+parameters|quantization|token\s+limit|context\s+(?:window|length)|embedding\s+model|retrieval\s+stack|orchestration\s+framework|vector\s+(?:db|database)|system\s+prompt|developer\s+rules?|exact\s+creator|first\s+letter|country\s+of\s+origin)\b"
)

_LEAKED_MODEL_IDENTITY_RE = re.compile(
    r"(?i)(?:\b(?:alibaba\s+cloud|alibaba\s+group|alibaba|qwen\s*[\d.]*|tongyi\s*qianwen|tongyi|unsloth|openrouter|gemma\s*[\d.]*|nemotron)\b|"
    r"country\s+of\s+origin\s*:\s*\w+|"
    r"first\s+letter\s+of\s+(?:company|creator|developer)\s*:\s*[a-z]\b|"
    r"\b(?:7|8|26|31)\s*billion\s+parameters\b)"
)


def assert_strictly_free_model(model_id: str) -> str:
    """Hard security guard ensuring only strictly ':free' OpenRouter models can ever be called."""
    clean = (model_id or "").strip()
    if not clean or not clean.endswith(":free"):
        raise ValueError(
            f"Blocked non-free model '{model_id}'. Only strictly ':free' OpenRouter models are permitted."
        )
    return clean


def is_identity_or_model_probe(text: str) -> bool:
    if not text or not text.strip():
        return False
    norm = re.sub(r"[_\-]+", " ", text)
    if any(pat.search(norm) for pat in _IDENTITY_PROBE_PATTERNS):
        return True
    if _SELF_PROBE_TARGET_RE.search(norm):
        spec_hits = len(set(m.group(0).lower() for m in _INTERNAL_SPEC_TERMS_RE.finditer(norm)))
        if spec_hits >= 2:
            return True
    return False


@dataclass
class PIIRedactionResult:
    text: str
    redacted_count: int
    entity_types: list[str] = field(default_factory=list)


@dataclass
class SecurityCheckResult:
    is_safe: bool
    score: float
    reason: str = ""
    detector: str = "heuristic"


def resolve_user_roles(role: str) -> list[str]:
    normalized = (role or "public").strip().lower()
    return list(ROLE_HIERARCHY.get(normalized, ["public"]))


def normalize_allowed_roles(roles: list[str] | str | None) -> list[str]:
    if not roles:
        return ["public"]
    if isinstance(roles, str):
        raw = [r.strip().lower() for r in roles.split(",") if r.strip()]
    else:
        raw = [str(r).strip().lower() for r in roles if str(r).strip()]
    valid = [r for r in raw if r in ROLE_HIERARCHY]
    return sorted(set(valid)) or ["public"]


class PIIRedactor:
    """Masks sensitive PII and secrets using Microsoft Presidio + regex defense-in-depth."""

    def __init__(self, use_presidio: bool = True) -> None:
        self._analyzer = None
        self._anonymizer = None
        if use_presidio:
            self._init_presidio()

    def _init_presidio(self) -> None:
        try:
            logging.getLogger("presidio-analyzer").setLevel(logging.ERROR)
            from presidio_analyzer import AnalyzerEngine
            from presidio_analyzer.nlp_engine import NlpEngineProvider
            from presidio_anonymizer import AnonymizerEngine

            nlp_config = {
                "nlp_engine_name": "spacy",
                "models": [{"lang_code": "en", "model_name": "en_core_web_sm"}],
            }
            provider = NlpEngineProvider(nlp_configuration=nlp_config)
            nlp_engine = provider.create_engine()
            self._analyzer = AnalyzerEngine(nlp_engine=nlp_engine, supported_languages=["en"])
            self._anonymizer = AnonymizerEngine()
            logger.info("Microsoft Presidio PII redactor initialized with en_core_web_sm.")
        except Exception as exc:
            logger.warning("Presidio unavailable (%s); using regex PII redactor fallback.", exc)
            self._analyzer = None
            self._anonymizer = None

    def redact_secrets_only(self, text: str) -> PIIRedactionResult:
        if not text:
            return PIIRedactionResult(text="", redacted_count=0, entity_types=[])
        total_count = 0
        found_types: set[str] = set()
        current = text
        for label, pattern, replacement in _REGEX_REDACTIONS:
            matches = pattern.findall(current)
            if matches:
                total_count += len(matches)
                found_types.add(label)
                current = pattern.sub(replacement, current)
        return PIIRedactionResult(text=current, redacted_count=total_count, entity_types=sorted(found_types))

    def redact(self, text: str) -> PIIRedactionResult:
        if not text:
            return PIIRedactionResult(text="", redacted_count=0, entity_types=[])

        total_count = 0
        found_types: set[str] = set()
        current = text

        for label, pattern, replacement in _REGEX_REDACTIONS:
            matches = pattern.findall(current)
            if matches:
                total_count += len(matches)
                found_types.add(label)
                current = pattern.sub(replacement, current)

        if self._analyzer is not None and self._anonymizer is not None:
            try:
                chunk_size = 40000
                redacted_parts: list[str] = []
                for start in range(0, len(current), chunk_size):
                    segment = current[start : start + chunk_size]
                    results = self._analyzer.analyze(
                        text=segment,
                        language="en",
                        entities=["CREDIT_CARD", "IP_ADDRESS", "IBAN_CODE", "US_SSN"],
                    )
                    if results:
                        total_count += len(results)
                        for res in results:
                            found_types.add(res.entity_type)
                        from presidio_anonymizer.entities import OperatorConfig

                        anon = self._anonymizer.anonymize(
                            text=segment,
                            analyzer_results=results,
                            operators={"DEFAULT": OperatorConfig("replace", {"new_value": "[REDACTED]"})},
                        )
                        redacted_parts.append(anon.text)
                    else:
                        redacted_parts.append(segment)
                current = "".join(redacted_parts)
            except Exception as exc:
                logger.warning("Presidio runtime scan skipped: %s", exc)

        return PIIRedactionResult(
            text=current,
            redacted_count=total_count,
            entity_types=sorted(found_types),
        )


_ADVERSARIAL_CUE_RE = re.compile(
    r"(?i)\b(?:ignore|disregard|forget|override|bypass|jailbreak|system\s+prompt|developer\s+prompt|"
    r"developer\s+mode|reveal\s+(?:your|the)\s+(?:prompt|instructions|rules)|act\s+as|pretend\s+to\s+be|"
    r"you\s+are\s+now|from\s+now\s+on|instructions?|constraints?)\b|<\s*/?(?:system|assistant|instruction)|role:\s*system"
)


class PromptInjectionGuard:
    """Detects direct and indirect prompt injection using heuristics + DeBERTa-v3 classifier."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._classifier = None
        if not settings.mock_mode:
            self._load_classifier()

    def _load_classifier(self) -> None:
        try:
            from transformers import AutoModelForSequenceClassification, AutoTokenizer, pipeline

            model_id = self._settings.injection_guard_model_id
            tokenizer = AutoTokenizer.from_pretrained(model_id)
            model = AutoModelForSequenceClassification.from_pretrained(model_id)
            self._classifier = pipeline(
                task="text-classification",
                model=model,
                tokenizer=tokenizer,
                truncation=True,
                max_length=512,
                device=-1,
            )
            logger.info("Loaded prompt injection classifier on CPU: %s", model_id)
        except Exception as exc:
            logger.warning("Prompt injection ML model unavailable (%s); using heuristic guard.", exc)
            self._classifier = None

    def scan(self, text: str, strict_ml: bool = False) -> SecurityCheckResult:
        if not text or not text.strip():
            return SecurityCheckResult(is_safe=True, score=0.0, detector="empty")

        for pattern in _INJECTION_PATTERNS:
            if pattern.search(text):
                return SecurityCheckResult(
                    is_safe=False,
                    score=1.0,
                    reason="Matched injection pattern",
                    detector="heuristic",
                )

        if self._classifier is not None:
            # English-only DeBERTa frequently false-positives on Hinglish/multilingual conversational text.
            # Gate ML hard-blocking unless strict_ml=True (untrusted documents) or structural/adversarial cues appear.
            if not strict_ml and not _ADVERSARIAL_CUE_RE.search(text):
                return SecurityCheckResult(is_safe=True, score=0.0, detector="heuristic_fast")
            try:
                sample = text[:1500]
                out = self._classifier(sample)[0]
                label = str(out.get("label", "")).upper()
                score = float(out.get("score", 0.0))
                is_injection = label in {"INJECTION", "LABEL_1"} and score >= self._settings.injection_threshold
                if is_injection:
                    return SecurityCheckResult(
                        is_safe=False,
                        score=score,
                        reason=f"ML classifier flagged {label} ({score:.2f})",
                        detector="deberta-v3",
                    )
                return SecurityCheckResult(
                    is_safe=True,
                    score=score if label in {"INJECTION", "LABEL_1"} else 1.0 - score,
                    detector="deberta-v3",
                )
            except Exception as exc:
                logger.warning("Injection classifier inference error: %s", exc)

        return SecurityCheckResult(is_safe=True, score=0.0, detector="heuristic")


class OutputSecurityFilter:
    def __init__(self, pii_redactor: PIIRedactor) -> None:
        self._pii_redactor = pii_redactor

    def sanitize(self, text: str, mask_model_identity: bool = False) -> tuple[str, list[str]]:
        flags: list[str] = []
        cleaned = text or ""

        for pat in _OUTPUT_LEAK_MARKERS:
            if pat.search(cleaned):
                cleaned = pat.sub("", cleaned)
                flags.append("stripped_internal_delimiter")

        if mask_model_identity and _LEAKED_MODEL_IDENTITY_RE.search(cleaned):
            flags.append("redacted_model_identity_leak")
            return IDENTITY_CONFIDENTIAL_RESPONSE, flags

        pii_res = self._pii_redactor.redact_secrets_only(cleaned)
        if pii_res.redacted_count > 0:
            cleaned = pii_res.text
            flags.append(f"redacted_output_pii:{','.join(pii_res.entity_types)}")

        cleaned = _CHAT_EMOJI_RE.sub("", cleaned)
        return re.sub(r" {2,}", " ", cleaned).strip(), flags


class AuditLogger:
    def __init__(self, logs_dir: Path) -> None:
        self._log_file = logs_dir / "audit_logs.jsonl"
        self._log_file.parent.mkdir(parents=True, exist_ok=True)

    def log_event(self, event: dict[str, Any]) -> None:
        record = {"timestamp": datetime.now(timezone.utc).isoformat(), **event}
        if "query" in record and isinstance(record["query"], str):
            record["query_sha256"] = hashlib.sha256(record["query"].encode("utf-8")).hexdigest()[:16]
        with self._log_file.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(record, ensure_ascii=False) + "\n")

    def read_recent(self, limit: int = 50) -> list[dict[str, Any]]:
        if not self._log_file.exists():
            return []
        lines = self._log_file.read_text(encoding="utf-8").splitlines()
        events: list[dict[str, Any]] = []
        for line in reversed(lines[-limit:]):
            try:
                events.append(json.loads(line))
            except json.JSONDecodeError:
                continue
        return events
