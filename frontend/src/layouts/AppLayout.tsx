import { useEffect, useState } from "react";
import {
  LogOut,
  Menu,
  MessageSquarePlus,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  X,
} from "lucide-react";
import { ChatWorkspace } from "../components/chat/ChatWorkspace";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { BrandMark, Button, EmptyState, ErrorState, IconButton, Skeleton } from "../components/ui/Primitives";
import { useConversationsList } from "../hooks/useConversations";
import { useAppStore } from "../stores/appStore";
import { SystemStatus } from "./SystemStatus";

export interface AppLayoutProps {
  onLogout: () => Promise<void>;
  onRefreshHealth: () => void;
  onSessionExpired: (epoch: number) => void;
}

export function AppLayout({ onLogout, onRefreshHealth, onSessionExpired }: AppLayoutProps) {
  const username = useAppStore((s) => s.username);
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const sidebarCollapsed = useAppStore((s) => s.sidebarCollapsed);
  const toggleSidebarCollapsed = useAppStore((s) => s.toggleSidebarCollapsed);
  const setSidebarCollapsed = useAppStore((s) => s.setSidebarCollapsed);
  const mobileDrawerOpen = useAppStore((s) => s.mobileDrawerOpen);
  const setMobileDrawerOpen = useAppStore((s) => s.setMobileDrawerOpen);
  const activeConversationId = useAppStore((s) => s.activeConversationId);
  const setActiveConversationId = useAppStore((s) => s.setActiveConversationId);

  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);

  const conversationsQuery = useConversationsList(onSessionExpired);
  const conversations = conversationsQuery.data ?? [];
  const activeConversation = conversations.find((c) => c.id === activeConversationId);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(min-width: 768px) and (max-width: 1023px)");
    const onChange = (e: MediaQueryListEvent) => {
      setSidebarCollapsed(e.matches);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [setSidebarCollapsed]);

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileDrawerOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [mobileDrawerOpen, setMobileDrawerOpen]);

  const handleSelectConversation = (id: string | null) => {
    setActiveConversationId(id);
    setMobileDrawerOpen(false);
  };

  const renderSidebarContent = (isMobile: boolean) => (
    <>
      <div className="sidebar__header">
        <BrandMark />
        {isMobile ? (
          <IconButton label="Đóng danh sách hội thoại" onClick={() => setMobileDrawerOpen(false)}>
            <X size={18} />
          </IconButton>
        ) : (
          <IconButton label="Thu gọn thanh bên" onClick={toggleSidebarCollapsed}>
            <PanelLeftClose size={18} />
          </IconButton>
        )}
      </div>

      <div className="sidebar__actions">
        <Button
          variant="primary"
          fullWidth
          onClick={() => handleSelectConversation(null)}
          data-testid={isMobile ? "mobile-new-chat-btn" : "new-chat-btn"}
        >
          <MessageSquarePlus size={16} aria-hidden="true" />
          Hội thoại mới
        </Button>
      </div>

      <div className="sidebar__section-label">Lịch sử hội thoại</div>

      <nav className="sidebar__list" aria-label="Danh sách hội thoại">
        {conversationsQuery.isLoading ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: "4px 6px" }}>
            <Skeleton height={44} />
            <Skeleton height={44} />
            <Skeleton height={44} />
          </div>
        ) : conversationsQuery.isError ? (
          <ErrorState
            message={conversationsQuery.error.message || "Không thể tải danh sách hội thoại."}
            onRetry={() => void conversationsQuery.refetch()}
          />
        ) : conversations.length === 0 ? (
          <EmptyState
            title="Chưa có hội thoại nào"
            description="Đặt câu hỏi đầu tiên để tạo hội thoại mới."
          />
        ) : (
          conversations.map((conv) => {
            const isActive = conv.id === activeConversationId;
            const updatedLabel = new Date(
              conv.updated_at < 1e12 ? conv.updated_at * 1000 : conv.updated_at,
            ).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });
            return (
              <button
                key={conv.id}
                type="button"
                className={`conv-item ${isActive ? "conv-item--active" : ""}`}
                aria-current={isActive ? "page" : undefined}
                onClick={() => handleSelectConversation(conv.id)}
                data-testid="conversation-item"
                data-conversation-id={conv.id}
              >
                <span className="conv-item__title">{conv.title}</span>
                <span className="conv-item__meta">
                  <span>{updatedLabel}</span>
                </span>
              </button>
            );
          })
        )}
      </nav>

      <div className="sidebar__footer">
        <div className="sidebar__user">
          <span className="sidebar__avatar" aria-hidden="true">
            {(username ?? "U").slice(0, 2).toUpperCase()}
          </span>
          <span className="sidebar__username" data-testid="sidebar-username">
            {username}
          </span>
        </div>
        <IconButton
          label="Đăng xuất"
          onClick={() => setLogoutConfirmOpen(true)}
          data-testid={isMobile ? "mobile-logout-btn" : "logout-btn"}
        >
          <LogOut size={17} />
        </IconButton>
      </div>
    </>
  );

  return (
    <div className="app-shell" data-testid="app-workspace">
      <a href="#main-content" className="skip-link">
        Chuyển tới nội dung chính
      </a>

      {/* Desktop Sidebar */}
      <aside
        className={`sidebar ${sidebarCollapsed ? "sidebar--collapsed" : ""}`}
        aria-label="Thanh điều hướng hội thoại"
        aria-hidden={sidebarCollapsed}
      >
        {!sidebarCollapsed ? renderSidebarContent(false) : null}
      </aside>

      {/* Mobile Drawer */}
      {mobileDrawerOpen ? (
        <div
          className="drawer-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileDrawerOpen(false);
          }}
        >
          <aside
            className="drawer-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Danh sách hội thoại"
            data-testid="mobile-drawer"
          >
            {renderSidebarContent(true)}
          </aside>
        </div>
      ) : null}

      {/* Main Column */}
      <div className="workspace-column">
        <header className="topbar">
          <div className="topbar__left">
            <IconButton
              label="Mở danh sách hội thoại"
              className="mobile-only"
              onClick={() => setMobileDrawerOpen(true)}
              data-testid="mobile-menu-btn"
            >
              <Menu size={20} />
            </IconButton>

            {sidebarCollapsed ? (
              <IconButton
                label="Mở thanh bên"
                className="desktop-only"
                onClick={toggleSidebarCollapsed}
                data-testid="expand-sidebar-btn"
              >
                <PanelLeftOpen size={19} />
              </IconButton>
            ) : null}

            <h1 className="topbar__title" data-testid="active-conversation-title">
              {activeConversation ? activeConversation.title : "Hội thoại mới"}
            </h1>
          </div>

          <div className="topbar__right">
            <SystemStatus onRefresh={onRefreshHealth} />
            <IconButton
              label={theme === "dark" ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
              bordered
              onClick={toggleTheme}
              data-testid="theme-toggle"
            >
              {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            </IconButton>
          </div>
        </header>

        <ChatWorkspace onSessionExpired={onSessionExpired} />
      </div>

      <ConfirmDialog
        open={logoutConfirmOpen}
        title="Đăng xuất khỏi NeuroLex?"
        description="Toàn bộ bản nháp chưa gửi sẽ được xóa khỏi trình duyệt để bảo vệ quyền riêng tư giữa các tài khoản."
        confirmLabel="Đăng xuất"
        cancelLabel="Ở lại"
        danger
        onCancel={() => setLogoutConfirmOpen(false)}
        onConfirm={() => {
          setLogoutConfirmOpen(false);
          void onLogout();
        }}
      />
    </div>
  );
}
