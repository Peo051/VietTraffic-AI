# TrafficLaw-QA R01-A Fact Annotation Tool

**Status:** local, offline development-calibration tool only. The schema v2.1 file is a tool contract, not an approval of Legal labels, Human Gold, or corpus source use.

## Scope and gates

This tool reads only the pinned Reviewer A or Reviewer B calibration package containing 10 `DRAFT_SYNTHETIC` conversations and 20 turns. It does not search the legal corpus, run BM25, contact a server, or change the repository runtime.

The following fields are locked:

- `expected_action = UNASSESSED`
- legal applicability, provision relevance, and source evidence = `REVIEW_REQUIRED`
- `relevant_provisions = []` and `evidence_spans = []`
- `source_use_status = NOT_PROVIDED`
- no source verification or Human Gold status can be promoted by a reviewer export

Current gates remain `D2_PUBLIC_ANSWER_GATE = BLOCKED`, `P1-02 = OPEN`, `AUTHORIZATION_GATE = PARTIAL`, `PHASE_0_5 = FAIL / NO-GO`, and `PRODUCTION_RELEASE_AUTHORIZATION = NOT_PROVIDED`.

## Requirements and launch

The checked environment used Python 3.13.9, `jsonschema` 4.25.1, and Tkinter from the Python distribution. No database, network service, or added package is used by the application. If `jsonschema` is not present in a later environment, install the pinned-compatible package before running the tool.

From PowerShell:

```powershell
Set-Location 'E:\NCKH\CuocThi2_2026\R01_ANNOTATION_TOOL_V1'
python annotation_app.py
```

Choose the exact pinned A or B input package. The tool checks the package SHA-256, dataset SHA-256, source evidence report SHA-256, source-use lock, 20-turn count, event/revision order, and history chronology before displaying it. The same user-visible turn text and stable opaque item IDs are generated for A and B.

Headless checks:

```powershell
python annotation_app.py --check-package '..\R01_ANNOTATION_CALIBRATION\reviewer_a\calibration_package.json'
python annotation_app.py --preview '..\R01_ANNOTATION_CALIBRATION\reviewer_a\calibration_package.json'
python annotation_app.py --validate-export 'C:\path\to\reviewer-export.json' --source-package 'C:\assigned\calibration_package.json'
```

`--preview` displays only the first turn and its supplied history. The GUI similarly shows the current turn and history through that turn; it does not render later turns in the conversation. Do not open the underlying package in a general-purpose editor during review.

## Reviewer workflow

1. The Research Owner assigns two real reviewers and records their IDs/roles outside this tool. A/B are distribution slots, not reviewer identities.
2. The administrator gives each reviewer only their assigned package, tool copy, and separate output folder. Keep the A and B output folders inaccessible to the other reviewer until both submissions are received.
3. Each reviewer enters the actually assigned reviewer ID and role in the UI. The tool records these values but does not authenticate them or verify appointment authority.
4. For each of the 20 turns, read the visible history and current utterance. Record only dialogue-level facts. Keep intended direction separate from actual conduct and completed crossing.
5. Use the fact status explicitly:
   - `KNOWN`: the dialogue states a value; the tool records external verification as `REPORTED_ONLY`.
   - `UNKNOWN`: value is null; never enter `false`, zero, or a negative fact to mean unknown.
   - `CONFLICT`: value is null; record at least two distinct reports in the conflicting-reports field as JSON objects containing `value` and a visible `utterance_ref`.
   - `NOT_APPLICABLE`: value is null and a rationale is required.
   - `UNASSESSED`: value, references, and conflict values remain empty.
6. Use the visible `U1`, `U2`, … references. References cannot point to a later turn. A date stated in a synthetic utterance remains a reported fact, not an externally verified event date.
7. Save drafts as new files in the assigned reviewer folder. The tool uses exclusive file creation and refuses to overwrite a draft or raw reviewer export. To resume, open the draft and then select that same reviewer’s pinned input package; the app does not need the other reviewer’s package.
8. Submit only after all 20 turns have at least one fact-level status recorded and the schema/semantic checks pass. Keep the submitted JSON immutable and do not share it until both reviewers have submitted.
9. After both independent exports exist, the Research Owner may run descriptive agreement on an owner-controlled machine that has both pinned calibration inputs:

