import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { apiClient } from "../services/apiClient";
import {
  NEW_CONVERSATION_KEY,
  createEmptyConversationState,
  useAppStore,
} from "../stores/appStore";
import { normalizeConversationTitle } from "../utils/validators";
import { conversationDetailQueryKey, conversationsQueryKey } from "./useConversations";

function generateMessageId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export const MAX_MESSAGE_LENGTH = 4000;

export function useChatActions(onSessionExpired: (epoch: number) => void) {
  const queryClient = useQueryClient();

  const submitChatTurn = useCallback(
    async (opts: { text: string; reuseMessageId?: string }) => {
      const store = useAppStore.getState();
      if (store.authStatus !== "authenticated" || !store.username) {
        return;
      }

      const epoch = store.authEpoch;
      const username = store.username;
      const signal = store.authAbortController.signal;
      let convId = store.activeConversationId;
      const initialKey = convId ?? NEW_CONVERSATION_KEY;
      const currentState = store.conversationStates[initialKey] ?? createEmptyConversationState();

      // Prevent duplicate submission while a turn is already in flight
      if (currentState.status === "pending") {
        return;
      }

      const cleanedText = opts.text.trim();
      if (!cleanedText) {
        store.updateConversationState(initialKey, (prev) => ({
          ...prev,
          status: "correctable_error",
          errorCode: "EMPTY_MESSAGE",
          errorMessage: "Vui lòng nhập nội dung câu hỏi trước khi gửi.",
        }));
        return;
      }

      if (cleanedText.length > MAX_MESSAGE_LENGTH) {
        store.updateConversationState(initialKey, (prev) => ({
          ...prev,
          status: "correctable_error",
          errorCode: "MESSAGE_TOO_LONG",
          errorMessage: `Nội dung vượt quá giới hạn ${MAX_MESSAGE_LENGTH} ký tự (${cleanedText.length}/${MAX_MESSAGE_LENGTH}). Vui lòng rút gọn rồi gửi lại.`,
        }));
        return;
      }

      const messageId = opts.reuseMessageId ?? generateMessageId();

      // Transition to pending state
      store.updateConversationState(initialKey, (prev) => ({
        ...prev,
        status: "pending",
        draft: "",
        pendingMessage: { message_id: messageId, text: cleanedText },
        errorCode: null,
        errorMessage: null,
      }));

      // Step 1: Create server conversation if starting from new chat (no blind auto-retry)
      if (!convId) {
        const title = normalizeConversationTitle(cleanedText);
        const createRes = await apiClient.createConversation(title, signal);
        if (createRes.aborted || useAppStore.getState().authEpoch !== epoch) {
          return;
        }
        if (createRes.status === 401) {
          onSessionExpired(epoch);
          return;
        }
        if (!createRes.ok || !createRes.data) {
          const isTerminal = createRes.status === 403 || createRes.errorCode === "RESOURCE_LIMIT";
          const isCorrectable = createRes.status === 400;
          useAppStore.getState().updateConversationState(NEW_CONVERSATION_KEY, (prev) => ({
            ...prev,
            status: isTerminal ? "terminal_error" : isCorrectable ? "correctable_error" : "retryable_error",
            draft: cleanedText,
            pendingMessage: null,
            errorCode: createRes.errorCode ?? "CREATE_CONVERSATION_FAILED",
            errorMessage:
              createRes.status === 429 && createRes.errorCode === "RESOURCE_LIMIT"
                ? "Bạn đã đạt giới hạn 100 hội thoại. Vui lòng sử dụng lại hội thoại hiện có."
                : createRes.errorMessage ?? "Không thể tạo hội thoại mới. Vui lòng thử lại.",
          }));
          return;
        }

        convId = createRes.data.id;
        // PROD-FE-013: Only activate the newly created conversation if the user is still on New Chat
        const stillOnNewChat = useAppStore.getState().activeConversationId === null;
        useAppStore.getState().migrateNewConversationState(convId, stillOnNewChat);
        queryClient.setQueryData(conversationDetailQueryKey(username, epoch, convId), createRes.data);
        void queryClient.invalidateQueries({ queryKey: conversationsQueryKey(username, epoch) });
      }

      const targetConvId: string = convId;

      // Step 2: Send POST /api/v1/chat
      const publicAnswerAuthorized = useAppStore.getState().runtime.publicAnswer === "ready";
      const chatRes = await apiClient.sendChat(
        {
          conversation_id: targetConvId,
          message_id: messageId,
          message: cleanedText,
        },
        { signal, publicAnswerAuthorized },
      );

      if (chatRes.aborted || useAppStore.getState().authEpoch !== epoch) {
        return;
      }

      if (chatRes.status === 401) {
        onSessionExpired(epoch);
        return;
      }

      // Exact API v1.0.0 contract: HTTP 503 LEGAL_ANSWER_BLOCKED means user message IS persisted
      if (chatRes.status === 503 && chatRes.errorCode === "LEGAL_ANSWER_BLOCKED") {
        // Optimistically merge persisted user message into query cache so it never flickers
        queryClient.setQueryData(
          conversationDetailQueryKey(username, epoch, targetConvId),
          (prev: { id: string; title: string; created_at: number; updated_at: number; messages: Array<{ role: "user"; message_id: string; text: string; created_at: number }> } | undefined) => {
            if (!prev) return prev;
            if (prev.messages.some((m) => m.message_id === messageId)) return prev;
            const nowSec = Math.floor(Date.now() / 1000);
            return {
              ...prev,
              updated_at: nowSec,
              messages: [
                ...prev.messages,
                { role: "user", message_id: messageId, text: cleanedText, created_at: nowSec },
              ],
            };
          },
        );

        useAppStore.getState().updateConversationState(targetConvId, (prev) => ({
          ...prev,
          status: "ready",
          draft: "",
          pendingMessage: null,
          errorCode: null,
          errorMessage: null,
          lastBlockedNotice: {
            messageId,
            text: "Câu hỏi của bạn đã được lưu trong lịch sử hội thoại. Tuy nhiên, chức năng trả lời pháp lý công khai hiện chưa được cấp phép trên máy chủ (LEGAL_ANSWER_BLOCKED).",
            createdAt: Date.now(),
          },
        }));

        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: conversationDetailQueryKey(username, epoch, targetConvId),
          }),
          queryClient.invalidateQueries({
            queryKey: conversationsQueryKey(username, epoch),
          }),
        ]);
        return;
      }

      // PROD-FE-007: Unexpected HTTP 2xx legal answer when publicAnswer !== ready
      if (chatRes.errorCode === "UNEXPECTED_CHAT_CONTRACT") {
        useAppStore.getState().updateConversationState(targetConvId, (prev) => ({
          ...prev,
          status: "terminal_error",
          pendingMessage: null,
          errorCode: chatRes.errorCode,
          errorMessage: chatRes.errorMessage,
        }));
        return;
      }

      // PROD-FE-002: Correctable 400 / 409 -> restore editable draft and force a NEW message_id on next send
      if (chatRes.status === 400 || chatRes.status === 409) {
        const msg =
          chatRes.status === 409
            ? "Xung đột mã tin nhắn (MESSAGE_CONFLICT). Nội dung đã được khôi phục để bạn chỉnh sửa và gửi lại với mã mới."
            : chatRes.errorMessage ?? "Yêu cầu không hợp lệ (HTTP 400). Vui lòng chỉnh sửa nội dung và gửi lại.";
        useAppStore.getState().updateConversationState(targetConvId, (prev) => ({
          ...prev,
          status: "correctable_error",
          draft: cleanedText,
          pendingMessage: null,
          errorCode: chatRes.errorCode ?? (chatRes.status === 409 ? "MESSAGE_CONFLICT" : "INVALID_REQUEST"),
          errorMessage: msg,
        }));
        return;
      }

      // PROD-FE-002: Terminal 403 / 404 / 429 RESOURCE_LIMIT
      if (
        chatRes.status === 403 ||
        chatRes.status === 404 ||
        (chatRes.status === 429 && chatRes.errorCode === "RESOURCE_LIMIT")
      ) {
        const msg =
          chatRes.errorCode === "RESOURCE_LIMIT"
            ? "Hội thoại đã đạt giới hạn tối đa 200 tin nhắn. Vui lòng tạo hội thoại mới."
            : chatRes.status === 404
              ? "Không tìm thấy hội thoại này trên máy chủ."
              : chatRes.errorMessage ?? "Bạn không có quyền gửi tin nhắn trong hội thoại này.";
        useAppStore.getState().updateConversationState(targetConvId, (prev) => ({
          ...prev,
          status: "terminal_error",
          pendingMessage: null,
          errorCode: chatRes.errorCode ?? "TERMINAL_ERROR",
          errorMessage: msg,
        }));
        return;
      }

      // PROD-FE-002: Retryable transient errors (429 RATE_LIMITED, 503 RUNTIME_UNAVAILABLE, timeout, network)
      // Preserve exact pendingMessage.message_id for idempotent retry!
      if (chatRes.timedOut) {
        useAppStore.getState().setNetworkState("timeout");
      } else if (chatRes.status === 0) {
        useAppStore.getState().setNetworkState("offline");
      }

      useAppStore.getState().updateConversationState(targetConvId, (prev) => ({
        ...prev,
        status: "retryable_error",
        pendingMessage: { message_id: messageId, text: cleanedText },
        errorCode: chatRes.errorCode ?? "RETRYABLE_ERROR",
        errorMessage:
          chatRes.status === 429
            ? "Bạn gửi quá nhanh (RATE_LIMITED). Nhấn «Thử lại» để gửi lại cùng mã tin nhắn."
            : chatRes.errorMessage ?? "Tạm thời không thể gửi tin nhắn. Nhấn «Thử lại» để tiếp tục.",
      }));
    },
    [onSessionExpired, queryClient],
  );

  const retryPendingMessage = useCallback(async () => {
    const store = useAppStore.getState();
    const convKey = store.activeConversationId ?? NEW_CONVERSATION_KEY;
    const state = store.conversationStates[convKey];
    if (!state?.pendingMessage || state.status !== "retryable_error") {
      return;
    }
    await submitChatTurn({
      text: state.pendingMessage.text,
      reuseMessageId: state.pendingMessage.message_id,
    });
  }, [submitChatTurn]);

  const dismissConversationError = useCallback(() => {
    const store = useAppStore.getState();
    const convKey = store.activeConversationId ?? NEW_CONVERSATION_KEY;
    store.updateConversationState(convKey, (prev) => ({
      ...prev,
      status: "ready",
      pendingMessage: null,
      errorCode: null,
      errorMessage: null,
    }));
  }, []);

  return {
    submitChatTurn,
    retryPendingMessage,
    dismissConversationError,
  };
}
