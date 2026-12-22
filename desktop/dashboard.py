"""Zero-CLI Desktop Control Panel for DocuSpace AI Local."""

from __future__ import annotations

import ctypes
import json
import os
import subprocess
import sys
import threading
import time
import tkinter as tk
from tkinter import messagebox
import urllib.request
import webbrowser
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
VENV_PY = BASE_DIR / "venv" / "Scripts" / "python.exe"
VENV_PYW = BASE_DIR / "venv" / "Scripts" / "pythonw.exe"
LOG_FILE = BASE_DIR / "workspace" / "logs" / "server.log"
QDRANT_LOCK = BASE_DIR / "workspace" / "qdrant_db" / ".lock"
APP_URL = "http://127.0.0.1:8000"
CREATION_NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0x08000000)


def _clean_env() -> dict[str, str]:
    models_dir = BASE_DIR / "models"
    return {
        **os.environ,
        "PYTHONPATH": str(BASE_DIR),
        "PYTHONUNBUFFERED": "1",
        "RAG_MOCK_MODE": "0",
        "HF_HOME": str(models_dir / "hf_cache"),
        "HF_HUB_CACHE": str(models_dir / "hf_cache"),
        "TRANSFORMERS_CACHE": str(models_dir / "hf_cache"),
        "SENTENCE_TRANSFORMERS_HOME": str(models_dir / "hf_cache"),
        "DOCLING_ARTIFACTS_PATH": str(models_dir / "docling_models"),
        "HF_HUB_DISABLE_SYMLINKS_WARNING": "1",
        "HF_HUB_DISABLE_XET": "1",
        "HF_HUB_OFFLINE": "1",
        "TRANSFORMERS_OFFLINE": "1",
        "TOKENIZERS_PARALLELISM": "false",
    }


def _health_snapshot() -> dict | None:
    try:
        with urllib.request.urlopen(f"{APP_URL}/api/health", timeout=1.2) as resp:
            if resp.status == 200:
                return json.loads(resp.read().decode("utf-8"))
    except Exception:
        return None
    return None


def _kill_port_8000_and_uvicorn() -> int:
    killed = 0
    try:
        import psutil

        for proc in psutil.process_iter(["pid", "name", "cmdline"]):
            try:
                name = (proc.info.get("name") or "").lower()
                if "python" not in name:
                    continue
                cmd = " ".join(proc.info.get("cmdline") or []).lower()
                is_backend = "backend.server:app" in cmd or ("uvicorn" in cmd and "8000" in cmd)
                if not is_backend:
                    for conn in proc.net_connections(kind="inet"):
                        if conn.laddr and conn.laddr.port == 8000:
                            is_backend = True
                            break
                if is_backend and proc.pid not in {os.getpid(), os.getppid()}:
                    proc.terminate()
                    try:
                        proc.wait(timeout=3)
                    except psutil.TimeoutExpired:
                        proc.kill()
                    killed += 1
            except Exception:
                continue
    except Exception:
        pass
    return killed


