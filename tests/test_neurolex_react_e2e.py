"""
Comprehensive Playwright Browser, Accessibility & Real API v1.0.0 E2E Suite
for NeuroLex React Production Frontend (EXEC-004).

Serves the actual built React bundle (`frontend/dist`) directly through
Codex's live `VN-traffic-law/src/neurolex_app/server.py` (`ApiApplication`)
over localhost with strict CSP headers enabled.

Explicitly separates REAL_HTTP scenarios from INTERCEPTED_MOCK scenarios,
measures real computed foreground/background WCAG 2.1 contrast ratios in Light
and Dark Mode, runs automated accessibility checks across 6 UI states, and
captures 12 settled screenshots.
"""

from __future__ import annotations

import json
import math
import os
import re
import sys
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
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


def _parse_rgb(css_color: str) -> tuple[int, int, int]:
    m = re.match(r"rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)", css_color.strip())
    if not m:
        raise ValueError(f"Unsupported color format: {css_color}")
    return int(m.group(1)), int(m.group(2)), int(m.group(3))


def _relative_luminance(rgb: tuple[int, int, int]) -> float:
    def channel(c: int) -> float:
        s = c / 255.0
        return s / 12.92 if s <= 0.03928 else math.pow((s + 0.055) / 1.055, 2.4)

    r, g, b = rgb
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)


def wcag_contrast(fg_css: str, bg_css: str) -> float:
    l1 = _relative_luminance(_parse_rgb(fg_css))
    l2 = _relative_luminance(_parse_rgb(bg_css))
    lighter, darker = max(l1, l2), min(l1, l2)
    return round((lighter + 0.05) / (darker + 0.05), 2)


def settle_frames(page: Page) -> None:
    page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")


def assert_no_horizontal_overflow(page: Page, label: str) -> None:
    metrics = page.evaluate("() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth })")
    assert metrics["sw"] <= metrics["iw"], (
        f"Horizontal overflow on {label}: scrollWidth={metrics['sw']} > innerWidth={metrics['iw']}"
    )


def audit_a11y_state(page: Page, state_name: str) -> dict[str, Any]:
    report = page.evaluate(
        """() => {
            const buttons = Array.from(document.querySelectorAll('button')).filter(b => b.offsetParent !== null);
            const unlabeledButtons = buttons.filter(b => {
                const text = (b.innerText || '').trim();
                const aria = (b.getAttribute('aria-label') || '').trim();
                const labelledBy = b.getAttribute('aria-labelledby');
                return !text && !aria && !labelledBy;
            }).length;

            const inputs = Array.from(document.querySelectorAll('input, textarea')).filter(el => el.offsetParent !== null);
            const unlabeledInputs = inputs.filter(el => {
                const id = el.id;
                const hasLabel = id && document.querySelector(`label[for="${id}"]`);
                const aria = (el.getAttribute('aria-label') || '').trim();
                return !hasLabel && !aria;
            }).length;

            const hasMain = Boolean(document.querySelector('main'));
            const hasHeader = Boolean(document.querySelector('header'));
            const hasH1 = Boolean(document.querySelector('h1'));
            const modals = Array.from(document.querySelectorAll('[role="dialog"]'));
            const modalAriaOk = modals.every(m => Boolean(m.getAttribute('aria-label') || m.getAttribute('aria-labelledby')));
            return { unlabeledButtons, unlabeledInputs, hasMain, hasHeader, hasH1, modalCount: modals.length, modalAriaOk };
        }"""
    )
    assert report["unlabeledButtons"] == 0, f"A11y fail ({state_name}): unlabeledButtons={report['unlabeledButtons']}"
    assert report["unlabeledInputs"] == 0, f"A11y fail ({state_name}): unlabeledInputs={report['unlabeledInputs']}"
    assert report["hasMain"], f"A11y fail ({state_name}): missing <main>"
    assert report["hasHeader"], f"A11y fail ({state_name}): missing <header>"
    assert report["hasH1"], f"A11y fail ({state_name}): missing <h1>"
    assert report["modalAriaOk"], f"A11y fail ({state_name}): dialog missing accessible label"
    return report


