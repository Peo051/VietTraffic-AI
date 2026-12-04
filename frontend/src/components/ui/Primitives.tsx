import React from "react";
import { Scale } from "lucide-react";
import { useAppStore } from "../../stores/appStore";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "md" | "sm";
  fullWidth?: boolean;
}

export function Button({
  variant = "primary",
  size = "md",
  fullWidth = false,
  className = "",
  type = "button",
  ...rest
}: ButtonProps) {
  const classes = [
    "nl-btn",
    `nl-btn--${variant}`,
    size === "sm" ? "nl-btn--sm" : "",
    fullWidth ? "nl-btn--full" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return <button type={type} className={classes} {...rest} />;
}

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  bordered?: boolean;
}

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, bordered = false, className = "", type = "button", children, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={["nl-icon-btn", bordered ? "nl-icon-btn--bordered" : "", className].filter(Boolean).join(" ")}
      {...rest}
    >
      {children}
    </button>
  );
});

export interface BadgeProps {
  tone?: "neutral" | "info" | "warn" | "error" | "success";
  children: React.ReactNode;
  className?: string;
}

export function Badge({ tone = "neutral", children, className = "" }: BadgeProps) {
  return (
    <span className={["nl-badge", `nl-badge--${tone}`, className].filter(Boolean).join(" ")}>
      {children}
    </span>
  );
}

export function Skeleton({ width = "100%", height = 16 }: { width?: string | number; height?: number }) {
  return <span className="nl-skeleton" style={{ width, height }} aria-hidden="true" />;
}

export function BrandMark({ subtitle }: { subtitle?: string }) {
  return (
    <div className="brand-mark">
      <span className="brand-mark__logo" aria-hidden="true">
        <Scale size={18} strokeWidth={2.2} />
      </span>
      <div className="brand-mark__text">
        <span className="brand-mark__name">NeuroLex</span>
        {subtitle ? <span className="brand-mark__sub">{subtitle}</span> : null}
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="empty-state">
      <strong>{title}</strong>
      {description ? <span>{description}</span> : null}
      {action}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="error-state" role="alert">
      <span>{message}</span>
      {onRetry ? (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Thử lại
        </Button>
      ) : null}
    </div>
  );
}

export function ToastRegion() {
  const toasts = useAppStore((s) => s.toasts);
  const srAnnouncement = useAppStore((s) => s.srAnnouncement);
  return (
    <>
      <div className="sr-only" aria-live="polite" aria-atomic="true" role="status">
        {srAnnouncement}
      </div>
      <div className="toast-region" aria-live="polite" aria-atomic="true" data-testid="toast-region">
        {toasts.map((t) => (
          <div key={t.id} className="toast-item" role="status" data-testid="toast-item">
            {t.message}
          </div>
        ))}
      </div>
    </>
  );
}
