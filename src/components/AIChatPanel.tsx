import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useI18n } from '../bridge/useI18n';
import type { ChatPanelState } from '../types/secretary';
import { ChatOnboarding } from './ChatOnboarding';
import {
  registerChatPanelRefs,
  setAgentGuideOpenStore,
  setChatHistorySearchStore,
  setChatThinkingEffortStore,
  syncChatAttachmentsStore,
  syncChatAutocompleteStore,
  syncChatHistoryListStore,
  syncChatMessagesStore,
  syncChatPanelStore,
  syncChatQuestionsPopupStore,
  toggleAgentGuideStore,
  updateChatQuestionAnswerStore,
  useAgentGuideOpen,
  useChatAttachments,
  useChatAutocompleteState,
  useChatHistoryItems,
  useChatMessagesState,
  useChatPanelState,
  useChatQuestionsPopupState,
  useChatThinkingControls,
} from '../store/chatPanelStore';
import { BarChartIcon, BrainIcon, CalendarIcon, CheckSquareIcon, DocIcon, EditIcon, HelpCircleIcon, HistoryIcon, MessageSquareIcon, PhoneIcon, PlusIcon, ScaleIcon, SearchIcon, SendIcon, TrashIcon, UsersIcon, WorkstreamIcon } from './ui/Icons';

function MessageCopyButton({ msgIdx }: { msgIdx: number }): React.ReactElement {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleCopy = async () => {
    const result = await Promise.resolve(
      window.AIChatController?.copyMessageText?.(null, msgIdx),
    );
    if (result === false) return;
    setCopied(true);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setCopied(false);
      timerRef.current = null;
    }, 1800);
  };

  return (
    <button
      type="button"
      className="chat-msg-copy-btn"
      onClick={handleCopy}
      title={t('common.copy', 'Copy response')}
      style={copied ? { color: 'var(--success, #10b981)' } : undefined}
    >
      {copied ? (
        `✓ ${t('common.copied', 'Copied')}`
      ) : (
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
        </svg>
      )}
    </button>
  );
}

function AgentGuideCard({ onClose }: { onClose: () => void }): React.ReactElement {
  const { t } = useI18n();
  const closeTooltip = t('common.closeTooltip', 'Close');
  const gotItLabel = t('common.understood', 'Got it!');

  return (
    <div
      id="agent-guided-tour-modal"
      className="agent-guide-card"
      data-react-agent-guide="true"
    >
      <div className="agent-guide-header">
        <div>
          <h4 className="agent-guide-title">
            {t('tutorial.agentGuide.title', 'How to Use Your AI Assistant')}
          </h4>
          <span className="agent-guide-sub">
            {t('tutorial.agentGuide.subtitle', 'Privacy-first intelligence in your workspace')}
          </span>
        </div>
        <button
          type="button"
          className="agent-guide-close"
          onClick={onClose}
          title={closeTooltip}
          aria-label={t('common.close', 'Close')}
        >
          ✕
        </button>
      </div>
      <div className="agent-guide-body">
        <div className="agent-guide-tip">
          {t(
            'tutorial.agentGuide.tipContext',
            'Attach Context: Type "@" or click the attachment icon to include notes, tasks, or calendar events.',
          )}
        </div>
        <div className="agent-guide-tip">
          {t(
            'tutorial.agentGuide.tipPrompts',
            "Quick Prompts: Click prompt pills to summarize today's work, extract decisions, or write meeting notes.",
          )}
        </div>
        <div className="agent-guide-tip">
          {t(
            'tutorial.agentGuide.tipTools',
            'Agentic Actions: The assistant can search notes, create tasks, and schedule events directly on disk.',
          )}
        </div>
      </div>
      <div className="agent-guide-footer">
        <button
          type="button"
          className="btn btn-primary"
          style={{ width: '100%' }}
          title={t('common.understoodTooltip', 'Dismiss this notice')}
          onClick={() => {
            onClose();
            try {
              localStorage.setItem('secretary_agent_guided_seen', 'true');
            } catch {
              // ignore storage errors
            }
          }}
        >
          {gotItLabel}
        </button>
      </div>
    </div>
  );
}

function syncChatWithFlush(next: ChatPanelState): void {
  try {
    flushSync(() => {
      syncChatPanelStore(next);
    });
  } catch {
    syncChatPanelStore(next);
  }
}

