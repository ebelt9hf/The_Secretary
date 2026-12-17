import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, cleanup } from '@testing-library/react';
import { FloatingChatWindow } from '../../src/components/FloatingChatWindow';
import { resetChatPanelStore } from '../../src/store/chatPanelStore';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - FloatingChatWindow portals #floating-secretary-chat.floating-chat-window into document.body with
 *      #floating-chat-header (inline FloatingChatHeader), #floating-chat-body (inline AIChatPanel),
 *      and all 8 .chat-resize-handle elements.
 *    - Adds .is-open initially when document.body has secretary-window-standalone or chat-window-mode,
 *      while keeping imperative classList mutations intact across re-renders.
 *    - Calls window.toggleMaximizeFloatingChat on header double-click outside interactive controls,
 *      and skips it in chat-window-mode / secretary-window-standalone to avoid double-toggling with
 *      useWindowManager.
 * 2. Regression Target:
 *    - Fails if any shell ID, resize handle direction, standalone .is-open bootstrap, inline child mount,
 *      or double-click maximize guard regresses.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole happy-dom unit suite for FloatingChatWindow shell behavior; complements standalone
 *      FloatingChatHeader and AIChatPanel unit tests.
 * 4. Production Code Footprint:
 *    - Zero test-only flags or helpers; resets store, body classes, and window globals in afterEach.
 */

describe('FloatingChatWindow React Module', () => {
  beforeEach(() => {
    document.body.className = '';
    document.body.innerHTML = '';
    resetChatPanelStore();
    window.t = (key: string, fallback?: Record<string, string | number> | string) =>
      typeof fallback === 'string' ? fallback : key;
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    resetChatPanelStore();
    delete window.__secretaryChatPanelBridge;
    delete window.toggleMaximizeFloatingChat;
    delete window.t;
    document.body.className = '';
    document.body.innerHTML = '';
  });

  it('mounts complete floating chat shell with inline header, inline body, and all 8 resize handles', () => {
    const { rerender } = render(<FloatingChatWindow />);

    const win = document.getElementById('floating-secretary-chat') as HTMLElement;
    const header = document.getElementById('floating-chat-header') as HTMLElement;
    const body = document.getElementById('floating-chat-body') as HTMLElement;

    expect(win).not.toBeNull();
    expect(win.parentElement).toBe(document.body);
    expect(win.classList.contains('floating-chat-window')).toBe(true);
    expect(win.classList.contains('is-open')).toBe(false);

    expect(header).not.toBeNull();
    expect(header.querySelector('[data-react-floating-chat-header="true"]')).not.toBeNull();
    expect(header.children.length).toBe(2);

    expect(body).not.toBeNull();
    expect(body.classList.contains('floating-chat-body')).toBe(true);
    expect(body.classList.contains('chat-panel')).toBe(true);
    expect(body.querySelector('[data-react-chat-body="true"]')).not.toBeNull();
    expect(typeof window.__secretaryChatPanelBridge?.syncPanel).toBe('function');

    const handleClasses = Array.from(win.querySelectorAll('.chat-resize-handle')).map((el) =>
      Array.from(el.classList).find((cls) => cls.startsWith('resize-')),
    );
    expect(handleClasses).toEqual([
      'resize-n',
      'resize-s',
      'resize-w',
      'resize-e',
      'resize-nw',
      'resize-ne',
      'resize-sw',
      'resize-se',
    ]);

    // Imperative open/minimized classes added by app-chat.js survive React re-renders
    win.classList.add('is-open', 'minimized');
    rerender(<FloatingChatWindow />);
    expect(win.classList.contains('is-open')).toBe(true);
    expect(win.classList.contains('minimized')).toBe(true);
  });

  it('adds .is-open on initial mount when standalone body classes are active', () => {
    document.body.classList.add('secretary-window-standalone');

    render(<FloatingChatWindow />);

    const win = document.getElementById('floating-secretary-chat');
    expect(win?.classList.contains('is-open')).toBe(true);
  });

  it('toggles maximize on header double-click in floating mode, ignores controls, and skips in chat-window-mode', () => {
    const toggleMaximizeFloatingChat = vi.fn();
    window.toggleMaximizeFloatingChat = toggleMaximizeFloatingChat;

    render(<FloatingChatWindow />);

    const header = document.getElementById('floating-chat-header') as HTMLElement;
    const titleEl = header.querySelector('.floating-chat-title') as HTMLElement;
    const guideBtn = document.getElementById('btn-agent-guide') as HTMLButtonElement;

    fireEvent.doubleClick(guideBtn);
    expect(toggleMaximizeFloatingChat).not.toHaveBeenCalled();

    fireEvent.doubleClick(titleEl);
    expect(toggleMaximizeFloatingChat).toHaveBeenCalledTimes(1);

    document.body.classList.add('chat-window-mode');
    fireEvent.doubleClick(titleEl);
    expect(toggleMaximizeFloatingChat).toHaveBeenCalledTimes(1);
  });
});
