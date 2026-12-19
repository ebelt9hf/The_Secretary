import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { act, fireEvent, cleanup } from '@testing-library/react';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { mountWorkstreamChatForTest } from '../helpers/mount-workstream-views';
import type {
  WorkstreamChatData,
  WorkstreamChatMessage,
  WorkstreamChatState,
} from '../../src/types/secretary';

type CollabGlobals = {
  _buildWorkstreamChatState: (topicName: string, allMajors: string[]) => WorkstreamChatState;
  LLMService: { isSetup: () => boolean; chat: ReturnType<typeof vi.fn> };
  WorkstreamMemoryEngine: Record<string, unknown>;
};
const app = globalThis as unknown as CollabGlobals;

const message = (
  role: 'user' | 'assistant',
  content: string,
  extra: Partial<WorkstreamChatMessage> = {},
): WorkstreamChatMessage => ({ id: content, role, content, timestamp: '', ...extra });

function makeState(
  messages: WorkstreamChatMessage[] = [],
  overrides: Partial<WorkstreamChatState> = {},
): WorkstreamChatState {
  return {
    topicName: 'Phoenix',
    displayName: 'Phoenix',
    isPortfolio: false,
    isAiReady: true,
    loadChat: vi.fn(async () => ({ messages, thinkingEffort: 'high' })),
    saveChat: vi.fn(async () => {}),
    onClearChat: vi.fn(async () => {}),
    requestReply: vi.fn(async () => message('assistant', 'Here you go')),
    onSchedule: vi.fn(),
    ...overrides,
  };
}

const inputOf = (c: HTMLElement) => c.querySelector('#ws-chat-input') as HTMLTextAreaElement;
const textsOf = (c: HTMLElement) =>
  Array.from(c.querySelectorAll('.workstream-chat-bubble')).map((b) => b.textContent?.trim());

async function type(container: HTMLElement, text: string, key: object = { key: 'Enter' }) {
  await act(async () => {
    fireEvent.change(inputOf(container), { target: { value: text } });
    fireEvent.keyDown(inputOf(container), key);
  });
}

