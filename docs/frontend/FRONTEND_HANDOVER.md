# FRONTEND_HANDOVER — NEUROLEX-ANTIGRAVITY-FRONTEND-EXEC-001

- **Ngày**: 04/12/2026
- **Agent**: Antigravity (Frontend Engineering Agent)
- **Repository**: `TRAFFICLAW-AI` (tham chiếu read-only Backend contract tại `VN-traffic-law/src/neurolex_app/server.py`)
- **Branch**: `antigravity/neurolex-frontend-exec001` (tách từ `codex/neurolex-exec-002` tại commit `743e7cab8177113630720f34f178feeaae45f8e5`, bảo toàn nguyên vẹn panel M9 local retrieval của Codex)
- **Hard limits compliance**: Không sửa Backend/legal engine/DB/auth/M9 artifacts; không kích hoạt public `ANSWER`; không đẩy/merge `main`.

---

## 1. Quyết định kiến trúc Frontend

- **Stack chọn**: **Modular Vanilla ES2022 + CSS Custom Properties Design System + Semantic HTML5** trong 3 tệp tĩnh chuẩn hóa (`COMPETITION_CHAT_LOCAL/index.html`, `COMPETITION_CHAT_LOCAL/app.css`, `COMPETITION_CHAT_LOCAL/app.js`).
- **Lý do kỹ thuật không migrate sang React/Vite lúc này**:
  1. Cả `VN-traffic-law/src/neurolex_app/server.py` (`_ASSETS`) và `COMPETITION_CHAT_LOCAL/app.py` (`ASSETS`) thuộc quyền sở hữu Codex chỉ whitelist đúng 3 route tĩnh (`/index.html`, `/app.css`, `/app.js`) kèm CSP nghiêm ngặt (`default-src 'self'; style-src 'self'; script-src 'self'`).
  2. CI hiện hữu của Codex chạy `node --check COMPETITION_CHAT_LOCAL/app.js` mà không cần bước build Node trong Docker image.
  3. Kiến trúc Vanilla ES2022 phân lớp rõ ràng (State Store, Centralized `ApiClient`, Contract Validators, Safe DOM/Markdown Renderer, Shared UI Components, Dev-only Fixture Mode) đạt tải tức thì (< 55 KB tổng HTML/CSS/JS chưa nén), không thêm phụ thuộc ngoài, không rủi ro phá vỡ container/CSP.

---

## 2. Design System & Tokens (`COMPETITION_CHAT_LOCAL/app.css`)

- **Chủ đề hỗ trợ**: Light Mode (`[data-theme="light"]`, mặc định theo `prefers-color-scheme`) và Dark Mode (`[data-theme="dark"]`), lưu tùy chọn phía client tại `localStorage["neurolex_theme"]` (chỉ dữ liệu phi nhạy cảm).
- **Nhóm token**:
  - **Palette chính**: `--nl-primary`, `--nl-primary-hover`, `--nl-primary-soft`, `--nl-primary-border`, `--nl-navy`, `--nl-sidebar-*` (xanh dương tươi, xanh navy, trắng, trung tính).
  - **Bề mặt & chữ**: `--nl-bg`, `--nl-surface`, `--nl-surface-subtle`, `--nl-surface-hover`, `--nl-ink`, `--nl-ink-secondary`, `--nl-ink-muted`, `--nl-border`, `--nl-border-strong`.
  - **Ngữ nghĩa (Semantic)**: `--nl-success-*`, `--nl-warning-*`, `--nl-danger-*`, `--nl-info-*`, `--nl-abstain-*`.
  - **Typography & Spacing**: `--nl-font-sans`, `--nl-font-mono`, `--nl-text-xs`..`--nl-text-2xl`, `--nl-space-1`..`--nl-space-12`.
  - **Layout, Radius, Shadow, Motion**: `--nl-sidebar-w`, `--nl-evidence-w`, `--nl-content-max-w`, `--nl-radius-*`, `--nl-shadow-*`, `--nl-focus-ring`, `--nl-dur-fast`, `--nl-dur-base`, tôn trọng `@media (prefers-reduced-motion: reduce)`.

---

## 3. Component Inventory

