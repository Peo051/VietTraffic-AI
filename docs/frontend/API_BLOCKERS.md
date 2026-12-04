# NeuroLex Frontend API Blockers & Contract Notes (EXEC-003)

- **Ngày:** 2026-12-05
- **API Contract đối chiếu:** Codex API v1.0.0 (`codex/neurolex-backend-exec004`)

## 1. Các trạng thái hợp đồng dự kiến (Không phải lỗi Frontend)

1. **`POST /api/v1/chat` trả HTTP `503 LEGAL_ANSWER_BLOCKED`**
   - **Hành vi thực tế:** Backend lưu câu hỏi người dùng vào SQLite, sau đó trả HTTP `503` với `error.code = "LEGAL_ANSWER_BLOCKED"` vì `PUBLIC_ANSWER_ENABLED = False` (`M9.5=CLOSED`, `PUBLIC_ANSWER=BLOCKED`, `PRODUCTION_APPROVAL=NOT_GRANTED`).
   - **Cách Frontend xử lý:** Xác nhận câu hỏi đã được lưu, đồng bộ lại lịch sử hội thoại, hiển thị thẻ `BlockedCard` giải thích trung thực và **không** tự động retry hay xem là tin nhắn chưa gửi.

2. **Chưa có hợp đồng phát hành công khai cho `ANSWER`, `ASK_FOLLOWUP`, `ABSTAIN` và `citations` trên `POST /api/v1/chat`**
   - **Cách Frontend xử lý:** Bảo vệ fail-closed (`PROD-FE-007`) — mọi phản hồi HTTP 2xx ngoài hợp đồng khi `runtime.publicAnswer !== "ready"` đều bị chặn hiển thị. Các component `AssistantMessage`, `FollowUpCard`, `AbstainCard`, `CitationCard`, `EvidenceDrawer` được xây dựng sẵn và kiểm thử cô lập bằng Vitest để sẵn sàng khi Codex phát hành API v1.1+/v2.

3. **`POST /api/v1/local/retrieval` là route chẩn đoán có điều kiện**
   - **Cách Frontend xử lý:** Không expose trên giao diện production (`PROD-FE-005`). Schema `LocalRetrievalResponseSchema` (bắt buộc `result.pipeline`) chỉ được giữ trong lớp schema phục vụ kiểm thử hợp đồng.

## 2. Blocker tích hợp hiện tại

- **Không có blocker kỹ thuật nào chặn việc tích hợp `frontend/dist/` với `VN-traffic-law/src/neurolex_app/server.py`.**
- Khi chủ dự án và Codex sẵn sàng chuyển mặc định từ `COMPETITION_CHAT_LOCAL/` sang `frontend/dist/`, Codex chỉ cần cập nhật đường dẫn `frontend_dir` mặc định hoặc cấu hình `NEUROLEX_FRONTEND_DIR`.
