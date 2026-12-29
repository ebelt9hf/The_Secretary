import React, { useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../bridge/useI18n';
import { shortMonthName, twoLetterDayNames } from '../services/dateNames';
import {
  ArchiveIcon,
  BarChartIcon,
  BotIcon,
  CalendarIcon,
  CheckSquareIcon,
  ChevronDownIcon,
  ClockIcon,
  DocIcon,
  FolderIcon,
  MoonIcon,
  PhoneIcon,
  ScaleIcon,
  SearchIcon,
  SettingsIcon,
  SparklesIcon,
  UserIcon,
  UsersIcon,
  WorkstreamIcon,
} from './ui/Icons';
import type {
  OmnibarPreviewCard,
  OmnibarResultItem,
  OmnibarSectionDef,
  OmnibarSegmentedBarState,
} from '../types/secretary';
import {
  getOmnibarSegmentedInputElement,
  registerOmnibarInputElement,
  registerOmnibarSegmentedInputElement,
  setOmnibarSegmentedTextStore,
  useOmnibarState,
} from '../store/omnibarStore';

const QUICK_TIMES = ['09:00', '10:00', '11:00', '13:00', '14:00', '15:00', '15:30', '16:00', '17:00'] as const;

const ENTRY_ICONS: Record<string, React.ComponentType<{ size?: number }>> = {
  '📥': ArchiveIcon,
  '📅': CalendarIcon,
  '📝': DocIcon,
  '✅': CheckSquareIcon,
  '📞': PhoneIcon,
  '⚖️': ScaleIcon,
  '🔍': SearchIcon,
  '⏱️': ClockIcon,
  '🕒': ClockIcon,
  '👤': UserIcon,
  '📁': FolderIcon,
  '🤖': BotIcon,
};

/** Draws the app's own icon for an entry type; other marks (priority dots) stay as they are. */
function renderEntryIcon(icon: string, size = 16): React.ReactNode {
  const Icon = ENTRY_ICONS[icon];
  return Icon ? <Icon size={size} /> : icon;
}

function renderOmnibarResultIcon(icon?: string): React.ReactNode {
  switch (icon) {
    case 'notes':
      return <DocIcon size={16} />;
    case 'planner':
      return <CalendarIcon size={16} />;
    case 'todos':
      return <CheckSquareIcon size={16} />;
    case 'workstream':
      return <WorkstreamIcon size={16} />;
    case 'retro':
      return <BarChartIcon size={16} />;
    case 'dailyReview':
      return <MoonIcon size={16} />;
    case 'ai':
      return <SparklesIcon size={16} />;
    case 'team':
      return <UsersIcon size={16} />;
    case 'prefs':
      return <SettingsIcon size={16} />;
    default:
      return icon ? renderEntryIcon(icon) : <DocIcon size={16} />;
  }
}

function formatIsoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function renderHighlightedTitle(text: string, query: string): React.ReactNode {
  const safeText = String(text || '');
  const trimmed = String(query || '').trim();
  if (!safeText || !trimmed) return safeText;
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (!escaped) return safeText;
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = safeText.split(regex);
  return parts.map((part, idx) =>
    idx % 2 === 1 ? <mark key={idx}>{part}</mark> : <React.Fragment key={idx}>{part}</React.Fragment>,
  );
}

function OmnibarDateTimePopover({
  secIndex,
  segmented,
}: {
  secIndex: number;
  segmented: OmnibarSegmentedBarState;
}): React.ReactElement {
  const { t } = useI18n();
  const year = segmented.calYear;
  const month = segmented.calMonth;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDay = new Date(year, month, 1).getDay();
  const startOffset = (firstDay + 6) % 7;

  const today = new Date();
  const todayStr = formatIsoDate(today);
  const tom = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  const tomStr = formatIsoDate(tom);

  const todayLabel = t('omnibar.calToday', 'Today');
  const tomorrowLabel = t('omnibar.calTomorrow', 'Tomorrow');

  const leadingBlanks = Array.from({ length: startOffset }, (_, i) => (
    <div key={`blank-${i}`} className="omnibar-cal-day" style={{ opacity: 0.2 }} />
  ));

  const dayCells = Array.from({ length: daysInMonth }, (_, i) => {
    const dayNum = i + 1;
    const dStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
    const isToday = dStr === todayStr;
    const isSelected =
      (segmented.date === 'today' && isToday) ||
      (segmented.date === 'tomorrow' && dStr === tomStr) ||
      segmented.date === dStr;

    return (
      <div
        key={dStr}
        className={`omnibar-cal-day${isToday ? ' today' : ''}${isSelected ? ' selected' : ''}`}
        onClick={(e) => {
          e.stopPropagation();
          window.OmnibarController?.setDateTimeDate?.(dStr);
        }}
      >
        {dayNum}
      </div>
    );
  });

  return (
    <div
      className="omnibar-datetime-popover"
      id={`omnibar-datetime-${secIndex}`}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="omnibar-dt-quick-dates">
        <button
          type="button"
          className={`omnibar-dt-chip${segmented.date === 'today' ? ' active' : ''}`}
          title={t('omnibar.selectDateTooltip', 'Set date to {date}').replace('{date}', todayLabel)}
          onClick={(e) => {
            e.stopPropagation();
            window.OmnibarController?.setDateTimeDate?.('today');
          }}
        >
          <CalendarIcon size={14} /> {todayLabel}
        </button>
        <button
          type="button"
          className={`omnibar-dt-chip${segmented.date === 'tomorrow' ? ' active' : ''}`}
          title={t('omnibar.selectDateTooltip', 'Set date to {date}').replace('{date}', tomorrowLabel)}
          onClick={(e) => {
            e.stopPropagation();
            window.OmnibarController?.setDateTimeDate?.('tomorrow');
          }}
        >
          <CalendarIcon size={14} /> {tomorrowLabel}
        </button>
      </div>

      <div className="omnibar-dt-time-row">
        <span className="omnibar-dt-time-label">
          <ClockIcon size={14} /> {t('omnibar.sectionTime', 'Time')}:
        </span>
        <input
          type="time"
          id="omnibar-time-input"
          name="omnibar-time-input"
          className="omnibar-time-input"
          value={segmented.time || '15:30'}
          title={t('omnibar.sectionTime', 'Time')}
          onChange={(e) => window.OmnibarController?.setDateTimeTime?.(e.target.value)}
        />
      </div>

      <div className="omnibar-dt-quick-times">
        {QUICK_TIMES.map((qt) => (
          <button
            key={qt}
            type="button"
            className={`omnibar-dt-time-pill${segmented.time === qt ? ' active' : ''}`}
            title={t('omnibar.selectTimeTooltip', 'Set time to {time}').replace('{time}', qt)}
            onClick={(e) => {
              e.stopPropagation();
              window.OmnibarController?.setDateTimeTime?.(qt);
            }}
          >
            {qt}
          </button>
        ))}
      </div>

      <div className="omnibar-cal-header" style={{ marginTop: '6px' }}>
        <button
          type="button"
          className="omnibar-cal-btn"
          title={t('omnibar.prevMonthTooltip', 'Previous month')}
          onClick={(e) => {
            e.stopPropagation();
            window.OmnibarController?.changeCalMonth?.(-1);
          }}
        >
          ‹
        </button>
        <span>
          {shortMonthName(month)} {year}
        </span>
        <button
          type="button"
          className="omnibar-cal-btn"
          title={t('omnibar.nextMonthTooltip', 'Next month')}
          onClick={(e) => {
            e.stopPropagation();
            window.OmnibarController?.changeCalMonth?.(1);
          }}
        >
          ›
        </button>
      </div>

      <div className="omnibar-cal-grid">
        {twoLetterDayNames().map((day) => (
          <div key={day} className="omnibar-cal-day-label">
            {day}
          </div>
        ))}
        {leadingBlanks}
        {dayCells}
      </div>
    </div>
  );
}

function OmnibarSegmentedSection({
  sec,
  idx,
  segmented,
}: {
  sec: OmnibarSectionDef;
  idx: number;
  segmented: OmnibarSegmentedBarState;
}): React.ReactElement {
  const { t } = useI18n();
  const isActive = idx === segmented.activeSectionIndex;
  const isComboOpen = segmented.comboOpen && segmented.comboSectionIndex === idx;

  if (!sec.isSelective) {
    return (
      <div
        className={`omnibar-section omnibar-section-freetext${isActive ? ' active' : ''}`}
        data-section-index={idx}
        onClick={() => window.OmnibarController?.onSectionClick?.(idx)}
        role="textbox"
      >
        <input
          ref={registerOmnibarSegmentedInputElement}
          type="text"
          className="omnibar-section-input"
          id="omnibar-segmented-input"
          name="omnibar-segmented-input"
          value={sec.value || ''}
          placeholder={sec.placeholder || ''}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => window.OmnibarController?.onFreeTextInput?.(e.target.value)}
          onKeyDown={(e) => window.OmnibarController?.onSectionKeyDown?.(e.nativeEvent, idx)}
        />
      </div>
    );
  }

  const displayText = sec.displayValue || sec.value || '';
  const titleTooltip =
    sec.type === 'action'
      ? t('omnibar.typeSelectorTooltip', 'Select entry type')
      : `${sec.label}: ${displayText}`;
  const items = sec.options || [];

  return (
    <div
      className={`omnibar-section${isActive ? ' active' : ''}`}
      data-section-index={idx}
      data-section-type={sec.type}
      onClick={() => window.OmnibarController?.onSectionClick?.(idx)}
      tabIndex={0}
      onKeyDown={(e) => window.OmnibarController?.onSectionKeyDown?.(e.nativeEvent, idx)}
      title={titleTooltip}
      role="button"
      aria-haspopup="listbox"
      aria-expanded={isComboOpen}
    >
      {sec.type !== 'action' ? <span className="omnibar-section-label">{sec.label}:</span> : null}
      <span className="omnibar-section-value">
        {sec.icon ? (
          <>
            <span style={{ marginRight: '2px' }} aria-hidden="true">
              {renderEntryIcon(sec.icon, 14)}
            </span>{' '}
          </>
        ) : null}
        {sec.badgeClass ? (
          <span className={sec.badgeClass}>{displayText}</span>
        ) : (
          displayText
        )}
      </span>
      <span className="omnibar-section-arrow" aria-hidden="true">
        <ChevronDownIcon size={12} />
      </span>
      {isComboOpen ? (
        sec.type === 'datetime' ? (
          <OmnibarDateTimePopover secIndex={idx} segmented={segmented} />
        ) : (
          <div className="omnibar-section-combo" id={`omnibar-combo-${idx}`} role="listbox">
            {items.map((opt, oIdx) => (
              <div
                key={opt.id}
                className={`omnibar-combo-item${oIdx === segmented.comboSelectedIndex ? ' selected' : ''}`}
                role="option"
                aria-selected={oIdx === segmented.comboSelectedIndex}
                onClick={(e) => {
                  e.stopPropagation();
                  window.OmnibarController?.selectComboOption?.(idx, opt.id);
                }}
              >
                <span aria-hidden="true">{opt.icon || '•'}</span>
                <span>{opt.label}</span>
                {opt.meta ? <span className="omnibar-combo-item-meta">{opt.meta}</span> : null}
              </div>
            ))}
          </div>
        )
      ) : null}
    </div>
  );
}

