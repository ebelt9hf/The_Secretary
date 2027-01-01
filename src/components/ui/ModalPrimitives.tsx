import React, { useCallback } from 'react';
import { useI18n } from '../../bridge/useI18n';
import { registerPasswordFieldInput } from '../../store/prefsStore';
import { DialogWindowButton } from './DialogHost';
import { CloseIcon, EyeIcon, EyeOffIcon } from './Icons';

export interface ModalCloseButtonProps {
  id?: string;
  onClick: () => void;
  title?: string;
  i18nTitle?: string;
  className?: string;
  iconSize?: number;
}

/** Standardized modal close button with localized tooltip and CloseIcon. */
export function ModalCloseButton({
  id,
  onClick,
  title,
  i18nTitle = 'common.close',
  className = 'btn btn-secondary modal-close-icon-btn',
  iconSize = 14,
}: ModalCloseButtonProps): React.ReactElement {
  const { t } = useI18n();
  const resolvedTitle = title || t('common.close', 'Close dialog');

  return (
    <button
      type="button"
      id={id}
      className={className}
      onClick={onClick}
      title={resolvedTitle}
      data-i18n-title={i18nTitle}
      aria-label={resolvedTitle}
    >
      <CloseIcon size={iconSize} />
    </button>
  );
}

export interface ModalHeaderProps {
  title: React.ReactNode;
  titleId?: string;
  titleI18n?: string;
  titleRef?: (el: HTMLElement | null) => void;
  titleStyle?: React.CSSProperties;
  subtitle?: React.ReactNode;
  subtitleI18n?: string;
  icon?: React.ReactNode;
  iconVariant?: 'accent' | 'warn' | 'danger' | 'success';
  /** Render `icon` directly inside the title row instead of wrapping it in `.sc-modal-icon-badge`. */
  plainIcon?: boolean;
  iconStyle?: React.CSSProperties;
  leftSlot?: React.ReactNode;
  onClose?: () => void;
  closeId?: string;
  closeTitle?: string;
  closeI18nTitle?: string;
  alignCenter?: boolean;
  style?: React.CSSProperties;
}

/** Standardized modal header with optional leading slot, badge icon, title, subtitle, and close button. */
export function ModalHeader({
  title,
  titleId,
  titleI18n,
  titleRef,
  titleStyle,
  subtitle,
  subtitleI18n,
  icon,
  iconVariant = 'accent',
  plainIcon = false,
  iconStyle,
  leftSlot,
  onClose,
  closeId,
  closeTitle,
  closeI18nTitle,
  alignCenter = false,
  style,
}: ModalHeaderProps): React.ReactElement {
  const badgeClass =
    iconVariant === 'accent'
      ? 'sc-modal-icon-badge'
      : `sc-modal-icon-badge sc-modal-icon-badge--${iconVariant}`;

  return (
    <div
      className={`sc-modal-header${alignCenter ? ' sc-modal-header--center' : ''}`}
      style={style}
    >
      <div style={{ minWidth: 0, flex: 1 }}>
        <div className="sc-modal-header-main">
          {leftSlot}
          <h2 className="sc-modal-title-row" style={titleStyle}>
            {icon &&
              (plainIcon ? (
                icon
              ) : (
                <span className={badgeClass} style={iconStyle}>
                  {icon}
                </span>
              ))}
            <span id={titleId} ref={titleRef} data-i18n={titleI18n}>
              {title}
            </span>
          </h2>
        </div>
        {subtitle && (
          <p className="sc-modal-subtitle" data-i18n={subtitleI18n}>
            {subtitle}
          </p>
        )}
      </div>
      <DialogWindowButton />
      {onClose && (
        <ModalCloseButton
          id={closeId}
          onClick={onClose}
          title={closeTitle}
          i18nTitle={closeI18nTitle}
        />
      )}
    </div>
  );
}

export interface PasswordFieldProps {
  id: string;
  name?: string;
  autoComplete?: string;
  placeholder?: string;
  i18nPlaceholder?: string;
  title?: string;
  i18nTitle?: string;
  className?: string;
  inputStyle?: React.CSSProperties;
  value?: string;
  readOnly?: boolean;
  /** Set it together with `onToggle` to control the visibility from React state. */
  isVisible?: boolean;
  required?: boolean;
  minLength?: number;
  toggleButtonId?: string;
  toggleTitle?: string;
  toggleI18nTitle?: string;
  inputRef?: (el: HTMLInputElement | null) => void;
  wrapperStyle?: React.CSSProperties;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onInput?: (e: React.InputEvent<HTMLInputElement>) => void;
  onToggle?: (btn: HTMLButtonElement) => void;
}

/** Standardized password / passphrase input with explicit id+name and eye visibility toggle. */
export function PasswordField({
  id,
  name,
  autoComplete = 'current-password',
  placeholder,
  i18nPlaceholder,
  title,
  i18nTitle,
  className = 'prefs-input',
  inputStyle,
  value,
  readOnly,
  isVisible = false,
  required,
  minLength,
  toggleButtonId,
  toggleTitle,
  toggleI18nTitle = 'common.togglePasswordVisibility',
  inputRef,
  wrapperStyle,
  onChange,
  onInput,
  onToggle,
}: PasswordFieldProps): React.ReactElement {
  const { t } = useI18n();
  const resolvedToggleTitle =
    toggleTitle || t('common.togglePasswordVisibility', 'Toggle password visibility');
  const setInputRef = useCallback(
    (el: HTMLInputElement | null) => {
      registerPasswordFieldInput(id, el);
      inputRef?.(el);
    },
    [id, inputRef],
  );

  return (
    <div className="sc-modal-password-wrap" style={wrapperStyle}>
      <input
        id={id}
        name={name || id}
        ref={setInputRef}
        type={isVisible ? 'text' : 'password'}
        autoComplete={autoComplete}
        placeholder={placeholder}
        className={className}
        style={inputStyle}
        value={value}
        readOnly={readOnly}
        required={required}
        minLength={minLength}
        title={title}
        data-i18n-title={i18nTitle}
        data-i18n-placeholder={i18nPlaceholder}
        onChange={onChange}
        onInput={onInput}
      />
      <button
        type="button"
        id={toggleButtonId}
        className="sc-modal-eye-btn"
        onClick={(e) => {
          if (onToggle) {
            onToggle(e.currentTarget);
          } else {
            window.togglePassVisibility?.(id, e.currentTarget);
          }
        }}
        title={resolvedToggleTitle}
        data-i18n-title={toggleI18nTitle}
        aria-label={resolvedToggleTitle}
      >
        {isVisible ? <EyeOffIcon /> : <EyeIcon size={15} />}
      </button>
    </div>
  );
}

export interface ModalAlertBannerProps {
  variant?: 'info' | 'warn' | 'danger' | 'success';
  icon?: React.ReactNode;
  children: React.ReactNode;
  id?: string;
  style?: React.CSSProperties;
  className?: string;
}

/** Standardized alert / status callout banner inside modals and panels. */
export function ModalAlertBanner({
  variant = 'info',
  icon,
  children,
  id,
  style,
  className = '',
}: ModalAlertBannerProps): React.ReactElement {
  return (
    <div
      id={id}
      className={`sc-modal-banner sc-modal-banner--${variant}${className ? ` ${className}` : ''}`}
      style={style}
    >
      {icon && <span style={{ flexShrink: 0, marginTop: '1px' }}>{icon}</span>}
      <div style={{ minWidth: 0, flex: 1 }}>{children}</div>
    </div>
  );
}
