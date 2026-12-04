import React, { useEffect, useRef } from "react";
import { AlertCircle, Loader2, RotateCcw, Send, X } from "lucide-react";
import { MAX_MESSAGE_LENGTH } from "../../hooks/useChatActions";
import type { ConversationClientState } from "../../stores/appStore";
import { Button, IconButton } from "../ui/Primitives";

export interface ChatComposerProps {
  state: ConversationClientState;
  onDraftChange: (text: string) => void;
  onSubmit: (text: string) => void;
  onRetry: () => void;
  onDismissError: () => void;
}

export function ChatComposer({
  state,
  onDraftChange,
  onSubmit,
  onRetry,
  onDismissError,
}: ChatComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const isComposingRef = useRef(false);

  const isPending = state.status === "pending";
  const isRetryable = state.status === "retryable_error" && Boolean(state.pendingMessage);
  const isTerminal = state.status === "terminal_error";
  const charCount = state.draft.length;
  const isOverLimit = charCount > MAX_MESSAGE_LENGTH;
  const canSend = !isPending && !isRetryable && state.draft.trim().length > 0 && !isOverLimit;

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [state.draft]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!canSend) return;
    onSubmit(state.draft);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Vietnamese IME safety: never submit while composing diacritics
    if (e.nativeEvent.isComposing || isComposingRef.current || e.keyCode === 229) {
      return;
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div className="composer-dock">
      <div className="composer-inner">
        {state.errorMessage ? (
          <div
            className={`composer-banner ${state.status === "correctable_error" ? "composer-banner--warn" : ""}`}
            role="alert"
            data-testid="composer-error"
            data-error-state={state.status}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <AlertCircle size={16} aria-hidden="true" style={{ flexShrink: 0 }} />
              <span>{state.errorMessage}</span>
            </span>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              {isRetryable ? (
                <Button variant="secondary" size="sm" onClick={onRetry} data-testid="retry-message-btn">
                  <RotateCcw size={14} aria-hidden="true" />
                  Thử lại
                </Button>
              ) : null}
              <IconButton label="Đóng thông báo lỗi" onClick={onDismissError}>
                <X size={16} />
              </IconButton>
            </div>
          </div>
        ) : null}

        <form className="composer-box" onSubmit={handleSubmit}>
          <label htmlFor="chat-composer-input" className="sr-only">
            Nhập câu hỏi pháp luật giao thông
          </label>
          <textarea
            id="chat-composer-input"
            ref={textareaRef}
            rows={1}
            className="composer-textarea"
            placeholder={
              isRetryable
                ? "Tin nhắn đang chờ thử lại với cùng mã tin nhắn..."
                : "Nhập câu hỏi về Luật Trật tự, an toàn giao thông đường bộ..."
            }
            value={state.draft}
            disabled={isPending || isRetryable}
            onChange={(e) => onDraftChange(e.target.value)}
            onCompositionStart={() => {
              isComposingRef.current = true;
            }}
            onCompositionEnd={() => {
              isComposingRef.current = false;
            }}
            onKeyDown={handleKeyDown}
            aria-invalid={isOverLimit || isTerminal || state.status === "correctable_error"}
          />
          <button
            type="submit"
            className="composer-send"
            disabled={!canSend}
            aria-label={isPending ? "Đang gửi câu hỏi" : "Gửi câu hỏi"}
            data-testid="send-chat-btn"
          >
            {isPending ? <Loader2 size={18} className="spin" aria-hidden="true" /> : <Send size={18} aria-hidden="true" />}
          </button>
        </form>

        <div className="composer-footer">
          <span>Enter để gửi • Shift + Enter để xuống dòng</span>
          <span className={isOverLimit ? "composer-count--over" : undefined} data-testid="char-counter">
            {charCount}/{MAX_MESSAGE_LENGTH}
          </span>
        </div>
      </div>
    </div>
  );
}
