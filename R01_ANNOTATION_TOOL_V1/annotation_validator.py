"""Pinned-input and fact-level validation for the R01 synthetic calibration tool."""

from __future__ import annotations

import hashlib
import json
import os
import re
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

import jsonschema


TOOL_DIR = Path(__file__).resolve().parent
CALIBRATION_DIR = TOOL_DIR.parent / "R01_ANNOTATION_CALIBRATION"
DATASET_SHA256 = "6AE943A9395F36D911270A5B291666AD608D58F562E9AA27DA378D536CDF2F45"
SOURCE_EVIDENCE_REPORT_SHA256 = "FE1472A3E1A535F39BAF95FF7607926E321C194978A7CE51252F03FB05FB110C"
PACKAGE_SHA256 = {
    "A": "85A64AB44B7D54B127963079673553B65782E06BAB19E8940D5C556DA729671F",
    "B": "837DC348FEDC3C1E5064F8B08031247E523B897A05030EF77157CE40FF012CFB",
}
SCHEMA_ID = "trafficlaw-qa-annotation-v2.1"
SCHEMA_STATUS = "DEVELOPMENT_TOOL_SCHEMA"
SOURCE_USE_STATUS = "NOT_PROVIDED"
SLOT_NAMES = (
    "intent",
    "mode",
    "event_date",
    "vehicle_type",
    "signal_state",
    "signal_applicability",
    "crossing_state",
    "actual_conduct",
    "intended_direction",
    "missing_slots",
)
SLOT_VALUES: dict[str, set[str]] = {
    "intent": {"CASE_SPECIFIC", "GENERAL_RULE", "FACT_CORRECTION", "OTHER"},
    "mode": {"CASE_SPECIFIC", "GENERAL_INFORMATION", "CORRECTION", "OTHER"},
    "vehicle_type": {"CAR", "MOTORCYCLE", "MOPED", "BICYCLE", "TRUCK", "BUS", "OTHER"},
    "signal_state": {"RED", "YELLOW_STEADY", "YELLOW_FLASHING", "GREEN", "OTHER"},
    "signal_applicability": {"APPLIES", "DOES_NOT_APPLY"},
    "crossing_state": {"BEFORE_LINE", "ON_LINE", "CROSSED_DURING_YELLOW", "CROSSED_DURING_RED", "NOT_CROSSED", "OTHER"},
    "actual_conduct": {"STOPPED_BEFORE_LINE", "CROSSED_STOP_LINE", "APPROACHED_LINE", "NO_MOVEMENT_REPORTED", "OTHER"},
    "intended_direction": {"STRAIGHT", "LEFT", "RIGHT", "U_TURN", "OTHER"},
}
MISSING_SLOT_VALUES = set(SLOT_NAMES) - {"missing_slots"}
FORBIDDEN_OWNER_KEYS = {
    "owner_approval",
    "legal_approval",
    "authorization_gate",
    "source_use_approval",
    "human_gold_approval",
    "publication_authorization",
    "adjudicated_relevance",
}


def sha256_bytes(value: bytes) -> str:
    return hashlib.sha256(value).hexdigest().upper()


def load_schema() -> dict[str, Any]:
    schema_path = TOOL_DIR / "annotation_schema_v2_1.json"
    with schema_path.open("r", encoding="utf-8") as file:
        return json.load(file)


def _schema_issues(payload: dict[str, Any]) -> list[str]:
    schema = load_schema()
    validator = jsonschema.Draft202012Validator(schema, format_checker=jsonschema.FormatChecker())
    errors = sorted(validator.iter_errors(payload), key=lambda error: (list(map(str, error.absolute_path)), error.message))
    return [f"Schema at {'.'.join(map(str, error.absolute_path)) or '<root>'}: {error.message}" for error in errors]


