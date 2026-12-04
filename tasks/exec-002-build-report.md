# Báo cáo EXEC-002: Dependency, lint, Docker và CI

## Phạm vi

Hoàn tất nhánh dependency, packaging, Docker và CI. Không sửa `pyproject.toml`, API, frontend, gói M9, dữ liệu đóng băng hay nội dung kiểm thử ngoài ba tệp Ruff được chỉ định. Không commit và không triển khai.

## Thay đổi

- Thêm `VN-traffic-law/requirements-release.in` và `requirements-release.lock` với phiên bản trực tiếp được pin, khóa băm cho toàn bộ dependency và `pip==26.3`. Tạo `requirements-ci.in` / `requirements-ci.lock` để khóa thêm pytest, Ruff 0.15.8, pip-audit và công cụ build.
- Tạo `VN-traffic-law/.venv-release` riêng, bị `.gitignore` bỏ qua. Không dùng hoặc thay đổi Python toàn cục hay môi trường nghiên cứu.
- Chỉ sửa ba lỗi Ruff trong `scripts/build_and_run_m6_evaluation.py`, `scripts/run_m6_chatbot_e2e.py` và `src/m7_the_rag/constrained_reasoner.py`.
- Thêm `.dockerignore` dạng allowlist. Build context chỉ chứa hai gói runtime, ba tệp frontend tĩnh và lockfile; không đưa dữ liệu, weights, bộ kiểm thử hoặc secrets vào image.
- Thêm `Dockerfile` Python 3.13 chạy UID/GID `10001:10001`, healthcheck `/health/live`, cùng `compose.yaml` với cổng host chỉ bind `127.0.0.1`, giới hạn CPU/RAM/PID, root filesystem read-only, database volume persistent và mount `/models` read-only.
- Thêm `.env.example` chỉ có cấu hình không bí mật và [docs/production/LOCAL_SECRETS.md](../docs/production/LOCAL_SECRETS.md) hướng dẫn lưu cấu hình/artifact riêng.
- Thêm `.github/workflows/quality.yml`: cài dependency có hash, `pip check`, Ruff, test runtime giới hạn, audit release/CI dependencies, build wheel, `node --check`, kiểm tra Compose và build image. Workflow không có bước deploy.
- Test và Ruff trong CI chỉ dùng `tests/test_neurolex_app.py`, `tests/test_neurolex_runtime_*.py` cùng các tệp source task-owned. Không chạy collection toàn bộ. Các module bị loại khỏi collection gồm `tests/test_m7_the_rag.py`, `tests/test_m8_gpu_readiness_v2.py`, `tests/test_m8_phase_a.py`, `tests/test_m8_v2_1_correction.py` và `tests/test_r01_cli.py`.

## Dependency install, `pip check` và audit

- Cài `requirements-release.lock` bằng `.venv-release` với `--require-hashes`: **PASS**.
- `.venv-release` `python -m pip check`: **PASS**, `No broken requirements found.`
- Audit package đã cài trong `.venv-release`: **PASS**, `No known vulnerabilities found`.
- Audit `requirements-release.lock` và `requirements-ci.lock`: **PASS**, cả hai không có lỗ hổng đã biết.
- Audit ban đầu phát hiện pip bootstrap `25.2` có advisory bảo mật. Đã thêm pin `pip==26.3` vào lock, cập nhật riêng venv và chạy lại pip check/audit thành công.

## Ruff, test, wheel và frontend

- Ruff 0.15.8 trên ba tệp lỗi được nêu cùng source runtime và test runtime được phép: **PASS**, `All checks passed!`.
- `python -m pytest tests/test_neurolex_app.py tests/test_neurolex_runtime_*.py`: **PASS**, lần kiểm tra tổng hợp cuối có 35 tests passed. Không chạy full pytest và không truy cập test/query bị khóa.
- Build wheel trong bản staging tạm thời, không ghi đè `vn_traffic_law.egg-info` hoặc thay đổi khác của workspace: **PASS**, tạo `vn_traffic_law-0.3.0.dev0-py3-none-any.whl`.
- `node --check COMPETITION_CHAT_LOCAL/app.js`: **PASS**.

## Docker và Compose

- `docker compose -f compose.yaml config --quiet`: **PASS**.
- `docker build --file Dockerfile --tag neurolex:local .`: **PASS**. Build context đo được 312.03 kB; base image `python:3.13-slim`, dependency cài từ lock hash.
- Compose smoke test dùng project riêng và cổng tạm: `docker compose port neurolex 8765` trả `127.0.0.1:18765`; `/health/live` trả **200**, `/health/ready` trả **503** như dự kiến khi chưa có artifact đã xác minh/phê duyệt. Container chạy UID/GID `10001:10001`, trạng thái health `healthy`; `/data` là volume đọc/ghi và `/models` là bind mount chỉ đọc.
- Đã dừng container và dọn network/volume chỉ do smoke test này tạo. Image `neurolex:local` còn trong Docker cục bộ.
- Cú pháp `.github/workflows/quality.yml`: **PASS**, parse bằng PyYAML. Actionlint không có sẵn nên chưa chạy kiểm tra schema GitHub chuyên biệt.

## Giới hạn còn lại

Readiness vẫn trả 503 cho tới khi có artifact M9 được xác minh và public-answer approval. Đây là gate hiện tại của runtime, không phải lỗi khởi động. Không chạy full suite do yêu cầu loại trừ locked-test; không chạy Kaggle CLI, không dùng credentials, không deploy và không commit.

