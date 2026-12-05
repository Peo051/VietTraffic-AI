# Checklist NEUROLEX-PRODUCTION-EXEC-001

## Đã xác minh
- [x] Baseline full pytest: 14 failed, 1,444 passed, 1 skipped, 5 xfailed, 0 errors.
- [x] Baseline HTTP smoke PASS; post-change HTTP + Edge desktop/mobile smoke PASS.
- [x] Test bảo mật `/m6/turn` theo TDD: red trước fix, 1 test PASS sau fix.
- [x] M9 chưa được nối RC00; không có local READY bundle; D2/retrieval gates vẫn khóa.
- [x] Ruff hai tệp patch PASS; Node JS syntax PASS; wheel backend PASS.
- [x] Đủ 12/12 production docs; handover ghi số cuối post-change pytest.

## Hoàn tất trong lượt này
- [x] Hoàn tất full post-change pytest: 14 failed, 1,444 passed, 1 skipped, 5 xfailed, 0 errors; cùng baseline.
- [x] Cập nhật `TEST_REPORT.md` và handover bằng số cuối.
- [x] Xác nhận gate manifest/environment; D2/retrieval false, public/production release BLOCKED.
- [x] Ghi nhận output untracked do lượt này tạo (`graphify-out`, `build`, `egg-info`); recursive cleanup bị tool policy chặn nên giữ nguyên.

## Đã chốt
- [x] Viết `FINAL_HANDOVER.md` với release level và blockers đã xác minh.
- [x] Rà lại 12 tài liệu, checklist, status outer/nested repo; không stage/commit/deploy.

## Trạng thái Git ban đầu
- [x] Outer workspace: branch `main`, HEAD `1cba84fc516b8168a0e4a2dbbf3a875bf242d194`; 351 mục untracked, không có tracked diff lúc bắt đầu.
- [x] Nested `VN-traffic-law`: branch `fix/phase0-5-remediation`, HEAD `d06852d4de6fec465df8afca149f5c3a64bb04b4`; có thay đổi riêng, không reset/clean.
- [x] Release manifest giữ `D2_PUBLIC_ANSWER_GATE=BLOCKED`, `RC00_D2_ANSWER_ENABLED=false`; không bật runtime gate.


# Checklist NEUROLEX-PRODUCTION-EXEC-002

## Đã triển khai và kiểm chứng
- [x] Provisioning contract, M9 runtime adapter, model lifecycle và M9-specific readiness; mặc định fail-closed khi thiếu exact pins/artifacts.
- [x] API v1, authentication/session, SQLite ownership isolation, frontend integration và bounded storage/rate/retention.
- [x] Release/CI hash locks, scoped Ruff, workflow và Docker/Compose local candidate.
- [x] Mutation-detection baseline failure được sửa mà không đổi legal outcomes; giữ nguyên 13 lỗi còn lại.
- [x] 43 focused tests, HTTP E2E, dependency checks/audit, Compose container/login smoke đều PASS.

## Còn chặn
- [ ] Chưa có exact authorized Kaggle/M9 pins hoặc verified bundle; model/index/inference chưa chạy.
- [ ] M9.5/DECISION-005, legal provenance/quarantine review, production authorization và public ANSWER approval còn thiếu.
- [ ] 13 baseline failures, full-suite run, browser UI interaction và performance measurements còn mở.
- [ ] Không push hoặc deploy; candidate chỉ local và chưa được phê duyệt.


- [x] Clean-checkout audit found missing M7/M9 test imports; required source modules were included unchanged and clean archive Ruff + 43 focused tests now pass.
- [ ] Hosted CI remains NOT RUN until both nested and outer candidate commits are available remotely; no push is authorized in this execution.

## EXEC-002 final verification — 2026-12-04
- [x] Mypy 2.4.1 is pinned in the CI lock and workflow; clean archive type check passes on 11 app/runtime files.
- [x] Fresh hash-required CI environment install, pip check, scoped Ruff, both lock audits, Node, Compose, and workflow YAML checks pass.
- [x] Clean outer/backend archive selection passes all 43 focused tests; clean Docker image builds and local non-root container HTTP smoke passes.
- [x] CI release-artifact verifier passes for 59 committed file records, source commits, locks, workflow identity, and blocked public-answer gates.
- [ ] 13 original baseline failures, authorized M9 bundle/real inference, M9.5/DECISION-005, citation host allowlisting, runtime measurement, hosted CI, and release authorization remain blocked or not run.
