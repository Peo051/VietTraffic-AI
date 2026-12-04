# Đánh giá bảo mật

Ngày kiểm tra: 04/12/2026 (Asia/Saigon). Đánh giá này phản ánh mã và lệnh đã chạy trong workspace, không phải chứng nhận cho môi trường triển khai.

## Phạm vi và kết quả

- Đọc luồng local UI → proxy → RC00, request validation, public boundary, cấu hình gate và M9 research loader.
- Quét mẫu credential thủ công trên 221 tệp mã thuộc `COMPETITION_CHAT_LOCAL`, `VN-traffic-law/src` và `VN-traffic-law/scripts`: 0 mẫu secret độ tin cậy cao, 0 mẫu gán credential. Không có `trufflehog`, `gitleaks` hoặc `detect-secrets` trong PATH.
- Quét không bao gồm Git history, notebook/archive, PDF, dữ liệu riêng hoặc tất cả tệp untracked; kết quả 0 không chứng minh không có secret trong các vùng đó.
- `pip check` FAIL: `gradio 6.0.1` yêu cầu `pydantic>=2.11.10,<=2.12.4`, môi trường có `pydantic 2.13.4`. `pip-audit` không được cài; chưa có báo cáo CVE dependency.

## Kiểm soát đã quan sát

- Frontend và RC00 bind loopback. Adapter kiểm tra Origin/Fetch Metadata, giới hạn body và timeout; có CSP, `no-store` và `nosniff` headers.
- RC00 từ chối request không đúng schema, UUID, state revision, Content-Type hoặc giới hạn body; suppress parser diagnostics và request path trong log.
- Public boundary serialize response có kiểu, fail closed, không đưa citations hoặc sanction vào normal default-deny path. `D2_PUBLIC_ANSWER_GATE=BLOCKED`; `RC00_D2_ANSWER_ENABLED=0`; retrieval mặc định off.
- M9 loader kiểm tra manifest/hash/READY/VID ordering/dimension/alignment ở source, nhưng chưa nạp artifact. Chưa xác minh bảo vệ trước prompt injection trên corpus production vì chưa có corpus/runtime được admit.
- Sửa working copy ở `COMPETITION_CHAT_LOCAL/app.py`: `/m6/turn` không còn trả exception text tới browser; response chỉ chứa `M6_ENGINE_ERROR`, log chỉ chứa exception class. Regression test `COMPETITION_CHAT_LOCAL/test_security.py` đã được chứng minh đỏ trước fix và xanh sau fix.

## Findings và mức độ

| Mức | Finding | Trạng thái |
|---|---|---|
| Blocker | Không có authentication, authorization theo người dùng, rate limit hoặc network boundary cho triển khai đa người dùng | Chưa xử lý; local-only, không public |
| Blocker | Model/index private chưa xác minh; không có model/index readiness hoặc secrets manager | Chưa xử lý; runtime bị gate |
| High | Dependency consistency check thất bại; vulnerability scan chưa chạy | Chưa xử lý; không tự đổi dependency |
| High | Không có TLS/provider/monitoring/CI/rollback deployment | Chưa có cấu hình triển khai |
| Đã sửa | Exception detail M6 có thể lộ đường dẫn/nội dung nội bộ qua HTTP 500 | Generic response + regression test; phạm vi chỉ local adapter |

## Giới hạn

Không chạy penetration test, SAST/SCA có database CVE, TLS scan, secret-history scan, fuzz test, multi-user auth test hoặc audit R5. Các gate giữ nguyên trạng thái khóa; không dùng kết quả này để tuyên bố production secure.


## EXEC-002 security follow-up

The candidate now persists account-level login throttles across IP changes and restarts, bounds accounts to 100 conversations and 200 messages per conversation, rate-limits conversation creation, sweeps retention hourly while serving requests, and preserves UI authentication state when logout is unconfirmed. Non-loopback application binds fail closed unless loopback publication is explicitly declared; Compose binds the host port only to `127.0.0.1`. HTTP loopback uses non-Secure cookies by design; external TLS, proxy trust, and host allowlisting for citations must be reviewed before opening legal-answer gates.
