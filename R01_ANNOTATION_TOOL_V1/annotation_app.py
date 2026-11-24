"""Tkinter fact-level annotation UI for the pinned synthetic R01 calibration set."""

from __future__ import annotations

import argparse
import json
import sys
import uuid
from datetime import datetime, timezone
from pathlib import Path
from tkinter import END, LEFT, RIGHT, VERTICAL, filedialog, messagebox, ttk
import tkinter as tk

from annotation_validator import (
    SLOT_NAMES,
    SLOT_VALUES,
    build_blank_submission,
    load_calibration_package,
    validate_draft_structure,
    validate_submission,
    write_json_exclusive,
)


STATUS_VALUES = ("UNASSESSED", "KNOWN", "UNKNOWN", "CONFLICT", "NOT_APPLICABLE")
TOOL_TITLE = "TrafficLaw-QA R01-A Fact Annotation — Development Only"


def _default_output_name(submission: dict, kind: str) -> str:
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    suffix = uuid.uuid4().hex[:8]
    return f"R01-{submission.get('package_slot', 'X')}-{kind}-{stamp}-{suffix}.json"


def _parse_cli() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=TOOL_TITLE)
    parser.add_argument("--check-package", metavar="PATH", help="verify a pinned reviewer input package without displaying its labels")
    parser.add_argument("--preview", metavar="PATH", help="print one sanitized turn preview and exit")
    parser.add_argument("--validate-export", metavar="PATH", help="validate a reviewer draft/submission and exit")
    parser.add_argument("--source-package", metavar="PATH", help="pinned A/B input for --validate-export")
    return parser.parse_args()


