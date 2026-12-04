# Báo cáo kiểm thử, lint và build

Ngày kiểm tra: 04/12/2026 (Asia/Saigon). Các kết quả dưới đây tách baseline, post-change và các kiểm tra riêng; pytest suite không có marker đủ để chia đáng tin cậy thành unit/integration.

Test host: Windows/PowerShell, Python 3.13.9. Wheel build và test dùng môi trường Python hiện có; dependency mismatch được ghi ở dưới.

## Baseline trước thay đổi

Lệnh tại `VN-traffic-law`:

```powershell
python -B -m pytest -q -p no:cacheprovider --tb=short
```

Kết quả: **14 failed, 1,444 passed, 1 skipped, 5 xfailed, 0 errors**, 5 warnings, 853.48 giây (14:13.48). Các lỗi:

1. `test_child_publication_at_period_boundaries` — 4 cases
2. `test_lane_sibling_hold_is_limited_to_its_provision[distinct-speed-provision]`
3. `test_child_restraint_temporal_switch_nd238`
4. `test_child_front_seat_temporal_switch`
5. `test_on_date_can_be_supplied_via_facts_event_date_or_explicit_current_hcm_date`
6. `test_boundary_transitions_t_minus_1_t_t_plus_1_across_decrees_and_laws`
7. `test_full_rule_validation_suite_passes`
8. `test_mutation_detection_suite_detects_all_mutations` (`child_initial_effective_date`)
9. `test_full_benchmark_validation_passes` (1,404 benchmark validation errors)
10. `test_source_derived_gold_integrity`
11. `test_current_pilot_freeze_gates_pass`

Các lỗi baseline nằm ở temporal rules, rule/benchmark/gold validation và pilot freeze. Không đổi các test hoặc frozen artifacts để che các lỗi này.

## Sau thay đổi

- Full pytest lệnh trên: **14 failed, 1,444 passed, 1 skipped, 5 xfailed, 0 errors**, 5 warnings, 697.73 giây (11:37.73). Cùng 14 failure names như baseline; không có failure mới từ bản sửa M6.
- Focused regression: `python -B -m unittest COMPETITION_CHAT_LOCAL.test_security -v` — **PASS**, 1 test, 1.713s. TDD trước đó ghi nhận test đỏ khi exception detail còn trong body và log chưa an toàn; sau fix test xanh.
- HTTP/E2E: `python -B COMPETITION_CHAT_LOCAL/smoke.py --repo VN-traffic-law --browser` — **PASS**. Bao gồm retry/replay và same-message-id rejection, event switch/stale state, source unavailable/out of scope/publication boundary, session isolation, backend unavailable/restart, timeout, citation card escaping/unsafe URL rejection, Edge desktop/mobile multi-turn, HTTP 504 và retry giữ nguyên ID/payload.

## Static checks và package build

| Check | Kết quả |
|---|---|
| Ruff trên `COMPETITION_CHAT_LOCAL/app.py` và `test_security.py` | PASS, `All checks passed!` |
| Ruff toàn `VN-traffic-law/src tests scripts` | FAIL: 3 findings có sẵn ngoài patch — E402 ở `scripts/build_and_run_m6_evaluation.py:14`, E402 ở `scripts/run_m6_chatbot_e2e.py:17`, F401 ở `src/m7_the_rag/constrained_reasoner.py:17` |
| `python -B -m pip check` | FAIL: gradio 6.0.1 yêu cầu pydantic <=2.12.4 nhưng môi trường có pydantic 2.13.4 |
| `node --check COMPETITION_CHAT_LOCAL/app.js` | PASS |
| `python -B -m pip wheel . --no-deps --no-build-isolation --wheel-dir (Join-Path $env:TEMP 'neurolex-wheel-20261204')` | PASS: `vn_traffic_law-0.3.0.dev0-py3-none-any.whl`, 514,410 bytes; SHA-256 `a7d7206b11779285e48233b00a7bb942db0d99e752a282d26446bc36cc0461ef` |
| Frontend bundle/container build | Không có build tool/package hoặc Docker config trong source; không chạy |
| CVE dependency audit | NOT RUN; `pip-audit` không được cài, không cài thêm package |