class DocuSpaceDashboard:
    def __init__(self, root: tk.Tk) -> None:
        self.root = root
        dpi_scale = max(1.0, root.winfo_fpixels("1i") / 96.0)
        self.root.title("DocuSpace AI — Control Panel")
        self.root.geometry(f"{int(560 * dpi_scale)}x{int(440 * dpi_scale)}")
        self.root.minsize(int(520 * dpi_scale), int(410 * dpi_scale))
        self.root.configure(bg="#171717")
        self.busy = False
        self.server_proc: subprocess.Popen | None = None

        self._build_ui()
        self.root.protocol("WM_DELETE_WINDOW", self._on_close)
        self._poll_status()

    def _build_ui(self) -> None:
        outer = tk.Frame(self.root, bg="#171717", padx=22, pady=18)
        outer.pack(fill="both", expand=True)

        # Header
        hdr = tk.Frame(outer, bg="#171717")
        hdr.pack(fill="x", pady=(0, 14))

        badge = tk.Label(
            hdr,
            text="D",
            bg="#10a37f",
            fg="#ffffff",
            font=("Segoe UI", 13, "bold"),
            width=3,
            pady=3,
        )
        badge.pack(side="left", padx=(0, 12))

        title_box = tk.Frame(hdr, bg="#171717")
        title_box.pack(side="left", fill="x")
        tk.Label(
            title_box,
            text="DocuSpace AI",
            bg="#171717",
            fg="#ffffff",
            font=("Segoe UI", 15, "bold"),
            anchor="w",
        ).pack(anchor="w")
        tk.Label(
            title_box,
            text="Document Intelligence Workspace · Control Center",
            bg="#171717",
            fg="#9ca3af",
            font=("Segoe UI", 9),
            anchor="w",
        ).pack(anchor="w")

        # Status Card
        self.status_card = tk.Frame(outer, bg="#212121", highlightbackground="#333333", highlightthickness=1, padx=14, pady=12)
        self.status_card.pack(fill="x", pady=(0, 14))

        self.status_lbl = tk.Label(
            self.status_card,
            text="○  Checking server status...",
            bg="#212121",
            fg="#fbbf24",
            font=("Segoe UI", 11, "bold"),
            anchor="w",
        )
        self.status_lbl.pack(fill="x")

        self.sub_lbl = tk.Label(
            self.status_card,
            text="Click Launch / Start below to open DocuSpace AI in your browser.",
            bg="#212121",
            fg="#a3a3a3",
            font=("Segoe UI", 9),
            anchor="w",
            pady=2,
        )
        self.sub_lbl.pack(fill="x")

        # Big Primary Launch Button
        self.btn_launch = tk.Button(
            outer,
            text="Launch / Start DocuSpace AI",
            command=self.on_launch,
            bg="#10a37f",
            fg="#ffffff",
            activebackground="#0d8c6d",
            activeforeground="#ffffff",
            font=("Segoe UI", 11, "bold"),
            relief="flat",
            cursor="hand2",
            pady=11,
        )
        self.btn_launch.pack(fill="x", pady=(0, 10))

        # Secondary Controls Row
        row = tk.Frame(outer, bg="#171717")
        row.pack(fill="x", pady=(0, 14))
        row.columnconfigure((0, 1, 2, 3), weight=1, uniform="ctrl")

        btn_cfg = {
            "bg": "#2a2a2a",
            "fg": "#e5e5e5",
            "activebackground": "#383838",
            "activeforeground": "#ffffff",
            "font": ("Segoe UI", 9, "bold"),
            "relief": "flat",
            "cursor": "hand2",
            "pady": 8,
        }

        self.btn_open = tk.Button(row, text="Open Web App", command=self.on_open_browser, **btn_cfg)
        self.btn_open.grid(row=0, column=0, sticky="ew", padx=(0, 5))

        self.btn_fix = tk.Button(row, text="Fix Port & Locks", command=self.on_fix, **btn_cfg)
        self.btn_fix.grid(row=0, column=1, sticky="ew", padx=3)

        self.btn_test = tk.Button(row, text="Health Check", command=self.on_test, **btn_cfg)
        self.btn_test.grid(row=0, column=2, sticky="ew", padx=3)

        self.btn_stop = tk.Button(
            row,
            text="Stop Server",
            command=self.on_stop,
            bg="#3a1d22",
            fg="#fda4af",
            activebackground="#57262e",
            activeforeground="#ffffff",
            font=("Segoe UI", 9, "bold"),
            relief="flat",
            cursor="hand2",
            pady=8,
        )
        self.btn_stop.grid(row=0, column=3, sticky="ew", padx=(5, 0))

        self.all_buttons = (self.btn_launch, self.btn_open, self.btn_fix, self.btn_test, self.btn_stop)

        # Activity Log Area
        tk.Label(
            outer,
            text="ACTIVITY LOG",
            bg="#171717",
            fg="#737373",
            font=("Segoe UI", 8, "bold"),
            anchor="w",
        ).pack(fill="x", pady=(0, 4))

        log_frame = tk.Frame(outer, bg="#111114", highlightbackground="#2b2b2b", highlightthickness=1)
        log_frame.pack(fill="both", expand=True)

        self.log_text = tk.Text(
            log_frame,
            bg="#111114",
            fg="#d4d4d8",
            font=("Consolas", 9),
            relief="flat",
            padx=10,
            pady=8,
            wrap="word",
            state="disabled",
            height=7,
        )
        self.log_text.pack(fill="both", expand=True)
        self._log("Ready. Click 'Launch / Start DocuSpace AI' to begin.")

    def _log(self, msg: str) -> None:
        def _append() -> None:
            self.log_text.configure(state="normal")
            self.log_text.insert("end", f"• {msg}\n")
            self.log_text.see("end")
            self.log_text.configure(state="disabled")

        self.root.after(0, _append)

    def _clear_log(self) -> None:
        def _clr() -> None:
            self.log_text.configure(state="normal")
            self.log_text.delete("1.0", "end")
            self.log_text.configure(state="disabled")

        self.root.after(0, _clr)

    def _set_busy(self, busy: bool) -> None:
        self.busy = busy
        state = "disabled" if busy else "normal"
        for b in self.all_buttons:
            self.root.after(0, lambda btn=b, st=state: btn.configure(state=st))

    def _refresh_status_ui(self) -> dict | None:
        snap = _health_snapshot()
        if snap:
            docs_n = snap.get("indexed_documents", 0)
            key_ok = snap.get("openrouter_configured", False)
            key_note = "OpenRouter Connected" if key_ok else "Add OpenRouter Free Key in Settings"
            self.status_lbl.configure(text="●  DocuSpace AI Running", fg="#4ade80")
            self.sub_lbl.configure(text=f"Live at {APP_URL}  |  Files: {docs_n}  |  {key_note}")
            self.btn_launch.configure(text="Open DocuSpace AI in Browser")
        else:
            self.status_lbl.configure(text="○  Server Stopped", fg="#f87171")
            self.sub_lbl.configure(text="Click 'Launch / Start DocuSpace AI' to start backend & open UI.")
            self.btn_launch.configure(text="Launch / Start DocuSpace AI")
        return snap

    def _poll_status(self) -> None:
        if not self.busy:
            self._refresh_status_ui()
        self.root.after(3000, self._poll_status)

    def _run_async(self, fn) -> None:
        if self.busy:
            return
        self._set_busy(True)

        def _worker() -> None:
            try:
                fn()
            except Exception as exc:
                self._log(f"ERROR: {exc}")
            finally:
                self._set_busy(False)
                self.root.after(0, self._refresh_status_ui)

        threading.Thread(target=_worker, daemon=True).start()

    def _start_backend_and_wait(self) -> None:
        LOG_FILE.parent.mkdir(parents=True, exist_ok=True)
        py_exe = VENV_PY if VENV_PY.exists() else Path(sys.executable)
        log_fh = LOG_FILE.open("w", encoding="utf-8")
        self.server_proc = subprocess.Popen(
            [
                str(py_exe),
                "-m",
                "uvicorn",
                "backend.server:app",
                "--host",
                "127.0.0.1",
                "--port",
                "8000",
                "--log-level",
                "warning",
            ],
            cwd=str(BASE_DIR),
            env=_clean_env(),
            stdout=log_fh,
            stderr=subprocess.STDOUT,
            creationflags=CREATION_NO_WINDOW,
        )

        for _ in range(90):
            if self.server_proc.poll() is not None:
                tail = LOG_FILE.read_text(encoding="utf-8", errors="replace")[-1200:]
                raise RuntimeError(f"Server stopped unexpectedly:\n{tail}")
            if _health_snapshot():
                return
            time.sleep(1.5)
        raise RuntimeError("Server startup timed out. Check workspace/logs/server.log.")

    def on_launch(self) -> None:
        if _health_snapshot():
            self._log("Server already running — opening browser...")
            webbrowser.open(APP_URL)
            return

        def _job() -> None:
            self._clear_log()
            self._log("Cleaning up stale locks or port 8000 processes...")
            _kill_port_8000_and_uvicorn()
            if QDRANT_LOCK.exists():
                try:
                    QDRANT_LOCK.unlink()
                except Exception:
                    pass
            self._log("Loading AI models & vector engine (usually ~10-15s)...")
            self._start_backend_and_wait()
            self._log("DocuSpace AI is LIVE! Opening your browser...")
            webbrowser.open(APP_URL)

        self._run_async(_job)

    def on_open_browser(self) -> None:
        if _health_snapshot():
            webbrowser.open(APP_URL)
            self._log(f"Opened {APP_URL} in browser.")
        else:
            self.on_launch()

    def on_fix(self) -> None:
        def _job() -> None:
            self._clear_log()
            self._log("Stopping stuck processes on port 8000...")
            n = _kill_port_8000_and_uvicorn()
            self._log(f"Cleared {n} background process(es).")
            if QDRANT_LOCK.exists():
                QDRANT_LOCK.unlink()
                self._log("Removed stale Qdrant database lock.")
            self._log("Restarting DocuSpace AI cleanly...")
            self._start_backend_and_wait()
            self._log("Recovery complete! Opening browser...")
            webbrowser.open(APP_URL)

        self._run_async(_job)

    def on_test(self) -> None:
        def _job() -> None:
            self._clear_log()
            self._log("Running workspace diagnostic test suite...")
            py_exe = VENV_PY if VENV_PY.exists() else Path(sys.executable)
            env = {**_clean_env(), "RAG_MOCK_MODE": "1"}
            res = subprocess.run(
                [str(py_exe), "-m", "pytest", "-q", str(BASE_DIR / "tests" / "test_workspace.py")],
                cwd=str(BASE_DIR),
                env=env,
                capture_output=True,
                text=True,
                creationflags=CREATION_NO_WINDOW,
            )
            out = (res.stdout or res.stderr or "").strip()
            for line in out.splitlines()[-5:]:
                self._log(line)
            if res.returncode == 0:
                self._log("All system health checks PASSED!")
            else:
                self._log("Some checks failed — see output above.")

        self._run_async(_job)

    def on_stop(self) -> None:
        def _job() -> None:
            self._clear_log()
            n = _kill_port_8000_and_uvicorn()
            if self.server_proc and self.server_proc.poll() is None:
                self.server_proc.terminate()
            self.server_proc = None
            self._log(f"Server stopped cleanly ({n} process terminated).")

        self._run_async(_job)

    def _on_close(self) -> None:
        if _health_snapshot():
            ans = messagebox.askyesnocancel(
                "DocuSpace AI",
                "DocuSpace AI server is currently running.\n\n"
                "Yes: Stop server and exit\n"
                "No: Keep server running in background and close window",
            )
            if ans is None:
                return
            if ans:
                _kill_port_8000_and_uvicorn()
        self.root.destroy()


def _enable_high_dpi() -> None:
    if sys.platform != "win32":
        return
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(2)
    except Exception:
        try:
            ctypes.windll.shcore.SetProcessDpiAwareness(1)
        except Exception:
            try:
                ctypes.windll.user32.SetProcessDPIAware()
            except Exception:
                pass


def main() -> None:
    _enable_high_dpi()
    root = tk.Tk()
    DocuSpaceDashboard(root)
    root.mainloop()


if __name__ == "__main__":
    main()
