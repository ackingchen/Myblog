from __future__ import annotations

import importlib.util
import inspect
from pathlib import Path
import signal
import subprocess
import tempfile
import unittest
from unittest.mock import call, patch


SCRIPT_PATH = Path(__file__).with_name("e2e-smoke.py")
SPEC = importlib.util.spec_from_file_location("blog_v2_e2e_smoke", SCRIPT_PATH)
assert SPEC and SPEC.loader
smoke = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(smoke)


class FakeProcess:
    def __init__(self, *, timeout_once: bool = False) -> None:
        self.pid = 4321
        self.returncode = None
        self.timeout_once = timeout_once
        self.wait_calls: list[int] = []

    def poll(self):
        return None

    def wait(self, timeout: int):
        self.wait_calls.append(timeout)
        if self.timeout_once:
            self.timeout_once = False
            raise subprocess.TimeoutExpired("fake", timeout)
        self.returncode = 0
        return 0


class NeverExitProcess(FakeProcess):
    def wait(self, timeout: int):
        self.wait_calls.append(timeout)
        raise subprocess.TimeoutExpired("fake", timeout)


class ProcessTreeCleanupTests(unittest.TestCase):
    def test_declares_platform_specific_process_group_options(self):
        options = getattr(smoke, "process_group_options", None)
        self.assertTrue(callable(options), "missing process_group_options")
        self.assertEqual(options("posix"), {"start_new_session": True})
        self.assertEqual(options("nt"), {"creationflags": smoke.CREATE_NO_WINDOW})

    def test_windows_cleanup_targets_only_the_exact_recorded_root_pid_tree(self):
        command = getattr(smoke, "windows_tree_kill_command", None)
        self.assertTrue(callable(command), "missing windows_tree_kill_command")
        self.assertEqual(command(4321), ["taskkill", "/PID", "4321", "/T", "/F"])
        self.assertIn("platform", inspect.signature(smoke.stop_process).parameters)

        process = FakeProcess()
        with patch.object(smoke.subprocess, "run") as run:
            smoke.stop_process(process, platform="nt")

        run.assert_called_once()
        self.assertEqual(run.call_args.args[0], ["taskkill", "/PID", "4321", "/T", "/F"])
        self.assertEqual(process.wait_calls, [10])

    def test_posix_cleanup_terminates_then_kills_the_recorded_process_group(self):
        self.assertIn("platform", inspect.signature(smoke.stop_process).parameters)
        process = FakeProcess(timeout_once=True)
        with (
            patch.object(smoke.os, "killpg", create=True) as killpg,
            patch.object(smoke.signal, "SIGKILL", 9, create=True),
        ):
            smoke.stop_process(process, platform="posix")

        self.assertEqual(killpg.call_args_list, [call(4321, signal.SIGTERM), call(4321, 9)])
        self.assertEqual(process.wait_calls, [10, 5])

    def test_unreaped_windows_handle_reports_failure_without_raising(self):
        process = NeverExitProcess()
        with patch.object(smoke.subprocess, "run") as run:
            stopped = smoke.stop_process(process, platform="nt")

        self.assertFalse(stopped)
        self.assertEqual(run.call_count, 2)
        self.assertEqual(process.wait_calls, [10, 5])

    def test_cleanup_attempts_every_recorded_tree_even_after_one_failure(self):
        cleanup = getattr(smoke, "stop_processes", None)
        self.assertTrue(callable(cleanup), "missing stop_processes")
        processes = [FakeProcess(), FakeProcess(), FakeProcess()]
        with patch.object(smoke, "stop_process", side_effect=[False, True, True]) as stop:
            self.assertFalse(cleanup(processes))
        self.assertEqual(stop.call_count, 3)