def _contains_forbidden_authority_key(value: Any, path: str = "<root>") -> list[str]:
    issues: list[str] = []
    if isinstance(value, dict):
        for key, child in value.items():
            if key.lower() in FORBIDDEN_OWNER_KEYS:
                issues.append(f"{path}.{key}: owner/authorization flags are not reviewer-controlled fields")
            issues.extend(_contains_forbidden_authority_key(child, f"{path}.{key}"))
    elif isinstance(value, list):
        for index, child in enumerate(value):
            issues.extend(_contains_forbidden_authority_key(child, f"{path}[{index}]"))
    return issues


def _is_iso_calendar_date(value: Any) -> bool:
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        return False
    try:
        return date.fromisoformat(value).isoformat() == value
    except ValueError:
        return False


def _slot_value_issues(slot_name: str, value: Any, path: str) -> list[str]:
    if slot_name == "event_date":
        return [] if _is_iso_calendar_date(value) else [f"{path}: event_date must be a real YYYY-MM-DD calendar date"]
    if slot_name in SLOT_VALUES:
        if not isinstance(value, str) or value not in SLOT_VALUES[slot_name]:
            return [f"{path}: value is outside the controlled vocabulary for {slot_name}"]
    elif slot_name == "missing_slots":
        if not isinstance(value, list) or any(not isinstance(entry, str) or entry not in MISSING_SLOT_VALUES for entry in value):
            return [f"{path}: missing_slots must contain only recognized slot names"]
        if len(value) != len(set(value)):
            return [f"{path}: missing_slots cannot contain duplicates"]
    return []


def _validate_fact(slot_name: str, fact: Any, visible_refs: set[str], path: str) -> list[str]:
    issues: list[str] = []
    if not isinstance(fact, dict):
        return [f"{path}: fact must be an object"]
    status = fact.get("fact_status")
    value = fact.get("value")
    conflict_values = fact.get("conflict_values", [])
    refs = fact.get("utterance_refs", [])
    verification = fact.get("external_verification")
    rationale = fact.get("rationale", "")

    if not isinstance(status, str) or status not in {"KNOWN", "UNKNOWN", "CONFLICT", "NOT_APPLICABLE", "UNASSESSED"}:
        issues.append(f"{path}.fact_status: unsupported status")
        return issues
    if not isinstance(refs, list) or any(not isinstance(ref, str) for ref in refs):
        issues.append(f"{path}.utterance_refs: must be a list of references")
        refs = []
    elif not set(refs).issubset(visible_refs):
        issues.append(f"{path}.utterance_refs: every utterance reference must be visible at this turn")
    if not isinstance(verification, str) or verification not in {"REPORTED_ONLY", "UNASSESSED"}:
        issues.append(f"{path}.external_verification: only REPORTED_ONLY or UNASSESSED is allowed")
    if not isinstance(rationale, str):
        issues.append(f"{path}.rationale: must be text")

    if status == "KNOWN":
        if value is None:
            issues.append(f"{path}: KNOWN requires a non-null value")
        if not refs:
            issues.append(f"{path}: KNOWN requires at least one visible utterance reference")
        if conflict_values:
            issues.append(f"{path}: KNOWN cannot also contain conflict values")
        if verification != "REPORTED_ONLY":
            issues.append(f"{path}: KNOWN dialogue facts must remain REPORTED_ONLY")
        if value is not None:
            issues.extend(_slot_value_issues(slot_name, value, f"{path}.value"))
    elif status == "UNKNOWN":
        if value is not None:
            issues.append(f"{path}: UNKNOWN requires null value; do not encode UNKNOWN as false or a negative fact")
        if conflict_values:
            issues.append(f"{path}: UNKNOWN cannot contain conflict values")
        if verification != "UNASSESSED":
            issues.append(f"{path}: UNKNOWN external verification must be UNASSESSED")
    elif status == "CONFLICT":
        if value is not None:
            issues.append(f"{path}: CONFLICT requires null value so neither report is selected")
        if not isinstance(conflict_values, list) or len(conflict_values) < 2:
            issues.append(f"{path}: CONFLICT requires at least two conflicting values")
        else:
            normalized: set[str] = set()
            for index, entry in enumerate(conflict_values):
                if (
                    not isinstance(entry, dict)
                    or not isinstance(entry.get("utterance_ref"), str)
                    or entry.get("utterance_ref") not in visible_refs
                    or entry.get("value") is None
                ):
                    issues.append(f"{path}.conflict_values[{index}]: each value needs a non-null value and visible utterance reference")
                    continue
                issues.extend(_slot_value_issues(slot_name, entry.get("value"), f"{path}.conflict_values[{index}].value"))
                normalized.add(json.dumps(entry.get("value"), sort_keys=True, ensure_ascii=False))
            if len(normalized) < 2:
                issues.append(f"{path}: CONFLICT values must preserve at least two distinct reports")
        if verification != "UNASSESSED":
            issues.append(f"{path}: CONFLICT external verification must be UNASSESSED")
    elif status == "NOT_APPLICABLE":
        if value is not None:
            issues.append(f"{path}: NOT_APPLICABLE requires null value")
        if not isinstance(rationale, str) or not rationale.strip():
            issues.append(f"{path}: NOT_APPLICABLE requires a rationale")
        if conflict_values:
            issues.append(f"{path}: NOT_APPLICABLE cannot contain conflict values")
    elif status == "UNASSESSED":
        if value is not None:
            issues.append(f"{path}: UNASSESSED requires null value")
        if conflict_values:
            issues.append(f"{path}: UNASSESSED cannot contain conflict values")
        if refs:
            issues.append(f"{path}: UNASSESSED must not claim supporting utterance references")
        if verification != "UNASSESSED":
            issues.append(f"{path}: UNASSESSED external verification must be UNASSESSED")
    return issues


