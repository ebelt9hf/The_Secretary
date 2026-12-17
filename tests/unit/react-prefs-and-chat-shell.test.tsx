import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { PrefsTabsNav } from '../../src/components/PrefsTabsNav';
import { FloatingChatHeader } from '../../src/components/FloatingChatHeader';
import { resetPrefsStore } from '../../src/store/prefsStore';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - PrefsTabsNav portals all 6 Preferences tabs into #prefs-tabs-bar, reflects active tab state via
 *      window.__secretaryPrefsBridge.setActiveTab, and delegates clicks to window.switchPrefsTab.
 *    - FloatingChatHeader portals the brand + 4 action buttons into #floating-chat-header with localized titles
 *      and delegates click actions to AIChatController, minimizeFloatingChat, and toggleFloatingChat.
 * 2. Regression Target:
 *    - Fails if any tab button ID, ARIA role/selected state, tooltip title, bridge registration, or action
 *      handler callback breaks.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole happy-dom unit suite for PrefsTabsNav and FloatingChatHeader (paired with live Playwright E2E).
 * 4. Production Code Footprint:
 *    - Uses zero test-only flags; cleans up DOM containers, stores, and window globals in afterEach.
 */

describe('PrefsTabsNav and FloatingChatHeader React Modules', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <div class="prefs-tabs" id="prefs-tabs-bar" role="tablist"></div>
      <div class="floating-chat-header" id="floating-chat-header"></div>
    `;
    resetPrefsStore();
    window.t = (key: string, fallback?: Record<string, string | number> | string) =>
      typeof fallback === 'string' ? fallback : key;
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    resetPrefsStore();
    delete window.__secretaryPrefsBridge;
    delete window.switchPrefsTab;
    delete window.AIChatController;
    delete window.minimizeFloatingChat;
    delete window.toggleFloatingChat;
    delete window.t;
    document.body.innerHTML = '';
  });

  it('portals all 6 preference tabs into #prefs-tabs-bar, syncs active tab via bridge, and calls switchPrefsTab', () => {
    const switchPrefsTab = vi.fn();
    window.switchPrefsTab = switchPrefsTab;

    const bar = document.getElementById('prefs-tabs-bar')!;
    render(<PrefsTabsNav />, { container: bar });
    const buttons = bar.querySelectorAll('[data-react-prefs-tab="true"]');
    expect(buttons?.length).toBe(6);

    const generalBtn = document.getElementById('prefs-tab-general-btn');
    const aiBtn = document.getElementById('prefs-tab-ai-btn');
    expect(generalBtn?.classList.contains('active')).toBe(true);
    expect(generalBtn?.getAttribute('aria-selected')).toBe('true');
    expect(aiBtn?.getAttribute('title')).toBe('Open AI assistant and model settings');

    fireEvent.click(aiBtn!);
    expect(switchPrefsTab).toHaveBeenCalledWith('ai');

    act(() => {
      window.__secretaryPrefsBridge?.setActiveTab('sync');
    });

    const syncBtn = document.getElementById('prefs-tab-sync-btn');
    expect(syncBtn?.classList.contains('active')).toBe(true);
    expect(syncBtn?.getAttribute('aria-selected')).toBe('true');
    expect(generalBtn?.classList.contains('active')).toBe(false);
    expect(generalBtn?.getAttribute('aria-selected')).toBe('false');
  });

  it('portals FloatingChatHeader buttons with titles and invokes chat action handlers on click', () => {
    const showAgentGuide = vi.fn();
    const popoutToWindow = vi.fn();
    const minimizeFloatingChat = vi.fn();
    const toggleFloatingChat = vi.fn();

    window.AIChatController = { showAgentGuide, popoutToWindow };
    window.minimizeFloatingChat = minimizeFloatingChat;
    window.toggleFloatingChat = toggleFloatingChat;

    const header = document.getElementById('floating-chat-header')!;
    render(<FloatingChatHeader />, { container: header });

    expect(header.querySelector('[data-react-floating-chat-header="true"]')).not.toBeNull();
    expect(header?.children.length).toBe(2);

    const guideBtn = document.getElementById('btn-agent-guide') as HTMLButtonElement;
    const popoutBtn = document.getElementById('btn-floating-chat-popout') as HTMLButtonElement;
    const minBtn = header?.querySelector('.min-btn') as HTMLButtonElement;
    const closeBtn = header?.querySelector('.close-btn') as HTMLButtonElement;

    expect(guideBtn.title).toBe('AI Assistant Guide');
    expect(popoutBtn.title).toBe('Open AI assistant in separate window');
    expect(minBtn.title).toBe('Minimize window');
    expect(closeBtn.title).toBe('Close window');

    fireEvent.click(guideBtn);
    fireEvent.click(popoutBtn);
    fireEvent.click(minBtn);
    fireEvent.click(closeBtn);

    expect(showAgentGuide).toHaveBeenCalledTimes(1);
    expect(popoutToWindow).toHaveBeenCalledTimes(1);
    expect(minimizeFloatingChat).toHaveBeenCalledTimes(1);
    expect(toggleFloatingChat).toHaveBeenCalledTimes(1);
  });
});