export interface AIChatPanelProps {
  inline?: boolean;
}

/**
 * React Floating AI Chat Panel Body rendered inside `#floating-chat-body`.
 * Renders onboarding guidance when local LLM is unconfigured or the 3-column
 * AI workspace while keeping message/history/attachment/select containers as clean
 * childless hosts for AIChatController.
 */
export function AIChatPanel(_props: AIChatPanelProps = {}): React.ReactElement {
  const state = useChatPanelState();
  const agentGuideOpen = useAgentGuideOpen();
  const historyItems = useChatHistoryItems();
  const attachmentChips = useChatAttachments();
  const autocompleteState = useChatAutocompleteState();
  const questionsPopupState = useChatQuestionsPopupState();
  const messagesState = useChatMessagesState();
  const thinkingControls = useChatThinkingControls();
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const onboardingRef = useRef<HTMLDivElement | null>(null);
  const chatMainRef = useRef<HTMLDivElement | null>(null);
  const leftSidebarRef = useRef<HTMLDivElement | null>(null);
  const rightSidebarRef = useRef<HTMLDivElement | null>(null);
  const leftHandleRef = useRef<HTMLDivElement | null>(null);
  const rightHandleRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const { t } = useI18n();

  useLayoutEffect(() => {
    const bodyEl =
      onboardingRef.current?.parentElement ||
      chatMainRef.current?.parentElement ||
      null;
    registerChatPanelRefs({
      mounted: true,
      bodyEl,
      leftSidebarEl: leftSidebarRef.current,
      rightSidebarEl: rightSidebarRef.current,
      leftHandleEl: leftHandleRef.current,
      rightHandleEl: rightHandleRef.current,
      textareaEl: textareaRef.current,
    });
    return () => {
      registerChatPanelRefs({
        mounted: false,
        bodyEl: null,
        leftSidebarEl: null,
        rightSidebarEl: null,
        leftHandleEl: null,
        rightHandleEl: null,
        textareaEl: null,
      });
    };
  }, [state.mode]);

  useEffect(() => {
    if (messagesContainerRef.current && messagesState && !messagesState.empty) {
      messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
    }
  }, [messagesState]);

  const handleMessagesClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;

    const noteLink = target.closest('.chat-note-link');
    if (noteLink) {
      e.preventDefault();
      e.stopPropagation();
      const notePath = noteLink.getAttribute('data-note-path') || '';
      const noteTitle = noteLink.getAttribute('data-note-title') || noteLink.textContent || '';
      window.AIChatController?.openNoteFromChat?.(notePath, noteTitle);
      return;
    }

    const todoLink = target.closest('.chat-todo-link');
    if (todoLink) {
      e.preventDefault();
      e.stopPropagation();
      const todoId = todoLink.getAttribute('data-todo-id') || '';
      window.AIChatController?.openTodoFromChat?.(todoId);
      return;
    }

    const decisionChip = target.closest('.chat-decision-chip');
    if (decisionChip) {
      e.preventDefault();
      e.stopPropagation();
      const decisionText = decisionChip.getAttribute('data-decision-text') || '';
      window.AIChatController?.openDecisionFromChat?.(decisionText);
    }
  };

  if (state.mode === 'onboarding') {
    return (
      <div
        ref={onboardingRef}
        className="chat-onboarding"
        data-react-chat-body="true"
        data-chat-mode="onboarding"
      >
        {agentGuideOpen && (
          <AgentGuideCard onClose={() => setAgentGuideOpenStore(false)} />
        )}
        <ChatOnboarding />
      </div>
    );
  }

  const leftToggleTitle = state.leftCollapsed
    ? t('common.expandSidebar', 'Click to expand sidebar')
    : t('common.collapseSidebar', 'Click to collapse sidebar');
  const rightToggleTitle = state.rightCollapsed
    ? t('common.expandSidebar', 'Click to expand sidebar')
    : t('common.collapseSidebar', 'Click to collapse sidebar');

  return (
    <>
      <div
        ref={leftSidebarRef}
        className={`chat-history-sidebar collapsible-sidebar ${
            state.leftCollapsed ? 'collapsed' : ''
          }`}
          id="chat-history-sidebar"
          style={
            state.leftCollapsed
              ? undefined
              : {
                  width: `${state.leftWidth}px`,
                  minWidth: '180px',
                  maxWidth: `${Math.max(state.leftWidth, 600)}px`,
                }
          }
          onClick={
            state.leftCollapsed
              ? (e) => window.AIChatController?.toggleLeftSidebar?.(e)
              : undefined
          }
          title={
            state.leftCollapsed ? t('common.expandSidebar', 'Click to expand sidebar') : undefined
          }
        >
          <div
            className="collab-sidebar-toggle-header"
            onClick={(e) => window.AIChatController?.toggleLeftSidebar?.(e)}
            title={leftToggleTitle}
          >
            <span className="collab-sidebar-toggle-label">
              {t('chat.historySidebarTitle', 'History')}
            </span>
            <span className="collab-sidebar-toggle-chevron">
              {state.leftCollapsed ? '›' : '‹'}
            </span>
          </div>
          <div className="chat-sidebar-content" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="btn btn-primary new-chat-btn"
              onClick={() => window.AIChatController?.newConversation?.()}
              title={t('chat.clearTooltip', 'Open a new chat (current chat is saved to history)')}
            >
              <PlusIcon size={14} /> {t('chat.newConversation', 'New Chat')}
            </button>
            <div className="chat-history-search-wrap">
              <input
                type="text"
                id="chat-history-search-input"
                name="chat-history-search-input"
                className="prefs-input chat-history-search-input"
                placeholder={t('chat.searchConversations', 'Search chats...')}
                title={t('chat.searchConversations', 'Search chats...')}
                value={state.historySearchQuery}
                onChange={(e) => {
                  const val = e.target.value;
                  setChatHistorySearchStore(val);
                  window.AIChatController?.handleHistorySearch?.({ target: { value: val } });
                }}
              />
            </div>
            <div className="chat-history-list" id="chat-history-list">
              {historyItems === null ? null : historyItems.length === 0 ? (
                <div
                  style={{
                    textAlign: 'center',
                    color: 'var(--text-muted)',
                    fontSize: 'var(--font-size-caption)',
                    padding: 'var(--space-4)',
                  }}
                >
                  {t('chat.noConversationsFound', 'No conversations found')}
                </div>
              ) : (
                historyItems.map((conv) => (
                  <div
                    key={conv.id}
                    className={`chat-history-item${conv.isActive ? ' active' : ''}`}
                    onClick={() => window.AIChatController?.selectConversation?.(conv.id)}
                    title={t('chat.openChatTooltip', 'Click to open this conversation')}
                  >
                    <div className="chat-history-item-content">
                      <span className="chat-history-item-title" title={conv.title}>
                        {conv.title}
                      </span>
                      <span className="chat-history-item-meta">{conv.formattedDate}</span>
                    </div>
                    <div className="chat-history-item-actions">
                      <button
                        type="button"
                        className="chat-history-action-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          window.AIChatController?.promptRenameConversation?.(conv.id);
                        }}
                        title={t('chat.renameChatTooltip', 'Rename')}
                      >
                        <EditIcon size={13} />
                      </button>
                      <button
                        type="button"
                        className="chat-history-action-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          window.AIChatController?.deleteConversation?.(conv.id);
                        }}
                        title={t('chat.deleteChatTooltip', 'Delete')}
                      >
                        <TrashIcon size={13} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        <div
          ref={leftHandleRef}
          className={`chat-sidebar-resize-handle history-resize-handle ${
            state.leftCollapsed ? 'collapsed-handle' : ''
          }`}
          id="chat-history-resize-handle"
          title={t('chat.resizeHistorySidebarTooltip', 'Resize conversation history')}
        />

        <div
          ref={chatMainRef}
          className="chat-main"
          id="chat-main-workspace"
          data-react-chat-body="true"
          data-chat-mode="active"
        >
          <div className="chat-header">
            <div className="chat-header-left">
              <button
                type="button"
                className="chat-history-toggle-btn btn"
                onClick={(e) => window.AIChatController?.toggleLeftSidebar?.(e)}
                title={t('chat.historySidebarTitle', 'History')}
                style={{ padding: '.2rem .4rem', marginRight: '4px' }}
              >
                <HistoryIcon size={14} />
              </button>
              <h2
                style={{
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  maxWidth: '400px',
                }}
                title={state.convTitle}
              >
                <MessageSquareIcon size={14} /> {state.convTitle}
              </h2>
              <button
                type="button"
                className="chat-header-title-edit-btn"
                onClick={() =>
                  window.AIChatController?.promptRenameConversation?.(state.currentConversationId)
                }
                title={t('chat.renameChatTooltip', 'Rename')}
              >
                <EditIcon size={14} />
              </button>
            </div>
            <button
              type="button"
              className="btn"
              style={{ padding: '.3rem .7rem', fontSize: 'var(--font-size-small)' }}
              onClick={() => window.AIChatController?.clearChat?.()}
              title={t('chat.clearTooltip', 'Open a new chat (current chat is saved to history)')}
            >
              <PlusIcon size={14} /> {t('chat.newConversation', 'New Chat')}
            </button>
          </div>

          {agentGuideOpen && (
            <AgentGuideCard onClose={() => setAgentGuideOpenStore(false)} />
          )}
          <div
            className="chat-messages"
            id="chat-messages-container"
            ref={messagesContainerRef}
            onClick={handleMessagesClick}
          >
            {messagesState === null ? null : messagesState.empty ? (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  height: '100%',
                  color: 'var(--text-muted)',
                  fontSize: 'var(--font-size-ui)',
                }}
              >
                {t('chat.noMessagesYet', 'No messages yet. Ask Secretary anything!')}
              </div>
            ) : (
              <>
                {messagesState.items.map((item) => (
                  <div
                    key={`${item.idx}-${item.role}`}
                    className={`chat-message-bubble ${item.role}`}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: 'var(--font-size-caption)',
                        fontWeight: 600,
                        marginBottom: '6px',
                        opacity: 0.8,
                      }}
                    >
                      <span>{item.senderName}</span>
                      {item.role === 'assistant' && <MessageCopyButton msgIdx={item.idx} />}
                    </div>
                    <div
                      className="chat-message-body"
                      dangerouslySetInnerHTML={{ __html: item.bodyHtml }}
                    />
                    <span className="chat-message-time">{item.date}</span>
                  </div>
                ))}
                {messagesState.isThinking && (
                  <div className="chat-thinking">
                    <div className="chat-thinking-indicator">
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          aria-hidden="true"
                        >
                          <rect x="3" y="11" width="18" height="10" rx="2" />
                          <circle cx="12" cy="5" r="2" />
                          <path d="M12 7v4" />
                        </svg>{' '}
                        {t('chat.assistant', 'Assistant')}
                      </span>
                      <div className="chat-thinking-dots">
                        <span>.</span>
                        <span>.</span>
                        <span>.</span>
                      </div>
                    </div>
                    {messagesState.thinkingMessage && (
                      <div className="chat-thinking-subtext">{messagesState.thinkingMessage}</div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          <div className="chat-input-wrap">
            <div
              className="chat-autocomplete-popup"
              id="chat-autocomplete-popup"
              style={{ display: autocompleteState.open ? 'block' : 'none' }}
            >
              {autocompleteState.open &&
                autocompleteState.items.map((item, idx) => (
                  <div
                    key={`${item.title}-${idx}`}
                    className={`chat-autocomplete-item${idx === autocompleteState.activeIndex ? ' active' : ''}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => window.AIChatController?.selectAutocompleteItemIdx?.(idx)}
                    title={t('chat.openNoteTooltip', 'Open note')}
                  >
                    <span><DocIcon size={13} /> {item.title}</span>
                    <span className="chat-autocomplete-meta">{item.date || ''}</span>
                  </div>
                ))}
            </div>
            <div
              className="chat-questions-popup"
              id="chat-questions-popup"
              style={{ display: questionsPopupState.open ? 'flex' : 'none' }}
            >
              {questionsPopupState.open && (
                <>
                  <h4>
                    <span>
                      <HelpCircleIcon size={14} />{' '}
                      {t('chat.questionsTitle', 'Clarifications / Questions')}
                    </span>
                    <button
                      type="button"
                      className="chat-questions-close"
                      onClick={() => window.AIChatController?.closeQuestionsPopup?.()}
                      title={t('common.closeTooltip', 'Close')}
                      aria-label={t('common.close', 'Close dialog')}
                    >
                      ×
                    </button>
                  </h4>
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '12px',
                      marginTop: '8px',
                      maxHeight: '240px',
                      overflowY: 'auto',
                      paddingRight: '4px',
                    }}
                  >
                    {questionsPopupState.questions.map((q, qIdx) => {
                      const qOptions = Array.isArray(q.options) ? q.options : [];
                      const allowCustom = q.allowCustom !== false;
                      const answerVal = questionsPopupState.answers[qIdx] ?? '';
                      const placeholder =
                        q.placeholder || t('chat.questionsPlaceholder', 'Your answer...');
                      return (
                        <div
                          key={q.id || `q_${qIdx}`}
                          className="chat-question-item"
                          data-question-id={q.id || `q_${qIdx}`}
                        >
                          <div className="chat-question-text">{q.text}</div>
                          {qOptions.length > 0 && (
                            <div className="chat-question-options">
                              {qOptions.map((opt) => (
                                <button
                                  key={opt}
                                  type="button"
                                  className={`chat-question-option-btn${answerVal === opt ? ' selected' : ''}`}
                                  title={`${t('chat.selectOptionTooltip', 'Select this option')}: ${opt}`}
                                  onClick={() => {
                                    updateChatQuestionAnswerStore(qIdx, opt);
                                    const ctrl = window.AIChatController as
                                      | { currentQuestionsState?: { answers: string[] } | null }
                                      | undefined;
                                    if (ctrl?.currentQuestionsState?.answers) {
                                      ctrl.currentQuestionsState.answers[qIdx] = opt;
                                    }
                                  }}
                                >
                                  {opt}
                                </button>
                              ))}
                            </div>
                          )}
                          {(allowCustom || qOptions.length === 0) && (
                            <input
                              type="text"
                              className="chat-question-input"
                              id={`chat-q-input-${qIdx}`}
                              name={`chat-q-input-${qIdx}`}
                              placeholder={placeholder}
                              title={placeholder}
                              value={answerVal}
                              onChange={(e) => {
                                const val = e.target.value;
                                updateChatQuestionAnswerStore(qIdx, val);
                                const ctrl = window.AIChatController as
                                  | { currentQuestionsState?: { answers: string[] } | null }
                                  | undefined;
                                if (ctrl?.currentQuestionsState?.answers) {
                                  ctrl.currentQuestionsState.answers[qIdx] = val;
                                }
                              }}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    className="chat-questions-submit-btn"
                    style={{ marginTop: '10px' }}
                    title={t(
                      'chat.questionsSubmitTooltip',
                      'Submit your answers to the assistant',
                    )}
                    onClick={() =>
                      window.AIChatController?.submitQuestions?.(
                        questionsPopupState.msgIdx,
                        questionsPopupState.actIdx,
                      )
                    }
                  >
                    {t('chat.send', 'Send')}
                  </button>
                </>
              )}
            </div>
            <div className="chat-input-container">
              <div className="chat-input-top-bar">
                <div className="chat-input-context-select-wrap">
                  <span className="chat-context-label">{t('chat.addContext', 'Context')}</span>
                  <select
                    id="chat-context-select"
                    name="chat-context-select"
                    className="chat-context-select"
                    defaultValue=""
                    onChange={(e) => window.AIChatController?.handleContextSelectChange?.(e.target)}
                    title={t('chat.addContext', 'Add context')}
                  >
                    <option value="" disabled>
                      {t('todo.addChecklistBtn', 'Add')}
                    </option>
                    <option value="notes">{t('chat.attachNote', 'Attach Note')}</option>
                    <option value="tasks">{t('chat.attachTask', 'Attach Task')}</option>
                    <option value="events">{t('chat.attachEvent', 'Attach Event')}</option>
                    <option value="decisions">
                      {t('chat.attachDecision', 'Attach Decision')}
                    </option>
                  </select>
                </div>
                <div
                  className="chat-input-attachments"
                  id="chat-attachments-container"
                  style={
                    attachmentChips === null
                      ? undefined
                      : attachmentChips.length > 0
                        ? { display: 'flex' }
                        : { display: 'none' }
                  }
                >
                  {attachmentChips?.map((chip) => {
                    const ChipIcon =
                      chip.kind === 'note' ? DocIcon : chip.kind === 'task' ? CheckSquareIcon : CalendarIcon;
                    const toggle = (e: React.MouseEvent) => {
                      if (chip.kind === 'note') {
                        window.AIChatController?.toggleAttachNote?.(chip.id, e);
                      } else if (chip.kind === 'task') {
                        window.AIChatController?.toggleAttachTask?.(chip.id, e);
                      } else {
                        window.AIChatController?.toggleAttachEvent?.(chip.id, e);
                      }
                    };
                    if (chip.suggested) {
                      return (
                        <div
                          key={`suggested-${chip.kind}-${chip.id}`}
                          className="chat-attachment-chip suggested-chip"
                          onClick={toggle}
                          style={{
                            border: '1px dashed var(--accent)',
                            background: 'rgba(59, 130, 246, 0.08)',
                            color: 'var(--accent-text)',
                            cursor: 'pointer',
                            fontWeight: 500,
                          }}
                          title={
                            chip.kind === 'note'
                              ? t('chat.attachNote', 'Attach current note context')
                              : t('chat.attachEvent', 'Attach selected block context')
                          }
                        >
                          <span><PlusIcon size={13} /> <ChipIcon size={13} /> {chip.title}</span>
                        </div>
                      );
                    }
                    return (
                      <div key={`${chip.kind}-${chip.id}`} className="chat-attachment-chip">
                        <span><ChipIcon size={13} /> {chip.title}</span>
                        <button
                          type="button"
                          onClick={toggle}
                          title={t('common.remove', 'Remove')}
                          aria-label={t('common.remove', 'Remove')}
                        >
                          ×
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <textarea
                ref={textareaRef}
                id="chat-input-textarea"
                name="chat-input-textarea"
                className="chat-textarea"
                placeholder={t('chat.placeholder', 'Ask anything to the AI...')}
                title={t('chat.placeholder', 'Ask anything to the AI...')}
                onInput={(e) => window.AIChatController?.handleInput?.(e)}
                onKeyDown={(e) => window.AIChatController?.handleKeyDown?.(e)}
                onBlur={() => setTimeout(() => window.AIChatController?.closeAutocomplete?.(), 200)}
              />

              <div className="chat-input-bottom-bar">
                <div
                  className="chat-input-effort-select-wrap"
                  id="chat-effort-select-wrap"
                  style={
                    thinkingControls.synced
                      ? { display: thinkingControls.supportsEffort ? 'inline-block' : 'none' }
                      : undefined
                  }
                >
                  <span className="chat-effort-label">{t('chat.effort', 'Effort')}</span>
                  <select
                    id="chat-thinking-effort-select"
                    name="chat-thinking-effort-select"
                    className="chat-effort-select"
                    value={thinkingControls.effortValue}
                    onChange={(e) => {
                      const val = e.target.value;
                      setChatThinkingEffortStore(val);
                      window.setPromptThinkingEffort?.('chat', val);
                    }}
                    title={t('chat.quickCommands', 'Effort')}
                  >
                    {thinkingControls.options.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  id="chat-send-btn"
                  className="chat-send-btn"
                  disabled={false}
                  onClick={() =>
                    thinkingControls.isThinking
                      ? window.AIChatController?.stopCurrentRequest?.()
                      : window.AIChatController?.submitMessage?.()
                  }
                  title={
                    thinkingControls.synced && thinkingControls.isThinking
                      ? t('llm.stop', 'Stop')
                      : t('chat.send', 'Send')
                  }
                >
                  {thinkingControls.synced ? (
                    thinkingControls.isThinking ? (
                      t('llm.stop', 'Stop')
                    ) : (
                      t('chat.send', 'Send')
                    )
                  ) : (
                    <SendIcon size={14} />
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>

        <div
          ref={rightHandleRef}
          className={`chat-sidebar-resize-handle commands-resize-handle ${
            state.rightCollapsed ? 'collapsed-handle' : ''
          }`}
          id="chat-commands-resize-handle"
          title={t('chat.resizeCommandsSidebarTooltip', 'Resize quick commands')}
        />

        <div
          ref={rightSidebarRef}
          className={`chat-sidebar collapsible-sidebar ${
            state.rightCollapsed ? 'collapsed' : ''
          }`}
          id="chat-commands-sidebar"
          style={
            state.rightCollapsed
              ? undefined
              : {
                  width: `${state.rightWidth}px`,
                  minWidth: '180px',
                  maxWidth: `${Math.max(state.rightWidth, 600)}px`,
                }
          }
          onClick={
            state.rightCollapsed
              ? (e) => window.AIChatController?.toggleRightSidebar?.(e)
              : undefined
          }
          title={
            state.rightCollapsed ? t('common.expandSidebar', 'Click to expand sidebar') : undefined
          }
        >
          <div
            className="collab-sidebar-toggle-header"
            onClick={(e) => window.AIChatController?.toggleRightSidebar?.(e)}
            title={rightToggleTitle}
          >
            <span className="collab-sidebar-toggle-label">
              {t('chat.quickCommands', 'Quick Commands')}
            </span>
            <span className="collab-sidebar-toggle-chevron">
              {state.rightCollapsed ? '‹' : '›'}
            </span>
          </div>

          <div className="chat-sidebar-content" onClick={(e) => e.stopPropagation()}>
            <div className="chat-sidebar-section">
              <h3
                style={{
                  fontSize: 'var(--font-size-caption)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                  opacity: 0.75,
                  marginBottom: '6px',
                }}
              >
                <DocIcon size={13} /> {t('chat.notesTab', 'Notes')} &amp; <ScaleIcon size={13} /> {t('chat.decisionsTab', 'Decisions')}
              </h3>
              <button
                type="button"
                className="chat-sidebar-btn"
                data-cmd="search-notes"
                onClick={() => window.AIChatController?.triggerQuickCommand?.('search-notes')}
                title={t('chat.cmdSearchNotesTooltip', 'Search across notes')}
              >
                <SearchIcon size={14} /> {t('chat.cmdSearchNotes', 'Search Notes')}
              </button>
              <button
                type="button"
                className="chat-sidebar-btn"
                data-cmd="find-decisions"
                onClick={() => window.AIChatController?.triggerQuickCommand?.('find-decisions')}
                title={t('chat.cmdFindDecisionsTooltip', 'Find decisions')}
              >
                <ScaleIcon size={14} /> {t('chat.cmdFindDecisions', 'Find Decisions')}
              </button>
              <button
                type="button"
                className="chat-sidebar-btn"
                data-cmd="review-notes"
                onClick={() => window.AIChatController?.triggerQuickCommand?.('review-notes')}
                title={t('chat.cmdReviewNotesTooltip', 'Review unreviewed notes')}
              >
                <CheckSquareIcon size={14} /> {t('chat.cmdReviewNotes', 'Review Notes')}
              </button>
            </div>

            <div className="chat-sidebar-section">
              <h3
                style={{
                  fontSize: 'var(--font-size-caption)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                  opacity: 0.75,
                  marginBottom: '6px',
                }}
              >
                <CheckSquareIcon size={13} /> {t('chat.tasksTab', 'Tasks')} &amp; <CalendarIcon size={13} /> {t('chat.eventsTab', 'Events')}
              </h3>
              <button
                type="button"
                className="chat-sidebar-btn"
                data-cmd="list-tasks"
                onClick={() => window.AIChatController?.triggerQuickCommand?.('list-tasks')}
                title={t('chat.cmdListTasksTooltip', 'List pending tasks')}
              >
                <CheckSquareIcon size={14} /> {t('chat.cmdListTasks', 'Pending Tasks')}
              </button>
              <button
                type="button"
                className="chat-sidebar-btn"
                data-cmd="create-task"
                onClick={() => window.AIChatController?.triggerQuickCommand?.('create-task')}
                title={t('chat.cmdCreateTaskTooltip', 'Create new task')}
              >
                <PlusIcon size={14} /> {t('chat.cmdCreateTask', 'Create Task')}
              </button>
              <button
                type="button"
                className="chat-sidebar-btn"
                data-cmd="check-schedule"
                onClick={() => window.AIChatController?.triggerQuickCommand?.('check-schedule')}
                title={t('chat.cmdCheckScheduleTooltip', 'Check schedule')}
              >
                <CalendarIcon size={14} /> {t('chat.cmdCheckSchedule', 'Check Schedule')}
              </button>
              <button
                type="button"
                className="chat-sidebar-btn"
                data-cmd="schedule-meeting"
                onClick={() => window.AIChatController?.triggerQuickCommand?.('schedule-meeting')}
                title={t('chat.cmdScheduleMeetingTooltip', 'Schedule meeting')}
              >
                <UsersIcon size={14} />{' '}
                {t('chat.cmdScheduleMeeting', 'Schedule Meeting')}
              </button>
            </div>

            <div className="chat-sidebar-section">
              <h3
                style={{
                  fontSize: 'var(--font-size-caption)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                  opacity: 0.75,
                  marginBottom: '6px',
                }}
              >
                <UsersIcon size={13} /> {t('chat.cmdSearchColleagues', 'Team')} &amp; <WorkstreamIcon size={13} />{' '}
                {t('chat.cmdExploreWorkstreams', 'Workstreams')}
              </h3>
              <button
                type="button"
                className="chat-sidebar-btn"
                data-cmd="search-colleagues"
                onClick={() => window.AIChatController?.triggerQuickCommand?.('search-colleagues')}
                title={t('chat.cmdSearchColleaguesTooltip', 'Search colleagues and org')}
              >
                <UsersIcon size={14} />{' '}
                {t('chat.cmdSearchColleagues', 'Colleagues & Org')}
              </button>
              <button
                type="button"
                className="chat-sidebar-btn"
                data-cmd="explore-workstreams"
                onClick={() =>
                  window.AIChatController?.triggerQuickCommand?.('explore-workstreams')
                }
                title={t('chat.cmdExploreWorkstreamsTooltip', 'Explore active workstreams')}
              >
                <WorkstreamIcon size={14} />{' '}
                {t('chat.cmdExploreWorkstreams', 'Explore Workstreams')}
              </button>
              <button
                type="button"
                className="chat-sidebar-btn"
                data-cmd="synthesize-memory"
                onClick={() => window.AIChatController?.triggerQuickCommand?.('synthesize-memory')}
                title={t('chat.cmdSynthesizeMemoryTooltip', 'Synthesize workstream memory')}
              >
                <BrainIcon size={14} />{' '}
                {t('chat.cmdSynthesizeMemory', 'Synthesize Memory')}
              </button>
            </div>

            <div className="chat-sidebar-section">
              <h3
                style={{
                  fontSize: 'var(--font-size-caption)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                  opacity: 0.75,
                  marginBottom: '6px',
                }}
              >
                <BarChartIcon size={13} /> {t('chat.quickCommands', 'Reports')}
              </h3>
              <button
                type="button"
                className="chat-sidebar-btn"
                data-cmd="summarize-3"
                onClick={() => window.AIChatController?.triggerQuickCommand?.('summarize-3')}
                title={t('chat.cmdSummarize3', 'Summarize Last 3 Days')}
              >
                <CalendarIcon size={14} /> {t('chat.cmdSummarize3', 'Summarize 3 Days')}
              </button>
              <button
                type="button"
                className="chat-sidebar-btn"
                data-cmd="summarize-7"
                onClick={() => window.AIChatController?.triggerQuickCommand?.('summarize-7')}
                title={t('chat.cmdSummarize7', 'Summarize Last 7 Days')}
              >
                <CalendarIcon size={14} /> {t('chat.cmdSummarize7', 'Summarize 7 Days')}
              </button>
              <button
                type="button"
                className="chat-sidebar-btn"
                data-cmd="prep-call"
                onClick={() => window.AIChatController?.triggerQuickCommand?.('prep-call')}
                title={t('chat.cmdPrepCall', 'Prepare Meeting Call')}
              >
                <PhoneIcon size={14} /> {t('chat.cmdPrepCall', 'Prepare Call')}
              </button>
              <button
                type="button"
                className="chat-sidebar-btn"
                data-cmd="weekly-report"
                onClick={() => window.AIChatController?.triggerQuickCommand?.('weekly-report')}
                title={t('chat.cmdWeeklyReport', 'Draft Weekly Report')}
              >
                <BarChartIcon size={14} /> {t('chat.cmdWeeklyReport', 'Weekly Report')}
              </button>
            </div>
          </div>
        </div>
    </>
  );
}