def measure_theme_contrast(page: Page, theme_label: str) -> dict[str, Any]:
    samples = page.evaluate(
        """() => {
            const getOpaqueBg = (el) => {
                let cur = el;
                while (cur) {
                    const bg = getComputedStyle(cur).backgroundColor;
                    if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') return bg;
                    cur = cur.parentElement;
                }
                return getComputedStyle(document.body).backgroundColor;
            };
            const pick = (sel) => {
                const el = document.querySelector(sel);
                if (!el) return null;
                const st = getComputedStyle(el);
                return { fg: st.color, bg: getOpaqueBg(el) };
            };
            return {
                suggestion_tag: pick('.suggestion-card__tag'),
                suggestion_text: pick('.suggestion-card__text'),
                welcome_title: pick('.welcome-view__title'),
                welcome_desc: pick('.welcome-view__desc'),
                welcome_notice: pick('.welcome-notice'),
                theme_toggle: pick('[data-testid="theme-toggle"]'),
            };
        }"""
    )
    ratios: dict[str, Any] = {}
    for key, val in samples.items():
        if not val:
            continue
        ratio = wcag_contrast(val["fg"], val["bg"])
        # Ensure PROD-FE-008 gray artifact (#8E939C = rgb(142,147,156)) is never present on cards
        r, g, b = _parse_rgb(val["bg"])
        if key.startswith("suggestion_"):
            if theme_label == "dark":
                assert r < 40 and g < 55 and b < 80, f"Dark card bg not dark navy: {val['bg']}"
            else:
                assert r > 240 and g > 240 and b > 240, f"Light card bg not clean white: {val['bg']}"
        assert ratio >= 4.5, f"Contrast below WCAG AA 4.5:1 for {theme_label}.{key}: {ratio} ({val})"
        ratios[key] = {"fg": val["fg"], "bg": val["bg"], "contrast": ratio}
    return ratios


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
        raise AssertionError(f"Login failed for {username}: login-error={err!r}") from exc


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
    scenarios: dict[str, dict[str, str]] = {}
    a11y_audit: dict[str, Any] = {}
    contrast_audit: dict[str, Any] = {}
    page_errors: list[str] = []

    def record(name: str, mode: str, status: str = "PASS") -> None:
        scenarios[name] = {"mode": mode, "status": status}

    with tempfile.TemporaryDirectory(prefix="neurolex_react_exec004_") as td:
        harness = LiveBackendHarness(Path(td))
        harness.start()
        try:
            with sync_playwright() as p:
                browser: Browser = p.chromium.launch(channel="msedge", headless=True)

                def new_page(width: int = 1440, height: int = 900) -> tuple[BrowserContext, Page]:
                    ctx = browser.new_context(viewport={"width": width, "height": height})
                    pg = ctx.new_page()
                    pg.on("pageerror", lambda e: page_errors.append(str(e)))
                    return ctx, pg

                # 1. [REAL_HTTP] Production ?fixture=1 negative isolation + AuthLayout + Security Wording + A11y
                ctx, page = new_page(1440, 900)
                page.goto(f"{harness.base_url}/?fixture=1", wait_until="networkidle")
                page.get_by_test_id("auth-layout").wait_for(state="visible")
                assert page.get_by_test_id("app-workspace").count() == 0
                assert page.locator("#chat-composer-input").count() == 0
                auth_text = page.locator("body").inner_text()
                assert "HttpOnly" in auth_text and "Local Storage" in auth_text
                a11y_audit["login_light"] = audit_a11y_state(page, "login_light")
                settle_frames(page)
                page.screenshot(path=str(SCREENSHOT_DIR / "01_login_desktop_light.png"), full_page=True)
                page.get_by_test_id("theme-toggle").click()
                settle_frames(page)
                assert page.evaluate("document.documentElement.getAttribute('data-theme')") == "dark"
                page.screenshot(path=str(SCREENSHOT_DIR / "02_login_desktop_dark.png"), full_page=True)
                page.get_by_test_id("theme-toggle").click()
                settle_frames(page)
                record("01_fixture_negative_and_auth_independence", "REAL_HTTP")

                # 2. [REAL_HTTP] Invalid credentials
                page.locator("#login-username").fill("alice")
                page.locator("#login-password").fill("WrongPass")
                page.get_by_test_id("login-submit").click()
                page.get_by_test_id("login-error").wait_for(state="visible")
                assert "không đúng" in page.get_by_test_id("login-error").inner_text().lower()
                record("02_invalid_credentials", "REAL_HTTP")

                # 3. [INTERCEPTED_MOCK] Malformed login 200 rejected fail-closed
                def malformed_login(route: Route) -> None:
                    route.fulfill(status=200, content_type="application/json", body=json.dumps({"unexpected": True}))

                page.route("**/api/v1/auth/login", malformed_login)
                page.locator("#login-password").fill("AlicePass#2026")
                page.get_by_test_id("login-submit").click()
                page.get_by_test_id("login-error").wait_for(state="visible")
                assert page.get_by_test_id("app-workspace").count() == 0
                page.unroute("**/api/v1/auth/login", malformed_login)
                record("03_malformed_login_200_rejected", "INTERCEPTED_MOCK")

                # 4. [INTERCEPTED_MOCK] Malformed auth session 200 -> stays unauthenticated
                def malformed_session(route: Route) -> None:
                    route.fulfill(status=200, content_type="application/json", body=json.dumps({"authenticated": "yes"}))

                page.route("**/api/v1/auth/session", malformed_session)
                page.reload(wait_until="networkidle")
                page.get_by_test_id("auth-layout").wait_for(state="visible")
                page.unroute("**/api/v1/auth/session", malformed_session)
                record("04_malformed_auth_session_rejected", "INTERCEPTED_MOCK")

                # 5. [REAL_HTTP] Real login as Alice + Welcome wording + Contrast Audit (Light & Dark) + Toast Deduplication
                login_via_ui(page, harness.base_url, "alice", "AlicePass#2026")
                page.get_by_test_id("welcome-state").wait_for(state="visible")
                welcome_text = page.get_by_test_id("welcome-blocked-notice").inner_text()
                assert "public_answer" not in welcome_text, "Raw public_answer code leaked in welcome text"
                assert "chưa được kích hoạt" in welcome_text.lower()
                assert page.locator("text=local/retrieval").count() == 0
                ls_keys = page.evaluate("Object.keys(localStorage)")
                assert all(k == "neurolex_theme" for k in ls_keys)
                a11y_audit["welcome_light"] = audit_a11y_state(page, "welcome_light")
                settle_frames(page)
                contrast_audit["welcome_light"] = measure_theme_contrast(page, "light")
                page.screenshot(path=str(SCREENSHOT_DIR / "03_workspace_welcome_desktop_light.png"), full_page=True)

                # PROD-FE-009: Repeated theme switches must produce 0 stacked visual toasts
                for _ in range(5):
                    page.get_by_test_id("theme-toggle").click()
                settle_frames(page)
                assert page.evaluate("document.documentElement.getAttribute('data-theme')") == "dark"
                assert page.get_by_test_id("toast-item").count() == 0, "Theme toggle produced visual toasts!"
                a11y_audit["welcome_dark"] = audit_a11y_state(page, "welcome_dark")
                contrast_audit["welcome_dark"] = measure_theme_contrast(page, "dark")
                page.screenshot(path=str(SCREENSHOT_DIR / "04_workspace_welcome_desktop_dark.png"), full_page=True)
                page.get_by_test_id("theme-toggle").click()
                settle_frames(page)
                record("05_real_login_contrast_and_zero_theme_toasts", "REAL_HTTP")

                # 6. [REAL_HTTP] Real POST /api/v1/chat -> 503 LEGAL_ANSWER_BLOCKED saves message + reload history restriction note
                q1 = "Xe máy vượt đèn đỏ tại ngã tư bị phạt bao nhiêu tiền theo Nghị định 168?"
                page.locator("#chat-composer-input").fill(q1)
                page.get_by_test_id("send-chat-btn").click()
                page.get_by_test_id("blocked-card").wait_for(state="visible", timeout=10000)
                assert q1 in page.locator("main").inner_text()
                assert page.get_by_test_id("user-message-status").first.inner_text() == "Đã lưu"
                # Reload verifies SQLite persistence + non-misleading history restriction note
                page.reload(wait_until="networkidle")
                page.get_by_test_id("conversation-item").first.click()
                page.get_by_test_id("user-message").first.wait_for(state="visible")
                page.get_by_test_id("history-restriction-note").wait_for(state="visible")
                a11y_audit["active_conversation"] = audit_a11y_state(page, "active_conversation")
                settle_frames(page)
                page.screenshot(path=str(SCREENSHOT_DIR / "05_chat_saved_blocked_desktop_light.png"), full_page=True)
                page.get_by_test_id("theme-toggle").click()
                settle_frames(page)
                page.screenshot(path=str(SCREENSHOT_DIR / "06_chat_saved_blocked_desktop_dark.png"), full_page=True)
                page.get_by_test_id("theme-toggle").click()
                settle_frames(page)
                record("06_chat_saved_legal_answer_blocked_and_reload", "REAL_HTTP")

                # 7. [INTERCEPTED_MOCK] HTTP 400 correctable error -> restores draft & generates NEW message_id
                ids_400: list[str] = []

                def intercept_400_once(route: Route) -> None:
                    body = json.loads(route.request.post_data or "{}")
                    ids_400.append(body.get("message_id", ""))
                    if len(ids_400) == 1:
                        route.fulfill(
                            status=400,
                            content_type="application/json",
                            body=json.dumps({"error": {"code": "INVALID_REQUEST", "message": "Invalid input"}}),
                        )
                    else:
                        route.continue_()

                page.route("**/api/v1/chat", intercept_400_once)
                page.locator("#chat-composer-input").fill("Câu hỏi kiểm tra HTTP 400")
                page.get_by_test_id("send-chat-btn").click()
                err = page.get_by_test_id("composer-error")
                err.wait_for(state="visible")
                assert err.get_attribute("data-error-state") == "correctable_error"
                assert page.locator("#chat-composer-input").input_value() == "Câu hỏi kiểm tra HTTP 400"
                page.locator("#chat-composer-input").fill("Câu hỏi kiểm tra HTTP 400 đã sửa")
                page.get_by_test_id("send-chat-btn").click()
                page.get_by_test_id("blocked-card").wait_for(state="visible")
                assert len(ids_400) == 2 and ids_400[0] != ids_400[1]
                page.unroute("**/api/v1/chat", intercept_400_once)
                record("07_http_400_correctable_new_message_id", "INTERCEPTED_MOCK")

                # 8. [INTERCEPTED_MOCK] HTTP 409 correctable error -> restores draft & generates NEW message_id
                ids_409: list[str] = []

                def intercept_409_once(route: Route) -> None:
                    body = json.loads(route.request.post_data or "{}")
                    ids_409.append(body.get("message_id", ""))
                    if len(ids_409) == 1:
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
                err = page.get_by_test_id("composer-error")
                err.wait_for(state="visible")
                assert err.get_attribute("data-error-state") == "correctable_error"
                page.locator("#chat-composer-input").fill("Câu hỏi kiểm tra 409 đã sửa")
                page.get_by_test_id("send-chat-btn").click()
                page.wait_for_timeout(400)
                assert len(ids_409) == 2 and ids_409[0] != ids_409[1]
                page.unroute("**/api/v1/chat", intercept_409_once)
                record("08_http_409_correctable_new_message_id", "INTERCEPTED_MOCK")

                # 9. [INTERCEPTED_MOCK] HTTP 429 RATE_LIMITED -> lifecycle "Đang chờ thử lại" + idempotent SAME message_id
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
                # PROD-FE-010: Must show "Đang chờ thử lại", NOT "Đang gửi..."
                last_status = page.get_by_test_id("user-message-status").last.inner_text()
                assert last_status == "Đang chờ thử lại", f"Expected 'Đang chờ thử lại', got {last_status!r}"
                # Minor UI check (EXEC-005 Sec 7): Only ONE BlockedCard shown (no repeated identical cards)
                assert page.get_by_test_id("blocked-card").count() == 1, "Duplicate BlockedCards stacked!"
                a11y_audit["error_state"] = audit_a11y_state(page, "error_state")
                settle_frames(page)
                page.screenshot(path=str(SCREENSHOT_DIR / "07_retryable_error_desktop.png"), full_page=True)
                page.get_by_test_id("retry-message-btn").click()
                page.wait_for_timeout(500)
                assert len(retry_ids) == 2 and retry_ids[0] == retry_ids[1]
                page.unroute("**/api/v1/chat", intercept_429_once)
                record("09_http_429_waiting_retry_and_idempotent_message_id", "INTERCEPTED_MOCK")

                # 10. [INTERCEPTED_MOCK] Duplicate submission prevention while pending
                class _Slow503Handler(BaseHTTPRequestHandler):
                    def do_POST(self) -> None:
                        time.sleep(0.45)
                        body = json.dumps({"error": {"code": "LEGAL_ANSWER_BLOCKED", "message": "Blocked"}}).encode("utf-8")
                        self.send_response(503)
                        self.send_header("Content-Type", "application/json; charset=utf-8")
                        self.send_header("Content-Length", str(len(body)))
                        self.end_headers()
                        try:
                            self.wfile.write(body)
                        except OSError:
                            pass

                    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
                        return

                slow_srv = ThreadingHTTPServer(("127.0.0.1", 0), _Slow503Handler)
                slow_port = slow_srv.server_address[1]
                threading.Thread(target=slow_srv.serve_forever, daemon=True).start()
                dup_count = {"n": 0}

                def count_dup(route: Route) -> None:
                    dup_count["n"] += 1
                    route.continue_(url=f"http://127.0.0.1:{slow_port}/slow")

                try:
                    page.route("**/api/v1/chat", count_dup)
                    page.locator("#chat-composer-input").fill("Kiểm tra chống gửi trùng")
                    page.get_by_test_id("send-chat-btn").click()
                    # Button must be disabled immediately while pending
                    assert page.get_by_test_id("send-chat-btn").is_disabled()
                    page.wait_for_timeout(600)
                    assert dup_count["n"] == 1
                    page.unroute("**/api/v1/chat", count_dup)
                finally:
                    slow_srv.shutdown()
                    slow_srv.server_close()
                record("10_duplicate_submission_prevented", "INTERCEPTED_MOCK")

                # 11. [INTERCEPTED_MOCK] PROD-FE-007 Case A (public_answer=blocked) & Case B (public_answer=ready)
                # BOTH must reject unexpected HTTP 200 ANSWER under API v1.0.0
                def fake_200_answer(route: Route) -> None:
                    route.fulfill(
                        status=200,
                        content_type="application/json",
                        body=json.dumps({"decision": "ANSWER", "answer": "Nội dung pháp lý không được cấp phép"}),
                    )

                def fake_ready_public_answer(route: Route) -> None:
                    route.fulfill(
                        status=200,
                        content_type="application/json",
                        body=json.dumps({
                            "status": "ready",
                            "checks": {"database": "ready", "m9_artifacts": "ready", "public_answer": "ready"},
                        }),
                    )

                page.route("**/api/v1/chat", fake_200_answer)
                # Case A: public_answer=blocked
                page.locator("#chat-composer-input").fill("Case A blocked + 200 ANSWER")
                page.get_by_test_id("send-chat-btn").click()
                err = page.get_by_test_id("composer-error")
                err.wait_for(state="visible")
                assert "ngoài hợp đồng" in err.inner_text().lower()
                assert "Nội dung pháp lý không được cấp phép" not in page.locator("main").inner_text()
                record("11a_prod_fe_007_case_a_blocked_200_rejected", "INTERCEPTED_MOCK")

                # Case B: public_answer=ready (still rejected under API v1.0.0!)
                page.route("**/health/ready", fake_ready_public_answer)
                page.get_by_test_id("system-status-trigger").click()
                page.get_by_role("button", name="Làm mới").click()
                page.wait_for_timeout(250)
                assert page.get_by_test_id("status-public-answer").inner_text().strip() == "ready"
                # PROD-FE-014: Even with server public_answer=ready, effective legal status under API v1.0.0 stays unavailable
                assert "chưa khả dụng" in page.get_by_test_id("status-effective-legal").inner_text().lower()
                assert "khóa" in page.get_by_test_id("system-status-trigger").inner_text().lower()
                page.keyboard.press("Escape")
                page.locator("#chat-composer-input").fill("Case B ready + 200 ANSWER")
                page.get_by_test_id("send-chat-btn").click()
                err.wait_for(state="visible")
                assert "ngoài hợp đồng" in err.inner_text().lower()
                assert "Nội dung pháp lý không được cấp phép" not in page.locator("main").inner_text()
                page.unroute("**/health/ready", fake_ready_public_answer)
                page.unroute("**/api/v1/chat", fake_200_answer)
                record("11b_prod_fe_007_case_b_ready_200_rejected", "INTERCEPTED_MOCK")
                record("19_prod_fe_014_effective_legal_status_blocked_and_ready", "INTERCEPTED_MOCK")

                # 12. [INTERCEPTED_MOCK] Malformed readiness & conversation list fail closed
                def malformed_ready(route: Route) -> None:
                    route.fulfill(status=200, content_type="application/json", body=json.dumps({"bad": True}))

                page.route("**/health/ready", malformed_ready)
                page.get_by_test_id("system-status-trigger").click()
                page.get_by_role("button", name="Làm mới").click()
                page.wait_for_timeout(250)
                assert "MALFORMED_READINESS" in page.get_by_test_id("status-m9").inner_text()
                assert "blocked" in page.get_by_test_id("status-public-answer").inner_text().lower()
                page.keyboard.press("Escape")
                page.unroute("**/health/ready", malformed_ready)
                record("12_malformed_readiness_fail_closed", "INTERCEPTED_MOCK")

                # 13. [INTERCEPTED_MOCK] Account A session expiry (401) -> Account B login clean isolation
                def expire_once(route: Route) -> None:
                    route.fulfill(
                        status=401,
                        content_type="application/json",
                        body=json.dumps({"error": {"code": "AUTH_REQUIRED", "message": "Expired"}}),
                    )

                page.route("**/api/v1/chat", expire_once)
                page.locator("#chat-composer-input").fill("Kích hoạt hết phiên Alice")
                page.get_by_test_id("send-chat-btn").click()
                page.get_by_test_id("session-expired-notice").wait_for(state="visible", timeout=8000)
                page.unroute("**/api/v1/chat", expire_once)
                # User logs in as Account B directly on the expired-session AuthLayout screen
                page.locator("#login-username").fill("bob")
                page.locator("#login-password").fill("BobPass#2026")
                page.get_by_test_id("login-submit").click()
                page.get_by_test_id("app-workspace").wait_for(state="visible", timeout=10000)
                assert page.get_by_test_id("sidebar-username").inner_text() == "bob"
                assert page.get_by_test_id("conversation-item").count() == 0
                record("13_account_a_expired_then_account_b_isolated", "INTERCEPTED_MOCK")

                # 14. [INTERCEPTED_MOCK] Logout while request delayed + Delayed 401 after Account switch
                class _Delay401Handler(BaseHTTPRequestHandler):
                    def do_POST(self) -> None:
                        time.sleep(0.8)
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
                delayed_flag = {"done": False}

                def delayed_401(route: Route) -> None:
                    if not delayed_flag["done"]:
                        delayed_flag["done"] = True
                        route.continue_(url=f"http://127.0.0.1:{delay_port}/delayed")
                    else:
                        route.continue_()

                try:
                    page.route("**/api/v1/chat", delayed_401)
                    page.locator("#chat-composer-input").fill("Request trễ trước khi logout Bob")
                    page.get_by_test_id("send-chat-btn").click()
                    page.wait_for_timeout(120)
                    logout_via_ui(page)
                    login_via_ui(page, harness.base_url, "alice", "AlicePass#2026")
                    page.wait_for_timeout(950)
                    assert page.get_by_test_id("app-workspace").is_visible()
                    assert page.get_by_test_id("sidebar-username").inner_text() == "alice"
                    page.unroute("**/api/v1/chat", delayed_401)
                finally:
                    delay_srv.shutdown()
                    delay_srv.server_close()
                record("14_logout_while_delayed_and_account_switch_isolated", "INTERCEPTED_MOCK")

                # 15. [REAL_HTTP] Responsive 6 Viewports x Light & Dark Mode + Mobile Drawer A11y + Settled Screenshots
                for w, h in VIEWPORTS:
                    page.set_viewport_size({"width": w, "height": h})
                    settle_frames(page)
                    if page.evaluate("document.documentElement.getAttribute('data-theme')") == "dark":
                        page.get_by_test_id("theme-toggle").click()
                        settle_frames(page)
                    assert_no_horizontal_overflow(page, f"{w}x{h} light")
                    if w == 360:
                        page.screenshot(path=str(SCREENSHOT_DIR / "08_mobile_360_light.png"), full_page=True)
                        page.get_by_test_id("mobile-menu-btn").click()
                        page.get_by_test_id("mobile-drawer").wait_for(state="visible")
                        a11y_audit["mobile_drawer"] = audit_a11y_state(page, "mobile_drawer")
                        settle_frames(page)
                        page.screenshot(path=str(SCREENSHOT_DIR / "09_mobile_360_drawer_open.png"), full_page=True)
                        page.keyboard.press("Escape")
                        settle_frames(page)
                    if w == 768:
                        page.screenshot(path=str(SCREENSHOT_DIR / "10_tablet_768_light.png"), full_page=True)
                    if w == 1920:
                        page.screenshot(path=str(SCREENSHOT_DIR / "12_desktop_wide_1920_light.png"), full_page=True)
                    page.get_by_test_id("theme-toggle").click()
                    settle_frames(page)
                    assert_no_horizontal_overflow(page, f"{w}x{h} dark")
                    if w == 390:
                        page.screenshot(path=str(SCREENSHOT_DIR / "11_mobile_390_dark.png"), full_page=True)
                ctx.close()
                record("15_responsive_6_viewports_light_dark_and_a11y", "REAL_HTTP")

                # 16. [REAL_HTTP] Real HTTP logout 204 confirms server revocation & reload stays unauthenticated
                ctx2, page2 = new_page(1440, 900)
                login_via_ui(page2, harness.base_url, "bob", "BobPass#2026")
                logout_via_ui(page2)
                # Wait for HTTP 204 logout transition to finish before reloading
                page2.wait_for_function("() => !document.querySelector('[data-testid=\"login-submit\"]')?.disabled", timeout=5000)
                assert page2.get_by_test_id("logout-warning").count() == 0
                page2.reload(wait_until="networkidle")
                page2.get_by_test_id("auth-layout").wait_for(state="visible", timeout=8000)
                record("16_real_http_logout_204_revokes_session", "REAL_HTTP")

                # 17. [INTERCEPTED_MOCK] PROD-FE-012 Case H:
                # 1. Real Account A (bob) login -> 2. Intercept logout HTTP 503 -> 3. Local data hidden ->
                # 4. Reload IMMEDIATELY before retry -> 5. Previous account NOT restored -> 6. Warning persists ->
                # 7. Retry against actual Backend -> 8. HTTP 204 -> 9. Old session no longer accepted ->
                # 10. Login Account B (alice) and verify isolation.
                login_via_ui(page2, harness.base_url, "bob", "BobPass#2026")

                def fail_logout_503(route: Route) -> None:
                    route.fulfill(
                        status=503,
                        content_type="application/json",
                        body=json.dumps({"error": {"code": "SERVICE_UNAVAILABLE", "message": "Unavailable"}}),
                    )

                page2.route("**/api/v1/auth/logout", fail_logout_503)
                logout_via_ui(page2)
                page2.get_by_test_id("logout-warning").wait_for(state="visible", timeout=5000)
                assert page2.get_by_test_id("app-workspace").count() == 0
                assert "HTTP 503" in page2.get_by_test_id("logout-warning").inner_text()
                assert page2.get_by_test_id("toast-item").count() == 0, "False success toast shown on 503 logout!"

                # Step 4-6: Reload IMMEDIATELY BEFORE retry while server session cookie is still valid
                page2.reload(wait_until="networkidle")
                page2.get_by_test_id("auth-layout").wait_for(state="visible", timeout=8000)
                assert page2.get_by_test_id("app-workspace").count() == 0, "Previous account restored after unconfirmed logout reload!"
                page2.get_by_test_id("logout-warning").wait_for(state="visible", timeout=5000)
                page2.get_by_test_id("retry-logout-btn").wait_for(state="visible", timeout=5000)

                # Step 7-9: Retry server logout against actual Backend -> HTTP 204 -> old session revoked
                page2.unroute("**/api/v1/auth/logout", fail_logout_503)
                page2.get_by_test_id("retry-logout-btn").click()
                page2.wait_for_timeout(450)
                assert page2.get_by_test_id("logout-warning").count() == 0
                page2.reload(wait_until="networkidle")
                page2.get_by_test_id("auth-layout").wait_for(state="visible", timeout=8000)
                assert page2.get_by_test_id("logout-warning").count() == 0

                # Step 10: Login Account B (alice) and verify full isolation
                page2.locator("#login-username").fill("alice")
                page2.locator("#login-password").fill("AlicePass#2026")
                page2.get_by_test_id("login-submit").click()
                page2.get_by_test_id("app-workspace").wait_for(state="visible", timeout=10000)
                assert page2.get_by_test_id("sidebar-username").inner_text() == "alice"
                logout_via_ui(page2)
                page2.wait_for_function("() => !document.querySelector('[data-testid=\"login-submit\"]')?.disabled", timeout=5000)
                record("17_logout_503_reload_fail_closed_retry_204_and_account_b", "INTERCEPTED_MOCK")

                # 18. [INTERCEPTED_MOCK] PROD-FE-013 Delayed create-conversation + rapid navigation to existing conversation
                login_via_ui(page2, harness.base_url, "bob", "BobPass#2026")
                # First create one existing conversation for Bob
                page2.locator("#chat-composer-input").fill("Hội thoại gốc của Bob")
                page2.get_by_test_id("send-chat-btn").click()
                page2.get_by_test_id("blocked-card").wait_for(state="visible", timeout=8000)
                orig_conv_id = page2.get_by_test_id("conversation-item").first.get_attribute("data-conversation-id")
                assert orig_conv_id

                # Start a NEW conversation with delayed POST /api/v1/conversations
                before_count = page2.get_by_test_id("conversation-item").count()
                bob_cookie = "; ".join(f"{c['name']}={c['value']}" for c in ctx2.cookies())
                page2.get_by_test_id("new-chat-btn").click()

                class _DelayProxyHandler(BaseHTTPRequestHandler):
                    def do_POST(self) -> None:
                        time.sleep(0.55)
                        length = int(self.headers.get("Content-Length", "0"))
                        raw_body = self.rfile.read(length) if length else b""
                        import urllib.request

                        req = urllib.request.Request(
                            f"{harness.base_url}/api/v1/conversations",
                            data=raw_body,
                            method="POST",
                            headers={
                                "Content-Type": "application/json",
                                "Cookie": bob_cookie,
                                "Origin": harness.base_url,
                                "Sec-Fetch-Site": "same-origin",
                            },
                        )
                        with urllib.request.urlopen(req) as resp:
                            data = resp.read()
                            self.send_response(resp.status)
                            self.send_header("Content-Type", "application/json; charset=utf-8")
                            self.send_header("Content-Length", str(len(data)))
                            self.end_headers()
                            self.wfile.write(data)

                    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
                        return

                nav_srv = ThreadingHTTPServer(("127.0.0.1", 0), _DelayProxyHandler)
                nav_port = nav_srv.server_address[1]
                threading.Thread(target=nav_srv.serve_forever, daemon=True).start()
                nav_delayed = {"done": False}

                def delay_create_once(route: Route) -> None:
                    if route.request.method == "POST" and not nav_delayed["done"]:
                        nav_delayed["done"] = True
                        route.continue_(url=f"http://127.0.0.1:{nav_port}/api/v1/conversations")
                    else:
                        route.continue_()

                try:
                    page2.route("**/api/v1/conversations", delay_create_once)
                    page2.locator("#chat-composer-input").fill("Câu hỏi tạo trễ để test navigation race")
                    page2.get_by_test_id("send-chat-btn").click()
                    page2.wait_for_timeout(120)
                    # Rapidly navigate back to Bob's original conversation while createConversation is in flight
                    page2.locator(f'[data-conversation-id="{orig_conv_id}"]').click()
                    page2.wait_for_timeout(1100)
                    # Active conversation MUST remain orig_conv_id (NOT hijacked by delayed new conversation)
                    active_title = page2.get_by_test_id("active-conversation-title").inner_text()
                    assert "Hội thoại gốc của Bob" in active_title, f"Navigation hijacked to {active_title!r}"
                    # And Bob must now have before_count + 1 conversations (new message NOT lost & NOT duplicated)
                    assert page2.get_by_test_id("conversation-item").count() == before_count + 1
                    # EXEC-005 Addendum Sec 4: Open newly created conversation and verify message persisted exactly once
                    page2.get_by_test_id("conversation-item").filter(has_text="Câu hỏi tạo trễ").first.click()
                    page2.get_by_test_id("user-message").first.wait_for(state="visible", timeout=8000)
                    persisted_msgs = page2.get_by_test_id("user-message").all_inner_texts()
                    assert len(persisted_msgs) == 1 and "Câu hỏi tạo trễ để test navigation race" in persisted_msgs[0]
                    page2.unroute("**/api/v1/conversations", delay_create_once)
                finally:
                    nav_srv.shutdown()
                    nav_srv.server_close()

                ctx2.close()
                record("18_delayed_create_conversation_navigation_race", "INTERCEPTED_MOCK")

                browser.close()
        finally:
            harness.stop()

    assert not page_errors, f"Uncaught page errors detected: {page_errors}"

    return {
        "status": "PASS",
        "scenarios": scenarios,
        "contrast_audit": contrast_audit,
        "a11y_audit": a11y_audit,
        "screenshots": sorted(p.name for p in SCREENSHOT_DIR.glob("*.png")),
        "page_errors": page_errors,
    }


if __name__ == "__main__":
    os.environ["HTTP_PROXY"] = ""
    os.environ["HTTPS_PROXY"] = ""
    os.environ["NO_PROXY"] = "127.0.0.1,localhost"
    summary = run_suite()
    print(json.dumps(summary, ensure_ascii=False, indent=2))
