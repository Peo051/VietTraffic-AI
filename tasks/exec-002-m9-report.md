# NEUROLEX-PRODUCTION-EXEC-002 — M9 runtime/provisioning report

## Scope

Implemented the independent production M9 adapter and offline artifact readiness/provisioning contract. The existing `src/m9_retrieval` research path, RC00, legal data, frontend, frozen benchmark/gold files, and release manifests were not changed by this stream.

## Runtime adapter

Added `src/neurolex_runtime/retrieval_adapter.py`, versioned as `M9_RUNTIME_ADAPTER_V1`. It accepts an explicitly unfiltered RRF pool and enforces this order:

1. Validate an exact authorized candidate budget (20, 60, or 120) and truncate the pool.
2. Build CE pairs and score only the truncated candidates.
3. Sort CE scores descending, then VID ascending.
4. Apply temporal eligibility to those scored candidates; excluded candidates are not replaced from the RRF tail.
5. Apply a version-identified frozen selector and reject any VID it adds.
6. Run graph completion with the authorized graph VID set. Graph links can attach context but cannot add retrieval evidence.
7. Require the final temporal/provenance validator to return literal `True` before returning evidence.

The result carries evidence and graph links only; this adapter does not generate legal answers or cache CE outputs. Runtime dependencies are injected, so this stream does not load a model or call the research retriever.

## Offline provisioning and readiness

Added `src/neurolex_runtime/provisioning.py` and `src/neurolex_runtime/registry.py`. `BundlePins` requires exact dataset ID/version, archive SHA-256 and byte size, manifest SHA-256, member hashes/sizes, checkpoint and tokenizer members, matching tokenizer identity, and the expected ordered VID list. The `READY` marker binds the dataset/archive pins to the manifest. `RuntimeRegistry.readiness()` verifies the marker, exact file set and hashes, checkpoint/tokenizer compatibility, and exact VID order; it reports `M9_RUNTIME_PINS_REQUIRED` when pins are absent.

`provision_archive()` accepts a local ZIP only. It checks the archive hash/size before extraction, rejects unsafe paths, symlinks, duplicate/case-colliding or unpinned members, caps total uncompressed size, verifies the manifest and every file, writes `READY` after verification, and installs by same-parent atomic rename. It performs no network access.

## Verification

- **PASS** — `python -B -m pytest -q -p no:cacheprovider --tb=short tests/test_neurolex_runtime_contract.py` — 12 focused synthetic contract tests passed.
- **PASS** — `python -m ruff check src/neurolex_runtime tests/test_neurolex_runtime_contract.py`.
- **NOT RUN** — full test suite, benchmark/gold evaluation, model loading, GPU inference, index rebuild, retraining, R5, Kaggle download, or deployment.

The synthetic test fixtures exercise contract behavior only; they are not M9 data, model checkpoints, CE cache entries, legal answers, or artifact pins.

## Blocker and remaining integration

Exact production M9 dataset IDs/versions/hashes/sizes and checkpoint/tokenizer pins were not available. Kaggle CLI and credentials were also unavailable, so no download was attempted and no pin was invented. As a result, production readiness remains **BLOCKED / not ready**, and no actual M9 retrieval or CE inference ran.

The optional runtime seam is `RuntimeRegistry(bundle_path, pins).readiness()` followed by `run_runtime_adapter(request, dependencies, readiness)`. Wiring a live index/search callback and CE scorer must wait for the externally approved exact artifact pins and verified local bundle. Research retrieval behavior remains separately versioned and unchanged.


## Final M9 runtime integration update

Added `m9_search.py` for verified M9-specific unfiltered BM25/dense/RRF search, and strengthened runtime readiness to require the M9 index manifest, READY marker, ordered VID identity, and existing verified index loader. Added a separate revision-pinned local-only BAAI reranker lifecycle. Synthetic contract tests cover ordering, forbidden temporal pre-filtering/backfill, exact identity checks, and resource bounds.

No authorized artifact pins or Kaggle credentials/CLI were available. Consequently index/model readiness remains false; nothing was downloaded, loaded, or inferred, and the local API does not wire a live M9 callback. Focused suite: 43 passed overall; actual M9 inference and performance are **NOT RUN**. M9.5 and DECISION-005 remain pending.


## Clean-checkout dependency closure

The M9 search adapter imports the existing M7 corpus/tokenizer and M9 bundle/retrieval contracts. The six required Python modules were added unchanged to the nested source commit so a clean archive can collect and run its synthetic tests. Clean archive verification passed Ruff and 43 focused tests. `index_loader.py`/FAISS and runtime CE dependencies are not installed in the release image; readiness remains fail-closed and actual index/model loading stays blocked until the authorized runtime package/artifact contract is completed.

## Final candidate boundary — 2026-12-04

The clean CI snapshot runs Mypy against the application/runtime packages. The manifest records backend code commit `e92ca34ce4aa985abbf644ffdacfea2594832858`; a new standard-library CI validator checks file hashes and recorded source commits before tests/build. Mypy, Ruff, and 43 synthetic/API contract tests pass from a clean archive. The final container was started and its local authentication/conversation path was exercised, but M9 readiness correctly remained blocked: no authorized bundle was mounted, no model or index loaded, and chat returned `LEGAL_ANSWER_BLOCKED`. The missing FAISS index loader/runtime dependency and live API search callback remain open integration work; this verification does not constitute real retrieval or inference.
