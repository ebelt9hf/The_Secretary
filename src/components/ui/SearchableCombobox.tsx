import React, { useEffect, useRef, useState } from 'react';
import { CloseIcon } from './Icons';

export interface PickerListItemMeta {
  index: number;
  isActive: boolean;
  isSelected: boolean;
}

export interface PickerListProps<T> {
  items: readonly T[];
  getItemKey: (item: T, index: number) => string;
  renderItem: (item: T, meta: PickerListItemMeta) => React.ReactNode;
  activeIndex?: number;
  selectedKeys?: ReadonlySet<string>;
  emptyMessage?: React.ReactNode;
  emptyClassName?: string;
  emptyStyle?: React.CSSProperties;
  listId?: string;
  listClassName?: string;
  listStyle?: React.CSSProperties;
  maxHeight?: string | number;
  ariaLabel?: string;
}

/**
 * Scrollable picker list primitive with empty state, active highlight index, and selected key tracking.
 */
export function PickerList<T>({
  items,
  getItemKey,
  renderItem,
  activeIndex = -1,
  selectedKeys,
  emptyMessage,
  emptyClassName,
  emptyStyle,
  listId,
  listClassName,
  listStyle,
  maxHeight,
  ariaLabel,
}: PickerListProps<T>): React.ReactElement {
  return (
    <div
      id={listId}
      role="listbox"
      aria-label={ariaLabel}
      className={listClassName}
      style={{
        overflowY: 'auto',
        ...(maxHeight !== undefined
          ? { maxHeight: typeof maxHeight === 'number' ? `${maxHeight}px` : maxHeight }
          : {}),
        ...listStyle,
      }}
    >
      {items.length === 0 ? (
        <div
          className={emptyClassName}
          style={
            emptyClassName
              ? emptyStyle
              : {
                  textAlign: 'center',
                  color: 'var(--text-muted)',
                  padding: 'var(--space-4, 16px)',
                  ...emptyStyle,
                }
          }
        >
          {emptyMessage}
        </div>
      ) : (
        items.map((item, index) => {
          const key = getItemKey(item, index);
          return (
            <React.Fragment key={key}>
              {renderItem(item, {
                index,
                isActive: index === activeIndex,
                isSelected: selectedKeys ? selectedKeys.has(key) : false,
              })}
            </React.Fragment>
          );
        })
      )}
    </div>
  );
}

export interface ComboboxChip {
  id: string;
  label: string;
  tooltip?: string;
  onRemove?: () => void;
}

export interface SearchableComboboxProps<T> {
  items: readonly T[];
  getItemKey: (item: T, index: number) => string;
  renderItem: (item: T, meta: PickerListItemMeta) => React.ReactNode;
  onSelect?: (item: T, index: number) => void;
  query?: string;
  defaultQuery?: string;
  onQueryChange?: (query: string) => void;
  debounceMs?: number;
  inputId: string;
  inputName?: string;
  inputType?: 'search' | 'text';
  inputClassName?: string;
  inputStyle?: React.CSSProperties;
  placeholder?: string;
  inputTitle?: string;
  autoFocus?: boolean;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  filterWrapClassName?: string;
  filterWrapStyle?: React.CSSProperties;
  headerExtra?: React.ReactNode;
  selectedChips?: readonly ComboboxChip[];
  selectedKeys?: ReadonlySet<string>;
  emptyMessage?: React.ReactNode;
  emptyClassName?: string;
  emptyStyle?: React.CSSProperties;
  listId?: string;
  listClassName?: string;
  listStyle?: React.CSSProperties;
  maxHeight?: string | number;
  onEscape?: () => void;
  enableKeyboardNav?: boolean;
  containerClassName?: string;
  containerStyle?: React.CSSProperties;
}

/**
 * Shared searchable combobox primitive: debounced filter input, optional multi-select chips,
 * keyboard navigation (ArrowDown/ArrowUp/Enter/Escape), and scrollable `PickerList`.
 */
