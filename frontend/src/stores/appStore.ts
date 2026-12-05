import { create } from "zustand";
import type { LegalCitation, Readiness } from "../schemas/api";

export type ThemeMode = "light" | "dark";
export type ChatTurnState =
  | "ready"
  | "pending"
  | "retryable_error"
  | "correctable_error"
  | "terminal_error";

export interface BlockedNotice {
  messageId: string;
  text: string;
  createdAt: number;
}

export interface ConversationClientState {
  status: ChatTurnState;
  draft: string;
  pendingMessage: { message_id: string; text: string } | null;
  errorMessage: string | null;
  errorCode: string | null;
  lastBlockedNotice: BlockedNotice | null;
}

export interface ToastItem {
  id: string;
  message: string;
}

export interface RuntimeStatusState {
  live: "pending" | "yes" | "no";
  database: "unknown" | "ready" | "unavailable";
  m9Artifacts: string;
  publicAnswer: "blocked" | "ready";
  readinessMalformed: boolean;
  network: "ok" | "offline" | "timeout";
}

const THEME_STORAGE_KEY = "neurolex_theme";
export const PENDING_LOGOUT_STORAGE_KEY = "neurolex_pending_logout";

export function readPendingLogoutMarker(): boolean {
  try {
    return typeof window !== "undefined" && window.sessionStorage.getItem(PENDING_LOGOUT_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function writePendingLogoutMarker(): void {
  try {
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem(PENDING_LOGOUT_STORAGE_KEY, "1");
    }
  } catch {
    // Restricted storage environment
  }
}

export function clearPendingLogoutMarker(): void {
  try {
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem(PENDING_LOGOUT_STORAGE_KEY);
    }
  } catch {
    // Restricted storage environment
  }
}

function loadInitialTheme(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // Restricted storage environment
  }
  if (typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches) {
    return "dark";
  }
  return "light";
}

export function createEmptyConversationState(): ConversationClientState {
  return {
    status: "ready",
    draft: "",
    pendingMessage: null,
    errorMessage: null,
    errorCode: null,
    lastBlockedNotice: null,
  };
}

export const EMPTY_CONVERSATION_STATE: ConversationClientState = Object.freeze(
  createEmptyConversationState(),
);

function initialSidebarCollapsed(): boolean {
  if (typeof window === "undefined") return false;
  // PROD-FE-011: Keep tablet widths (768..1023px) spacious by default
  return window.innerWidth >= 768 && window.innerWidth <= 1023;
}

function applyThemeSynchronously(theme: ThemeMode): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  // PROD-FE-008: Disable transitions for a single paint frame during theme switch
  // so cards, active items, and icon buttons never flash intermediate gray (#8E939C).
  root.classList.add("theme-switching");
  root.setAttribute("data-theme", theme);
  // Force synchronous style flush before removing the guard class
  void root.offsetHeight;
  root.classList.remove("theme-switching");
}

export const NEW_CONVERSATION_KEY = "__new__";

interface AppStore {
  // Authentication & Epoch Isolation (PROD-FE-003 / PROD-FE-012)
  authStatus: "checking" | "authenticated" | "unauthenticated";
  authTransition: "idle" | "logging_in" | "logging_out";
  username: string | null;
  sessionExpired: boolean;
  logoutWarning: string | null;
  authEpoch: number;
  authAbortController: AbortController;

  // Authoritative Runtime Status (PROD-FE-004)
  runtime: RuntimeStatusState;

  // Active conversation & per-conversation client state
  activeConversationId: string | null;
  conversationStates: Record<string, ConversationClientState>;

  // UI & Theme
  theme: ThemeMode;
  sidebarCollapsed: boolean;
  mobileDrawerOpen: boolean;
  evidenceOpen: boolean;
  evidenceCitations: LegalCitation[];
  toasts: ToastItem[];
  srAnnouncement: string;

  // Auth actions
  setAuthenticated: (username: string) => void;
  beginLogin: () => number;
  beginLogout: () => number;
  finishAuthTransition: (epoch: number, logoutWarning?: string | null) => void;
  invalidateSession: (opts: { expired: boolean }) => number;

