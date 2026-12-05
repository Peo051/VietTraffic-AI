# EXEC-005 Requirement-to-Test Coverage Matrix

Tổng kết thực thi: **Vitest 25/25 PASS** (3 files: `schemas.test.ts`, `components.test.tsx`, `lifecycle.test.tsx`) và **Playwright 20/20 PASS** (`6 REAL_HTTP` + `14 INTERCEPTED_MOCK`, `page_errors = []`).

| Yêu cầu / Mã lỗi | Lớp kiểm thử | Chế độ | Test case | Kết quả |
|---|---|---|---|---|
| **PROD-FE-001:** Chặn `?fixture=1` trong production | Playwright | `REAL_HTTP` | `01_fixture_negative_and_auth_independence` | **PASS** |
| **PROD-FE-002:** HTTP 400 & 409 correctable (`message_id` mới), 429 retry (`message_id` cũ), chống gửi trùng | Playwright + Vitest | `INTERCEPTED_MOCK` + `UNIT` | `07`, `08`, `09`, `10` & `components.test.tsx` | **PASS** |
| **PROD-FE-003:** Account A hết phiên/logout → Account B sạch; delayed 401 bị bỏ qua | Playwright + Vitest | `INTERCEPTED_MOCK` + `UNIT` | `13`, `14` & `lifecycle.test.tsx` | **PASS** |
| **PROD-FE-004:** Malformed login/session/readiness/list/detail tách riêng | Playwright + Vitest | `INTERCEPTED_MOCK` + `UNIT` | `03`, `04`, `12` & `schemas.test.ts` (list riêng detail) | **PASS** |
| **PROD-FE-005:** Cô lập diagnostic route + payload hợp lệ chỉ xóa `result.pipeline` | Playwright + Vitest | `REAL_HTTP` + `UNIT` | `05` & `schemas.test.ts` (`LocalRetrievalResponseSchema`) | **PASS** |
| **PROD-FE-006:** Ngày lịch sai, URL không an toàn, XSS Markdown, IME tiếng Việt | Vitest | `UNIT` | `schemas.test.ts` & `components.test.tsx` | **PASS** |
| **PROD-FE-007:** Chặn fail-closed HTTP 200 `ANSWER` cả khi `public_answer=blocked` (Case A) và `ready` (Case B) | Playwright + Vitest | `INTERCEPTED_MOCK` + `UNIT` | `11a`, `11b` & `schemas.test.ts` | **PASS** |
| **PROD-FE-008:** Đồng nhất màu Light/Dark, contrast WCAG >= 4.5:1, không còn `#8E939C` | Playwright | `REAL_HTTP` | `05_real_login_contrast_and_zero_theme_toasts` | **PASS** |
| **PROD-FE-009:** 0 visual toast khi toggle theme liên tiếp, deduplicate toast | Playwright + Vitest | `REAL_HTTP` + `UNIT` | `05` & `components.test.tsx` | **PASS** |
| **PROD-FE-010:** 5 nhãn vòng đời tin nhắn (`Đang chờ thử lại` ở 429, `Đã lưu` + `history-restriction-note` sau reload) | Playwright + Vitest | `REAL_HTTP` + `INTERCEPTED_MOCK` + `UNIT` | `06`, `09` & `components.test.tsx` | **PASS** |
| **PROD-FE-011:** 6 viewports × Light/Dark (0 overflow), A11y tự động 6 trạng thái | Playwright + Vitest | `REAL_HTTP` + `UNIT` | `15_responsive_6_viewports_light_dark_and_a11y` & `components.test.tsx` | **PASS** |
| **PROD-FE-012 (A):** Real HTTP logout 204 xác nhận thu hồi phiên + reload ở `AuthLayout` | Playwright + Vitest | `REAL_HTTP` + `UNIT` | `16_real_http_logout_204_revokes_session` & `lifecycle.test.tsx` (Case A) | **PASS** |
| **PROD-FE-012 (B, H):** Logout HTTP 503 không báo thành công, hiện cảnh báo + retry 204 + reload | Playwright + Vitest | `INTERCEPTED_MOCK` + `UNIT` | `17_logout_503_unconfirmed_warning_and_retry_204` & `lifecycle.test.tsx` (Case B) | **PASS** |
| **PROD-FE-012 (C, D, E, F, G):** Logout network/timeout, serialize login khi logout đang chờ, bỏ qua delayed old login & old 401 | Vitest | `UNIT` | `lifecycle.test.tsx` (Cases C–G) | **PASS** |
| **PROD-FE-013:** Tạo hội thoại trễ + chuyển nhanh hội thoại khác không bị giật điều hướng, không mất tin nhắn | Playwright + Vitest | `INTERCEPTED_MOCK` + `UNIT` | `18_delayed_create_conversation_navigation_race` & `lifecycle.test.tsx` | **PASS** |
| **PROD-FE-014:** Tách bạch trạng thái máy chủ (`public_answer`) vs hợp đồng client (`v1.0.0`) vs hiệu lực trả lời pháp lý | Playwright + Vitest | `INTERCEPTED_MOCK` + `UNIT` | `19_prod_fe_014_effective_legal_status_blocked_and_ready` & `lifecycle.test.tsx` | **PASS** |
| **PROD-FE-015:** Zod v4 (`4.6.7`), Vitest (`5.1.2`), bound oversized collections (`>100`, `>200`) & 0 vulnerabilities | npm audit + Vitest | `SCA_AUDIT` + `UNIT` | `npm_audit_prod.json` (0), `npm_audit.json` (0), `schemas.test.ts` | **PASS** |
| **Minor UI (Sec 7):** Duy nhất 1 `BlockedCard` ở cấp hội thoại | Playwright | `INTERCEPTED_MOCK` | `09_http_429_waiting_retry_and_idempotent_message_id` (`blocked-card.count == 1`) | **PASS** |