describe('WorkstreamChat', () => {
  beforeAll(() => {
    loadScriptsIntoGlobal([
      'js/app-utils.js',
      'js/translations.js',
      'js/app-i18n.js',
      'js/app-topic-memory.js',
      'js/app-collab.js',
    ]);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('sends on Enter, shows progress, and saves question and reply', async () => {
    let answer!: (reply: WorkstreamChatMessage) => void;
    const requestReply = vi.fn(
      () => new Promise<WorkstreamChatMessage>((resolve) => (answer = resolve)),
    );
    const state = makeState([], { requestReply });
    const container = await mountWorkstreamChatForTest(state);

    await type(container, 'Line', { key: 'Enter', shiftKey: true });
    await type(container, 'Line', { key: 'Enter', isComposing: true });
    expect(requestReply).not.toHaveBeenCalled();

    await type(container, 'What next?');
    expect(inputOf(container).value).toBe('');
    expect((container.querySelector('#btn-send-ws-chat') as HTMLButtonElement).disabled).toBe(true);
    await type(container, 'Too early');
    expect(requestReply).toHaveBeenCalledTimes(1);

    await act(async () => answer(message('assistant', 'Ship it')));
    expect(textsOf(container)).toEqual(['What next?', 'Ship it']);
    const saved = vi.mocked(state.saveChat).mock.calls.at(-1)?.[0] as WorkstreamChatData;
    expect(saved.messages.map((m) => m.content)).toEqual(['What next?', 'Ship it']);
    expect(saved.thinkingEffort).toBe('high');
  });

  it('saves and shows a reply that arrives after the tab was closed and reopened', async () => {
    let answer!: (reply: WorkstreamChatMessage) => void;
    let saved: WorkstreamChatData = { messages: [], thinkingEffort: 'medium' };
    const state = makeState([], {
      loadChat: async () => saved,
      saveChat: async (chat) => {
        saved = chat;
      },
      requestReply: () => new Promise((resolve) => (answer = resolve)),
    });
    await type(await mountWorkstreamChatForTest(state), 'Slow one');
    cleanup();

    const reopened = await mountWorkstreamChatForTest(state);
    const sendButton = reopened.querySelector('#btn-send-ws-chat') as HTMLButtonElement;
    expect(sendButton.disabled).toBe(true);
    await act(async () => answer(message('assistant', 'Late')));
    expect(textsOf(reopened)).toEqual(['Slow one', 'Late']);
    expect(sendButton.disabled).toBe(false);
  });

  it('allows another question after a failed request', async () => {
    const state = makeState([], { requestReply: vi.fn(async () => null) });
    const container = await mountWorkstreamChatForTest(state);
    await type(container, 'One');
    await type(container, 'Two');
    expect(textsOf(container)).toEqual(['One', 'Two']);
  });

  it('renders replies without unsafe HTML or raw JSON, and user text literally', async () => {
    const state = makeState([
      message('user', '<b>hi</b>'),
      message('assistant', 'Done <img src=x onerror="alert(1)">\n{"suggestedMeetings": []}'),
      message('assistant', 'Meet', { suggestedMeetings: [{ title: 'Budget' }] }),
    ]);
    const container = await mountWorkstreamChatForTest(state);
    expect(textsOf(container)[0]).toBe('<b>hi</b>');
    expect(container.innerHTML).not.toMatch(/<img[^>]*onerror|"suggestedMeetings/);
    fireEvent.click(container.querySelector('.btn-book-suggested')!);
    expect(state.onSchedule).toHaveBeenCalledWith({ title: 'Budget' });
  });

  it('clears messages but keeps the chosen effort', async () => {
    const state = makeState([message('user', 'Old')]);
    const container = await mountWorkstreamChatForTest(state);
    fireEvent.change(container.querySelector('#ws-chat-effort-select')!, {
      target: { value: 'low' },
    });
    fireEvent.click(container.querySelector('#btn-clear-ws-chat')!);
    expect(textsOf(container)).toEqual([]);
    expect(state.onClearChat).toHaveBeenCalledWith({ messages: [], thinkingEffort: 'low' });
  });

  describe('requestReply in app-collab.js', () => {
    beforeEach(() => {
      app.LLMService = { isSetup: () => true, chat: vi.fn() };
    });
    const ask = (topicName: string) =>
      app
        ._buildWorkstreamChatState(topicName, ['Phoenix', 'Apollo'])
        .requestReply({ messages: [message('user', 'Status?')], thinkingEffort: 'low' });

    it.each([
      ['fenced', 'Plan:\n```json\n{"suggestedMeetings":[{"title":"Budget"}]}\n```'],
      ['bare', 'Plan:\n{"suggestedMeetings":[{"title":"Budget"}]}'],
    ])('extracts suggested meetings from %s JSON', async (_name, reply) => {
      app.LLMService.chat.mockResolvedValue({ reply });
      expect(await ask('Phoenix')).toMatchObject({
        role: 'assistant',
        content: 'Plan:',
        suggestedMeetings: [{ title: 'Budget' }],
      });
      expect(app.LLMService.chat.mock.calls[0][1]).toEqual({ reasoningEffort: 'low' });
    });

    it('tells the portfolio copilot about every workstream', async () => {
      app.LLMService.chat.mockResolvedValue({ reply: 'ok' });
      await ask('__OTHER_WORKSTREAM__');
      const [system] = app.LLMService.chat.mock.calls[0][0];
      expect(system.content).toContain('Phoenix');
      expect(system.content).toContain('Apollo');
    });

    it('resolves to null when the model fails', async () => {
      app.LLMService.chat.mockRejectedValue(new Error('offline'));
      expect(await ask('Phoenix')).toBeNull();
    });
  });
});
