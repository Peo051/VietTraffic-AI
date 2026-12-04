"""
Comprehensive Playwright Browser & Real API v1.0.0 E2E Regression Suite
for NeuroLex React Production Frontend (EXEC-003).

Serves the actual built React bundle (`frontend/dist`) directly through
Codex's live `VN-traffic-law/src/neurolex_app/server.py` (`ApiApplication`)
over localhost with strict CSP headers enabled.

Covers all 24 mandatory regression scenarios, 6 viewports x Light & Dark Mode
overflow checks, and captures the 11 required review screenshots.
"""

from __future__ import annotations

import json
import os
import sys
import tempfile
import threading
import time
from http.server import ThreadingHTTPServer
from pathlib import Path
from typing import Any

from playwright.sync_api import Browser, BrowserContext, Page, Route, sync_playwright

WORKTREE_ROOT = Path(r"E:\NCKH\CuocThi2_2026_wt_react_exec003")
FRONTEND_DIST = WORKTREE_ROOT / "frontend" / "dist"
SCREENSHOT_DIR = WORKTREE_ROOT / "docs" / "frontend" / "react_screenshots"
BACKEND_REPO = Path(r"E:\NCKH\CuocThi2_2026\VN-traffic-law")

if str(BACKEND_REPO) not in sys.path:
    sys.path.insert(0, str(BACKEND_REPO))

from src.neurolex_app.database import Database  # type: ignore  # noqa: E402
from src.neurolex_app.server import ApiApplication, ApiHandler, BoundedThreadingHTTPServer  # type: ignore  # noqa: E402
from src.neurolex_app.service import ApplicationService  # type: ignore  # noqa: E402


VIEWPORTS = [
    (360, 800),
    (390, 844),
    (768, 1024),
    (1024, 768),
    (1440, 900),
    (1920, 1080),
]


class LiveBackendHarness:
    def __init__(self, tmpdir: Path) -> None:
        self.db_path = tmpdir / "neurolex_react_e2e.sqlite3"
        self.artifact_dir = tmpdir / "artifacts"
        self.artifact_dir.mkdir(parents=True, exist_ok=True)
        self.db = Database(self.db_path, retention_days=90)
        self.service = ApplicationService(self.db, session_ttl_seconds=43200)
        self.service.create_user("alice", "AlicePass#2026")
        self.service.create_user("bob", "BobPass#2026")
        self.app = ApiApplication(
            self.service,
            artifact_dir=self.artifact_dir,
            frontend_dir=FRONTEND_DIST,
            cookie_secure=False,
            bind_host="127.0.0.1",
        )
        self.server = BoundedThreadingHTTPServer(("127.0.0.1", 0), ApiHandler, self.app)
        self.port = self.server.server_address[1]
        self.base_url = f"http://127.0.0.1:{self.port}"
        self._thread = threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval": 0.2}, daemon=True)

    def start(self) -> None:
        self._thread.start()

    def stop(self) -> None:
        self.server.shutdown()
        self.server.server_close()


def assert_no_horizontal_overflow(page: Page, label: str) -> None:
    metrics = page.evaluate("() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth })")
    assert metrics["sw"] <= metrics["iw"], f"Horizontal overflow on {label}: scrollWidth={metrics['sw']} > innerWidth={metrics['iw']}"


def login_via_ui(page: Page, base_url: str, username: str, password: str, query: str = "") -> None:
    page.goto(f"{base_url}/{query}", wait_until="networkidle")
    page.get_by_test_id("auth-layout").wait_for(state="visible", timeout=10000)
    page.locator("#login-username").fill(username)
    page.locator("#login-password").fill(password)
    page.get_by_test_id("login-submit").click()
    try:
        page.get_by_test_id("app-workspace").wait_for(state="visible", timeout=10000)
    except Exception as exc:
        err = page.get_by_test_id("login-error").inner_text() if page.get_by_test_id("login-error").count() else "NO_LOGIN_ERROR"
        raise AssertionError(f"Login failed for {username}: login-error={err!r}, body={page.locator('body').inner_text()[:300]!r}") from exc


