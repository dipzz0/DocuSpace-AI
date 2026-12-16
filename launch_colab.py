"""One-Click Fast Colab Launcher for DocuSpace AI (Enterprise RAG)."""

from __future__ import annotations

import importlib.util
import json
import os
import subprocess
import sys
import threading
import time
import urllib.request
from collections import deque
from pathlib import Path


def ensure_dependencies() -> None:
    needed = (
        "bitsandbytes",
        "presidio_analyzer",
        "presidio_anonymizer",
        "langgraph",
        "qdrant_client",
        "rank_bm25",
        "docling",
        "rapidocr",
        "onnxruntime",
        "pdfplumber",
        "docx",
        "pptx",
        "num2words",
        "PIL",
    )
    if not any(importlib.util.find_spec(pkg) is None for pkg in needed):
        return

    print("Installing required packages (fresh Colab runtime)...")
    subprocess.run(
        [
            sys.executable,
            "-m",
            "pip",
            "install",
            "-q",
            "-U",
            "bitsandbytes>=0.46.1",
            "langgraph>=0.2.60",
            "langchain-core>=0.3.25",
            "qdrant-client>=1.12.0",
            "rank-bm25>=0.2.2",
            "fastapi>=0.115.0",
            "uvicorn[standard]>=0.32.0",
            "python-multipart>=0.0.9",
            "docling>=2.15.0",
            "rapidocr",
            "onnxruntime",
            "pdfplumber",
            "python-docx",
            "python-pptx",
            "openpyxl",
            "beautifulsoup4",
            "lxml",
            "presidio-analyzer",
            "presidio-anonymizer",
            "pillow",
            "num2words",
            "pytest",
        ],
        check=True,
    )
    subprocess.run([sys.executable, "-m", "spacy", "download", "en_core_web_sm", "-q"], check=True)


def ensure_models_cached(cache_dir: Path) -> None:
    cache_dir.mkdir(parents=True, exist_ok=True)
    os.environ["HF_HOME"] = str(cache_dir)
    os.environ["HF_HUB_CACHE"] = str(cache_dir)
    os.environ["HF_HUB_VERBOSITY"] = "error"
    os.environ["TRANSFORMERS_VERBOSITY"] = "error"
    required_models = (
        "HuggingFaceTB/SmolVLM-500M-Instruct",
        "unsloth/Qwen3-8B-unsloth-bnb-4bit",
        "BAAI/bge-m3",
        "BAAI/bge-reranker-v2-m3",
        "protectai/deberta-v3-base-prompt-injection-v2",
    )
    missing = [m for m in required_models if not (cache_dir / f"models--{m.replace('/', '--')}").exists()]
    if missing:
        from huggingface_hub import snapshot_download

        os.environ["HF_HUB_OFFLINE"] = "0"
        for m_id in missing:
            print(f"One-time caching {m_id} -> {cache_dir} ...")
            snapshot_download(repo_id=m_id, cache_dir=str(cache_dir))

    docling_dir = cache_dir / "docling_models"
    if not docling_dir.exists() or not any(docling_dir.iterdir()):
        print(f"One-time caching Docling layout models -> {docling_dir} ...")
        docling_dir.mkdir(parents=True, exist_ok=True)
        res = subprocess.run(["docling-tools", "models", "download", "-o", str(docling_dir)], check=False)
        if res.returncode != 0:
            print("Docling CLI download skipped; PDF/DOCX OCR fallback remains active.")


def _stop_old_servers() -> None:
    """Ensure any old uvicorn RAG process exits and releases T4 VRAM & Qdrant locks before restart."""
    import signal

    my_pid = os.getpid()
    pids: set[int] = set()
    try:
        out = subprocess.check_output(["pgrep", "-f", "app\\.server:app"], text=True)
        for line in out.splitlines():
            line = line.strip()
            if line.isdigit() and int(line) != my_pid:
                pids.add(int(line))
    except Exception:
        pass

    for pid in pids:
        try:
            os.kill(pid, signal.SIGTERM)
        except OSError:
            pass

    deadline = time.time() + 4.0
    while pids and time.time() < deadline:
        alive: set[int] = set()
        for pid in pids:
            try:
                os.kill(pid, 0)
                alive.add(pid)
            except OSError:
                pass
        if not alive:
            break
        pids = alive
        time.sleep(0.3)

    for pid in pids:
        try:
            os.kill(pid, signal.SIGKILL)
        except OSError:
            pass

    if pids:
        time.sleep(1.0)


