# TRAFFICLAW AI — R01-A Annotation Tool Acceptance Report

**Status:** IMPLEMENTED WITH BOUNDED VERIFICATION

**Report recorded at:** `2026-11-24T14:40:33Z` (UTC; clock tool at report creation)

**Workspace:** `E:/NCKH/CuocThi2_2026`

**Tool directory:** `E:/NCKH/CuocThi2_2026/R01_ANNOTATION_TOOL_V1`
**Repository:** `E:/NCKH/CuocThi2_2026/VN-traffic-law`

## 1. Executive result

Implemented the approved offline annotation tool in the external workspace folder. The work is limited to the eight approved files in `R01_ANNOTATION_TOOL_V1`; the acceptance report is outside the repository. The tool reads only the pinned synthetic calibration packages, creates empty fact-level forms, validates reviewer exports, and can compute descriptive agreement from two complete independent exports.

The focused suite passed **25/25**, Ruff passed, A/B package checks passed, a generated draft passed the export-validation CLI, and Tkinter built and populated the form in a withdrawn-root smoke check. A visible reviewer session and actual annotation round were not performed. No reviewer assignments or reviewer exports were provided, so no real agreement score was calculated.

No legal-source label, expected action, Human Gold, retrieval score, or corpus-use permission was created. No BM25 was run. No source, test, Gold, corpus, graph, manifest, or other file in `VN-traffic-law` was edited.

## 2. Decision and authority record

The tool manifest records the current conversation’s direct approval, declared as Research Owner and Implementation Owner, for development calibration and an external-only implementation. The message metadata did not expose an approval event timestamp; the approval timestamp is therefore `NOT_CAPTURED_FROM_MESSAGE_METADATA`, not inferred. The approval record was written in `tool_manifest.json` at `2026-11-24T14:40:09Z`.

Declared role and organizational authority are separate: the declared roles are recorded as given, while `ORGANIZATIONAL_AUTHORITY = NOT_INDEPENDENTLY_VERIFIED`. This report does not establish appointment authority.

The following states remain as approved:

- `R01_RESEARCH_PROTOCOL = APPROVED_FOR_DEVELOPMENT_CALIBRATION`
- `R01_ANNOTATION_SCHEMA_V2 = REVISION_REQUIRED`
- `R01_ANNOTATION_TOOL_IMPLEMENTATION = APPROVED_EXTERNAL_ONLY`
- `SYNTHETIC_DATASET_USE = DEVELOPMENT_ONLY`
- `PRIMARY_RETRIEVAL_METRIC = HITRATE_AT_5`
- `MICRO_RECALL_AT_1_5 = APPROVED`
- `MRR = APPROVED_WITH_EXPLICIT_CUTOFF_VALUE_NOT_CAPTURED`
- `NDCG_AT_10 = DEFERRED`
- `HUMAN_GOLD_APPROVAL = NOT_PROVIDED`
- `LEGAL_CORPUS_SOURCE_USE = NOT_PROVIDED`

The approval did not specify the numerical MRR cutoff. This tool does not run retrieval metrics; the cutoff must be recorded before a retrieval study reports MRR.

## 3. Implemented flow and boundaries

`pinned A/B package → SHA and chronology checks → blank fact-level form → schema and semantic validation → exclusive draft/submission export → owner-side paired agreement`

The UI displays only the current turn and the history supplied up to that turn. It labels visible statements with `U1`, `U2`, and so on, and displays opaque references, turn number, and revision. It does not display scenario group names, conversation IDs, or event IDs. Reviewer A and B receive identical visible text and matching stable opaque item IDs; their source package hashes remain distinct and are independently pinned.

Reviewer sessions consume their assigned package only. Draft resumption and final submission checks use that same assigned package. The owner-side agreement command requires a complete A export followed by a complete B export, different reviewer IDs, matching opaque item sets, and both pinned source packages.

The app records reviewer ID and role as user-entered declarations. It does not authenticate identity or verify assignment authority. Opaque IDs are deterministic SHA-256 pseudonyms for row matching, not anonymization. Tkinter and separate output files do not enforce OS-level isolation; separate accounts/folders, ACLs, controlled distribution, and no label sharing before both submissions remain operational requirements.

## 4. Schema and semantic controls

`annotation_schema_v2_1.json` is explicitly tagged `DEVELOPMENT_TOOL_SCHEMA`; it does not supersede or approve schema v2. Structural schema checks and semantic checks are distinct from authority verification.

The validator enforces:

