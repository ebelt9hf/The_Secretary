import React from 'react';
import { Modal, ModalFooter } from './Modal';
import { ModalHeader, type ModalHeaderProps } from './ModalPrimitives';

const FORM_DIALOG_STYLE: React.CSSProperties = {
  width: '90%',
  borderRadius: 'var(--radius-lg)',
  boxShadow: '0 12px 36px rgba(0,0,0,0.35)',
};

export interface FormModalProps {
  slotId: string;
  /** Panel max-width in px (default 440). */
  width?: number;
  className?: string;
  style?: React.CSSProperties;
  header: ModalHeaderProps;
  description?: React.ReactNode;
  descriptionI18n?: string;
  descriptionStyle?: React.CSSProperties;
  formId: string;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
  beforeForm?: React.ReactNode;
  children: React.ReactNode;
  actions: React.ReactNode;
  actionsStyle?: React.CSSProperties;
}

/**
 * Standard form dialog: `.modal` card + `ModalHeader` + optional description + `<form>` with `ModalFooter`.
 */
export function FormModal({
  slotId,
  width = 440,
  className,
  style,
  header,
  description,
  descriptionI18n,
  descriptionStyle,
  formId,
  onSubmit,
  beforeForm,
  children,
  actions,
  actionsStyle,
}: FormModalProps): React.ReactElement {
  return (
    <Modal
      slotId={slotId}
      className={className}
      dataAttrs={{ 'data-react-modal': 'true' }}
      style={{ ...FORM_DIALOG_STYLE, maxWidth: `${width}px`, ...style }}
    >
      {beforeForm}
      <ModalHeader {...header} />
      {description && (
        <p
          style={{
            margin: '0.2rem 0 0.8rem 0',
            fontSize: 'var(--font-size-ui)',
            color: 'var(--text-muted)',
            lineHeight: 1.45,
            ...descriptionStyle,
          }}
          data-i18n={descriptionI18n}
        >
          {description}
        </p>
      )}
      <form
        id={formId}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(e);
        }}
        style={{ margin: 0 }}
      >
        {children}
        <ModalFooter style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', ...actionsStyle }}>
          {actions}
        </ModalFooter>
      </form>
    </Modal>
  );
}
