import React from 'react';
import { useI18n } from '../../bridge/useI18n';
import { Modal } from './Modal';
import { ModalFooter } from './Modal';
import { ModalHeader, type ModalHeaderProps } from './ModalPrimitives';

const DIALOG_STYLE: React.CSSProperties = {
  maxWidth: '92vw',
  display: 'flex',
  flexDirection: 'column',
  gap: '1rem',
  padding: '1.4rem 1.6rem',
  boxSizing: 'border-box',
  borderRadius: 'var(--radius-lg)',
  boxShadow: '0 16px 40px rgba(0,0,0,0.4)',
};

export interface ConfirmModalProps {
  slotId: string;
  /** Panel width in px (capped at 92vw). */
  width?: number;
  className?: string;
  /** Extra panel styles, e.g. a danger border. */
  style?: React.CSSProperties;
  overlayStyle?: Partial<CSSStyleDeclaration>;
  overlayRole?: string;
  overlayAriaModal?: boolean;
  overlayAriaLabelledBy?: string;
  header: ModalHeaderProps;
  /** Dialog content between the header and the action row. */
  children?: React.ReactNode;
  /** Action buttons, rendered right-aligned (usually `DialogButton`s). */
  actions: React.ReactNode;
  actionsStyle?: React.CSSProperties;
}

/**
 * Standard confirmation / notice dialog: padded card panel + `ModalHeader` + content + right-aligned actions.
 * Compose actions with `DialogButton`.
 */
export function ConfirmModal({
  slotId,
  width = 520,
  className,
  style,
  overlayStyle,
  overlayRole,
  overlayAriaModal,
  overlayAriaLabelledBy,
  header,
  children,
  actions,
  actionsStyle,
}: ConfirmModalProps): React.ReactElement {
  return (
    <Modal
      slotId={slotId}
      className={className}
      dataAttrs={{ 'data-react-modal': 'true' }}
      overlayStyle={overlayStyle}
      overlayRole={overlayRole}
      overlayAriaModal={overlayAriaModal}
      overlayAriaLabelledBy={overlayAriaLabelledBy}
      style={{ ...DIALOG_STYLE, width: `min(${width}px, 92vw)`, ...style }}
    >
      <ModalHeader {...header} />
      {children}
      <ModalFooter alignEnd style={actionsStyle}>
        {actions}
      </ModalFooter>
    </Modal>
  );
}

export interface DialogButtonProps {
  variant?: 'secondary' | 'primary' | 'danger' | 'save';
  type?: 'button' | 'submit';
  /** i18n key + English fallback for the label. */
  labelKey: string;
  label: string;
  /** i18n key + English fallback for the hover tooltip. */
  tooltipKey: string;
  tooltip: string;
  onClick?: () => void;
  id?: string;
  className?: string;
  style?: React.CSSProperties;
  buttonRef?: (el: HTMLButtonElement | null) => void;
}

/** Localized dialog action button with a mandatory hover tooltip (`title`). */
export function DialogButton({
  variant = 'secondary',
  type = 'button',
  labelKey,
  label,
  tooltipKey,
  tooltip,
  onClick,
  id,
  className,
  style,
  buttonRef,
}: DialogButtonProps): React.ReactElement {
  const { t } = useI18n();
  return (
    <button
      type={type}
      id={id}
      ref={buttonRef}
      className={className || `btn btn-${variant}`}
      style={style}
      onClick={onClick}
      data-i18n={labelKey}
      data-i18n-title={tooltipKey}
      title={t(tooltipKey, tooltip)}
    >
      {t(labelKey, label)}
    </button>
  );
}
