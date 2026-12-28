import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../../bridge/useI18n';
import { markdownToHtml } from '../../services/richText';
import type {
  WorkstreamChatData,
  WorkstreamChatMessage,
  WorkstreamChatState,
  WorkstreamSuggestedMeeting,
} from '../../types/secretary';
import { ChatOnboarding } from '../ChatOnboarding';
import {
  BotIcon,
  CalendarIcon,
  CheckSquareIcon,
  LightbulbIcon,
  SearchIcon,
  SendIcon,
  SettingsIcon,
  SpinnerIcon,
  TargetIcon,
  TrashIcon,
  ZapIcon,
} from '../ui/Icons';
import { WorkstreamSuggestedMeetingCard } from './WorkstreamSuggestedMeetingCard';

const MAX_INPUT_HEIGHT_PX = 140;

/** Replies still being generated, by topic, so a reopened tab can wait for and show them. */
const pendingReplies = new Map<string, Promise<void>>();

const WORKSTREAM_PROMPTS = [
  ['workstream.promptStateOfUnion', 'Status & Priorities', TargetIcon],
  ['workstream.promptOpenQuestions', 'Blockers & Open Topics', SearchIcon],
  ['workstream.promptReviewMeetings', 'Review Upcoming Meetings', CalendarIcon],
  ['workstream.promptSuggestMeetings', 'Suggest Strategic Meetings', LightbulbIcon],
  ['workstream.promptNextSteps', 'Concrete Next Steps', ZapIcon],
] as const;

const PORTFOLIO_PROMPTS = [
  [
    'workstream.promptPortfolioOverview',
    'Overview of remaining work by workstream',
    TargetIcon,
  ],
  [
    'workstream.promptCrossWorkstreamBlockers',
    'Synthesis of global blockers & risks',
    SearchIcon,
  ],
  [
    'workstream.promptUnassignedTasks',
    'Uncategorized tasks & remaining work',
    CheckSquareIcon,
  ],
  ['workstream.promptPriorityNextSteps', 'Priorities & next steps for progress', ZapIcon],
] as const;

/** Older saved replies can still contain the raw JSON that the meeting cards are built from. */
function withoutSuggestionJson(reply: string): string {
  return reply
    .replace(/```(?:json)?\s*\{[\s\S]*?"suggestedMeetings"[\s\S]*?\}\s*```/gi, '')
    .replace(/\{\s*"suggestedMeetings"[\s\S]*\}\s*$/gi, '')
    .trim();
}

