import { useQuery } from "@tanstack/react-query";
import { apiClient } from "../services/apiClient";
import { useAppStore } from "../stores/appStore";
import type { ConversationDetail, ConversationSummary } from "../schemas/api";

export function conversationsQueryKey(username: string | null, authEpoch: number) {
  return ["conversations", username, authEpoch] as const;
}

export function conversationDetailQueryKey(
  username: string | null,
  authEpoch: number,
  conversationId: string | null,
) {
  return ["conversation", username, authEpoch, conversationId] as const;
}

export function useConversationsList(onSessionExpired: (epoch: number) => void) {
  const authStatus = useAppStore((s) => s.authStatus);
  const username = useAppStore((s) => s.username);
  const authEpoch = useAppStore((s) => s.authEpoch);

  return useQuery<ConversationSummary[], Error>({
    queryKey: conversationsQueryKey(username, authEpoch),
    enabled: authStatus === "authenticated" && Boolean(username),
    staleTime: 15_000,
    retry: false,
    queryFn: async ({ signal }) => {
      const store = useAppStore.getState();
      const epoch = store.authEpoch;
      const mergedController = new AbortController();
      const onAbort = () => mergedController.abort();
      signal.addEventListener("abort", onAbort, { once: true });
      store.authAbortController.signal.addEventListener("abort", onAbort, { once: true });

      try {
        const res = await apiClient.listConversations(mergedController.signal);
        if (res.aborted || useAppStore.getState().authEpoch !== epoch) {
          throw new Error("ABORTED");
        }
        if (res.status === 401) {
          onSessionExpired(epoch);
          throw new Error("AUTH_REQUIRED");
        }
        if (!res.ok || !res.data) {
          throw new Error(res.errorMessage ?? "Không thể tải danh sách hội thoại.");
        }
        return res.data;
      } finally {
        signal.removeEventListener("abort", onAbort);
        store.authAbortController.signal.removeEventListener("abort", onAbort);
      }
    },
  });
}

export function useConversationDetail(
  conversationId: string | null,
  onSessionExpired: (epoch: number) => void,
) {
  const authStatus = useAppStore((s) => s.authStatus);
  const username = useAppStore((s) => s.username);
  const authEpoch = useAppStore((s) => s.authEpoch);

  return useQuery<ConversationDetail, Error>({
    queryKey: conversationDetailQueryKey(username, authEpoch, conversationId),
    enabled: authStatus === "authenticated" && Boolean(username) && Boolean(conversationId),
    staleTime: 5_000,
    retry: false,
    queryFn: async ({ signal }) => {
      if (!conversationId) {
        throw new Error("NO_CONVERSATION");
      }
      const store = useAppStore.getState();
      const epoch = store.authEpoch;
      const mergedController = new AbortController();
      const onAbort = () => mergedController.abort();
      signal.addEventListener("abort", onAbort, { once: true });
      store.authAbortController.signal.addEventListener("abort", onAbort, { once: true });

      try {
        const res = await apiClient.getConversation(conversationId, mergedController.signal);
        if (res.aborted || useAppStore.getState().authEpoch !== epoch) {
          throw new Error("ABORTED");
        }
        if (res.status === 401) {
          onSessionExpired(epoch);
          throw new Error("AUTH_REQUIRED");
        }
        if (!res.ok || !res.data) {
          throw new Error(res.errorMessage ?? "Không thể tải chi tiết hội thoại.");
        }
        return res.data;
      } finally {
        signal.removeEventListener("abort", onAbort);
        store.authAbortController.signal.removeEventListener("abort", onAbort);
      }
    },
  });
}