def validate_submission(
    payload: dict[str, Any],
    *,
    expected_opaque_ids: set[str] | None = None,
    require_full_cohort: bool = False,
    source_package_path: str | Path | None = None,
) -> list[str]:
    """Return schema and semantic issues without mutating the reviewer payload."""
    if not isinstance(payload, dict):
        return ["Submission must be a JSON object"]
    issues = _contains_forbidden_authority_key(payload)
    try:
        issues.extend(_schema_issues(payload))
    except (OSError, json.JSONDecodeError, jsonschema.SchemaError) as exc:
        return issues + [f"Cannot load annotation schema: {exc}"]

    if payload.get("source_use_status") != SOURCE_USE_STATUS:
        issues.append("source_use_status: legal corpus source use is NOT_PROVIDED and cannot be changed by a reviewer")
    slot = payload.get("package_slot")
    if payload.get("dataset_id") != "TrafficLaw-QA-v1" or payload.get("source_dataset_sha256") != DATASET_SHA256:
        issues.append("source_dataset_sha256: export is not tied to the pinned synthetic dataset")
    if isinstance(slot, str) and slot in PACKAGE_SHA256 and payload.get("calibration_package_sha256") != PACKAGE_SHA256[slot]:
        issues.append("calibration_package_sha256: export does not match the pinned package for its A/B slot")
    reviewer = payload.get("reviewer", {})
    if payload.get("submission_status") == "SUBMITTED":
        if not isinstance(reviewer, dict) or not str(reviewer.get("reviewer_id", "")).strip() or not str(reviewer.get("role", "")).strip():
            issues.append("reviewer: an actually assigned reviewer ID and role are required for a submitted export")

    items = payload.get("items", [])
    if not isinstance(items, list):
        return issues
    opaque_ids: list[str] = []
    for index, item in enumerate(items):
        path = f"items[{index}]"
        if not isinstance(item, dict):
            issues.append(f"{path}: item must be an object")
            continue
        opaque = item.get("opaque_id")
        if isinstance(opaque, str):
            opaque_ids.append(opaque)
        refs_value = item.get("visible_utterance_refs", ["U1"])
        visible_refs = set(refs_value) if isinstance(refs_value, list) and all(isinstance(ref, str) for ref in refs_value) else set()
        if not visible_refs:
            issues.append(f"{path}.visible_utterance_refs: at least one visible reference is required")
        item_facts = item.get("facts", {})
        if isinstance(item_facts, dict):
            for slot_name in SLOT_NAMES:
                if slot_name in item_facts:
                    issues.extend(_validate_fact(slot_name, item_facts[slot_name], visible_refs, f"{path}.facts.{slot_name}"))
            if payload.get("submission_status") == "SUBMITTED" and not any(
                isinstance(item_facts.get(slot_name), dict)
                and item_facts[slot_name].get("fact_status") != "UNASSESSED"
                for slot_name in SLOT_NAMES
            ):
                issues.append(f"{path}.facts: a submitted turn cannot be entirely blank")
        if item.get("expected_action", "UNASSESSED") != "UNASSESSED":
            issues.append(f"{path}.expected_action: action oracle is not approved for this calibration tool")
        for locked_field in ("legal_applicability_status", "relevance_status", "source_evidence_status"):
            if item.get(locked_field) not in ("UNASSESSED", "REVIEW_REQUIRED"):
                issues.append(f"{path}.{locked_field}: legal/source review is locked without source-use authorization")
        if item.get("relevant_provisions", []) != []:
            issues.append(f"{path}.relevant_provisions: source-use is NOT_PROVIDED; provision labels must remain empty")
        if item.get("evidence_spans", []) != []:
            issues.append(f"{path}.evidence_spans: source-use is NOT_PROVIDED; evidence spans must remain empty")
        if payload.get("submission_status") == "SUBMITTED" and item.get("review_status") != "SUBMITTED":
            issues.append(f"{path}.review_status: all items must be SUBMITTED in a submitted export")
        input_value = item.get("input")
        if isinstance(input_value, dict):
            history = input_value.get("history", [])
            current = input_value.get("current", {})
            turn_number = item.get("turn_number")
            for entry in history if isinstance(history, list) else []:
                if isinstance(entry, dict) and isinstance(turn_number, int) and entry.get("turn_number", turn_number) >= turn_number:
                    issues.append(f"{path}.input.history: history contains a future or current turn")
            if isinstance(current, dict) and current.get("turn_number") != turn_number:
                issues.append(f"{path}.input.current: current turn does not match item turn_number")
            expected_refs = {
                entry.get("utterance_ref") for entry in history
                if isinstance(entry, dict) and isinstance(entry.get("utterance_ref"), str)
            } | ({current.get("utterance_ref")} if isinstance(current, dict) and isinstance(current.get("utterance_ref"), str) else set())
            if expected_refs and expected_refs != visible_refs:
                issues.append(f"{path}.visible_utterance_refs: references must exactly match the visible history and current turn")
    if any(not isinstance(opaque_id, str) for opaque_id in opaque_ids):
        issues.append("items.opaque_id: each opaque ID must be text")
    elif len(opaque_ids) != len(set(opaque_ids)):
        issues.append("items.opaque_id: duplicate opaque IDs are not allowed")
    if require_full_cohort and isinstance(slot, str) and slot in {"A", "B"}:
        package_path = Path(source_package_path) if source_package_path is not None else (
            CALIBRATION_DIR / ("reviewer_a" if slot == "A" else "reviewer_b") / "calibration_package.json"
        )
        try:
            source_package, package_hash = load_calibration_package(package_path)
            if source_package.get("reviewer_slot") != slot:
                issues.append("package_slot: selected pinned input does not match the export's A/B slot")
            if package_hash != payload.get("calibration_package_sha256"):
                issues.append("calibration_package_sha256: package hash does not match the pinned source file")
            expected_opaque_ids = {
                _opaque_ref("item", item["conversation_id"], item["turn_id"])
                for item in source_package["items"]
            }
            expected_source = build_blank_submission(source_package, package_hash)
            source_by_id = {item["opaque_id"]: item for item in expected_source["items"]}
            for index, item in enumerate(items):
                if isinstance(item, dict) and item.get("opaque_id") in source_by_id:
                    if _immutable_source_fields(item) != _immutable_source_fields(source_by_id[item["opaque_id"]]):
                        issues.append(f"items[{index}]: pinned utterance, history, event, revision, or order was changed")
        except (OSError, ValueError) as exc:
            issues.append(f"pinned calibration input unavailable: {exc}")
    if expected_opaque_ids is not None and all(isinstance(opaque_id, str) for opaque_id in opaque_ids) and set(opaque_ids) != expected_opaque_ids:
        issues.append("items.opaque_id: submission does not match the pinned calibration items")
    return issues


