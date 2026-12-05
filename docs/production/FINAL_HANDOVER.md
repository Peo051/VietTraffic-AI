# Bàn giao NEUROLEX-PRODUCTION-EXEC-001

Ngày kiểm tra: 04/12/2026 (Asia/Saigon).

## Trạng thái tổng thể

```text
COMMAND_ID: NEUROLEX-PRODUCTION-EXEC-001
STATUS: PARTIAL
DELIVERY_LEVEL: LEVEL 1 — LOCAL DEFAULT-DENY INTEGRATION SLICE
PRODUCTION_READY: NO
```

Level 1 chỉ mô tả UI/proxy/RC00 chạy local, giữ chế độ hỏi làm rõ/từ chối an toàn. Đây không phải tích hợp M9 hoặc phát hành câu trả lời pháp lý.

## Repository và commits

| Repository | Branch | Base commit | Final commit |
|---|---|---|---|
| Workspace `E:\NCKH\CuocThi2_2026` | `main` | `1cba84fc516b8168a0e4a2dbbf3a875bf242d194` | Không đổi; không commit |
| Nested `VN-traffic-law` | `fix/phase0-5-remediation` | `d06852d4de6fec465df8afca149f5c3a64bb04b4` | Không đổi; không commit |

Outer workspace có 351 mục untracked ban đầu và 353 mục top-level ở trạng thái cuối (hai thư mục `docs/` và `tasks/` mới được thêm); không có tracked diff. Nested repo có 187 mục thay đổi/untracked ở lần kiểm tra trước khi build wheel và 189 mục ở trạng thái cuối; hai mục tăng thêm là `build/` và `vn_traffic_law.egg-info/` do wheel build tạo. `graphify-out/` ở hai project cũng do audit tạo. Trạng thái nested repo lúc bắt đầu không được chụp riêng, nên các mục khác được giữ nguyên và không quy kết cho lượt này. Không stage, reset, clean, push hoặc deploy.

## Hệ thống và safety

| Hạng mục | Trạng thái |
|---|---|
| Backend | Python RC00 loopback pilot; HTTP smoke PASS; contract default-deny |
| Frontend | HTML/CSS/JS + Python adapter; Edge desktop/mobile smoke PASS |
| Database | MISSING; session store chỉ RAM |
| AI runtime | M9 source-only, chưa nối vào RC00 hoặc UI |
| Model artifact | NOT VERIFIED; không truy cập R5/checkpoint |
| Index artifact | Không tìm thấy M9 READY bundle; M7 local không thay thế M9 |
| Knowledge graph | Không có graph completion production trong request path |
| Temporal safety | Boundary fail-closed; pytest có các temporal/rule failures, xem `TEST_REPORT.md` |
| Citation provenance | Default path giữ `citations=[]`; chưa có public legal answer |
| Authentication | MISSING |
| Authorization | `D2_PUBLIC_ANSWER_GATE=BLOCKED`; `RC00_D2_ANSWER_ENABLED=0`; L2 activation không được phép |
| Security | PARTIAL; M6 exception detail đã được che và có test; dependency/auth/deployment blockers còn mở |

## Kiểm thử, build và vận hành

```text
BASELINE_PYTEST: 14 failed, 1,444 passed, 1 skipped, 5 xfailed, 0 errors
POST_CHANGE_PYTEST: 14 failed, 1,444 passed, 1 skipped, 5 xfailed, 0 errors; 5 warnings; 697.73s; cùng 14 failure names như baseline
FOCUSED_SECURITY_TEST: PASS — 1 test
LOCAL_HTTP_AND_BROWSER_E2E: PASS
CHANGED_FILE_RUFF: PASS
WHOLE_PROJECT_RUFF: FAIL — 3 findings ở M6/M7 files ngoài patch
PIP_CHECK: FAIL — gradio/pydantic version mismatch
BACKEND_WHEEL_BUILD: PASS — 514,410 bytes; SHA-256 trong TEST_REPORT.md
FRONTEND_BUILD: Không có build tool; `node --check` PASS
CONTAINER_BUILD: NOT RUN — không có Docker config
DEPENDENCY_CVE_AUDIT: NOT RUN — pip-audit không có sẵn
RUNTIME_COLD_START / P50 / P95 / PEAK_MEMORY / CONCURRENCY: NOT RUN
```

`TEST_REPORT.md` ghi đầy đủ lệnh, output, failure names và giới hạn phân nhóm. Không có inference runtime để đo hiệu năng.

## Deployment

```text
DEPLOYMENT_PROVIDER: NONE
DEPLOYMENT_ENVIRONMENT: NONE — local loopback verification only
DEPLOYMENT_URL: NONE
RELEASE_AUTHORIZATION_STATUS: NOT PROVIDED
HEALTH_CHECK_STATUS: Local HTTP/browser smoke PASS
READINESS_CHECK_STATUS: AI model/index readiness BLOCKED / chưa có endpoint readiness
ROLLBACK_STATUS: NOT RUN — chưa có deployment
```