- Slot-specific controlled vocabularies and a real ISO calendar date for `event_date`.
- `KNOWN` requires a non-null value, visible evidence references, and `REPORTED_ONLY` external verification.
- `UNKNOWN` must be null; booleans and negative values cannot stand for unknown.
- `CONFLICT` must preserve two or more distinct reports with visible references and does not select a winning value.
- `NOT_APPLICABLE` requires a rationale; `UNASSESSED` remains empty.
- References may point only to visible history/current utterances. Source history cannot contain future/current turns.
- Event, revision, turn order, source package pins, immutable utterance text, history, revision, and item order are checked against the pinned calibration package.
- Exports cannot change source-use state, owner/authorization flags, expected action, legal/source review fields, provisions, or evidence spans.
- Submitted exports require a non-empty declared reviewer ID and role, all 20 pinned rows, and at least one fact status on every turn.
- Draft and submitted files use exclusive creation; an existing output is not replaced.

The UI does not allow a reviewer to enter legal applicability, provision/version relevance, source evidence, or expected action. It keeps legal/source fields at `REVIEW_REQUIRED`, provision/evidence arrays empty, and expected action `UNASSESSED`.

## 5. Agreement calculation

The owner-side calculation reports per-field paired denominator, raw agreement, nominal Cohen’s Kappa where applicable, contingency matrix, disagreements, unassessed/missing count, and unresolved conflict count. `UNKNOWN` and `NOT_APPLICABLE` are distinct labels. `CONFLICT` is unresolved and excluded from paired value comparison. `UNASSESSED` and missing labels are counted separately and excluded. The multi-label `missing_slots` field receives raw agreement only, not Cohen’s Kappa.

The report is always marked `DESCRIPTIVE_ONLY_NOT_HUMAN_GOLD`. Toy values are accepted only through an explicit `allow_toy=True` code parameter used by unit tests; the CLI does not enable it. No actual reviewer pair was available, so no research agreement result was created.

## 6. Files created and SHA-256

All eight files are inside the approved external tool directory. The hashes below are the current recorded values; the seven non-manifest hashes are also pinned in `tool_manifest.json`.

| File | SHA-256 |
|---|---|
| `agreement.py` | `D384F833AE8BCC142557C714E66EA6E3DA5980019AD3699CA0B25D886412AEC2` |
| `annotation_app.py` | `3D49350CFBEC2AA3872031895BA2408A946D718EC1EAD2AE8B349C41643E4DA4` |
| `annotation_schema_v2_1.json` | `C1AA190D6273B165BC7D81E2D04A9DC51A33DA010AF97BFCDC22C1444531CDBD` |
| `annotation_validator.py` | `BEE5376043466C18CD81375F4B0B67843A028BFB997C2A963B7A8A48D2AD2C4E` |
| `README.md` | `D1494F35A117B21627D8817617586173D2F5CF641CEC867E0BAA76FC984129E6` |
| `test_agreement.py` | `AAB54CCA412DBDDB7A54F42E159F4D21A104671AF6902FAAB07FE1E5D3CE8DF6` |
| `test_annotation_validator.py` | `054B25651C6CAE4D9298FF235A9F054B920606D912A39CE34F77456F06C30715` |
| `tool_manifest.json` | `B7D4B045834647D81E4ECB2C71A56774882C449326CF40D31EAB6734E6570775` |

No ninth file or subdirectory was present in the tool directory at the final inventory check.

## 7. Verification evidence

### Tests and lint

Command run from `E:/NCKH/CuocThi2_2026`:

```powershell
$env:PYTHONDONTWRITEBYTECODE='1'; python -m pytest -p no:cacheprovider --basetemp 'C:\Users\HOAI TRAN\AppData\Local\Temp\r01-a-tests-final' 'R01_ANNOTATION_TOOL_V1\test_annotation_validator.py' 'R01_ANNOTATION_TOOL_V1\test_agreement.py'
```

Result: **25 passed**.

```powershell
python -m ruff check 'R01_ANNOTATION_TOOL_V1'
```

Result: **All checks passed** with Ruff 0.15.8.

### Package, UI, and export smoke checks

- Pinned input check for A: valid hash, 20 turns.
- Pinned input check for B: valid hash, 20 turns.
- Preview for B displayed its first current utterance with no future turn.
- Generated an empty draft in the OS temporary directory and ran `--validate-export` against the assigned A package: `VALID`. The temporary file was removed after the check.
- Constructed a Tk root in withdrawn mode, rendered the A/B form widgets, and collected an empty current turn: `TK_FORM_RENDER_AND_COLLECT_OK`.
- A visible interactive reviewer session, button-driven draft save/resume, and manual visual acceptance were **not** performed. The smoke check confirms Tk can initialize and construct the form, not that a reviewer completed a real session.
- Exclusive-write behavior was tested: attempting to save to the same path raised `FileExistsError`, and the original bytes remained unchanged.