## Phân loại kiểm thử

Toàn bộ pytest số liệu được báo chung vì suite không cấu hình tag phân nhóm. Unit regression mới: 1 pass/0 fail. HTTP/browser E2E smoke: PASS theo các hành vi liệt kê trên. Database/auth, model/index inference, concurrent inference, artifact loading, public-answer và deployment tests: BLOCKED/NOT RUN vì các runtime/tài sản/môi trường tương ứng không tồn tại hoặc chưa được cấp quyền.


## EXEC-002 verification addendum — 2026-12-04

| Check | Result |
|---|---|
| Focused NeuroLex API/runtime/regression suite | **43 passed**, 0 failed, 0 errors, 0 skipped, 0 xfailed, 0 xpassed |
| Ruff 0.15.8 scoped files | **PASS** |
| `pip check` in release and CI venvs | **PASS** |
| `pip-audit` release and CI locks | **PASS**, no known vulnerabilities |
| Node syntax / Compose / workflow YAML | **PASS** |
| HTTP API E2E | **PASS** — login, conversation, blocked chat, history, ownership 404, logout |
| Docker rebuild and Compose session smoke | **PASS** — non-root, loopback host port, live 200, ready 503 as gated |
| Full pytest suite | **NOT RUN** — locked-test and broad collection remain excluded |
| Browser UI interaction / real M9 inference / performance | **NOT RUN** |

Baseline was 1,444 passed, 14 failed, 1 skipped, 5 xfailed, 0 errors. One mutation-detection failure is resolved; 13 failures remain. They involve legal quarantine/provenance expectations and frozen benchmark/gold or pilot hashes, and are release blockers.


## Clean-checkout verification addendum

The scoped Ruff command and the same 43 focused tests were rerun from a temporary `git archive` checkout of nested source commit `0d6dd59af12e34f477c1d007434183468e225ff7`, without relying on untracked workspace source. Result: **Ruff PASS; 43 passed**. At that checkpoint the workflow used an exact nested source ref; the final workflow below checks the candidate branch and verifies the current ledger before executing tests/build. Remote Actions execution remains NOT RUN because no branch was pushed.


## Final CI type-check and container verification — 2026-12-04

| Check | Result |
|---|---|
| Fresh Python 3.13 environment, `pip install --require-hashes -r requirements-ci.lock` | **PASS**, exit 0 |
| `pip check` in fresh CI environment | **PASS**, no broken requirements |
| Mypy 2.4.1 (`src/neurolex_app src/neurolex_runtime`) | **PASS**, 11 source files, no issues |
| Scoped Ruff | **PASS** |
| Focused runtime/API/regression tests from clean archives | **PASS**, 43 passed, 0 failed/errors/skips/xfails/xpasses |
| `python scripts/verify_release_candidate.py` | **PASS**, 59 committed-file hashes/sizes, source commit blobs, both lock hashes, workflow identity, and default-deny gates |
| Release and CI `pip-audit` locks | **PASS**, no known vulnerabilities |
| Workflow YAML, Compose config, and frontend Node syntax | **PASS** |
| Clean archive Docker build | **PASS**, `neurolex:exec002-final-clean`, image ID `sha256:e992c0f6dfaf90e38227747ed4d168b12f6064c21787658456899e2a850927a7` |
| Final image local container HTTP smoke | **PASS** — login 200, create 201, history 1 message, chat 503 `LEGAL_ANSWER_BLOCKED`, logout 204, session after logout 401 |
| Full pytest / hosted GitHub Actions / real M9 inference / performance | **NOT RUN** |

The outer workflow includes Mypy and runs `scripts/verify_release_candidate.py`, which checks candidate file hashes/source commits, lock hashes, workflow identity, and default-deny gates. Backend code commit `e92ca34ce4aa985abbf644ffdacfea2594832858` remains recorded in the manifest. This remains a local candidate; no push or deployment was performed. The original baseline is still 14 failed / 1,444 passed / 1 skipped / 5 xfailed; one mutation-detection failure was resolved, and 13 baseline failures remain release blockers.
