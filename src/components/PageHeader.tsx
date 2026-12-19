import type { ComponentType, ReactNode } from "react";

type IconComponent = ComponentType<{
  size?: number | string;
  className?: string;
}>;

interface PageHeaderProps {
  /** Small icon shown next to the eyebrow text. */
  icon?: IconComponent;
  /** Uppercase context line, e.g. "Administration". */
  eyebrow?: string;
  title: string;
  subtitle?: string;
  /** Buttons or filters aligned to the right on wide screens. */
  actions?: ReactNode;
}

/**
 * One header shape for every page, so titles, spacing and action
 * placement stop drifting between screens.
 */
export default function PageHeader({
  icon: Icon,
  eyebrow,
  title,
  subtitle,
  actions,
}: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-5 gap-y-4 border-b border-ink/10 pb-5">
      <div className="min-w-0">
        {eyebrow && (
          <div className="rf-eyebrow">
            {Icon && <Icon size={13} />}
            {eyebrow}
          </div>
        )}

        <h1 className="rf-page-title">{title}</h1>

        {subtitle && <p className="rf-page-subtitle">{subtitle}</p>}
      </div>

      {actions && (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      )}
    </header>
  );
}
