"""Self-contained configuration for DocuSpace AI Local (single-folder layout)."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import load_dotenv

PROJECT_ROOT: Path = Path(__file__).resolve().parent.parent
ENV_FILE: Path = PROJECT_ROOT / ".env"

if ENV_FILE.exists():
    load_dotenv(ENV_FILE, override=False)


def _default_workspace_dir() -> Path:
    env_dir = os.getenv("RAG_BASE_DIR")
    if env_dir:
        return Path(env_dir)
    return PROJECT_ROOT / "workspace"


def _default_models_dir() -> Path:
    env_dir = os.getenv("HF_HOME")
    if env_dir:
        return Path(env_dir)
    return PROJECT_ROOT / "models" / "hf_cache"


DEFAULT_FREE_TEXT_MODEL = "nvidia/nemotron-3.5-super-vl:free"
DEFAULT_FREE_VISION_MODEL = "nvidia/nemotron-3.5-super-vl:free"

CURATED_FREE_TEXT_MODELS: list[str] = [
    "nvidia/nemotron-3.5-super-vl:free",
    "nvidia/nemotron-3.5-lightning:free",
    "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
    "google/gemma-4-31b-it:free",
    "google/gemma-4-26b-a4b-it:free",
    "z-ai/glm-5.3:free",
]

CURATED_FREE_VISION_MODELS: list[str] = [
    "nvidia/nemotron-3.5-super-vl:free",
    "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
    "google/gemma-4-31b-it:free",
    "google/gemma-4-26b-a4b-it:free",
]

PROVIDER_SPECS: list[dict[str, object]] = [
    {
        "id": "openrouter",
        "name": "OpenRouter",
        "tier": "primary",
        "env_key": "OPENROUTER_API_KEY",
        "base_url": "https://openrouter.ai/api/v1",
        "protocol": "openrouter",
        "docs_url": "https://openrouter.ai/keys",
        "badge": "Free",
        "models": [],
    },
    {
        "id": "openai",
        "name": "ChatGPT",
        "tier": "primary",
        "env_key": "OPENAI_API_KEY",
        "base_url": "https://api.openai.com/v1",
        "protocol": "openai",
        "docs_url": "https://platform.openai.com/api-keys",
        "models": [
            {"id": "gpt-4o", "name": "ChatGPT", "context_length": 128000, "supports_vision": True},
            {"id": "gpt-4.1", "name": "GPT-4.1", "context_length": 1000000, "supports_vision": True},
            {"id": "gpt-4o-mini", "name": "GPT-4o Mini", "context_length": 128000, "supports_vision": True},
        ],
    },
    {
        "id": "gemini",
        "name": "Gemini",
        "tier": "primary",
        "env_key": "GEMINI_API_KEY",
        "base_url": "https://generativelanguage.googleapis.com/v1beta/openai",
        "protocol": "openai",
        "docs_url": "https://aistudio.google.com/apikey",
        "models": [
            {"id": "gemini-2.5-flash", "name": "Gemini 2.5 Flash", "context_length": 1000000, "supports_vision": True},
            {"id": "gemini-2.5-pro", "name": "Gemini 2.5 Pro", "context_length": 1000000, "supports_vision": True},
            {"id": "gemini-2.0-flash", "name": "Gemini 2.0 Flash", "context_length": 1000000, "supports_vision": True},
        ],
    },
    {
        "id": "anthropic",
        "name": "Claude",
        "tier": "primary",
        "env_key": "ANTHROPIC_API_KEY",
        "base_url": "https://api.anthropic.com/v1",
        "protocol": "anthropic",
        "docs_url": "https://console.anthropic.com/settings/keys",
        "models": [
            {"id": "claude-sonnet-4-20250514", "name": "Claude Sonnet 4", "context_length": 200000, "supports_vision": True},
            {"id": "claude-3-7-sonnet-latest", "name": "Claude 3.7 Sonnet", "context_length": 200000, "supports_vision": True},
            {"id": "claude-3-5-haiku-latest", "name": "Claude 3.5 Haiku", "context_length": 200000, "supports_vision": True},
        ],
    },
    {
        "id": "xai",
        "name": "Grok",
        "tier": "primary",
        "env_key": "XAI_API_KEY",
        "base_url": "https://api.x.ai/v1",
        "protocol": "openai",
        "docs_url": "https://console.x.ai",
        "models": [
            {"id": "grok-3", "name": "Grok 3", "context_length": 131072, "supports_vision": False},
            {"id": "grok-3-mini", "name": "Grok 3 Mini", "context_length": 131072, "supports_vision": False},
            {"id": "grok-2-vision-1212", "name": "Grok 2 Vision", "context_length": 32768, "supports_vision": True},
        ],
    },
    {
        "id": "qwen",
        "name": "Qwen",
        "tier": "more",
        "env_key": "DASHSCOPE_API_KEY",
        "base_url": "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
        "protocol": "openai",
        "docs_url": "https://bailian.console.alibabacloud.com",
        "models": [
            {"id": "qwen-max", "name": "Qwen Max", "context_length": 131072, "supports_vision": False},
            {"id": "qwen-plus", "name": "Qwen Plus", "context_length": 131072, "supports_vision": False},
            {"id": "qwen-turbo", "name": "Qwen Turbo", "context_length": 1000000, "supports_vision": False},
            {"id": "qwen-vl-max", "name": "Qwen VL Max", "context_length": 32768, "supports_vision": True},
        ],
    },
    {
        "id": "kimi",
        "name": "Kimi",
        "tier": "more",
        "env_key": "MOONSHOT_API_KEY",
        "base_url": "https://api.moonshot.ai/v1",
        "protocol": "openai",
        "docs_url": "https://platform.moonshot.ai/console/api-keys",
        "models": [
            {"id": "moonshot-v1-128k", "name": "Kimi 128k", "context_length": 128000, "supports_vision": False},
            {"id": "moonshot-v1-32k", "name": "Kimi 32k", "context_length": 32000, "supports_vision": False},
            {"id": "moonshot-v1-8k", "name": "Kimi 8k", "context_length": 8000, "supports_vision": False},
        ],
    },
    {
        "id": "perplexity",
        "name": "Perplexity",
        "tier": "more",
        "env_key": "PERPLEXITY_API_KEY",
        "base_url": "https://api.perplexity.ai",
        "protocol": "openai",
        "docs_url": "https://www.perplexity.ai/settings/api",
        "models": [
            {"id": "sonar-pro", "name": "Sonar Pro", "context_length": 200000, "supports_vision": False},
            {"id": "sonar", "name": "Sonar", "context_length": 128000, "supports_vision": False},
            {"id": "sonar-reasoning-pro", "name": "Sonar Reasoning Pro", "context_length": 128000, "supports_vision": False},
        ],
    },
    {
        "id": "minimax",
        "name": "Minimax",
        "tier": "more",
        "env_key": "MINIMAX_API_KEY",
        "base_url": "https://api.minimax.io/v1",
        "protocol": "openai",
        "docs_url": "https://platform.minimax.io",
        "models": [
            {"id": "MiniMax-Text-01", "name": "MiniMax Text 01", "context_length": 1000000, "supports_vision": False},
            {"id": "MiniMax-M1", "name": "MiniMax M1", "context_length": 1000000, "supports_vision": False},
        ],
    },
    {
        "id": "mistral",
        "name": "Mistral AI",
        "tier": "more",
        "env_key": "MISTRAL_API_KEY",
        "base_url": "https://api.mistral.ai/v1",
        "protocol": "openai",
        "docs_url": "https://console.mistral.ai/api-keys",
        "models": [
            {"id": "mistral-large-latest", "name": "Mistral Large", "context_length": 128000, "supports_vision": False},
            {"id": "mistral-small-latest", "name": "Mistral Small", "context_length": 128000, "supports_vision": False},
            {"id": "pixtral-large-latest", "name": "Pixtral Large Vision", "context_length": 128000, "supports_vision": True},
        ],
    },
    {
        "id": "glm",
        "name": "GLM",
        "tier": "more",
        "env_key": "ZHIPU_API_KEY",
        "base_url": "https://open.bigmodel.cn/api/paas/v4",
        "protocol": "openai",
        "docs_url": "https://open.bigmodel.cn/usercenter/apikeys",
        "models": [
            {"id": "glm-4-plus", "name": "GLM-4 Plus", "context_length": 128000, "supports_vision": False},
            {"id": "glm-4-flash", "name": "GLM-4 Flash", "context_length": 128000, "supports_vision": False},
            {"id": "glm-4v-plus", "name": "GLM-4V Plus Vision", "context_length": 32768, "supports_vision": True},
        ],
    },
]

PROVIDER_MAP: dict[str, dict[str, object]] = {str(p["id"]): p for p in PROVIDER_SPECS}


def _resolve_local_model(env_var: str, local_subdir: str, hf_fallback: str) -> str:
    env_val = os.getenv(env_var, "").strip()
    if env_val:
        return env_val
    local_path = PROJECT_ROOT / "models" / local_subdir
    if local_path.exists() and (local_path / "config.json").exists():
        return str(local_path)
    return hf_fallback


@dataclass(frozen=True)
class Settings:
    """Application settings strictly rooted inside DocuSpace_AI_Local."""

    project_root: Path = PROJECT_ROOT
    base_dir: Path = field(default_factory=_default_workspace_dir)

    # Local CPU-friendly open-source models (loaded directly from ./models when cached)
    embedding_model_id: str = field(
        default_factory=lambda: _resolve_local_model("RAG_EMBED_MODEL", "bge-base-en-v1.5", "BAAI/bge-base-en-v1.5")
    )
    reranker_model_id: str = field(
        default_factory=lambda: _resolve_local_model("RAG_RERANK_MODEL", "bge-reranker-base", "BAAI/bge-reranker-base")
    )
    injection_guard_model_id: str = field(
        default_factory=lambda: _resolve_local_model(
            "RAG_GUARD_MODEL", "deberta-v3-prompt-injection", "protectai/deberta-v3-base-prompt-injection-v2"
        )
    )

    # Multi-provider LLM & Vision settings (OpenRouter Free + Direct Provider APIs)
    text_provider: str = os.getenv("TEXT_PROVIDER", "openrouter").strip().lower() or "openrouter"
    vision_provider: str = os.getenv("VISION_PROVIDER", "openrouter").strip().lower() or "openrouter"
    openrouter_api_key: str = os.getenv("OPENROUTER_API_KEY", "").strip()
    openrouter_base_url: str = os.getenv("OPENROUTER_BASE_URL", "https://openrouter.ai/api/v1").rstrip("/")
    llm_model_id: str = os.getenv("OPENROUTER_TEXT_MODEL", DEFAULT_FREE_TEXT_MODEL).strip()
    vlm_model_id: str = os.getenv("OPENROUTER_VISION_MODEL", DEFAULT_FREE_VISION_MODEL).strip()

    # Retrieval & anti-hallucination thresholds
    dense_top_k: int = int(os.getenv("RAG_DENSE_TOP_K", "18"))
    bm25_top_k: int = int(os.getenv("RAG_BM25_TOP_K", "18"))
    rrf_top_k: int = int(os.getenv("RAG_RRF_TOP_K", "15"))
    rerank_top_k: int = int(os.getenv("RAG_RERANK_TOP_K", "5"))
    rerank_min_score: float = float(os.getenv("RAG_RERANK_MIN_SCORE", "0.06"))
    injection_threshold: float = float(os.getenv("RAG_INJECTION_THRESHOLD", "0.85"))
    max_context_chars: int = int(os.getenv("RAG_MAX_CONTEXT_CHARS", "12000"))

    # Chunking parameters (Parent-Child small-to-big)
    parent_chunk_chars: int = int(os.getenv("RAG_PARENT_CHUNK_CHARS", "1400"))
    parent_overlap_chars: int = int(os.getenv("RAG_PARENT_OVERLAP_CHARS", "200"))
    child_chunk_chars: int = int(os.getenv("RAG_CHILD_CHUNK_CHARS", "480"))
    child_overlap_chars: int = int(os.getenv("RAG_CHILD_OVERLAP_CHARS", "80"))

    # Generation parameters
    max_new_tokens: int = int(os.getenv("RAG_MAX_NEW_TOKENS", "1024"))
    rag_temperature: float = 0.0
    chat_temperature: float = 0.6

    # Upload security limits
    max_file_size_mb: int = int(os.getenv("RAG_MAX_FILE_SIZE_MB", "50"))
    collection_name: str = os.getenv("RAG_COLLECTION_NAME", "docuspace_local_docs_v1")

    # Testing / offline mock mode
    mock_mode: bool = os.getenv("RAG_MOCK_MODE", "0") == "1"

    @property
    def models_dir(self) -> Path:
        return _default_models_dir()

    @property
    def docling_models_dir(self) -> Path:
        return self.project_root / "models" / "docling_models"

    @property
    def docs_dir(self) -> Path:
        return self.base_dir / "docs"

    @property
    def qdrant_dir(self) -> Path:
        return self.base_dir / "qdrant_db"

    @property
    def bm25_dir(self) -> Path:
        return self.base_dir / "bm25_index"

    @property
    def chats_dir(self) -> Path:
        return self.base_dir / "chats"

    @property
    def logs_dir(self) -> Path:
        return self.base_dir / "logs"

    def ensure_dirs(self) -> None:
        for path in (
            self.base_dir,
            self.models_dir,
            self.docling_models_dir,
            self.docs_dir,
            self.qdrant_dir,
            self.bm25_dir,
            self.chats_dir,
            self.logs_dir,
        ):
            path.mkdir(parents=True, exist_ok=True)

        # Keep ALL HF / SentenceTransformer / Docling caches strictly inside ./models
        os.environ["HF_HOME"] = str(self.models_dir)
        os.environ["HF_HUB_CACHE"] = str(self.models_dir)
        os.environ["TRANSFORMERS_CACHE"] = str(self.models_dir)
        os.environ["SENTENCE_TRANSFORMERS_HOME"] = str(self.models_dir)
        os.environ["DOCLING_ARTIFACTS_PATH"] = str(self.docling_models_dir)
        os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
        os.environ.setdefault("HF_HUB_DISABLE_XET", "1")


ALLOWED_EXTENSIONS: frozenset[str] = frozenset(
    {
        ".pdf", ".docx", ".pptx", ".xlsx", ".xls", ".csv",
        ".html", ".htm", ".md", ".txt", ".json",
        ".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tiff",
        ".py", ".js", ".ts", ".tsx", ".jsx", ".java", ".cpp", ".c", ".go", ".rs", ".sql", ".yaml", ".yml", ".sh",
    }
)

BLOCKED_DANGEROUS_EXTENSIONS: frozenset[str] = frozenset(
    {".exe", ".bat", ".cmd", ".msi", ".ps1", ".vbs", ".docm", ".xlsm", ".pptm", ".dll", ".so"}
)

ROLE_HIERARCHY: dict[str, list[str]] = {
    "admin": ["admin", "hr", "engineering", "finance", "public"],
    "hr": ["hr", "public"],
    "engineering": ["engineering", "public"],
    "finance": ["finance", "public"],
    "public": ["public"],
}


def get_settings() -> Settings:
    settings = Settings()
    settings.ensure_dirs()
    return settings
