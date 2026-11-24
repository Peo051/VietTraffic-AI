"""Giao diện Tkinter cho công cụ gán nhãn hiệu chuẩn TrafficLaw-QA R01-A."""

from __future__ import annotations

import argparse
import json
import sys
import uuid
from datetime import datetime, timezone
from pathlib import Path
from tkinter import END, filedialog, messagebox, ttk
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
STATUS_LABELS = {
    "UNASSESSED": "Chưa đánh giá",
    "KNOWN": "Đã xác định",
    "UNKNOWN": "Chưa rõ",
    "CONFLICT": "Mâu thuẫn",
    "NOT_APPLICABLE": "Không áp dụng",
}
STATUS_FROM_LABEL = {label: value for value, label in STATUS_LABELS.items()}
SLOT_LABELS = {
    "intent": "Mục đích câu hỏi",
    "mode": "Loại câu hỏi",
    "event_date": "Ngày xảy ra sự việc",
    "vehicle_type": "Loại phương tiện",
    "signal_state": "Trạng thái tín hiệu đèn",
    "signal_applicability": "Tín hiệu có áp dụng cho phương tiện không?",
    "crossing_state": "Trạng thái qua vạch dừng",
    "actual_conduct": "Hành vi thực tế",
    "intended_direction": "Hướng di chuyển dự định",
    "missing_slots": "Thông tin còn thiếu",
}
ENUM_LABELS = {
    "intent": {
        "CASE_SPECIFIC": "Tình huống cụ thể",
        "GENERAL_RULE": "Hỏi quy định chung",
        "FACT_CORRECTION": "Đính chính dữ kiện",
        "OTHER": "Khác",
    },
    "mode": {
        "CASE_SPECIFIC": "Tình huống cá nhân",
        "GENERAL_INFORMATION": "Thông tin chung",
        "CORRECTION": "Đính chính",
        "OTHER": "Khác",
    },
    "vehicle_type": {
        "CAR": "Ô tô",
        "MOTORCYCLE": "Xe mô tô",
        "MOPED": "Xe gắn máy",
        "BICYCLE": "Xe đạp",
        "TRUCK": "Xe tải",
        "BUS": "Xe buýt",
        "OTHER": "Khác",
    },
    "signal_state": {
        "RED": "Đỏ",
        "YELLOW_STEADY": "Vàng thường",
        "YELLOW_FLASHING": "Vàng nhấp nháy",
        "GREEN": "Xanh",
        "OTHER": "Khác",
    },
    "signal_applicability": {
        "APPLIES": "Có áp dụng",
        "DOES_NOT_APPLY": "Không áp dụng",
    },
    "crossing_state": {
        "BEFORE_LINE": "Còn trước vạch",
        "ON_LINE": "Đang trên vạch",
        "CROSSED_DURING_YELLOW": "Đã qua khi đèn vàng",
        "CROSSED_DURING_RED": "Đã qua khi đèn đỏ",
        "NOT_CROSSED": "Chưa qua vạch",
        "OTHER": "Khác",
    },
    "actual_conduct": {
        "STOPPED_BEFORE_LINE": "Dừng trước vạch",
        "CROSSED_STOP_LINE": "Đi qua vạch dừng",
        "APPROACHED_LINE": "Tiến đến vạch",
        "NO_MOVEMENT_REPORTED": "Chưa khai báo di chuyển",
        "OTHER": "Khác",
    },
    "intended_direction": {
        "STRAIGHT": "Đi thẳng",
        "LEFT": "Rẽ trái",
        "RIGHT": "Rẽ phải",
        "U_TURN": "Quay đầu",
        "OTHER": "Khác",
    },
}
MISSING_SLOT_VALUES = tuple(slot for slot in SLOT_NAMES if slot != "missing_slots")
MISSING_SLOT_LABELS = {slot: SLOT_LABELS[slot] for slot in MISSING_SLOT_VALUES}
MISSING_SLOT_FROM_LABEL = {label: slot for slot, label in MISSING_SLOT_LABELS.items()}
TOOL_TITLE = "TrafficLaw-QA R01-A · Công cụ gán nhãn hiệu chuẩn"
PALETTE = {
    "blue": "#2563EB",
    "navy": "#163B66",
    "background": "#F1F5F9",
    "white": "#FFFFFF",
    "text": "#1E293B",
    "green": "#16A34A",
    "amber": "#D97706",
    "red": "#DC2626",
    "muted": "#64748B",
    "border": "#CBD5E1",
    "pale_blue": "#EFF6FF",
}


def _default_output_name(submission: dict, kind: str) -> str:
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    suffix = uuid.uuid4().hex[:8]
    return f"R01-{submission.get('package_slot', 'X')}-{kind}-{stamp}-{suffix}.json"


def _configure_cli_output() -> None:
    for stream in (sys.stdout, sys.stderr):
        reconfigure = getattr(stream, "reconfigure", None)
        if reconfigure is not None:
            reconfigure(encoding="utf-8", errors="backslashreplace")


def _parse_cli() -> argparse.Namespace:
    _configure_cli_output()
    parser = argparse.ArgumentParser(description=TOOL_TITLE)
    parser.add_argument("--check-package", metavar="PATH", help="kiểm tra gói đầu vào đã ghim, không hiển thị nhãn")
    parser.add_argument("--preview", metavar="PATH", help="xem trước một lượt đã ẩn danh")
    parser.add_argument("--validate-export", metavar="PATH", help="kiểm tra bản nháp hoặc bản nộp")
    parser.add_argument("--source-package", metavar="PATH", help="gói A/B đã ghim dùng để kiểm tra bản nộp")
    return parser.parse_args()


