"""NeuroLex Frontend Comprehensive Test Suite (EXEC-002).

Strictly separates:
0. Negative Release Fixture Isolation test (verifies ?fixture=1 cannot activate in release build).
1. Out-of-band Playwright route-intercepted Fixture UI, Security, A11y & 6-Viewport Responsive tests
   (mock transport lives ONLY in tests/, zero fixture code in production; NOT real AI inference).
2. Actual API v1.0.0 Integration & Real Browser E2E against live VN-traffic-law/src/neurolex_app/server.py.
"""

from contextlib import contextmanager
import json
from pathlib import Path
import socket
import sys
import tempfile
from threading import Thread
import time
import unittest
from uuid import uuid4

WORKTREE_ROOT = Path(__file__).resolve().parents[1]
BACKEND_ROOT = Path(r"E:\NCKH\CuocThi2_2026\VN-traffic-law")
FRONTEND_DIR = WORKTREE_ROOT / "COMPETITION_CHAT_LOCAL"
SCREENSHOT_DIR = WORKTREE_ROOT / "docs" / "frontend" / "screenshots"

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
    db = Database(temp_dir / "neurolex_exec002.db")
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
        yield f"http://127.0.0.1:{port}", service, db, server
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=5)


class TestNeuroLexFrontendExec002(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
        cls._pw = sync_playwright().start()
        cls.browser = cls._pw.chromium.launch(channel="msedge", headless=True)

    @classmethod
    def tearDownClass(cls) -> None:
        cls.browser.close()
        cls._pw.stop()

    def test_00_release_fixture_isolation_negative(self) -> None:
        """P0 Negative Test: ?fixture=1 MUST NOT activate any fixture/mock mode in release build."""
        for fname in ("index.html", "app.css", "app.js"):
            content = (FRONTEND_DIR / fname).read_text(encoding="utf-8")
            for forbidden in (
                "fixtureMode",
                "handleFixtureChat",
                "fixtureStore",
                "LAW_36_2024_FIXTURE",
                "fixture-banner",
            ):
                self.assertNotIn(
                    forbidden,
                    content,
                    f"Production asset {fname} must not contain fixture marker {forbidden!r}",
                )

        with tempfile.TemporaryDirectory() as tmp:
            with run_real_neurolex_server(Path(tmp)) as (base_url, _service, _db, _server):
                page = self.browser.new_page(viewport={"width": 1280, "height": 800})
                page_errors: list[str] = []
                page.on("pageerror", lambda err: page_errors.append(str(err)))

                # Attempt to activate fixture mode via URL query param as an ordinary user
                page.goto(f"{base_url}/index.html?api=v1&fixture=1", wait_until="networkidle")
                self.assertEqual(page.locator("#fixture-banner").count(), 0)
                expect(page.locator("#auth-panel")).to_be_visible()

                # Attempt fixture login bypass -> MUST fail against real backend with 401
                page.locator("#login-username").fill("demo_user")
                page.locator("#login-password").fill("ValidFixturePass123!")
                page.locator("#login-submit").click()
                expect(page.locator("#login-feedback")).to_be_visible()
                expect(page.locator("#auth-panel")).to_be_visible()
                expect(page.locator("#user-card")).to_be_hidden()

                self.assertEqual(page_errors, [], f"Unexpected page errors: {page_errors}")
                page.close()

    def test_01_out_of_band_fixture_ui_security_a11y_and_viewports(self) -> None:
        """Tier 1: Out-of-band Playwright route-intercepted UI, Security, A11y & 6-viewport tests."""
        with tempfile.TemporaryDirectory() as tmp:
            with run_real_neurolex_server(Path(tmp)) as (base_url, _service, _db, _server):
                page = self.browser.new_page(viewport={"width": 1440, "height": 900})
                page_errors: list[str] = []
                page.on("pageerror", lambda err: page_errors.append(str(err)))

                mock_authed = {"ok": False, "user": "demo_user"}
                mock_convs = [
                    {
                        "id": "11111111-1111-4111-8111-111111111111",
                        "title": "Mẫu kiểm thử: Đèn vàng giao lộ",
                        "created_at": int(time.time()) - 600,
                        "updated_at": int(time.time()) - 300,
                        "messages": [
                            {
                                "role": "user",
                                "message_id": "22222222-2222-4222-8222-222222222221",
                                "text": "Tôi đi ô tô tới vạch khi đèn chuyển vàng.",
                                "created_at": int(time.time()) - 500,
                            }
                        ],
                    }
                ]

                def fulfill_json(route, status: int, body: dict):
                    route.fulfill(
                        status=status,
                        headers={"Content-Type": "application/json; charset=utf-8"},
                        body=json.dumps(body, ensure_ascii=False),
                    )

                def handle_api(route):
                    url = route.request.url
                    method = route.request.method
                    if "/health/live" in url:
                        return fulfill_json(route, 200, {"status": "live"})
                    if "/health/ready" in url:
                        return fulfill_json(
                            route,
                            503,
                            {
                                "status": "not_ready",
                                "checks": {
                                    "database": "ready",
                                    "m9_artifacts": "M9_RUNTIME_PINS_REQUIRED",
                                    "public_answer": "blocked",
                                },
                            },
                        )
                    if "/api/v1/auth/session" in url:
                        if mock_authed["ok"]:
                            return fulfill_json(route, 200, {"authenticated": True, "user": {"username": mock_authed["user"]}})
                        return fulfill_json(route, 401, {"error": {"code": "AUTH_REQUIRED", "message": "Đăng nhập để xem lịch sử hội thoại."}})
                    if "/api/v1/auth/login" in url and method == "POST":
                        payload = route.request.post_data_json or {}
                        if payload.get("password") == "wrong-password":
                            return fulfill_json(route, 401, {"error": {"code": "INVALID_CREDENTIALS", "message": "Tên đăng nhập hoặc mật khẩu không đúng."}})
                        mock_authed["ok"] = True
                        mock_authed["user"] = payload.get("username", "demo_user")
                        return fulfill_json(route, 200, {"authenticated": True, "user": {"username": mock_authed["user"]}})
                    if "/api/v1/auth/logout" in url and method == "POST":
                        mock_authed["ok"] = False
                        return route.fulfill(status=204, body="")
                    if url.endswith("/api/v1/conversations") and method == "GET":
                        return fulfill_json(route, 200, {"conversations": [{k: c[k] for k in ("id", "title", "created_at", "updated_at")} for c in mock_convs]})
                    if url.endswith("/api/v1/conversations") and method == "POST":
                        payload = route.request.post_data_json or {}
                        new_conv = {
                            "id": str(uuid4()),
                            "title": payload.get("title", "Hội thoại mới"),
                            "created_at": int(time.time()),
                            "updated_at": int(time.time()),
                            "messages": [],
                        }
                        mock_convs.insert(0, new_conv)
                        return fulfill_json(route, 201, new_conv)
                    if "/api/v1/conversations/" in url and method == "GET":
                        cid = url.rsplit("/", 1)[-1]
                        found = next((c for c in mock_convs if c["id"] == cid), None)
                        if not found:
                            return fulfill_json(route, 404, {"error": {"code": "NOT_FOUND", "message": "Không tìm thấy hội thoại."}})
                        return fulfill_json(route, 200, found)
                    if "/api/v1/chat" in url and method == "POST":
                        payload = route.request.post_data_json or {}
                        text = (payload.get("message") or "").lower()
                        if "[origin_403]" in text:
                            return fulfill_json(route, 403, {"error": {"code": "ORIGIN_REJECTED", "message": "Yêu cầu không cùng nguồn với ứng dụng."}})
                        if "[rate_limit]" in text:
                            return fulfill_json(route, 429, {"error": {"code": "RATE_LIMITED", "message": "Quá nhiều yêu cầu. Hãy thử lại sau."}})
                        if "[resource_limit]" in text:
                            return fulfill_json(route, 429, {"error": {"code": "RESOURCE_LIMIT", "message": "Hội thoại đã đạt giới hạn tin nhắn."}})
                        if "[runtime_503]" in text:
                            return fulfill_json(route, 503, {"error": {"code": "RUNTIME_UNAVAILABLE", "message": "Runtime M9 đã xác minh chưa sẵn sàng."}})
                        if "[expired]" in text:
                            mock_authed["ok"] = False
                            return fulfill_json(route, 401, {"error": {"code": "AUTH_REQUIRED", "message": "Đăng nhập để tiếp tục."}})
                        if "[malformed_answer]" in text:
                            return fulfill_json(
                                route,
                                200,
                                {
                                    "action": "ANSWER",
                                    "message": "Giả mạo citation độc hại",
                                    "sanction": None,
                                    "license_points": None,
                                    "license_point_rule_id": None,
                                    "legal_basis": None,
                                    "provenance": None,
                                    "citations": [
                                        {
                                            "document_id": "LAW_36_2024",
                                            "provision_id": "P1",
                                            "version_id": "V1",
                                            "document_number": "36/2024/QH15",
                                            "article": "11",
                                            "clause": "4",
                                            "point": None,
                                            "applicable_date": "2025-01-01",
                                            "source_url": "javascript:alert(1)",
                                            "page_start": 1,
                                            "page_end": 1,
                                            "evidence_sha256": "a" * 64,
                                        }
                                    ],
                                },
                            )
                        if "[followup]" in text:
                            return fulfill_json(route, 200, {"action": "ASK_FOLLOWUP", "message": "Vui lòng bổ sung loại phương tiện và vị trí xe so với vạch dừng."})
                        if "[abstain]" in text:
                            return fulfill_json(route, 200, {"action": "ABSTAIN", "message": "Hệ thống chưa đủ căn cứ để đưa ra kết luận."})
                        if "[answer]" in text:
                            return fulfill_json(
                                route,
                                200,
                                {
                                    "action": "ANSWER",
                                    "message": "<script>window.__xss=1</script>\n**Phản hồi kiểm thử an toàn**\n- Không render HTML thô.\n- Có trích dẫn hợp lệ.",
                                    "sanction": None,
                                    "license_points": None,
                                    "license_point_rule_id": None,
                                    "legal_basis": None,
                                    "provenance": None,
                                    "citations": [
                                        {
                                            "document_id": "LAW_36_2024",
                                            "provision_id": "LAW_36_2024_ART_11_CL_4_PT_B",
                                            "version_id": "LAW_36_2024_ART_11_CL_4_PT_B_V1",
                                            "document_number": "36/2024/QH15",
                                            "article": "11",
                                            "clause": "4",
                                            "point": "b",
                                            "applicable_date": "2025-01-01",
                                            "source_url": "https://vbpl.vn/TW/Pages/vbpq-toanvan.aspx?ItemID=168857",
                                            "page_start": 11,
                                            "page_end": 12,
                                            "evidence_sha256": "a" * 64,
                                            "excerpt": "Trích đoạn kiểm thử độ dài lớn để xác minh tự động xuống dòng trên màn hình 360px mà không gây tràn ngang.",
                                        }
                                    ],
                                },
                            )
                        return fulfill_json(
                            route,
                            503,
                            {
                                "error": {
                                    "code": "LEGAL_ANSWER_BLOCKED",
                                    "message": "Chức năng trả lời pháp lý chưa được phê duyệt. Câu hỏi đã được lưu trong lịch sử hội thoại.",
                                }
                            },
                        )
                    route.continue_()

                page.route("**/health/**", handle_api)
                page.route("**/api/v1/**", handle_api)

                page.goto(f"{base_url}/index.html?api=v1", wait_until="networkidle")
                expect(page.locator("#auth-panel")).to_be_visible()

                # Empty validation sets aria-invalid
                page.locator("#login-submit").click()
                expect(page.locator("#login-username")).to_have_attribute("aria-invalid", "true")
                expect(page.locator("#login-feedback")).to_be_visible()

                # Password visibility toggle
                pwd = page.locator("#login-password")
                page.locator("#toggle-password").click()
                expect(pwd).to_have_attribute("type", "text")
                page.locator("#toggle-password").click()
                expect(pwd).to_have_attribute("type", "password")

                # Invalid credentials -> 401
                page.locator("#login-username").fill("demo_user")
                pwd.fill("wrong-password")
                page.locator("#login-submit").click()
                expect(page.locator("#login-feedback")).to_contain_text("không đúng")

                # Valid login -> 200
                pwd.fill("ValidPass123!")
                page.locator("#login-submit").click()
                expect(page.locator("#auth-panel")).to_be_hidden()
                expect(page.locator("#user-name")).to_have_text("demo_user")
                # Must NOT claim AI inference ready when /health/ready is 503
                expect(page.locator("#connection")).to_contain_text("runtime chưa sẵn sàng")

                page.locator("#new-chat").click()

                def send_msg(text: str):
                    page.locator("#message").fill(text)
                    page.locator("#send").click()

                # ASK_FOLLOWUP, ABSTAIN, LEGAL_ANSWER_BLOCKED
                send_msg("Kiểm thử [followup]")
                expect(page.locator('.assistant[data-kind="followup"]')).to_have_count(1)
                send_msg("Kiểm thử [abstain]")
                expect(page.locator('.assistant[data-kind="abstain"]')).to_have_count(1)
                send_msg("Kiểm thử mặc định blocked")
                expect(page.locator('.assistant[data-kind="blocked"]')).to_have_count(1)

                # Safe rendering + XSS defense + Evidence Drawer + Escape
                send_msg("Kiểm thử [answer] <img src=x onerror=alert(1)> <em>raw</em>")
                expect(page.locator('.assistant[data-kind="answer"]')).to_have_count(1)
                expect(page.locator(".user").last).to_contain_text("<img src=x onerror=alert(1)>")
                self.assertEqual(page.locator(".user img").count(), 0)
                self.assertEqual(page.locator(".user em").count(), 0)
                self.assertEqual(page.locator(".assistant script").count(), 0)
                self.assertIsNone(page.evaluate("() => window.__xss"))

                page.locator(".nl-open-evidence-btn").first.click()
                expect(page.locator("#evidence-drawer")).to_be_visible()
                page.screenshot(path=str(SCREENSHOT_DIR / "02_workspace_light_evidence_1440.png"))
                page.keyboard.press("Escape")
                expect(page.locator("#evidence-drawer")).to_be_hidden()

                # Security: malformed ANSWER with javascript: citation MUST be rejected
                page.locator("#new-chat").click()
                send_msg("Kiểm thử [malformed_answer]")
                expect(page.locator("#problem")).to_contain_text("chưa được xác minh")
                self.assertEqual(page.locator('.assistant[data-kind="answer"]').count(), 0)

                # Error codes: 403 ORIGIN_REJECTED, 429 RATE_LIMITED, 429 RESOURCE_LIMIT, 503 RUNTIME_UNAVAILABLE
                page.locator("#new-chat").click()
                send_msg("Kiểm thử [origin_403]")
                expect(page.locator("#problem")).to_contain_text("không cùng nguồn")
                expect(page.locator("#retry")).to_be_hidden()

                page.locator("#new-chat").click()
                send_msg("Kiểm thử [rate_limit]")
                expect(page.locator("#problem")).to_contain_text("Quá nhiều yêu cầu")
                expect(page.locator("#retry")).to_be_visible()

                page.locator("#new-chat").click()
                send_msg("Kiểm thử [resource_limit]")
                expect(page.locator("#problem")).to_contain_text("giới hạn tin nhắn")
                expect(page.locator("#retry")).to_be_hidden()

                page.locator("#new-chat").click()
                send_msg("Kiểm thử [runtime_503]")
                expect(page.locator("#problem")).to_contain_text("chưa sẵn sàng")
                expect(page.locator("#retry")).to_be_visible()

                # Automated DOM A11y invariants check
                a11y_audit = page.evaluate("""() => {
                    const issues = [];
                    if (document.documentElement.lang !== 'vi') issues.push('missing lang=vi');
                    if (document.querySelectorAll('main').length !== 1) issues.push('must have 1 main landmark');
                    for (const inp of document.querySelectorAll('input, textarea')) {
                        if (!inp.id || !document.querySelector(`label[for="${inp.id}"]`)) {
                            issues.push(`unlabeled control: ${inp.id || inp.name}`);
                        }
                    }
                    for (const btn of document.querySelectorAll('button')) {
                        const text = (btn.textContent || '').trim();
                        const aria = (btn.getAttribute('aria-label') || '').trim();
                        if (!text && !aria) issues.push(`unlabeled button: ${btn.id || btn.className}`);
                    }
                    for (const el of document.querySelectorAll('[tabindex]')) {
                        if (Number(el.getAttribute('tabindex')) > 0) issues.push(`positive tabindex on ${el.tagName}`);
                    }
                    return issues;
                }""")
                self.assertEqual(a11y_audit, [], f"A11y structural issues: {a11y_audit}")

                # Dark Mode + 6 responsive viewports (with evidence thread active)
                page.locator("#theme-toggle").click()
                expect(page.locator("html")).to_have_attribute("data-theme", "dark")
                page.locator("#threads button").nth(5).click()
                page.screenshot(path=str(SCREENSHOT_DIR / "03_workspace_dark_1440.png"))

                for width, height, filename in [
                    (360, 800, "04_mobile_360.png"),
                    (390, 844, "05_mobile_390.png"),
                    (768, 1024, "06_tablet_768.png"),
                    (1024, 768, "07_laptop_1024.png"),
                    (1440, 900, "08_desktop_1440.png"),
                    (1920, 1080, "09_wide_1920.png"),
                ]:
                    page.set_viewport_size({"width": width, "height": height})
                    page.wait_for_timeout(100)
                    overflow = page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth")
                    self.assertFalse(overflow, f"Horizontal overflow at {width}x{height}")
                    page.screenshot(path=str(SCREENSHOT_DIR / filename))

                # Session expired via 401
                page.set_viewport_size({"width": 1280, "height": 800})
                page.locator("#new-chat").click()
                send_msg("Kiểm thử [expired]")
                expect(page.locator("#auth-panel")).to_be_visible()
                expect(page.locator("#session-expired-notice")).to_be_visible()

                self.assertEqual(page_errors, [], f"Unexpected page errors: {page_errors}")
                page.close()

    def test_02_actual_api_v1_integration_and_e2e(self) -> None:
        """Tier 2 & 3: Real API v1.0.0 integration, race-condition guard, double-submit & real session revocation."""
        with tempfile.TemporaryDirectory() as tmp:
            with run_real_neurolex_server(Path(tmp)) as (base_url, service, db, server):
                page = self.browser.new_page(viewport={"width": 1280, "height": 820})
                page_errors: list[str] = []
                page.on("pageerror", lambda err: page_errors.append(str(err)))

                # Real health/live (200) vs health/ready (503)
                self.assertEqual(page.request.get(f"{base_url}/health/live").status, 200)
                ready_res = page.request.get(f"{base_url}/health/ready")
                self.assertEqual(ready_res.status, 503)
                self.assertEqual(ready_res.json()["checks"]["public_answer"], "blocked")

                page.goto(base_url, wait_until="networkidle")
                self.assertIn("api=v1", page.url)
                expect(page.locator("#auth-panel")).to_be_visible()
                page.screenshot(path=str(SCREENSHOT_DIR / "01_auth_light_1440.png"))

                # Invalid login -> real 401
                page.locator("#login-username").fill("tester_vn")
                page.locator("#login-password").fill("WrongPassword123!")
                page.locator("#login-submit").click()
                expect(page.locator("#login-feedback")).to_be_visible()

                # Valid login -> real scrypt + HttpOnly cookie
                page.locator("#login-password").fill("NeuroLexPass!2026")
                page.locator("#login-submit").click()
                expect(page.locator("#auth-panel")).to_be_hidden()
                expect(page.locator("#user-name")).to_have_text("tester_vn")
                expect(page.locator("#connection")).to_contain_text("runtime chưa sẵn sàng")

                # Create conversation + duplicate submission protection
                page.locator("#message").fill("Ngày 2025-05-10 tôi lái ô tô qua vạch khi đèn vàng.")
                page.locator("#send").click()
                expect(page.locator('.assistant[data-kind="blocked"]')).to_have_count(1)
                expect(page.locator(".user")).to_have_count(1)
                page.screenshot(path=str(SCREENSHOT_DIR / "10_real_api_v1_e2e_1280.png"))

                # Second conversation for multi-thread restore
                page.locator("#new-chat").click()
                page.locator("#message").fill("Hội thoại thứ hai kiểm tra chuyển đổi luồng.")
                page.locator("#send").click()
                expect(page.locator('.assistant[data-kind="blocked"]')).to_have_count(1)

                # Reload -> restores real session + 2 SQLite conversations
                page.reload(wait_until="networkidle")
                expect(page.locator("#auth-panel")).to_be_hidden()
                expect(page.locator("#threads button")).to_have_count(2)
                expect(page.locator(".user")).to_have_count(1)

                # Real server-side session revocation -> next request triggers 401 session expired
                with db.transaction() as conn:
                    conn.execute("UPDATE sessions SET revoked_at = 1")
                page.locator("#new-chat").click()
                page.locator("#message").fill("Kiểm tra thu hồi phiên thực tế")
                page.locator("#send").click()
                expect(page.locator("#auth-panel")).to_be_visible()
                expect(page.locator("#session-expired-notice")).to_be_visible()

                # Re-login + real logout (204)
                page.locator("#login-username").fill("tester_vn")
                page.locator("#login-password").fill("NeuroLexPass!2026")
                page.locator("#login-submit").click()
                expect(page.locator("#auth-panel")).to_be_hidden()
                page.locator("#logout").click()
                expect(page.locator("#auth-panel")).to_be_visible()

                # Re-login + backend shutdown -> offline error & retry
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