def validate_calibration_items(items: list[dict[str, Any]]) -> list[str]:
    """Check source item identity, chronology, event revisions, and visible history."""
    if not isinstance(items, list):
        return ["Calibration items must be a list"]
    issues: list[str] = []
    turns: dict[tuple[str, str], dict[str, Any]] = {}
    previous_by_event: dict[tuple[str, str], tuple[int, int]] = {}
    last_turn_by_conversation: dict[str, int] = {}
    for index, item in enumerate(items):
        path = f"items[{index}]"
        if not isinstance(item, dict):
            issues.append(f"{path}: item must be an object")
            continue
        conversation_id = item.get("conversation_id")
        turn_id = item.get("turn_id")
        event_id = item.get("event_id")
        turn_number = item.get("turn_number")
        revision = item.get("revision")
        if not all(isinstance(value, str) and value for value in (conversation_id, turn_id, event_id)):
            issues.append(f"{path}: conversation_id, turn_id, and event_id are required")
            continue
        if not isinstance(turn_number, int) or turn_number < 1 or not isinstance(revision, int) or revision < 0:
            issues.append(f"{path}: turn_number must be positive and revision must be non-negative")
            continue
        key = (conversation_id, turn_id)
        if key in turns:
            issues.append(f"{path}: duplicate conversation/turn identity")
        turns[key] = item
        previous_turn = last_turn_by_conversation.get(conversation_id)
        if previous_turn is not None and turn_number <= previous_turn:
            issues.append(f"{path}: turn order must increase within a conversation")
        last_turn_by_conversation[conversation_id] = turn_number
        event_key = (conversation_id, event_id)
        prior = previous_by_event.get(event_key)
        if prior is not None and (turn_number <= prior[0] or revision < prior[1]):
            issues.append(f"{path}: event revision must not regress and turn order must advance")
        previous_by_event[event_key] = (turn_number, revision)
        input_value = item.get("input", {})
        history = input_value.get("history", []) if isinstance(input_value, dict) else []
        if not isinstance(history, list):
            issues.append(f"{path}.input.history: history must be a list")
            continue
        seen_history: set[str] = set()
        for entry in history:
            if not isinstance(entry, dict):
                issues.append(f"{path}.input.history: history entry must be an object")
                continue
            history_turn = entry.get("turn_number")
            history_turn_id = entry.get("turn_id")
            if not isinstance(history_turn, int) or history_turn >= turn_number:
                issues.append(f"{path}.input.history: future/current turn is not allowed in visible history")
            if isinstance(history_turn_id, str) and history_turn_id:
                if history_turn_id in seen_history:
                    issues.append(f"{path}.input.history: duplicate history turn reference")
                seen_history.add(history_turn_id)
                previous = turns.get((conversation_id, history_turn_id))
                if previous is not None and previous.get("turn_number") != history_turn:
                    issues.append(f"{path}.input.history: history identity and turn number disagree")
                # A conversation can introduce a distinct event. Preserve that history;
                # event_ref changes in the reviewer form make the boundary explicit.
    return issues


