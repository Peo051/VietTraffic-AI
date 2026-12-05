import { useCallback, useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { apiClient } from "../services/apiClient";
import {
  clearPendingLogoutMarker,
  readPendingLogoutMarker,
  useAppStore,
} from "../stores/appStore";

export interface LogoutResult {
  serverConfirmed: boolean;
  warningMessage: string | null;
}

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
      // PROD-FE-003 / PROD-FE-012: Stale 401 from an older auth epoch must never invalidate a newer session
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
    // PROD-FE-012 Case H: If a previous logout was not confirmed by the server,
    // fail closed across reload and NEVER restore the previous account's workspace.
    if (readPendingLogoutMarker()) {
      const store = useAppStore.getState();
      store.finishAuthTransition(
        store.authEpoch,
        "Phiên đăng xuất trước chưa được xác nhận thu hồi trên máy chủ. Vui lòng thử thu hồi phiên máy chủ trước khi đăng nhập lại.",
      );
      queryClient.clear();
      return;
    }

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
      clearPendingLogoutMarker();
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
      const store = useAppStore.getState();
      // PROD-FE-012: Serialize login/logout transitions so a pending logout cannot race with Account B login
      if (store.authTransition === "logging_out") {
        return {
          ok: false,
          errorMessage: "Đang hoàn tất đăng xuất phiên trước trên máy chủ. Vui lòng đợi trong giây lát.",
        };
      }
      if (readPendingLogoutMarker()) {
        return {
          ok: false,
          errorMessage: "Phiên trước chưa được xác nhận thu hồi trên máy chủ. Vui lòng bấm «Thử thu hồi phiên máy chủ» trước khi đăng nhập tài khoản khác.",
        };
      }
      if (store.authTransition === "logging_in") {
        return { ok: false, errorMessage: null };
      }

      const trimmedUser = username.trim();
      if (!trimmedUser || !password) {
        return { ok: false, errorMessage: "Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu." };
      }

      const loginEpoch = store.beginLogin();
      const signal = useAppStore.getState().authAbortController.signal;
      const res = await apiClient.login(trimmedUser, password, signal);

      // PROD-FE-012: Stale login response from an invalidated epoch must be ignored
      if (res.aborted || useAppStore.getState().authEpoch !== loginEpoch) {
        return { ok: false, errorMessage: null };
      }

      if (res.ok && res.data) {
        await queryClient.cancelQueries();
        queryClient.clear();
        if (useAppStore.getState().authEpoch !== loginEpoch) {
          return { ok: false, errorMessage: null };
        }
        useAppStore.getState().setAuthenticated(res.data.user.username);
        void refreshHealth();
        return { ok: true, errorMessage: null };
      }

      useAppStore.getState().finishAuthTransition(loginEpoch, useAppStore.getState().logoutWarning);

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

  const performServerLogout = useCallback(async (): Promise<LogoutResult> => {
    const store = useAppStore.getState();
    // Prevent duplicate concurrent logout requests
    if (store.authTransition === "logging_out") {
      return { serverConfirmed: false, warningMessage: null };
    }
    // PROD-FE-012: Immediately clear sensitive previous-account state, set pending marker, bump epoch, and abort old requests
    const logoutEpoch = store.beginLogout();
    await queryClient.cancelQueries();
    queryClient.clear();

    const res = await apiClient.logout();

    // Stale logout response must never affect a newer auth epoch/account
    if (useAppStore.getState().authEpoch !== logoutEpoch) {
      return { serverConfirmed: false, warningMessage: null };
    }

    // Exact API v1.0.0 contract: HTTP 204 confirms server session revocation
    if (res.status === 204) {
      clearPendingLogoutMarker();
      useAppStore.getState().finishAuthTransition(logoutEpoch, null);
      useAppStore.getState().pushToast("Đã đăng xuất và thu hồi phiên trên máy chủ.");
      return { serverConfirmed: true, warningMessage: null };
    }

    const detail = res.timedOut
      ? "yêu cầu hết thời gian chờ"
      : res.status === 0
        ? "mất kết nối mạng"
        : `máy chủ trả mã HTTP ${res.status}`;

    const warning = `Đã xóa dữ liệu trên trình duyệt, nhưng chưa thể xác nhận thu hồi phiên trên máy chủ (${detail}). Vui lòng thử thu hồi lại trước khi rời khỏi thiết bị dùng chung.`;
    useAppStore.getState().finishAuthTransition(logoutEpoch, warning);
    return { serverConfirmed: false, warningMessage: warning };
  }, [queryClient]);

  return {
    refreshHealth,
    login,
    logout: performServerLogout,
    retryServerLogout: performServerLogout,
    handleSessionExpired,
  };
}
