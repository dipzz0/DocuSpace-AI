"""One-Click Interactive Colab Control Dashboard for DocuSpace AI."""

from __future__ import annotations

import gc
import json
import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

from launch_colab import (
    _stop_old_servers,
    check_running_health,
    ensure_dependencies,
    ensure_models_cached,
)

REPO_DIR = Path("/content/DocuSpace_AI_repo")
if not REPO_DIR.exists() and Path("/content/Enterprise_RAG_repo").exists():
    REPO_DIR = Path("/content/Enterprise_RAG_repo")
DEFAULT_REPO_URL = os.getenv("DOCUSPACE_REPO_URL", "https://github.com/dipzz0/DocuSpace-AI.git")
CACHE_DIR = Path("/content/hf_cache")
LOG_FILE = Path("/tmp/docuspace_server.log")


def _resolve_data_dir() -> Path:
    env_dir = os.getenv("RAG_BASE_DIR")
    if env_dir:
        return Path(env_dir)
    legacy = Path("/content/drive/MyDrive/Enterprise_RAG")
    if legacy.exists():
        return legacy
    return Path("/content/drive/MyDrive/DocuSpace_AI")


DATA_DIR = _resolve_data_dir()


def _mount_drive() -> None:
    if not Path("/content/drive/MyDrive").exists():
        from google.colab import drive

        drive.mount("/content/drive")


def _get_proxy_url() -> str:
    try:
        from google.colab import output

        return str(output.eval_js("google.colab.kernel.proxyPort(8000)")).strip()
    except Exception:
        return "http://127.0.0.1:8000"


def _get_git_sha() -> str:
    try:
        return subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=str(REPO_DIR), text=True).strip()
    except Exception:
        return ""


def _git_pull_latest() -> tuple[str, str]:
    old_sha = _get_git_sha()
    repo_url = DEFAULT_REPO_URL
    tok = os.environ.get("GITHUB_TOKEN")
    if tok and tok.strip():
        clean_tok = tok.strip()
        if repo_url.startswith("https://"):
            repo_url = repo_url.replace("https://", f"https://x-access-token:{clean_tok}@", 1)
    subprocess.run(["git", "-C", str(REPO_DIR), "remote", "set-url", "origin", repo_url], check=False)

    res = subprocess.run(
        ["git", "-C", str(REPO_DIR), "pull", "--ff-only"],
        capture_output=True,
        text=True,
    )
    if res.returncode != 0:
        raise RuntimeError(res.stderr.strip() or res.stdout.strip() or "git pull failed")
    new_sha = _get_git_sha()
    return old_sha, new_sha


def _health_snapshot() -> dict | None:
    try:
        with urllib.request.urlopen("http://127.0.0.1:8000/api/health", timeout=1.5) as resp:
            if resp.status == 200:
                return json.loads(resp.read().decode())
    except Exception:
        return None
    return None


def _start_server_background(git_sha: str) -> None:
    data_dir = _resolve_data_dir()
    env = {
        **os.environ,
        "RAG_MOCK_MODE": "0",
        "RAG_BASE_DIR": str(data_dir),
        "RAG_GIT_SHA": git_sha,
        "HF_HOME": str(CACHE_DIR),
        "HF_HUB_CACHE": str(CACHE_DIR),
        "DOCLING_ARTIFACTS_PATH": str(CACHE_DIR / "docling_models"),
        "HF_HUB_OFFLINE": "1",
        "TRANSFORMERS_OFFLINE": "1",
        "HF_HUB_VERBOSITY": "error",
        "TRANSFORMERS_VERBOSITY": "error",
        "HF_HUB_DISABLE_TELEMETRY": "1",
        "TQDM_DISABLE": "1",
        "PYTORCH_CUDA_ALLOC_CONF": "expandable_segments:True",
        "TOKENIZERS_PARALLELISM": "false",
        "PYTHONPATH": str(REPO_DIR),
        "PYTHONUNBUFFERED": "1",
    }
    log_fh = LOG_FILE.open("w", encoding="utf-8")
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
        cwd=str(REPO_DIR),
        env=env,
        stdout=log_fh,
        stderr=subprocess.STDOUT,
        start_new_session=True,
    )

    for _ in range(180):
        if proc.poll() is not None:
            tail = LOG_FILE.read_text(encoding="utf-8", errors="replace")[-2500:]
            raise RuntimeError(f"Server exited ({proc.returncode}):\n{tail}")
        snap = _health_snapshot()
        if snap:
            return
        time.sleep(2)

    proc.terminate()
    raise RuntimeError("Server startup timed out after 360s.")


