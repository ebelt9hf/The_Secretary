import React, { useLayoutEffect, useState } from 'react';
import { useI18n } from '../../../bridge/useI18n';
import { EyeIcon } from '../../ui/Icons';

function EyeOffIcon(): React.ReactElement {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  );
}

/** A passphrase or password. It exists only in this state and is gone when the dialog closes. */
export interface SecretFieldState {
  value: string;
  setValue: React.Dispatch<React.SetStateAction<string>>;
  isVisible: boolean;
  setVisible: React.Dispatch<React.SetStateAction<boolean>>;
}

/** @param closeCount Of the dialog, from `cloudSyncDialogsStore`. */
export function useSecretField(closeCount: number): SecretFieldState {
  const [value, setValue] = useState('');
  const [isVisible, setVisible] = useState(false);
  useLayoutEffect(() => {
    setValue('');
    setVisible(false);
  }, [closeCount]);
  return { value, setValue, isVisible, setVisible };
}

export interface SecretFieldProps {
  field: SecretFieldState;
  id: string;
  name: string;
  autoComplete: 'current-password' | 'new-password';
  placeholder: string;
  i18nPlaceholder?: string;
  title: string;
  i18nTitle: string;
  toggleTitle: string;
  toggleButtonId?: string;
  required?: boolean;
  minLength?: number;
  inputStyle?: React.CSSProperties;
  wrapperStyle?: React.CSSProperties;
}

/** Password input with an eye button. Same markup as `PasswordField`, but its value and visibility are state. */
export function SecretField({
  field,
  id,
  name,
  autoComplete,
  placeholder,
  i18nPlaceholder,
  title,
  i18nTitle,
  toggleTitle,
  toggleButtonId,
  required,
  minLength,
  inputStyle,
  wrapperStyle,
}: SecretFieldProps): React.ReactElement {
  return (
    <div className="sc-modal-password-wrap" style={wrapperStyle}>
      <input
        id={id}
        name={name}
        type={field.isVisible ? 'text' : 'password'}
        autoComplete={autoComplete}
        placeholder={placeholder}
        className="prefs-input"
        style={inputStyle}
        value={field.value}
        required={required}
        minLength={minLength}
        title={title}
        data-i18n-title={i18nTitle}
        data-i18n-placeholder={i18nPlaceholder}
        onChange={(e) => field.setValue(e.target.value)}
      />
      <button
        type="button"
        id={toggleButtonId}
        className="sc-modal-eye-btn"
        onClick={() => field.setVisible(!field.isVisible)}
        title={toggleTitle}
        data-i18n-title="common.togglePasswordVisibility"
        aria-label={toggleTitle}
      >
        {field.isVisible ? <EyeOffIcon /> : <EyeIcon size={15} />}
      </button>
    </div>
  );
}

const VISUALLY_HIDDEN: React.CSSProperties = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  padding: 0,
  margin: '-1px',
  overflow: 'hidden',
  clip: 'rect(0,0,0,0)',
  border: 0,
};

/** Hidden username input, so that password managers can tell the vaults apart. */
export function VaultUsernameField({
  id,
  username,
  disabled,
}: {
  id: string;
  username: string;
  disabled?: boolean;
}): React.ReactElement {
  return (
    <input
      key={username}
      id={id}
      name="username"
      type="text"
      autoComplete="username"
      defaultValue={username}
      disabled={disabled}
      style={VISUALLY_HIDDEN}
      tabIndex={-1}
      aria-hidden="true"
    />
  );
}

/** "Remember passphrase on this device". Hidden where nothing can store the passphrase safely. */
export function RememberPassphraseCheckbox({
  id,
  isRemembered,
  isAvailable,
  onChange,
  size,
  labelStyle,
}: {
  id: string;
  isRemembered: boolean;
  isAvailable: boolean;
  onChange: (isRemembered: boolean) => void;
  size: string;
  labelStyle: React.CSSProperties;
}): React.ReactElement {
  const { t } = useI18n();
  const title = t(
    'sync.rememberPassphraseTooltip',
    'Save passphrase locally to automatically unlock vault on startup',
  );
  return (
    <label
      style={{
        display: isAvailable ? 'inline-flex' : 'none',
        alignItems: 'center',
        gap: '8px',
        cursor: 'pointer',
        fontWeight: 'normal',
        textTransform: 'none',
        color: 'var(--text)',
        ...labelStyle,
      }}
      title={title}
      data-i18n-title="sync.rememberPassphraseTooltip"
    >
      <input
        id={id}
        name={id}
        type="checkbox"
        checked={isRemembered}
        onChange={(e) => onChange(e.target.checked)}
        style={{ width: size, height: size, margin: 0, flexShrink: 0, accentColor: 'var(--accent)' }}
        title={title}
      />
      <span data-i18n="sync.rememberPassphraseLabel">
        {t('sync.rememberPassphraseLabel', 'Remember passphrase on this device')}
      </span>
    </label>
  );
}
