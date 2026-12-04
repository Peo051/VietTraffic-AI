# Phân tích khoảng cách production

Ngày kiểm tra: 04/12/2026 (Asia/Saigon)  
Workspace: `E:\NCKH\CuocThi2_2026`  
Branch/HEAD ban đầu: `main` / `1cba84fc516b8168a0e4a2dbbf3a875bf242d194`  
Trạng thái ban đầu: 351 mục untracked, không có tracked diff. Các mục này là dữ liệu/công việc đã có và được giữ nguyên.

## Phạm vi và kết luận

Ứng dụng thực tế là giao diện tĩnh HTML/CSS/JavaScript trong `COMPETITION_CHAT_LOCAL`, nối tới HTTP backend Python trong `VN-traffic-law/src/rc00_pilot`. `ARCHITECTURE.md` là kiến trúc đích, không mô tả stack đã triển khai. M9 retrieval có mã nghiên cứu riêng nhưng chưa được nối vào ứng dụng RC00/UI.

| Hệ thống | Trạng thái | Bằng chứng và khoảng cách chính |
|---|---|---|
| Frontend | PARTIAL | `COMPETITION_CHAT_LOCAL/index.html`, `app.js`, `app.css`; giao diện loopback có trạng thái loading/lỗi/ABSTAIN/ASK_FOLLOWUP và kiểm tra citation. Chưa có bundle/build tool, chưa có tích hợp M9 trực tiếp; chế độ M6 là research-only. |
| Backend/API | PARTIAL | `VN-traffic-law/src/rc00_pilot/server.py`, `service.py`, `contracts.py`; body/schema có giới hạn, lỗi fail-closed, cổng chỉ loopback. Chỉ có contract pilot, không phải API production đa người dùng. |
| AI runtime M9 | BLOCKED | `src/m9_retrieval` có loader, BM25/dense/RRF và CPU inference adapter; `rc00_pilot/state.py` chỉ chấp nhận `OfflineRetrievalService`, và server không dựng M9 runtime. Không tìm thấy bundle M9 có `READY` trong các vùng code/artifact được kiểm tra. |
| Model/index artifacts | BLOCKED | Nguồn Kaggle nêu trong lệnh là private; không xác minh version/manifest/hash/byte size hoặc approval. Không truy cập R5, không tải weights, không rebuild index. M7 index local không thay thế bundle M9. |
| Database/persistence | MISSING | Không có DB/ORM/migrations; `SessionStore` giữ phiên trong RAM với TTL và giới hạn số phiên. Lịch sử UI nằm trong tab. |
| Authentication | MISSING | Không có user login hoặc auth token. Chỉ phù hợp local loopback; không được expose ra mạng. |
| Authorization | PARTIAL | `D2_PUBLIC_ANSWER_GATE = BLOCKED`, retrieval và D2 answer mặc định tắt; L2 có kiểm tra cấu hình/decision/revocation nhưng không được kích hoạt trong lượt này. Chưa đủ điều kiện cho public answer. |
| Corpus/admission | PARTIAL | Có kiểm chứng source/admission trong `src/retrieval` và `src/rc00_pilot/sources.py`; nhưng chưa có corpus M9 được admit và gắn với ứng dụng production. |
| Dense retrieval | PARTIAL | M9 `index_loader.py` xác minh manifest, hash, VID order, dimension và FAISS alignment; chưa có bundle để nạp vào service. |
| BM25/RRF | PARTIAL | Có triển khai trong `src/m9_retrieval/retrieval.py` nhưng ở research path, chưa kết nối RC00. |
| Cross-Encoder | BLOCKED | Có CPU/local loader và giới hạn tokenizer 384 trong source nghiên cứu; không có artifact đã xác minh, không chạy inference. M9.5 acceptance còn chờ DECISION-005 theo yêu cầu đầu vào. |
| Temporal eligibility | PARTIAL | RC00 có temporal/source gates; M9 research có eligibility filtering. Trình tự M9 hiện không chứng minh được contract production yêu cầu “candidate budget → CE → temporal eligibility”; test nghiên cứu hiện tại còn khóa hành vi CE chấm toàn bộ fusion pool rồi chỉ trả top-K. Cần reconciliation/acceptance trước khi nối runtime. |
| Evidence selection / graph completion | PARTIAL / MISSING | Có selector M9 I10 dạng experimental; không có evidence được bật trong app. Không tìm thấy bước graph completion production được nối vào RC00. |
| Citation/provenance | PARTIAL | `sources.py`, `grants.py`, `public_boundary.py` và frontend có kiểm tra provenance/hash/date; chưa có M9 runtime/corpus được admit để phát citation thật. |
| Answer generation | BLOCKED | Không có LLM generation được nối vào production; normal mode trả `ASK_FOLLOWUP`/`ABSTAIN`. Không bật public ANSWER hoặc controlled L2. |
| Health/readiness | PARTIAL | Frontend `/health` xác nhận backend loopback còn trả lời; backend không có readiness riêng cho model/index/DB. |
| Security | PARTIAL | Cổng loopback, kiểm tra Origin/Fetch Metadata, body bounds, timeout, CSP/no-store, five-null và provenance gates. Không có auth/rate limit cho môi trường mạng; `/m6/turn` exception detail đã được sửa trong working copy. Dependency vulnerability audit chưa chạy. |
| CI/CD | MISSING | Không tìm thấy workflow CI, deployment pipeline, Dockerfile hoặc compose trong workspace. |
| Deployment | BLOCKED | Chỉ có cấu hình local loopback. Không có provider, domain/HTTPS, secrets manager, resource limit hoặc authorized staging target. |
| Tests/build | PARTIAL | Có pytest và smoke suite; baseline toàn bộ đang/đã chạy trong lượt này. Kết quả cuối được ghi trong `TEST_REPORT.md`. UI là static files, không có frontend build command. |

