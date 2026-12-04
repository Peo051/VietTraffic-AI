# NeuroLex React Frontend Handover (EXEC-004 Final)

- **Ngày:** 2026-12-05
- **Branch:** `antigravity/neurolex-react-exec004`
- **Baseline React commit:** `c931a9c998a5aa5e1341367013766241ab177d4c`
- **Rollback baseline được bảo toàn:** `COMPETITION_CHAT_LOCAL/` (không chỉnh sửa)
- **Môi trường build đã xác minh:** Node `v24.14.0`, npm `11.9.0`, `package-lock.json` SHA-256 `a799831006b46a42f35a05aa670e722e079f47b9d1eec427e7de135ad5aa9c25`

## 1. Tài sản Production Build (`frontend/dist/`) — Zero Backend Change

`frontend/vite.config.ts` xuất 3 tệp tĩnh phục vụ ứng dụng khớp 100% với `_ASSETS` whitelist và CSP nghiêm ngặt (`script-src 'self'; style-src 'self'`) của `VN-traffic-law/src/neurolex_app/server.py`:

| Tệp | Vai trò | Uncompressed | Gzip | Brotli | SHA-256 |
|---|---|---:|---:|---:|---|
| `dist/index.html` | Served asset (`/`, `/index.html`) | 457 B | 317 B | 197 B | `3b6219ccc4286cfb76909470e7665441db65633e16621803e52cf99d551f4a88` |
| `dist/app.css` | Served asset (`/app.css`) | 23,533 B | 5,023 B | 4,382 B | `a8f8f9705113b870999afeaa665813cfb947c1ed711d8ff59d7cb7acde5365a9` |
| `dist/app.js` | Served asset (`/app.js`) | 373,290 B | 109,625 B | 95,137 B | `516f7ce352891ac1382c55fa210de740e23a8f38eaf6dc76b96ec16bffcae7be` |
| `dist/.vite/manifest.json` | Build metadata *(không phục vụ)* | 181 B | 117 B | 105 B | `d097840f3b8e3312861386b5c3618b124235c9cf032dc4fe6a8a7f75a394d01a` |

### Kiểm tra tính sạch của bundle production
- `no_fixture_query_param`: `true` (không có `?fixture=` hay synthetic auth)
- `no_local_retrieval_route`: `true` (không có `/api/v1/local/retrieval`)
- `no_inline_script_in_index` & `no_inline_style_in_index`: `true` (tương thích CSP nghiêm ngặt không cần nới lỏng Backend)

## 2. Xác minh Dependency, Audit & Giấy phép

- **Reproducible install:** `npm ci` exit code `0` trên Node `v24.14.0` / npm `11.9.0`.
- **`npm audit --json` (exit code `1`, không chạy `--force`):**
  - Tổng: 4 cảnh báo (1 moderate, 1 high, 2 critical):
    - `vitest` (critical, `devDependency` chỉ dùng khi test), `tinypool` (critical, transitive của `vitest`), `@vitest/mocker` (moderate, transitive của `vitest`).
    - `zod` (`3.25.76`, high, direct dependency — ghi nhận minh bạch để chủ dự án quyết định nâng cấp có kiểm soát trong chu kỳ tới, không tự động nâng major breaking version).
- **License inventory (397 gói trong `package-lock.json`):** `MIT` (347), `Apache-2.0` (18), `ISC` (16), `BSD-2-Clause` (8), `BSD-3-Clause` (3), `BlueOak-1.0.0` (2), `MIT-0` (1), `Python-2.0` (1), `CC-BY-4.0` (1). Toàn bộ là giấy phép nguồn mở permissive tương thích thương mại/nghiên cứu.

## 3. Tích hợp với Codex Backend

Trỏ `NEUROLEX_FRONTEND_DIR` tới `frontend/dist` (hoặc truyền `frontend_dir=Path("frontend/dist")` vào `ApiApplication`). Đã kiểm chứng trực tiếp bằng `tests/test_neurolex_react_e2e.py` trên `ApiApplication` thật.
