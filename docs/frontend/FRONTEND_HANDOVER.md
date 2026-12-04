# NeuroLex React Frontend Handover (EXEC-003)

- **Ngày:** 2026-12-05
- **Branch:** `antigravity/neurolex-react-exec003`
- **Baseline:** `4cf746c78ad4b964d99155107ffb45ffd53d2136`
- **Rollback baseline được bảo toàn:** `COMPETITION_CHAT_LOCAL/` (không chỉnh sửa)
- **API Contract mục tiêu:** Codex API v1.0.0 (`OPENAPI.yaml`, `ERROR_CODES.md`, `API_CONTRACT.md`)

## 1. Kiến trúc & Công nghệ

- **Framework:** React `19.3.1` + TypeScript `5.9.3` (`strict: true`, `noUnusedLocals`, `noUnusedParameters`, `noUncheckedIndexedAccess`)
- **Build tool:** Vite `6.4.6`
- **State Management:** Zustand `5.1.0` (client UI, auth epoch, runtime status, per-conversation draft/error state) + TanStack Query `5.108.4` (server cache gắn khóa danh tính `username` + `authEpoch`)
- **Runtime Validation:** Zod `3.25.76` (`.strict()` cho toàn bộ payload API v1.0.0)
- **Icons & Safe Markdown:** `lucide-react`, `react-markdown` (không dùng `rehype-raw`, không dùng `dangerouslySetInnerHTML`)

## 2. Đề xuất tích hợp với Codex Backend (Zero Backend Change)

`frontend/vite.config.ts` cấu hình build xác định (deterministic) chỉ xuất **3 tệp tĩnh chuẩn** khớp 100% với `_ASSETS` whitelist và CSP nghiêm ngặt hiện hành của `VN-traffic-law/src/neurolex_app/server.py`:

| Tệp trong `frontend/dist/` | Route Backend | Dung lượng |
|---|---|---|
| `dist/index.html` | `/`, `/index.html` | 457 bytes |
| `dist/app.css` | `/app.css` | 22,685 bytes |
| `dist/app.js` | `/app.js` | 371,659 bytes |
| `dist/.vite/manifest.json` | *(build metadata, không cần serve)* | 181 bytes |

### Cách phục vụ production build qua `server.py`
Chỉ cần trỏ biến môi trường `NEUROLEX_FRONTEND_DIR` tới `frontend/dist` (hoặc truyền `frontend_dir=Path("frontend/dist")` vào `ApiApplication`). Đã xác minh trực tiếp qua bộ E2E Playwright (`tests/test_neurolex_react_e2e.py`) chạy trên `ApiApplication` thật với CSP `script-src 'self'; style-src 'self'`.

## 3. Hướng dẫn phát triển & Kiểm thử

```powershell
cd frontend
npm ci
npm run typecheck
npm run lint
npm run test
npm run build
```

Dev server same-origin proxy (mặc định proxy `/api` và `/health` tới `http://127.0.0.1:8780`, có thể đổi bằng `VITE_DEV_PROXY_TARGET`):

```powershell
npm run dev
```

Chạy kiểm thử E2E thật kèm chụp 11 ảnh minh chứng:

```powershell
python tests/test_neurolex_react_e2e.py
```

## 4. Ràng buộc bảo mật & Lưu trữ phía Client

- Chỉ lưu duy nhất khóa `localStorage["neurolex_theme"]` (`light` | `dark`).
- Không lưu mật khẩu, session token, hay nội dung hội thoại nhạy cảm trong `localStorage`/`sessionStorage`.
- Không có bất kỳ đường dẫn `?fixture=1` hay nút diagnostic `/api/v1/local/retrieval` nào trong bản build production.
