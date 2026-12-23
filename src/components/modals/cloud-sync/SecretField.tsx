import React, { useLayoutEffect, useState } from 'react';
import { useI18n } from '../../../bridge/useI18n';
import { PasswordField } from '../../ui/ModalPrimitives';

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
  inputRef?: (el: HTMLInputElement | null) => void;
}

/** Password input with an eye button. Delegates markup to `PasswordField`, managing value and visibility in React state. */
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
  inputRef,
}: SecretFieldProps): React.ReactElement {
  return (
    <PasswordField
      id={id}
      name={name}
      inputRef={inputRef}
      isVisible={field.isVisible}
      autoComplete={autoComplete}
      placeholder={placeholder}
      i18nPlaceholder={i18nPlaceholder}
      className="prefs-input"
      inputStyle={inputStyle}
      wrapperStyle={wrapperStyle}
      value={field.value}
      required={required}
      minLength={minLength}
      title={title}
      i18nTitle={i18nTitle}
      toggleButtonId={toggleButtonId}
      toggleTitle={toggleTitle}
      toggleI18nTitle="common.togglePasswordVisibility"
      onChange={(e) => field.setValue(e.target.value)}
      onToggle={() => field.setVisible(!field.isVisible)}
    />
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
