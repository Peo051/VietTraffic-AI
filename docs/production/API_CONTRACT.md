# API contract hiện hữu

Ngày kiểm tra: 04/12/2026 (Asia/Saigon). Tài liệu ghi lại contract đang có trong mã, không tạo API production mới.

## RC00 pilot

- `POST /rc00/turn` nhận một lượt hội thoại qua adapter local. Backend RC00 chỉ bind `127.0.0.1`.
- Request JSON phải có đúng các trường `message_id`, `message`, `session_id`, `event_id`, `state_revision`. ID là UUID chuẩn; lần đầu dùng `null`, `null`, `0` cho state. Message không rỗng, tối đa 4.000 ký tự; body tối đa 16 KiB. JSON có key trùng, trường thừa hoặc thiếu bị từ chối.
- State tiếp theo phải mang `session_id`, `event_id` và `state_revision` hợp lệ. `SessionStore` là RAM-only, TTL 30 phút, tối đa 256 phiên.
- Backend chấp nhận `application/json`, Host loopback và không nhận Origin ở hop nội bộ. Adapter browser kiểm tra same-origin/Fetch Metadata trước khi proxy.

Các response công khai dùng trường `action`, `message`, `citations`, `session_id`, `event_id`, `state_revision`, `sanction`, `license_points`, `license_point_rule_id`, `legal_basis`, `provenance`. Boundary default-deny giữ `citations=[]` và năm trường pháp lý/chế tài là `null`; action là `ASK_FOLLOWUP` hoặc `ABSTAIN`. Các trạng thái HTTP đã quan sát trong source gồm 200, 400, 404, 405, 409 và 503.

| HTTP | Ý nghĩa trong contract |
|---|---|
| 200 | Một follow-up cố định hoặc từ chối an toàn; không phải ANSWER công khai khi gate đang khóa |
| 400 | Request không hợp lệ |
| 404 | Route không thuộc pilot |
| 405 | Method không hỗ trợ |
| 409 | State phiên/lượt cũ |
| 503 | Pilot không khả dụng hoặc bị tắt |

## Adapter local và M6 research

UI adapter chuyển tiếp `/rc00/turn` tới backend local. Route `/m6/turn` phục vụ chế độ research riêng, không phải đường trả lời pháp lý production. Khi M6 ném exception, adapter trả HTTP 500 với JSON tổng quát `{"error":"M6_ENGINE_ERROR"}`; log chỉ ghi loại exception, không ghi nội dung exception.

## Ranh giới chưa có

Không có `/api/v1`, OpenAPI document, auth token, user/tenant identity, pagination, database persistence hay public API guarantee. Không được expose các route local này ra Internet. D2 answer, retrieval và L2 activation vẫn cần gate/approval hiện hành; tài liệu này không cấp quyền bật chúng.


## EXEC-002 implementation update

A stdlib same-origin API implementation now lives in `VN-traffic-law/src/neurolex_app`. It provides liveness/readiness, login/session/logout, per-user conversation list/create/read, blocked chat, and authenticated local retrieval test routes. Passwords use scrypt; sessions are hashed, expiring and revocable; writes are owner-scoped; request bodies and histories are bounded. `POST /api/v1/chat` stores the user's message then returns `503 LEGAL_ANSWER_BLOCKED`; readiness returns 503 without verified M9 artifacts and approved public-answer gates.
