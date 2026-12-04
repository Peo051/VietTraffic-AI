import { useCallback, useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { apiClient } from "../services/apiClient";
import { useAppStore } from "../stores/appStore";

export function useAuthBootstrap() {
  const queryClient = useQueryClient();
  const bootedRef = useRef(false);

  const refreshHealth = useCallback(async () => {
    const [liveRes, readyRes] = await Promise.all([
      apiClient.getHealthLive(),
      apiClient.getHealthReady(),
    ]);

    const store = useAppStore.getState();
    if (liveRes.ok && liveRes.data) {
      store.setLiveStatus("yes");
    } else {
      store.setLiveStatus("no");
      if (liveRes.timedOut) {
        store.setNetworkState("timeout");
      } else if (liveRes.status === 0) {
        store.setNetworkState("offline");
      }
    }

    if (readyRes.data) {
      store.setReadiness(readyRes.data, false);
    } else if (readyRes.malformed) {
      store.setReadiness(null, true);
    } else {
      store.setReadiness(null, false);
    }
  }, []);

  const handleSessionExpired = useCallback(
    async (originEpoch: number) => {
      const store = useAppStore.getState();
      // PROD-FE-003: Stale 401 from a previous auth epoch must never invalidate a newer session
      if (store.authEpoch !== originEpoch) {
        return;
      }
      store.invalidateSession({ expired: true });
      await queryClient.cancelQueries();
      queryClient.clear();
    },
    [queryClient],
  );

  const checkSession = useCallback(async () => {
    const { authEpoch, authAbortController } = useAppStore.getState();
    const res = await apiClient.getSession(authAbortController.signal);
    if (res.aborted || useAppStore.getState().authEpoch !== authEpoch) {
      return;
    }

    if (res.ok && res.data) {
      useAppStore.getState().setAuthenticated(res.data.user.username);
      return;
    }

    if (res.status === 401) {
      useAppStore.getState().invalidateSession({ expired: false });
      queryClient.clear();
      return;
    }

    // Malformed 200 or network error -> fail closed to unauthenticated
    useAppStore.getState().invalidateSession({ expired: false });
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;
    void Promise.all([refreshHealth(), checkSession()]);
  }, [refreshHealth, checkSession]);

  const login = useCallback(
    async (username: string, password: string): Promise<{ ok: boolean; errorMessage: string | null }> => {
      const trimmedUser = username.trim();
      if (!trimmedUser || !password) {
        return { ok: false, errorMessage: "Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu." };
      }

      const res = await apiClient.login(trimmedUser, password);
      if (res.ok && res.data) {
        await queryClient.cancelQueries();
        queryClient.clear();
        useAppStore.getState().setAuthenticated(res.data.user.username);
        void refreshHealth();
        return { ok: true, errorMessage: null };
      }

      if (res.malformed) {
        return {
          ok: false,
          errorMessage: "Phản hồi đăng nhập từ máy chủ không đúng định dạng hợp đồng API v1.0.0.",
        };
      }
      if (res.status === 401 && res.errorCode === "INVALID_CREDENTIALS") {
        return { ok: false, errorMessage: "Tên đăng nhập hoặc mật khẩu không đúng." };
      }
      if (res.status === 429) {
        return {
          ok: false,
          errorMessage: "Bạn đã thử đăng nhập quá nhiều lần. Vui lòng chờ một lát rồi thử lại.",
        };
      }
      if (res.timedOut) {
        return { ok: false, errorMessage: "Đăng nhập hết thời gian chờ. Vui lòng thử lại." };
      }
      if (res.status === 0) {
        return { ok: false, errorMessage: "Không thể kết nối tới máy chủ. Vui lòng kiểm tra mạng." };
      }
      return {
        ok: false,
        errorMessage: res.errorMessage ?? "Không thể đăng nhập lúc này. Vui lòng thử lại.",
      };
    },
    [queryClient, refreshHealth],
  );

  const logout = useCallback(async () => {
    // PROD-FE-003: Immediately invalidate client epoch and abort in-flight requests
    useAppStore.getState().invalidateSession({ expired: false });
    await queryClient.cancelQueries();
    queryClient.clear();
    // Best-effort server logout cookie clear
    await apiClient.logout();
    useAppStore.getState().pushToast("Đã đăng xuất an toàn.");
  }, [queryClient]);

  return {
    refreshHealth,
    login,
    logout,
    handleSessionExpired,
  };
}
