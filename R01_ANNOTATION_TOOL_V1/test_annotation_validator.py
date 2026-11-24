import importlib
import importlib.util
import copy
from pathlib import Path

import pytest


def _module():
    if importlib.util.find_spec("annotation_validator") is None:
        pytest.fail("annotation_validator is missing", pytrace=False)
    return importlib.import_module("annotation_validator")


SLOTS = {
    "intent": ("CASE_SPECIFIC", "CASE_SPECIFIC"),
    "mode": ("CASE_SPECIFIC", "CASE_SPECIFIC"),
    "event_date": ("2025-02-28", "2025-02-28"),
    "vehicle_type": ("CAR", "CAR"),
    "signal_state": ("YELLOW_STEADY", "YELLOW_STEADY"),
    "signal_applicability": ("APPLIES", "APPLIES"),
    "crossing_state": ("BEFORE_LINE", "BEFORE_LINE"),
    "actual_conduct": ("STOPPED_BEFORE_LINE", "STOPPED_BEFORE_LINE"),
    "intended_direction": ("STRAIGHT", "STRAIGHT"),
    "missing_slots": (["event_date"], ["event_date"]),
}


def fact(value, status="KNOWN", utterance_refs=None, conflict_values=None, rationale=""):
    return {
        "value": value,
        "fact_status": status,
        "conflict_values": conflict_values or [],
        "utterance_refs": ["U1"] if utterance_refs is None else utterance_refs,
        "external_verification": "REPORTED_ONLY" if status == "KNOWN" else "UNASSESSED",
        "rationale": rationale,
    }


def valid_item(opaque_id="opaque-1"):
    facts = {
        slot: fact(value)
        for slot, (value, _) in SLOTS.items()
    }
    return {
        "opaque_id": opaque_id,
        "display_position": 1,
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
        "reviewer_rationale": "Dialogue facts only.",
        "review_status": "SUBMITTED",
    }


def valid_submission():
    return {
        "schema_id": "trafficlaw-qa-annotation-v2.1",
        "schema_status": "DEVELOPMENT_TOOL_SCHEMA",
        "dataset_id": "TrafficLaw-QA-v1",
        "source_dataset_sha256": "6AE943A9395F36D911270A5B291666AD608D58F562E9AA27DA378D536CDF2F45",
        "calibration_package_sha256": "85A64AB44B7D54B127963079673553B65782E06BAB19E8940D5C556DA729671F",
        "package_slot": "A",
        "submission_status": "SUBMITTED",
        "reviewer": {"reviewer_id": "reviewer-assigned-001", "role": "Research reviewer"},
        "source_use_status": "NOT_PROVIDED",
        "items": [valid_item()],
    }


def test_valid_fact_level_submission_passes_without_legal_labels():
    validator = _module()
    issues = validator.validate_submission(valid_submission())
    assert issues == []


def test_known_fact_requires_a_non_null_value():
    validator = _module()
    submission = valid_submission()
    submission["items"][0]["facts"]["vehicle_type"]["value"] = None
    issues = validator.validate_submission(submission)
    assert any("KNOWN" in issue and "value" in issue for issue in issues)


def test_unknown_fact_cannot_be_encoded_as_false():
    validator = _module()
    submission = valid_submission()
    slot = submission["items"][0]["facts"]["vehicle_type"]
    slot.update(value=False, fact_status="UNKNOWN", external_verification="UNASSESSED")
    issues = validator.validate_submission(submission)
    assert any("UNKNOWN" in issue for issue in issues)


def test_nonexistent_calendar_date_is_rejected():
    validator = _module()
    submission = valid_submission()
    submission["items"][0]["facts"]["event_date"]["value"] = "2025-02-30"
    issues = validator.validate_submission(submission)
    assert any("event_date" in issue and "date" in issue.lower() for issue in issues)


def test_controlled_vocabulary_is_checked_for_each_slot():
    validator = _module()
    submission = valid_submission()
    submission["items"][0]["facts"]["vehicle_type"]["value"] = "CARLIKE"
    issues = validator.validate_submission(submission)
    assert any("controlled vocabulary for vehicle_type" in issue for issue in issues)