## Trường bàn giao theo yêu cầu

```text
REPOSITORY: E:\NCKH\CuocThi2_2026 (workspace) + VN-traffic-law (nested repo)
BRANCH: main / fix/phase0-5-remediation
BASE_COMMIT: 1cba84fc516b8168a0e4a2dbbf3a875bf242d194 / d06852d4de6fec465df8afca149f5c3a64bb04b4
FINAL_COMMIT: unchanged; no commit
BACKEND_STATUS: PARTIAL — local loopback smoke PASS; production readiness BLOCKED
FRONTEND_STATUS: PARTIAL — local browser smoke PASS; no production bundle/build system
DATABASE_STATUS: MISSING
AI_RUNTIME_STATUS: M9 research code only; not integrated or loaded
MODEL_ARTIFACT_STATUS: NOT VERIFIED; R5 not accessed
INDEX_ARTIFACT_STATUS: no local M9 READY bundle
KNOWLEDGE_GRAPH_STATUS: no production graph-completion path
TEMPORAL_SAFETY_STATUS: default-deny gates intact; temporal/rule tests fail in full suite
CITATION_PROVENANCE_STATUS: safe empty-citation default; no public legal answer
AUTHENTICATION_STATUS: MISSING
AUTHORIZATION_STATUS: public/D2 BLOCKED; D2 and retrieval disabled; no L2 activation
SECURITY_STATUS: PARTIAL; M6 error redaction fixed; full dependency/security release checks incomplete
UNIT_TEST_PASS: không có phân loại riêng; pytest aggregate 1,444 passed (baseline và post-change)
UNIT_TEST_FAIL: không có phân loại riêng; pytest aggregate 14 failed (cùng baseline và post-change)
INTEGRATION_TEST_PASS: local HTTP contract smoke PASS; no case counter in runner output
INTEGRATION_TEST_FAIL: no separate category count; report aggregate pytest result
E2E_TEST_PASS: Edge desktop/mobile browser smoke PASS
E2E_TEST_FAIL: 0 reported by smoke runner
UNEXPECTED_ERROR_COUNT: 0 pytest ERROR; 0 failure mới so với baseline
BACKEND_BUILD_STATUS: PASS — Python wheel built locally
FRONTEND_BUILD_STATUS: no bundle command; JavaScript syntax check PASS
CONTAINER_BUILD_STATUS: NOT RUN — no Docker config
RUNTIME_COLD_START: NOT RUN
RUNTIME_P50_LATENCY: NOT RUN
RUNTIME_P95_LATENCY: NOT RUN
PEAK_MEMORY: NOT RUN
CONCURRENCY_STATUS: inference concurrency NOT RUN
DEPLOYMENT_PROVIDER: NONE
DEPLOYMENT_ENVIRONMENT: local loopback verification only
DEPLOYMENT_URL: NONE
HEALTH_CHECK_STATUS: local smoke PASS; model/index readiness BLOCKED
READINESS_CHECK_STATUS: BLOCKED — no model/index readiness endpoint
ROLLBACK_STATUS: NOT RUN
CHANGED_FILES: COMPETITION_CHAT_LOCAL/app.py
NEW_FILES: COMPETITION_CHAT_LOCAL/test_security.py; tasks/plan.md; tasks/todo.md; 12 docs/production files
REMOVED_FILES: none
REMAINING_BLOCKERS: 14 existing pytest failures; M9 assets/DECISION-005; lint/dependency findings; auth/database/CI/deployment/authorization; release manifest pin mismatch
RESEARCH_DEPENDENCIES: private Kaggle bundle/model sources; M9.5 acceptance and DECISION-005; approved corpus/index and legal safety decisions
```

The pytest fields above report the exact aggregate; no category count is inferred from untagged tests.

## Files trong lượt này

- **Code changed:** `COMPETITION_CHAT_LOCAL/app.py` — M6 exception response/log redaction.
- **Release pin:** manifest cũ ghi `app.py` SHA-256 `308071915636ffeae721190267c3e2ca2f5427f046e35c8de0959e2ebaded2bb`; working copy giờ là `0be4665d1c4117cfcf6e1060936f3e422fc00b0d00e756e8f4c6768d7294b171`. Manifest được giữ nguyên; bản sửa chưa thuộc artifact release đã chấp thuận.
- **New regression test:** `COMPETITION_CHAT_LOCAL/test_security.py`.
- **New planning files:** `tasks/plan.md`, `tasks/todo.md`.
- **Production documents:** đủ 12 file dưới `docs/production/` khi tài liệu handover này được tạo.
- **Removed files:** none. Build metadata (`VN-traffic-law/build`, `VN-traffic-law/vn_traffic_law.egg-info`) và Graphify code maps (`COMPETITION_CHAT_LOCAL/graphify-out`, `VN-traffic-law/graphify-out`) được tạo trong audit và còn trong workspace; đây là output untracked. Recursive cleanup bị tool policy chặn, nên giữ nguyên để tránh xóa nhầm dữ liệu.

