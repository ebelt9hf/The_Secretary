import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../../bridge/useI18n';
import { acquireBlockingDialogOverlay } from '../../store/dialogStore';

export interface ProgressModalProps {
  isOpen: boolean;
  title: React.ReactNode;
  message?: React.ReactNode;
  detail?: React.ReactNode;
  /** Determinate percentage (0..100). Pass `null` or `undefined` for an indeterminate bar. */
  percent?: number | null;
  showSpinner?: boolean;
  showPercent?: boolean;
  /** Always render the detail element (hidden when `detail` is falsy) for legacy layout parity. */
  renderDetailPlaceholder?: boolean;
  cancelLabel?: string;
  cancelTooltip?: string;
  onCancel?: () => void;
  portal?: boolean;
  zIndex?: number;
  overlayId?: string;
  overlayClassName?: string;
  overlayStyle?: React.CSSProperties;
  dialogClassName?: string;
  dialogStyle?: React.CSSProperties;
  spinnerStyle?: React.CSSProperties;
  titleId?: string;
  titleClassName?: string;
  titleStyle?: React.CSSProperties;
  messageId?: string;
  messageClassName?: string;
  messageStyle?: React.CSSProperties;
  barContainerClassName?: string;
  barContainerStyle?: React.CSSProperties;
  barTrackClassName?: string;
  barTrackStyle?: React.CSSProperties;
  barFillId?: string;
  barFillClassName?: string;
  barFillStyle?: React.CSSProperties;
  percentId?: string;
  percentClassName?: string;
  percentStyle?: React.CSSProperties;
  detailClassName?: string;
  detailStyle?: React.CSSProperties;
  dataAttrs?: Record<`data-${string}`, string>;
}

/**
 * Shared blocking progress modal with spinner, determinate/indeterminate progress bar,
 * optional percentage readout, detail text, and optional cancel button.
 */
export function ProgressModal({
  isOpen,
  title,
  message,
  detail,
  percent,
  showSpinner = true,
  showPercent = false,
  renderDetailPlaceholder = false,
  cancelLabel,
  cancelTooltip,
  onCancel,
  portal = false,
  zIndex = 99999,
  overlayId,
  overlayClassName = 'dialog-overlay planner-progress-overlay',
  overlayStyle,
  dialogClassName = 'dialog-box planner-progress-dialog',
  dialogStyle,
  spinnerStyle,
  titleId,
  titleClassName = 'planner-progress-title',
  titleStyle,
  messageId,
  messageClassName = 'planner-progress-message',
  messageStyle,
  barContainerClassName = 'planner-progress-bar-container',
  barContainerStyle,
  barTrackClassName,
  barTrackStyle,
  barFillId,
  barFillClassName = 'planner-progress-bar-fill',
  barFillStyle,
  percentId,
  percentClassName = 'planner-progress-percent',
  percentStyle,
  detailClassName = 'planner-progress-detail',
  detailStyle,
  dataAttrs,
}: ProgressModalProps): React.ReactElement | null {
  const { t } = useI18n();

  useEffect(() => {
    if (!isOpen) return;
    return acquireBlockingDialogOverlay();
  }, [isOpen]);

  if (!isOpen) return null;

  const isIndeterminate = percent === null || percent === undefined || Number.isNaN(Number(percent));
  const clampedPercent = isIndeterminate ? 0 : Math.max(0, Math.min(100, Number(percent)));
  const resolvedCancelLabel = cancelLabel || t('common.cancel', 'Cancel');
  const resolvedCancelTooltip = cancelTooltip || t('common.cancelTooltip', 'Cancel operation');

  const fillBar = (
    <div
      id={barFillId}
      className={barFillClassName}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={isIndeterminate ? undefined : Math.round(clampedPercent)}
      style={{
        width: isIndeterminate ? '40%' : `${clampedPercent}%`,
        ...(isIndeterminate ? { animation: 'secretaryIndeterminate 1.4s ease-in-out infinite' } : {}),
        ...barFillStyle,
      }}
    />
  );

  const modalNode = (
    <div
      id={overlayId}
      className={overlayClassName}
      style={{ zIndex, ...overlayStyle }}
      {...dataAttrs}
    >
      <div
        className={dialogClassName}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        style={dialogStyle}
      >
        {showSpinner ? (
          <div className="planner-progress-spinner" aria-hidden="true" style={spinnerStyle} />
        ) : null}

        <div id={titleId} className={titleClassName} style={titleStyle}>
          {title}
        </div>

        {message !== undefined && message !== null && message !== '' ? (
          <div id={messageId} className={messageClassName} style={messageStyle}>
            {message}
          </div>
        ) : null}

        <div className={barContainerClassName} style={barContainerStyle}>
          {barTrackClassName || barTrackStyle ? (
            <div className={barTrackClassName} style={barTrackStyle}>
              {fillBar}
            </div>
          ) : (
            fillBar
          )}
        </div>

        {showPercent && !isIndeterminate ? (
          <div id={percentId} className={percentClassName} style={percentStyle}>
            {`${Math.round(clampedPercent)}%`}
          </div>
        ) : null}

        {detail || renderDetailPlaceholder ? (
          <div
            className={detailClassName}
            style={{
              display: detail ? 'block' : 'none',
              ...detailStyle,
            }}
          >
            {detail}
          </div>
        ) : null}

        {onCancel ? (
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.75rem' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              title={resolvedCancelTooltip}
              onClick={onCancel}
            >
              {resolvedCancelLabel}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );

  if (portal && typeof document !== 'undefined' && document.body) {
    return createPortal(modalNode, document.body);
  }
  return modalNode;
}
