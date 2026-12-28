import React from 'react';
import { useI18n } from '../../bridge/useI18n';
import { CloseIcon } from './Icons';

export type TagChipVariant =
  | 'default'
  | 'group'
  | 'major'
  | 'topic'
  | 'workstream'
  | 'priority'
  | 'status';

export interface TagChipProps {
  label: React.ReactNode;
  variant?: TagChipVariant;
  bg?: string;
  color?: string;
  icon?: React.ReactNode;
  tooltip?: string;
  className?: string;
  style?: React.CSSProperties;
  onClick?: (e: React.MouseEvent) => void;
  onRemove?: (e: React.MouseEvent) => void;
  removeTooltip?: string;
  removeClassName?: string;
}

const VARIANT_CLASSES: Record<TagChipVariant, string> = {
  default: 'tag',
  group: 'tag group-tag',
  major: 'tag major-tag',
  topic: 'tag',
  workstream: 'sl-card-workstream-pill',
  priority: 'sl-badge',
  status: 'sl-badge',
};

/**
 * Shared tag, workstream, priority, and status pill component.
 */
export function TagChip({
  label,
  variant = 'default',
  bg,
  color,
  icon,
  tooltip,
  className,
  style,
  onClick,
  onRemove,
  removeTooltip,
  removeClassName = 'tag-remove-btn',
}: TagChipProps): React.ReactElement {
  const { t } = useI18n();
  const removeLabel =
    removeTooltip ||
    (typeof label === 'string'
      ? t('common.removeTag', 'Remove {tag}', { tag: label })
      : t('common.remove', 'Remove'));
  const baseClass = VARIANT_CLASSES[variant];
  const classes = [baseClass, className || ''].filter(Boolean).join(' ');
  const resolvedStyle: React.CSSProperties | undefined =
    bg || color || style
      ? {
          ...(bg ? { background: bg } : {}),
          ...(color ? { color } : {}),
          ...(onClick ? { cursor: 'pointer' } : {}),
          ...style,
        }
      : onClick
        ? { cursor: 'pointer' }
        : undefined;

  return (
    <span className={classes} style={resolvedStyle} title={tooltip} onClick={onClick}>
      {icon}
      <span>{label}</span>
      {onRemove ? (
        <button
          type="button"
          className={removeClassName}
          title={removeLabel}
          aria-label={removeLabel}
          onClick={(e) => {
            e.stopPropagation();
            onRemove(e);
          }}
          style={{
            background: 'none',
            border: 'none',
            padding: 0,
            marginLeft: '3px',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            color: 'inherit',
          }}
        >
          <CloseIcon size={10} />
        </button>
      ) : null}
    </span>
  );
}