### Pinned-input and repository integrity

- The calibration package manifest’s **9/9** listed artifact hashes matched; no failures.
- Readiness report SHA-256 matched `D1E705CA370FE79D218FEBAD69E4E97373B8F52008F02A55AE4CD63497886F00`.
- Calibration package manifest SHA-256 matched `994BE5571EB4C8BE5CF14AB0FBAA8E171BD6EFC9FD62EEBFB0C03653282AA949`.
- Reviewer A package SHA-256 remained `85A64AB44B7D54B127963079673553B65782E06BAB19E8940D5C556DA729671F`.
- Reviewer B package SHA-256 remained `837DC348FEDC3C1E5064F8B08031247E523B897A05030EF77157CE40FF012CFB`.
- The repository dataset `VN-traffic-law/benchmark/trafficlaw_qa/v1/draft_synthetic_cases.jsonl` matched the pinned SHA-256 `6AE943A9395F36D911270A5B291666AD608D58F562E9AA27DA378D536CDF2F45`.
- Source evidence report SHA-256 matched `FE1472A3E1A535F39BAF95FF7607926E321C194978A7CE51252F03FB05FB110C`.
- `VN-traffic-law` HEAD remained `d06852d4de6fec465df8afca149f5c3a64bb04b4`. Working-tree inventory remained **85 tracked modified + 40 untracked = 125 rows**, matching the observed preflight baseline. The tool did not change those files.
- The full repository pytest suite and the project’s separate 179-file protected-hash routine were not rerun; this task added files only to the external tool directory. No claim is made about their current pass status beyond unchanged repository inventory.

## 8. Remaining blockers and risks

1. **Reviewer assignment:** No actual reviewer IDs/roles are assigned or verified. The tool cannot establish identity or authority.
2. **Isolation operations:** The app does not enforce Windows ACLs or prevent a reviewer with filesystem access from opening another export. Admin distribution controls are required.
3. **Human Gold:** No human labels, adjudication, locked test split, or Human Gold approval exists.
4. **Legal/source use:** Legal/Corpus Owner source-use approval and source attestation are absent. Legal applicability, provision relevance, and source evidence stay locked.
5. **Retrieval study:** No BM25, corpus scoring, HitRate@5, Recall@1/5, or MRR experiment was run. The approved MRR cutoff value remains uncaptured; nDCG@10 remains deferred.
6. **GUI acceptance:** Headless/widget construction passed, but a visible end-to-end reviewer session was not manually exercised.
7. **Authority and release gates:** `ORGANIZATIONAL_AUTHORITY = NOT_INDEPENDENTLY_VERIFIED`, `D2_PUBLIC_ANSWER_GATE = BLOCKED`, `P1-02 = OPEN`, `AUTHORIZATION_GATE = PARTIAL`, `PHASE_0_5 = FAIL / NO-GO`, and `PRODUCTION_RELEASE_AUTHORIZATION = NOT_PROVIDED`.

## 9. Recommended next actions

1. Research Owner records actual assignments for Reviewer A and Reviewer B and distributes each pinned input separately using OS-level access controls.
2. Each reviewer completes all 20 fact-level turns independently, keeps raw exports unchanged, and submits only their own new export.
3. After both submissions, the Research Owner runs `agreement.py` on an owner-controlled machine, reviews field-level disagreements, and stores the descriptive report separately. Disagreements about law, source, applicability, or action policy are escalated to the relevant owner; they are not settled by majority vote.
4. Keep all legal/source statuses unresolved until Legal/Corpus Owner provides source-use and source-attestation decisions. Continue to keep Human Gold and retrieval performance claims unapproved until their separate protocols are completed.

## 10. Usage reference

Full reviewer workflow, CLI commands, field semantics, export handling, and isolation limitations are in [R01_ANNOTATION_TOOL_V1/README.md](R01_ANNOTATION_TOOL_V1/README.md). The approval declaration, timestamps, input pins, tool file hashes, environment, and project gates are recorded in [R01_ANNOTATION_TOOL_V1/tool_manifest.json](R01_ANNOTATION_TOOL_V1/tool_manifest.json).
