import React from 'react';

export interface PrefsSectionProps {
  id: string;
  sectionRef?: (el: HTMLElement | null) => void;
  style?: React.CSSProperties;
  className?: string;
  title?: React.ReactNode;
  titleI18n?: string;
  titleStyle?: React.CSSProperties;
  icon?: React.ReactNode;
  description?: React.ReactNode;
  descriptionI18n?: string;
  descriptionStyle?: React.CSSProperties;
  children: React.ReactNode;
}

/** Standardized Preferences section container (`.prefs-section`) with optional icon heading and description. */
export function PrefsSection({
  id,
  sectionRef,
  style,
  className,
  title,
  titleI18n,
  titleStyle,
  icon,
  description,
  descriptionI18n,
  descriptionStyle,
  children,
}: PrefsSectionProps): React.ReactElement {
  return (
    <div
      className={className ? `prefs-section ${className}` : 'prefs-section'}
      id={id}
      ref={sectionRef}
      style={style}
    >
      {title &&
        (icon ? (
          <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px', ...titleStyle }}>
            {icon}
            <span data-i18n={titleI18n}>{title}</span>
          </h3>
        ) : (
          <h3 style={titleStyle} data-i18n={titleI18n}>
            {title}
          </h3>
        ))}
      {description && (
        <p className="prefs-desc" style={descriptionStyle} data-i18n={descriptionI18n}>
          {description}
        </p>
      )}
      {children}
    </div>
  );
}

export interface SettingRowProps {
  id?: string;
  rowRef?: (el: HTMLElement | null) => void;
  className?: string;
  subsection?: boolean;
  style?: React.CSSProperties;
  label?: React.ReactNode;
  labelId?: string;
  labelI18n?: string;
  labelStyle?: React.CSSProperties;
  labelAsSpan?: boolean;
  htmlFor?: string;
  hint?: React.ReactNode;
  hintId?: string;
  hintI18n?: string;
  hintClassName?: string;
  hintStyle?: React.CSSProperties;
  children: React.ReactNode;
}

/** Adds a blank option for a value that a select does not list, so that it is not shown as another one. */
export function UnlistedOption({
  value,
  listed,
}: {
  value: string;
  listed: readonly string[];
}): React.ReactElement | null {
  return listed.includes(value) ? null : <option value={value} hidden />;
}

/** Standardized Preferences setting row (`.prefs-row`) with optional label/subsection header and hint. */
export function SettingRow({
  id,
  rowRef,
  className,
  subsection = false,
  style,
  label,
  labelId,
  labelI18n,
  labelStyle,
  labelAsSpan = false,
  htmlFor,
  hint,
  hintId,
  hintI18n,
  hintClassName,
  hintStyle,
  children,
}: SettingRowProps): React.ReactElement {
  const rowClass = ['prefs-row', subsection ? 'prefs-subsection' : '', className || '']
    .filter(Boolean)
    .join(' ');
  const labelClass = subsection ? 'prefs-label prefs-subtitle' : 'prefs-label';

  return (
    <div id={id} ref={rowRef} className={rowClass} style={style}>
      {label &&
        (labelAsSpan || !htmlFor ? (
          <span id={labelId} className={labelClass} style={labelStyle} data-i18n={labelI18n}>
            {label}
          </span>
        ) : (
          <label
            id={labelId}
            className={labelClass}
            style={labelStyle}
            htmlFor={htmlFor}
            data-i18n={labelI18n}
          >
            {label}
          </label>
        ))}
      {children}
      {hint && (
        <small
          id={hintId}
          className={hintClassName}
          style={{ display: 'block', color: '#6b7280', marginTop: '.3rem', ...hintStyle }}
          data-i18n={hintI18n}
        >
          {hint}
        </small>
      )}
    </div>
  );
}