function AssistantBubble({ content }: { content: string }): React.ReactElement {
  const html = useMemo(() => markdownToHtml(withoutSuggestionJson(content)), [content]);
  return (
    <div
      className="workstream-chat-bubble workstream-chat-bubble-ai"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

function ChatMessage({
  message,
  onSchedule,
}: {
  message: WorkstreamChatMessage;
  onSchedule: (suggestion: WorkstreamSuggestedMeeting) => void;
}): React.ReactElement {
  const { t } = useI18n();
  if (message.role === 'user') {
    return (
      <div className="workstream-chat-msg user">
        <div
          className="workstream-chat-bubble workstream-chat-bubble-user"
          style={{ whiteSpace: 'pre-wrap' }}
        >
          {message.content}
        </div>
      </div>
    );
  }

  return (
    <div className="workstream-chat-msg assistant">
      <AssistantBubble content={message.content} />
      {message.suggestedMeetings?.map((suggestion, idx) => (
        <WorkstreamSuggestedMeetingCard
          key={idx}
          suggestion={suggestion}
          style={{ marginTop: '8px', borderLeft: '3px solid var(--accent)' }}
        >
          <button
            type="button"
            className="btn btn-primary btn-book-suggested"
            style={{
              fontSize: 'var(--font-size-caption)',
              padding: '4px 10px',
              fontWeight: 600,
              alignSelf: 'flex-start',
              marginTop: '4px',
            }}
            onClick={() => onSchedule(suggestion)}
            title={t('workstream.scheduleInPlanner', 'Schedule in Planner')}
          >
            <CalendarIcon size={13} /> {t('workstream.scheduleInPlanner', 'Schedule in Planner')}
          </button>
        </WorkstreamSuggestedMeetingCard>
      ))}
    </div>
  );
}

/** AI copilot tab of a workstream, or the setup guide while no AI model is configured. */
export function WorkstreamChat({ state }: { state: WorkstreamChatState }): React.ReactElement {
  if (!state.isAiReady) {
    return (
      <div className="chat-onboarding">
        <ChatOnboarding />
      </div>
    );
  }
  return <WorkstreamChatConversation state={state} />;
}

function WorkstreamChatConversation({
  state,
}: {
  state: WorkstreamChatState;
}): React.ReactElement | null {
  const { t } = useI18n();
  const [chat, setChat] = useState<WorkstreamChatData | null>(null);
  const [draft, setDraft] = useState('');
  const [isReplying, setIsReplying] = useState(false);
  const historyRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  // Replies arrive long after the render that asked for them, even once the tab is closed
  const chatRef = useRef<WorkstreamChatData | null>(null);

  const showChat = (next: WorkstreamChatData) => {
    chatRef.current = next;
    setChat(next);
  };

  const openedStateRef = useRef(state);
  useEffect(() => {
    const { topicName, loadChat } = openedStateRef.current;
    let isCurrent = true;
    const load = async () => {
      const loaded = await loadChat();
      if (isCurrent) showChat(loaded);
    };
    const open = async () => {
      const pending = pendingReplies.get(topicName);
      setIsReplying(Boolean(pending));
      await load();
      if (!pending) return;
      await pending;
      await load();
      if (isCurrent) setIsReplying(false);
    };
    void open();
    return () => {
      isCurrent = false;
    };
  }, []);

  useLayoutEffect(() => {
    if (historyRef.current) historyRef.current.scrollTop = historyRef.current.scrollHeight;
  }, [chat?.messages, isReplying]);

  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.style.height = 'auto';
    if (draft) input.style.height = `${Math.min(input.scrollHeight, MAX_INPUT_HEIGHT_PX)}px`;
  }, [draft]);

  if (!chat) return null;

  const append = async (message: WorkstreamChatMessage) => {
    const current = chatRef.current ?? chat;
    const next = { ...current, messages: [...current.messages, message] };
    showChat(next);
    await state.saveChat(next);
    return next;
  };

  const askAndSave = async (text: string) => {
    const asked = await append({
      id: `msg-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: new Date().toISOString(),
    });
    const reply = await state.requestReply(asked);
    if (reply) await append(reply);
  };

  const send = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || isReplying) return;
    setDraft('');
    setIsReplying(true);
    const pending = askAndSave(text).finally(() => pendingReplies.delete(state.topicName));
    pendingReplies.set(state.topicName, pending);
    try {
      await pending;
    } finally {
      setIsReplying(false);
    }
  };

  const prompts = state.isPortfolio ? PORTFOLIO_PROMPTS : WORKSTREAM_PROMPTS;

  return (
    <div className="workstream-chat-layout">
      <div className="workstream-chat-header">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontWeight: 700,
            color: 'var(--text)',
          }}
        >
          <span>
            <BotIcon size={18} />
          </span>
          <span>
            {t('workstream.copilotHeader', 'AI Copilot:')} {state.displayName}
          </span>
          <span
            className="badge"
            style={{
              fontSize: 'var(--font-size-micro)',
              padding: '1px 6px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(99, 102, 241, 0.12)',
              color: 'var(--accent-text)',
              border: '1px solid rgba(99, 102, 241, 0.25)',
            }}
          >
            {t('workstream.contextAware', 'Context-Aware')}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: 'var(--font-size-caption)',
              color: 'var(--text-muted)',
            }}
          >
            <span>{t('common.thinkingEffort', 'Thinking Effort:')}</span>
            <select
              id="ws-chat-effort-select"
              className="field-input"
              value={chat.thinkingEffort}
              onChange={(e) => {
                const next = { ...chat, thinkingEffort: e.target.value };
                showChat(next);
                void state.saveChat(next);
              }}
              style={{
                padding: '2px 6px',
                fontSize: 'var(--font-size-caption)',
                borderRadius: 'var(--radius-xs)',
                height: '24px',
              }}
            >
              <option value="low">{t('workstream.effortLow', 'Low')}</option>
              <option value="medium">{t('workstream.effortMedium', 'Medium')}</option>
              <option value="high">{t('workstream.effortHigh', 'High')}</option>
            </select>
          </label>
          <button
            type="button"
            className="btn btn-secondary"
            id="btn-clear-ws-chat"
            disabled={isReplying}
            onClick={() => {
              const next = { ...chat, messages: [] };
              showChat(next);
              void state.onClearChat(next);
            }}
            style={{ padding: '2px 8px', fontSize: 'var(--font-size-caption)', height: '24px' }}
            title={t('workstream.clearChatTooltip', 'Clear conversation history')}
          >
            <TrashIcon size={12} /> {t('common.clear', 'Clear')}
          </button>
        </div>
      </div>

      <div className="workstream-chat-history" id="ws-chat-history" ref={historyRef}>
        {chat.messages.length === 0 ? (
          <div
            style={{
              color: 'var(--text-muted)',
              fontSize: 'var(--font-size-ui)',
              textAlign: 'center',
              padding: '2rem 1rem',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '8px',
              lineHeight: 1.5,
            }}
          >
            <span style={{ opacity: 0.85 }}>
              <BotIcon size={32} />
            </span>
            <div style={{ fontWeight: 700, color: 'var(--text)' }}>
              {state.displayName} — {t('workstream.copilotHeader', 'AI Copilot:')}
            </div>
            <div style={{ maxWidth: '440px' }}>
              {state.isPortfolio
                ? t(
                    'workstream.otherWelcomeDesc',
                    'I review all workstreams to give you a clear overview of remaining work, priorities, and uncategorized tasks.',
                  )
                : t(
                    'workstream.welcomeDesc',
                    'I know the goals, decisions, notes, tasks and meetings of this workstream. Ask me a question or use the quick buttons below.',
                  )}
            </div>
          </div>
        ) : (
          chat.messages.map((message, idx) => (
            <ChatMessage key={idx} message={message} onSchedule={state.onSchedule} />
          ))
        )}
        {isReplying && (
          <div className="workstream-chat-msg assistant">
            <div
              className="workstream-chat-bubble workstream-chat-bubble-ai"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                color: 'var(--text-muted)',
                fontStyle: 'italic',
              }}
            >
              <SettingsIcon size={14} />
              <span>
                {t(
                  'workstream.loadingSuggestions',
                  'Analyzing workstream state and calculating recommendations...',
                )}
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="workstream-chat-starters">
        {prompts.map(([key, fallback, Icon]) => {
          const prompt = t(key, fallback);
          return (
            <button
              key={key}
              type="button"
              className="workstream-starter-chip"
              data-prompt={prompt}
              onClick={() => void send(prompt)}
            >
              <Icon size={13} /> {prompt}
            </button>
          );
        })}
      </div>

      <div className="workstream-chat-input-bar">
        <textarea
          id="ws-chat-input"
          ref={inputRef}
          className="workstream-chat-textarea"
          rows={1}
          value={draft}
          placeholder={t(
            'workstream.chatPlaceholder',
            'Ask a question, request an analysis, or command an action...',
          )}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            // Enter also confirms a word in input methods such as Japanese; that must not send
            if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            void send(draft);
          }}
        />
        <button
          type="button"
          className="btn btn-primary"
          id="btn-send-ws-chat"
          disabled={isReplying}
          onClick={() => void send(draft)}
          style={{
            height: '36px',
            padding: '0 14px',
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
          title={t('common.send', 'Send')}
        >
          {isReplying ? <SpinnerIcon size={14} /> : <SendIcon size={14} />}
        </button>
      </div>
    </div>
  );
}
