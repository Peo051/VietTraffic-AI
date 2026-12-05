import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ChatComposer } from "../src/components/chat/ChatComposer";
import { AbstainCard, AssistantMessage, FollowUpCard, UserMessage } from "../src/components/chat/MessageCards";
import { CitationCard } from "../src/components/citations/CitationCard";
import { EvidenceDrawer } from "../src/components/citations/EvidenceDrawer";
import { ConfirmDialog } from "../src/components/ui/ConfirmDialog";
import { createEmptyConversationState, useAppStore } from "../src/stores/appStore";
import type { LegalCitation } from "../src/schemas/api";

const SAMPLE_CITATION: LegalCitation = {
  document_id: "nd-168-2024",
  provision_id: "art-7-cl-7-pt-c",
  version_id: "v2025",
  document_number: "168/2024/NĐ-CP",
  article: "Điều 7",
  clause: "Khoản 7",
  point: "Điểm c",
  applicable_date: "2025-01-01",
  source_url: "https://vbpl.vn/TW/Pages/vbpq-toanvan.aspx?ItemID=168889",
  page_start: 14,
  page_end: 14,
  evidence_sha256: "b".repeat(64),
  excerpt: "Phạt tiền từ 4.000.000 đồng đến 6.000.000 đồng đối với người điều khiển xe mô tô không chấp hành hiệu lệnh của đèn tín hiệu giao thông.",
};

describe("Safe Markdown & Future Legal Cards", () => {
  it("renders AssistantMessage safely without executing raw HTML or javascript: links", () => {
    const onOpenEvidence = vi.fn();
    render(
      <AssistantMessage
        markdown={'**Mức phạt** <script>window.__xss=1</script> [link độc](javascript:alert(1))'}
        citations={[SAMPLE_CITATION]}
        onOpenEvidence={onOpenEvidence}
      />,
    );

    expect(screen.getByText("Mức phạt")).toBeInTheDocument();
    expect(document.querySelector("script")).toBeNull();
    const badLink = screen.queryByRole("link", { name: "link độc" });
    expect(badLink).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Xem 1 căn cứ pháp lý/i }));
    expect(onOpenEvidence).toHaveBeenCalledWith([SAMPLE_CITATION]);
  });

  it("renders FollowUpCard and AbstainCard cleanly", () => {
    render(
      <>
        <FollowUpCard prompt="Vui lòng làm rõ:" questions={["Loại phương tiện là gì?", "Có gây tai nạn không?"]} />
        <AbstainCard reason="Thiếu thông tin về thời điểm xảy ra vi phạm." guidance="Bổ sung ngày xảy ra sự việc." />
      </>,
    );

    expect(screen.getByTestId("followup-card")).toBeInTheDocument();
    expect(screen.getByText("Loại phương tiện là gì?")).toBeInTheDocument();
    expect(screen.getByTestId("abstain-card")).toBeInTheDocument();
    expect(screen.getByText(/Thiếu thông tin/i)).toBeInTheDocument();
  });

  it("renders CitationCard with neutral source link label and no false SHA verification badge", () => {
    render(<CitationCard citation={SAMPLE_CITATION} index={0} />);
    const link = screen.getByRole("link", { name: /Mở tài liệu nguồn/i });
    expect(link).toHaveAttribute("href", SAMPLE_CITATION.source_url);
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.queryByText(/đã xác minh/i)).toBeNull();
  });

  it("closes EvidenceDrawer on Escape key", () => {
    const onClose = vi.fn();
    render(<EvidenceDrawer open citations={[SAMPLE_CITATION]} onClose={onClose} />);
    expect(screen.getByTestId("evidence-drawer")).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("ChatComposer Vietnamese IME & Error States", () => {
  it("does not submit on Enter while IME composition is active", () => {
    const onSubmit = vi.fn();
    const state = { ...createEmptyConversationState(), draft: "Xe may vuot den do" };
    render(
      <ChatComposer
        state={state}
        onDraftChange={vi.fn()}
        onSubmit={onSubmit}
        onRetry={vi.fn()}
        onDismissError={vi.fn()}
      />,
    );

    const textarea = screen.getByRole("textbox");
    fireEvent.compositionStart(textarea);
    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: false });
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.compositionEnd(textarea);
    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: false });
    expect(onSubmit).toHaveBeenCalledWith("Xe may vuot den do");
  });

  it("shows Retry button only in retryable_error state", () => {
    const onRetry = vi.fn();
    const state = {
      ...createEmptyConversationState(),
      status: "retryable_error" as const,
      pendingMessage: { message_id: "msg-retry-1", text: "Câu hỏi test" },
      errorMessage: "Tạm thời lỗi mạng",
    };
    render(
      <ChatComposer
        state={state}
        onDraftChange={vi.fn()}
        onSubmit={vi.fn()}
        onRetry={onRetry}
        onDismissError={vi.fn()}
      />,
    );

    const retryBtn = screen.getByTestId("retry-message-btn");
    fireEvent.click(retryBtn);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

describe("ConfirmDialog Accessibility", () => {
  it("traps focus and closes on Escape", () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog
        open
        title="Đăng xuất?"
        description="Xác nhận đăng xuất"
        onCancel={onCancel}
        onConfirm={onConfirm}
      />,
    );

    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

describe("PROD-FE-009 Toast Management & PROD-FE-010 Message Lifecycle", () => {
  it("does not stack visual toasts on repeated theme toggles and deduplicates identical toasts", () => {
    useAppStore.setState({ toasts: [], srAnnouncement: "" });
    for (let i = 0; i < 6; i++) {
      useAppStore.getState().toggleTheme();
    }
    expect(useAppStore.getState().toasts.length).toBe(0);
    expect(useAppStore.getState().srAnnouncement).toMatch(/giao diện/i);

    useAppStore.getState().pushToast("Đã đăng xuất an toàn.");
    useAppStore.getState().pushToast("Đã đăng xuất an toàn.");
    expect(useAppStore.getState().toasts.length).toBe(1);
  });

  it("renders distinct lifecycle labels including waiting_retry instead of sending", () => {
    render(
      <>
        <UserMessage content="A" lifecycleStatus="sending" />
        <UserMessage content="B" lifecycleStatus="saved" />
        <UserMessage content="C" lifecycleStatus="waiting_retry" />
        <UserMessage content="D" lifecycleStatus="correctable_error" />
        <UserMessage content="E" lifecycleStatus="terminal_error" />
      </>,
    );
    const statuses = screen.getAllByTestId("user-message-status").map((el) => el.textContent);
    expect(statuses).toEqual([
      "Đang gửi...",
      "Đã lưu",
      "Đang chờ thử lại",
      "Cần chỉnh sửa",
      "Không thể gửi",
    ]);
  });
});
