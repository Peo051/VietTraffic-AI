# API_BLOCKERS — NEUROLEX-ANTIGRAVITY-FRONTEND-EXEC-002

Cập nhật sau khi đồng bộ với hợp đồng API v1.0.0 của Codex trên nhánh `codex/neurolex-backend-exec004` (`docs/production/API_CONTRACT.md`, `API_CHANGELOG.md`, `API_EXAMPLES.json`, `ERROR_CODES.md`, `FRONTEND_HANDOVER.md`).

---

## Đã được Codex giải quyết kể từ EXEC-001
- **Hợp đồng API v1.0.0 chuẩn hóa**: Codex đã bàn giao đầy đủ `API_CONTRACT.md`, `API_CHANGELOG.md`, `API_EXAMPLES.json`, `ERROR_CODES.md`, `FRONTEND_HANDOVER.md`, `OPENAPI.yaml` trên nhánh `codex/neurolex-backend-exec004`. Frontend EXEC-002 đã đồng bộ hoàn toàn theo bộ mã lỗi và ngữ nghĩa readiness v1.0.0.
- **RC00 Smoke**: Không còn là blocker; khi xóa biến proxy môi trường (`HTTP_PROXY=""`, `NO_PROXY="127.0.0.1,localhost"`), `COMPETITION_CHAT_LOCAL/smoke.py --browser` PASS 100% trên cả EXEC-001 và EXEC-002.

---

## Blockers / Giới hạn API còn mở (thuộc phạm vi Backend / Owner)

1. **`POST /api/v1/chat` trả `503 LEGAL_ANSWER_BLOCKED` & `/health/ready` trả `503` (`M9_RUNTIME_PINS_REQUIRED`)**:
   - **Priority**: P0 (Gate an toàn có chủ đích: `public_answer=blocked`, `M9.6=NOT_AUTHORIZED`).
   - **Tác động kiểm thử**: Các kịch bản phụ thuộc AI inference thực (`ASK_FOLLOWUP`, `ABSTAIN`, `ANSWER` từ M9 runtime thật) trên `/api/v1/chat` ở trạng thái `NOT RUN` cho đến khi Backend có artifact pins đã xác minh và cổng phê duyệt. Frontend đã sẵn sàng render an toàn khi Backend bật.

2. **Chưa có endpoint đổi tên (`PATCH /api/v1/conversations/{id}`) hoặc xóa (`DELETE /api/v1/conversations/{id}`)**:
   - **Priority**: P2 (được xác nhận rõ trong `API_CONTRACT.md` v1.0.0 là chưa hỗ trợ; Frontend tiếp tục không hiển thị nút giả).

3. **Chưa có endpoint đăng ký (`POST /api/v1/auth/register`) hoặc đặt lại mật khẩu**:
   - **Priority**: P2 (tạo tài khoản là thao tác backend-only theo `API_CONTRACT.md` v1.0.0; Frontend chỉ cung cấp Login/Logout).

4. **Whitelist tài nguyên tĩnh `_ASSETS` cố định 3 tệp (`/index.html`, `/app.css`, `/app.js`)**:
   - **Priority**: P2 (Frontend giữ nguyên cấu trúc 3 tệp tĩnh chuẩn hóa, không cần sửa Backend trong giai đoạn hiện tại).
