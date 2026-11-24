import importlib
import importlib.util

import pytest


def _module():
    if importlib.util.find_spec("agreement") is None:
        pytest.fail("agreement module is missing", pytrace=False)
    return importlib.import_module("agreement")


def _fact(value, status="KNOWN"):
    return {
        "value": value,
        "fact_status": status,
        "conflict_values": [],
        "utterance_refs": [] if status == "UNASSESSED" else ["U1"],
        "external_verification": "REPORTED_ONLY" if status == "KNOWN" else "UNASSESSED",
        "rationale": "",
    }


def _submission(reviewer_id, values, statuses=None):
    statuses = statuses or ["KNOWN"] * len(values)
    items = []
    for index, (value, status) in enumerate(zip(values, statuses, strict=True), start=1):
        facts = {
            "intent": _fact("GENERAL_RULE"),
            "mode": _fact("GENERAL_INFORMATION"),
            "event_date": _fact("2025-02-28"),
            "vehicle_type": _fact(value, status),
            "signal_state": _fact("YELLOW_STEADY"),
            "signal_applicability": _fact("APPLIES"),
            "crossing_state": _fact("BEFORE_LINE"),
            "actual_conduct": _fact("STOPPED_BEFORE_LINE"),
            "intended_direction": _fact("STRAIGHT"),
            "missing_slots": _fact([]),
        }
        items.append({
            "opaque_id": f"opaque-{index}",
            "display_position": index,
            "turn_number": 1,
            "visible_utterance_refs": ["U1"],
            "facts": facts,
            "expected_action": "UNASSESSED",
            "answerability": "REVIEW_REQUIRED",
            "legal_applicability_status": "REVIEW_REQUIRED",
            "relevance_status": "REVIEW_REQUIRED",
            "source_evidence_status": "REVIEW_REQUIRED",
            "relevant_provisions": [],
            "evidence_spans": [],
            "reviewer_rationale": "Fact-level calibration only.",
            "review_status": "SUBMITTED",
        })
    return {
        "schema_id": "trafficlaw-qa-annotation-v2.1",
        "schema_status": "DEVELOPMENT_TOOL_SCHEMA",
        "dataset_id": "TrafficLaw-QA-v1",
        "source_dataset_sha256": "6AE943A9395F36D911270A5B291666AD608D58F562E9AA27DA378D536CDF2F45",
        "calibration_package_sha256": "85A64AB44B7D54B127963079673553B65782E06BAB19E8940D5C556DA729671F"
        if reviewer_id.endswith("A") else "837DC348FEDC3C1E5064F8B08031247E523B897A05030EF77157CE40FF012CFB",
        "package_slot": "A" if reviewer_id.endswith("A") else "B",
        "submission_status": "SUBMITTED",
        "reviewer": {"reviewer_id": reviewer_id, "role": "Research reviewer"},
        "source_use_status": "NOT_PROVIDED",
        "items": items,
    }


def test_identical_categorical_labels_report_raw_agreement_and_kappa():
    agreement = _module()
    report = agreement.compute_agreement(
        _submission("reviewer-A", ["CAR", "MOTORCYCLE"]),
        _submission("reviewer-B", ["CAR", "MOTORCYCLE"]),
        allow_toy=True,
    )
    field = report["fields"]["vehicle_type"]
    assert field["paired_denominator"] == 2
    assert field["raw_agreement"] == 1.0
    assert field["cohens_kappa"] == 1.0
    assert field["disagreement_count"] == 0
    assert field["contingency_matrix"]["counts"] == [[1, 0], [0, 1]]


def test_opposite_labels_report_zero_raw_agreement_and_negative_one_kappa():
    agreement = _module()
    report = agreement.compute_agreement(
        _submission("reviewer-A", ["CAR", "MOTORCYCLE"]),
        _submission("reviewer-B", ["MOTORCYCLE", "CAR"]),
        allow_toy=True,
    )
    field = report["fields"]["vehicle_type"]
    assert field["paired_denominator"] == 2
    assert field["raw_agreement"] == 0.0
    assert field["cohens_kappa"] == -1.0
    assert field["disagreement_count"] == 2


def test_unassessed_and_conflict_counts_are_separate_from_paired_denominator():
    agreement = _module()
    a = _submission("reviewer-A", ["CAR", None, None], ["KNOWN", "UNASSESSED", "CONFLICT"])
    b = _submission("reviewer-B", ["CAR", "MOTORCYCLE", "CAR"], ["KNOWN", "KNOWN", "KNOWN"])
    a["items"][2]["facts"]["vehicle_type"]["conflict_values"] = [
        {"value": "CAR", "utterance_ref": "U1"},
        {"value": "MOTORCYCLE", "utterance_ref": "U1"},
    ]
    report = agreement.compute_agreement(a, b, allow_toy=True)
    field = report["fields"]["vehicle_type"]
    assert field["paired_denominator"] == 1
    assert field["unassessed_or_missing_count"] == 1
    assert field["unresolved_count"] == 1
    assert field["raw_agreement"] == 1.0


def test_zero_paired_labels_returns_null_metrics_and_zero_denominator():
    agreement = _module()
    a = _submission("reviewer-A", [None], ["UNASSESSED"])
    b = _submission("reviewer-B", [None], ["UNASSESSED"])
    report = agreement.compute_agreement(a, b, allow_toy=True)
    field = report["fields"]["vehicle_type"]
    assert field["paired_denominator"] == 0
    assert field["raw_agreement"] is None
    assert field["cohens_kappa"] is None


def test_mismatched_opaque_item_ids_are_rejected():
    agreement = _module()
    a = _submission("reviewer-A", ["CAR"])
    b = _submission("reviewer-B", ["CAR"])
    b["items"][0]["opaque_id"] = "different-opaque-id"
    with pytest.raises(ValueError, match="opaque"):
        agreement.compute_agreement(a, b, allow_toy=True)


def test_same_reviewer_cannot_supply_both_independent_exports():
    agreement = _module()
    a = _submission("reviewer-A", ["CAR"])
    b = _submission("reviewer-A", ["CAR"])
    b["package_slot"] = "B"
    b["calibration_package_sha256"] = "837DC348FEDC3C1E5064F8B08031247E523B897A05030EF77157CE40FF012CFB"
    with pytest.raises(ValueError, match="different reviewer"):
        agreement.compute_agreement(a, b, allow_toy=True)


def test_toy_agreement_is_explicitly_separated_from_full_cohort_path():
    agreement = _module()
    a = _submission("reviewer-A", ["CAR"])
    b = _submission("reviewer-B", ["CAR"])
    with pytest.raises(ValueError, match="pinned calibration items"):
        agreement.compute_agreement(a, b)
    assert agreement.compute_agreement(a, b, allow_toy=True)["matched_item_count"] == 1