  // Runtime actions
  setLiveStatus: (live: "yes" | "no") => void;
  setReadiness: (readiness: Readiness | null, malformed: boolean) => void;
  setNetworkState: (network: "ok" | "offline" | "timeout") => void;

  // Conversation client-state actions
  setActiveConversationId: (id: string | null) => void;
  setDraft: (convKey: string, text: string) => void;
  updateConversationState: (
    convKey: string,
    updater: (prev: ConversationClientState) => ConversationClientState,
  ) => void;
  migrateNewConversationState: (newId: string, shouldActivate: boolean) => void;

  // UI actions
  setTheme: (theme: ThemeMode, persist?: boolean) => void;
  toggleTheme: () => void;
  toggleSidebarCollapsed: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setMobileDrawerOpen: (open: boolean) => void;
  openEvidence: (citations: LegalCitation[]) => void;
  closeEvidence: () => void;
  pushToast: (message: string) => void;
  dismissToast: (id: string) => void;
}

const initialRuntime: RuntimeStatusState = {
  live: "pending",
  database: "unknown",
  m9Artifacts: "CHƯA_KIỂM_TRA",
  publicAnswer: "blocked",
  readinessMalformed: false,
  network: "ok",
};

export const useAppStore = create<AppStore>((set, get) => ({
  authStatus: readPendingLogoutMarker() ? "unauthenticated" : "checking",
  authTransition: "idle",
  username: null,
  sessionExpired: false,
  logoutWarning: readPendingLogoutMarker()
    ? "Phiên đăng xuất trước chưa được xác nhận thu hồi trên máy chủ. Vui lòng thử thu hồi phiên máy chủ trước khi đăng nhập lại."
    : null,
  authEpoch: 1,
  authAbortController: new AbortController(),

  runtime: { ...initialRuntime },

  activeConversationId: null,
  conversationStates: {},

  theme: loadInitialTheme(),
  sidebarCollapsed: initialSidebarCollapsed(),
  mobileDrawerOpen: false,
  evidenceOpen: false,
  evidenceCitations: [],
  toasts: [],
  srAnnouncement: "",

  setAuthenticated: (username) => {
    const prev = get();
    const identityChanged = prev.username !== null && prev.username !== username;
    if (identityChanged) {
      prev.authAbortController.abort(new DOMException("Identity changed", "AbortError"));
    }
    set({
      authStatus: "authenticated",
      authTransition: "idle",
      username,
      sessionExpired: false,
      logoutWarning: null,
      authEpoch: identityChanged ? prev.authEpoch + 1 : prev.authEpoch,
      authAbortController: identityChanged ? new AbortController() : prev.authAbortController,
      // Always start clean on login/identity switch so no draft crosses accounts
      activeConversationId: null,
      conversationStates: {},
      evidenceOpen: false,
      evidenceCitations: [],
      mobileDrawerOpen: false,
    });
  },

  beginLogin: () => {
    const prev = get();
    prev.authAbortController.abort(new DOMException("Login started", "AbortError"));
    const nextEpoch = prev.authEpoch + 1;
    set({
      authTransition: "logging_in",
      authEpoch: nextEpoch,
      authAbortController: new AbortController(),
    });
    return nextEpoch;
  },

  beginLogout: () => {
    const prev = get();
    prev.authAbortController.abort(new DOMException("Logout started", "AbortError"));
    const nextEpoch = prev.authEpoch + 1;
    // PROD-FE-012 Case H: Persist non-sensitive pending-logout marker BEFORE sending logout
    writePendingLogoutMarker();
    // PROD-FE-012: Immediately clear all previous-account sensitive client state
    set({
      authStatus: "unauthenticated",
      authTransition: "logging_out",
      username: null,
      sessionExpired: false,
      logoutWarning: null,
      authEpoch: nextEpoch,
      authAbortController: new AbortController(),
      activeConversationId: null,
      conversationStates: {},
      evidenceOpen: false,
      evidenceCitations: [],
      mobileDrawerOpen: false,
    });
    return nextEpoch;
  },

  finishAuthTransition: (epoch, logoutWarning = null) => {
    const prev = get();
    // Stale transition from an older epoch must never mutate current state
    if (prev.authEpoch !== epoch) return;
    set({
      authTransition: "idle",
      logoutWarning,
    });
  },

  invalidateSession: ({ expired }) => {
    const prev = get();
    prev.authAbortController.abort(new DOMException("Session invalidated", "AbortError"));
    const nextEpoch = prev.authEpoch + 1;
    set({
      authStatus: "unauthenticated",
      authTransition: "idle",
      username: null,
      sessionExpired: expired,
      logoutWarning: null,
      authEpoch: nextEpoch,
      authAbortController: new AbortController(),
      activeConversationId: null,
      conversationStates: {},
      evidenceOpen: false,
      evidenceCitations: [],
      mobileDrawerOpen: false,
    });
    return nextEpoch;
  },

  setLiveStatus: (live) =>
    set((state) => ({
      runtime: {
        ...state.runtime,
        live,
        network: live === "yes" ? "ok" : state.runtime.network,
      },
    })),

  setReadiness: (readiness, malformed) =>
    set((state) => {
      if (malformed || !readiness) {
        return {
          runtime: {
            ...state.runtime,
            database: "unknown",
            m9Artifacts: malformed ? "MALFORMED_READINESS" : "UNAVAILABLE",
            publicAnswer: "blocked",
            readinessMalformed: malformed,
          },
        };
      }
      return {
        runtime: {
          ...state.runtime,
          database: readiness.checks.database,
          m9Artifacts: readiness.checks.m9_artifacts,
          publicAnswer: readiness.checks.public_answer,
          readinessMalformed: false,
        },
      };
    }),

  setNetworkState: (network) =>
    set((state) => ({
      runtime: { ...state.runtime, network },
    })),

  setActiveConversationId: (id) =>
    set({
      activeConversationId: id,
      evidenceOpen: false,
      evidenceCitations: [],
    }),

  setDraft: (convKey, text) =>
    set((state) => {
      const current = state.conversationStates[convKey] ?? createEmptyConversationState();
      return {
        conversationStates: {
          ...state.conversationStates,
          [convKey]: { ...current, draft: text },
        },
      };
    }),

  updateConversationState: (convKey, updater) =>
    set((state) => {
      const current = state.conversationStates[convKey] ?? createEmptyConversationState();
      return {
        conversationStates: {
          ...state.conversationStates,
          [convKey]: updater(current),
        },
      };
    }),

  migrateNewConversationState: (newId, shouldActivate) =>
    set((state) => {
      const draftState = state.conversationStates[NEW_CONVERSATION_KEY] ?? createEmptyConversationState();
      const nextStates = { ...state.conversationStates };
      delete nextStates[NEW_CONVERSATION_KEY];
      nextStates[newId] = draftState;
      return {
        // PROD-FE-013: Never override activeConversationId if the user navigated elsewhere
        activeConversationId: shouldActivate ? newId : state.activeConversationId,
        conversationStates: nextStates,
      };
    }),

  setTheme: (theme, persist = false) => {
    applyThemeSynchronously(theme);
    if (persist) {
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, theme);
      } catch {
        // Non-fatal
      }
    }
    set({ theme });
  },

  toggleTheme: () => {
    const next: ThemeMode = get().theme === "dark" ? "light" : "dark";
    get().setTheme(next, true);
    // PROD-FE-009: Announce theme change for screen readers without stacking visual toasts over UI
    set({
      srAnnouncement:
        next === "dark" ? "Đã chuyển sang giao diện tối." : "Đã chuyển sang giao diện sáng.",
    });
  },

  toggleSidebarCollapsed: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
  setMobileDrawerOpen: (open) => set({ mobileDrawerOpen: open }),
  openEvidence: (citations) => set({ evidenceCitations: citations, evidenceOpen: true }),
  closeEvidence: () => set({ evidenceOpen: false }),

  pushToast: (message) => {
    // PROD-FE-009: Deduplicate identical notifications and keep at most 1 active non-obstructive toast
    const existing = get().toasts.find((t) => t.message === message);
    if (existing) return;
    const id = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
    set({ toasts: [{ id, message }] });
    window.setTimeout(() => {
      get().dismissToast(id);
    }, 3000);
  },

  dismissToast: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));