export function SearchableCombobox<T>({
  items,
  getItemKey,
  renderItem,
  onSelect,
  query,
  defaultQuery = '',
  onQueryChange,
  debounceMs = 0,
  inputId,
  inputName,
  inputType = 'search',
  inputClassName,
  inputStyle,
  placeholder,
  inputTitle,
  autoFocus = false,
  inputRef: externalInputRef,
  filterWrapClassName,
  filterWrapStyle,
  headerExtra,
  selectedChips,
  selectedKeys,
  emptyMessage,
  emptyClassName,
  emptyStyle,
  listId,
  listClassName,
  listStyle,
  maxHeight,
  onEscape,
  enableKeyboardNav = true,
  containerClassName,
  containerStyle,
}: SearchableComboboxProps<T>): React.ReactElement {
  const isControlled = query !== undefined;
  const [internalQuery, setInternalQuery] = useState(isControlled ? query : defaultQuery);
  const [activeIndex, setActiveIndex] = useState(-1);
  const localInputRef = useRef<HTMLInputElement | null>(null);
  const resolvedInputRef = externalInputRef || localInputRef;
  const debounceTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (isControlled) {
      setInternalQuery(query);
    }
  }, [isControlled, query]);

  useEffect(() => {
    if (activeIndex >= items.length) {
      setActiveIndex(items.length > 0 ? 0 : -1);
    }
  }, [items.length, activeIndex]);

  useEffect(() => {
    if (!autoFocus || typeof window === 'undefined') return undefined;
    const timer = window.setTimeout(() => {
      resolvedInputRef.current?.focus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [autoFocus, resolvedInputRef]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const handleInputChange = (nextValue: string): void => {
    setInternalQuery(nextValue);
    setActiveIndex(items.length > 0 ? 0 : -1);
    if (!onQueryChange) return;
    if (debounceMs > 0 && typeof window !== 'undefined') {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = window.setTimeout(() => {
        onQueryChange(nextValue);
      }, debounceMs);
    } else {
      onQueryChange(nextValue);
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Escape') {
      if (onEscape) {
        event.preventDefault();
        event.stopPropagation();
        onEscape();
      }
      return;
    }
    if (!enableKeyboardNav || items.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % items.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? items.length - 1 : prev - 1));
    } else if (event.key === 'Enter' && onSelect) {
      const targetIndex = activeIndex >= 0 && activeIndex < items.length ? activeIndex : 0;
      const item = items[targetIndex];
      if (item !== undefined) {
        event.preventDefault();
        onSelect(item, targetIndex);
      }
    }
  };

  const inputEl = (
    <input
      ref={resolvedInputRef}
      id={inputId}
      name={inputName || inputId}
      type={inputType}
      className={inputClassName}
      style={inputStyle}
      placeholder={placeholder}
      title={inputTitle || placeholder}
      value={internalQuery}
      onChange={(e) => handleInputChange(e.target.value)}
      onKeyDown={handleKeyDown}
    />
  );

  return (
    <div className={containerClassName} style={containerStyle}>
      {selectedChips && selectedChips.length > 0 ? (
        <div
          className="sc-combobox-chips"
          style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginBottom: '6px' }}
        >
          {selectedChips.map((chip) => (
            <span
              key={chip.id}
              className="tag"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
            >
              <span>{chip.label}</span>
              {chip.onRemove ? (
                <button
                  type="button"
                  onClick={chip.onRemove}
                  title={chip.tooltip || chip.label}
                  aria-label={chip.tooltip || chip.label}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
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
          ))}
        </div>
      ) : null}

      {filterWrapClassName || filterWrapStyle || headerExtra ? (
        <div className={filterWrapClassName} style={filterWrapStyle}>
          {inputEl}
          {headerExtra}
        </div>
      ) : (
        inputEl
      )}

      <PickerList
        items={items}
        getItemKey={getItemKey}
        renderItem={renderItem}
        activeIndex={activeIndex}
        selectedKeys={selectedKeys}
        emptyMessage={emptyMessage}
        emptyClassName={emptyClassName}
        emptyStyle={emptyStyle}
        listId={listId}
        listClassName={listClassName}
        listStyle={listStyle}
        maxHeight={maxHeight}
      />
    </div>
  );
}