## Blockers trước restricted staging/public release

1. Full pytest vẫn có 14 failures hiện diện cả trước và sau bản sửa; các lỗi tập trung ở temporal/rule/benchmark/gold/pilot freeze.
2. M9 READY bundle, model/index manifest/hash/size/compatibility và asset authorization chưa có; private Kaggle sources không được truy cập.
3. M9.5 / DECISION-005, candidate-budget/CE/tie/temporal ordering và graph/evidence integration acceptance còn mở.
4. Không có authentication, multi-user authorization, persistence, rate limit hoặc deployment security boundary.
5. `pip check` mismatch; full Ruff có 3 findings; dependency CVE audit chưa chạy.
6. Không có CI/CD, provider, restricted staging, TLS/secrets/monitoring/rollback target hoặc production release authorization.
7. Working `app.py` hash không khớp release manifest pin; cần review và tạo release identity mới theo quy trình được duyệt.
8. Giữ `D2_PUBLIC_ANSWER_GATE=BLOCKED`, retrieval off và `RC00_D2_ANSWER_ENABLED=0`; không bật L2.

**Khuyến nghị phát hành:** chỉ dùng local default-deny demo trong phạm vi loopback. Không quảng bá đây là production-ready hoặc public-answer capable.


## EXEC-002 handover addendum — 2026-12-04

Status: **PARTIAL local release candidate; not production ready**. Nested source commit: `86dacda` on `codex/neurolex-exec-002`; previous nested base `d06852d4de6fec465df8afca149f5c3a64bb04b4` is preserved. The candidate adds the gated API/auth/persistence path, M9 provisioning/runtime contracts, lockfiles, focused CI, Compose packaging, and a regression-detection fix. Focused verification: 43 passed; HTTP E2E and container login/history smoke passed; the full suite was not run. The original baseline had 14 failures; mutation-detection is resolved, while 13 failures tied to unresolved quarantine/provenance/frozen-data consistency remain release blockers.

No exact authorized M9 bundle was available, so no model/index was loaded and no inference ran. D2/public ANSWER and normal retrieval remain blocked; M9.5 and production authorization are pending. Browser UI interaction and performance measurements were not run. No push, cloud deployment, R5 access, locked-test access, GPU use, retraining, index rebuild, or production model selection occurred.


## Reproducible source snapshot

A clean archive of nested source commit `0d6dd59af12e34f477c1d007434183468e225ff7` passed the scoped Ruff command and 43 focused tests. At that checkpoint the outer workflow checked out an exact backend commit. The final workflow now checks the candidate branch and runs a hash/source-commit verifier before tests/build. The runtime dependencies `src/m7_the_rag/{corpus.py,sparse_bm25.py}` and `src/m9_retrieval/{bundle_contract.py,retrieval.py}` were committed unchanged because the M9 adapter and its synthetic contract tests depend on them. Remote GitHub Actions execution still requires both candidate branches to be available remotely; no push was made.


## Final local-candidate handover — 2026-12-04

**COMMAND_ID:** `NEUROLEX-PRODUCTION-EXEC-002`
**STATUS:** `PARTIAL` — verified local, default-deny candidate; **PRODUCTION_READY: NO**.
**Implementation branch:** `codex/neurolex-exec-002` in both repositories. Outer base: `1cba84fc516b8168a0e4a2dbbf3a875bf242d194`; nested base: `d06852d4de6fec465df8afca149f5c3a64bb04b4`. Runtime code source is recorded at nested commit `e92ca34ce4aa985abbf644ffdacfea2594832858`; the final workflow checks the candidate branch and verifies the manifest's source hashes before use.

**Implemented:** hash-pinned local artifact provisioning and gated M9 adapter; API v1 with scrypt authentication, revocable/expiring sessions, SQLite conversations and owner isolation; connected existing frontend for login/history/loading/retry; bounded rate/storage/retention controls; loopback Docker/Compose package; scoped CI with Mypy, Ruff, pytest, pip-audit, JavaScript, Compose, and container build. Candidate file hashes and byte sizes are recorded in `VN-traffic-law/RELEASE_CANDIDATE_EXEC-002.json`.

**Verification:** fresh hash-required CI environment install and `pip check` passed; Mypy passed on 11 files; scoped Ruff passed; 43 focused tests passed from clean source archives; release and CI dependency audits found no known vulnerabilities. The clean archive Docker image built and started locally; HTTP smoke verified login, conversation/history, blocked chat, logout, and session revocation. Full pytest, hosted CI, browser UI interaction, real M9 inference, and performance measurements were not run.