function OmnibarPreviewCardView({ card }: { card: OmnibarPreviewCard }): React.ReactElement {
  return (
    <div
      className="omnibar-preview-card"
      data-react-omnibar-preview="true"
      role="button"
      style={{ cursor: 'pointer' }}
      onClick={() => {
        const input = getOmnibarSegmentedInputElement();
        if (input && !input.value.trim()) input.focus(); // nothing to create yet
        else window.OmnibarController?.submitSegmented?.();
      }}
    >
      <div className="omnibar-preview-header">
        <span className="omnibar-preview-type">
          <span aria-hidden="true">{renderEntryIcon(card.typeIcon, 14)}</span> {card.typeLabel}
        </span>
        {card.urgencyBadge ? (
          <span className={`badge-urgency ${card.urgencyBadge.className}`}>
            {card.urgencyBadge.text}
          </span>
        ) : null}
        {card.headerTag ? (
          <span className="omnibar-preview-tag">
            {card.headerTag.icon ? <>{renderEntryIcon(card.headerTag.icon, 12)} </> : null}
            {card.headerTag.label}
          </span>
        ) : null}
      </div>
      <div className="omnibar-preview-title">{card.title}</div>
      <div className="omnibar-preview-meta">
        {card.metaTags?.map((tag, idx) => (
          <span key={`tag-${idx}-${tag.label}`} className="omnibar-preview-tag">
            {tag.icon ? <>{renderEntryIcon(tag.icon, 12)} </> : null}
            {tag.label}
          </span>
        ))}
        {card.metaTexts?.map((text, idx) => (
          <span key={`txt-${idx}`}>{text}</span>
        ))}
        <span className="omnibar-preview-kbd">
          <kbd>↵</kbd> {card.enterHint}
        </span>
      </div>
    </div>
  );
}