| Nhóm | Thành phần / Selector | Vai trò |
|---|---|---|
| **Layout** | `AppLayout` (`.workspace`), `Sidebar` (`#app-sidebar`), `Header` (`.topbar`), `AuthLayout` (`#auth-panel`), `EvidenceDrawer` (`#evidence-drawer`), `ChatStage` (`#chat-stage`) | Bố cục đáp ứng Desktop/Tablet/Mobile, không tràn ngang |
| **UI Primitives** | `Button` (`.nl-btn`), `IconButton` (`.nl-icon-btn`), `PasswordInput` (`#toggle-password`), `Badge` (`.badge-chip`, `.nl-count-pill`), `Skeleton` (`#threads-loading`, `#messages-loading`), `EmptyState` (`#threads-empty`, `.nl-empty-state`), `ErrorState` (`#problem`, `#retry`), `Toast` (`#nl-toast-region`), `ConfirmDialog` (`#nl-confirm-overlay`) | Thành phần dùng chung theo token thống nhất |
| **AI Chat** | `WelcomeState` (`#welcome`), `SuggestedQuestion` (`.nl-suggestion-card`), `UserMessage` (`.user`), `FollowUpCard` (`[data-kind="followup"]`), `AbstainCard` (`[data-kind="abstain"]`), `BlockedCard` (`[data-kind="blocked"]`), `LegalAnswerCard` (`[data-kind="answer"]` / `[data-kind="controlled"]`), `CitationCard` (`.citation-card`), `EvidencePanel` (`#evidence-drawer`), `TypingIndicator` (`#working`), `ChatComposer` (`#composer`), `RuntimeStatus` (`#connection`), `M9LocalRetrievalPanel` (`#local-retrieval-panel`) | Phân biệt tường minh mọi trạng thái từ Backend, bảo toàn M9 local retrieval |

---

## 4. Tích hợp API & Quản lý State (`COMPETITION_CHAT_LOCAL/app.js`)

- **Centralized `ApiClient`**:
  - `credentials: "same-origin"`, hỗ trợ `AbortController` + timeout, chuẩn hóa lỗi (`400`, `401`, `403`, `404`, `409`, `429`, `503 LEGAL_ANSWER_BLOCKED`, `503 RUNTIME_UNAVAILABLE`, `504`, `TIMEOUT`, `NETWORK_ERROR`).
  - Không tự động retry mutation requests (`POST`); retry luôn do người dùng bấm `#retry` với `message_id` idempotent.
  - Khóa gửi trùng (`thread.sending` + disable nút `#send`) và chống race condition khi chuyển hội thoại (`listRequestSeq`, `detailRequestSeq`).
- **Tích hợp thực tế với `VN-traffic-law/src/neurolex_app/server.py` (`/?api=v1`)**:
  - `GET /health/live`, `GET /health/ready`
  - `GET /api/v1/auth/session`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`
  - `GET /api/v1/conversations`, `POST /api/v1/conversations`, `GET /api/v1/conversations/{id}`
  - `POST /api/v1/chat` (lưu lịch sử + xử lý `503 LEGAL_ANSWER_BLOCKED` an toàn)
  - `POST /api/v1/local/retrieval` (bảo toàn 100% luồng kiểm thử M9 local của Codex)
- **Fixture Mode chỉ cho phát triển/kiểm thử (`?fixture=1`)**:
  - Tắt mặc định; chỉ bật khi có query `?fixture=1` và hiển thị banner cảnh báo mock nổi bật.

---

## 5. Bằng chứng kiểm thử & Ảnh chụp thực tế

- **Cú pháp JS (`node --check COMPETITION_CHAT_LOCAL/app.js`)**: `PASS` (exit code 0).
- **Automated Playwright Test Suite (`python tests/test_neurolex_frontend_e2e.py`)**: `2 passed, 0 failed` (Edge headless):
  - **Fixture UI Tests (`test_01`)**: Login fail/success, password toggle, `ASK_FOLLOWUP`, `ABSTAIN`, `LEGAL_ANSWER_BLOCKED`, `ANSWER` + safe citation + Evidence Drawer + Escape close, `429`, `503`, `TIMEOUT`, `401` session expired, Light/Dark mode, kiểm tra `scrollWidth <= innerWidth` trên đủ 6 viewport (`360px`, `390px`, `768px`, `1024px`, `1440px`, `1920px`).
  - **Actual API v1 Integration & Real E2E (`test_02`)**: Khởi chạy trực tiếp `VN-traffic-law/src/neurolex_app/server.py` + SQLite + scrypt thật trên `127.0.0.1`; kiểm chứng `/health/live` (200), `/health/ready` (503), invalid login (401), valid login (200 + `HttpOnly` cookie), tạo hội thoại + gửi tin nhắn (`503 LEGAL_ANSWER_BLOCKED`), reload khôi phục phiên & lịch sử từ SQLite, logout (`204`), và backend shutdown (error + retry state).
- **Ảnh chụp màn hình thực tế** (`docs/frontend/screenshots/`):
  - `01_auth_light_1440.png` — Màn hình đăng nhập Light Mode (1440px)
  - `02_workspace_light_evidence_1440.png` — Workspace Light Mode + Evidence Drawer (1440px)
  - `03_workspace_dark_1440.png` — Workspace Dark Mode (1440px)
  - `04_mobile_360.png`, `05_mobile_390.png`, `06_tablet_768.png`, `07_laptop_1024.png`, `08_desktop_1440.png`, `09_wide_1920.png` — Đủ 6 viewport responsive
  - `10_real_api_v1_e2e_1280.png` — Tích hợp API v1 thật với `neurolex_app`