The candidate verifier passed against **59** committed-file records and **9** source commits, including file byte sizes, SHA-256 values, lock hashes, workflow identity, the default-deny gate, and the preserved parent manifest.

**Baseline:** 1,444 passed, 14 failed, 1 skipped, 5 xfailed, 0 errors. Mutation detection is resolved; 13 failures involving quarantine/provenance/frozen benchmark or pilot consistency remain release-critical. No expected legal outcomes or frozen datasets were edited to clear them.

**M9 state:** no authorized exact M9 dataset pins or READY bundle were available; no model/index loaded and no inference ran. The release image lacks the FAISS index loader/runtime dependency and the local API does not wire a live M9 search callback. M9.5, DECISION-005, and citation-host allowlisting remain pending.

**Gates and delivery:** `D2_PUBLIC_ANSWER_GATE=BLOCKED`; `RC00_D2_ANSWER_ENABLED=0`; normal retrieval remains disabled; public/production authorization is absent. `R5_ACCESSED=false`, `LOCKED_TEST_ACCESSED=false`, `GPU_USED=false`, `MODEL_RETRAINED=false`, `INDEX_REBUILT=false`, `PRODUCTION_MODEL_SELECTED=false`. Local URL when started with Compose: `http://127.0.0.1:8780`; restricted deployment URL: `NONE`. Runtime P50/P95 and peak memory: `NOT RUN`. Parent release and rollback materials remain preserved. No remote push, hosted CI execution, or deployment occurred.


## EXEC-002 final handover reconciliation — 2026-12-04

| Field | Final value |
|---|---|
| Command / status | NEUROLEX-PRODUCTION-EXEC-002 / **PARTIAL** |
| Branches | codex/neurolex-exec-002 in outer and nested repositories |
| Base commits | Outer 1cba84fc516b8168a0e4a2dbbf3a875bf242d194; nested d06852d4de6fec465df8afca149f5c3a64bb04b4 |
| Task-owned file delta | 58 added, 2 modified from the bases; 59 committed source-file hash/size records plus the candidate manifest itself |
| Release candidate | NOT_APPROVED, PARTIAL_LOCAL_ONLY; 59 records and 11 source commits after this handover update; parent release identity preserved |
| Candidate validation | PASS in the current workspace and clean Git checkout; parent manifest verified in workspace |
| Baseline tests | 1,444 passed, 14 failed, 1 skipped, 5 xfailed, 0 errors; one mutation-detection failure resolved; 13 remain release blockers |
| Focused final tests | 43 passed; 0 failed, errors, skips, xfails or xpasses |
| Dependency checks | Hash-required fresh install, pip check, Mypy and scoped Ruff PASS; release and CI lock audits report no known vulnerabilities |
| API/auth/persistence | API v1, scrypt login, revocable/expiring sessions, SQLite conversations, ownership checks and rate limits implemented |
| Frontend | Existing frontend connected to API; login, history, loading/retry and blocked model state integrated |
| M9 provisioning/adapter | Pinned local archive verifier and exact-version Kaggle CLI downloader are implemented; no approved dataset pins or credentials/CLI were available for a real download |
| Model / index / inference | Not loaded / not loaded / not executed; no live API search callback; synthetic adapter contract tests only |
| Container | Clean checkout image neurolex:exec002-final-clean, ID sha256:e992c0f6dfaf90e38227747ed4d168b12f6064c21787658456899e2a850927a7; startup HTTP smoke PASS; loopback, UID/GID 10001, readiness 503 without M9 |
| Application URL | http://127.0.0.1:8780 when Compose is started; not running at handover |
| Runtime performance | P50, P95, peak memory and concurrency NOT MEASURED |
| Hosted CI / deployment | Hosted GitHub Actions NOT RUN; no deployment, push or promotion |
| Public answer / production | BLOCKED / NOT PRODUCTION READY; RC00_D2_ANSWER_ENABLED=0 |
| R5 / locked tests / GPU / retraining / index rebuild / production model | All false / not accessed / not used |

The committed candidate intentionally excludes the pre-existing uncommitted research diff in VN-traffic-law/src/rules/validator.py; that workspace change was preserved. The final Docker image was smoke-tested and its temporary container and volume were cleaned. Docker Desktop was unavailable during the last status query, so the image could not be re-inspected at that moment. The exact image ID above was recorded from the successful clean build and verified HTTP smoke.

The outer Quality workflow passed equivalent local checks, including workflow YAML, Compose config, Node syntax, Mypy, Ruff, focused pytest and container build. Hosted Actions still require an authorized remote push. No legal outcome, locked test, protected artifact, or frozen hash was changed.
