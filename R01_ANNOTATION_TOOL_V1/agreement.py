"""Descriptive agreement metrics for two validated, independent exports."""

from __future__ import annotations

import json
import argparse
import sys
from collections import Counter
from pathlib import Path
from typing import Any

from annotation_validator import PACKAGE_SHA256, SLOT_NAMES, validate_submission, write_json_exclusive


def _canonical(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def _reviewer_map(submission: dict[str, Any]) -> dict[str, dict[str, Any]]:
    return {item["opaque_id"]: item for item in submission["items"]}


def _nominal_kappa(labels_a: list[str], labels_b: list[str]) -> float | None:
    count = len(labels_a)
    if count == 0:
        return None
    observed = sum(left == right for left, right in zip(labels_a, labels_b, strict=True)) / count
    marginals_a = Counter(labels_a)
    marginals_b = Counter(labels_b)
    expected = sum(marginals_a[label] * marginals_b[label] for label in set(marginals_a) | set(marginals_b)) / (count * count)
    if expected == 1.0:
        return 1.0 if observed == 1.0 else None
    return (observed - expected) / (1.0 - expected)


def _comparison_label(fact: dict[str, Any]) -> str:
    status = fact["fact_status"]
    if status == "KNOWN":
        value = fact["value"]
        if isinstance(value, list):
            value = sorted(set(value))
        return f"KNOWN:{_canonical(value)}"
    return status


def _field_report(
    slot: str,
    map_a: dict[str, dict[str, Any]],
    map_b: dict[str, dict[str, Any]],
    opaque_ids: list[str],
) -> dict[str, Any]:
    labels_a: list[str] = []
    labels_b: list[str] = []
    disagreements: list[dict[str, str]] = []
    unassessed_or_missing = 0
    unresolved = 0
    for opaque_id in opaque_ids:
        facts_a = map_a[opaque_id].get("facts", {})
        facts_b = map_b[opaque_id].get("facts", {})
        fact_a = facts_a.get(slot) if isinstance(facts_a, dict) else None
        fact_b = facts_b.get(slot) if isinstance(facts_b, dict) else None
        if not isinstance(fact_a, dict) or not isinstance(fact_b, dict):
            unassessed_or_missing += 1
            continue
        status_a = fact_a.get("fact_status")
        status_b = fact_b.get("fact_status")
        if "CONFLICT" in (status_a, status_b):
            unresolved += 1
            continue
        if "UNASSESSED" in (status_a, status_b) or status_a not in {"KNOWN", "UNKNOWN", "NOT_APPLICABLE"} or status_b not in {"KNOWN", "UNKNOWN", "NOT_APPLICABLE"}:
            unassessed_or_missing += 1
            continue
        label_a = _comparison_label(fact_a)
        label_b = _comparison_label(fact_b)
        labels_a.append(label_a)
        labels_b.append(label_b)
        if label_a != label_b:
            disagreements.append({"opaque_id": opaque_id, "reviewer_a": label_a, "reviewer_b": label_b})

    denominator = len(labels_a)
    raw_agreement = (denominator - len(disagreements)) / denominator if denominator else None
    categories = sorted(set(labels_a) | set(labels_b))
    counts = [[0 for _ in categories] for _ in categories]
    category_index = {category: index for index, category in enumerate(categories)}
    for label_a, label_b in zip(labels_a, labels_b, strict=True):
        counts[category_index[label_a]][category_index[label_b]] += 1
    kappa = None if slot == "missing_slots" else _nominal_kappa(labels_a, labels_b)
    if slot == "missing_slots":
        kappa_status = "NOT_APPLICABLE_MULTI_LABEL_SLOT"
    elif denominator == 0:
        kappa_status = "NO_PAIRED_LABELS"
    elif kappa is None:
        kappa_status = "UNDEFINED_ZERO_EXPECTED_VARIANCE"
    else:
        kappa_status = "DESCRIPTIVE"
    return {
        "paired_denominator": denominator,
        "raw_agreement": raw_agreement,
        "cohens_kappa": kappa,
        "kappa_status": kappa_status,
        "disagreement_count": len(disagreements),
        "disagreements": disagreements,
        "unassessed_or_missing_count": unassessed_or_missing,
        "unresolved_count": unresolved,
        "contingency_matrix": {"labels": categories, "counts": counts},
    }


def compute_agreement(
    submission_a: dict[str, Any],
    submission_b: dict[str, Any],
    *,
    allow_toy: bool = False,
) -> dict[str, Any]:
    """Compute descriptive per-slot agreement; no legal adjudication is implied."""
    for label, submission in (("A", submission_a), ("B", submission_b)):
        issues = validate_submission(submission, require_full_cohort=not allow_toy)
        if issues:
            raise ValueError(f"reviewer {label} submission is invalid: {issues[0]}")
        if submission.get("submission_status") != "SUBMITTED":
            raise ValueError(f"reviewer {label} export must be SUBMITTED before agreement is computed")
    reviewer_a = submission_a.get("reviewer", {}).get("reviewer_id", "").strip()
    reviewer_b = submission_b.get("reviewer", {}).get("reviewer_id", "").strip()
    if not reviewer_a or not reviewer_b or reviewer_a == reviewer_b:
        raise ValueError("two different reviewer identities are required")
    if submission_a.get("package_slot") != "A" or submission_b.get("package_slot") != "B":
        raise ValueError("first export must be package slot A and second export must be package slot B")
    for submission in (submission_a, submission_b):
        if submission.get("calibration_package_sha256") != PACKAGE_SHA256.get(submission.get("package_slot")):
            raise ValueError("calibration package hash does not match its pinned A/B distribution slot")
    if submission_a.get("source_dataset_sha256") != submission_b.get("source_dataset_sha256"):
        raise ValueError("source dataset hashes do not match")

    map_a = _reviewer_map(submission_a)
    map_b = _reviewer_map(submission_b)
    ids_a = set(map_a)
    ids_b = set(map_b)
    if ids_a != ids_b:
        raise ValueError("opaque item IDs do not match between reviewer exports")
    opaque_ids = sorted(ids_a)
    return {
        "report_status": "DESCRIPTIVE_ONLY_NOT_HUMAN_GOLD",
        "source_dataset_sha256": submission_a["source_dataset_sha256"],
        "calibration_package_sha256": {
            "A": submission_a["calibration_package_sha256"],
            "B": submission_b["calibration_package_sha256"],
        },
        "reviewers": {"a": reviewer_a, "b": reviewer_b},
        "matched_item_count": len(opaque_ids),
        "fields": {
            slot: _field_report(slot, map_a, map_b, opaque_ids)
            for slot in SLOT_NAMES
        },
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Descriptive agreement for two actual R01 reviewer exports")
    parser.add_argument("reviewer_a_export")
    parser.add_argument("reviewer_b_export")
    parser.add_argument("--output", help="write report to a new file; existing paths are never replaced")
    args = parser.parse_args()
    try:
        submission_a = json.loads(Path(args.reviewer_a_export).read_text(encoding="utf-8"))
        submission_b = json.loads(Path(args.reviewer_b_export).read_text(encoding="utf-8"))
        report = compute_agreement(submission_a, submission_b)
        if args.output:
            destination = write_json_exclusive(args.output, report)
            print(f"Descriptive report written: {destination}")
        else:
            print(json.dumps(report, ensure_ascii=False, indent=2))
    except (OSError, json.JSONDecodeError, ValueError) as exc:
        print(f"Agreement not computed: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
