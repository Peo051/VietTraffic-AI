# EXEC-005 Final Correction Addendum Report

- **Ngày:** 2026-12-05
- **Branch:** `antigravity/neurolex-react-exec005`
- **Baseline:** `77734e5b5d5abf1a3bf405551ce95990ffd74005` (source `3997f492a3775f777e92383f141ac2a1fb82d496`)

## 1. PROD-FE-012 — Complete Case H (P0)
- **Thay đổi:** Lưu cờ boolean không nhạy cảm `sessionStorage["neurolex_pending_logout"] = "1"` **trước** khi gửi `POST /api/v1/auth/logout` trong `appStore.ts` (`beginLogout()`). Không lưu mật khẩu, token, cookie hay dữ liệu hội thoại.
- **Hành vi fail-closed xuyên suốt reload:** Khi tải lại trang (`checkSession()` trong `useAuthBootstrap.ts`) trong lúc cờ còn tồn tại, ứng dụng từ chối khôi phục workspace/lịch sử của tài khoản cũ (ngay cả khi cookie HttpOnly trên server chưa bị thu hồi), giữ nguyên `logout-warning` + nút `retry-logout-btn` và chặn đăng nhập tài khoản khác cho tới khi `POST /api/v1/auth/logout` trả `HTTP 204` hoặc `GET /api/v1/auth/session` xác nhận `401`. Ngăn gọi logout trùng lặp khi `authTransition === "logging_out"`.
- **Kiểm chứng:**
  - Vitest `frontend/tests/lifecycle.test.tsx` (`Case H`) — **PASS**.
  - Playwright `17_logout_503_reload_fail_closed_retry_204_and_account_b` (`INTERCEPTED_MOCK` + `REAL_HTTP` backend retry 204) thực thi đủ 10 bước bắt buộc (login Bob → intercept logout 503 → ẩn dữ liệu → reload ngay trước retry → xác nhận không khôi phục workspace & cảnh báo vẫn còn → bỏ intercept, retry 204 thật → reload xác nhận session cũ bị từ chối → login Alice cô lập hoàn toàn) — **PASS**.

## 2. PROD-FE-016 — Endpoint-Specific UTF-8 Response Limits & Bounded Streaming (P1)
- **Thay đổi:** Thay giới hạn toàn cục `512 KiB` bằng giới hạn theo endpoint tính trực tiếp từ hợp đồng API v1.0.0 và tuần tự hóa JSON (`frontend/src/services/apiClient.ts`):
  - `RESPONSE_LIMITS.default = 64 KiB` (health, auth, chat error)
  - `RESPONSE_LIMITS.conversationList = 256 KiB` (tối đa 100 hội thoại)
  - `RESPONSE_LIMITS.conversationDetail = 10 MiB` (tối đa 200 tin nhắn × 4,000 ký tự, bao phủ tiếng Việt UTF-8, escape JSON `\uXXXX`, và supplementary Unicode surrogate pairs)
- **Đọc stream giới hạn theo byte UTF-8 thực (`readBoundedUtf8Text`):** Kiểm tra `Content-Length` trước, sau đó đọc từng chunk `Uint8Array` qua `response.body.getReader()` và gọi `reader.cancel()` ngay khi `totalBytes > maxBytes` (không buffer response quá lớn vào bộ nhớ, không dùng `string.length` làm byte length).
- **Kiểm chứng:** Vitest `frontend/tests/responseLimits.test.ts` — **7/7 PASS** (Cases A–G: 200-msg ASCII ~820 KB, 200-msg Vietnamese UTF-8 >1.17 MB, escaped & supplementary Unicode, oversized with Content-Length, oversized multi-byte UTF-8 without Content-Length, bounded `ReadableStream` early cancel, ordinary conversation).

## 3. Bổ sung bằng chứng (Section 4)
- **PROD-FE-013:** Kịch bản 18 mở hội thoại mới tạo sau khi hoàn tất tạo trễ và xác minh tin nhắn `"Câu hỏi tạo trễ để test navigation race"` được lưu trên Backend đúng **1 lần duy nhất** (`len == 1`).
- **Independent `npm audit`:** Đã chạy lại độc lập `npm audit --omit=dev --json` (`exit 0`, 0 vulns → `npm_audit_prod.json`) và `npm audit --json` (`exit 0`, 0 vulns → `npm_audit.json`). Ghi chú minh bạch: trên npm CLI `11.9.0`, khi có 0 lỗ hổng, trường `metadata.dependencies` của cả hai lệnh đều báo cáo cùng tổng số gói trong lockfile (`prod: 93, dev: 287, total: 379`).