def test_submitted_export_requires_assigned_reviewer_identity():
    validator = _module()
    submission = valid_submission()
    submission["reviewer"]["reviewer_id"] = " "
    issues = validator.validate_submission(submission)
    assert any("reviewer" in issue.lower() and "assigned" in issue.lower() for issue in issues)


def test_reviewer_cannot_promote_source_use_or_relevance():
    validator = _module()
    submission = valid_submission()
    submission["source_use_status"] = "APPROVED"
    submission["items"][0]["relevance_status"] = "ADJUDICATED_INTERNAL"
    issues = validator.validate_submission(submission)
    assert any("source_use_status" in issue for issue in issues)
    assert any("relevance_status" in issue for issue in issues)


def test_owner_authority_flags_are_rejected_from_reviewer_payload():
    validator = _module()
    submission = valid_submission()
    submission["owner_approval"] = "APPROVED"
    issues = validator.validate_submission(submission)
    assert any("owner_approval" in issue for issue in issues)


def test_conflict_requires_two_values_with_valid_utterance_references():
    validator = _module()
    submission = valid_submission()
    slot = submission["items"][0]["facts"]["actual_conduct"]
    slot.update(
        value=None,
        fact_status="CONFLICT",
        conflict_values=[{"value": "STOPPED", "utterance_ref": "U1"}],
        external_verification="UNASSESSED",
        rationale="Two reports disagree.",
    )
    issues = validator.validate_submission(submission)
    assert any("CONFLICT" in issue and "two" in issue.lower() for issue in issues)


def test_utterance_reference_cannot_point_to_a_future_turn():
    validator = _module()
    submission = valid_submission()
    submission["items"][0]["facts"]["vehicle_type"]["utterance_refs"] = ["U2"]
    issues = validator.validate_submission(submission)
    assert any("utterance" in issue.lower() and "visible" in issue.lower() for issue in issues)


def test_calibration_history_rejects_future_turns_and_revision_conflicts():
    validator = _module()
    items = [
        {
            "conversation_id": "SYNTH-EVENT-1",
            "turn_id": "TURN-1",
            "turn_number": 1,
            "event_id": "EVENT-1",
            "revision": 0,
            "input": {
                "raw_utterance": "Current first turn.",
                "history": [{"turn_id": "TURN-2", "turn_number": 2, "raw_utterance": "Future turn."}],
            },
        }
    ]
    issues = validator.validate_calibration_items(items)
    assert any("future" in issue.lower() for issue in issues)


def test_calibration_event_revision_cannot_regress():
    validator = _module()
    items = [
        {"conversation_id": "C1", "turn_id": "T1", "turn_number": 1, "event_id": "E1", "revision": 1, "input": {"history": []}},
        {"conversation_id": "C1", "turn_id": "T2", "turn_number": 2, "event_id": "E1", "revision": 0, "input": {"history": [{"turn_id": "T1", "turn_number": 1, "raw_utterance": "Earlier."}]}},
    ]
    issues = validator.validate_calibration_items(items)
    assert any("revision must not regress" in issue for issue in issues)


def test_authorized_source_fields_stay_locked_when_source_use_is_missing():
    validator = _module()
    submission = valid_submission()
    item = submission["items"][0]
    item["relevant_provisions"] = [{"provision_id": "LAW_X"}]
    item["evidence_spans"] = [{"document_id": "LAW_X"}]
    issues = validator.validate_submission(submission)
    assert any("source-use" in issue.lower() or "source use" in issue.lower() for issue in issues)


