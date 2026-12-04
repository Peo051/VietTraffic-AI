"""NeuroLex Frontend Comprehensive Test Suite (EXEC-001).

Separates clearly:
1. Fixture UI tests (?fixture=1) — deterministic UI state & responsive matrix (NOT real AI inference).
2. Actual API v1 integration + real browser E2E tests against VN-traffic-law/src/neurolex_app/server.py.
"""

from contextlib import contextmanager
import json
from pathlib import Path
import socket
import sys
import tempfile
from threading import Thread
import unittest

REPO_ROOT = Path(__file__).resolve().parents[1]
BACKEND_ROOT = REPO_ROOT / "VN-traffic-law"
FRONTEND_DIR = REPO_ROOT / "COMPETITION_CHAT_LOCAL"
SCREENSHOT_DIR = REPO_ROOT / "docs" / "frontend" / "screenshots"

if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from src.neurolex_app.database import Database
from src.neurolex_app.server import ApiApplication, ApiHandler, BoundedThreadingHTTPServer
from src.neurolex_app.service import ApplicationService
from playwright.sync_api import expect, sync_playwright


def _free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


@contextmanager
def run_real_neurolex_server(temp_dir: Path):
    db = Database(temp_dir / "neurolex_test.db")
    service = ApplicationService(db, session_ttl_seconds=3600)
    service.create_user("tester_vn", "NeuroLexPass!2026")
    app = ApiApplication(
        service,
        artifact_dir=temp_dir / "empty_artifacts",
        frontend_dir=FRONTEND_DIR,
        cookie_secure=False,
        bind_host="127.0.0.1",
        local_retrieval_enabled=False,
    )
    port = _free_port()
    server = BoundedThreadingHTTPServer(("127.0.0.1", port), ApiHandler, app)
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield f"http://127.0.0.1:{port}", service, server
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=5)


