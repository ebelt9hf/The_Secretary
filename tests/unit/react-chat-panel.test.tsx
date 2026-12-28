import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { AIChatPanel } from '../../src/components/AIChatPanel';
import { chatPanelStoreBridge, resetChatPanelStore } from '../../src/store/chatPanelStore';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - AIChatPanel portals into #floating-chat-body and registers chatPanelStoreBridge
 *      in useLayoutEffect.
 *    - Renders onboarding instructions + "Go to Preferences" button in onboarding mode, and renders the
 *      3-column chat workspace (with childless leaf hosts #chat-history-list, #chat-messages-container,
 *      #chat-attachments-container, #chat-thinking-effort-select, plus form controls with IDs/names) in
 *      active mode while delegating actions to window.AIChatController.
 * 2. Regression Target:
 *    - Fails if bridge registration breaks, if onboarding/active mode switching stops updating DOM,
 *      or if user actions fail to delegate to AIChatController / switchTab / switchPrefsTab.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole happy-dom unit suite for AIChatPanel (paired with tests/e2e/react-chat-panel.spec.js).
 * 4. Production Code Footprint:
 *    - Zero test-only flags; cleans up store, DOM, and window bindings in afterEach.
 */

describe('AIChatPanel React Module', () => {
  beforeEach(() => {
    document.body.innerHTML = `<div class="floating-chat-body" id="floating-chat-body"></div>`;
    resetChatPanelStore();
    window.t = (key: string, fallback?: Record<string, string | number> | string) =>
      typeof fallback === 'string' ? fallback : key;
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    resetChatPanelStore();
    delete window.AIChatController;
    delete window.switchTab;
    delete window.switchPrefsTab;
    delete window.setPromptThinkingEffort;
    delete window.t;
    document.body.innerHTML = '';
  });

  it('renders onboarding mode by default and navigates to AI Preferences on button click', () => {
    const switchTab = vi.fn();
    const switchPrefsTab = vi.fn();
    window.switchTab = switchTab;
    window.switchPrefsTab = switchPrefsTab;

    render(<AIChatPanel />);

    const onboarding = document.querySelector('[data-react-chat-body="true"][data-chat-mode="onboarding"]');
    expect(onboarding).not.toBeNull();

    const prefsBtn = onboarding?.querySelector('button.btn-primary') as HTMLButtonElement;
    expect(prefsBtn.title).toBe('Open AI configuration settings');
    fireEvent.click(prefsBtn);

    expect(switchTab).toHaveBeenCalledWith('prefs');
    expect(switchPrefsTab).toHaveBeenCalledWith('ai');
  });

  it('switches to 3-column active workspace via bridge and delegates composer & sidebar actions', () => {
    const newConversation = vi.fn();
    const handleHistorySearch = vi.fn();
    const toggleLeftSidebar = vi.fn();
    const toggleRightSidebar = vi.fn();
    const submitMessage = vi.fn();
    const triggerQuickCommand = vi.fn();

    window.AIChatController = {
      newConversation,
      handleHistorySearch,
      toggleLeftSidebar,
      toggleRightSidebar,
      submitMessage,
      triggerQuickCommand,
    };

    render(<AIChatPanel />);

    act(() => {
      chatPanelStoreBridge.syncPanel({
        mode: 'active',
        convTitle: 'Project Roadmap Sync',
        currentConversationId: 'conv-42',
        leftCollapsed: false,
        rightCollapsed: false,
        leftWidth: 260,
        rightWidth: 240,
        historySearchQuery: '',
      });
    });

    const main = document.querySelector('[data-react-chat-body="true"][data-chat-mode="active"]');
    expect(main).not.toBeNull();
    expect(main?.querySelector('h2')?.textContent).toContain('Project Roadmap Sync');
    expect(document.getElementById('chat-messages-container')?.children.length).toBe(0);
    expect(document.getElementById('chat-history-list')?.children.length).toBe(0);
    expect(document.getElementById('chat-attachments-container')?.children.length).toBe(0);

    const searchInput = document.getElementById('chat-history-search-input') as HTMLInputElement;
    expect(searchInput.name).toBe('chat-history-search-input');
    fireEvent.change(searchInput, { target: { value: 'architecture' } });
    expect(handleHistorySearch).toHaveBeenCalledWith({ target: { value: 'architecture' } });

    const textarea = document.getElementById('chat-input-textarea') as HTMLTextAreaElement;
    expect(textarea.name).toBe('chat-input-textarea');
    expect((document.getElementById('chat-context-select') as HTMLSelectElement).name).toBe('chat-context-select');
    expect((document.getElementById('chat-thinking-effort-select') as HTMLSelectElement).name).toBe(
      'chat-thinking-effort-select',
    );

    fireEvent.click(document.querySelector('.new-chat-btn') as HTMLButtonElement);
    expect(newConversation).toHaveBeenCalledTimes(1);

    fireEvent.click(document.getElementById('chat-send-btn') as HTMLButtonElement);
    expect(submitMessage).toHaveBeenCalledTimes(1);

    fireEvent.click(document.querySelector('[data-cmd="search-notes"]') as HTMLButtonElement);
    expect(triggerQuickCommand).toHaveBeenCalledWith('search-notes');
  });

  it('toggles Agent Guide card open/closed via bridge and persists seen flag on dismiss', () => {
    localStorage.removeItem('secretary_agent_guided_seen');
    render(<AIChatPanel />);

    act(() => {
      chatPanelStoreBridge.syncPanel({
        mode: 'active',
        convTitle: 'Guide Test',
        currentConversationId: 'conv-guide',
        leftCollapsed: false,
        rightCollapsed: false,
        leftWidth: 260,
        rightWidth: 240,
        historySearchQuery: '',
      });
    });

    expect(document.getElementById('agent-guided-tour-modal')).toBeNull();

    // Open via bridge
    act(() => {
      chatPanelStoreBridge.toggleAgentGuide?.();
    });
    const guide = document.getElementById('agent-guided-tour-modal');
    expect(guide).not.toBeNull();
    expect(guide?.getAttribute('data-react-agent-guide')).toBe('true');
    // Keeps #chat-messages-container childless
    expect(document.getElementById('chat-messages-container')?.children.length).toBe(0);

    // Toggle closed via bridge
    act(() => {
      chatPanelStoreBridge.toggleAgentGuide?.();
    });
    expect(document.getElementById('agent-guided-tour-modal')).toBeNull();

    // Re-open and dismiss via close button
    act(() => {
      chatPanelStoreBridge.toggleAgentGuide?.();
    });
    fireEvent.click(document.querySelector('.agent-guide-close') as HTMLButtonElement);
    expect(document.getElementById('agent-guided-tour-modal')).toBeNull();

    // Re-open and dismiss via "Got it!" button -> persists localStorage flag
    act(() => {
      chatPanelStoreBridge.toggleAgentGuide?.();
    });
    fireEvent.click(document.querySelector('.agent-guide-footer button') as HTMLButtonElement);
    expect(document.getElementById('agent-guided-tour-modal')).toBeNull();
    expect(localStorage.getItem('secretary_agent_guided_seen')).toBe('true');
  });

  it('renders conversation history list via syncHistoryList and delegates select/rename/delete', () => {
    const selectConversation = vi.fn();
    const promptRenameConversation = vi.fn();
    const deleteConversation = vi.fn();
    window.AIChatController = {
      selectConversation,
      promptRenameConversation,
      deleteConversation,
    };

    render(<AIChatPanel />);

    act(() => {
      chatPanelStoreBridge.syncPanel({
        mode: 'active',
        convTitle: 'History Test',
        currentConversationId: 'c1',
        leftCollapsed: false,
        rightCollapsed: false,
        leftWidth: 260,
        rightWidth: 240,
        historySearchQuery: '',
      });
    });

    // Empty synced list -> empty state
    act(() => {
      chatPanelStoreBridge.syncHistoryList?.([]);
    });
    expect(document.getElementById('chat-history-list')?.textContent).toContain(
      'No conversations found',
    );

    // Populated synced list
    act(() => {
      chatPanelStoreBridge.syncHistoryList?.([
        { id: 'c1', title: 'First Chat', formattedDate: '10:30', isActive: true },
        { id: 'c2', title: 'Second Chat', formattedDate: 'Yesterday', isActive: false },
      ]);
    });

    const items = document.querySelectorAll('#chat-history-list .chat-history-item');
    expect(items.length).toBe(2);
    expect(items[0].classList.contains('active')).toBe(true);
    expect(items[1].classList.contains('active')).toBe(false);
    expect(items[0].querySelector('.chat-history-item-title')?.textContent).toBe('First Chat');
    expect(items[1].querySelector('.chat-history-item-meta')?.textContent).toBe('Yesterday');

    // Clicking row selects conversation
    fireEvent.click(items[1]);
    expect(selectConversation).toHaveBeenCalledWith('c2');

    // Clicking rename / delete stops propagation and calls respective handler
    const actionBtns = items[0].querySelectorAll('.chat-history-action-btn');
    fireEvent.click(actionBtns[0]);
    expect(promptRenameConversation).toHaveBeenCalledWith('c1');
    expect(selectConversation).toHaveBeenCalledTimes(1);

    fireEvent.click(actionBtns[1]);
    expect(deleteConversation).toHaveBeenCalledWith('c1');
    expect(selectConversation).toHaveBeenCalledTimes(1);
  });

  it('renders attached and suggested chips via syncAttachments and delegates toggle clicks', () => {
    const toggleAttachNote = vi.fn();
    const toggleAttachTask = vi.fn();
    const toggleAttachEvent = vi.fn();
    window.AIChatController = {
      toggleAttachNote,
      toggleAttachTask,
      toggleAttachEvent,
    };

    render(<AIChatPanel />);

    act(() => {
      chatPanelStoreBridge.syncPanel({
        mode: 'active',
        convTitle: 'Attachments Test',
        currentConversationId: 'c-att',
        leftCollapsed: false,
        rightCollapsed: false,
        leftWidth: 260,
        rightWidth: 240,
        historySearchQuery: '',
      });
    });

    // Empty synced array hides container
    act(() => {
      chatPanelStoreBridge.syncAttachments?.([]);
    });
    const host = document.getElementById('chat-attachments-container') as HTMLElement;
    expect(host.style.display).toBe('none');
    expect(host.children.length).toBe(0);

    // Populated attached + suggested chips
    act(() => {
      chatPanelStoreBridge.syncAttachments?.([
        { kind: 'note', id: 'notes/a.html', title: 'Sprint Notes' },
        { kind: 'task', id: 't-1', title: 'Ship Release' },
        { kind: 'event', id: 'ev-1', title: 'Design Sync' },
        { kind: 'note', id: 'notes/b.html', title: 'Current Note', suggested: true },
        { kind: 'event', id: 'ev-2', title: 'Selected Block', suggested: true },
      ]);
    });

    expect(host.style.display).toBe('flex');
    const chips = host.querySelectorAll('.chat-attachment-chip');
    expect(chips.length).toBe(5);
    expect(chips[0].textContent).toContain('Sprint Notes');
    expect(chips[1].textContent).toContain('Ship Release');
    expect(chips[2].textContent).toContain('Design Sync');
    expect(chips[3].classList.contains('suggested-chip')).toBe(true);
    expect(chips[4].classList.contains('suggested-chip')).toBe(true);

    fireEvent.click(chips[0].querySelector('button')!);
    expect(toggleAttachNote).toHaveBeenCalledWith('notes/a.html', expect.any(Object));

    fireEvent.click(chips[1].querySelector('button')!);
    expect(toggleAttachTask).toHaveBeenCalledWith('t-1', expect.any(Object));

    fireEvent.click(chips[2].querySelector('button')!);
    expect(toggleAttachEvent).toHaveBeenCalledWith('ev-1', expect.any(Object));

    fireEvent.click(chips[3]);
    expect(toggleAttachNote).toHaveBeenCalledWith('notes/b.html', expect.any(Object));

    fireEvent.click(chips[4]);
    expect(toggleAttachEvent).toHaveBeenCalledWith('ev-2', expect.any(Object));
  });

  it('renders note autocomplete popup via syncAutocomplete and delegates item selection', () => {
    const selectAutocompleteItemIdx = vi.fn();
    window.AIChatController = {
      selectAutocompleteItemIdx,
    };

    render(<AIChatPanel />);

    act(() => {
      chatPanelStoreBridge.syncPanel({
        mode: 'active',
        convTitle: 'Autocomplete Test',
        currentConversationId: 'c-auto',
        leftCollapsed: false,
        rightCollapsed: false,
        leftWidth: 260,
        rightWidth: 240,
        historySearchQuery: '',
      });
    });

    const popup = document.getElementById('chat-autocomplete-popup') as HTMLElement;
    expect(popup.style.display).toBe('none');

    act(() => {
      chatPanelStoreBridge.syncAutocomplete?.({
        open: true,
        items: [
          { title: 'Architecture Notes', date: '2026-09-10' },
          { title: 'Sprint Retro', date: '2026-09-12' },
        ],
        activeIndex: 1,
      });
    });

    expect(popup.style.display).toBe('block');
    const items = popup.querySelectorAll('.chat-autocomplete-item');
    expect(items.length).toBe(2);
    expect(items[0].classList.contains('active')).toBe(false);
    expect(items[1].classList.contains('active')).toBe(true);
    expect(items[0].textContent).toContain('Architecture Notes');
    expect(items[1].querySelector('.chat-autocomplete-meta')?.textContent).toBe('2026-09-12');

    fireEvent.click(items[0]);
    expect(selectAutocompleteItemIdx).toHaveBeenCalledWith(0);

    act(() => {
      chatPanelStoreBridge.syncAutocomplete?.({
        open: false,
        items: [],
        activeIndex: 0,
      });
    });
    expect(popup.style.display).toBe('none');
    expect(popup.children.length).toBe(0);
  });

  it('renders clarifying questions popup via syncQuestionsPopup, syncs answers, and submits or closes', () => {
    const closeQuestionsPopup = vi.fn();
    const submitQuestions = vi.fn();
    const controller = {
      closeQuestionsPopup,
      submitQuestions,
      currentQuestionsState: { answers: ['', ''] },
    };
    window.AIChatController = controller;

    render(<AIChatPanel />);

    act(() => {
      chatPanelStoreBridge.syncPanel({
        mode: 'active',
        convTitle: 'Questions Test',
        currentConversationId: 'c-q',
        leftCollapsed: false,
        rightCollapsed: false,
        leftWidth: 260,
        rightWidth: 240,
        historySearchQuery: '',
      });
    });

    const popup = document.getElementById('chat-questions-popup') as HTMLElement;
    expect(popup.style.display).toBe('none');

    act(() => {
      chatPanelStoreBridge.syncQuestionsPopup?.({
        open: true,
        msgIdx: 2,
        actIdx: 0,
        questions: [
          {
            id: 'q-scope',
            text: 'Which environment?',
            options: ['Staging', 'Production'],
            allowCustom: true,
            placeholder: 'Or custom env...',
          },
          {
            id: 'q-owner',
            text: 'Who owns rollout?',
            options: [],
            allowCustom: true,
          },
        ],
        answers: ['', ''],
      });
    });

    expect(popup.style.display).toBe('flex');
    const optionBtns = popup.querySelectorAll('.chat-question-option-btn');
    expect(optionBtns.length).toBe(2);

    fireEvent.click(optionBtns[1]);
    expect(optionBtns[1].classList.contains('selected')).toBe(true);
    expect((document.getElementById('chat-q-input-0') as HTMLInputElement).value).toBe('Production');
    expect(controller.currentQuestionsState.answers[0]).toBe('Production');

    const secondInput = document.getElementById('chat-q-input-1') as HTMLInputElement;
    expect(secondInput.name).toBe('chat-q-input-1');
    fireEvent.change(secondInput, { target: { value: 'Alice' } });
    expect(controller.currentQuestionsState.answers[1]).toBe('Alice');

    fireEvent.click(popup.querySelector('.chat-questions-submit-btn') as HTMLButtonElement);
    expect(submitQuestions).toHaveBeenCalledWith(2, 0);

    fireEvent.click(popup.querySelector('.chat-questions-close') as HTMLButtonElement);
    expect(closeQuestionsPopup).toHaveBeenCalledTimes(1);

    act(() => {
      chatPanelStoreBridge.syncQuestionsPopup?.({
        open: false,
        msgIdx: -1,
        actIdx: -1,
        questions: [],
        answers: [],
      });
    });
    expect(popup.style.display).toBe('none');
    expect(popup.children.length).toBe(0);
  });

  it('renders messages feed via syncMessages, delegates inline entity links, and copies assistant replies', async () => {
    const copyMessageText = vi.fn().mockResolvedValue(true);
    const openNoteFromChat = vi.fn();
    const openTodoFromChat = vi.fn();
    const openDecisionFromChat = vi.fn();

    window.AIChatController = {
      copyMessageText,
      openNoteFromChat,
      openTodoFromChat,
      openDecisionFromChat,
    };

    render(<AIChatPanel />);

    act(() => {
      chatPanelStoreBridge.syncPanel({
        mode: 'active',
        convTitle: 'Messages Test',
        currentConversationId: 'c-msg',
        leftCollapsed: false,
        rightCollapsed: false,
        leftWidth: 260,
        rightWidth: 240,
        historySearchQuery: '',
      });
    });

    const container = document.getElementById('chat-messages-container') as HTMLElement;
    expect(container.children.length).toBe(0);

    // Empty state
    act(() => {
      chatPanelStoreBridge.syncMessages?.({
        empty: true,
        items: [],
        isThinking: false,
        thinkingMessage: '',
      });
    });
    expect(container.textContent).toContain('No messages yet. Ask Secretary anything!');

    // Populated user + assistant messages + thinking indicator
    act(() => {
      chatPanelStoreBridge.syncMessages?.({
        empty: false,
        items: [
          {
            idx: 0,
            role: 'user',
            senderName: 'You',
            bodyHtml: 'Check sprint links',
            date: '10:00',
          },
          {
            idx: 1,
            role: 'assistant',
            senderName: 'Assistant',
            bodyHtml:
              '<a class="chat-note-link" data-note-path="notes/a.html" data-note-title="Note A">Note A</a>' +
              '<a class="chat-todo-link" data-todo-id="todo-9">Todo 9</a>' +
              '<span class="chat-decision-chip" data-decision-text="Ship v4">Ship v4</span>',
            date: '10:01',
          },
        ],
        isThinking: true,
        thinkingMessage: 'Reading workspace notes...',
      });
    });

    const bubbles = container.querySelectorAll('.chat-message-bubble');
    expect(bubbles.length).toBe(2);
    expect(bubbles[0].classList.contains('user')).toBe(true);
    expect(bubbles[1].classList.contains('assistant')).toBe(true);
    expect(bubbles[0].querySelector('.chat-msg-copy-btn')).toBeNull();
    expect(bubbles[1].querySelector('.chat-msg-copy-btn')).not.toBeNull();
    expect(container.querySelector('.chat-thinking-subtext')?.textContent).toBe(
      'Reading workspace notes...',
    );

    // Delegated entity link clicks
    fireEvent.click(container.querySelector('.chat-note-link') as HTMLElement);
    expect(openNoteFromChat).toHaveBeenCalledWith('notes/a.html', 'Note A');

    fireEvent.click(container.querySelector('.chat-todo-link') as HTMLElement);
    expect(openTodoFromChat).toHaveBeenCalledWith('todo-9');

    fireEvent.click(container.querySelector('.chat-decision-chip') as HTMLElement);
    expect(openDecisionFromChat).toHaveBeenCalledWith('Ship v4');

    // Copy assistant message
    const copyBtn = bubbles[1].querySelector('.chat-msg-copy-btn') as HTMLButtonElement;
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(copyMessageText).toHaveBeenCalledWith(null, 1);
    expect(copyBtn.textContent).toContain('Copied');
  });

  it('syncs thinking effort controls, send/stop button state, and conversation title via store bridge', () => {
    const submitMessage = vi.fn();
    const stopCurrentRequest = vi.fn();
    const setPromptThinkingEffort = vi.fn();
    window.AIChatController = {
      submitMessage,
      stopCurrentRequest,
    };
    window.setPromptThinkingEffort = setPromptThinkingEffort;

    render(<AIChatPanel />);

    act(() => {
      chatPanelStoreBridge.syncPanel({
        mode: 'active',
        convTitle: 'Initial Title',
        currentConversationId: 'conv-effort',
        leftCollapsed: false,
        rightCollapsed: false,
        leftWidth: 260,
        rightWidth: 240,
        historySearchQuery: '',
      });
    });

    const headerTitle = document.querySelector('.chat-header-left h2') as HTMLElement;
    expect(headerTitle.title).toBe('Initial Title');

    act(() => {
      chatPanelStoreBridge.setConvTitle?.('Renamed Conversation');
    });
    expect(headerTitle.textContent).toContain('Renamed Conversation');
    expect(headerTitle.title).toBe('Renamed Conversation');

    act(() => {
      chatPanelStoreBridge.syncThinkingControls?.({
        synced: true,
        supportsEffort: true,
        scopeKey: 'chat:conv-effort',
        effortValue: 'medium',
        options: [
          { value: 'low', label: 'Low' },
          { value: 'medium', label: 'Mid' },
          { value: 'high', label: 'High' },
        ],
        isThinking: false,
      });
    });

    const effortWrap = document.getElementById('chat-effort-select-wrap') as HTMLElement;
    const effortSelect = document.getElementById('chat-thinking-effort-select') as HTMLSelectElement;
    const sendBtn = document.getElementById('chat-send-btn') as HTMLButtonElement;

    expect(effortWrap.style.display).toBe('inline-block');
    expect(effortSelect.options.length).toBe(3);
    expect(effortSelect.value).toBe('medium');
    expect(sendBtn.textContent).toBe('Send');

    fireEvent.change(effortSelect, { target: { value: 'high' } });
    expect(effortSelect.value).toBe('high');
    expect(setPromptThinkingEffort).toHaveBeenCalledWith('chat', 'high');

    fireEvent.click(sendBtn);
    expect(submitMessage).toHaveBeenCalledTimes(1);

    act(() => {
      chatPanelStoreBridge.syncThinkingControls?.({
        synced: true,
        supportsEffort: false,
        scopeKey: 'chat:conv-effort',
        effortValue: 'high',
        options: [{ value: 'high', label: 'High' }],
        isThinking: true,
      });
    });

    expect(effortWrap.style.display).toBe('none');
    expect(sendBtn.textContent).toBe('Stop');
    fireEvent.click(sendBtn);
    expect(stopCurrentRequest).toHaveBeenCalledTimes(1);
  });
});
