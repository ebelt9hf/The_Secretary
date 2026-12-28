import React from 'react';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  actionLabel?: React.ReactNode;
  actionTooltip?: string;
  onAction?: () => void;
  actionClassName?: string;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Shared empty-state placeholder with optional icon, title, description, and action CTA.
 */
export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  actionTooltip,
  onAction,
  actionClassName = 'btn btn-sm btn-accent',
  className = 'sc-empty-state',
  style,
}: EmptyStateProps): React.ReactElement {
  return (
    <div
      className={className}
      style={{
        textAlign: 'center',
        color: 'var(--text-muted)',
        padding: 'var(--space-4, 1.5rem)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '0.45rem',
        ...style,
      }}
    >
      {icon ? (
        <div className="sc-empty-state-icon" aria-hidden="true" style={{ opacity: 0.75 }}>
          {icon}
        </div>
      ) : null}
      <div className="sc-empty-state-title" style={{ fontSize: 'var(--font-size-body)', fontWeight: 600 }}>
        {title}
      </div>
      {description ? (
        <div
          className="sc-empty-state-desc"
          style={{ fontSize: 'var(--font-size-small)', maxWidth: '360px', lineHeight: 1.4 }}
        >
          {description}
        </div>
      ) : null}
      {actionLabel && onAction ? (
        <button
          type="button"
          className={actionClassName}
          style={{ marginTop: '0.35rem' }}
          title={actionTooltip || (typeof actionLabel === 'string' ? actionLabel : undefined)}
          onClick={onAction}
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}
