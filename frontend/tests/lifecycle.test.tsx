import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthBootstrap } from "../src/hooks/useAuthBootstrap";
import { SystemStatus } from "../src/layouts/SystemStatus";
import { apiClient } from "../src/services/apiClient";
import {
  clearPendingLogoutMarker,
  NEW_CONVERSATION_KEY,
  readPendingLogoutMarker,
  useAppStore,
  writePendingLogoutMarker,
} from "../src/stores/appStore";

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

describe("PROD-FE-012 Logout Confirmation & Auth Transition Serialization", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    clearPendingLogoutMarker();
    useAppStore.setState({
      authStatus: "authenticated",
      authTransition: "idle",
      username: "alice",
      sessionExpired: false,
      logoutWarning: null,
      authEpoch: 10,
      authAbortController: new AbortController(),
      activeConversationId: "11111111-1111-4111-8111-111111111111",
      conversationStates: {},
      toasts: [],
    });
    vi.spyOn(apiClient, "getHealthLive").mockResolvedValue({
      ok: true,
      status: 200,
      data: { status: "live" },
      errorCode: null,
      errorMessage: null,
      aborted: false,
      timedOut: false,
      malformed: false,
    });
    vi.spyOn(apiClient, "getHealthReady").mockResolvedValue({
      ok: false,
      status: 503,
      data: {
        status: "not_ready",
        checks: { database: "ready", m9_artifacts: "M9_RUNTIME_PINS_REQUIRED", public_answer: "blocked" },
      },
      errorCode: null,
      errorMessage: null,
      aborted: false,
      timedOut: false,
      malformed: false,
    });
    vi.spyOn(apiClient, "getSession").mockResolvedValue({
      ok: true,
      status: 200,
      data: { authenticated: true, user: { username: "alice" } },
      errorCode: null,
      errorMessage: null,
      aborted: false,
      timedOut: false,
      malformed: false,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("Case A: confirms server logout on HTTP 204 and clears previous-account state", async () => {
    vi.spyOn(apiClient, "logout").mockResolvedValueOnce({
      ok: true,
      status: 204,
      data: null,
      errorCode: null,
      errorMessage: null,
      aborted: false,
      timedOut: false,
      malformed: false,
    });

    const { result } = renderHook(() => useAuthBootstrap(), { wrapper: createWrapper() });
    let out: { serverConfirmed: boolean; warningMessage: string | null } | undefined;
    await act(async () => {
      out = await result.current.logout();
    });

    expect(out?.serverConfirmed).toBe(true);
    expect(useAppStore.getState().username).toBeNull();
    expect(useAppStore.getState().logoutWarning).toBeNull();
    expect(useAppStore.getState().toasts[0]?.message).toContain("thu hồi phiên trên máy chủ");
  });

  it("Case B: does NOT report safe logout on HTTP 503 and exposes recovery warning", async () => {
    vi.spyOn(apiClient, "logout").mockResolvedValueOnce({
      ok: false,
      status: 503,
      data: null,
      errorCode: "SERVICE_UNAVAILABLE",
      errorMessage: "Unavailable",
      aborted: false,
      timedOut: false,
      malformed: false,
    });

    const { result } = renderHook(() => useAuthBootstrap(), { wrapper: createWrapper() });
    let out: { serverConfirmed: boolean; warningMessage: string | null } | undefined;
    await act(async () => {
      out = await result.current.logout();
    });

    expect(out?.serverConfirmed).toBe(false);
    expect(useAppStore.getState().username).toBeNull();
    expect(useAppStore.getState().logoutWarning).toContain("HTTP 503");
    expect(useAppStore.getState().toasts.length).toBe(0);
  });

  it("Case C & D: distinguishes network failure (status 0) and timeout without false success toast", async () => {
    vi.spyOn(apiClient, "logout")
      .mockResolvedValueOnce({
        ok: false,
        status: 0,
        data: null,
        errorCode: "NETWORK_ERROR",
        errorMessage: "Offline",
        aborted: false,
        timedOut: false,
        malformed: false,
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 0,
        data: null,
        errorCode: "TIMEOUT",
        errorMessage: "Timeout",
        aborted: false,
        timedOut: true,
        malformed: false,
      });

    const { result } = renderHook(() => useAuthBootstrap(), { wrapper: createWrapper() });
    await act(async () => {
      await result.current.logout();
    });
    expect(useAppStore.getState().logoutWarning).toContain("mất kết nối mạng");
    expect(useAppStore.getState().toasts.length).toBe(0);

    await act(async () => {
      await result.current.logout();
    });
    expect(useAppStore.getState().logoutWarning).toContain("hết thời gian chờ");
    expect(useAppStore.getState().toasts.length).toBe(0);
  });

  it("Case E, F, G: serializes login while logout is pending, ignores delayed old login, and ignores old 401", async () => {
    let resolveLogout!: (v: Awaited<ReturnType<typeof apiClient.logout>>) => void;
    vi.spyOn(apiClient, "logout").mockImplementationOnce(
      () => new Promise((r) => { resolveLogout = r; }),
    );

    const { result } = renderHook(() => useAuthBootstrap(), { wrapper: createWrapper() });

    let logoutPromise!: Promise<unknown>;
    act(() => {
      logoutPromise = result.current.logout();
    });

    // While logout is in flight, attempting Account B login is serialized/blocked
    let blockedLogin!: { ok: boolean; errorMessage: string | null };
    await act(async () => {
      blockedLogin = await result.current.login("bob", "BobPass#2026");
    });
    expect(blockedLogin.ok).toBe(false);
    expect(blockedLogin.errorMessage).toContain("Đang hoàn tất đăng xuất");

    // Resolve logout
    await act(async () => {
      resolveLogout({
        ok: true,
        status: 204,
        data: null,
        errorCode: null,
        errorMessage: null,
        aborted: false,
        timedOut: false,
        malformed: false,
      });
      await logoutPromise;
    });

    // Delayed old login response from superseded epoch is ignored
    let resolveOldLogin!: (v: Awaited<ReturnType<typeof apiClient.login>>) => void;
    vi.spyOn(apiClient, "login").mockImplementationOnce(
      () => new Promise((r) => { resolveOldLogin = r; }),
    );

    let oldLoginPromise!: Promise<{ ok: boolean; errorMessage: string | null }>;
    act(() => {
      oldLoginPromise = result.current.login("alice", "AlicePass#2026");
    });
    const oldEpoch = useAppStore.getState().authEpoch;
    // Supersede epoch with a newer authenticated account
    act(() => {
      useAppStore.getState().setAuthenticated("bob");
      useAppStore.setState({ authEpoch: oldEpoch + 5 });
    });

    await act(async () => {
      resolveOldLogin({
        ok: true,
        status: 200,
        data: { authenticated: true, user: { username: "alice" } },
        errorCode: null,
        errorMessage: null,
        aborted: false,
        timedOut: false,
        malformed: false,
      });
      await oldLoginPromise;
    });
    expect(useAppStore.getState().username).toBe("bob");

    // Old 401 from oldEpoch must not invalidate Bob
    await act(async () => {
      await result.current.handleSessionExpired(oldEpoch);
    });
    expect(useAppStore.getState().authStatus).toBe("authenticated");
    expect(useAppStore.getState().username).toBe("bob");
  });

  it("Case H: preserves pending-logout restriction across reload and refuses to restore previous account", async () => {
    writePendingLogoutMarker();
    useAppStore.setState({
      authStatus: "unauthenticated",
      authTransition: "idle",
      username: null,
      logoutWarning: null,
    });

    // Even if server session cookie is still valid (getSession would return 200 alice),
    // checkSession must fail closed while pending-logout marker is set.
    const getSessionSpy = vi.spyOn(apiClient, "getSession");
    const { result } = renderHook(() => useAuthBootstrap(), { wrapper: createWrapper() });

    await act(async () => {
      await Promise.resolve();
    });

    expect(readPendingLogoutMarker()).toBe(true);
    expect(getSessionSpy).not.toHaveBeenCalled();
    expect(useAppStore.getState().authStatus).toBe("unauthenticated");
    expect(useAppStore.getState().username).toBeNull();
    expect(useAppStore.getState().logoutWarning).toContain("chưa được xác nhận thu hồi");

    // Attempting login before confirming server revocation is blocked
    let blockedLogin!: { ok: boolean; errorMessage: string | null };
    await act(async () => {
      blockedLogin = await result.current.login("bob", "BobPass#2026");
    });
    expect(blockedLogin.ok).toBe(false);

    // Retry logout returns 204 -> clears marker & warning
    vi.spyOn(apiClient, "logout").mockResolvedValueOnce({
      ok: true,
      status: 204,
      data: null,
      errorCode: null,
      errorMessage: null,
      aborted: false,
      timedOut: false,
      malformed: false,
    });
    await act(async () => {
      await result.current.retryServerLogout();
    });
    expect(readPendingLogoutMarker()).toBe(false);
    expect(useAppStore.getState().logoutWarning).toBeNull();
  });
});

describe("PROD-FE-013 Conversation Navigation Race", () => {
  it("preserves user's newer activeConversationId when delayed create-conversation migrates state", () => {
    useAppStore.setState({
      activeConversationId: "existing-conv-1",
      conversationStates: {
        [NEW_CONVERSATION_KEY]: {
          status: "pending",
          draft: "",
          pendingMessage: { message_id: "m1", text: "Câu hỏi mới" },
          errorMessage: null,
          errorCode: null,
          lastBlockedNotice: null,
        },
      },
    });

    // User already navigated to existing-conv-1 -> shouldActivate = false
    useAppStore.getState().migrateNewConversationState("new-conv-2", false);

    expect(useAppStore.getState().activeConversationId).toBe("existing-conv-1");
    expect(useAppStore.getState().conversationStates["new-conv-2"]?.pendingMessage?.text).toBe("Câu hỏi mới");
    expect(useAppStore.getState().conversationStates[NEW_CONVERSATION_KEY]).toBeUndefined();
  });
});

describe("PROD-FE-014 Effective Legal Feature Status", () => {
  it("keeps legal answers unavailable under API v1.0.0 even when server reports public_answer=ready", () => {
    useAppStore.setState({
      runtime: {
        live: "yes",
        database: "ready",
        m9Artifacts: "ready",
        publicAnswer: "ready",
        readinessMalformed: false,
        network: "ok",
      },
    });

    render(<SystemStatus onRefresh={vi.fn()} />);
    const trigger = screen.getByTestId("system-status-trigger");
    expect(trigger).toHaveTextContent("Trả lời đang khóa");
    expect(trigger).not.toHaveTextContent("Sẵn sàng");

    fireEvent.click(trigger);
    expect(screen.getByTestId("status-public-answer")).toHaveTextContent("ready");
    expect(screen.getByTestId("status-effective-legal")).toHaveTextContent("Chưa khả dụng (hợp đồng API v1.0.0)");
  });
});
