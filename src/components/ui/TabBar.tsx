import React from 'react';

export interface TabBarItem<T extends string = string> {
  id: T;
  label: React.ReactNode;
  tooltip: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  btnId?: string;
  dataTab?: string;
  dataAttrs?: Record<`data-${string}`, string>;
  disabled?: boolean;
  className?: string;
}

export interface TabBarProps<T extends string = string> {
  tabs: readonly TabBarItem<T>[];
  activeTab: T;
  onSelect: (tabId: T) => void;
  className?: string;
  style?: React.CSSProperties;
  tabClassName?: string;
  activeClassName?: string;
  ariaLabel?: string;
  /** Render only the tab buttons fragment (for hosts that already provide the tablist container). */
  inlineOnly?: boolean;
}

/**
 * Shared accessible tab bar primitive with keyboard ArrowLeft/ArrowRight navigation.
 */
export function TabBar<T extends string = string>({
  tabs,
  activeTab,
  onSelect,
  className = 'md-tabs',
  style,
  tabClassName = 'md-tab',
  activeClassName = 'active',
  ariaLabel,
  inlineOnly = false,
}: TabBarProps<T>): React.ReactElement {
  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number): void => {
    if (tabs.length < 2) return;
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const delta = e.key === 'ArrowRight' ? 1 : -1;
    let nextIdx = (idx + delta + tabs.length) % tabs.length;
    let guard = 0;
    while (tabs[nextIdx]?.disabled && guard < tabs.length) {
      nextIdx = (nextIdx + delta + tabs.length) % tabs.length;
      guard++;
    }
    const nextTab = tabs[nextIdx];
    if (nextTab && !nextTab.disabled) {
      onSelect(nextTab.id);
    }
  };

  const buttons = tabs.map((tab, idx) => {
    const isActive = tab.id === activeTab;
    const classes = [tabClassName, isActive ? activeClassName : '', tab.className || '']
      .filter(Boolean)
      .join(' ');
    return (
      <button
        key={tab.id}
        type="button"
        id={tab.btnId}
        role="tab"
        aria-selected={isActive}
        disabled={tab.disabled}
        className={classes}
        data-tab={tab.dataTab ?? tab.id}
        title={tab.tooltip}
        onClick={() => onSelect(tab.id)}
        onKeyDown={(e) => handleKeyDown(e, idx)}
        {...tab.dataAttrs}
      >
        {tab.icon}
        <span>{tab.label}</span>
        {tab.badge !== undefined && tab.badge !== null ? (
          <span className="sc-tab-badge">{tab.badge}</span>
        ) : null}
      </button>
    );
  });

  if (inlineOnly) {
    return <>{buttons}</>;
  }

  return (
    <div className={className} role="tablist" aria-label={ariaLabel} style={style}>
      {buttons}
    </div>
  );
}

export interface SegmentedControlProps<T extends string = string> {
  options: readonly TabBarItem<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
  style?: React.CSSProperties;
  optionClassName?: string;
  activeClassName?: string;
  ariaLabel?: string;
}

/**
 * Shared segmented pill control built on top of `TabBar`.
 */
export function SegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  className = 'sc-segmented-control',
  style,
  optionClassName = 'sc-segmented-option',
  activeClassName = 'active',
  ariaLabel,
}: SegmentedControlProps<T>): React.ReactElement {
  return (
    <TabBar
      tabs={options}
      activeTab={value}
      onSelect={onChange}
      className={className}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        padding: '3px',
        background: 'var(--card-bg-alt)',
        border: '1px solid var(--card-border)',
        borderRadius: 'var(--radius-md)',
        ...style,
      }}
      tabClassName={optionClassName}
      activeClassName={activeClassName}
      ariaLabel={ariaLabel}
    />
  );
}