/**
 * Full React Omnibar Command Palette modal owning the backdrop, dialog container,
 * type selector, command/search input, ghost completion overlay, segmented bar,
 * parameter indicator badges, categorized search results, and structured preview cards.
 */
export function OmnibarModal(): React.ReactPortal | null {
  const state = useOmnibarState();
  const { t } = useI18n();
  const ghostLayerRef = useRef<HTMLDivElement | null>(null);
  const resultsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (state.mode !== 'results' || !resultsRef.current) return;
    const selectedEl = resultsRef.current.querySelector('.omnibar-result-item.selected');
    if (selectedEl && typeof selectedEl.scrollIntoView === 'function') {
      selectedEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [state.mode, state.results, state.selectedIndex]);

  const groupedCategories = useMemo(() => {
    const map = new Map<string, Array<{ item: OmnibarResultItem; index: number }>>();
    state.results.forEach((item, index) => {
      const cat = item.cat || 'Results';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push({ item, index });
    });
    return Array.from(map.entries());
  }, [state.results]);

  const currentTypeMeta = useMemo(() => {
    return (
      state.supportedTypes.find((item) => item.id === state.selectedType) ||
      state.supportedTypes[0] || {
        id: 'stash',
        icon: '📥',
        label: t('omnibar.labelStash', 'Stash'),
        shortcut: '/stash',
        preview: t('omnibar.previewStash', 'Stash'),
      }
    );
  }, [state.supportedTypes, state.selectedType, t]);

  const { shell, ghost, paramBadges, segmented } = state;

  const overlayClass = [
    'omnibar-overlay',
    shell.isOpen ? 'active' : '',
    shell.isClosing ? 'closing' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const containerClass = [
    'omnibar-container',
    shell.segmentedMode ? 'segmented-mode' : '',
    shell.wide ? 'wide' : '',
    shell.theme || '',
  ]
    .filter(Boolean)
    .join(' ');

  const activeDescendant =
    state.mode === 'results' && state.results[state.selectedIndex]
      ? `omnibar-item-${state.selectedIndex}`
      : undefined;

  const modalContent = (
    <div
      className={overlayClass}
      id="omnibar-overlay"
      style={{ display: shell.isOpen || shell.isClosing ? 'flex' : 'none' }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          window.OmnibarController?.close();
        }
      }}
    >
      <div
        className={containerClass}
        id="omnibar-container"
        role="dialog"
        aria-modal="true"
        aria-label={t('omnibar.dialogLabel', 'Omnibar Command Palette')}
        data-urgency={shell.urgency || undefined}
      >
        <div className="omnibar-input-wrapper">
          <img
            className="omnibar-icon"
            src="icon.svg"
            alt=""
            style={{ width: '20px', height: '20px', marginRight: '10px', objectFit: 'contain' }}
          />
          <div className="omnibar-type-selector-wrapper" id="omnibar-type-selector-wrapper">
            <button
              type="button"
              className="omnibar-type-btn"
              id="omnibar-type-btn"
              aria-haspopup="listbox"
              aria-expanded={state.typeMenuOpen}
              title={t('omnibar.typeSelectorTooltip', 'Select entry type')}
              onClick={(e) => {
                e.stopPropagation();
                window.OmnibarController?.toggleTypeMenu?.();
              }}
            >
              <span className="omnibar-type-btn-icon" id="omnibar-type-btn-icon" aria-hidden="true">
                {renderEntryIcon(currentTypeMeta.icon)}
              </span>
              <span className="omnibar-type-btn-label" id="omnibar-type-btn-label">
                {currentTypeMeta.label}
              </span>
              <span className="omnibar-type-btn-arrow" aria-hidden="true">
                <ChevronDownIcon size={12} />
              </span>
            </button>
            <div
              className="omnibar-type-menu"
              id="omnibar-type-menu"
              role="listbox"
              style={{ display: state.typeMenuOpen ? 'flex' : 'none' }}
            >
              <div
                data-react-omnibar-type-menu="true"
                style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}
              >
                {state.supportedTypes.map((item) => {
                  const isSelected = item.id === state.selectedType;
                  return (
                    <div
                      key={item.id}
                      className={`omnibar-type-item${isSelected ? ' selected' : ''}`}
                      role="option"
                      aria-selected={isSelected}
                      data-type={item.id}
                      onClick={() => window.OmnibarController?.setType?.(item.id)}
                    >
                      <span className="omnibar-type-item-icon" aria-hidden="true">
                        {renderEntryIcon(item.icon)}
                      </span>
                      <span className="omnibar-type-item-label">{item.label}</span>
                      <span className="omnibar-type-item-shortcut">{item.shortcut}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="omnibar-input-area" id="omnibar-input-area">
            <div className="omnibar-ghost-layer" id="omnibar-ghost-layer" aria-hidden="true" ref={ghostLayerRef}>
              {ghost && ghost.suffix ? (
                <>
                  <span className="omnibar-ghost-prefix">{ghost.prefix}</span>
                  <span className="omnibar-ghost-suggestion">{ghost.suffix}</span>
                  <span className="omnibar-ghost-tab-hint">Tab ⇥</span>
                </>
              ) : null}
            </div>
            <input
              ref={registerOmnibarInputElement}
              type="text"
              className="omnibar-input"
              id="omnibar-input"
              name="omnibar-input"
              placeholder={
                shell.placeholder || t('omnibar.placeholderStash', 'Capture quick thought into stash...')
              }
              autoComplete="off"
              spellCheck={false}
              role="combobox"
              aria-expanded={state.mode !== 'hidden'}
              aria-autocomplete="list"
              aria-controls="omnibar-results"
              aria-activedescendant={activeDescendant}
              onScroll={(e) => {
                if (ghostLayerRef.current) {
                  ghostLayerRef.current.scrollLeft = e.currentTarget.scrollLeft;
                }
              }}
              onChange={(e) => window.OmnibarController?.handleInputEvent?.(e.target.value)}
              onKeyDown={(e) => window.OmnibarController?.handleInputKeyDown?.(e.nativeEvent)}
              onKeyUp={() => window.OmnibarController?.updateParamIndicator?.()}
              onClick={() => window.OmnibarController?.updateParamIndicator?.()}
              onSelect={() => window.OmnibarController?.updateParamIndicator?.()}
            />
            <div
              className="omnibar-segmented-bar"
              id="omnibar-segmented-bar"
              style={{ display: segmented.visible ? 'flex' : 'none' }}
            >
              {segmented.sections.map((sec, idx) => (
                <OmnibarSegmentedSection
                  key={`${idx}-${sec.type}`}
                  sec={sec}
                  idx={idx}
                  segmented={segmented}
                />
              ))}
            </div>
          </div>
          <span className="omnibar-esc-tip" aria-hidden="true">
            Esc
          </span>
        </div>

        <div
          className={`omnibar-param-indicator${paramBadges.length > 0 ? ' active' : ''}`}
          id="omnibar-param-indicator"
        >
          {paramBadges.map((badge, idx) => (
            <span
              key={`${idx}-${badge.label}`}
              className={`omnibar-param-badge${badge.isActive ? ' is-active' : badge.isFilled ? ' is-filled' : ''}`}
              title={badge.title}
            >
              {badge.label}
            </span>
          ))}
        </div>

        <div
          className="omnibar-results-container"
          id="omnibar-results"
          role="region"
          aria-live="polite"
          ref={resultsRef}
          style={{ display: state.mode === 'hidden' ? 'none' : 'block' }}
        >
          <div data-react-omnibar-results="true">
            {state.mode === 'preview' && state.previewCard ? (
              <OmnibarPreviewCardView card={state.previewCard} />
            ) : state.mode === 'results' && state.results.length === 0 ? (
              <div className="omnibar-empty-state">
                <div className="omnibar-empty-state-icon" aria-hidden="true">
                  <SearchIcon size={22} />
                </div>
                <div>{t('omnibar.noResults', 'No matching notes or actions found')}</div>
              </div>
            ) : state.mode === 'results' ? (
              groupedCategories.map(([catName, catItems]) => (
                <React.Fragment key={catName}>
                  <div className="omnibar-section-header">{catName}</div>
                  {catItems.map(({ item, index }) => {
                    const isSelected = index === state.selectedIndex;
                    return (
                      <div
                        key={`${catName}-${index}-${item.title}`}
                        className={`omnibar-result-item${isSelected ? ' selected' : ''}`}
                        id={`omnibar-item-${index}`}
                        data-index={index}
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => window.OmnibarController?.selectResultIndex?.(index)}
                      >
                        <div className="omnibar-result-icon" aria-hidden="true">
                          {renderOmnibarResultIcon(item.icon)}
                        </div>
                        <div className="omnibar-result-content">
                          <div className="omnibar-result-title">
                            {renderHighlightedTitle(item.title, state.query)}
                          </div>
                          <div className="omnibar-result-meta">{item.meta || ''}</div>
                        </div>
                        <div className="omnibar-result-action">
                          <span className="omnibar-result-kbd" aria-hidden="true">
                            {item.type === 'cmd' ? '⇥' : '↩'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </React.Fragment>
              ))
            ) : null}
          </div>
        </div>

        <div className="omnibar-footer" id="omnibar-footer">
          <div className="omnibar-footer-shortcuts" data-react-omnibar-footer="true">
            <span className="omnibar-footer-item">
              <kbd>↩</kbd>{' '}
              <span id="omnibar-lbl-select">{t('omnibar.footerSelect', 'Select')}</span>
            </span>
            <span className="omnibar-footer-item">
              <kbd>↑↓</kbd>{' '}
              <span id="omnibar-lbl-nav">{t('omnibar.footerNavigate', 'Navigate')}</span>
            </span>
            <span className="omnibar-footer-item">
              <kbd>⇥</kbd>{' '}
              <span id="omnibar-lbl-auto">{t('omnibar.footerAutocomplete', 'Autocomplete')}</span>
            </span>
          </div>
          <button
            type="button"
            className="omnibar-footer-item omnibar-footer-close-btn"
            id="omnibar-footer-close-btn"
            onClick={() => window.OmnibarController?.close()}
            title={t('omnibar.closeTooltip', 'Close command palette (Esc)')}
          >
            <kbd>Esc</kbd>{' '}
            <span id="omnibar-lbl-close">{t('omnibar.footerClose', 'Close')}</span>
          </button>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined' || !document.body) {
    return null;
  }

  return createPortal(modalContent, document.body);
}

export const OmnibarUI = OmnibarModal;
