"""Central configuration for Enterprise RAG (Google Colab + Google Drive ready)."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path


def _default_base_dir() -> Path:
    env_dir = os.getenv("RAG_BASE_DIR")
    if env_dir:
        return Path(env_dir)
    drive_dir = Path("/content/drive/MyDrive/Enterprise_RAG")
    if Path("/content/drive/MyDrive").exists():
        return drive_dir
    return Path.cwd() / "rag_workspace"


@dataclass(frozen=True)
class Settings:
    """Immutable application settings resolved from environment and Google Drive paths."""

    base_dir: Path = field(default_factory=_default_base_dir)

    # Open-source, non-gated, Apache 2.0 / MIT model stack (Colab T4 16GB safe)
    embedding_model_id: str = os.getenv("RAG_EMBED_MODEL", "BAAI/bge-m3")
    reranker_model_id: str = os.getenv("RAG_RERANK_MODEL", "BAAI/bge-reranker-v2-m3")
    llm_model_id: str = os.getenv("RAG_LLM_MODEL", "unsloth/Qwen3-8B-unsloth-bnb-4bit")
    vlm_model_id: str = os.getenv("RAG_VLM_MODEL", "HuggingFaceTB/SmolVLM-500M-Instruct")
    injection_guard_model_id: str = os.getenv(
        "RAG_GUARD_MODEL", "protectai/deberta-v3-base-prompt-injection-v2"
    )

    # Retrieval & anti-hallucination thresholds
    dense_top_k: int = int(os.getenv("RAG_DENSE_TOP_K", "18"))
    bm25_top_k: int = int(os.getenv("RAG_BM25_TOP_K", "18"))
    rrf_top_k: int = int(os.getenv("RAG_RRF_TOP_K", "15"))
    rerank_top_k: int = int(os.getenv("RAG_RERANK_TOP_K", "5"))
    rerank_min_score: float = float(os.getenv("RAG_RERANK_MIN_SCORE", "0.06"))
    injection_threshold: float = float(os.getenv("RAG_INJECTION_THRESHOLD", "0.85"))
    max_context_chars: int = int(os.getenv("RAG_MAX_CONTEXT_CHARS", "10500"))

    # Chunking parameters (Parent-Child small-to-big)
    parent_chunk_chars: int = int(os.getenv("RAG_PARENT_CHUNK_CHARS", "1400"))
    parent_overlap_chars: int = int(os.getenv("RAG_PARENT_OVERLAP_CHARS", "200"))
    child_chunk_chars: int = int(os.getenv("RAG_CHILD_CHUNK_CHARS", "480"))
    child_overlap_chars: int = int(os.getenv("RAG_CHILD_OVERLAP_CHARS", "80"))

    # Generation parameters
    max_new_tokens: int = int(os.getenv("RAG_MAX_NEW_TOKENS", "512"))
    rag_temperature: float = 0.0
    chat_temperature: float = 0.6

    # Upload security limits
    max_file_size_mb: int = int(os.getenv("RAG_MAX_FILE_SIZE_MB", "50"))
    collection_name: str = os.getenv("RAG_COLLECTION_NAME", "enterprise_docs_v1")

    # Testing / lightweight mode
    mock_mode: bool = os.getenv("RAG_MOCK_MODE", "0") == "1"

    @property
    def models_dir(self) -> Path:
        env_cache = os.getenv("HF_HOME")
        if env_cache:
            return Path(env_cache)
        return Path("/content/hf_cache") if Path("/content").exists() else (self.base_dir / "models" / "hf_cache")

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
            self.docs_dir,
            self.qdrant_dir,
            self.bm25_dir,
            self.chats_dir,
            self.logs_dir,
        ):
            path.mkdir(parents=True, exist_ok=True)

        os.environ.setdefault("HF_HOME", str(self.models_dir))
        os.environ.setdefault("HF_HUB_CACHE", str(self.models_dir))
        os.environ.setdefault("TRANSFORMERS_CACHE", str(self.models_dir))
        os.environ.setdefault("SENTENCE_TRANSFORMERS_HOME", str(self.models_dir))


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