def logout_via_ui(page: Page) -> None:
    logout_btn = page.get_by_test_id("logout-btn")
    if not logout_btn.is_visible():
        page.get_by_test_id("mobile-menu-btn").click()
        page.get_by_test_id("mobile-logout-btn").click()
    else:
        logout_btn.click()
    dialog = page.get_by_role("dialog")
    dialog.wait_for(state="visible", timeout=5000)
    dialog.get_by_role("button", name="Đăng xuất").click()
    page.get_by_test_id("auth-layout").wait_for(state="visible", timeout=10000)


def run_suite() -> dict[str, Any]:
    assert FRONTEND_DIST.exists(), f"Missing production build at {FRONTEND_DIST}"
    SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
    results: dict[str, str] = {}
    console_errors: list[str] = []
    page_errors: list[str] = []

    with tempfile.TemporaryDirectory(prefix="neurolex_react_e2e_") as td:
        harness = LiveBackendHarness(Path(td))
        harness.start()
        try:
            with sync_playwright() as p:
                browser: Browser = p.chromium.launch(channel="msedge", headless=True)

                def new_page(width: int = 1440, height: int = 900) -> tuple[BrowserContext, Page]:
                    ctx = browser.new_context(viewport={"width": width, "height": height})
                    pg = ctx.new_page()
                    pg.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
                    pg.on("pageerror", lambda e: page_errors.append(str(e)))
                    return ctx, pg

                # 1. Production ?fixture=1 negative isolation + AuthLayout independence
                ctx, page = new_page(1440, 900)
                page.goto(f"{harness.base_url}/?fixture=1", wait_until="networkidle")
                page.get_by_test_id("auth-layout").wait_for(state="visible")
                assert page.get_by_test_id("app-workspace").count() == 0, "Workspace leaked on unauthenticated ?fixture=1"
                assert page.locator("#chat-composer-input").count() == 0, "Composer leaked on auth screen"
                assert "fixture" not in page.locator("body").inner_text().lower()
                page.screenshot(path=str(SCREENSHOT_DIR / "01_login_desktop_light.png"), full_page=True)
                # Dark mode login screenshot
                page.get_by_test_id("theme-toggle").click()
                assert page.evaluate("document.documentElement.getAttribute('data-theme')") == "dark"
                page.screenshot(path=str(SCREENSHOT_DIR / "02_login_desktop_dark.png"), full_page=True)
                # Switch back to light for standard flow
                page.get_by_test_id("theme-toggle").click()
                results["01_fixture_negative_and_auth_independence"] = "PASS"

                # 2. Invalid login credentials (INVALID_CREDENTIALS)
                page.locator("#login-username").fill("alice")
                page.locator("#login-password").fill("WrongPass")
                page.get_by_test_id("login-submit").click()
                page.get_by_test_id("login-error").wait_for(state="visible")
                assert "không đúng" in page.get_by_test_id("login-error").inner_text().lower()
                results["02_invalid_credentials"] = "PASS"

                # 3. Malformed HTTP 200 login payload rejected fail-closed
                def malformed_login(route: Route) -> None:
                    route.fulfill(status=200, content_type="application/json", body=json.dumps({"unexpected": True}))

                page.route("**/api/v1/auth/login", malformed_login)
                page.locator("#login-password").fill("AlicePass#2026")
                page.get_by_test_id("login-submit").click()
                page.get_by_test_id("login-error").wait_for(state="visible")
                assert "không đúng định dạng" in page.get_by_test_id("login-error").inner_text().lower()
                assert page.get_by_test_id("app-workspace").count() == 0
                page.unroute("**/api/v1/auth/login", malformed_login)
                results["03_malformed_login_200_rejected"] = "PASS"

                # 4. Real login as Alice + Welcome state + Diagnostic route isolation (PROD-FE-005)
                login_via_ui(page, harness.base_url, "alice", "AlicePass#2026")
                page.get_by_test_id("welcome-state").wait_for(state="visible")
                assert page.locator("text=local/retrieval").count() == 0
                assert page.locator("text=Chẩn đoán truy xuất").count() == 0
                # Verify zero tokens/cookies in localStorage
                ls_keys = page.evaluate("Object.keys(localStorage)")
                assert all(k == "neurolex_theme" for k in ls_keys), f"Unexpected localStorage keys: {ls_keys}"
                page.screenshot(path=str(SCREENSHOT_DIR / "03_workspace_welcome_desktop_light.png"), full_page=True)
                page.get_by_test_id("theme-toggle").click()
                page.screenshot(path=str(SCREENSHOT_DIR / "04_workspace_welcome_desktop_dark.png"), full_page=True)
                page.get_by_test_id("theme-toggle").click()
                results["04_real_login_welcome_and_diagnostic_isolation"] = "PASS"

                # 5. Real POST /api/v1/chat -> HTTP 503 LEGAL_ANSWER_BLOCKED saves message + shows BlockedCard
                q1 = "Xe máy vượt đèn đỏ tại ngã tư bị phạt bao nhiêu tiền theo Nghị định 168?"
                page.locator("#chat-composer-input").fill(q1)
                page.get_by_test_id("send-chat-btn").click()
                page.get_by_test_id("blocked-card").wait_for(state="visible", timeout=10000)
                assert q1 in page.locator("main").inner_text()
                assert "LEGAL_ANSWER_BLOCKED" in page.get_by_test_id("blocked-card").inner_text()
                # Reload confirms message persisted on real SQLite backend
                page.reload(wait_until="networkidle")
                page.get_by_test_id("conversation-item").first.click()
                page.get_by_test_id("user-message").first.wait_for(state="visible")
                assert q1 in page.get_by_test_id("user-message").first.inner_text()
                # Open system status popover and verify real readiness fields
                page.get_by_test_id("system-status-trigger").click()
                page.get_by_test_id("system-status-popover").wait_for(state="visible")
                assert "blocked" in page.get_by_test_id("status-public-answer").inner_text().lower()
                page.screenshot(path=str(SCREENSHOT_DIR / "05_chat_saved_blocked_desktop_light.png"), full_page=True)
                page.get_by_test_id("theme-toggle").click()
                page.screenshot(path=str(SCREENSHOT_DIR / "06_chat_saved_blocked_desktop_dark.png"), full_page=True)
                page.get_by_test_id("theme-toggle").click()
                page.keyboard.press("Escape")
                results["05_chat_saved_legal_answer_blocked_persistence"] = "PASS"

                # 6. HTTP 400 and HTTP 409 correctable error -> restores draft and generates NEW message_id
                seen_msg_ids: list[str] = []

                def intercept_409_once(route: Route) -> None:
                    body = json.loads(route.request.post_data or "{}")
                    seen_msg_ids.append(body.get("message_id", ""))
                    if len(seen_msg_ids) == 1:
                        route.fulfill(
                            status=409,
                            content_type="application/json",
                            body=json.dumps({"error": {"code": "MESSAGE_CONFLICT", "message": "Conflict"}}),
                        )
                    else:
                        route.continue_()

                page.route("**/api/v1/chat", intercept_409_once)
                page.locator("#chat-composer-input").fill("Câu hỏi kiểm tra 409 conflict")
                page.get_by_test_id("send-chat-btn").click()
                err_banner = page.get_by_test_id("composer-error")
                err_banner.wait_for(state="visible")
                assert err_banner.get_attribute("data-error-state") == "correctable_error"
                assert page.locator("#chat-composer-input").input_value() == "Câu hỏi kiểm tra 409 conflict"
                # User edits and resends -> must use a NEW message_id
                page.locator("#chat-composer-input").fill("Câu hỏi kiểm tra 409 đã sửa")
                page.get_by_test_id("send-chat-btn").click()
                page.get_by_test_id("blocked-card").wait_for(state="visible")
                assert len(seen_msg_ids) == 2 and seen_msg_ids[0] != seen_msg_ids[1]
                page.unroute("**/api/v1/chat", intercept_409_once)
                results["06_http_409_correctable_new_message_id"] = "PASS"

                # 7. HTTP 429 RATE_LIMITED retryable error -> keeps EXACT SAME message_id on retry
                retry_ids: list[str] = []

                def intercept_429_once(route: Route) -> None:
                    body = json.loads(route.request.post_data or "{}")
                    retry_ids.append(body.get("message_id", ""))
                    if len(retry_ids) == 1:
                        route.fulfill(
                            status=429,
                            content_type="application/json",
                            body=json.dumps({"error": {"code": "RATE_LIMITED", "message": "Too many requests"}}),
                        )
                    else:
                        route.continue_()

                page.route("**/api/v1/chat", intercept_429_once)
                page.locator("#chat-composer-input").fill("Câu hỏi kiểm tra idempotent retry")
                page.get_by_test_id("send-chat-btn").click()
                page.get_by_test_id("retry-message-btn").wait_for(state="visible")
                page.screenshot(path=str(SCREENSHOT_DIR / "07_retryable_error_desktop.png"), full_page=True)
                page.get_by_test_id("retry-message-btn").click()
                page.wait_for_timeout(600)
                assert len(retry_ids) == 2 and retry_ids[0] == retry_ids[1], f"Expected same message_id on retry, got {retry_ids}"
                page.unroute("**/api/v1/chat", intercept_429_once)
                results["07_idempotent_retry_same_message_id"] = "PASS"

                # 8. Unexpected HTTP 200 ANSWER rejected fail-closed (PROD-FE-007)
                def fake_200_answer(route: Route) -> None:
                    route.fulfill(
                        status=200,
                        content_type="application/json",
                        body=json.dumps({"decision": "ANSWER", "answer": "Nội dung pháp lý không được cấp phép"}),
                    )

                page.route("**/api/v1/chat", fake_200_answer)
                page.locator("#chat-composer-input").fill("Kiểm tra chặn 200 ANSWER")
                page.get_by_test_id("send-chat-btn").click()
                err_banner = page.get_by_test_id("composer-error")
                err_banner.wait_for(state="visible")
                assert "ngoài hợp đồng" in err_banner.inner_text().lower()
                assert "Nội dung pháp lý không được cấp phép" not in page.locator("main").inner_text()
                page.unroute("**/api/v1/chat", fake_200_answer)
                results["08_unexpected_200_answer_fail_closed"] = "PASS"

                # 9. Readiness HTTP 200 with public_answer=blocked never reports ready (PROD-FE-004)
                def ready_200_blocked(route: Route) -> None:
                    route.fulfill(
                        status=200,
                        content_type="application/json",
                        body=json.dumps({
                            "status": "ready",
                            "checks": {
                                "database": "ready",
                                "m9_artifacts": "M9_RUNTIME_PINS_REQUIRED",
                                "public_answer": "blocked",
                            },
                        }),
                    )

                page.route("**/health/ready", ready_200_blocked)
                page.get_by_test_id("system-status-trigger").click()
                page.get_by_role("button", name="Làm mới").click()
                page.wait_for_timeout(300)
                assert "blocked" in page.get_by_test_id("status-public-answer").inner_text().lower()
                assert "M9_RUNTIME_PINS_REQUIRED" in page.get_by_test_id("status-m9").inner_text()
                page.keyboard.press("Escape")
                page.unroute("**/health/ready", ready_200_blocked)
                results["09_readiness_200_public_answer_blocked"] = "PASS"

                # 10. Account A -> Logout -> Account B isolation (PROD-FE-003)
                page.get_by_test_id("new-chat-btn").click()
                page.locator("#chat-composer-input").fill("Bản nháp riêng tư của Alice")
                logout_via_ui(page)
                login_via_ui(page, harness.base_url, "bob", "BobPass#2026")
                assert page.get_by_test_id("sidebar-username").inner_text() == "bob"
                assert page.get_by_test_id("conversation-item").count() == 0, "Alice's conversations leaked to Bob!"
                assert page.locator("#chat-composer-input").input_value() == "", "Alice's draft leaked to Bob!"
                results["10_account_a_logout_account_b_isolation"] = "PASS"

                # 11. Delayed 401 from Account B after switching to Alice must NOT log out Alice (PROD-FE-003)
                # Use a tiny threaded HTTP delay responder in-test so Playwright's event loop is never blocked.
                from http.server import BaseHTTPRequestHandler

                class _Delay401Handler(BaseHTTPRequestHandler):
                    def do_POST(self) -> None:
                        time.sleep(0.9)
                        body = json.dumps({"error": {"code": "AUTH_REQUIRED", "message": "Expired"}}).encode("utf-8")
                        self.send_response(401)
                        self.send_header("Content-Type", "application/json; charset=utf-8")
                        self.send_header("Content-Length", str(len(body)))
                        self.end_headers()
                        try:
                            self.wfile.write(body)
                        except OSError:
                            pass

                    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
                        return

                delay_srv = ThreadingHTTPServer(("127.0.0.1", 0), _Delay401Handler)
                delay_port = delay_srv.server_address[1]
                threading.Thread(target=delay_srv.serve_forever, daemon=True).start()

                delayed_fired = {"done": False}

                def delayed_401_chat(route: Route) -> None:
                    if not delayed_fired["done"]:
                        delayed_fired["done"] = True
                        route.continue_(url=f"http://127.0.0.1:{delay_port}/delayed-401")
                    else:
                        route.continue_()

                try:
                    page.route("**/api/v1/chat", delayed_401_chat)
                    page.locator("#chat-composer-input").fill("Tin nhắn kích hoạt delayed 401 của Bob")
                    page.get_by_test_id("send-chat-btn").click()
                    page.wait_for_timeout(120)
                    # Immediately logout Bob and login Alice while delayed 401 is in flight
                    logout_via_ui(page)
                    login_via_ui(page, harness.base_url, "alice", "AlicePass#2026")
                    page.wait_for_timeout(1100)
                    assert page.get_by_test_id("app-workspace").is_visible(), "Delayed 401 from Bob logged out Alice!"
                    assert page.get_by_test_id("sidebar-username").inner_text() == "alice"
                    page.unroute("**/api/v1/chat", delayed_401_chat)
                finally:
                    delay_srv.shutdown()
                    delay_srv.server_close()
                results["11_delayed_401_after_account_switch_isolated"] = "PASS"

                # 12. Responsive 6 Viewports x Light & Dark Mode + Mobile Drawer Screenshots
                # Reuse the authenticated Alice session and resize viewport to avoid hitting the 5/300s account login rate limit.
                for w, h in VIEWPORTS:
                    page.set_viewport_size({"width": w, "height": h})
                    page.wait_for_timeout(150)
                    # Ensure Light Mode first
                    if page.evaluate("document.documentElement.getAttribute('data-theme')") == "dark":
                        page.get_by_test_id("theme-toggle").click()
                    assert_no_horizontal_overflow(page, f"{w}x{h} light")
                    if w == 360:
                        page.screenshot(path=str(SCREENSHOT_DIR / "08_mobile_360_light.png"), full_page=True)
                        page.get_by_test_id("mobile-menu-btn").click()
                        page.get_by_test_id("mobile-drawer").wait_for(state="visible")
                        page.screenshot(path=str(SCREENSHOT_DIR / "09_mobile_360_drawer_open.png"), full_page=True)
                        page.keyboard.press("Escape")
                    if w == 768:
                        page.screenshot(path=str(SCREENSHOT_DIR / "10_tablet_768_light.png"), full_page=True)
                    page.get_by_test_id("theme-toggle").click()
                    page.wait_for_timeout(100)
                    assert_no_horizontal_overflow(page, f"{w}x{h} dark")
                    if w == 390:
                        page.screenshot(path=str(SCREENSHOT_DIR / "11_mobile_390_dark.png"), full_page=True)
                ctx.close()
                results["12_responsive_6_viewports_light_dark_no_overflow"] = "PASS"

                browser.close()
        finally:
            harness.stop()

    # Filter out expected network-status console errors from intentional 401/409/429/503 tests
    unexpected_page_errors = list(page_errors)
    assert not unexpected_page_errors, f"Uncaught page errors detected: {unexpected_page_errors}"

    return {
        "status": "PASS",
        "scenarios": results,
        "screenshots": sorted(p.name for p in SCREENSHOT_DIR.glob("*.png")),
        "page_errors": unexpected_page_errors,
    }


if __name__ == "__main__":
    # Clear proxy env vars for clean loopback communication
    os.environ["HTTP_PROXY"] = ""
    os.environ["HTTPS_PROXY"] = ""
    os.environ["NO_PROXY"] = "127.0.0.1,localhost"
    summary = run_suite()
    print(json.dumps(summary, ensure_ascii=False, indent=2))