def validate_draft_structure(
    payload: dict[str, Any],
    expected_opaque_ids: set[str],
    expected_source_items: list[dict[str, Any]] | None = None,
) -> list[str]:
    """Validate a resumable draft's contract and pins while allowing incomplete fact fields."""
    if not isinstance(payload, dict):
        return ["Draft must be a JSON object"]
    issues = _contains_forbidden_authority_key(payload)
    try:
        issues.extend(_schema_issues(payload))
    except (OSError, json.JSONDecodeError, jsonschema.SchemaError) as exc:
        return issues + [f"Cannot load annotation schema: {exc}"]
    if payload.get("submission_status") != "DRAFT":
        issues.append("Only a DRAFT export can be resumed")
    slot = payload.get("package_slot")
    if not isinstance(slot, str) or slot not in PACKAGE_SHA256 or payload.get("calibration_package_sha256") != PACKAGE_SHA256.get(slot):
        issues.append("calibration_package_sha256: draft is not tied to the pinned A/B package")
    if payload.get("source_dataset_sha256") != DATASET_SHA256 or payload.get("source_use_status") != SOURCE_USE_STATUS:
        issues.append("Draft source pins or source-use lock do not match the approved calibration scope")
    items = payload.get("items", [])
    if not isinstance(items, list):
        return issues
    opaque_ids = [item.get("opaque_id") for item in items if isinstance(item, dict)]
    if any(not isinstance(opaque_id, str) for opaque_id in opaque_ids) or set(opaque_ids) != expected_opaque_ids or len(opaque_ids) != len(expected_opaque_ids):
        issues.append("items.opaque_id: draft does not match the pinned calibration items")
    expected_by_id = {item["opaque_id"]: item for item in expected_source_items or []}
    for index, item in enumerate(items):
        if not isinstance(item, dict):
            continue
        if item.get("opaque_id") in expected_by_id and _immutable_source_fields(item) != _immutable_source_fields(expected_by_id[item["opaque_id"]]):
            issues.append(f"items[{index}]: pinned utterance, history, event, revision, or order was changed")
        if item.get("expected_action") != "UNASSESSED":
            issues.append(f"items[{index}].expected_action: action oracle must remain locked")
        for locked_field in ("legal_applicability_status", "relevance_status", "source_evidence_status"):
            if item.get(locked_field) not in {"UNASSESSED", "REVIEW_REQUIRED"}:
                issues.append(f"items[{index}].{locked_field}: legal/source status must remain locked")
        if item.get("relevant_provisions") != [] or item.get("evidence_spans") != []:
            issues.append(f"items[{index}]: legal provisions and evidence spans must remain empty")
    return issues