def _run_cli(args: argparse.Namespace) -> int:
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
        print(f"Số lượt hội thoại hiển thị: {len(preview['input']['history']) + 1}")
        for entry in preview["input"]["history"]:
            print(f"{entry['utterance_ref']} (lượt {entry['turn_number']}): {entry['text']}")
        current = preview["input"]["current"]
        print(f"{current['utterance_ref']} (lượt hiện tại {current['turn_number']}): {current['text']}")
        return 0
    if args.validate_export:
        try:
            payload = json.loads(Path(args.validate_export).read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            print(f"Không đọc được tệp xuất: {exc}", file=sys.stderr)
            return 2
        issues = validate_submission(payload, require_full_cohort=True, source_package_path=args.source_package)
        if issues:
            print("KHÔNG HỢP LỆ")
            for issue in issues:
                print(f"- {AnnotationWindow._translate_issue(issue)}")
            return 1
        print("HỢP LỆ — cấu trúc và kiểm tra dữ liệu đạt; đây không phải Human Gold hay phê duyệt pháp lý.")
        return 0
    return 2


class AnnotationWindow:
    def __init__(self, root: tk.Tk) -> None:
        self.root = root
        self.root.title(TOOL_TITLE)
        self.root.geometry("1366x768")
        self.root.minsize(1040, 680)
        self.package: dict | None = None
        self.package_path: Path | None = None
        self.submission: dict | None = None
        self.index = 0
        self.mode = "package"
        self.fact_widgets: dict[str, dict] = {}
        self._configure_style()
        self._build_shell()

    def _configure_style(self) -> None:
        self.root.configure(background=PALETTE["background"])
        style = ttk.Style(self.root)
        try:
            style.theme_use("clam")
        except tk.TclError:
            pass
        style.configure(".", font=("Segoe UI", 11), background=PALETTE["background"], foreground=PALETTE["text"])
        style.configure("TFrame", background=PALETTE["background"])
        style.configure("White.TFrame", background=PALETTE["white"])
        style.configure("TLabel", background=PALETTE["background"], foreground=PALETTE["text"])
        style.configure("White.TLabel", background=PALETTE["white"], foreground=PALETTE["text"])
        style.configure("Muted.TLabel", background=PALETTE["background"], foreground=PALETTE["muted"])
        style.configure("WhiteMuted.TLabel", background=PALETTE["white"], foreground=PALETTE["muted"])
        style.configure("Banner.TLabel", background=PALETTE["navy"], foreground=PALETTE["white"], padding=(10, 6))
        style.configure("Brand.TLabel", background=PALETTE["white"], foreground=PALETTE["blue"], font=("Segoe UI", 16, "bold"))
        style.configure("Section.TLabel", background=PALETTE["white"], foreground=PALETTE["navy"], font=("Segoe UI", 12, "bold"))
        style.configure("TButton", padding=(10, 7), font=("Segoe UI", 11))
        style.configure("Primary.TButton", background=PALETTE["blue"], foreground=PALETTE["white"], padding=(14, 8), font=("Segoe UI", 11, "bold"))
        style.map("Primary.TButton", background=[("disabled", "#94A3B8"), ("active", "#1D4ED8")])
        style.configure("TLabelFrame", background=PALETTE["white"], bordercolor=PALETTE["border"], relief="solid")
        style.configure("TLabelFrame.Label", background=PALETTE["white"], foreground=PALETTE["navy"], font=("Segoe UI", 11, "bold"))
        style.configure("TProgressbar", troughcolor="#E2E8F0", background=PALETTE["blue"], thickness=8)
        style.configure("TCombobox", padding=5)

    def _build_shell(self) -> None:
        self.root.columnconfigure(0, weight=1)
        self.root.rowconfigure(2, weight=1)

        header = ttk.Frame(self.root, style="White.TFrame", padding=(18, 10))
        header.grid(row=0, column=0, sticky="ew")
        header.columnconfigure(1, weight=1)
        ttk.Label(header, text="TRAFFICLAW-QA", style="Brand.TLabel").grid(row=0, column=0, sticky="w")
        ttk.Label(
            header,
            text="R01-A · Công cụ gán nhãn hiệu chuẩn ngoại tuyến",
            style="WhiteMuted.TLabel",
            padding=(14, 4),
        ).grid(row=0, column=1, sticky="w")
        ttk.Button(header, text="Trợ giúp", command=self._show_help).grid(row=0, column=2, sticky="e")
        ttk.Label(
            self.root,
            text="CHỈ DÙNG CHO HIỆU CHUẨN DỮ LIỆU TỔNG HỢP · KHÔNG TẠO HUMAN GOLD · KHÔNG PHÊ DUYỆT PHÁP LÝ",
            style="Banner.TLabel",
            anchor="center",
        ).grid(row=1, column=0, sticky="ew")
        self.main = ttk.Frame(self.root, padding=(16, 14))
        self.main.grid(row=2, column=0, sticky="nsew")
        self.main.columnconfigure(0, weight=1)
        self.main.rowconfigure(0, weight=1)
        self._build_welcome()
        self.workspace = None
        self.footer = ttk.Frame(self.root, padding=(12, 8), style="White.TFrame")
        self._build_footer()
        self.footer.grid(row=3, column=0, sticky="ew")
        self.footer.grid_remove()

    def _build_welcome(self) -> None:
        self.welcome = ttk.Frame(self.main, style="White.TFrame", padding=24)
        self.welcome.grid(row=0, column=0, sticky="nsew")
        self.welcome.columnconfigure(0, weight=1)
        self.welcome.columnconfigure(1, weight=1)
        self.welcome.rowconfigure(4, weight=1)

        ttk.Label(
            self.welcome,
            text="Bắt đầu phiên gán nhãn",
            style="Section.TLabel",
            font=("Segoe UI", 20, "bold"),
        ).grid(row=0, column=0, columnspan=2, sticky="w")
        ttk.Label(
            self.welcome,
            text=(
                "Đọc phần hội thoại đang hiển thị và ghi nhận dữ kiện được người dùng nói ra. "
                "Công cụ không xác minh sự thật, nguồn luật hoặc thẩm quyền của người đánh giá."
            ),
            style="White.TLabel",
            wraplength=1050,
            justify="left",
        ).grid(row=1, column=0, columnspan=2, sticky="w", pady=(8, 18))

        identity = ttk.LabelFrame(self.welcome, text="Thông tin người đánh giá", padding=14)
        identity.grid(row=2, column=0, sticky="nsew", padx=(0, 10))
        identity.columnconfigure(1, weight=1)
        ttk.Label(identity, text="Mã người đánh giá").grid(row=0, column=0, sticky="w", padx=(0, 10), pady=6)
        self.reviewer_id = ttk.Entry(identity)
        self.reviewer_id.grid(row=0, column=1, sticky="ew", pady=6)
        ttk.Label(identity, text="Vai trò được phân công").grid(row=1, column=0, sticky="w", padx=(0, 10), pady=6)
        self.reviewer_role = ttk.Entry(identity)
        self.reviewer_role.grid(row=1, column=1, sticky="ew", pady=6)
        ttk.Label(
            identity,
            text="Nhập thông tin theo phân công thực tế. Công cụ không điền sẵn, xác thực danh tính hoặc xác minh thẩm quyền.",
            style="WhiteMuted.TLabel",
            wraplength=500,
            justify="left",
        ).grid(row=2, column=0, columnspan=2, sticky="w", pady=(8, 0))
        self.identity_vars = (tk.StringVar(), tk.StringVar())
        self.reviewer_id.configure(textvariable=self.identity_vars[0])
        self.reviewer_role.configure(textvariable=self.identity_vars[1])
        for variable in self.identity_vars:
            variable.trace_add("write", self._update_start_state)

        source = ttk.LabelFrame(self.welcome, text="Gói hiệu chuẩn và tính toàn vẹn", padding=14)
        source.grid(row=2, column=1, sticky="nsew", padx=(10, 0))
        source.columnconfigure(0, weight=1)
        self.package_status = ttk.Label(
            source,
            text="Chưa tải gói. Hãy mở đúng gói A/B đã được ghim.",
            style="White.TLabel",
            wraplength=520,
            justify="left",
        )
        self.package_status.grid(row=0, column=0, sticky="ew", pady=(0, 8))
        self.integrity_status = ttk.Label(
            source,
            text="Trạng thái kiểm tra: chưa chạy",
            style="WhiteMuted.TLabel",
            wraplength=520,
            justify="left",
        )
        self.integrity_status.grid(row=1, column=0, sticky="ew", pady=(0, 10))
        controls = ttk.Frame(source, style="White.TFrame")
        controls.grid(row=2, column=0, sticky="w")
        ttk.Button(controls, text="Mở gói A/B", command=self._choose_package).pack(side="left", padx=(0, 6))
        ttk.Button(controls, text="Tiếp tục bản nháp", command=self._choose_draft).pack(side="left")
        ttk.Label(
            source,
            text="Tệp đầu vào chỉ đọc. Mọi bản nháp hoặc bản nộp được tạo ở đường dẫn mới; không ghi đè tệp có sẵn.",
            style="WhiteMuted.TLabel",
            wraplength=520,
            justify="left",
        ).grid(row=3, column=0, sticky="w", pady=(10, 0))

        bottom = ttk.Frame(self.welcome, style="White.TFrame")
        bottom.grid(row=3, column=0, columnspan=2, sticky="ew", pady=(18, 0))
        bottom.columnconfigure(0, weight=1)
        ttk.Label(
            bottom,
            text="Dữ liệu pháp lý, nhãn hành động, nguồn và mức độ trả lời luôn bị khóa theo hợp đồng hiện hành.",
            style="WhiteMuted.TLabel",
            wraplength=780,
        ).grid(row=0, column=0, sticky="w")
        self.start_button = ttk.Button(
            bottom,
            text="Bắt đầu gán nhãn",
            style="Primary.TButton",
            state="disabled",
            command=self._start_review,
        )
        self.start_button.grid(row=0, column=1, sticky="e", padx=(10, 0))
        self._update_start_state()

    def _build_footer(self) -> None:
        self.footer.columnconfigure(3, weight=1)
        self.previous_button = ttk.Button(self.footer, text="← Lượt trước", command=self._previous)
        self.previous_button.grid(row=0, column=0, sticky="w", padx=(0, 6))
        self.validate_button = ttk.Button(self.footer, text="Kiểm tra lượt này", command=self._validate_current)
        self.validate_button.grid(row=0, column=1, sticky="w", padx=6)
        self.next_button = ttk.Button(self.footer, text="Lượt tiếp →", command=self._next)
        self.next_button.grid(row=0, column=2, sticky="w", padx=6)
        ttk.Frame(self.footer, style="White.TFrame").grid(row=0, column=3, sticky="ew")
        self.save_button = ttk.Button(self.footer, text="Lưu bản nháp mới…", command=self._save_draft)
        self.save_button.grid(row=0, column=4, sticky="e", padx=6)
        self.submit_button = ttk.Button(
            self.footer,
            text="Nộp đủ 20 lượt…",
            style="Primary.TButton",
            command=self._submit,
        )
        self.submit_button.grid(row=0, column=5, sticky="e", padx=(6, 0))

    def _update_start_state(self, *_args) -> None:
        ready = (
            self.submission is not None
            and bool(self.identity_vars[0].get().strip())
            and bool(self.identity_vars[1].get().strip())
        )
        if hasattr(self, "start_button"):
            self.start_button.configure(state="normal" if ready else "disabled")
            self.start_button.configure(
                text="Tiếp tục bản nháp" if self.mode == "draft" else "Bắt đầu gán nhãn"
            )

    def _choose_package(self) -> None:
        path = filedialog.askopenfilename(
            title="Chọn gói hiệu chuẩn A/B",
            filetypes=(("Gói JSON", "*.json"), ("Tất cả tệp", "*.*")),
        )
        if not path:
            return
        try:
            package, package_hash = load_calibration_package(path)
            self.package = package
            self.package_path = Path(path)
            self.submission = build_blank_submission(package, package_hash)
            self.mode = "package"
            self.index = 0
            self.identity_vars[0].set("")
            self.identity_vars[1].set("")
            self._show_package_integrity(package, package_hash, "Gói hiệu chuẩn đã được kiểm tra")
            self._update_start_state()
        except (OSError, ValueError) as exc:
            self._show_open_error(exc, "Không mở được gói hiệu chuẩn")

    def _choose_draft(self) -> None:
        path = filedialog.askopenfilename(
            title="Chọn bản nháp cần tiếp tục",
            filetypes=(("Bản nháp JSON", "*.json"), ("Tất cả tệp", "*.*")),
        )
        if not path:
            return
        try:
            draft = json.loads(Path(path).read_text(encoding="utf-8"))
            if not isinstance(draft, dict):
                raise ValueError("draft is not an object")
            self._resume_draft(draft)
        except (OSError, json.JSONDecodeError, ValueError) as exc:
            self._show_open_error(exc, "Không mở được bản nháp")

    def _resume_draft(self, draft: dict) -> None:
        slot = draft.get("package_slot")
        if slot not in ("A", "B"):
            raise ValueError("draft slot")
        source_path = filedialog.askopenfilename(
            title=f"Chọn gói A/B đã ghim cho bản nháp ({slot})",
            filetypes=(("Gói JSON", "*.json"), ("Tất cả tệp", "*.*")),
        )
        if not source_path:
            raise ValueError("missing package")
        package, package_hash = load_calibration_package(source_path)
        if package.get("reviewer_slot") != slot or package_hash != draft.get("calibration_package_sha256"):
            raise ValueError("package mismatch")
        blank = build_blank_submission(package, package_hash)
        expected_ids = {item["opaque_id"] for item in blank["items"]}
        issues = validate_draft_structure(draft, expected_ids, blank["items"])
        if issues:
            raise ValueError("draft validation")
        self.package = package
        self.package_path = Path(source_path)
        self.submission = draft
        self.mode = "draft"
        not_started = next(
            (index for index, item in enumerate(draft["items"]) if item.get("review_status") == "NOT_STARTED"),
            None,
        )
        in_progress = next(
            (index for index, item in enumerate(draft["items"]) if item.get("review_status") == "IN_PROGRESS"),
            None,
        )
        self.index = not_started if not_started is not None else (in_progress if in_progress is not None else 0)
        # Reviewer identity is intentionally never restored from a saved draft.
        self.identity_vars[0].set("")
        self.identity_vars[1].set("")
        self._show_package_integrity(package, package_hash, "Bản nháp khớp với gói hiệu chuẩn đã ghim")
        self._update_start_state()

    def _show_package_integrity(self, package: dict, package_hash: str, heading: str) -> None:
        self.package_status.configure(
            text=f"{heading} · gói {package['reviewer_slot']} · {len(package['items'])} lượt gán nhãn"
        )
        self.integrity_status.configure(
            text=f"SHA-256 đã đối chiếu:\n{package_hash[:32]}\n{package_hash[32:]}\nĐầu vào ở chế độ chỉ đọc.",
            foreground=PALETTE["green"],
        )

    @staticmethod
    def _show_open_error(exc: Exception, title: str) -> None:
        # Keep low-level English validator text out of the reviewer-facing UI.
        detail = "Tệp không đúng định dạng, không khớp gói đã ghim hoặc không thể đọc. Hãy kiểm tra tệp được phân công."
        if isinstance(exc, OSError):
            detail = "Không thể đọc tệp. Hãy kiểm tra quyền truy cập và chọn lại tệp được phân công."
        messagebox.showerror(title, detail)

    def _start_review(self) -> None:
        if self.submission is None:
            return
        reviewer_id = self.identity_vars[0].get().strip()
        role = self.identity_vars[1].get().strip()
        if not reviewer_id or not role:
            messagebox.showwarning("Cần khai báo thông tin", "Nhập mã người đánh giá và vai trò được phân công để tiếp tục.")
            return
        self.submission["reviewer"] = {"reviewer_id": reviewer_id, "role": role}
        self.welcome.grid_remove()
        self._build_workspace()
        self.workspace.grid(row=0, column=0, sticky="nsew")
        self.footer.grid()
        self._render_item()

    def _build_workspace(self) -> None:
        self.workspace = ttk.Frame(self.main)
        self.workspace.columnconfigure(0, weight=1)
        self.workspace.rowconfigure(1, weight=1)
        status_bar = ttk.Frame(self.workspace, padding=(2, 0, 2, 10))
        status_bar.grid(row=0, column=0, sticky="ew")
        status_bar.columnconfigure(0, weight=1)
        self.progress_label = ttk.Label(status_bar, text="", font=("Segoe UI", 11, "bold"))
        self.progress_label.grid(row=0, column=0, sticky="w")
        self.review_identity_label = ttk.Label(status_bar, text="", style="Muted.TLabel")
        self.review_identity_label.grid(row=0, column=1, sticky="e", padx=(12, 0))
        self.progress_bar = ttk.Progressbar(status_bar, maximum=20, mode="determinate")
        self.progress_bar.grid(row=1, column=0, columnspan=2, sticky="ew", pady=(6, 0))

        self.panes = ttk.Frame(self.workspace)
        self.panes.grid(row=1, column=0, sticky="nsew")
        self.panes.columnconfigure(0, weight=2, uniform="workspace")
        self.panes.columnconfigure(1, weight=3, uniform="workspace")
        self.panes.rowconfigure(0, weight=1)
        left = ttk.Frame(self.panes, style="White.TFrame", padding=10)
        right = ttk.Frame(self.panes, style="White.TFrame", padding=(10, 8))
        left.columnconfigure(0, weight=1)
        left.rowconfigure(1, weight=1)
        right.columnconfigure(0, weight=1)
        right.rowconfigure(1, weight=1)
        left.grid(row=0, column=0, sticky="nsew", padx=(0, 4))
        right.grid(row=0, column=1, sticky="nsew", padx=(4, 0))
        ttk.Label(left, text="Hội thoại hiển thị đến lượt này", style="Section.TLabel").grid(
            row=0, column=0, sticky="w", pady=(0, 8)
        )
        transcript_frame = ttk.Frame(left, style="White.TFrame")
        transcript_frame.grid(row=1, column=0, sticky="nsew")
        transcript_frame.columnconfigure(0, weight=1)
        transcript_frame.rowconfigure(0, weight=1)
        self.transcript = tk.Text(
            transcript_frame,
            wrap="word",
            state="disabled",
            bg=PALETTE["white"],
            fg=PALETTE["text"],
            relief="flat",
            padx=8,
            pady=8,
            width=48,
            font=("Segoe UI", 11),
        )
        self.transcript.grid(row=0, column=0, sticky="nsew")
        transcript_scroll = ttk.Scrollbar(transcript_frame, orient="vertical", command=self.transcript.yview)
        transcript_scroll.grid(row=0, column=1, sticky="ns")
        self.transcript.configure(yscrollcommand=transcript_scroll.set)
        self.transcript.tag_configure("speaker", foreground=PALETTE["navy"], font=("Segoe UI", 10, "bold"))
        self.transcript.tag_configure("current", foreground=PALETTE["blue"], font=("Segoe UI", 10, "bold"))
        self.transcript.tag_configure("message", foreground=PALETTE["text"], spacing3=10)

        ttk.Label(right, text="Ghi nhận dữ kiện hội thoại", style="Section.TLabel").grid(
            row=0, column=0, sticky="w", pady=(0, 6)
        )
        self.form_canvas = tk.Canvas(right, highlightthickness=0, bg=PALETTE["white"], borderwidth=0)
        self.form_canvas.grid(row=1, column=0, sticky="nsew")
        form_scroll = ttk.Scrollbar(right, orient="vertical", command=self.form_canvas.yview)
        form_scroll.grid(row=1, column=1, sticky="ns")
        self.form_canvas.configure(yscrollcommand=form_scroll.set)
        self.form = ttk.Frame(self.form_canvas, style="White.TFrame", padding=(2, 0, 8, 4))
        self.form.columnconfigure(0, weight=1)
        self.form_window = self.form_canvas.create_window((0, 0), window=self.form, anchor="nw")
        self.form.bind("<Configure>", lambda _event: self.form_canvas.configure(scrollregion=self.form_canvas.bbox("all")))
        self.form_canvas.bind("<Configure>", lambda event: self.form_canvas.itemconfigure(self.form_window, width=event.width))
        self.form_canvas.bind("<Enter>", self._bind_mousewheel)
        self.form_canvas.bind("<Leave>", self._unbind_mousewheel)

    def _bind_mousewheel(self, _event: tk.Event) -> None:
        self.form_canvas.bind_all("<MouseWheel>", self._on_mousewheel)
        self.form_canvas.bind_all("<Button-4>", self._on_mousewheel_linux)
        self.form_canvas.bind_all("<Button-5>", self._on_mousewheel_linux)

    def _unbind_mousewheel(self, _event: tk.Event) -> None:
        self.form_canvas.unbind_all("<MouseWheel>")
        self.form_canvas.unbind_all("<Button-4>")
        self.form_canvas.unbind_all("<Button-5>")

    def _on_mousewheel(self, event: tk.Event) -> str:
        self.form_canvas.yview_scroll(int(-1 * (event.delta / 120)), "units")
        return "break"

    def _on_mousewheel_linux(self, event: tk.Event) -> str:
        self.form_canvas.yview_scroll(-1 if event.num == 4 else 1, "units")
        return "break"

    def _render_item(self) -> None:
        if self.submission is None or self.workspace is None:
            return
        item = self.submission["items"][self.index]
        total = len(self.submission["items"])
        turn_text = f"Lượt gán nhãn {self.index + 1}/{total} · lượt hội thoại {item['turn_number']} · lần sửa {item['revision']}"
        self.progress_label.configure(text=turn_text)
        reviewer = self.submission.get("reviewer", {})
        self.review_identity_label.configure(
            text=f"Người đánh giá: {reviewer.get('reviewer_id', '')} · {reviewer.get('role', '')}"
        )
        reviewed_count = sum(candidate.get("review_status") != "NOT_STARTED" for candidate in self.submission["items"])
        self.progress_bar.configure(value=reviewed_count)
        self.previous_button.configure(state="normal" if self.index > 0 else "disabled")
        self.next_button.configure(state="normal" if self.index < total - 1 else "disabled")
        self._render_transcript(item)
        for child in self.form.winfo_children():
            child.destroy()
        self.fact_widgets.clear()
        groups = (
            ("Nhận diện câu hỏi", ("intent", "mode")),
            ("Ngày và bối cảnh", ("event_date", "vehicle_type", "signal_state", "signal_applicability")),
            ("Vị trí và hành vi", ("crossing_state", "actual_conduct", "intended_direction")),
            ("Thông tin còn thiếu", ("missing_slots",)),
        )
        for group_row, (title, slots) in enumerate(groups):
            group = ttk.LabelFrame(self.form, text=title, padding=8)
            group.grid(row=group_row, column=0, sticky="ew", pady=(0, 8))
            group.columnconfigure(0, weight=1)
            group.columnconfigure(1, weight=1)
            for slot_index, slot in enumerate(slots):
                row, column = divmod(slot_index, 2)
                self._build_fact_card(group, slot, item["facts"][slot], row, column)

        locked = ttk.LabelFrame(self.form, text="Trường bị khóa theo giao thức", padding=10)
        locked.grid(row=len(groups), column=0, sticky="ew", pady=(0, 8))
        ttk.Label(
            locked,
            text=(
                "Hành động mong đợi, khả năng trả lời, áp dụng pháp luật, điều khoản liên quan, "
                "bằng chứng nguồn và mức độ sử dụng nguồn không thể được thay đổi tại đây."
            ),
            style="White.TLabel",
            wraplength=640,
            justify="left",
        ).grid(row=0, column=0, sticky="w")
        rationale_box = ttk.LabelFrame(self.form, text="Ghi chú của người đánh giá cho lượt này", padding=8)
        rationale_box.grid(row=len(groups) + 1, column=0, sticky="ew", pady=(0, 12))
        rationale_box.columnconfigure(0, weight=1)
        self.turn_rationale = tk.Text(
            rationale_box,
            height=3,
            wrap="word",
            font=("Segoe UI", 10),
            relief="solid",
            borderwidth=1,
        )
        self.turn_rationale.grid(row=0, column=0, sticky="ew")
        self.turn_rationale.insert("1.0", item.get("reviewer_rationale", ""))
        self.form_canvas.yview_moveto(0)

    def _render_transcript(self, item: dict) -> None:
        self.transcript.configure(state="normal")
        self.transcript.delete("1.0", END)
        for entry in item["input"]["history"]:
            self.transcript.insert(END, f"{entry['utterance_ref']} · lượt trước {entry['turn_number']}\n", "speaker")
            self.transcript.insert(END, f"{entry['text']}\n\n", "message")
        current = item["input"]["current"]
        self.transcript.insert(END, f"{current['utterance_ref']} · lượt hiện tại {current['turn_number']}\n", "current")
        self.transcript.insert(END, current["text"], "message")
        self.transcript.configure(state="disabled")
        self.transcript.yview_moveto(0)

    def _build_fact_card(self, parent: ttk.Widget, slot: str, fact: dict, row: int, column: int) -> None:
        card = ttk.LabelFrame(parent, text=SLOT_LABELS[slot], padding=8)
        card.grid(row=row, column=column, sticky="nsew", padx=4, pady=4)
        card.columnconfigure(0, weight=1)
        card.columnconfigure(1, weight=1)
        ttk.Label(card, text="Trạng thái").grid(row=0, column=0, sticky="w")
        status = ttk.Combobox(
            card,
            values=[STATUS_LABELS[value] for value in STATUS_VALUES],
            state="readonly",
            width=20,
        )
        status.grid(row=0, column=1, sticky="ew", padx=(6, 0))

        ttk.Label(card, text="Giá trị theo lời thoại").grid(row=1, column=0, columnspan=2, sticky="w", pady=(8, 3))
        value, value_kind, value_map = self._create_value_control(card, slot, height=4)
        value.grid(row=2, column=0, columnspan=2, sticky="ew")

        refs_frame = ttk.Frame(card, style="White.TFrame")
        refs_frame.grid(row=3, column=0, columnspan=2, sticky="ew", pady=(7, 0))
        refs_frame.columnconfigure(0, weight=1)
        ttk.Label(refs_frame, text="Tham chiếu lời thoại hiển thị", style="WhiteMuted.TLabel").grid(
            row=0, column=0, sticky="w"
        )
        refs_list = self._create_reference_list(refs_frame, self.submission["items"][self.index]["visible_utterance_refs"])
        refs_list.grid(row=1, column=0, sticky="ew", pady=(3, 0))

        conflicts_frame = ttk.LabelFrame(card, text="Các báo cáo đang mâu thuẫn", padding=6)
        conflicts_frame.grid(row=4, column=0, columnspan=2, sticky="ew", pady=(7, 0))
        conflicts_frame.columnconfigure(0, weight=1)
        conflict_headers = ttk.Frame(conflicts_frame, style="White.TFrame")
        conflict_headers.grid(row=0, column=0, sticky="ew")
        conflict_headers.columnconfigure(1, weight=1)
        ttk.Label(conflict_headers, text="Giá trị", style="WhiteMuted.TLabel").grid(row=0, column=1, sticky="w")
        ttk.Label(conflict_headers, text="Lượt thoại", style="WhiteMuted.TLabel").grid(row=0, column=2, sticky="w", padx=(5, 0))
        conflicts_list = ttk.Frame(conflicts_frame, style="White.TFrame")
        conflicts_list.grid(row=1, column=0, sticky="ew")
        conflicts_list.columnconfigure(0, weight=1)
        conflicts_list.columnconfigure(1, weight=1)
        conflict_add = ttk.Button(
            conflicts_frame,
            text="＋ Thêm báo cáo mâu thuẫn",
            command=lambda name=slot: self._add_conflict_row(name),
        )
        conflict_add.grid(row=2, column=0, sticky="w", pady=(5, 0))

        ttk.Label(card, text="Lý do hoặc ghi chú", style="WhiteMuted.TLabel").grid(
            row=5, column=0, columnspan=2, sticky="w", pady=(7, 2)
        )
        rationale = tk.Text(card, height=2, wrap="word", font=("Segoe UI", 10), relief="solid", borderwidth=1)
        rationale.grid(row=6, column=0, columnspan=2, sticky="ew")
        if slot == "event_date":
            ttk.Label(card, text="Định dạng ngày: YYYY-MM-DD", style="WhiteMuted.TLabel").grid(
                row=7, column=0, columnspan=2, sticky="w", pady=(3, 0)
            )

        self.fact_widgets[slot] = {
            "status": status,
            "value": value,
            "value_kind": value_kind,
            "value_map": value_map,
            "refs": refs_list,
            "refs_frame": refs_frame,
            "conflicts_frame": conflicts_frame,
            "conflicts_list": conflicts_list,
            "conflict_add": conflict_add,
            "conflict_rows": [],
            "rationale": rationale,
        }
        status.bind("<<ComboboxSelected>>", lambda _event, name=slot: self._sync_fact_states(name))
        self._fill_fact(slot, fact)

    def _create_value_control(
        self,
        parent: tk.Misc,
        slot: str,
        *,
        height: int = 3,
        initial: object = None,
        compact: bool = False,
    ) -> tuple[tk.Widget, str, dict[str, str]]:
        if slot in SLOT_VALUES:
            mapping = {ENUM_LABELS[slot].get(raw, raw): raw for raw in sorted(SLOT_VALUES[slot])}
            display = mapping.copy()
            if isinstance(initial, str) and initial not in mapping.values():
                missing_label = f"Giá trị chưa được hỗ trợ ({initial})"
                display[missing_label] = initial
            widget = ttk.Combobox(parent, values=list(display), state="readonly", width=12 if compact else 20)
            self._set_control_value(widget, slot, initial, "enum", display)
            return widget, "enum", display
        if slot == "missing_slots":
            frame = ttk.Frame(parent, style="White.TFrame")
            frame.columnconfigure(0, weight=1)
            listbox = tk.Listbox(
                frame,
                selectmode=tk.MULTIPLE,
                height=height,
                width=14 if compact else 30,
                exportselection=False,
                relief="solid",
                borderwidth=1,
                font=("Segoe UI", 10),
            )
            listbox.grid(row=0, column=0, sticky="ew")
            scroll = ttk.Scrollbar(frame, orient="vertical", command=listbox.yview)
            scroll.grid(row=0, column=1, sticky="ns")
            listbox.configure(yscrollcommand=scroll.set)
            mapping = dict(MISSING_SLOT_FROM_LABEL)
            raw_values = list(MISSING_SLOT_LABELS)
            for raw in raw_values:
                listbox.insert(END, MISSING_SLOT_LABELS[raw])
            if isinstance(initial, list):
                for raw in initial:
                    if raw not in mapping.values():
                        label = f"Giá trị chưa được hỗ trợ ({raw})"
                        mapping[label] = raw
                        raw_values.append(raw)
                        listbox.insert(END, label)
            self._set_control_value(listbox, slot, initial, "multiselect", mapping)
            return frame, "multiselect-frame", {"_child_listbox": listbox, **mapping}
        widget = ttk.Entry(parent, width=14 if compact else 24)
        if isinstance(initial, str):
            widget.insert(0, initial)
        return widget, "text", {}

    def _create_reference_list(self, parent: tk.Misc, visible_refs: list[str]) -> tk.Listbox:
        listbox = tk.Listbox(
            parent,
            selectmode=tk.MULTIPLE,
            height=min(max(len(visible_refs), 2), 3),
            exportselection=False,
            relief="solid",
            borderwidth=1,
            font=("Segoe UI", 10),
        )
        for ref in visible_refs:
            listbox.insert(END, ref)
        return listbox

    @staticmethod
    def _listbox_from_control(widget: tk.Widget, value_kind: str) -> tk.Listbox | None:
        if value_kind == "multiselect":
            return widget  # type: ignore[return-value]
        if value_kind == "multiselect-frame":
            return widget.winfo_children()[0]  # type: ignore[return-value]
        return None

    def _set_control_value(
        self,
        widget: tk.Widget,
        slot: str,
        value: object,
        value_kind: str,
        value_map: dict[str, str],
    ) -> None:
        if value_kind == "enum":
            raw = value if isinstance(value, str) else None
            label = next((display for display, candidate in value_map.items() if candidate == raw), "")
            widget.set(label)  # type: ignore[attr-defined]
        elif value_kind == "text" and isinstance(value, str):
            widget.insert(0, value)  # type: ignore[attr-defined]
        elif value_kind in {"multiselect", "multiselect-frame"}:
            listbox = self._listbox_from_control(widget, value_kind)
            if listbox is None:
                return
            selected = set(value) if isinstance(value, list) else set()
            for index, display in enumerate(listbox.get(0, END)):
                if value_map.get(display) in selected:
                    listbox.selection_set(index)

    def _get_control_value(self, control: dict, slot: str) -> object:
        widget = control["value"]
        kind = control["value_kind"]
        mapping = control["value_map"]
        if kind == "enum":
            label = widget.get()
            return mapping.get(label) if label else None
        if kind == "multiselect-frame":
            listbox = self._listbox_from_control(widget, kind)
            if listbox is None:
                return []
            return [mapping.get(listbox.get(index)) for index in listbox.curselection()]
        value = widget.get().strip()
        if slot == "missing_slots":
            return [part.strip() for part in value.split(",") if part.strip()] if value else []
        return value or None

    def _fill_fact(self, slot: str, fact: dict) -> None:
        control = self.fact_widgets[slot]
        status_raw = fact.get("fact_status", "UNASSESSED")
        control["status"].set(STATUS_LABELS.get(status_raw, STATUS_LABELS["UNASSESSED"]))
        self._set_value_for_slot(control, slot, fact.get("value"))
        refs = set(fact.get("utterance_refs", []))
        for index, visible_ref in enumerate(control["refs"].get(0, END)):
            if visible_ref in refs:
                control["refs"].selection_set(index)
        control["rationale"].insert("1.0", fact.get("rationale", ""))
        conflicts = fact.get("conflict_values", [])
        if status_raw == "CONFLICT" and not conflicts:
            conflicts = [{}, {}]
        self._replace_conflict_rows(slot, conflicts)
        self._sync_fact_states(slot)

    def _set_value_for_slot(self, control: dict, slot: str, value: object) -> None:
        widget = control["value"]
        kind = control["value_kind"]
        mapping = control["value_map"]
        if kind == "enum":
            raw = value if isinstance(value, str) else None
            if raw is not None and raw not in mapping.values():
                label = f"Giá trị chưa được hỗ trợ ({raw})"
                mapping[label] = raw
                widget.configure(values=list(mapping))
            self._set_control_value(widget, slot, value, kind, mapping)
        elif kind == "multiselect-frame":
            listbox = self._listbox_from_control(widget, kind)
            if listbox is None:
                return
            if isinstance(value, list):
                for raw in value:
                    if raw not in mapping.values():
                        label = f"Giá trị chưa được hỗ trợ ({raw})"
                        mapping[label] = raw
                        listbox.insert(END, label)
            self._set_control_value(widget, slot, value, kind, mapping)
        elif isinstance(value, str):
            widget.insert(0, value)

    def _sync_fact_states(self, slot: str) -> None:
        control = self.fact_widgets.get(slot)
        if not control:
            return
        status = STATUS_FROM_LABEL.get(control["status"].get(), "UNASSESSED")
        value = control["value"]
        kind = control["value_kind"]
        listbox = self._listbox_from_control(value, kind)
        if status == "KNOWN":
            if kind == "enum":
                value.configure(state="readonly")
            elif listbox is not None:
                listbox.configure(state=tk.NORMAL)
            else:
                value.configure(state="normal")
            control["refs_frame"].grid()
        else:
            if kind == "enum":
                value.set("")
                value.configure(state="disabled")
            elif listbox is not None:
                listbox.selection_clear(0, END)
                listbox.configure(state=tk.DISABLED)
            else:
                value.configure(state="normal")
                value.delete(0, END)
                value.configure(state="disabled")
            control["refs"].selection_clear(0, END)
            control["refs_frame"].grid_remove()
        if status == "CONFLICT":
            if not control["conflict_rows"]:
                self._replace_conflict_rows(slot, [{}, {}])
            control["conflicts_frame"].grid()
        else:
            control["conflicts_frame"].grid_remove()

    def _replace_conflict_rows(self, slot: str, rows: list[dict]) -> None:
        control = self.fact_widgets[slot]
        for child in control["conflicts_list"].winfo_children():
            child.destroy()
        control["conflict_rows"] = []
        for index, conflict in enumerate(rows[:10]):
            self._make_conflict_row(slot, conflict, index)
        control["conflict_add"].configure(
            state="disabled" if len(control["conflict_rows"]) >= 10 else "normal"
        )

    def _make_conflict_row(self, slot: str, conflict: dict, index: int) -> None:
        control = self.fact_widgets[slot]
        frame = ttk.Frame(control["conflicts_list"], style="White.TFrame")
        frame.grid(row=index, column=0, columnspan=2, sticky="ew", pady=3)
        frame.columnconfigure(1, weight=1)
        ttk.Label(frame, text=f"Báo cáo {index + 1}").grid(row=0, column=0, sticky="w", padx=(0, 5))
        value_widget, kind, value_map = self._create_value_control(
            frame,
            slot,
            height=2,
            initial=conflict.get("value"),
            compact=True,
        )
        value_widget.grid(row=0, column=1, sticky="ew")
        visible_refs = self.submission["items"][self.index]["visible_utterance_refs"]
        ref_box = ttk.Combobox(frame, values=visible_refs, state="readonly", width=7)
        ref_box.grid(row=0, column=2, sticky="ew", padx=(5, 0))
        initial_ref = conflict.get("utterance_ref", "")
        ref_box.set(initial_ref if initial_ref in visible_refs else "")
        row_data = {
            "frame": frame,
            "value": value_widget,
            "value_kind": kind,
            "value_map": value_map,
            "ref": ref_box,
        }
        control["conflict_rows"].append(row_data)
        ttk.Button(
            frame,
            text="Xóa",
            width=5,
            command=lambda name=slot, current=index: self._remove_conflict_row(name, current),
        ).grid(row=0, column=3, padx=(5, 0))

    def _add_conflict_row(self, slot: str) -> None:
        control = self.fact_widgets[slot]
        if len(control["conflict_rows"]) >= 10:
            return
        rows = [self._read_conflict_row(slot, row) for row in control["conflict_rows"]]
        rows.append({})
        self._replace_conflict_rows(slot, rows)

    def _remove_conflict_row(self, slot: str, index: int) -> None:
        control = self.fact_widgets[slot]
        rows = [self._read_conflict_row(slot, row) for row in control["conflict_rows"]]
        if 0 <= index < len(rows):
            rows.pop(index)
        self._replace_conflict_rows(slot, rows)

    def _read_conflict_row(self, slot: str, row: dict) -> dict:
        value = self._get_control_value(
            {
                "value": row["value"],
                "value_kind": row["value_kind"],
                "value_map": row["value_map"],
            },
            slot,
        )
        if value == []:
            value = None
        ref = row["ref"].get().strip()
        return {"value": value, "utterance_ref": ref}

    def _collect_current(self) -> None:
        if self.submission is None:
            return
        item = self.submission["items"][self.index]
        for slot, control in self.fact_widgets.items():
            status = STATUS_FROM_LABEL.get(control["status"].get(), "UNASSESSED")
            value: object = None
            refs: list[str] = []
            conflicts: list[dict] = []
            if status == "KNOWN":
                value = self._get_control_value(control, slot)
                refs = self._selected_refs(control["refs"])
            elif status == "CONFLICT":
                for row in control["conflict_rows"]:
                    entry = self._read_conflict_row(slot, row)
                    if entry["value"] is not None or entry["utterance_ref"]:
                        conflicts.append(entry)
                refs = list(dict.fromkeys(
                    entry["utterance_ref"] for entry in conflicts if entry["utterance_ref"]
                ))
            rationale = control["rationale"].get("1.0", END).strip()
            item["facts"][slot] = {
                "value": value,
                "fact_status": status,
                "conflict_values": conflicts,
                "utterance_refs": refs,
                "external_verification": "REPORTED_ONLY" if status == "KNOWN" else "UNASSESSED",
                "rationale": rationale,
            }
        item["reviewer_rationale"] = self.turn_rationale.get("1.0", END).strip()
        item["review_status"] = "IN_PROGRESS" if any(
            fact["fact_status"] != "UNASSESSED" for fact in item["facts"].values()
        ) or item["reviewer_rationale"] else "NOT_STARTED"

    @staticmethod
    def _selected_refs(listbox: tk.Listbox) -> list[str]:
        return [listbox.get(index) for index in listbox.curselection()]

    def _validate_current(self) -> None:
        self._collect_current()
        assert self.submission is not None
        issues = validate_submission(self.submission)
        item_issues = [issue for issue in issues if issue.startswith(f"items[{self.index}]")]
        if item_issues:
            messagebox.showwarning(
                "Lượt này cần được kiểm tra",
                "Hãy xem lại các mục sau:\n\n" + "\n".join(f"• {self._translate_issue(issue)}" for issue in item_issues),
                parent=self.root,
            )
        else:
            messagebox.showinfo(
                "Lượt này hợp lệ",
                "Cấu trúc và kiểm tra dữ kiện của lượt này đạt. Kết quả không phải phê duyệt pháp lý.",
                parent=self.root,
            )

    @staticmethod
    def _translate_issue(issue: str) -> str:
        path, _, detail = issue.partition(": ")
        slot = next((name for name in SLOT_NAMES if f".facts.{name}" in path), None)
        prefix = path
        if slot is not None:
            item_prefix = path.split(".facts.", 1)[0]
            index_text = item_prefix.removeprefix("items[").removesuffix("]")
            try:
                prefix = f"Lượt {int(index_text) + 1} · {SLOT_LABELS[slot]}"
            except ValueError:
                prefix = SLOT_LABELS[slot]
        translations = (
            ("KNOWN requires a non-null value", "Trạng thái “Đã xác định” cần có giá trị."),
            ("KNOWN requires at least one visible utterance reference", "Hãy chọn ít nhất một lượt thoại đang hiển thị làm căn cứ."),
            ("KNOWN cannot also contain conflict values", "Dữ kiện đã xác định không thể đồng thời có các báo cáo mâu thuẫn."),
            ("KNOWN dialogue facts must remain REPORTED_ONLY", "Dữ kiện hội thoại chỉ được ghi nhận là lời khai, chưa xác minh bên ngoài."),
            ("UNKNOWN requires null value", "Với trạng thái “Chưa rõ”, hãy để trống giá trị; không dùng giá trị phủ định."),
            ("UNKNOWN cannot contain conflict values", "Trạng thái “Chưa rõ” không thể đồng thời có các báo cáo mâu thuẫn."),
            ("CONFLICT requires null value", "Với trạng thái “Mâu thuẫn”, không chọn một báo cáo làm giá trị kết luận."),
            ("CONFLICT requires at least two conflicting values", "Cần ghi ít nhất hai báo cáo mâu thuẫn."),
            ("CONFLICT values must preserve at least two distinct reports", "Hai báo cáo mâu thuẫn phải có giá trị khác nhau."),
            ("each value needs a non-null value and visible utterance reference", "Mỗi báo cáo cần có giá trị và tham chiếu lượt thoại đang hiển thị."),
            ("NOT_APPLICABLE requires null value", "Với trạng thái “Không áp dụng”, hãy để trống giá trị."),
            ("NOT_APPLICABLE requires a rationale", "Hãy giải thích vì sao dữ kiện này không áp dụng."),
            ("UNASSESSED requires null value", "Trạng thái “Chưa đánh giá” không được có giá trị."),
            ("UNASSESSED must not claim supporting utterance references", "Bỏ tham chiếu lời thoại khi chưa đánh giá."),
            ("every utterance reference must be visible at this turn", "Chỉ được chọn tham chiếu xuất hiện trong hội thoại đang hiển thị."),
            ("event_date must be a real YYYY-MM-DD calendar date", "Nhập ngày có thật theo định dạng YYYY-MM-DD."),
            ("value is outside the controlled vocabulary", "Chọn một giá trị trong danh sách có sẵn."),
            ("missing_slots must contain only recognized slot names", "Chỉ chọn thông tin còn thiếu trong danh sách."),
            ("missing_slots cannot contain duplicates", "Không lặp lại cùng một thông tin còn thiếu."),
            ("only REPORTED_ONLY or UNASSESSED is allowed", "Trạng thái xác minh không phù hợp với dữ kiện hội thoại."),
            ("fact_status: unsupported status", "Chọn một trạng thái dữ kiện trong danh sách."),
            ("source_use_status", "Trạng thái sử dụng nguồn pháp luật đang bị khóa theo giao thức."),
            ("reviewer:", "Cần có mã người đánh giá và vai trò được phân công."),
            ("all items must be SUBMITTED", "Mọi lượt phải được kiểm tra trước khi nộp."),
            ("pinned calibration input unavailable", "Không truy cập được gói hiệu chuẩn đã ghim."),
            ("calibration_package_sha256", "Mã kiểm tra gói không khớp với đầu vào đã ghim."),
            ("schema", "Dữ liệu chưa đáp ứng cấu trúc yêu cầu của biểu mẫu."),
        )
        for needle, translated in translations:
            if needle in detail or needle in path:
                return f"{prefix}: {translated}"
        if detail:
            return f"{prefix}: Dữ liệu chưa đáp ứng quy tắc kiểm tra; hãy xem lại trạng thái, giá trị và tham chiếu."
        return f"{prefix}: Có dữ liệu cần được kiểm tra lại."

    def _previous(self) -> None:
        if self.submission is None:
            return
        self._collect_current()
        self.index = max(0, self.index - 1)
        self._render_item()

    def _next(self) -> None:
        if self.submission is None:
            return
        self._collect_current()
        self.index = min(len(self.submission["items"]) - 1, self.index + 1)
        self._render_item()

    def _choose_output_path(self, kind: str) -> Path | None:
        assert self.submission is not None
        path = filedialog.asksaveasfilename(
            title="Lưu tệp mới, không ghi đè dữ liệu hiện có",
            initialdir=str(Path.home() / "Documents"),
            initialfile=_default_output_name(self.submission, kind.lower()),
            defaultextension=".json",
            filetypes=(("Tệp JSON", "*.json"),),
        )
        return Path(path) if path else None

    def _save_draft(self) -> None:
        if self.submission is None:
            messagebox.showwarning("Chưa tải gói", "Hãy mở gói hiệu chuẩn A/B trước.")
            return
        self._collect_current()
        self.submission["submission_status"] = "DRAFT"
        self.submission["reviewer"] = {
            "reviewer_id": self.identity_vars[0].get().strip(),
            "role": self.identity_vars[1].get().strip(),
        }
        for item in self.submission["items"]:
            if item["review_status"] == "SUBMITTED":
                item["review_status"] = "IN_PROGRESS"
        issues = validate_submission(self.submission)
        path = self._choose_output_path("DRAFT")
        if path is None:
            return
        try:
            write_json_exclusive(path, self.submission)
        except (OSError, FileExistsError):
            messagebox.showerror(
                "Không lưu được bản nháp",
                "Tệp chưa bị ghi đè. Hãy chọn thư mục có thể ghi và một tên tệp mới.",
                parent=self.root,
            )
            return
        detail = "Bản nháp đã được lưu thành tệp mới."
        if issues:
            detail += f"\nCòn {len(issues)} mục cần xử lý trước khi nộp."
        messagebox.showinfo("Đã lưu bản nháp", detail, parent=self.root)

    def _submit(self) -> None:
        if self.submission is None:
            messagebox.showwarning("Chưa tải gói", "Hãy mở gói hiệu chuẩn A/B trước.")
            return
        self._collect_current()
        self.submission["submission_status"] = "SUBMITTED"
        self.submission["reviewer"] = {
            "reviewer_id": self.identity_vars[0].get().strip(),
            "role": self.identity_vars[1].get().strip(),
        }
        for item in self.submission["items"]:
            item["review_status"] = "SUBMITTED"
        issues = validate_submission(
            self.submission,
            require_full_cohort=True,
            source_package_path=self.package_path,
        )
        if issues:
            messagebox.showerror(
                "Chưa thể nộp",
                "Hãy khắc phục các mục sau trước khi nộp:\n\n"
                + "\n".join(f"• {self._translate_issue(issue)}" for issue in issues[:20]),
                parent=self.root,
            )
            return
        if not messagebox.askyesno(
            "Xác nhận nộp",
            "Tạo tệp gán nhãn bất biến cho đủ 20 lượt?\n\n"
            "Việc này không tạo Human Gold và không phê duyệt việc sử dụng nguồn pháp luật.",
            parent=self.root,
        ):
            return
        path = self._choose_output_path("SUBMITTED")
        if path is None:
            return
        try:
            write_json_exclusive(path, self.submission)
        except (OSError, FileExistsError):
            messagebox.showerror(
                "Không lưu được bản nộp",
                "Tệp chưa bị ghi đè. Hãy chọn thư mục có thể ghi và một tên tệp mới.",
                parent=self.root,
            )
            return
        messagebox.showinfo(
            "Đã tạo bản nộp",
            f"Tệp đã tạo:\n{path}\n\nGiữ riêng tệp này cho đến khi người đánh giá còn lại nộp xong.",
            parent=self.root,
        )

    def _show_help(self) -> None:
        window = tk.Toplevel(self.root)
        window.title("Hướng dẫn sử dụng")
        window.geometry("720x650")
        window.minsize(560, 480)
        window.transient(self.root)
        frame = ttk.Frame(window, padding=16)
        frame.pack(fill="both", expand=True)
        frame.columnconfigure(0, weight=1)
        frame.rowconfigure(1, weight=1)
        ttk.Label(frame, text="Hướng dẫn gán nhãn", style="Section.TLabel").grid(row=0, column=0, sticky="w")
        text = tk.Text(frame, wrap="word", font=("Segoe UI", 11), relief="solid", borderwidth=1, padx=10, pady=8)
        text.grid(row=1, column=0, sticky="nsew", pady=(10, 0))
        scroll = ttk.Scrollbar(frame, orient="vertical", command=text.yview)
        scroll.grid(row=1, column=1, sticky="ns", pady=(10, 0))
        text.configure(yscrollcommand=scroll.set)
        text.insert(
            "1.0",
            "1. Mở đúng gói A hoặc B được phân công. Khi tiếp tục bản nháp, phải chọn lại đúng gói đã ghim.\n\n"
            "2. Nhập mã người đánh giá và vai trò theo phân công thực tế. Công cụ không xác thực danh tính hoặc thẩm quyền; "
            "thông tin này phải được nhập lại sau khi mở bản nháp.\n\n"
            "3. Đọc toàn bộ phần hội thoại đang hiển thị. Chỉ gán nhãn theo nội dung lời thoại; không suy diễn dữ kiện "
            "và không dùng hướng di chuyển dự định làm bằng chứng cho hành vi đã xảy ra.\n\n"
            "4. Chọn trạng thái cho từng dữ kiện:\n"
            "• Đã xác định: có giá trị được nói ra và ít nhất một tham chiếu lời thoại hiển thị. Đây vẫn chỉ là lời khai "
            "(REPORTED_ONLY), chưa được xác minh bên ngoài.\n"
            "• Chưa rõ: không có giá trị; không ghi false hoặc một kết luận phủ định để thay cho chưa rõ.\n"
            "• Mâu thuẫn: ghi ít nhất hai báo cáo khác nhau, mỗi báo cáo gắn với một lượt thoại đang hiển thị.\n"
            "• Không áp dụng: để trống giá trị và nêu lý do.\n"
            "• Chưa đánh giá: chưa ghi giá trị, tham chiếu hoặc báo cáo mâu thuẫn.\n\n"
            "5. Mục “Thông tin còn thiếu” cho phép chọn nhiều dữ kiện. Các tham chiếu chỉ lấy từ lời thoại đang hiển thị; "
            "không thể chọn lượt trong tương lai.\n\n"
            "6. Lưu bản nháp sẽ tạo tệp mới và không ghi đè tệp cũ. Khi nộp, cả 20 lượt phải đạt kiểm tra cấu trúc.\n\n"
            "Giới hạn: công cụ không phê duyệt nội dung pháp lý, không cho phép sử dụng nguồn pháp luật, không xác định "
            "expected action, không tạo Human Gold và không tạo kết quả thực nghiệm. Các trường pháp lý và nguồn luôn bị khóa.",
        )
        text.configure(state="disabled")
        ttk.Button(frame, text="Đóng", command=window.destroy).grid(row=2, column=0, sticky="e", pady=(10, 0))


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