def check_running_health(repo_dir: Path, target_sha: str) -> bool:
    try:
        with urllib.request.urlopen("http://127.0.0.1:8000/api/health", timeout=1.5) as resp:
            if resp.status != 200:
                return False
            data = json.loads(resp.read().decode())
            running_sha = data.get("git_sha", "")
            if not running_sha or running_sha == target_sha:
                return running_sha == target_sha
            # If only static HTML changed between commits, hot-reuse running models without restart!
            changed = subprocess.check_output(
                ["git", "diff", "--name-only", running_sha, target_sha],
                cwd=str(repo_dir),
                text=True,
            ).splitlines()
            if changed and all(p.startswith("app/static/") for p in changed):
                print("Only UI static files changed — instant hot-reload without restarting models!")
                return True
            return False
    except Exception:
        return False


def main() -> None:
    from google.colab import drive, output

    if not Path("/content/drive/MyDrive").exists():
        drive.mount("/content/drive")

    repo_dir = Path("/content/Enterprise_RAG_repo")
    data_dir = Path("/content/drive/MyDrive/Enterprise_RAG")
    cache_dir = Path("/content/hf_cache")

    ensure_dependencies()
    ensure_models_cached(cache_dir)

    git_sha = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=str(repo_dir), text=True).strip()

    if check_running_health(repo_dir, git_sha):
        print("Server already running on latest code — instant UI launch!")
        print("OPEN UI:", output.eval_js("google.colab.kernel.proxyPort(8000)"))
        output.serve_kernel_port_as_window(8000)
        return

    _stop_old_servers()
    time.sleep(0.5)

    env = {
        **os.environ,
        "RAG_MOCK_MODE": "0",
        "RAG_BASE_DIR": str(data_dir),
        "RAG_GIT_SHA": git_sha,
        "HF_HOME": str(cache_dir),
        "HF_HUB_CACHE": str(cache_dir),
        "DOCLING_ARTIFACTS_PATH": str(cache_dir / "docling_models"),
        "HF_HUB_OFFLINE": "1",
        "TRANSFORMERS_OFFLINE": "1",
        "HF_HUB_VERBOSITY": "error",
        "TRANSFORMERS_VERBOSITY": "error",
        "HF_HUB_DISABLE_TELEMETRY": "1",
        "TQDM_DISABLE": "1",
        "PYTORCH_CUDA_ALLOC_CONF": "expandable_segments:True",
        "TOKENIZERS_PARALLELISM": "false",
        "PYTHONPATH": str(repo_dir),
        "PYTHONUNBUFFERED": "1",
    }

    proc = subprocess.Popen(
        [
            sys.executable,
            "-m",
            "uvicorn",
            "app.server:app",
            "--host",
            "127.0.0.1",
            "--port",
            "8000",
            "--log-level",
            "warning",
        ],
        cwd=str(repo_dir),
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
    )

    logs: deque[str] = deque(maxlen=40)
    threading.Thread(
        target=lambda p: [logs.append(line) or print(line, end="") for line in p.stdout],
        args=(proc,),
        daemon=True,
    ).start()

    print("Loading models onto T4 GPU...")
    for _ in range(200):
        if proc.poll() is not None:
            raise RuntimeError(f"Server exited ({proc.returncode}):\n{''.join(logs)}")
        try:
            with urllib.request.urlopen("http://127.0.0.1:8000/api/health", timeout=2) as r:
                if r.status == 200:
                    print("Server Ready!", json.loads(r.read().decode())["gpu"])
                    break
        except Exception:
            time.sleep(2)
    else:
        proc.terminate()
        raise RuntimeError("Server startup timed out.")

    print("OPEN UI:", output.eval_js("google.colab.kernel.proxyPort(8000)"))
    output.serve_kernel_port_as_window(8000)
    try:
        proc.wait()
    except KeyboardInterrupt:
        proc.terminate()


if __name__ == "__main__":
    main()
