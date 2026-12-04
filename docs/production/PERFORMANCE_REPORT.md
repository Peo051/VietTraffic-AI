# Báo cáo hiệu năng và tài nguyên

Ngày kiểm tra: 04/12/2026 (Asia/Saigon).

Các kiểm tra repository chạy trên workstation Windows/PowerShell với Python 3.13.9. Không ghi CPU/RAM telemetry và không chạy inference; đây không phải hardware profile dùng để sizing production.

## Kết quả đo được

Chưa chạy benchmark inference tích hợp. Không có M9 READY bundle, Cross-Encoder checkpoint không được truy cập/nạp và không có target deployment hardware. Vì vậy cold-start model, load time, embedding, dense search, BM25, RRF, CE, graph/evidence processing, end-to-end inference, p50/p95, peak memory và concurrency đều **NOT RUN**.

Thời gian 14:13.48 của baseline pytest là thời gian test suite, không phải latency ứng dụng. Không suy ra hiệu năng production từ số liệu này hoặc từ Kaggle.

## Cấu hình runtime cần kiểm chứng khi được cấp quyền

Yêu cầu đầu vào pin `BAAI/bge-reranker-v2-m3` revision `953dc6f6f85a1b2dbfca4c34a2796e7dde08d41e`, sequence length 384 và CPU FP32. Chưa có hash/size/checkpoint xác nhận. Không đổi candidate depth, reranking, model hoặc precision để đạt ngưỡng latency.

Trước khi đặt SLO cần chạy trên máy staging được duyệt, warm/cold start riêng, thu đủ mẫu p50/p95, bộ nhớ peak và concurrency; ghi rõ CPU, RAM, storage, phiên bản runtime, tập query và artifact manifest. Chưa có số liệu đủ để đề xuất tài nguyên hoặc SLA.


## EXEC-002 measurement status

The release container built and passed a local health/session smoke, but no approved M9 model, index, or corpus was available. Therefore model load, embedding, retrieval, CE, evidence processing, end-to-end p50/p95, peak memory, and concurrent inference remain **NOT RUN**. The container smoke is not an inference benchmark.
