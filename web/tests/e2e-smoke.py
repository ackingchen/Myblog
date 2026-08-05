#!/usr/bin/env python3
"""Run Blog v2 Playwright smoke tests against an isolated MySQL database."""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import secrets
import signal
import shutil
import socket
import subprocess
import sys
import time
from urllib.request import urlopen


TESTS_DIR = Path(__file__).resolve().parent
WEB_ROOT = TESTS_DIR.parent
PROJECT_ROOT = WEB_ROOT.parent
SERVER_ROOT = PROJECT_ROOT / "server"
CREATE_NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)
HOST_ENV_KEYS = (
    "PATH", "PATHEXT", "SYSTEMROOT", "WINDIR", "COMSPEC",
    "TEMP", "TMP", "TMPDIR",
    "HOME", "HOMEDRIVE", "HOMEPATH", "USERPROFILE",
    "APPDATA", "LOCALAPPDATA", "PROGRAMDATA", "ALLUSERSPROFILE", "PUBLIC",
    "PROGRAMFILES", "PROGRAMFILES(X86)", "PROGRAMW6432",
    "LANG", "LC_ALL", "TZ", "TERM", "CI", "NO_COLOR",
    "OS", "PROCESSOR_ARCHITECTURE", "NUMBER_OF_PROCESSORS",
    "PLAYWRIGHT_BROWSERS_PATH", "FONTCONFIG_PATH", "LD_LIBRARY_PATH",
    "XDG_CACHE_HOME", "XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_RUNTIME_DIR",
)
BACKEND_ENV_KEYS = (
    "DB_USER", "DB_PASS", "DB_HOST", "DB_PORT", "DB_NAME",
    "PORT", "UPLOAD_DIR", "ADMIN_USER", "ADMIN_PASS", "SITE_ORIGIN",
    "JWT_SECRET", "CORS_ORIGINS", "GIN_MODE",
)
BUILD_ENV_KEYS = (
    "GOROOT", "GOPATH", "GOMODCACHE", "GOENV", "GOTOOLCHAIN",
    "CGO_ENABLED", "CC", "CXX",
)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Start isolated Go/Vite services and run the real Node Playwright smoke suite."
    )
    parser.add_argument("--suffix", help="Safe suffix for the isolated DB/artifact directory.")
    parser.add_argument("--timeout", type=int, default=300, help="Playwright timeout in seconds (default: 300).")
    return parser.parse_args()


