"""Verify the committed file ledger and release gates in the local candidate."""

from __future__ import annotations

import hashlib
import json
import subprocess
import sys
from pathlib import Path, PurePosixPath
from typing import Any


class CandidateVerificationError(RuntimeError):
    """Raised when the candidate manifest does not match its source tree."""


def _git_bytes(repository: Path, *arguments: str) -> bytes:
    result = subprocess.run(
        ["git", *arguments],
        cwd=repository,
        check=False,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    if result.returncode != 0:
        detail = result.stderr.decode("utf-8", errors="replace").strip()
        raise CandidateVerificationError(
            f"git {' '.join(arguments)} failed in {repository}: {detail}"
        )
    return result.stdout


def _candidate_path(root: Path, listed_path: str) -> tuple[Path, str, Path]:
    parsed = PurePosixPath(listed_path)
    if parsed.is_absolute() or ".." in parsed.parts or not parsed.parts:
        raise CandidateVerificationError(f"unsafe manifest path: {listed_path}")

    if parsed.parts[0] == "VN-traffic-law":
        repository = root / "VN-traffic-law"
        relative = PurePosixPath(*parsed.parts[1:]).as_posix()
    else:
        repository = root
        relative = parsed.as_posix()
    if not relative:
        raise CandidateVerificationError(f"empty manifest path: {listed_path}")

    path = repository.joinpath(*PurePosixPath(relative).parts)
    resolved_repository = repository.resolve(strict=True)
    resolved_path = path.resolve(strict=True)
    try:
        resolved_path.relative_to(resolved_repository)
    except ValueError as error:
        raise CandidateVerificationError(
            f"manifest path escapes repository: {listed_path}"
        ) from error
    if not resolved_path.is_file():
        raise CandidateVerificationError(f"manifest path is not a file: {listed_path}")
    return repository, relative, resolved_path


def _verify_git_commit(repository: Path, commit: str, label: str) -> None:
    if not commit or any(character.isspace() for character in commit):
        raise CandidateVerificationError(f"invalid {label} commit: {commit!r}")
    _git_bytes(repository, "cat-file", "-e", f"{commit}^{{commit}}")


def verify_candidate(root: Path, manifest_relative: str) -> None:
    root = root.resolve(strict=True)
    manifest = (root / manifest_relative).resolve(strict=True)
    try:
        manifest.relative_to(root)
    except ValueError as error:
        raise CandidateVerificationError("candidate manifest is outside the repository") from error

    try:
        data: dict[str, Any] = json.loads(manifest.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        raise CandidateVerificationError(f"cannot read candidate manifest: {error}") from error

    if data.get("approval_status") != "NOT_APPROVED":
        raise CandidateVerificationError("candidate approval status must remain NOT_APPROVED")
    gates = data.get("security_gates", {})
    if gates.get("D2_PUBLIC_ANSWER_GATE") != "BLOCKED" or gates.get("RC00_D2_ANSWER_ENABLED") != 0:
        raise CandidateVerificationError("public answer gate is not fail-closed")

    records = data.get("committed_files")
    if not isinstance(records, list) or not records:
        raise CandidateVerificationError("candidate committed_files ledger is missing")
    record_paths: set[str] = set()
    source_commits = data.get("source_commits", [])
    source_commit_ids = {item.get("commit") for item in source_commits if isinstance(item, dict)}
    if len(source_commit_ids) != len(source_commits):
        raise CandidateVerificationError("source_commits must contain unique commit IDs")

    for record in records:
        if not isinstance(record, dict):
            raise CandidateVerificationError("committed_files entries must be objects")
        listed_path = record.get("path")
        if not isinstance(listed_path, str) or listed_path in record_paths:
            raise CandidateVerificationError(f"invalid or duplicate committed path: {listed_path!r}")
        record_paths.add(listed_path)
        repository, relative, path = _candidate_path(root, listed_path)
        content = _git_bytes(repository, "show", f"HEAD:{relative}")
        actual_size = len(content)
        actual_hash = hashlib.sha256(content).hexdigest()
        if actual_size != record.get("size_bytes") or actual_hash != record.get("sha256"):
            raise CandidateVerificationError(f"size or SHA-256 mismatch: {listed_path}")

        source_commit = record.get("source_commit")
        if source_commit not in source_commit_ids:
            raise CandidateVerificationError(f"unlisted source commit for {listed_path}")
        _verify_git_commit(repository, source_commit, f"source for {listed_path}")
        source_content = _git_bytes(repository, "show", f"{source_commit}:{relative}")
        if source_content != content:
            raise CandidateVerificationError(
                f"HEAD differs from the recorded source commit: {listed_path}"
            )

    for source in source_commits:
        if not isinstance(source, dict):
            raise CandidateVerificationError("source_commits entries must be objects")
        repository_name = source.get("repository")
        if repository_name == ".":
            repository = root
        elif repository_name == "VN-traffic-law":
            repository = root / "VN-traffic-law"
        else:
            raise CandidateVerificationError(f"unknown source repository: {repository_name!r}")
        _verify_git_commit(repository, source.get("commit", ""), "recorded source")
        _verify_git_commit(repository, source.get("base_commit", ""), "recorded base")

    configuration = data.get("configuration_identity", {})
    backend_commit = configuration.get("quality_workflow_backend_commit")
    nested_repository = root / "VN-traffic-law"
    _verify_git_commit(nested_repository, backend_commit or "", "workflow backend")
    ancestor = subprocess.run(
        ["git", "merge-base", "--is-ancestor", backend_commit, "HEAD"],
        cwd=nested_repository,
        check=False,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    if ancestor.returncode != 0:
        raise CandidateVerificationError("workflow backend commit is not in the checked-out candidate history")

    outer_workflow_commit = configuration.get("quality_workflow_outer_commit")
    _verify_git_commit(root, outer_workflow_commit or "", "workflow source")
    workflow_record = next(
        (item for item in records if item.get("path") == ".github/workflows/quality.yml"),
        None,
    )
    if workflow_record is None or workflow_record.get("source_commit") != outer_workflow_commit:
        raise CandidateVerificationError("workflow commit identity does not match the file ledger")

    for key, filename in (
        ("release_lock_sha256", "requirements-release.lock"),
        ("ci_lock_sha256", "requirements-ci.lock"),
    ):
        lock_content = _git_bytes(nested_repository, "show", f"HEAD:{filename}")
        actual_hash = hashlib.sha256(lock_content).hexdigest()
        if actual_hash != configuration.get(key):
            raise CandidateVerificationError(f"lock hash mismatch: {filename}")

    workflow = (root / ".github/workflows/quality.yml").read_text(encoding="utf-8")
    if "ref: codex/neurolex-exec-002" not in workflow:
        raise CandidateVerificationError("quality workflow is not checking out the candidate branch")

    parent = data.get("parent_release", {})
    parent_path = root / parent.get("path", "")
    if parent_path.is_file():
        parent_content = parent_path.read_bytes()
        if len(parent_content) != parent.get("size_bytes"):
            raise CandidateVerificationError("parent release manifest size mismatch")
        if hashlib.sha256(parent_content).hexdigest() != parent.get("sha256"):
            raise CandidateVerificationError("parent release manifest SHA-256 mismatch")
        parent_status = "verified"
    else:
        parent_status = "not present in clean checkout"

    print(
        f"PASS {data.get('candidate_id')}: {len(records)} file hashes/sizes and source commits verified; "
        f"release/CI lock hashes verified; public answer gate remains BLOCKED; parent manifest {parent_status}."
    )


def main() -> int:
    root = Path(__file__).resolve().parent.parent
    manifest_relative = "VN-traffic-law/RELEASE_CANDIDATE_EXEC-002.json"
    try:
        verify_candidate(root, manifest_relative)
    except CandidateVerificationError as error:
        print(f"ERROR release candidate verification: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