class ChildEnvironmentIsolationTests(unittest.TestCase):
    def test_only_backend_receives_dotenv_and_backend_secrets(self):
        builder = getattr(smoke, "build_child_environments", None)
        self.assertTrue(callable(builder), "missing build_child_environments")

        environments = builder(
            host_env={
                "PATH": "host-path",
                "SYSTEMROOT": "C:\\Windows",
                "TEMP": "C:\\Temp",
                "DB_PASS": "host-db-secret",
                "JWT_SECRET": "host-jwt-secret",
                "UNRELATED_SECRET": "do-not-forward",
            },
            dotenv_env={
                "DB_USER": "dotenv-user",
                "DB_PASS": "dotenv-db-secret",
                "JWT_SECRET": "dotenv-jwt-secret",
            },
            build_overrides={"GOCACHE": "task-cache"},
            backend_overrides={
                "DB_NAME": "isolated",
                "JWT_SECRET": "e2e-jwt",
                "UPLOAD_DIR": "isolated-uploads",
            },
            vite_overrides={"VITE_E2E_CACHE_DIR": "vite-cache"},
            playwright_overrides={
                "BASE_URL": "http://127.0.0.1:15173",
                "E2E_ADMIN_PASS": "test-admin-pass",
            },
        )

        self.assertEqual(environments["backend"]["DB_USER"], "dotenv-user")
        self.assertEqual(environments["backend"]["DB_PASS"], "dotenv-db-secret")
        self.assertEqual(environments["backend"]["JWT_SECRET"], "e2e-jwt")
        self.assertEqual(environments["backend"]["UPLOAD_DIR"], "isolated-uploads")
        self.assertEqual(environments["build"]["GOCACHE"], "task-cache")
        self.assertEqual(environments["vite"]["VITE_E2E_CACHE_DIR"], "vite-cache")
        self.assertEqual(environments["playwright"]["E2E_ADMIN_PASS"], "test-admin-pass")

        for name in ("build", "vite", "playwright"):
            child = environments[name]
            self.assertNotIn("DB_USER", child)
            self.assertNotIn("DB_PASS", child)
            self.assertNotIn("JWT_SECRET", child)
            self.assertNotIn("UPLOAD_DIR", child)
            self.assertNotIn("UNRELATED_SECRET", child)

        main_source = inspect.getsource(smoke.main)
        self.assertIn("env=build_env", main_source)
        self.assertIn("env=backend_env", main_source)
        self.assertIn("env=vite_env", main_source)
        self.assertIn("env=playwright_env", main_source)
        self.assertNotIn("env=child_env", main_source)

    def test_go_runtime_paths_are_forwarded_only_to_the_build_environment(self):
        build_keys = getattr(smoke, "BUILD_ENV_KEYS", ())
        self.assertIn("GOPATH", build_keys)
        self.assertIn("GOMODCACHE", build_keys)

        main_source = inspect.getsource(smoke.main)
        self.assertIn("build_config = selected_environment(os.environ, BUILD_ENV_KEYS)", main_source)
        self.assertIn("build_overrides=build_config", main_source)


class UploadIsolationTests(unittest.TestCase):
    def test_remaining_upload_files_reports_files_but_ignores_directories(self):
        temp_root = smoke.PROJECT_ROOT / ".tmp"
        temp_root.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=temp_root) as directory:
            upload_dir = Path(directory)
            nested = upload_dir / "nested"
            nested.mkdir()
            leftover = nested / "leftover.png"
            leftover.write_bytes(b"not-an-image")

            remaining = smoke.remaining_upload_files(upload_dir)

        self.assertEqual(remaining, [leftover])

    def test_success_gate_requires_an_explicitly_checked_empty_upload_directory(self):
        gate = getattr(smoke, "e2e_run_succeeded", None)
        self.assertTrue(callable(gate), "missing e2e_run_succeeded")
        if not callable(gate):
            return

        self.assertTrue(gate(playwright_code=0, shutdown_ok=True, remaining_uploads=[]))
        self.assertFalse(gate(playwright_code=0, shutdown_ok=True, remaining_uploads=None))
        self.assertFalse(gate(playwright_code=0, shutdown_ok=True, remaining_uploads=[Path("leftover.png")]))
        self.assertFalse(gate(playwright_code=1, shutdown_ok=True, remaining_uploads=[]))
        self.assertFalse(gate(playwright_code=0, shutdown_ok=False, remaining_uploads=[]))

    def test_main_checks_the_isolated_upload_directory_after_playwright_finishes(self):
        main_source = inspect.getsource(smoke.main)
        wait_index = main_source.index("playwright_code = playwright.wait")
        upload_check_index = main_source.index("remaining_uploads = remaining_upload_files(upload_dir)")
        success_gate_index = main_source.index("e2e_run_succeeded(")

        self.assertGreater(upload_check_index, wait_index)
        self.assertGreater(success_gate_index, upload_check_index)


class ResponsiveRouteMatrixTests(unittest.TestCase):
	def test_all_public_and_admin_routes_use_the_five_viewport_audit_matrix(self):
		source = (SCRIPT_PATH.with_name("e2e-smoke.mjs")).read_text(encoding="utf-8")
		for width in (375, 414, 768, 1024, 1440):
			self.assertIn(f"width: {width},", source)
		for route_key in (
			"home", "posts", "post-detail", "moments", "collection",
			"archive", "tags", "links", "about", "search", "not-found",
			"admin-login", "admin-dashboard", "admin-posts", "admin-post-new",
			"admin-post-edit", "admin-moments", "admin-collection", "admin-music",
			"admin-media", "admin-links", "admin-comments", "admin-settings",
			"admin-console",
		):
			self.assertIn(f"key: '{route_key}'", source)

		matrix_start = source.index("async function auditRouteMatrix")
		matrix_end = source.index("async function assertEditorControlsReachable")
		matrix_source = source[matrix_start:matrix_end]
		self.assertIn("await auditFullPage(page, label)", matrix_source)
		self.assertIn("await page.screenshot", matrix_source)
		self.assertNotIn(".click(", matrix_source)
		self.assertIn("await auditRouteMatrix(page, publicAuditRoutes, checks)", source)
		self.assertIn("await auditRouteMatrix(page, LOGIN_AUDIT_ROUTES, checks)", source)
		self.assertIn("await auditRouteMatrix(page, adminAuditRoutes, checks)", source)


if __name__ == "__main__":
    unittest.main()
