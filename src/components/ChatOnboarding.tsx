import React from 'react';
import { useI18n } from '../bridge/useI18n';
import { navigateTab } from '../hooks/useAppUI';
import { MessageSquareIcon, SettingsIcon } from './ui/Icons';

/** Explains how to set up a local AI model; shown wherever a chat needs one. */
export function ChatOnboarding(): React.ReactElement {
  const { t } = useI18n();
  return (
    <>
      <h2>
        <MessageSquareIcon size={14} /> {t('chat.tabTitle', 'AI Chat')}
      </h2>
      <p>
        {t(
          'chat.onboardingIntro',
          'Local LLM features are currently disabled. You can easily enable a local LLM from the settings panel to chat, fetch contexts, and orchestrate planner events.',
        )}
      </p>

      <div className="chat-onboarding-steps">
        <h3>
          <SettingsIcon size={14} />{' '}
          {t('chat.onboardingStepsTitle', 'How to setup your local AI Agent')}
        </h3>
        <ol>
          <li>
            <strong>LM Studio</strong>:
            <ul>
              <li>Download and open LM Studio.</li>
              <li>
                Download a model (e.g. <code>qwen2.5-coder-7b-instruct</code>).
              </li>
              <li>
                Go to the Local Server tab and click &quot;Start Server&quot; (runs on{' '}
                <code>http://localhost:1234/v1</code>).
              </li>
            </ul>
          </li>
          <li>
            <strong>Ollama</strong>:
            <ul>
              <li>
                Install Ollama and run <code>ollama run qwen2.5-coder:7b</code> in your
                terminal.
              </li>
              <li>
                Ollama exposes an OpenAI-compatible endpoint at{' '}
                <code>http://localhost:11434/v1</code>.
              </li>
            </ul>
          </li>
          <li>
            <strong>Jan</strong>:
            <ul>
              <li>
                Open Jan, download a model, and click &quot;Start Server&quot; on the Local API
                page (runs on <code>http://localhost:1337/v1</code>).
              </li>
            </ul>
          </li>
        </ol>
      </div>

      <button
        type="button"
        className="btn btn-primary"
        onClick={() => {
          navigateTab('prefs');
          window.switchPrefsTab?.('ai');
        }}
        title={t('chat.goToPreferencesTooltip', 'Open AI configuration settings')}
        style={{ marginTop: '1rem', padding: 'var(--space-3) var(--space-6)' }}
      >
        <SettingsIcon size={14} /> {t('chat.goToPreferences', 'Go to Preferences')}
      </button>
    </>
  );
}
