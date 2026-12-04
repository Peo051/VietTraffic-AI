# FRONTEND_HANDOVER — NEUROLEX-ANTIGRAVITY-FRONTEND-EXEC-002

- **Ngày**: 05/12/2026
- **Agent**: Antigravity (Frontend Engineering Agent)
- **Repository**: `TRAFFICLAW-AI` (đồng bộ hợp đồng API v1.0.0 từ `codex/neurolex-backend-exec004` commit `e3d0f15`)
- **Worktree cách ly**: `E:\NCKH\CuocThi2_2026_wt_fe_exec002`
- **Branch**: `antigravity/neurolex-frontend-exec002` (tách từ `antigravity/neurolex-frontend-exec001` tại `a30a47a`, giữ nguyên `b740d5993f546117c8e27082a152a1d889176152`)
- **Hard limits compliance**: Không sửa Backend/legal engine/DB/auth/M9 artifacts/Docker/CI; không kích hoạt public `ANSWER`; không đẩy/merge `main`.

---

## 1. Các thay đổi trọng tâm trong EXEC-002

1. **Cách ly hoàn toàn Fixture Mode khỏi bản Release (P0)**:
   - Loại bỏ triệt để toàn bộ `fixtureMode`, `fixtureStore`, `handleFixtureChat`, `LAW_36_2024_FIXTURE`, và `#fixture-banner` khỏi 3 tệp phát hành (`COMPETITION_CHAT_LOCAL/index.html`, `app.css`, `app.js`).
   - Người dùng thông thường truy cập `/?api=v1&fixture=1` trong bản phát hành **không thể** kích hoạt chế độ mock hay vượt qua xác thực; mọi yêu cầu đều chạy trực tiếp tới Backend thật.
   - Các kiểm thử Fixture UI được tách hoàn toàn ra ngoài (`tests/test_neurolex_frontend_e2e.py`) bằng cơ chế Playwright route interception, không để lại một dòng code mock nào trong bản release.
   - Bổ sung kiểm thử phủ định (`test_00_release_fixture_isolation_negative`) xác minh tĩnh (không có marker fixture trong source release) và xác minh động (`/?api=v1&fixture=1` bị Backend từ chối `401 INVALID_CREDENTIALS`).

2. **Đồng bộ Hợp đồng API v1.0.0 (Codex `codex/neurolex-backend-exec004`)**:
   - Phân tách chính xác `GET /health/live` (chỉ kiểm tra tiến trình sống) và `GET /health/ready` (`checks.database`, `checks.m9_artifacts`, `checks.public_answer`): không bao giờ hiển thị trạng thái sẵn sàng suy luận pháp lý khi `/health/ready` trả `503` hoặc `checks.public_answer !== "ready"`.
   - Chuẩn hóa xử lý đủ bộ mã lỗi `ERROR_CODES.md` v1.0.0: `400 INVALID_REQUEST`, `401 AUTH_REQUIRED`, `401 INVALID_CREDENTIALS`, `403 ORIGIN_REJECTED`, `404/405 NOT_FOUND`, `409 MESSAGE_CONFLICT`, phân biệt `429 RATE_LIMITED` (có thể thử lại sau) và `429 RESOURCE_LIMIT` (chạm trần 100 hội thoại / 200 tin nhắn, không retry mù quáng), `503 LEGAL_ANSWER_BLOCKED`, `503 RUNTIME_UNAVAILABLE`, `503 SERVICE_UNAVAILABLE`, `504`, timeout và lỗi mạng.
   - Chuẩn hóa khoảng trắng tiêu đề hội thoại (`1..80` ký tự) đúng theo `API_CONTRACT.md` v1.0.0.

3. **Củng cố Bảo mật, Accessibility & Responsive `360px`**:
   - Bổ sung `Tab`/`Shift+Tab` focus trapping trong `#nl-confirm-dialog` và `aria-invalid` cho trường đăng nhập.
   - Khắc phục tràn ngang tại viewport `360px` khi thanh topbar hiển thị đồng thời nút M9 local retrieval, nút Căn cứ và nhãn trạng thái dài.
   - Kiểm chứng chống DOM XSS trên cả tin nhắn người dùng (`<img onerror>`, `<em>`) lẫn Markdown phản hồi (`<script>`), và từ chối citation giả mạo (`javascript:` URL).

---

## 2. Bằng chứng kiểm thử thực tế (EXEC-002)

- **Cú pháp JS**: `node --check COMPETITION_CHAT_LOCAL/app.js` → `PASS` (exit 0).
- **Playwright EXEC-002 Suite (`python tests/test_neurolex_frontend_e2e.py`)**: **3/3 PASS** (`29.58s`, 0 page errors):
  1. `test_00_release_fixture_isolation_negative`: `PASS` — xác minh `?fixture=1` không thể bật ở bản release.
  2. `test_01_out_of_band_fixture_ui_security_a11y_and_viewports`: `PASS` — kiểm thử tách biệt ngoài release cho `ASK_FOLLOWUP`, `ABSTAIN`, `LEGAL_ANSWER_BLOCKED`, `ANSWER` + Evidence Drawer, DOM XSS, malformed citation rejection, `403`/`429 RATE_LIMITED`/`429 RESOURCE_LIMIT`/`503`/`401`, kiểm tra cấu trúc DOM A11y (`lang="vi"`, landmarks, labels, aria-labels, tabindex), Light/Dark Mode và 0 tràn ngang trên đủ 6 viewport (`360px`, `390px`, `768px`, `1024px`, `1440px`, `1920px`). *(Lưu ý: đây là kiểm thử UI với route mock, không phải real AI inference.)*
  3. `test_02_actual_api_v1_integration_and_e2e`: `PASS` — chạy trực tiếp với server thật `VN-traffic-law/src/neurolex_app/server.py` + SQLite + scrypt (`/health/live` 200, `/health/ready` 503, login 401/200, tạo 2 hội thoại, gửi tin nhắn 503 `LEGAL_ANSWER_BLOCKED`, reload khôi phục lịch sử SQLite, thu hồi phiên thật trong SQLite → 401 session expired, logout 204, tắt backend → offline error + retry).
- **RC00 Compatibility Smoke (`smoke.py --browser`)**: `PASS` (exit 0) chạy trực tiếp trên mã Frontend EXEC-002 với môi trường loopback sạch (`HTTP_PROXY=""`, `NO_PROXY="127.0.0.1,localhost"`): qua toàn bộ HTTP checks, Edge desktop/mobile, multi-turn, unavailable, retry, stale session, timeout 504 và synthetic citation XSS rejection.
- **Accessibility tool note**: Đã thực thi kiểm tra cấu trúc DOM A11y tự động + bàn phím (`Tab`, `Enter`, `Shift+Enter`, `Escape`, focus trap) + `prefers-reduced-motion`; chưa chạy `axe-core` CLI ngoài mạng trong phiên này nên không tuyên bố đạt chứng nhận WCAG 2.2 AA toàn phần.
