# Hướng dẫn rollback

Ngày kiểm tra: 04/12/2026 (Asia/Saigon).

## Trạng thái lượt này

Không có deployment, traffic promotion, migration hay artifact production nào được tạo; deployment rollback **NOT RUN**. Thay đổi mã duy nhất là che chi tiết exception trong `/m6/turn` và thêm regression test. Không có commit để rollback. Workspace có các dữ liệu untracked ở repo ngoài và 187 mục thay đổi trong nested repo `VN-traffic-law`; không dùng `git reset`, `git clean`, checkout hàng loạt hoặc xóa dữ liệu để giả lập rollback.

## Nếu bản phát hành tương lai cần rollback

1. Dùng provider runbook đã được phê duyệt để chuyển traffic về immutable release trước đó; chưa có provider cụ thể nên không có lệnh chuyển traffic ở đây.
2. Tắt promotion và thu hồi secret/credentials của release lỗi theo quy trình quản lý secrets; không ghi secret vào log hoặc lệnh shell.
3. Giữ `D2_PUBLIC_ANSWER_GATE=BLOCKED`, `RC00_D2_ANSWER_ENABLED=0` và retrieval off cho đến khi review lại. Không dùng rollback để bỏ qua revocation hoặc pháp lý gate.
4. Nếu có schema migration trong tương lai, chỉ chạy rollback migration đã review và backup được xác minh; lượt này không có database/migration.
5. Xác minh health/readiness, default-deny response, citation boundary, latency/error rate và log sau khi traffic chuyển.
6. Lưu release ID, artifact hashes, thời điểm, người phê duyệt và kết quả kiểm tra để điều tra sau sự cố.

## Phục hồi local

Dừng các process local do operator khởi chạy và giữ lại workspace/artifact để review. Không phục hồi bằng reset/clean hàng loạt. Nếu muốn bỏ riêng bản sửa local, cần áp dụng patch đối ứng có review để tránh trả lại exception detail cho browser; thao tác đó chưa được thực hiện.


## EXEC-002 rollback status

No external service was deployed, so there is no production instance to roll back. The previous nested source base `d06852d4de6fec465df8afca149f5c3a64bb04b4` and outer workspace base `1cba84fc516b8168a0e4a2dbbf3a875bf242d194` remain available; the existing approved `COMPETITION_CHAT_LOCAL/RELEASE_MANIFEST.json` and artifact registry were not changed. The candidate image is local only. Keep public gates blocked and use the existing parent release identity for any future rollback decision.
