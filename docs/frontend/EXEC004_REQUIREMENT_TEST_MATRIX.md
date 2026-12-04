# EXEC-004 Requirement-to-Test Coverage Matrix

Tách bạch rõ ràng giữa **Unit/Component Tests (Vitest)**, **Real Backend HTTP Tests (Playwright + `ApiApplication` thật)**, và **Intercepted/Mock Browser Tests (Playwright `page.route`)**.

| Yêu cầu / Mã lỗi | Lớp kiểm thử | Chế độ | Tên test case cụ thể | Kết quả |
|---|---|---|---|---|
| **PROD-FE-001:** Chặn `?fixture=1` trong bản production | Playwright E2E | `REAL_HTTP` | `01_fixture_negative_and_auth_independence` | **PASS** |
| **PROD-FE-002:** HTTP 400 correctable error (khôi phục draft, `message_id` mới) | Playwright E2E | `INTERCEPTED_MOCK` | `07_http_400_correctable_new_message_id` | **PASS** |
| **PROD-FE-002:** HTTP 409 conflict (khôi phục draft, `message_id` mới) | Playwright E2E | `INTERCEPTED_MOCK` | `08_http_409_correctable_new_message_id` | **PASS** |
| **PROD-FE-002:** Retry cùng payload giữ nguyên `message_id` (HTTP 429) | Playwright E2E | `INTERCEPTED_MOCK` | `09_http_429_waiting_retry_and_idempotent_message_id` | **PASS** |
| **PROD-FE-002:** Chống gửi trùng khi đang `pending` | Playwright E2E | `INTERCEPTED_MOCK` | `10_duplicate_submission_prevented` | **PASS** |
| **PROD-FE-003:** Logout khi request đang trễ + Delayed 401 sau đổi tài khoản | Playwright E2E | `INTERCEPTED_MOCK` | `14_logout_while_delayed_and_account_switch_isolated` | **PASS** |
| **PROD-FE-003:** Account A hết phiên (401) → đăng nhập Account B sạch | Playwright E2E | `INTERCEPTED_MOCK` | `13_account_a_expired_then_account_b_isolated` | **PASS** |
| **PROD-FE-004:** Malformed readiness payload fail-closed | Playwright E2E + Vitest | `INTERCEPTED_MOCK` + `UNIT` | `12_malformed_readiness_fail_closed` & `schemas.test.ts` | **PASS** |
| **PROD-FE-004:** Malformed login HTTP 200 | Playwright E2E + Vitest | `INTERCEPTED_MOCK` + `UNIT` | `03_malformed_login_200_rejected` & `schemas.test.ts` | **PASS** |
| **PROD-FE-004:** Malformed auth session HTTP 200 | Playwright E2E + Vitest | `INTERCEPTED_MOCK` + `UNIT` | `04_malformed_auth_session_rejected` & `schemas.test.ts` | **PASS** |
| **PROD-FE-004:** Malformed conversation list/detail | Vitest Unit | `UNIT` | `schemas.test.ts` (`ConversationDetailSchema`) | **PASS** |
| **PROD-FE-005:** Cô lập diagnostic `/api/v1/local/retrieval` + `result.pipeline` | Playwright E2E + Vitest | `REAL_HTTP` + `UNIT` | `05_real_login_contrast_and_zero_theme_toasts` & `schemas.test.ts` | **PASS** |
| **PROD-FE-006:** Từ chối ngày lịch sai (`2026-99-99`, `2025-02-29`) | Vitest Unit | `UNIT` | `schemas.test.ts` (`Validators`) | **PASS** |
| **PROD-FE-006:** Từ chối URL trích dẫn không an toàn (`javascript:`, `data:`, HTTP, creds, port, `example.invalid`) | Vitest Unit + Component | `UNIT` | `schemas.test.ts` & `components.test.tsx` (`AssistantMessage`, `CitationCard`) | **PASS** |
| **PROD-FE-006:** Bảo vệ bộ gõ tiếng Việt IME (`isComposing`) | Vitest Component | `UNIT` | `components.test.tsx` (`ChatComposer`) | **PASS** |
| **PROD-FE-007 (Case A):** API v1.0.0 + `public_answer=blocked` + HTTP 200 `ANSWER` → reject | Playwright E2E + Vitest | `INTERCEPTED_MOCK` + `UNIT` | `11a_prod_fe_007_case_a_blocked_200_rejected` & `schemas.test.ts` | **PASS** |
| **PROD-FE-007 (Case B):** API v1.0.0 + `public_answer=ready` + HTTP 200 `ANSWER` → reject | Playwright E2E + Vitest | `INTERCEPTED_MOCK` + `UNIT` | `11b_prod_fe_007_case_b_ready_200_rejected` & `schemas.test.ts` | **PASS** |
| **PROD-FE-008:** Đồng nhất màu Light/Dark (0 màu xám `#8E939C`, WCAG contrast >= 4.5:1) | Playwright E2E | `REAL_HTTP` | `05_real_login_contrast_and_zero_theme_toasts` (`contrast_audit`) | **PASS** |
| **PROD-FE-009:** Không chồng toast khi đổi theme nhiều lần & deduplicate toast | Playwright E2E + Vitest | `REAL_HTTP` + `UNIT` | `05_real_login_contrast_and_zero_theme_toasts` & `components.test.tsx` | **PASS** |
| **PROD-FE-010:** Vòng đời tin nhắn tường minh (`Đang chờ thử lại` ở 429; `Đã lưu` + `history-restriction-note` sau reload `LEGAL_ANSWER_BLOCKED`) | Playwright E2E + Vitest | `REAL_HTTP` + `INTERCEPTED_MOCK` + `UNIT` | `06`, `09` & `components.test.tsx` | **PASS** |
| **PROD-FE-011 & Sec 10:** Responsive 6 viewports (`360..1920`) × Light/Dark (0 overflow) + A11y tự động 6 trạng thái + focus trap/Escape | Playwright E2E + Vitest | `REAL_HTTP` + `UNIT` | `15_responsive_6_viewports_light_dark_and_a11y` & `components.test.tsx` (`ConfirmDialog`, `EvidenceDrawer`) | **PASS** |