def test_pinned_package_becomes_twenty_opaque_fact_only_items():
    validator = _module()
    package_path = Path(__file__).resolve().parent.parent / "R01_ANNOTATION_CALIBRATION" / "reviewer_a" / "calibration_package.json"
    package, package_hash = validator.load_calibration_package(package_path)
    blank = validator.build_blank_submission(package, package_hash)

    assert len(blank["items"]) == 20
    assert blank["submission_status"] == "DRAFT"
    assert blank["source_use_status"] == "NOT_PROVIDED"
    assert all(item["expected_action"] == "UNASSESSED" for item in blank["items"])
    assert all(not item["relevant_provisions"] and not item["evidence_spans"] for item in blank["items"])
    assert all("scenario_group_id" not in item for item in blank["items"])
    assert all("conversation_id" not in item and "event_id" not in item for item in blank["items"])
    assert validator.validate_submission(blank) == []
    assert validator.validate_submission(blank, require_full_cohort=True) == []


def test_reviewer_a_and_b_receive_identical_visible_turns_and_matching_opaque_ids():
    validator = _module()
    calibration = Path(__file__).resolve().parent.parent / "R01_ANNOTATION_CALIBRATION"
    package_a, hash_a = validator.load_calibration_package(calibration / "reviewer_a" / "calibration_package.json")
    package_b, hash_b = validator.load_calibration_package(calibration / "reviewer_b" / "calibration_package.json")
    blank_a = validator.build_blank_submission(package_a, hash_a)
    blank_b = validator.build_blank_submission(package_b, hash_b)

    visible_a = [(item["opaque_id"], item["input"]) for item in blank_a["items"]]
    visible_b = [(item["opaque_id"], item["input"]) for item in blank_b["items"]]
    assert visible_a == visible_b
    assert blank_a["calibration_package_sha256"] != blank_b["calibration_package_sha256"]


def test_resumable_draft_must_keep_pins_and_locked_fields():
    validator = _module()
    package_path = Path(__file__).resolve().parent.parent / "R01_ANNOTATION_CALIBRATION" / "reviewer_b" / "calibration_package.json"
    package, package_hash = validator.load_calibration_package(package_path)
    draft = validator.build_blank_submission(package, package_hash)
    expected_ids = {item["opaque_id"] for item in draft["items"]}
    expected_items = copy.deepcopy(draft["items"])
    assert validator.validate_draft_structure(draft, expected_ids, expected_items) == []
    draft["items"][0]["expected_action"] = "ANSWER"
    assert any("expected_action" in issue for issue in validator.validate_draft_structure(draft, expected_ids, expected_items))
    draft["items"][0]["expected_action"] = "UNASSESSED"
    draft["items"][0]["input"]["current"]["text"] = "Changed source text"
    assert any("pinned utterance" in issue for issue in validator.validate_draft_structure(draft, expected_ids, expected_items))


def test_full_export_validation_rejects_changed_source_text_and_wrong_slot_package():
    validator = _module()
    calibration = Path(__file__).resolve().parent.parent / "R01_ANNOTATION_CALIBRATION"
    package_a_path = calibration / "reviewer_a" / "calibration_package.json"
    package_b_path = calibration / "reviewer_b" / "calibration_package.json"
    package_a, hash_a = validator.load_calibration_package(package_a_path)
    blank_a = validator.build_blank_submission(package_a, hash_a)

    blank_a["items"][0]["input"]["current"]["text"] = "Changed source text"
    issues = validator.validate_submission(blank_a, require_full_cohort=True, source_package_path=package_a_path)
    assert any("pinned utterance" in issue for issue in issues)

    blank_a["items"][0]["input"]["current"]["text"] = validator.build_blank_submission(package_a, hash_a)["items"][0]["input"]["current"]["text"]
    issues = validator.validate_submission(blank_a, require_full_cohort=True, source_package_path=package_b_path)
    assert any("does not match the export's A/B slot" in issue for issue in issues)


def test_exclusive_export_write_never_overwrites_existing_file(tmp_path):
    validator = _module()
    path = tmp_path / "reviewer-export.json"
    validator.write_json_exclusive(path, {"submission_status": "DRAFT"})
    original_bytes = path.read_bytes()

    with pytest.raises(FileExistsError):
        validator.write_json_exclusive(path, {"submission_status": "SUBMITTED"})

    assert path.read_bytes() == original_bytes
