import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "../components/ui/Primitives";
import {
  LEGAL_ANSWER_CONTRACT_APPROVED,
  SUPPORTED_CHAT_CONTRACT_VERSION,
} from "../services/apiClient";
import { useAppStore } from "../stores/appStore";

export function SystemStatus({ onRefresh }: { onRefresh: () => void }) {
  const runtime = useAppStore((s) => s.runtime);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  // PROD-FE-014: Effective legal feature availability requires BOTH server publication
  // AND an explicitly approved client legal-response contract (not just runtime.publicAnswer === "ready").
  const effectiveLegalAnswersAvailable =
    LEGAL_ANSWER_CONTRACT_APPROVED && runtime.publicAnswer === "ready";

  const dotClass =
    runtime.live === "no" || runtime.readinessMalformed
      ? "status-dot status-dot--error"
      : effectiveLegalAnswersAvailable
        ? "status-dot status-dot--ok"
        : "status-dot status-dot--warn";

  const shortLabel =
    runtime.live === "no"
      ? "Mất kết nối"
      : runtime.readinessMalformed
        ? "Lỗi readiness"
        : effectiveLegalAnswersAvailable
          ? "Sẵn sàng"
          : "Trả lời đang khóa";

  const effectiveLegalLabel = effectiveLegalAnswersAvailable
    ? "Khả dụng"
    : !LEGAL_ANSWER_CONTRACT_APPROVED
      ? `Chưa khả dụng (hợp đồng API v${SUPPORTED_CHAT_CONTRACT_VERSION})`
      : "Chưa khả dụng (máy chủ đang khóa)";

  return (
    <div className="status-popover-wrap" ref={wrapRef}>
      <button
        type="button"
        className="status-trigger"
        aria-label={`Trạng thái hệ thống: ${shortLabel}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
        data-testid="system-status-trigger"
      >
        <span className={dotClass} aria-hidden="true" />
        <span className="status-trigger__label">{shortLabel}</span>
      </button>

      {open ? (
        <div
          className="status-popover"
          role="dialog"
          aria-label="Trạng thái hệ thống"
          data-testid="system-status-popover"
        >
          <div className="msg-card__header">
            <h3 className="status-popover__title">Trạng thái máy chủ</h3>
            <Button variant="ghost" size="sm" onClick={onRefresh}>
              <RefreshCw size={13} aria-hidden="true" />
              Làm mới
            </Button>
          </div>

          <div className="status-grid">
            <span className="status-grid__key">Ứng dụng (Liveness)</span>
            <span className="status-grid__val" data-testid="status-live">
              {runtime.live === "yes" ? "Đang hoạt động" : runtime.live === "no" ? "Không phản hồi" : "Đang kiểm tra"}
            </span>

            <span className="status-grid__key">Cơ sở dữ liệu</span>
            <span className="status-grid__val" data-testid="status-db">
              {runtime.database}
            </span>

            <span className="status-grid__key">M9 Artifacts</span>
            <span className="status-grid__val" data-testid="status-m9">
              {runtime.m9Artifacts}
            </span>

            <span className="status-grid__key">Máy chủ (public_answer)</span>
            <span className="status-grid__val" data-testid="status-public-answer">
              {runtime.publicAnswer}
            </span>

            <span className="status-grid__key">Hợp đồng client</span>
            <span className="status-grid__val" data-testid="status-client-contract">
              API v{SUPPORTED_CHAT_CONTRACT_VERSION} (chỉ lưu câu hỏi)
            </span>

            <span className="status-grid__key">Hiệu lực trả lời pháp lý</span>
            <span className="status-grid__val" data-testid="status-effective-legal">
              {effectiveLegalLabel}
            </span>
          </div>

          <p className="status-popover__note">
            Trạng thái hiển thị tách biệt giữa tín hiệu máy chủ, phạm vi hợp đồng API v{SUPPORTED_CHAT_CONTRACT_VERSION} của giao diện và hiệu lực phát hành trả lời pháp lý thực tế.
          </p>
        </div>
      ) : null}
    </div>
  );
}