## Follow-up CI NumPy và audit M9 CPU lock

- Thêm `numpy==2.5.5` vào `requirements-ci.in` chỉ; tạo lại `requirements-ci.lock` bằng pip-tools với hash đầy đủ. `requirements-release.lock` và `src/m9_retrieval/requirements-cpu.lock` không bị sửa.
- Cài lại lock CI có `--require-hashes` trong venv tạm Python 3.13; `pip check`: **PASS**, `pip-audit -r requirements-ci.lock`: **PASS**.
- Xác minh wheel Linux bằng stanza NumPy đã trích từ lock và `pip download --require-hashes --platform manylinux_2_28_x86_64 --python-version 3.13 --implementation cp --abi cp313 --only-binary=:all: --no-deps`: tải thành công `numpy-2.5.5-cp313-cp313-manylinux_2_27_x86_64.manylinux_2_28_x86_64.whl`. Hash của wheel có trong lock và phù hợp runner Ubuntu/Python 3.13.
- Workflow cài `requirements-ci.lock` trước bước `tests/test_neurolex_runtime_*.py`; glob đó bao gồm `test_neurolex_runtime_m9_search.py`. Venv test có NumPy 2.5.5; Torch và FAISS không được cài, và import path/test không yêu cầu chúng.
- Audit read-only `pip-audit -r src/m9_retrieval/requirements-cpu.lock`: **exit 0**, không phát hiện lỗ hổng đã biết cho package được đối chiếu. Scanner ghi rõ Torch 2.9.1+cpu bị bỏ qua vì không có distribution PyPI tương ứng, nên Torch chưa được audit bởi pip-audit.


## Final integration and hardening update

The API/front-end integration and persistence/authentication streams also landed in this execution. Hardening added stable account-wide login throttling, account/conversation storage caps, per-account conversation-creation limits, hourly retention sweeps, fail-closed non-loopback binding, and confirmed logout behavior. Compose uses an explicit loopback-publication marker and HTTP-compatible cookie setting because the local endpoint is plain HTTP.

Final verification in the hash-locked CI venv: **43 focused tests passed**, Ruff passed, release and CI `pip check` passed, and both lock audits passed. HTTP E2E passed. A fresh Docker rebuild and Compose login/conversation smoke passed with host binding `127.0.0.1`, UID/GID `10001:10001`, `/health/live=200`, and expected `/health/ready=503`. The user-facing browser UI interaction and full suite were not run.


## Clean snapshot and CI pin correction

A clean `git archive` check initially failed collection because the M9 search adapter depended on M7/M9 source modules that existed only as untracked workspace files. The six required source modules were committed unchanged in nested commit `0d6dd59af12e34f477c1d007434183468e225ff7`. From that clean archive, scoped Ruff passed and all **43 focused tests passed**. At this checkpoint, the outer workflow used an exact source ref; the final workflow below now checks the candidate branch and verifies every candidate-ledger hash and source commit.

The workflow's wheel-build step was removed: the local `pyproject.toml` is an existing untracked workspace file and is not part of the candidate source snapshot. Docker image build is the reproducible packaging check. Hosted Actions were not run because no remote push was authorized.

## Final type-check and clean-image verification — 2026-12-04

- Added Mypy 2.4.1 to the hash-locked CI requirements and workflow. Backend source commit `e92ca34ce4aa985abbf644ffdacfea2594832858` is recorded in the candidate; the final workflow checks out the candidate branch and verifies its file hashes and source-commit identities before running checks.
- Mypy found nullable SQLite `lastrowid`, an inferred loop-variable type conflict, a nullable route UUID, and a cross-encoder callable type mismatch. The focused fixes are in `service.py`, `retrieval_adapter.py`, `server.py`, and `model_loader.py`; no runtime contract or legal outcome changed.
- Created a fresh Python 3.13 environment and installed `requirements-ci.lock` with `pip install --require-hashes`: **PASS**. `pip check`, Mypy on 11 source files, scoped Ruff, and the six-file focused pytest selection all passed; pytest reported **43 passed**. Release and CI lock audits both reported no known vulnerabilities.
- Repeated checks from clean outer and nested `git archive` snapshots: workflow YAML, Compose config, Node syntax, Mypy, Ruff, pip check, dependency audits, and 43 focused tests passed.
- Built the clean snapshot as `neurolex:exec002-final-clean`, image ID `sha256:f80ee049ee5d839294ee7a099b36aee5ad65ca8c81d69df221313a3d2646e6b0`. Started that exact image with non-root UID/GID 10001 and loopback-only publication; container HTTP smoke passed login, conversation creation/history, blocked chat (`503 LEGAL_ANSWER_BLOCKED`), logout, and expired session checks. The smoke-only container and labeled volumes were removed afterward.
- Hosted GitHub Actions remain **NOT RUN** because no push was authorized. No public or restricted deployment occurred.

## Release artifact verification in CI

Added `scripts/verify_release_candidate.py`, a standard-library validator that checks all committed-file SHA-256/byte-size records against the committed trees and their recorded source commits, confirms lockfile hashes and workflow/backend commit identities, and asserts the public-answer gate remains blocked. CI runs it before dependency installation. It permits the parent release manifest to be absent from a clean checkout, but verifies its recorded identity when the file is present locally.

Local execution of that validator passed for all **59** ledger entries and **9** source commits. It verified both lock hashes, the workflow/backend commit identities, the blocked public-answer gate, and the unchanged parent manifest. Hashes are read from committed Git snapshots so unrelated dirty files remain outside the candidate.
