# Tình trạng tích hợp AI runtime

## Hiện trạng source

| Thành phần | Mã nguồn | Tình trạng trong request path |
|---|---|---|
| Bundle loader | `VN-traffic-law/src/m9_retrieval/index_loader.py` | Có xác minh hash manifest, READY marker, ordered VID list, embedding dimension/dtype, FAISS shape và alignment; không có M9 bundle được xác minh local. |
| BM25/dense/RRF | `VN-traffic-law/src/m9_retrieval/retrieval.py` | Có trong M9 research path; chưa được gọi bởi `rc00_pilot/state.py`. |
| Candidate profiles | `VN-traffic-law/src/m9_retrieval/retrieval.py` | P2/P4 profiles tồn tại ở research source; không chọn profile production. I10 được đánh dấu experimental và gated. |
| Encoder loader | `load_local_query_encoder` | Local-only, pinned checkpoint members, CPU mặc định; chưa nạp trong lifecycle của ứng dụng. |
| Cross-Encoder | `load_local_r5` / `_VerifiedReranker` | Có local inference adapter, CPU mặc định, truncation 384; không truy cập hoặc nạp R5 checkpoint. |
| Temporal/evidence | `retrieve`, `ResearchB5`, RC00 source gates | Đã có phần trong research/RC00 nhưng chưa có một pipeline tích hợp đã được chấp nhận theo contract production hiện tại. |
| Research response facade | `src/m9_retrieval/research_boundary.py` | Trả summary cố định, `publication_eligible=False`, không citations; không được expose như public legal answer. |

## Contract production yêu cầu

Execution request yêu cầu Cross-Encoder `BAAI/bge-reranker-v2-m3`, revision `953dc6f6f85a1b2dbfca4c34a2796e7dde08d41e`, max sequence length 384 và CPU FP32. Lượt này không kiểm chứng weights hoặc index với contract đó; không truy cập R5, không chọn P2/P4, không rebuild index, không chạy GPU.

Source M9 hiện kiểm tra temporal eligibility trong bước eligibility trước BM25/dense/RRF khi `RAW_QUERY_PARITY` hoặc `strict_temporal` bật. `tests/test_m9_retrieval_contract.py` còn xác nhận reranker chấm fusion pool 120 rồi giới hạn danh sách trả về theo candidate K. Các contract này cần được đối chiếu với trình tự production yêu cầu trước khi nối runtime; không sửa research source/artifact trong lượt này.

## Quyết định an toàn hiện tại

- Giữ `RC00_RETRIEVAL_ENABLED=0` và `RC00_D2_ANSWER_ENABLED=0` trong normal mode.
- Không tạo config M9 giả hoặc thay model để làm demo chạy.
- Không dùng Cross-Encoder score cache như live inference.
- Nếu thiếu model/index/admission, readiness phải fail và response không được có citation/answer pháp lý.

## Blockers để mở tích hợp

1. Private Kaggle asset version, manifest, SHA-256, byte size và compatibility chưa xác minh.
2. M9.5 final acceptance/DECISION-005 pending theo execution request.
3. Candidate-budget, CE tie policy, temporal ordering, source provenance và graph completion chưa có integration acceptance.
4. Không có benchmark live inference/cold start/memory/concurrency trên target runtime.
5. Public-answer gate và production authorization tiếp tục BLOCKED.



## EXEC-002 implementation update

The isolated `VN-traffic-law/src/neurolex_runtime` package now contains the production-oriented candidate-budget/CE/temporal/evidence adapter, an unfiltered M9 BM25+dense+RRF search adapter, artifact provisioning and readiness registry, and a pinned local-only CPU Cross-Encoder lifecycle. Runtime readiness now requires an M9-specific manifest, READY marker, ordered VIDs, and the existing verified index loader. The `/api/v1/local/retrieval` endpoint remains separately gated and has no live callback wired by default. Exact authorized pins and local artifacts remain unavailable: `MODEL_LOADED=false`, `INDEX_LOADED=false`, `REAL_INFERENCE_EXECUTED=false`; M9.5 acceptance and DECISION-005 remain pending.
