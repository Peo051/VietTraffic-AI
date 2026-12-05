import React, { useState } from "react";
import { AlertCircle, Eye, EyeOff, Loader2, Moon, RotateCcw, Sun } from "lucide-react";
import { BrandMark, Button, IconButton } from "../components/ui/Primitives";
import { useAppStore } from "../stores/appStore";

export interface AuthLayoutProps {
  onLogin: (username: string, password: string) => Promise<{ ok: boolean; errorMessage: string | null }>;
  onRetryLogout?: () => Promise<unknown>;
}

export function AuthLayout({ onLogin, onRetryLogout }: AuthLayoutProps) {
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const sessionExpired = useAppStore((s) => s.sessionExpired);
  const logoutWarning = useAppStore((s) => s.logoutWarning);
  const authTransition = useAppStore((s) => s.authTransition);

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isBusy = submitting || authTransition === "logging_out" || authTransition === "logging_in";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    setError(null);
    setSubmitting(true);
    try {
      const result = await onLogin(username, password);
      if (!result.ok && result.errorMessage) {
        setError(result.errorMessage);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page" data-testid="auth-layout">
      <header className="auth-topbar">
        <BrandMark subtitle="Trợ lý Pháp luật Giao thông Việt Nam" />
        <IconButton
          label={theme === "dark" ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
          bordered
          onClick={toggleTheme}
          data-testid="theme-toggle"
        >
          {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
        </IconButton>
      </header>

      <main className="auth-main">
        <section className="auth-card" aria-labelledby="login-heading">
          <div className="auth-card__header">
            <h1 id="login-heading" className="auth-card__title">
              Đăng nhập vào NeuroLex
            </h1>
            <p className="auth-card__subtitle">
              Sử dụng tài khoản nội bộ được cấp để quản lý và tra cứu hội thoại pháp luật giao thông.
            </p>
          </div>

          {sessionExpired ? (
            <div className="auth-alert auth-alert--warn" role="alert" data-testid="session-expired-notice">
              <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
              <span>Phiên đăng nhập trước đã hết hạn. Vui lòng đăng nhập lại để tiếp tục.</span>
            </div>
          ) : null}

          {logoutWarning ? (
            <div className="auth-alert auth-alert--warn" role="alert" data-testid="logout-warning">
              <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <span>{logoutWarning}</span>
                {onRetryLogout ? (
                  <div>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => void onRetryLogout()}
                      data-testid="retry-logout-btn"
                    >
                      <RotateCcw size={14} aria-hidden="true" />
                      Thử thu hồi phiên máy chủ
                    </Button>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          {error ? (
            <div className="auth-alert" role="alert" data-testid="login-error">
              <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : null}

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            <div className="nl-field">
              <label htmlFor="login-username" className="nl-field__label">
                Tên đăng nhập
              </label>
              <input
                id="login-username"
                name="username"
                type="text"
                autoComplete="username"
                required
                className="nl-input"
                placeholder="Nhập tên đăng nhập"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={isBusy}
              />
            </div>

            <div className="nl-field">
              <label htmlFor="login-password" className="nl-field__label">
                Mật khẩu
              </label>
              <div className="nl-input-wrap">
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  className="nl-input nl-input--with-action"
                  placeholder="Nhập mật khẩu"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isBusy}
                />
                <IconButton
                  label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  className="nl-input__action"
                  onClick={() => setShowPassword((prev) => !prev)}
                  disabled={isBusy}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </IconButton>
              </div>
            </div>

            <Button type="submit" variant="primary" fullWidth disabled={isBusy} data-testid="login-submit">
              {isBusy ? <Loader2 size={16} className="spin" aria-hidden="true" /> : null}
              {authTransition === "logging_out"
                ? "Đang hoàn tất đăng xuất..."
                : isBusy
                  ? "Đang xác thực..."
                  : "Đăng nhập"}
            </Button>
          </form>

          <p className="auth-scope-note">
            Phiên đăng nhập được máy chủ quản lý bằng cookie HttpOnly cùng nguồn (same-origin). Mã ứng dụng không lưu mật khẩu hay token phiên trong Local Storage.
          </p>
        </section>
      </main>
    </div>
  );
}
