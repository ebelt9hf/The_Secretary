import React, { useEffect, useMemo } from 'react';
import { PortalSlot } from './PortalSlot';
import { useI18n } from '../bridge/useI18n';
import type { OmnibarResultItem } from '../types/secretary';
import {
  hideOmnibarResultsStore,
  setOmnibarPreviewHtmlStore,
  setOmnibarResultsStore,
  setOmnibarTypeMenuItemsStore,
  setOmnibarTypeMenuOpenStore,
  useOmnibarState,
} from '../store/omnibarStore';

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

function sanitizePreviewHtml(html: string): string {
  if (typeof window !== 'undefined') {
    if (typeof window.sanitizeHTML === 'function') {
      return window.sanitizeHTML(html);
    }
    if (window.DOMPurify?.sanitize) {
      return window.DOMPurify.sanitize(html);
    }
  }
  return html;
}

/**
 * React Omnibar Command Palette UI portaling into #omnibar-type-menu,
 * #omnibar-results, and #omnibar-footer while preserving OmnibarController's
 * keyboard/segmented parser engine.
 */
export function OmnibarUI(): React.ReactElement {
  const state = useOmnibarState();
  const { t } = useI18n();

  useEffect(() => {
    window.__secretaryOmnibarBridge = {
      renderResults: setOmnibarResultsStore,
      renderPreviewHtml: setOmnibarPreviewHtmlStore,
      hideResults: hideOmnibarResultsStore,
      renderTypeMenu: setOmnibarTypeMenuItemsStore,
      setTypeMenuOpen: setOmnibarTypeMenuOpenStore,
    };

    return () => {
      delete window.__secretaryOmnibarBridge;
    };
  }, []);

  useEffect(() => {
    const menu = document.getElementById('omnibar-type-menu');
    const btn = document.getElementById('omnibar-type-btn');
    if (menu) {
      menu.style.display = state.typeMenuOpen ? 'flex' : 'none';
    }
    if (btn) {
      btn.setAttribute('aria-expanded', String(state.typeMenuOpen));
    }
  }, [state.typeMenuOpen]);

  useEffect(() => {
    const resultsContainer = document.getElementById('omnibar-results');
    const input = document.getElementById('omnibar-input');
    if (!resultsContainer) return;

    if (state.mode === 'hidden') {
      resultsContainer.style.display = 'none';
      if (input) {
        input.setAttribute('aria-expanded', 'false');
        input.removeAttribute('aria-activedescendant');
      }
      return;
    }

    resultsContainer.style.display = 'block';
    if (input) {
      input.setAttribute('aria-expanded', 'true');
      if (state.mode === 'results' && state.results[state.selectedIndex]) {
        input.setAttribute('aria-activedescendant', `omnibar-item-${state.selectedIndex}`);
      } else {
        input.removeAttribute('aria-activedescendant');
      }
    }

    if (state.mode === 'results') {
      const selectedEl = resultsContainer.querySelector('.omnibar-result-item.selected');
      if (selectedEl && typeof selectedEl.scrollIntoView === 'function') {
        selectedEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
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

  const sanitizedPreview = useMemo(
    () => (state.mode === 'html' ? sanitizePreviewHtml(state.previewHtml) : ''),
    [state.mode, state.previewHtml],
  );

  return (
    <>
      <PortalSlot targetId="omnibar-type-menu" clearOnMount>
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
                <span className="omnibar-type-item-icon">{item.icon}</span>
                <span className="omnibar-type-item-label">{item.label}</span>
                <span className="omnibar-type-item-shortcut">{item.shortcut}</span>
              </div>
            );
          })}
        </div>
      </PortalSlot>

      <PortalSlot targetId="omnibar-results" clearOnMount>
        <div data-react-omnibar-results="true">
          {state.mode === 'html' ? (
            <div dangerouslySetInnerHTML={{ __html: sanitizedPreview }} />
          ) : state.mode === 'results' && state.results.length === 0 ? (
            <div className="omnibar-empty-state">
              <div className="omnibar-empty-state-icon" aria-hidden="true">🔍</div>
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
                        {item.icon || '📝'}
                      </div>
                      <div className="omnibar-result-content">
                        <div className="omnibar-result-title">
                          {renderHighlightedTitle(item.title, state.query)}
                        </div>
                        <div className="omnibar-result-meta">{item.meta || ''}</div>
                      </div>
                      <div className="omnibar-result-action">
                        <span className="omnibar-result-kbd">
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
      </PortalSlot>

      <PortalSlot targetId="omnibar-footer" clearOnMount>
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
          <kbd>⎋</kbd>{' '}
          <span id="omnibar-lbl-close">{t('omnibar.footerClose', 'Close')}</span>
        </button>
      </PortalSlot>
    </>
  );
}
