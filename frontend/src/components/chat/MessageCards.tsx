import { AlertTriangle, BookOpen, Check, Copy, HelpCircle, Info, ShieldAlert } from "lucide-react";
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import type { LegalCitation } from "../../schemas/api";
import { Badge, Button } from "../ui/Primitives";
import { isSafeCitationUrl } from "../../utils/validators";

function formatTime(epochSec?: number): string | null {
  if (typeof epochSec !== "number" || !Number.isFinite(epochSec)) return null;
  const date = new Date(epochSec < 1e12 ? epochSec * 1000 : epochSec);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
}

export type MessageLifecycleStatus =
  | "sending"
  | "saved"
  | "waiting_retry"
  | "correctable_error"
  | "terminal_error";

const LIFECYCLE_LABELS: Record<MessageLifecycleStatus, string> = {
  sending: "Đang gửi...",
  saved: "Đã lưu",
  waiting_retry: "Đang chờ thử lại",
  correctable_error: "Cần chỉnh sửa",
  terminal_error: "Không thể gửi",
};

export function UserMessage({
  content,
  createdAt,
  lifecycleStatus = "saved",
}: {
  content: string;
  createdAt?: number;
  lifecycleStatus?: MessageLifecycleStatus;
}) {
  const timeLabel = formatTime(createdAt);
  const isWarn = lifecycleStatus === "waiting_retry" || lifecycleStatus === "correctable_error";
  const isError = lifecycleStatus === "terminal_error";
  return (
    <div
      className="msg-row msg-row--user"
      data-testid="user-message"
      data-lifecycle={lifecycleStatus}
    >
      <div className="msg-bubble--user">{content}</div>
      <div className="msg-meta">
        <span
          className={
            isError
              ? "msg-meta__status msg-meta__status--error"
              : isWarn
                ? "msg-meta__status msg-meta__status--warn"
                : "msg-meta__status"
          }
          data-testid="user-message-status"
        >
          {LIFECYCLE_LABELS[lifecycleStatus]}
        </span>
        {timeLabel ? <span>• {timeLabel}</span> : null}
      </div>
    </div>
  );
}

export function BlockedCard({ text }: { text: string }) {
  return (
    <div className="msg-row msg-row--assistant" data-testid="blocked-card">
      <article className="msg-card msg-card--blocked" role="status">
        <div className="msg-card__header">
          <h3 className="msg-card__title">
            <ShieldAlert size={17} aria-hidden="true" />
            Câu hỏi đã được lưu — Trả lời pháp lý đang khóa
          </h3>
          <Badge tone="warn">LEGAL_ANSWER_BLOCKED</Badge>
        </div>
        <div className="msg-card__body">{text}</div>
      </article>
    </div>
  );
}

/**
 * Reusable future-contract & isolated-test component for authorized legal ANSWER responses.
 * Uses react-markdown WITHOUT rehype-raw so raw HTML/script is never executed.
 */
export function AssistantMessage({
  markdown,
  citations = [],
  onOpenEvidence,
}: {
  markdown: string;
  citations?: LegalCitation[];
  onOpenEvidence?: (citations: LegalCitation[]) => void;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  return (
    <div className="msg-row msg-row--assistant" data-testid="assistant-message">
      <article className="msg-card">
        <div className="msg-card__header">
          <h3 className="msg-card__title">NeuroLex</h3>
          <Badge tone="info">Trả lời pháp lý</Badge>
        </div>
        <div className="msg-card__body">
          <ReactMarkdown
            urlTransform={(url) => (isSafeCitationUrl(url) ? url : "")}
            components={{
              a: ({ href, children }) =>
                href ? (
                  <a href={href} target="_blank" rel="noopener noreferrer">
                    {children}
                  </a>
                ) : (
                  <span>{children}</span>
                ),
            }}
          >
            {markdown}
          </ReactMarkdown>
        </div>
        <div className="msg-card__actions">
          {citations.length > 0 && onOpenEvidence ? (
            <Button variant="secondary" size="sm" onClick={() => onOpenEvidence(citations)}>
              <BookOpen size={14} aria-hidden="true" />
              Xem {citations.length} căn cứ pháp lý
            </Button>
          ) : null}
          <Button variant="ghost" size="sm" onClick={handleCopy}>
            {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
            {copied ? "Đã sao chép" : "Sao chép"}
          </Button>
        </div>
      </article>
    </div>
  );
}

/**
 * Reusable component for future ASK_FOLLOWUP contract & isolated component tests.
 */
export function FollowUpCard({
  prompt,
  questions,
}: {
  prompt: string;
  questions: string[];
}) {
  return (
    <div className="msg-row msg-row--assistant" data-testid="followup-card">
      <article className="msg-card msg-card--followup">
        <div className="msg-card__header">
          <h3 className="msg-card__title">
            <HelpCircle size={17} aria-hidden="true" />
            Cần bổ sung thông tin để tra cứu chính xác
          </h3>
          <Badge tone="info">ASK_FOLLOWUP</Badge>
        </div>
        <div className="msg-card__body">
          <p>{prompt}</p>
          {questions.length > 0 ? (
            <ul className="followup-list">
              {questions.map((q, idx) => (
                <li key={idx}>{q}</li>
              ))}
            </ul>
          ) : null}
        </div>
      </article>
    </div>
  );
}

/**
 * Reusable component for future ABSTAIN contract & isolated component tests.
 */
export function AbstainCard({
  reason,
  guidance,
}: {
  reason: string;
  guidance?: string;
}) {
  return (
    <div className="msg-row msg-row--assistant" data-testid="abstain-card">
      <article className="msg-card msg-card--abstain">
        <div className="msg-card__header">
          <h3 className="msg-card__title">
            <Info size={17} aria-hidden="true" />
            Chưa đủ căn cứ để kết luận pháp lý
          </h3>
          <Badge tone="neutral">ABSTAIN</Badge>
        </div>
        <div className="msg-card__body">
          <p>{reason}</p>
          {guidance ? (
            <p>
              <AlertTriangle size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} aria-hidden="true" />
              {guidance}
            </p>
          ) : null}
        </div>
      </article>
    </div>
  );
}
