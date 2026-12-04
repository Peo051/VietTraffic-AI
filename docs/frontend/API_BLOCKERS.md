# API_BLOCKERS — NEUROLEX-ANTIGRAVITY-FRONTEND-EXEC-001

Tài liệu ghi nhận các giới hạn / endpoint chưa có ở Backend (`VN-traffic-law/src/neurolex_app/server.py`) để Codex xem xét xử lý. Frontend tuyệt đối không tự viết Backend thay thế và không hiển thị nút giả lập.

---

## Blocker 1: Thiếu tài liệu contract chuẩn hóa dưới `docs/contracts/`
- **Endpoint / Tài liệu**: `docs/contracts/OPENAPI.yaml`, `docs/contracts/API_CONTRACT.md`, `docs/contracts/API_EXAMPLES.json`, `docs/contracts/ERROR_CODES.md`
- **Expected behavior**: Bộ contract OpenAPI + error codes đầy đủ làm nguồn tham chiếu duy nhất cho Frontend.
- **Actual behavior**: Chỉ có `docs/production/API_CONTRACT.md` dạng tóm tắt; Frontend phải đọc trực tiếp `VN-traffic-law/src/neurolex_app/server.py` để khớp chính xác request/response schema và mã lỗi.
- **Reproduction steps**: Kiểm tra thư mục `docs/contracts/` trong repo `TRAFFICLAW-AI` (chưa tồn tại).
- **Priority**: P1

## Blocker 2: Chưa có endpoint đổi tên (`PATCH`) và xóa (`DELETE`) hội thoại
- **Endpoint**: `PATCH /api/v1/conversations/{id}`, `DELETE /api/v1/conversations/{id}`
- **Expected behavior**: Cho phép người dùng đổi tên hoặc xóa hội thoại thuộc sở hữu tài khoản của mình.
- **Actual behavior**: `server.py` chỉ hỗ trợ `GET /api/v1/conversations`, `POST /api/v1/conversations`, và `GET /api/v1/conversations/{id}`. Các phương thức khác trả `405` / `404`.
- **Request/response example**: `DELETE /api/v1/conversations/<uuid>` → `405 {"error":{"code":"NOT_FOUND","message":"Không tìm thấy tài nguyên."}}`
- **Reproduction steps**: Gửi `PATCH` hoặc `DELETE` tới `/api/v1/conversations/<valid_uuid>` với cookie phiên hợp lệ.
- **Priority**: P2 (Frontend tạm ẩn nút Rename/Delete để không có nút không hoạt động).

## Blocker 3: Chưa có endpoint đăng ký tài khoản / đặt lại mật khẩu
- **Endpoint**: `POST /api/v1/auth/register`, `POST /api/v1/auth/password-reset`
- **Expected behavior**: Nếu phạm vi sản phẩm yêu cầu self-service account onboarding.
- **Actual behavior**: Chỉ có `POST /api/v1/auth/login`, `GET /api/v1/auth/session`, `POST /api/v1/auth/logout`; tạo user hiện thực hiện phía server qua `service.create_user(...)`.
- **Priority**: P2 (Frontend chỉ hiển thị form Đăng nhập và Đăng xuất đúng theo contract hiện hữu).

## Blocker 4: `POST /api/v1/chat` luôn trả `503 LEGAL_ANSWER_BLOCKED` & `/health/ready` trả `503`
- **Endpoint**: `POST /api/v1/chat`, `GET /health/ready`
- **Expected behavior**: Khi M9 artifacts được xác minh và cổng `D2_PUBLIC_ANSWER_GATE` được chủ dự án phê duyệt mở, `POST /api/v1/chat` trả `ASK_FOLLOWUP`, `ABSTAIN`, hoặc `ANSWER` kèm `citations` đã xác minh.
- **Actual behavior**: `PUBLIC_ANSWER_ENABLED = False` và chưa có M9 READY bundle nên `/health/ready` trả `503` (`public_answer: "blocked"`) và `/api/v1/chat` lưu tin nhắn rồi trả `503 LEGAL_ANSWER_BLOCKED`.
- **Priority**: P0 (Gate an toàn có chủ đích từ Codex/Owner; Frontend đã tích hợp đầy đủ rendering cho `LEGAL_ANSWER_BLOCKED`, `ASK_FOLLOWUP`, `ABSTAIN`, và `ANSWER` + `EvidencePanel` sẵn sàng ngay khi Backend kích hoạt).

## Blocker 5: Whitelist tài nguyên tĩnh cố định 3 tệp trong `server.py`
- **Endpoint**: Static routes trong `VN-traffic-law/src/neurolex_app/server.py` (`_ASSETS`)
- **Expected behavior**: Nếu tương lai tách Frontend thành nhiều chunk/asset hoặc thêm favicon/manifest/font cục bộ, `server.py` cần phục vụ thư mục `assets/`.
- **Actual behavior**: `_ASSETS` chỉ cho phép đúng 3 đường dẫn `/index.html`, `/app.css`, `/app.js`.
- **Priority**: P2 (Frontend hiện tại được đóng gói chuẩn hóa trong đúng 3 tệp nên tương thích 100% không cần sửa Backend).