## P0 blockers

1. Không có artifact M9 đã xác minh (manifest pin, READY, hashes, size, model/index compatibility) và không có approval production.
2. M9.5 acceptance/DECISION-005 chưa đóng; không đổi model/profile, candidate semantics hay temporal contract để né gate.
3. `D2_PUBLIC_ANSWER_GATE` vẫn BLOCKED và `RC00_D2_ANSWER_ENABLED` phải giữ `0`.
4. Không có auth, database, CI, provider staging/production hay ngân sách hạ tầng được duyệt.
5. Không có đo inference thật, readiness của model/index, hoặc rollback deployment để đạt Level 3.
6. `COMPETITION_CHAT_LOCAL/RELEASE_MANIFEST.json` pin `app.py` SHA-256 `308071915636ffeae721190267c3e2ca2f5427f046e35c8de0959e2ebaded2bb`; working copy sau lỗi M6 có SHA-256 `0be4665d1c4117cfcf6e1060936f3e422fc00b0d00e756e8f4c6768d7294b171`. Manifest được giữ nguyên nên working copy chưa được nhận diện là artifact release đã chấp thuận.

## Ưu tiên còn lại

| Ưu tiên | Việc cần làm | Điều kiện mở |
|---|---|---|
| P0 | Xác minh bundle/index/checkpoint và compatibility; đóng DECISION-005 | Tài sản private được cấp quyền, quyết định release được duyệt |
| P0 | Chốt temporal/candidate/CE contract, provenance và graph completion | Review độc lập, regression trên fixture được duyệt |
| P0 | Thiết kế auth, persistence, rate limit, API deployment | Mục tiêu môi trường và yêu cầu dữ liệu được duyệt |
| P1 | CI, dependency audit, startup/readiness, observability, resource benchmark | Lock/dependency strategy và provider được chọn |



## EXEC-002 implementation update

Authentication, SQLite persistence, ownership isolation, bounded history, rate limits, retention sweeps, and the API/frontend v1 route were implemented and locally smoke-tested. A versioned M9 adapter, provisioning path, and model lifecycle were also added. The artifact and authorization gaps remain unresolved, so M9 readiness is false, legal answers stay blocked, and the 13 remaining baseline failures involving quarantine, provenance, or frozen data are not cleared by this work.
