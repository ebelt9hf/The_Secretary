import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, act, cleanup } from '@testing-library/react';
import { useStateBus } from '../../src/bridge/stateBus';
import { useI18n } from '../../src/bridge/useI18n';
import { ErrorBoundary } from '../../src/components/ErrorBoundary';
import { PortalSlot } from '../../src/components/PortalSlot';

/**
 * Unit Tests: React Strangler-Fig Bridge (StateBus, i18n, ErrorBoundary, PortalSlot)
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - useStateBus subscribes to window.StateBus topics, re-renders on emit, and unsubscribes on unmount.
 *    - useI18n reacts to 'i18n:change' emissions and resolves translations via window.t with fallback.
 *    - ErrorBoundary catches render exceptions in React islands and renders its fallback without throwing.
 *    - PortalSlot clears static placeholder HTML once when clearOnMount=true and portals React children into targetId.
 * 2. Regression Target:
 *    - Fails if StateBus subscriptions leak or miss updates, if language changes stop updating React UI,
 *      if a widget crash propagates past ErrorBoundary, or if PortalSlot leaves duplicate placeholder DOM nodes.
 * 3. Coverage Overlap & Redundancy:
 *    - Covers the new React bridge layer in src/bridge/* and src/components/* (distinct from js/app-i18n.test.js).
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; exercises public exports using clean mocks/spies in tests.
 */
describe('React Bridge & Infrastructure (src/bridge, src/components)', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    delete window.StateBus;
    delete window.t;
    delete window.getAppLanguage;
    document.body.innerHTML = '';
  });

  it('subscribes to StateBus topic, updates snapshot on emit, and unsubscribes on unmount', () => {
    let currentValue = 'initial';
    const listeners = new Set<() => void>();
    const unsubscribeSpy = vi.fn(() => {
      listeners.clear();
    });

    window.StateBus = {
      on: vi.fn((topic: string, cb: () => void) => {
        if (topic === 'demo:topic') listeners.add(cb);
        return () => {
          listeners.delete(cb);
          unsubscribeSpy();
        };
      }),
      emit: vi.fn((topic: string) => {
        if (topic === 'demo:topic') {
          for (const cb of listeners) cb();
        }
      }),
    };

    function DemoComponent() {
      const value = useStateBus('demo:topic', () => currentValue);
      return <div data-testid="bus-value">{value}</div>;
    }

    const { unmount } = render(<DemoComponent />);
    expect(screen.getByTestId('bus-value').textContent).toBe('initial');

    act(() => {
      currentValue = 'updated';
      window.StateBus?.emit('demo:topic');
    });

    expect(screen.getByTestId('bus-value').textContent).toBe('updated');

    unmount();
    expect(unsubscribeSpy).toHaveBeenCalledTimes(1);
  });

  it('re-renders useI18n consumers when i18n:change is emitted', () => {
    let activeLang = 'en';
    const listeners = new Set<() => void>();

    window.StateBus = {
      on: (topic: string, cb: () => void) => {
        if (topic === 'i18n:change') listeners.add(cb);
        return () => listeners.delete(cb);
      },
      emit: (topic: string) => {
        if (topic === 'i18n:change') {
          for (const cb of listeners) cb();
        }
      },
    };

    window.getAppLanguage = () => activeLang;
    window.t = (key: string) => {
      if (key === 'common.close') {
        return activeLang === 'fr' ? 'Fermer' : 'Close';
      }
      return key;
    };

    function LocalizedLabel() {
      const { lang, t } = useI18n();
      return (
        <span data-testid="i18n-out" data-lang={lang}>
          {t('common.close', 'Close')}
        </span>
      );
    }

    render(<LocalizedLabel />);
    expect(screen.getByTestId('i18n-out').textContent).toBe('Close');
    expect(screen.getByTestId('i18n-out').getAttribute('data-lang')).toBe('en');

    act(() => {
      activeLang = 'fr';
      window.StateBus?.emit('i18n:change', { lang: 'fr' });
    });

    expect(screen.getByTestId('i18n-out').textContent).toBe('Fermer');
    expect(screen.getByTestId('i18n-out').getAttribute('data-lang')).toBe('fr');
  });

  it('catches render errors in ErrorBoundary and displays fallback without crashing', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    function BrokenWidget(): React.ReactElement {
      throw new Error('Simulated widget failure');
    }

    render(
      <ErrorBoundary name="BrokenWidget" fallback={<div data-testid="eb-fallback">Recovered</div>}>
        <BrokenWidget />
      </ErrorBoundary>,
    );

    expect(screen.getByTestId('eb-fallback').textContent).toBe('Recovered');
    expect(consoleSpy).toHaveBeenCalled();
  });

  it('clears static placeholder children once and portals React content into targetId', () => {
    const host = document.createElement('div');
    host.id = 'portal-host';
    host.innerHTML = '<span id="legacy-placeholder">Legacy HTML</span>';
    document.body.appendChild(host);

    render(
      <PortalSlot targetId="portal-host" clearOnMount>
        <div data-testid="react-child">React Content</div>
      </PortalSlot>,
    );

    expect(document.getElementById('legacy-placeholder')).toBeNull();
    expect(host.querySelector('[data-testid="react-child"]')?.textContent).toBe('React Content');
    expect(host.dataset.reactSlotCleared).toBe('true');
  });
});