def read_dotenv(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    if not path.exists():
        return values
    for raw_line in path.read_text(encoding="utf-8-sig").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        if line.startswith("export "):
            line = line[7:].lstrip()
        key, value = line.split("=", 1)
        key, value = key.strip(), value.strip()
        if not key:
            continue
        if len(value) >= 2 and value[0] == value[-1] and value[0] in {'"', "'"}:
            value = value[1:-1]
        elif " #" in value:
            value = value.split(" #", 1)[0].rstrip()
        values[key] = value
    return values


def command_path(env_name: str, fallback: str) -> str:
    configured = os.environ.get(env_name)
    if configured:
        return configured
    found = shutil.which(fallback)
    if not found:
        raise RuntimeError(f"找不到 {fallback}；可通过 {env_name} 指定。")
    return found


def find_playwright_modules() -> Path:
    candidates: list[Path] = []
    for name in ("PLAYWRIGHT_NODE_MODULES", "NODE_PATH"):
        raw = os.environ.get(name, "")
        candidates.extend(Path(item) for item in raw.split(os.pathsep) if item)
    candidates.append(WEB_ROOT / "node_modules")
    for candidate in candidates:
        if (candidate / "playwright").exists():
            return candidate.resolve()
    raise RuntimeError("找不到 Playwright；请设置 PLAYWRIGHT_NODE_MODULES 或 NODE_PATH。")


def selected_environment(source: dict[str, str] | os._Environ[str], keys: tuple[str, ...]) -> dict[str, str]:
    return {key: source[key] for key in keys if key in source}


def build_child_environments(
    *,
    host_env: dict[str, str] | os._Environ[str],
    dotenv_env: dict[str, str],
    build_overrides: dict[str, str],
    backend_overrides: dict[str, str],
    vite_overrides: dict[str, str],
    playwright_overrides: dict[str, str],
) -> dict[str, dict[str, str]]:
    base_env = selected_environment(host_env, HOST_ENV_KEYS)
    return {
        "build": {**base_env, **build_overrides},
        "backend": {**base_env, **dotenv_env, **backend_overrides},
        "vite": {**base_env, **vite_overrides},
        "playwright": {**base_env, **playwright_overrides},
    }


def port_open(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as client:
        client.settimeout(0.35)
        return client.connect_ex(("127.0.0.1", port)) == 0


def wait_http(url: str, process: subprocess.Popen[bytes], timeout: float) -> None:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError(f"服务在就绪前退出，exit={process.returncode}")
        try:
            with urlopen(url, timeout=1.0) as response:
                if response.status < 500:
                    return
        except Exception:
            time.sleep(0.2)
    raise TimeoutError(f"等待服务就绪超时：{url}")


def process_group_options(platform: str | None = None) -> dict[str, object]:
    platform = platform or os.name
    if platform == "nt":
        return {"creationflags": CREATE_NO_WINDOW}
    return {"start_new_session": True}


def windows_tree_kill_command(pid: int) -> list[str]:
    root_pid = int(pid)
    if root_pid <= 0:
        raise ValueError("PID 必须是正整数。")
    return ["taskkill", "/PID", str(root_pid), "/T", "/F"]


def stop_process(
    process: subprocess.Popen[bytes] | None,
    platform: str | None = None,
) -> bool:
    if process is None or process.poll() is not None:
        return True
    platform = platform or os.name
    if platform == "nt":
        command = windows_tree_kill_command(process.pid)
        try:
            subprocess.run(
                command,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                creationflags=CREATE_NO_WINDOW,
                check=False,
            )
        except OSError:
            return False
        try:
            process.wait(timeout=10)
            return True
        except subprocess.TimeoutExpired:
            try:
                subprocess.run(
                    command,
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                    creationflags=CREATE_NO_WINDOW,
                    check=False,
                )
                process.wait(timeout=5)
                return True
            except (OSError, subprocess.TimeoutExpired):
                return False

    try:
        os.killpg(process.pid, signal.SIGTERM)
    except ProcessLookupError:
        return True
    except OSError:
        return False
    try:
        process.wait(timeout=10)
        return True
    except subprocess.TimeoutExpired:
        try:
            os.killpg(process.pid, signal.SIGKILL)
        except ProcessLookupError:
            return True
        except OSError:
            return False
        try:
            process.wait(timeout=5)
            return True
        except subprocess.TimeoutExpired:
            return False


def stop_processes(processes: tuple[subprocess.Popen[bytes] | None, ...] | list[object]) -> bool:
    stopped = True
    for process in processes:
        try:
            current = stop_process(process)  # type: ignore[arg-type]
        except Exception:
            current = False
        stopped = current and stopped
    return stopped


def write_metadata(path: Path, metadata: dict[str, object]) -> None:
    path.write_text(json.dumps(metadata, ensure_ascii=False, indent=2), encoding="utf-8")


def tail(path: Path, lines: int = 60) -> str:
    if not path.exists():
        return ""
    return "\n".join(path.read_text(encoding="utf-8", errors="replace").splitlines()[-lines:])


def remaining_upload_files(upload_dir: Path) -> list[Path]:
    return sorted(
        (path for path in upload_dir.rglob("*") if path.is_file()),
        key=lambda path: path.as_posix(),
    )


def e2e_run_succeeded(
    *,
    playwright_code: int,
    shutdown_ok: bool,
    remaining_uploads: list[Path] | None,
) -> bool:
    return playwright_code == 0 and shutdown_ok and remaining_uploads == []


def main() -> int:
    args = parse_args()
    suffix = args.suffix or time.strftime("%Y%m%d_%H%M%S") + "_" + secrets.token_hex(3)
    if not suffix.replace("_", "").isalnum():
        raise ValueError("suffix 只能包含字母、数字和下划线。")

    backend_port, frontend_port = 18090, 15173
    if port_open(backend_port) or port_open(frontend_port):
        raise RuntimeError("18090 或 15173 已被占用；为避免误停其他进程，本轮不会启动。")

    db_name = f"buchuo_blog_e2e_{suffix}"
    artifact_dir = PROJECT_ROOT / ".tmp" / f"e2e-{suffix}"
    upload_dir = artifact_dir / "uploads"
    screenshot_dir = TESTS_DIR / "screenshots"
    artifact_dir.mkdir(parents=True, exist_ok=True)
    upload_dir.mkdir(parents=True, exist_ok=True)
    screenshot_dir.mkdir(parents=True, exist_ok=True)

    backend_config = read_dotenv(SERVER_ROOT / ".env")
    backend_config.update(selected_environment(os.environ, BACKEND_ENV_KEYS))
    cache_dir = PROJECT_ROOT / ".cache" / "go-build-task7"
    cache_dir.mkdir(parents=True, exist_ok=True)
    build_config = selected_environment(os.environ, BUILD_ENV_KEYS)
    build_config["GOCACHE"] = str(cache_dir.resolve())

    node = command_path("NODE_BINARY", "node")
    go = command_path("GO_BINARY", "go")
    playwright_modules = find_playwright_modules()
    environments = build_child_environments(
        host_env=os.environ,
        dotenv_env=backend_config,
        build_overrides=build_config,
        backend_overrides={
            "DB_NAME": db_name,
            "PORT": str(backend_port),
            "UPLOAD_DIR": str(upload_dir.resolve()),
            "CORS_ORIGINS": "http://127.0.0.1:15173,http://localhost:15173",
            "JWT_SECRET": "blog-v2-e2e-fixed-jwt-secret-2026-at-least-32-bytes",
            "ADMIN_USER": "e2e_admin",
            "ADMIN_PASS": "E2E-Only!9zQ_2026",
            "SITE_ORIGIN": "http://127.0.0.1:15173",
            "GIN_MODE": "release",
        },
        vite_overrides={
            "VITE_E2E_CACHE_DIR": str((artifact_dir / "vite-cache").resolve()),
        },
        playwright_overrides={
            "E2E_ADMIN_USER": "e2e_admin",
            "E2E_ADMIN_PASS": "E2E-Only!9zQ_2026",
            "E2E_SUFFIX": suffix,
            "BASE_URL": "http://127.0.0.1:15173",
            "SCREENSHOT_DIR": str(screenshot_dir.resolve()),
            "PLAYWRIGHT_NODE_MODULES": str(playwright_modules),
        },
    )
    build_env = environments["build"]
    backend_env = environments["backend"]
    vite_env = environments["vite"]
    playwright_env = environments["playwright"]

    backend_exe = artifact_dir / ("blog-v2-e2e.exe" if os.name == "nt" else "blog-v2-e2e")
    build_log = artifact_dir / "build.log"
    backend_log = artifact_dir / "backend.log"
    vite_log = artifact_dir / "vite.log"
    playwright_log = artifact_dir / "playwright.log"
    metadata_path = artifact_dir / "run.json"
    metadata: dict[str, object] = {
        "db_name": db_name,
        "upload_dir": str(upload_dir.resolve()),
        "artifact_dir": str(artifact_dir.resolve()),
        "screenshots": str(screenshot_dir.resolve()),
        "ports": {"backend": backend_port, "frontend": frontend_port},
        "pids": {},
    }
    write_metadata(metadata_path, metadata)

    with build_log.open("wb") as output:
        completed = subprocess.run(
            [go, "build", "-o", str(backend_exe), "."],
            cwd=SERVER_ROOT,
            env=build_env,
            stdout=output,
            stderr=subprocess.STDOUT,
            creationflags=CREATE_NO_WINDOW,
            check=False,
        )
    if completed.returncode:
        raise RuntimeError(f"Go 构建失败，详见 {build_log}")

    backend: subprocess.Popen[bytes] | None = None
    vite: subprocess.Popen[bytes] | None = None
    playwright: subprocess.Popen[bytes] | None = None
    backend_output = vite_output = playwright_output = None
    playwright_code = 1
    remaining_uploads: list[Path] | None = None
    shutdown_ok = True
    try:
        backend_output = backend_log.open("wb")
        backend = subprocess.Popen(
            [str(backend_exe)], cwd=SERVER_ROOT, env=backend_env,
            stdout=backend_output, stderr=subprocess.STDOUT,
            **process_group_options(),
        )
        metadata["pids"] = {"backend": backend.pid}
        write_metadata(metadata_path, metadata)
        wait_http("http://127.0.0.1:18090/api/health", backend, 60)

        vite_output = vite_log.open("wb")
        vite = subprocess.Popen(
            [node, str(WEB_ROOT / "node_modules" / "vite" / "bin" / "vite.js"),
             "--config", str(TESTS_DIR / "vite.e2e.config.js")],
            cwd=WEB_ROOT, env=vite_env,
            stdout=vite_output, stderr=subprocess.STDOUT,
            **process_group_options(),
        )
        metadata["pids"] = {"backend": backend.pid, "vite": vite.pid}
        write_metadata(metadata_path, metadata)
        wait_http("http://127.0.0.1:15173/", vite, 45)

        playwright_output = playwright_log.open("wb")
        playwright = subprocess.Popen(
            [node, str(TESTS_DIR / "e2e-smoke.mjs")],
            cwd=WEB_ROOT, env=playwright_env,
            stdout=playwright_output, stderr=subprocess.STDOUT,
            **process_group_options(),
        )
        metadata["pids"] = {"backend": backend.pid, "vite": vite.pid, "playwright": playwright.pid}
        write_metadata(metadata_path, metadata)
        try:
            playwright_code = playwright.wait(timeout=args.timeout)
            remaining_uploads = remaining_upload_files(upload_dir)
        except subprocess.TimeoutExpired:
            raise TimeoutError(f"Playwright 超过 {args.timeout}s，详见 {playwright_log}")
    finally:
        cleanup_ok = stop_processes((playwright, vite, backend))
        for output in (playwright_output, vite_output, backend_output):
            if output:
                output.close()
        deadline = time.monotonic() + 10
        while time.monotonic() < deadline and (port_open(backend_port) or port_open(frontend_port)):
            time.sleep(0.2)
        ports_closed = not port_open(backend_port) and not port_open(frontend_port)
        shutdown_ok = cleanup_ok and ports_closed

    print(f"DB_NAME={db_name}")
    print(f"UPLOAD_DIR={upload_dir.resolve()}")
    print(f"ARTIFACT_DIR={artifact_dir.resolve()}")
    print(f"SCREENSHOT_DIR={screenshot_dir.resolve()}")
    uploads_empty = remaining_uploads == []
    print(f"UPLOADS_EMPTY={str(uploads_empty).lower()}")
    if remaining_uploads:
        print(f"UPLOADS_REMAINING={len(remaining_uploads)}", file=sys.stderr)
    print(f"PORTS_CLOSED={str(shutdown_ok).lower()}")
    if playwright_code:
        print(tail(playwright_log), file=sys.stderr)
    return 0 if e2e_run_succeeded(
        playwright_code=playwright_code,
        shutdown_ok=shutdown_ok,
        remaining_uploads=remaining_uploads,
    ) else 1


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as error:
        print(f"E2E orchestration failed: {error}", file=sys.stderr)
        raise SystemExit(1)
