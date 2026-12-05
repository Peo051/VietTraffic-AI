# EXEC-005 Security Advisory Disposition Report (`PROD-FE-015`)

- **Ngày:** 2026-12-05
- **Môi trường xác minh:** Node `v24.14.0`, npm `11.9.0`
- **Lockfile mới (`frontend/package-lock.json`) SHA-256:** `f6ed1b76544fb60b1336912e24273b5e9625fc54cd4baf4e73717c3fd17d4d40`
- **Phương pháp:** Nâng cấp có kiểm soát theo đúng khuyến nghị advisory sau khi kiểm tra `peerDependencies` trên npm registry; **không** chạy `npm audit fix --force`, **không** nâng cấp bừa các gói không liên quan.

## 1. Bảng xử lý từng lỗ hổng đã báo cáo

| Gói | Phiên bản cũ | Mức độ | Phạm vi | Advisory (GHSA / CWE) | Phiên bản mới đã xác minh | Biện pháp bổ sung | Trạng thái |
|---|---|---|---|---|---|---|---|
| `zod` | `3.25.76` | HIGH | Production (`dependencies`) | `GHSA-mrhx-c7xc-m3w5` (`CWE-770`: memory exhaustion on oversized constrained collections, `<4.6.6`) | `4.6.7` (`^4.6.7`) | Cập nhật `z.record(z.string(), ...)` theo Zod v4; bổ sung giới hạn `MAX_RESPONSE_BYTES = 512 KB` trong `apiClient.ts` và `.max(200)` cho các mảng diagnostic schema; bổ sung test oversized collections (`>100` conversations, `>200` messages). | **RESOLVED (0 vulns)** |
| `vitest` | `3.2.7` | CRITICAL / MODERATE | Development (`devDependencies`) | `GHSA-82fw-gwwq-j7x9` (`CWE-22`), transitive `tinypool` & `@vitest/mocker` | `5.1.2` (`^5.1.2`) | Tương thích trực tiếp với `vite@6.4.6` (`peerDependencies: ^6.4.0 \|\| ^7.0.0 \|\| ^8.0.0`); chỉ dùng cục bộ, không đóng gói vào `frontend/dist/`. | **RESOLVED (0 vulns)** |
| `tinypool` | `1.1.1` | CRITICAL | Transitive `devDependency` | `GHSA-5gmw-xhrv-c9v3`, `GHSA-85c8-ppgw-ccpr` (`CWE-1321`, `CWE-94`, `<2.1.2`) | Được giải quyết bởi `vitest@5.1.2` | Loại bỏ khỏi cây phụ thuộc lỗ hổng. | **RESOLVED (0 vulns)** |
| `@vitest/mocker` | `3.2.7` | MODERATE | Transitive `devDependency` | `GHSA-82fw-gwwq-j7x9`, `GHSA-qxg6-89mg-rqv8` (`CWE-22`, `CWE-94`) | `5.1.2` (qua `vitest@5.1.2`) | Loại bỏ khỏi cây phụ thuộc lỗ hổng. | **RESOLVED (0 vulns)** |

## 2. Kết quả kiểm tra lại bằng `npm audit`

- `npm audit --omit=dev --json` (`docs/frontend/logs/npm_audit_prod.json`): **exit code `0` — 0 vulnerabilities** (0 critical, 0 high, 0 moderate, 0 low).
- `npm audit --json` (`docs/frontend/logs/npm_audit.json`): **exit code `0` — 0 vulnerabilities** (0 critical, 0 high, 0 moderate, 0 low).
- **Rủi ro tồn đọng cần phê duyệt chủ dự án:** Không có.