def _run_cli(args: argparse.Namespace) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="backslashreplace")
    if args.check_package:
        package, package_hash = load_calibration_package(args.check_package)
        print(json.dumps({
            "result": "PINNED_INPUT_VALID",
            "package_slot": package["reviewer_slot"],
            "item_count": len(package["items"]),
            "package_sha256": package_hash,
        }, ensure_ascii=False, indent=2))
        return 0
    if args.preview:
        package, package_hash = load_calibration_package(args.preview)
        preview = build_blank_submission(package, package_hash)["items"][0]
        print(f"Opaque item: {preview['opaque_id']}")
        print(f"Visible history turns: {len(preview['input']['history'])}")
        for entry in preview["input"]["history"]:
            print(f"{entry['utterance_ref']} (turn {entry['turn_number']}): {entry['text']}")
        current = preview["input"]["current"]
        print(f"{current['utterance_ref']} (current turn {current['turn_number']}): {current['text']}")
        return 0
    if args.validate_export:
        try:
            payload = json.loads(Path(args.validate_export).read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            print(f"Export cannot be read: {exc}", file=sys.stderr)
            return 2
        issues = validate_submission(payload, require_full_cohort=True, source_package_path=args.source_package)
        if issues:
            print("INVALID")
            for issue in issues:
                print(f"- {issue}")
            return 1
        print("VALID — schema and semantic checks passed; this is not Human Gold or legal approval.")
        return 0
    return 2


class AnnotationWindow:
    def __init__(self, root: tk.Tk) -> None:
        self.root = root
        self.root.title(TOOL_TITLE)
        self.root.geometry("1320x900")
        self.root.minsize(1040, 700)
        self.package: dict | None = None
        self.package_path: Path | None = None
        self.submission: dict | None = None
        self.index = 0
        self.fact_widgets: dict[str, dict[str, tk.Widget]] = {}
        self._build_ui()

    def _build_ui(self) -> None:
        self.root.columnconfigure(0, weight=1)
        self.root.rowconfigure(2, weight=1)
        banner = ttk.Label(
            self.root,
            text="Synthetic development calibration only · legal/source fields locked · not Human Gold",
            anchor="center",
            padding=8,
        )
        banner.grid(row=0, column=0, sticky="ew")

        setup = ttk.LabelFrame(self.root, text="Reviewer assignment and pinned input", padding=8)
        setup.grid(row=1, column=0, sticky="ew", padx=8, pady=(0, 8))
        setup.columnconfigure(5, weight=1)
        ttk.Label(setup, text="Assigned reviewer ID").grid(row=0, column=0, sticky="w")
        self.reviewer_id = ttk.Entry(setup, width=24)
        self.reviewer_id.grid(row=0, column=1, padx=(5, 14), sticky="ew")
        ttk.Label(setup, text="Assigned role").grid(row=0, column=2, sticky="w")
        self.reviewer_role = ttk.Entry(setup, width=24)
        self.reviewer_role.grid(row=0, column=3, padx=(5, 14), sticky="ew")
        ttk.Button(setup, text="Open pinned package or draft…", command=self._choose_package).grid(row=0, column=4, sticky="ew")
        self.package_status = ttk.Label(setup, text="No package loaded. Use the exact pinned A or B calibration package.")
        self.package_status.grid(row=1, column=0, columnspan=6, sticky="w", pady=(7, 0))
        ttk.Label(
            setup,
            text="Identity is declared by the user and is not independently verified by this tool.",
            foreground="#7a3e00",
        ).grid(row=2, column=0, columnspan=6, sticky="w", pady=(3, 0))

        self.body = ttk.Frame(self.root)
        self.body.grid(row=2, column=0, sticky="nsew", padx=8)
        self.body.columnconfigure(0, weight=1)
        self.body.rowconfigure(1, weight=1)
        self.progress = ttk.Label(self.body, text="Load a package to begin.", padding=5)
        self.progress.grid(row=0, column=0, sticky="ew")

        self.scroll = ttk.Frame(self.body)
        self.scroll.grid(row=1, column=0, sticky="nsew")
        self.scroll.columnconfigure(0, weight=1)
        self.scroll.rowconfigure(0, weight=1)
        self.canvas = tk.Canvas(self.scroll, highlightthickness=0)
        self.canvas.grid(row=0, column=0, sticky="nsew")
        scrollbar = ttk.Scrollbar(self.scroll, orient=VERTICAL, command=self.canvas.yview)
        scrollbar.grid(row=0, column=1, sticky="ns")
        self.canvas.configure(yscrollcommand=scrollbar.set)
        self.form = ttk.Frame(self.canvas, padding=4)
        self.form_window = self.canvas.create_window((0, 0), window=self.form, anchor="nw")
        self.form.bind("<Configure>", lambda _event: self.canvas.configure(scrollregion=self.canvas.bbox("all")))
        self.canvas.bind("<Configure>", lambda event: self.canvas.itemconfigure(self.form_window, width=event.width))

        footer = ttk.Frame(self.root, padding=8)
        footer.grid(row=3, column=0, sticky="ew")
        ttk.Button(footer, text="← Previous", command=self._previous).pack(side=LEFT)
        ttk.Button(footer, text="Next →", command=self._next).pack(side=LEFT, padx=(6, 16))
        ttk.Button(footer, text="Save draft as new file…", command=self._save_draft).pack(side=LEFT)
        ttk.Button(footer, text="Validate current turn", command=self._validate_current).pack(side=LEFT, padx=6)
        ttk.Button(footer, text="Submit 20 turns…", command=self._submit).pack(side=RIGHT)

    def _choose_package(self) -> None:
        path = filedialog.askopenfilename(
            title="Choose a pinned package or your saved draft",
            filetypes=(("JSON package", "*.json"), ("All files", "*.*")),
        )
        if not path:
            return
        try:
            candidate = json.loads(Path(path).read_text(encoding="utf-8"))
            if isinstance(candidate, dict) and candidate.get("schema_id") == "trafficlaw-qa-annotation-v2.1":
                self._resume_draft(candidate)
                return
            package, package_hash = load_calibration_package(path)
            self.package = package
            self.package_path = Path(path)
            self.submission = build_blank_submission(package, package_hash)
            self.index = 0
            self.reviewer_id.delete(0, END)
            self.reviewer_role.delete(0, END)
            self.package_status.configure(
                text=f"Pinned slot {package['reviewer_slot']} · 20 turns · SHA-256 {package_hash} · read-only input"
            )
            self._render_item()
        except (OSError, ValueError) as exc:
            messagebox.showerror("Package not accepted", str(exc), parent=self.root)

    def _resume_draft(self, draft: dict) -> None:
        slot = draft.get("package_slot")
        if slot not in ("A", "B"):
            raise ValueError("Draft does not identify a valid A/B package slot")
        source_path = filedialog.askopenfilename(
            title=f"Select the pinned input assigned to reviewer slot {slot}",
            filetypes=(("JSON package", "*.json"), ("All files", "*.*")),
        )
        if not source_path:
            raise ValueError("Select the assigned pinned package to verify this draft")
        package, package_hash = load_calibration_package(source_path)
        if package.get("reviewer_slot") != slot or package_hash != draft.get("calibration_package_sha256"):
            raise ValueError("Selected package does not match the draft's pinned A/B package")
        blank = build_blank_submission(package, package_hash)
        expected_ids = {item["opaque_id"] for item in blank["items"]}
        issues = validate_draft_structure(draft, expected_ids, blank["items"])
        if issues:
            raise ValueError("Draft is not safe to resume: " + "; ".join(issues[:5]))
        self.package = package
        self.package_path = Path(source_path)
        self.submission = draft
        self.index = next(
            (index for index, item in enumerate(draft["items"]) if item.get("review_status") == "NOT_STARTED"),
            0,
        )
        self.reviewer_id.delete(0, END)
        self.reviewer_id.insert(0, draft.get("reviewer", {}).get("reviewer_id", ""))
        self.reviewer_role.delete(0, END)
        self.reviewer_role.insert(0, draft.get("reviewer", {}).get("role", ""))
        self.package_status.configure(
            text=f"Resumed draft · pinned slot {slot} · 20 turns · SHA-256 {package_hash} · read-only input"
        )
        self._render_item()

    def _render_item(self) -> None:
        if self.submission is None:
            return
        item = self.submission["items"][self.index]
        self.progress.configure(
            text=(
                f"Turn {self.index + 1} of {len(self.submission['items'])} · opaque ID {item['opaque_id']} · "
                f"event ref {item['event_ref']} · turn {item['turn_number']} · revision {item['revision']}"
            )
        )
        for child in self.form.winfo_children():
            child.destroy()
        self.fact_widgets.clear()

        conversation = ttk.LabelFrame(self.form, text="Conversation visible through this turn only", padding=8)
        conversation.grid(row=0, column=0, sticky="ew", pady=(0, 8))
        conversation.columnconfigure(0, weight=1)
        for row, entry in enumerate(item["input"]["history"]):
            ttk.Label(conversation, text=f"{entry['utterance_ref']} · prior turn {entry['turn_number']}", foreground="#555").grid(row=row * 2, column=0, sticky="w")
            ttk.Label(conversation, text=entry["text"], wraplength=1180, justify="left").grid(row=row * 2 + 1, column=0, sticky="w", pady=(0, 5))
        current_row = len(item["input"]["history"]) * 2
        current = item["input"]["current"]
        ttk.Label(conversation, text=f"{current['utterance_ref']} · current turn {current['turn_number']}", foreground="#174a7e").grid(row=current_row, column=0, sticky="w")
        ttk.Label(conversation, text=current["text"], wraplength=1180, justify="left").grid(row=current_row + 1, column=0, sticky="w")

        facts_frame = ttk.LabelFrame(self.form, text="Fact-level labels", padding=8)
        facts_frame.grid(row=1, column=0, sticky="ew")
        facts_frame.columnconfigure(4, weight=1)
        headings = ("Slot", "Status", "Value", "Utterance refs", "Rationale", "Conflicting reports (JSON)")
        for column, heading in enumerate(headings):
            ttk.Label(facts_frame, text=heading, font=("Segoe UI", 9, "bold")).grid(row=0, column=column, sticky="w", padx=3, pady=(0, 5))
        for row_number, slot in enumerate(SLOT_NAMES, start=1):
            ttk.Label(facts_frame, text=slot).grid(row=row_number, column=0, sticky="w", padx=3, pady=3)
            status = ttk.Combobox(facts_frame, values=STATUS_VALUES, state="readonly", width=16)
            status.grid(row=row_number, column=1, sticky="ew", padx=3, pady=3)
            value_widget: tk.Widget
            if slot in SLOT_VALUES:
                value_widget = ttk.Combobox(facts_frame, values=sorted(SLOT_VALUES[slot]), width=22)
            else:
                value_widget = ttk.Entry(facts_frame, width=25)
            value_widget.grid(row=row_number, column=2, sticky="ew", padx=3, pady=3)
            refs = ttk.Entry(facts_frame, width=14)
            refs.grid(row=row_number, column=3, sticky="ew", padx=3, pady=3)
            rationale = ttk.Entry(facts_frame, width=28)
            rationale.grid(row=row_number, column=4, sticky="ew", padx=3, pady=3)
            conflict = ttk.Entry(facts_frame, width=34)
            conflict.grid(row=row_number, column=5, sticky="ew", padx=3, pady=3)
            self.fact_widgets[slot] = {
                "status": status,
                "value": value_widget,
                "refs": refs,
                "rationale": rationale,
                "conflict": conflict,
            }
            status.bind("<<ComboboxSelected>>", lambda _event, name=slot: self._sync_fact_states(name))
            self._fill_fact(slot, item["facts"][slot])
        ttk.Label(
            self.form,
            text="External verification is fixed to REPORTED_ONLY/UNASSESSED. Legal applicability, provisions, source evidence, expected action and answerability are locked.",
            wraplength=1180,
            foreground="#7a3e00",
        ).grid(row=2, column=0, sticky="w", pady=8)
        rationale_box = ttk.LabelFrame(self.form, text="Turn-level rationale", padding=6)
        rationale_box.grid(row=3, column=0, sticky="ew", pady=(0, 8))
        rationale_box.columnconfigure(0, weight=1)
        self.turn_rationale = tk.Text(rationale_box, height=3, wrap="word")
        self.turn_rationale.grid(row=0, column=0, sticky="ew")
        self.turn_rationale.insert("1.0", item.get("reviewer_rationale", ""))
        self.canvas.yview_moveto(0)

    def _fill_fact(self, slot: str, fact: dict) -> None:
        widgets = self.fact_widgets[slot]
        status_box = widgets["status"]
        value_widget = widgets["value"]
        status_box.set(fact.get("fact_status", "UNASSESSED"))
        value = fact.get("value")
        text_value = ", ".join(value) if isinstance(value, list) else ("" if value is None else str(value))
        value_widget.delete(0, END)
        value_widget.insert(0, text_value)
        widgets["refs"].delete(0, END)
        widgets["refs"].insert(0, ", ".join(fact.get("utterance_refs", [])))
        widgets["rationale"].delete(0, END)
        widgets["rationale"].insert(0, fact.get("rationale", ""))
        widgets["conflict"].delete(0, END)
        conflicts = fact.get("conflict_values", [])
        if conflicts:
            widgets["conflict"].insert(0, json.dumps(conflicts, ensure_ascii=False))
        self._sync_fact_states(slot)

    def _sync_fact_states(self, slot: str) -> None:
        widgets = self.fact_widgets.get(slot)
        if not widgets:
            return
        status = widgets["status"].get()
        value_state = "disabled" if status in {"UNASSESSED", "UNKNOWN", "CONFLICT", "NOT_APPLICABLE"} else "normal"
        if value_state == "disabled":
            widgets["value"].delete(0, END)
        widgets["value"].configure(state=value_state)
        if status != "CONFLICT":
            widgets["conflict"].delete(0, END)
        widgets["conflict"].configure(state="normal" if status == "CONFLICT" else "disabled")

    @staticmethod
    def _entry_text(widget: tk.Widget) -> str:
        return widget.get().strip()  # type: ignore[attr-defined]

    def _collect_current(self) -> None:
        if self.submission is None:
            return
        item = self.submission["items"][self.index]
        for slot, widgets in self.fact_widgets.items():
            status = widgets["status"].get()
            raw_value = self._entry_text(widgets["value"])
            refs = [part.strip() for part in self._entry_text(widgets["refs"]).split(",") if part.strip()]
            rationale = self._entry_text(widgets["rationale"])
            conflicts_raw = self._entry_text(widgets["conflict"])
            value: object = None
            conflicts: list[dict] = []
            if status == "KNOWN" and raw_value:
                value = [part.strip() for part in raw_value.split(",") if part.strip()] if slot == "missing_slots" else raw_value
            if status == "CONFLICT" and conflicts_raw:
                conflicts = json.loads(conflicts_raw)
            item["facts"][slot] = {
                "value": value,
                "fact_status": status,
                "conflict_values": conflicts,
                "utterance_refs": refs if status in {"KNOWN", "CONFLICT", "NOT_APPLICABLE"} else [],
                "external_verification": "REPORTED_ONLY" if status == "KNOWN" else "UNASSESSED",
                "rationale": rationale,
            }
        item["reviewer_rationale"] = self.turn_rationale.get("1.0", END).strip()
        item["review_status"] = "IN_PROGRESS" if any(
            fact["fact_status"] != "UNASSESSED" for fact in item["facts"].values()
        ) or item["reviewer_rationale"] else "NOT_STARTED"

    def _validate_current(self) -> None:
        try:
            self._collect_current()
        except (json.JSONDecodeError, TypeError) as exc:
            messagebox.showerror("Invalid conflict JSON", str(exc), parent=self.root)
            return
        assert self.submission is not None
        issues = validate_submission(self.submission)
        prefix = f"Turn {self.index + 1}: "
        item_issues = [issue for issue in issues if issue.startswith(f"items[{self.index}]")]
        if item_issues:
            messagebox.showwarning("Current turn needs attention", prefix + "\n".join(item_issues), parent=self.root)
        else:
            messagebox.showinfo("Current turn valid", prefix + "Schema and fact-level checks pass. This is not legal approval.", parent=self.root)

    def _previous(self) -> None:
        if self.submission is None:
            return
        self._collect_current()
        self.index = max(0, self.index - 1)
        self._render_item()

    def _next(self) -> None:
        if self.submission is None:
            return
        try:
            self._collect_current()
        except (json.JSONDecodeError, TypeError) as exc:
            messagebox.showerror("Invalid conflict JSON", str(exc), parent=self.root)
            return
        self.index = min(len(self.submission["items"]) - 1, self.index + 1)
        self._render_item()

    def _choose_output_path(self, kind: str) -> Path | None:
        assert self.submission is not None
        path = filedialog.asksaveasfilename(
            title=f"Save {kind.lower()} as a new file",
            initialdir=str(Path.home() / "Documents"),
            initialfile=_default_output_name(self.submission, kind.lower()),
            defaultextension=".json",
            filetypes=(("JSON export", "*.json"),),
        )
        return Path(path) if path else None

    def _save_draft(self) -> None:
        if self.submission is None:
            messagebox.showwarning("No package", "Load a pinned A/B package first.", parent=self.root)
            return
        try:
            self._collect_current()
        except (json.JSONDecodeError, TypeError) as exc:
            messagebox.showerror("Invalid conflict JSON", str(exc), parent=self.root)
            return
        self.submission["submission_status"] = "DRAFT"
        self.submission["reviewer"] = {"reviewer_id": self.reviewer_id.get().strip(), "role": self.reviewer_role.get().strip()}
        for item in self.submission["items"]:
            if item["review_status"] == "SUBMITTED":
                item["review_status"] = "IN_PROGRESS"
        issues = validate_submission(self.submission)
        path = self._choose_output_path("DRAFT")
        if path is None:
            return
        try:
            write_json_exclusive(path, self.submission)
        except (OSError, FileExistsError) as exc:
            messagebox.showerror("Draft not saved", f"No file was overwritten. Choose a new filename.\n{exc}", parent=self.root)
            return
        detail = "Draft saved as a new file."
        if issues:
            detail += f"\nThere are {len(issues)} validation issue(s) to resolve before submission."
        messagebox.showinfo("Draft saved", detail, parent=self.root)

    def _submit(self) -> None:
        if self.submission is None:
            messagebox.showwarning("No package", "Load a pinned A/B package first.", parent=self.root)
            return
        try:
            self._collect_current()
        except (json.JSONDecodeError, TypeError) as exc:
            messagebox.showerror("Invalid conflict JSON", str(exc), parent=self.root)
            return
        self.submission["submission_status"] = "SUBMITTED"
        self.submission["reviewer"] = {"reviewer_id": self.reviewer_id.get().strip(), "role": self.reviewer_role.get().strip()}
        for item in self.submission["items"]:
            item["review_status"] = "SUBMITTED"
        issues = validate_submission(
            self.submission,
            require_full_cohort=True,
            source_package_path=self.package_path,
        )
        if issues:
            messagebox.showerror("Submission blocked by validation", "\n".join(issues[:20]), parent=self.root)
            return
        if not messagebox.askyesno(
            "Submit annotation",
            "Submit this 20-turn fact-level export as a new immutable file?\n\nThis does not create Human Gold or legal/source approval.",
            parent=self.root,
        ):
            return
        path = self._choose_output_path("SUBMITTED")
        if path is None:
            return
        try:
            write_json_exclusive(path, self.submission)
        except (OSError, FileExistsError) as exc:
            messagebox.showerror("Submission not saved", f"No file was overwritten. Choose a new filename.\n{exc}", parent=self.root)
            return
        messagebox.showinfo("Submitted", f"Submitted export created:\n{path}\n\nKeep this file separate from the other reviewer until both submit.", parent=self.root)


def main() -> int:
    args = _parse_cli()
    if args.check_package or args.preview or args.validate_export:
        return _run_cli(args)
    root = tk.Tk()
    AnnotationWindow(root)
    root.mainloop()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