```powershell
python agreement.py 'C:\reviewer-a\submitted.json' 'C:\reviewer-b\submitted.json' --output 'C:\owner-only\agreement-report.json'
```

The agreement command accepts only a complete A export followed by a complete B export tied to the pinned inputs and to two different reviewer IDs. It reports field-level raw agreement and nominal Cohen's Kappa with contingency matrices. `missing_slots` receives raw agreement only because it is multi-label. `UNKNOWN` and `NOT_APPLICABLE` remain distinct; `CONFLICT` and missing/unassessed labels are counted separately and excluded from the paired value denominator. Kappa is descriptive on this small calibration set and does not establish truth, legal correctness, or Human Gold. The command does not create a report until two actual valid submissions are supplied.

Toy agreement fixtures are used only inside unit tests via an explicit `allow_toy=True` argument. The CLI never enables that path.

## Identity, isolation, and file handling limits

- The UI does not load the other reviewer's annotation and never displays scenario group names or the original conversation/event IDs.
- Opaque IDs are deterministic SHA-256 pseudonyms over the pinned synthetic IDs. They are labels for matching A/B rows, not cryptographic anonymization. An authorized owner with the pinned package can derive the mapping. Keep any operational crosswalk or mapping access restricted to the Research Owner.
- Tkinter, separate JSON files, and this app do not enforce OS-level reviewer isolation. A person who can read the raw package or another export outside the UI can bypass the display separation. Use distinct accounts/folders and ACLs, distribute only the intended A or B input with the application, preserve raw files, and do not exchange labels before both submissions.
- The app writes reviewer exports only to a user-selected location, never inside the code directory by default. It refuses to replace an existing path. Keep raw exports read-only after receipt and do not edit historical submissions in place.
- A declared reviewer ID is not an authentication check. Organizational authority remains `NOT_VERIFIED`.

## Validation and metric boundaries

`annotation_schema_v2_1.json` defines structural requirements. `annotation_validator.py` adds semantic checks for controlled slot vocabularies, valid calendar dates, KNOWN/UNKNOWN/CONFLICT invariants, visible utterance references, chronology and revisions, source pins, locked legal fields, and immutable input content. Schema validity, semantic validity, and authority verification are separate concepts.

No `Human Gold`, locked test split, legal source attestation, legal applicability/relevance labels, retrieval score, or research performance result is produced by this tool. HitRate@5, micro Recall@1/5, and MRR belong to a later retrieval evaluation protocol. No BM25 run on the real legal corpus is authorized here. The MRR cutoff was not specified in this approval message and must be fixed before a retrieval evaluation that reports MRR. nDCG@10 remains deferred.

## Tool checks

From the tool directory, run the external-only unit suite and lint:

```powershell
python -m pytest -p no:cacheprovider test_annotation_validator.py test_agreement.py
python -m ruff check .
```

These tests use synthetic toy values only to check validator rules and agreement formulas. They do not use actual reviewer annotations and do not produce an agreement result.

## Integrity pins

- Readiness report SHA-256: `D1E705CA370FE79D218FEBAD69E4E97373B8F52008F02A55AE4CD63497886F00`
- Calibration package manifest SHA-256: `994BE5571EB4C8BE5CF14AB0FBAA8E171BD6EFC9FD62EEBFB0C03653282AA949`
- Dataset SHA-256: `6AE943A9395F36D911270A5B291666AD608D58F562E9AA27DA378D536CDF2F45`
- Reviewer A package SHA-256: `85A64AB44B7D54B127963079673553B65782E06BAB19E8940D5C556DA729671F`
- Reviewer B package SHA-256: `837DC348FEDC3C1E5064F8B08031247E523B897A05030EF77157CE40FF012CFB`
- Source evidence report SHA-256: `FE1472A3E1A535F39BAF95FF7607926E321C194978A7CE51252F03FB05FB110C`
