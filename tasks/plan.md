# Kế hoạch thực hiện NEUROLEX-PRODUCTION-EXEC-001

## Phạm vi

Kiểm toán workspace TrafficLaw AI, sửa lỗi bảo mật cục bộ có thể xử lý mà không đổi phạm vi sản phẩm, viết hồ sơ production phản ánh đúng bằng chứng hiện có, rồi chạy lại các kiểm tra cần thiết. Mục tiêu phát hành vẫn là cao nhất trong phạm vi đã được cấp phép; không mở D2/public ANSWER, không kích hoạt L2, không dùng GPU, không sửa corpus/index/checkpoint và không tạo hạ tầng trả phí.

## Quyết định và giả định đã xác minh

- Workspace hiện tại là nguồn sự thật; 351 mục đang untracked trên nhánh `main` thuộc trạng thái ban đầu và phải được giữ nguyên.
- `VN-traffic-law` là nested Git repo trên `fix/phase0-5-remediation`, HEAD `d06852d4de6fec465df8afca149f5c3a64bb04b4`. Lúc kiểm tra sau Graphify, nested repo có 187 mục thay đổi/untracked; trạng thái nested repo trước khi bắt đầu không được chụp riêng, nên không quy toàn bộ các mục này cho lượt hiện tại. Không reset/clean hoặc stage repo đó.
- Ứng dụng thực tế là `COMPETITION_CHAT_LOCAL` (HTML/CSS/JS + Python loopback adapter) nối `VN-traffic-law/src/rc00_pilot`; tài liệu `ARCHITECTURE.md` mô tả kiến trúc đích, không phải stack đang chạy.
- M9 retrieval code có trong source nhưng chưa được cấu hình vào RC00 runtime mặc định. Tài liệu release giữ retrieval và public ANSWER tắt; M9.5 còn chờ DECISION-005.
- Knowns không phát hiện cấu hình project; không tạo task/spec Knowns.
- Chỉ triển khai thay đổi cục bộ nhỏ và giữ nguyên mọi gate, quyết định, artifact pin và giao diện mặc định.

## Task list

### Phase 1 — Audit và baseline
- [x] Xác định Git state, stack, hướng dẫn, chính sách release và đường chạy thực tế.
- [x] Tạo graph code-only cục bộ; không gửi tài liệu, PDF, hình ảnh hay artifact nghiên cứu đi xử lý ngữ nghĩa.
- [x] Hoàn tất baseline pytest và smoke; lưu kết quả thực tế (14 failed, 1,444 passed, 1 skipped, 5 xfailed; HTTP smoke PASS).
- [x] Đối chiếu wiring M9, temporal, citation, gate và artifact availability bằng source.

### Phase 2 — Sửa lỗi bảo mật nhỏ
- [x] Thêm test tái hiện endpoint `/m6/turn` lộ exception detail; xác nhận test đỏ.
- [x] Trả lỗi tổng quát và ghi log không chứa nội dung exception; giữ endpoint local-only và gate hiện tại.
- [x] Chạy test mới: 1 pass; full post-change pytest có 14 failure giống baseline, không có failure mới.

### Phase 3 — Hồ sơ production
- [x] Tạo đủ 12 tài liệu `docs/production/`; ghi post-change test count cuối.
- [x] Ghi performance/inference/deployment là NOT RUN nơi chưa có phép đo; không tuyên bố hoàn tất giả.
- [x] Cập nhật checklist theo trạng thái sau mỗi phase.

### Phase 4 — Xác minh và bàn giao
- [x] Hoàn tất pytest toàn bộ sau thay đổi; HTTP/browser smoke PASS, JS syntax PASS, changed-file Ruff PASS, backend wheel build PASS.
- [x] Chạy lint/static checks: whole-project Ruff FAIL với 3 findings ngoài patch; `pip check` FAIL vì gradio/pydantic mismatch.
- [x] Xác minh D2/public ANSWER, retrieval và production gates vẫn khóa; ghi nhận working `app.py` hash khác manifest pin.
- [x] Kiểm tra trạng thái Git cuối và ghi output build/Graphify còn untracked; recursive cleanup bị tool policy chặn nên giữ nguyên.
- [x] Xếp delivery Level 1 local default-deny slice; không deploy ra ngoài loopback.

## Điều kiện nghiệm thu

- Lỗi nội bộ từ `/m6/turn` không thể xuất hiện trong response body; test hồi quy chứng minh điều đó.
- Baseline và post-change test được báo riêng, có số PASS/FAIL/SKIP/ERROR khi lệnh hoàn tất.
- Hồ sơ production phân biệt rõ code research/runtime với runtime đang được bật.
- Không thay đổi gate, quyền, model, corpus, index, weights, database hay cấu hình triển khai ngoài phạm vi local.
- Không commit nếu không có chỉ dẫn rõ ràng về việc commit; không deploy công khai.

## Rủi ro / blocker

| Rủi ro hoặc blocker | Tác động | Cách xử lý |
|---|---|---|
| 351 mục workspace đang untracked và nested repo đang dirty | Không thể giả định chúng là artifact sạch hoặc stage hàng loạt | Chỉ sửa/tạo các đường dẫn cần thiết; không dùng `git add -A`, `git reset` hoặc `git clean` |
| M9.5 acceptance và production authorization còn thiếu | Không thể bật retrieval/ANSWER production hoặc nhận Level 3/4 | Giữ mặc định fail-closed, ghi blocker và tiếp tục phần độc lập |
| Kaggle assets là private, không có access/approval evidence trong workspace | Không thể khẳng định hash/size/version của weights/index dùng để deploy | Không tải/đọc checkpoint; ghi registry ở trạng thái chưa xác minh |
| Hiện chỉ có kiến trúc local loopback, chưa có provider hạ tầng được duyệt | Không thể phát hành staging/public hoặc báo URL deploy | Chỉ kiểm thử local và chuẩn bị hướng dẫn vận hành hạn chế |



## NEUROLEX-PRODUCTION-EXEC-002 completion update

Implementation streams delivered a separate verified-artifact M9 package, a gated API/auth/persistence path, frontend API v1 mode, hash-locked release/CI dependencies, regression detection correction, and a loopback-only container candidate. Final scoped verification passed 43 tests and local HTTP/container smoke. The work stops at **PARTIAL** because exact permitted artifacts, M9.5/DECISION-005 and production-answer authorization are unavailable, and 13 baseline failures remain. The public answer/retrieval gates stay blocked; no cloud target or deployment was selected.


Clean-source follow-up: the initial archive test exposed omitted M7/M9 import dependencies. The six unchanged modules required by the M9 adapter/tests were included in nested commit `0d6dd59af12e34f477c1d007434183468e225ff7`; clean archive Ruff and all 43 focused tests then passed. The final outer workflow checks out the candidate branch and validates the candidate ledger's hashes/source commits before checks. Hosted CI remains pending a separately authorized push.
