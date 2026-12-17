import React from 'react';
import { useI18n } from '../../bridge/useI18n';
import { CloseIcon } from './Icons';

export interface StatusBannerProps {
  id?: string;
  variant?: 'info' | 'warn' | 'danger' | 'success';
  icon?: React.ReactNode;
  title?: React.ReactNode;
  children?: React.ReactNode;
  action?: React.ReactNode;
  onDismiss?: () => void;
  dismissTooltip?: string;
  className?: string;
  style?: React.CSSProperties;
  role?: 'status' | 'alert';
}

/**
 * Shared inline alert/version/sync status banner (`sc-modal-banner`).
 */
export function StatusBanner({
  id,
  variant = 'info',
  icon,
  title,
  children,
  action,
  onDismiss,
  dismissTooltip,
  className = '',
  style,
  role = 'status',
}: StatusBannerProps): React.ReactElement {
  const { t } = useI18n();
  const resolvedDismissTitle = dismissTooltip || t('common.close', 'Close');

  return (
    <div
      id={id}
      role={role}
      className={`sc-modal-banner sc-modal-banner--${variant}${className ? ` ${className}` : ''}`}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '10px',
        ...style,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', minWidth: 0, flex: 1 }}>
        {icon ? <span style={{ flexShrink: 0, marginTop: '1px' }}>{icon}</span> : null}
        <div style={{ minWidth: 0, flex: 1 }}>
          {title ? <div style={{ fontWeight: 700, marginBottom: children ? '2px' : 0 }}>{title}</div> : null}
          {children}
        </div>
      </div>
      {(action || onDismiss) ? (
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
          {action}
          {onDismiss ? (
            <button
              type="button"
              className="btn-icon"
              title={resolvedDismissTitle}
              aria-label={resolvedDismissTitle}
              onClick={onDismiss}
              style={{
                background: 'none',
                border: 'none',
                color: 'inherit',
                cursor: 'pointer',
                padding: '2px',
                display: 'inline-flex',
                alignItems: 'center',
              }}
            >
              <CloseIcon size={13} />
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
