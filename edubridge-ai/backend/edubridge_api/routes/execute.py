import os
import shutil
import subprocess
import tempfile
import threading
import time
from typing import Any

from flask import Blueprint, jsonify, request

from ..middleware.auth import require_auth

execute_bp = Blueprint("execute", __name__)

MAX_OUTPUT_CHARS = 16 * 1024
EXECUTION_TIMEOUT_SECONDS = 5
_EXEC_SEMAPHORE = threading.Semaphore(2)


def get_sandbox_status() -> dict[str, Any]:
    mode = os.getenv("SANDBOX_MODE", "disabled").strip().lower()
    docker_bin = shutil.which("docker")
    if mode == "docker" and docker_bin:
        return {"enabled": True, "mode": "docker", "sandboxed": True}
    return {
        "enabled": False,
        "mode": "disabled",
        "sandboxed": False,
        "reason": "Host arbitrary code execution is disabled because no isolated Docker/OS sandbox is available.",
    }


def _truncate(text: str) -> str:
    if len(text) <= MAX_OUTPUT_CHARS:
        return text
    return text[:MAX_OUTPUT_CHARS] + "\n...[output truncated at 16KB limit]"


def _execute_in_docker(language: str, code: str, stdin_input: str = "") -> dict[str, Any]:
    lang = (language or "python").lower()
    is_js = lang in ("javascript", "js", "node")
    image = "node:22-alpine" if is_js else "python:3.12-alpine"
    filename = "main.js" if is_js else "main.py"
    runtime_cmd = ["node", f"/work/{filename}"] if is_js else ["python3", f"/work/{filename}"]

    acquired = _EXEC_SEMAPHORE.acquire(timeout=2.0)
    if not acquired:
        return {
            "stdout": "",
            "stderr": "SandboxBusy: Maximum concurrent sandbox executions reached. Try again shortly.",
            "time_ms": 0,
            "exit_code": 429,
            "sandboxed": True,
        }

    temp_dir = None
    try:
        temp_dir = tempfile.mkdtemp(prefix="eb_sandbox_")
        target_file = os.path.join(temp_dir, filename)
        with open(target_file, "w", encoding="utf-8") as fh:
            fh.write(code)

        docker_cmd = [
            "docker",
            "run",
            "--rm",
            "-i",
            "--network",
            "none",
            "--memory",
            "128m",
            "--cpus",
            "0.5",
            "--pids-limit",
            "32",
            "--read-only",
            "-v",
            f"{temp_dir}:/work:ro",
            image,
            *runtime_cmd,
        ]
        start = time.time()
        proc = subprocess.run(
            docker_cmd,
            input=stdin_input or None,
            capture_output=True,
            text=True,
            timeout=EXECUTION_TIMEOUT_SECONDS,
        )
        return {
            "stdout": _truncate((proc.stdout or "").rstrip()),
            "stderr": _truncate((proc.stderr or "").rstrip()),
            "time_ms": round((time.time() - start) * 1000),
            "exit_code": proc.returncode,
            "sandboxed": True,
        }
    except subprocess.TimeoutExpired:
        return {
            "stdout": "",
            "stderr": f"TimeoutError: Sandboxed execution exceeded {EXECUTION_TIMEOUT_SECONDS}s limit.",
            "time_ms": EXECUTION_TIMEOUT_SECONDS * 1000,
            "exit_code": 124,
            "sandboxed": True,
        }
    except Exception as exc:
        return {
            "stdout": "",
            "stderr": f"SandboxError: {exc}",
            "time_ms": 0,
            "exit_code": 1,
            "sandboxed": True,
        }
    finally:
        _EXEC_SEMAPHORE.release()
        if temp_dir and os.path.exists(temp_dir):
            shutil.rmtree(temp_dir, ignore_errors=True)


@execute_bp.get("/status")
@require_auth
def sandbox_status():
    return jsonify(get_sandbox_status())


@execute_bp.post("/")
@require_auth
def execute_code():
    status = get_sandbox_status()
    if not status["enabled"]:
        return (
            jsonify(
                {
                    "error": status["reason"],
                    "code": "SANDBOX_UNAVAILABLE",
                    "sandboxed": False,
                }
            ),
            503,
        )

    body = request.get_json(silent=True) or {}
    code = body.get("code")
    language = body.get("language") or "python"
    test_cases = body.get("test_cases")

    if not isinstance(code, str):
        return jsonify({"error": "Code must be a string."}), 400
    if len(code) > 32768:
        return jsonify({"error": "Code exceeds maximum allowed 32KB size."}), 400

    if not isinstance(test_cases, list) or not test_cases:
        return jsonify(_execute_in_docker(language, code))

    is_js = str(language).lower() in ("javascript", "js", "node")
    results = []
    all_passed = True
    total_time = 0

    for i, tc in enumerate(test_cases[:10]):
        test_code = code
        invocation = tc.get("invocation") if isinstance(tc, dict) else None
        if invocation:
            if is_js:
                test_code = f"{code}\nconsole.log({invocation});"
            else:
                test_code = f"{code}\nprint({invocation})"

        res = _execute_in_docker(language, test_code, str(tc.get("input") or ""))
        total_time += res["time_ms"]
        actual = res["stdout"].strip()
        expected = str(tc.get("expected") or "").strip()
        passed = (not res["stderr"]) and actual == expected
        if not passed:
            all_passed = False

        results.append(
            {
                "name": tc.get("name") or f"Test Case {i + 1}",
                "input": tc.get("input") or invocation or "",
                "expected": expected,
                "actual": actual,
                "error": res["stderr"] or None,
                "passed": passed,
                "time_ms": res["time_ms"],
            }
        )

    return jsonify(
        {
            "sandboxed": True,
            "all_passed": all_passed,
            "passed_count": sum(1 for t in results if t["passed"]),
            "total_count": len(results),
            "total_time_ms": total_time,
            "test_cases_results": results,
        }
    )
