# Kiến trúc hiện tại và ranh giới runtime

Tài liệu này mô tả mã hiện có trong workspace vào ngày 04/12/2026, không phải kiến trúc mục tiêu trong `ARCHITECTURE.md`.

## Luồng đang chạy

```mermaid
flowchart LR
  B[Browser] -->|HTTP loopback :8780| F[COMPETITION_CHAT_LOCAL<br/>HTML/CSS/JS + Python adapter]
  F -->|POST /rc00/turn<br/>HTTP loopback :8765| H[RC00 PilotHandler]
  H --> S[handle_turn + parse_request]
  S --> D[Dialogue / SessionStore RAM]
  D --> G[Default-deny public boundary]
  G -->|ASK_FOLLOWUP / ABSTAIN<br/>five-null, citations=[]| H
  H --> F
  F --> B
  R[Separate M9 research source<br/>FAISS + encoder + BM25/RRF + CE] -. not wired .-> H
```

### Frontend adapter

- `COMPETITION_CHAT_LOCAL/app.py` phục vụ `index.html`, `app.css`, `app.js` và proxy loopback tới RC00.
- `COMPETITION_CHAT_LOCAL/app.js` gửi `/rc00/turn`; mode M6 gọi `/m6/turn` và được gắn nhãn research.
- Cổng mặc định theo runbook: UI `8780`, RC00 `8765`; server bind `127.0.0.1`.
- Health UI kiểm tra backend trả lời; không kiểm tra model/index M9.

### RC00 backend

- `VN-traffic-law/src/rc00_pilot/server.py` tạo `PilotServer` loopback.
- `contracts.py` xác thực request JSON, UUID/state reference, kích thước body tối đa 16 KiB và message tối đa 4.000 ký tự.
- `state.py` dùng `SessionStore` trong RAM, TTL 30 phút, giới hạn 256 phiên. Retrieval mặc định tắt; config hiện tại yêu cầu `OfflineRetrievalService`.
- `public_boundary.py` chỉ serialize các response đã định kiểu; output default-deny có citation rỗng và năm trường chế tài null.
- `D2_PUBLIC_ANSWER_GATE` bị khóa; không bật `RC00_D2_ANSWER_ENABLED`.

### Nhánh M9 nghiên cứu

`src/m9_retrieval` hiện có loader bundle, encoder local, BM25, dense search, RRF, reranker và research facade. `ResearchB5` nối với M7 B5 trong module nghiên cứu, nhưng không có adapter/constructor gọi nó từ `rc00_pilot` hay frontend. Không có bundle M9 READY được tìm thấy trong các vùng local đã kiểm tra. Vì vậy graph bên phải chỉ là mã nguồn nghiên cứu, không phải request path đang chạy.

## Thành phần chưa có

- CSDL/migrations; user authentication; session ownership qua nhiều người dùng.
- API version `/api/v1`, OpenAPI artifact và admin authorization.
- Model/index readiness probe, deployment provider, TLS, secret injection, CI/CD và rollback của deployment.
- LLM answer generator được cho phép, Knowledge Graph completion production, corpus M9 được admit.

## Các cổng an toàn

- Mặc định `NormalDefaultDeny`; response công khai chỉ hỏi làm rõ hoặc từ chối an toàn.
- L2 controlled prototype là một mode riêng, yêu cầu trusted config, quyết định và revocation checks; không được kích hoạt trong lượt này.
- M9 retrieval và CE chỉ được xem là nghiên cứu cho đến khi artifacts, temporal/candidate contract và release approval được xác minh.



## EXEC-002 implementation update

A separate `neurolex_runtime` package now implements the verified-artifact registry, local CPU model lifecycle, M9 unfiltered RRF search, and the approved candidate-budget → CE → temporal eligibility → evidence/provenance contract. `neurolex_app` hosts the local API and can accept an explicitly injected retrieval callback only through its gated test route. The default application does not wire that callback, load artifacts, or publish legal answers; the earlier public-boundary and gate descriptions remain in force.