def show_dashboard() -> None:
    import ipywidgets as widgets
    from IPython.display import display

    status_html = widgets.HTML()
    link_html = widgets.HTML()
    log_out = widgets.Output(
        layout=widgets.Layout(
            border="1px solid #333",
            padding="10px",
            max_height="280px",
            overflow_y="auto",
            background_color="#111",
        )
    )

    btn_launch = widgets.Button(
        description="Launch / Start",
        button_style="success",
        icon="play",
        layout=widgets.Layout(width="155px", height="36px"),
    )
    btn_refresh = widgets.Button(
        description="Refresh & Update",
        button_style="info",
        icon="refresh",
        layout=widgets.Layout(width="165px", height="36px"),
    )
    btn_fix = widgets.Button(
        description="Fix GPU & Locks",
        button_style="warning",
        icon="wrench",
        layout=widgets.Layout(width="155px", height="36px"),
    )
    btn_test = widgets.Button(
        description="Run Tests",
        button_style="",
        icon="check",
        layout=widgets.Layout(width="130px", height="36px"),
    )
    btn_stop = widgets.Button(
        description="Stop Server",
        button_style="danger",
        icon="stop",
        layout=widgets.Layout(width="135px", height="36px"),
    )
    all_buttons = (btn_launch, btn_refresh, btn_fix, btn_test, btn_stop)

    def _set_busy(busy: bool) -> None:
        for b in all_buttons:
            b.disabled = busy

    def _update_ui() -> None:
        snap = _health_snapshot()
        if snap:
            gpu = snap.get("gpu") or {}
            gpu_txt = (
                f"{gpu.get('gpu_name', 'GPU')} • VRAM {gpu.get('vram_allocated_gb', '?')}/{gpu.get('vram_total_gb', '?')} GB"
                if gpu.get("cuda_available")
                else "CPU Mode"
            )
            docs_n = snap.get("indexed_documents", 0)
            url = _get_proxy_url()
            status_html.value = (
                f"<div style='padding:10px 14px;border-radius:10px;background:#18241d;border:1px solid #2e5d40;color:#e5e5e5;font-family:sans-serif;'>"
                f"<strong style='color:#4ade80;'>● DocuSpace AI Running</strong> "
                f"<span style='color:#a3a3a3;font-size:12px;'> | {gpu_txt} | Docs: {docs_n}</span>"
                f"<strong style='color:#4ade80;'>● DocuSpace AI Running</strong>"
                f"</div>"
            )
            link_html.value = (
                f"<div style='margin:6px 0 8px;'>"
                f"<a href='{url}' target='_blank' style='display:inline-block;padding:10px 18px;border-radius:10px;"
                f"background:#10a37f;color:#fff;font-weight:600;text-decoration:none;font-family:sans-serif;font-size:13px;'>"
                f"Open DocuSpace AI UI &rarr;</a> "
                f"<span style='color:#888;font-size:11px;margin-left:8px;'>{url}</span>"
                f"</div>"
            )
        else:
            status_html.value = (
                f"<div style='padding:10px 14px;border-radius:10px;background:#241c1c;border:1px solid #5c2b2b;color:#e5e5e5;font-family:sans-serif;'>"
                f"<strong style='color:#f87171;'>○ Server Stopped</strong> "
                f"<span style='color:#a3a3a3;font-size:12px;'> | Click <b>Launch / Start</b></span>"
                f"</div>"
            )
            link_html.value = ""

    def _run_action(fn) -> None:
        _set_busy(True)
        with log_out:
            log_out.clear_output()
            try:
                fn()
            except Exception as exc:
                print(f"ERROR: {exc}")
            finally:
                _set_busy(False)
                _update_ui()

    def on_launch(_=None) -> None:
        def _job() -> None:
            print("1/4 Mounting Drive & pulling latest code...")
            _mount_drive()
            try:
                _, new_sha = _git_pull_latest()
            except Exception as exc:
                print(f"Git pull note: {exc}")
                new_sha = _get_git_sha()
            print("2/4 Checking dependencies & local model cache...")
            ensure_dependencies()
            ensure_models_cached(CACHE_DIR)
            if check_running_health(REPO_DIR, new_sha):
                print("Server already running on latest build — ready immediately!")
                return
            print("3/4 Stopping old processes & starting DocuSpace AI...")
            _stop_old_servers()
            _start_server_background(new_sha)
            print("4/4 DocuSpace AI is LIVE! Click 'Open DocuSpace AI UI' above.")

        _run_action(_job)

    def on_refresh(_=None) -> None:
        def _job() -> None:
            print("Pulling latest updates...")
            _, new_sha = _git_pull_latest()
            snap = _health_snapshot()
            if snap and check_running_health(REPO_DIR, new_sha):
                print("Updated! UI hot-reloaded — switch to your DocuSpace tab.")
                return
            print("Restarting server for latest updates...")
            _stop_old_servers()
            _start_server_background(new_sha)
            print("Refresh complete! Your DocuSpace tab will auto-reload on focus.")

        _run_action(_job)

    def on_fix(_=None) -> None:
        def _job() -> None:
            print("Running 1-Click GPU & Lock Recovery...")
            _mount_drive()
            subprocess.run(["fuser", "-k", "8000/tcp"], check=False)
            _stop_old_servers()
            lock_file = DATA_DIR / "qdrant_db" / ".lock"
            if lock_file.exists():
                try:
                    lock_file.unlink()
                    print("Cleared stale Qdrant lock file.")
                except Exception as exc:
                    print(f"Lock note: {exc}")
            gc.collect()
            smi = subprocess.run(
                ["nvidia-smi", "--query-gpu=name,memory.free,memory.total", "--format=csv,noheader"],
                capture_output=True,
                text=True,
            )
            if smi.returncode == 0:
                print("GPU Status:", smi.stdout.strip())
            ensure_dependencies()
            ensure_models_cached(CACHE_DIR)
            sha = _get_git_sha()
            print("Starting clean server...")
            _start_server_background(sha)
            print("Recovery complete! Server is healthy and ready.")

        _run_action(_job)

    def on_test(_=None) -> None:
        def _job() -> None:
            print("Running pytest test suite...")
            res = subprocess.run(
                ["pytest", "-q", str(REPO_DIR / "tests" / "test_pipeline.py")],
                capture_output=True,
                text=True,
            )
            print(res.stdout)
            if res.stderr:
                print(res.stderr)

        _run_action(_job)

    def on_stop(_=None) -> None:
        def _job() -> None:
            subprocess.run(["fuser", "-k", "8000/tcp"], check=False)
            _stop_old_servers()
            print("DocuSpace AI stopped and GPU VRAM released.")

        _run_action(_job)

    btn_launch.on_click(on_launch)
    btn_refresh.on_click(on_refresh)
    btn_fix.on_click(on_fix)
    btn_test.on_click(on_test)
    btn_stop.on_click(on_stop)

    _update_ui()
    panel = widgets.VBox(
        [
            status_html,
            link_html,
            widgets.HBox([btn_launch, btn_refresh, btn_fix, btn_test, btn_stop]),
            log_out,
        ]
    )
    display(panel)
