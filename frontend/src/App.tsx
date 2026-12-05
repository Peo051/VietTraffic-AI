import { useEffect } from "react";
import { ToastRegion, BrandMark } from "./components/ui/Primitives";
import { useAuthBootstrap } from "./hooks/useAuthBootstrap";
import { AppLayout } from "./layouts/AppLayout";
import { AuthLayout } from "./layouts/AuthLayout";
import { useAppStore } from "./stores/appStore";

export function App() {
  const authStatus = useAppStore((s) => s.authStatus);
  const theme = useAppStore((s) => s.theme);
  const { refreshHealth, login, logout, retryServerLogout, handleSessionExpired } = useAuthBootstrap();

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  return (
    <>
      {authStatus === "checking" ? (
        <div
          className="auth-page"
          style={{ alignItems: "center", justifyContent: "center", gap: 14 }}
          data-testid="auth-checking"
        >
          <BrandMark subtitle="Đang kiểm tra phiên đăng nhập..." />
        </div>
      ) : authStatus === "authenticated" ? (
        <AppLayout
          onLogout={async () => {
            await logout();
          }}
          onRefreshHealth={() => void refreshHealth()}
          onSessionExpired={(epoch) => void handleSessionExpired(epoch)}
        />
      ) : (
        <AuthLayout onLogin={login} onRetryLogout={retryServerLogout} />
      )}
      <ToastRegion />
    </>
  );
}

export default App;