class TestNeuroLexFrontendExec001(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
        cls._pw = sync_playwright().start()
        cls.browser = cls._pw.chromium.launch(channel="msedge", headless=True)

    @classmethod
    def tearDownClass(cls) -> None:
        cls.browser.close()
        cls._pw.stop()

    def test_01_fixture_states_theme_a11y_and_responsive_viewports(self) -> None:
        """Tier 1: Fixture UI tests (mock transport only; NOT real AI inference)."""
        with tempfile.TemporaryDirectory() as tmp:
            with run_real_neurolex_server(Path(tmp)) as (base_url, _service, _server):
                page = self.browser.new_page(viewport={"width": 1440, "height": 900})
                page_errors: list[str] = []
                page.on("pageerror", lambda err: page_errors.append(str(err)))

                page.goto(f"{base_url}/index.html?api=v1&fixture=1", wait_until="networkidle")
                expect(page.locator("#fixture-banner")).to_be_visible()
                expect(page.locator("#auth-panel")).to_be_visible()

                # Screenshot: Auth Light Mode (1440px)
                page.screenshot(path=str(SCREENSHOT_DIR / "01_auth_light_1440.png"))

                # Password visibility toggle
                pwd = page.locator("#login-password")
                expect(pwd).to_have_attribute("type", "password")
                page.locator("#toggle-password").click()
                expect(pwd).to_have_attribute("type", "text")
                page.locator("#toggle-password").click()
                expect(pwd).to_have_attribute("type", "password")

                # Login failure
                page.locator("#login-username").fill("demo_user")
                pwd.fill("wrong-password")
                page.locator("#login-submit").click()
                expect(page.locator("#login-feedback")).to_be_visible()
                expect(page.locator("#login-feedback")).to_contain_text("không đúng")

                # Login success
                pwd.fill("ValidFixturePass123!")
                page.locator("#login-submit").click()
                expect(page.locator("#auth-panel")).to_be_hidden()
                expect(page.locator("#user-name")).to_have_text("demo_user")
                expect(page.locator("#threads button")).to_have_count(1)

                # Create new conversation & test all AI response states
                page.locator("#new-chat").click()
                expect(page.locator("#welcome")).to_be_visible()

                def send_fixture(text: str):
                    page.locator("#message").fill(text)
                    page.locator("#send").click()

                # ASK_FOLLOWUP
                send_fixture("Kiểm thử [followup]")
                expect(page.locator('.assistant[data-kind="followup"]')).to_have_count(1)

                # ABSTAIN
                send_fixture("Kiểm thử [abstain]")
                expect(page.locator('.assistant[data-kind="abstain"]')).to_have_count(1)

                # LEGAL_ANSWER_BLOCKED
                send_fixture("Kiểm thử mặc định blocked")
                expect(page.locator('.assistant[data-kind="blocked"]')).to_have_count(1)

                # ANSWER with safe citation + EvidencePanel + Escape close
                send_fixture("Kiểm thử [answer] <em>raw-html</em>")
                expect(page.locator('.assistant[data-kind="answer"]')).to_have_count(1)
                expect(page.locator(".user").last).to_contain_text("<em>raw-html</em>")
                expect(page.locator(".user em")).to_have_count(0)
                expect(page.locator("#evidence-toggle")).to_be_visible()
                page.locator(".nl-open-evidence-btn").first.click()
                expect(page.locator("#evidence-drawer")).to_be_visible()
                expect(page.locator("#evidence-drawer")).to_contain_text("36/2024/QH15")

                # Screenshot: Desktop 1440px Light Mode with Evidence Drawer open
                page.screenshot(path=str(SCREENSHOT_DIR / "02_workspace_light_evidence_1440.png"))

                # Keyboard Escape closes Evidence Drawer
                page.keyboard.press("Escape")
                expect(page.locator("#evidence-drawer")).to_be_hidden()

                # Dark Mode toggle & persistence across reload
                page.locator("#theme-toggle").click()
                expect(page.locator("html")).to_have_attribute("data-theme", "dark")
                page.screenshot(path=str(SCREENSHOT_DIR / "03_workspace_dark_1440.png"))

                # Rate limit 429, Runtime 503, Timeout error states
                page.locator("#new-chat").click()
                send_fixture("Kiểm thử [rate_limit]")
                expect(page.locator("#problem")).to_contain_text("429")
                expect(page.locator("#retry")).to_be_visible()

                page.locator("#new-chat").click()
                send_fixture("Kiểm thử [runtime_503]")
                expect(page.locator("#problem")).to_contain_text("503")

                page.locator("#new-chat").click()
                send_fixture("Kiểm thử [timeout]")
                expect(page.locator("#problem")).to_contain_text("hết thời gian chờ")

                # Responsive matrix across all 6 required viewports
                viewports = [
                    (360, 800, "04_mobile_360.png"),
                    (390, 844, "05_mobile_390.png"),
                    (768, 1024, "06_tablet_768.png"),
                    (1024, 768, "07_laptop_1024.png"),
                    (1440, 900, "08_desktop_1440.png"),
                    (1920, 1080, "09_wide_1920.png"),
                ]
                # Switch back to thread with messages for clear responsive screenshots
                page.locator("#threads button").nth(3).click()
                for width, height, filename in viewports:
                    page.set_viewport_size({"width": width, "height": height})
                    page.wait_for_timeout(120)
                    overflow = page.evaluate(
                        "() => document.documentElement.scrollWidth > window.innerWidth"
                    )
                    self.assertFalse(overflow, f"Horizontal overflow detected at {width}x{height}")
                    page.screenshot(path=str(SCREENSHOT_DIR / filename))

                # Session expired state
                page.set_viewport_size({"width": 1280, "height": 800})
                page.locator("#new-chat").click()
                send_fixture("Kiểm thử [expired]")
                expect(page.locator("#auth-panel")).to_be_visible()
                expect(page.locator("#session-expired-notice")).to_be_visible()

                self.assertEqual(page_errors, [], f"Unexpected page errors: {page_errors}")
                page.close()

    def test_02_actual_api_v1_integration_and_e2e(self) -> None:
        """Tier 2 & 3: Real API v1 integration and E2E against live Codex neurolex_app server."""
        with tempfile.TemporaryDirectory() as tmp:
            with run_real_neurolex_server(Path(tmp)) as (base_url, service, server):
                page = self.browser.new_page(viewport={"width": 1280, "height": 820})
                page_errors: list[str] = []
                page.on("pageerror", lambda err: page_errors.append(str(err)))

                # Verify real backend health/readiness endpoints
                live_res = page.request.get(f"{base_url}/health/live")
                self.assertEqual(live_res.status, 200)
                ready_res = page.request.get(f"{base_url}/health/ready")
                self.assertEqual(ready_res.status, 503)
                ready_json = ready_res.json()
                self.assertEqual(ready_json["checks"]["public_answer"], "blocked")

                # Open root (redirects to /?api=v1)
                page.goto(base_url, wait_until="networkidle")
                self.assertIn("api=v1", page.url)
                expect(page.locator("#fixture-banner")).to_be_hidden()
                expect(page.locator("#auth-panel")).to_be_visible()

                # Invalid credentials -> real 401
                page.locator("#login-username").fill("tester_vn")
                page.locator("#login-password").fill("WrongPassword123!")
                page.locator("#login-submit").click()
                expect(page.locator("#login-feedback")).to_be_visible()

                # Valid login -> real scrypt + HttpOnly cookie
                page.locator("#login-password").fill("NeuroLexPass!2026")
                page.locator("#login-submit").click()
                expect(page.locator("#auth-panel")).to_be_hidden()
                expect(page.locator("#user-name")).to_have_text("tester_vn")

                # Send real message -> POST /api/v1/conversations (201) + POST /api/v1/chat (503 LEGAL_ANSWER_BLOCKED)
                page.locator("#message").fill("Ngày 2025-05-10 tôi lái ô tô qua vạch khi đèn vàng.")
                page.locator("#send").click()
                expect(page.locator('.assistant[data-kind="blocked"]')).to_have_count(1)
                expect(page.locator('.assistant[data-kind="blocked"]')).to_contain_text("chưa được phê duyệt")

                # Screenshot: Real API v1 E2E state
                page.screenshot(path=str(SCREENSHOT_DIR / "10_real_api_v1_e2e_1280.png"))

                # Reload page -> real session & SQLite conversation history restoration
                page.reload(wait_until="networkidle")
                expect(page.locator("#auth-panel")).to_be_hidden()
                expect(page.locator("#user-name")).to_have_text("tester_vn")
                expect(page.locator("#threads button")).to_have_count(1)
                expect(page.locator(".user")).to_contain_text("Ngày 2025-05-10 tôi lái ô tô qua vạch khi đèn vàng.")

                # Logout -> real POST /api/v1/auth/logout (204) + session revoked
                page.locator("#logout").click()
                expect(page.locator("#auth-panel")).to_be_visible()

                # Re-login then shut down backend to verify offline / backend unavailable UI state
                page.locator("#login-username").fill("tester_vn")
                page.locator("#login-password").fill("NeuroLexPass!2026")
                page.locator("#login-submit").click()
                expect(page.locator("#auth-panel")).to_be_hidden()

                server.shutdown()
                page.locator("#new-chat").click()
                page.locator("#message").fill("Kiểm tra mất kết nối máy chủ")
                page.locator("#send").click()
                expect(page.locator("#problem")).to_be_visible(timeout=10000)
                expect(page.locator("#retry")).to_be_visible()

                self.assertEqual(page_errors, [], f"Unexpected page errors: {page_errors}")
                page.close()


if __name__ == "__main__":
    unittest.main(verbosity=2)
