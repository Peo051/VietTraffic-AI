# Hướng dẫn triển khai và trạng thái hiện tại

Ngày kiểm tra: 04/12/2026 (Asia/Saigon).

## Quyết định hiện tại

**Không có mục tiêu deploy được ủy quyền. Không triển khai trong lượt này.** Không tìm thấy cấu hình provider, staging/production, domain/TLS, CI/CD, container, secrets manager, persistent storage, resource limits hoặc ngân sách hạ tầng trong workspace. Ứng dụng này là prototype local-only; không expose ra Internet.

| Trường | Trạng thái |
|---|---|
| Provider / environment / URL | Không có / không có / không có |
| Release authorization | `NOT PROVIDED` |
| Public answer | `D2_PUBLIC_ANSWER_GATE=BLOCKED` |
| RC00 D2 answer | `RC00_D2_ANSWER_ENABLED=0` |
| Retrieval | Mặc định tắt; giữ tắt trong normal mode |
| L2 controlled demo activation | `NOT AUTHORIZED` trong lượt này |

## Chạy và kiểm tra local

Tài liệu dự án mô tả giao diện loopback trong `COMPETITION_CHAT_LOCAL` và backend RC00 trong `VN-traffic-law`. Smoke được chạy bằng:

```powershell
python -B COMPETITION_CHAT_LOCAL/smoke.py --repo VN-traffic-law
```

Kiểm tra browser đã gọi thêm `--browser`. Các cổng mặc định trong tài liệu ứng dụng là UI 8780 và backend 8765; smoke tự chọn cổng thử nghiệm. Đây là môi trường local test, không phải deployment URL.

## Gate bắt buộc trước khi viết cấu hình triển khai

1. Chọn môi trường restricted và provider đã được duyệt; xác minh chi phí, CPU/RAM/storage, timeout và giới hạn chạy thật.
2. Xác minh manifest, hash, kích thước và compatibility của corpus/index/model; đóng DECISION-005 và M9.5 acceptance.
3. Thiết kế authentication/authorization, persistence, rate limit, secret injection, TLS, health/readiness và log/monitoring.
4. Chốt dependency lock, CVE audit, reproducible backend build, frontend packaging và CI promotion gate.
5. Chạy inference/safety/integration/E2E trên staging được duyệt; xác nhận rollback.
6. Chỉ promote khi release authority và các legal/publication gates được cấp rõ ràng.

Không có lệnh deploy provider-specific vì chưa có provider/môi trường hợp lệ. Không tạo Dockerfile, workflow, `.env` mẫu chứa giả định vận hành hay hạ tầng mới để làm release trông sẵn sàng.


## EXEC-002 local candidate update

The provider-neutral Docker/Compose candidate now builds from the release hash lock, runs non-root, persists SQLite in a volume, mounts private artifacts read-only, and publishes only `127.0.0.1:${NEUROLEX_HOST_PORT:-8780}`. Startup is `Copy-Item .env.example .env`, create the private artifact directory, then `docker compose up --build`. The rebuilt container passed health and authenticated HTTP session smoke; `/health/ready` correctly remains 503 until M9 artifacts and answer authorization are present. No cloud deployment was made.


The outer Quality workflow checks out the nested candidate branch, then verifies every recorded candidate-file hash/source commit and lock hash before installing dependencies, linting, running focused tests, and building the image. The backend code source commit is recorded in the candidate manifest. It does not run deployment or promotion steps. The workflow was syntax-checked and its equivalent checks passed locally from a clean source archive; hosted Actions have not run.
