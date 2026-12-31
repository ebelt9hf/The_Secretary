import React from 'react';
import { useI18n } from '../bridge/useI18n';
import { navigateTab } from '../hooks/useAppUI';
import { DEFAULT_PREFS_AI_PROVIDERS } from '../store/prefsStore';
import { CloudIcon, MessageSquareIcon, SettingsIcon } from './ui/Icons';

/** Keeps `{code}` in the translated sentence, so that withCode can replace it. */
const KEEP_CODE = { code: '{code}' };

/** Puts a command or address, shown as code, where the sentence says `{code}`. */
function withCode(sentence: string, code: string): React.ReactNode {
  const [before, after = ''] = sentence.split('{code}');
  return (
    <>
      {before}
      <code>{code}</code>
      {after}
    </>
  );
}

/** The providers that need nothing but a key. */
const CLOUD_PROVIDERS = DEFAULT_PREFS_AI_PROVIDERS.filter((p) => ['openai', 'anthropic', 'google', 'groq'].includes(p.id));

/** Explains how to connect a cloud provider or a local AI model; shown wherever a chat needs one. */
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
          'The AI assistant is not connected yet. Use a cloud provider, or run a model on your own computer.',
        )}
      </p>

      <div className="chat-onboarding-steps" id="chat-onboarding-cloud">
        <h3>
          <CloudIcon size={14} /> {t('chat.cloudTitle')}
        </h3>
        <ol>
          <li>
            {t('chat.cloudKey')}
            <div className="chat-onboarding-providers">
              {CLOUD_PROVIDERS.map((provider) => (
                <button
                  key={provider.id}
                  type="button"
                  className="btn btn-sm"
                  onClick={() => window.openAiProviderLink?.(provider.id)}
                  title={t('chat.cloudProviderTooltip', undefined, { provider: provider.name })}
                >
                  {provider.name}
                </button>
              ))}
            </div>
          </li>
          <li>
            {t('chat.cloudPaste', undefined, {
              settings: t('chat.goToPreferences', 'Go to Preferences'),
              test: t('setupWizard.testConnectionBtn', 'Test Connection'),
            })}
          </li>
        </ol>
        <p>{t('chat.cloudPrivacy')}</p>
      </div>

      <div className="chat-onboarding-steps">
        <h3>
          <SettingsIcon size={14} />{' '}
          {t('chat.onboardingStepsTitle', 'How to setup your local AI Agent')}
        </h3>
        <ol>
          <li>
            <strong>LM Studio</strong>:
            <ul>
              <li>{t('chat.setupLmDownload', 'Download and open LM Studio.')}</li>
              <li>
                {withCode(
                  t('chat.setupLmModel', 'Download a model (e.g. {code}).', KEEP_CODE),
                  'qwen2.5-coder-7b-instruct',
                )}
              </li>
              <li>
                {withCode(
                  t('chat.setupLmServer', 'Go to the Local Server tab and click "Start Server" (runs on {code}).', KEEP_CODE),
                  'http://localhost:1234/v1',
                )}
              </li>
            </ul>
          </li>
          <li>
            <strong>Ollama</strong>:
            <ul>
              <li>
                {withCode(
                  t('chat.setupOllamaInstall', 'Install Ollama and run {code} in your terminal.', KEEP_CODE),
                  'ollama run qwen2.5-coder:7b',
                )}
              </li>
              <li>
                {withCode(
                  t('chat.setupOllamaEndpoint', 'Ollama is then available at {code}.', KEEP_CODE),
                  'http://localhost:11434/v1',
                )}
              </li>
            </ul>
          </li>
          <li>
            <strong>Jan</strong>:
            <ul>
              <li>
                {withCode(
                  t('chat.setupJan', 'Open Jan, download a model and click "Start Server" on the Local API page (runs on {code}).', KEEP_CODE),
                  'http://localhost:1337/v1',
                )}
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
