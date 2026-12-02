import type { ComponentType, ReactNode } from "react";

type IconComponent = ComponentType<{
  size?: number | string;
  className?: string;
}>;

interface EmptyStateProps {
  icon?: IconComponent;
  title: string;
  message?: string;
  /** Optional action, e.g. a button that starts the first record. */
  children?: ReactNode;
}

/**
 * Shared "nothing here yet" block. Keeping it in one place means every
 * empty list looks deliberate instead of like a failed render.
 */
export default function EmptyState({
  icon: Icon,
  title,
  message,
  children,
}: EmptyStateProps) {
  return (
    <div className="rf-empty">
      {Icon && (
        <div className="rf-empty-icon">
          <Icon size={25} />
        </div>
      )}

      <h3 className="rf-empty-title">{title}</h3>

      {message && <p className="rf-empty-text">{message}</p>}

      {children && <div className="mt-5">{children}</div>}
    </div>
  );
}
