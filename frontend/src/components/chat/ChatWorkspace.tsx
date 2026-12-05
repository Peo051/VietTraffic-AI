import { useEffect, useRef } from "react";
import { useChatActions } from "../../hooks/useChatActions";
import { useConversationDetail } from "../../hooks/useConversations";
import {
  EMPTY_CONVERSATION_STATE,
  NEW_CONVERSATION_KEY,
  useAppStore,
} from "../../stores/appStore";
import { EvidenceDrawer } from "../citations/EvidenceDrawer";
import { ErrorState, Skeleton } from "../ui/Primitives";
import { ChatComposer } from "./ChatComposer";
import { BlockedCard, UserMessage } from "./MessageCards";
import { WelcomeState } from "./WelcomeState";

export interface ChatWorkspaceProps {
  onSessionExpired: (epoch: number) => void;
}

export function ChatWorkspace({ onSessionExpired }: ChatWorkspaceProps) {
  const activeConversationId = useAppStore((s) => s.activeConversationId);
  const convKey = activeConversationId ?? NEW_CONVERSATION_KEY;
  const convState = useAppStore(
    (s) => s.conversationStates[convKey] ?? EMPTY_CONVERSATION_STATE,
  );
  const setDraft = useAppStore((s) => s.setDraft);
  const evidenceOpen = useAppStore((s) => s.evidenceOpen);
  const evidenceCitations = useAppStore((s) => s.evidenceCitations);
  const closeEvidence = useAppStore((s) => s.closeEvidence);

  const detailQuery = useConversationDetail(activeConversationId, onSessionExpired);
  const { submitChatTurn, retryPendingMessage, dismissConversationError } =
    useChatActions(onSessionExpired);

  const bottomRef = useRef<HTMLDivElement>(null);

  const serverMessages = detailQuery.data?.messages ?? [];
  const hasAnyContent =
    serverMessages.length > 0 ||
    Boolean(convState.pendingMessage) ||
    Boolean(convState.lastBlockedNotice);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [serverMessages.length, convState.pendingMessage?.message_id, convState.lastBlockedNotice?.messageId]);

  const handleSelectSuggestion = (question: string) => {
    setDraft(convKey, question);
    const input = document.getElementById("chat-composer-input");
    input?.focus();
  };

  return (
    <div className="workspace-body">
      <main id="main-content" className="chat-main" aria-label="Không gian hỏi đáp">
        <div className="chat-scroll">
          <div className="chat-container">
            {activeConversationId && detailQuery.isLoading ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }} aria-busy="true">
                <Skeleton width="65%" height={42} />
                <Skeleton width="85%" height={72} />
                <Skeleton width="55%" height={42} />
              </div>
            ) : activeConversationId && detailQuery.isError ? (
              <ErrorState
                message={detailQuery.error.message || "Không thể tải nội dung hội thoại."}
                onRetry={() => void detailQuery.refetch()}
              />
            ) : !hasAnyContent ? (
              <WelcomeState onSelectQuestion={handleSelectSuggestion} />
            ) : (
              <>
                {serverMessages.map((msg) => (
                  <UserMessage
                    key={msg.message_id}
                    content={msg.text}
                    createdAt={msg.created_at}
                    lifecycleStatus="saved"
                  />
                ))}

                {convState.pendingMessage ? (
                  <UserMessage
                    content={convState.pendingMessage.text}
                    lifecycleStatus={
                      convState.status === "retryable_error"
                        ? "waiting_retry"
                        : convState.status === "correctable_error"
                          ? "correctable_error"
                          : convState.status === "terminal_error"
                            ? "terminal_error"
                            : "sending"
                    }
                  />
                ) : null}

                {convState.lastBlockedNotice ? (
                  <BlockedCard
                    key={convState.lastBlockedNotice.messageId}
                    text={convState.lastBlockedNotice.text}
                  />
                ) : null}

                {serverMessages.length > 0 &&
                !convState.lastBlockedNotice &&
                !convState.pendingMessage ? (
                  <div className="history-restriction-note" role="status" data-testid="history-restriction-note">
                    Các câu hỏi trên đã được lưu trong lịch sử hội thoại. Chức năng trả lời pháp lý hiện chưa được kích hoạt nên không có phản hồi AI đang được tạo.
                  </div>
                ) : null}
              </>
            )}
            <div ref={bottomRef} />
          </div>
        </div>

        <ChatComposer
          state={convState}
          onDraftChange={(text) => setDraft(convKey, text)}
          onSubmit={(text) => void submitChatTurn({ text })}
          onRetry={() => void retryPendingMessage()}
          onDismissError={dismissConversationError}
        />
      </main>

      <EvidenceDrawer open={evidenceOpen} citations={evidenceCitations} onClose={closeEvidence} />
    </div>
  );
}