def load_calibration_package(path: str | Path) -> tuple[dict[str, Any], str]:
    """Load only a pinned A/B package and return it with the verified file hash."""
    package_path = Path(path)
    raw_bytes = package_path.read_bytes()
    file_hash = sha256_bytes(raw_bytes)
    try:
        package = json.loads(raw_bytes.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ValueError(f"Calibration package is not valid UTF-8 JSON: {exc}") from exc
    if not isinstance(package, dict):
        raise ValueError("Calibration package root must be an object")
    slot = package.get("reviewer_slot")
    if slot not in PACKAGE_SHA256:
        raise ValueError("Calibration package reviewer_slot must be A or B")
    if file_hash != PACKAGE_SHA256[slot]:
        raise ValueError(f"Pinned package hash mismatch for reviewer slot {slot}")
    if package.get("source_dataset_sha256") != DATASET_SHA256:
        raise ValueError("Pinned source dataset hash mismatch")
    if package.get("source_evidence_report_sha256") != SOURCE_EVIDENCE_REPORT_SHA256:
        raise ValueError("Pinned source evidence report hash mismatch")
    if package.get("legal_corpus_use") != "NOT_AUTHORIZED":
        raise ValueError("Calibration package legal_corpus_use must remain NOT_AUTHORIZED")
    source_issues = validate_calibration_items(package.get("items"))
    if source_issues:
        raise ValueError("Calibration package failed integrity checks: " + "; ".join(source_issues[:5]))
    if len(package["items"]) != 20:
        raise ValueError(f"Pinned calibration package must contain exactly 20 turns, found {len(package['items'])}")
    return package, file_hash


def _opaque_ref(namespace: str, *values: str) -> str:
    material = "\0".join(("R01-OPAQUE-V1", namespace, *values)).encode("utf-8")
    return hashlib.sha256(material).hexdigest()[:24]


def _immutable_source_fields(item: dict[str, Any]) -> tuple[Any, ...]:
    return (
        item.get("conversation_ref"),
        item.get("event_ref"),
        item.get("display_position"),
        item.get("turn_number"),
        item.get("revision"),
        item.get("input"),
        item.get("visible_utterance_refs"),
    )


def _blank_fact() -> dict[str, Any]:
    return {
        "value": None,
        "fact_status": "UNASSESSED",
        "conflict_values": [],
        "utterance_refs": [],
        "external_verification": "UNASSESSED",
        "rationale": "",
    }


def build_blank_submission(package: dict[str, Any], package_hash: str) -> dict[str, Any]:
    """Create a reviewer-safe, empty fact form from a verified package."""
    slot = package.get("reviewer_slot")
    result: dict[str, Any] = {
        "schema_id": SCHEMA_ID,
        "schema_status": SCHEMA_STATUS,
        "dataset_id": "TrafficLaw-QA-v1",
        "source_dataset_sha256": DATASET_SHA256,
        "calibration_package_sha256": package_hash,
        "package_slot": slot,
        "submission_status": "DRAFT",
        "reviewer": {"reviewer_id": "", "role": ""},
        "source_use_status": SOURCE_USE_STATUS,
        "created_at": datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"),
        "items": [],
    }
    for position, source_item in enumerate(package["items"], start=1):
        history: list[dict[str, Any]] = []
        visible_refs: list[str] = []
        for history_index, entry in enumerate(source_item.get("input", {}).get("history", []), start=1):
            utterance_ref = f"U{history_index}"
            visible_refs.append(utterance_ref)
            history.append({
                "utterance_ref": utterance_ref,
                "turn_number": entry["turn_number"],
                "text": entry["raw_utterance"],
            })
        current_ref = f"U{len(history) + 1}"
        visible_refs.append(current_ref)
        conversation_id = source_item["conversation_id"]
        turn_id = source_item["turn_id"]
        result["items"].append({
            "opaque_id": _opaque_ref("item", conversation_id, turn_id),
            "conversation_ref": _opaque_ref("conversation", conversation_id),
            "event_ref": _opaque_ref("event", conversation_id, source_item["event_id"]),
            "display_position": position,
            "turn_number": source_item["turn_number"],
            "revision": source_item["revision"],
            "input": {
                "history": history,
                "current": {
                    "utterance_ref": current_ref,
                    "turn_number": source_item["turn_number"],
                    "text": source_item["input"]["raw_utterance"],
                },
            },
            "visible_utterance_refs": visible_refs,
            "facts": {slot_name: _blank_fact() for slot_name in SLOT_NAMES},
            "expected_action": "UNASSESSED",
            "answerability": "UNASSESSED",
            "legal_applicability_status": "REVIEW_REQUIRED",
            "relevance_status": "REVIEW_REQUIRED",
            "source_evidence_status": "REVIEW_REQUIRED",
            "relevant_provisions": [],
            "evidence_spans": [],
            "reviewer_rationale": "",
            "review_status": "NOT_STARTED",
        })
    return result


def write_json_exclusive(path: str | Path, payload: dict[str, Any]) -> Path:
    """Create a new JSON file without replacing an existing draft or raw export."""
    destination = Path(path)
    encoded = (json.dumps(payload, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL
    descriptor = os.open(destination, flags, 0o600)
    try:
        with os.fdopen(descriptor, "wb") as file:
            file.write(encoded)
            file.flush()
            os.fsync(file.fileno())
    except Exception:
        try:
            destination.unlink(missing_ok=True)
        except OSError:
            pass
        raise
    return destination
