import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getSupportedLanguages, useI18n } from '../../bridge/useI18n';
import { notifyToast } from '../../hooks/useSecretaryUI';
import {
  BrainIcon,
  CheckIcon,
  CloseIcon,
  CloudIcon,
  CodeIcon,
  CopyIcon,
  ExternalLinkIcon,
  EyeIcon,
  InfoCircleIcon,
  LayersIcon,
  MonitorIcon,
  SparklesIcon,
  ZapIcon,
} from '../ui/Icons';
import { PrefsSection } from '../ui/PrefsPrimitives';
import type { AiPrefsValues } from '../../types/secretary';
import { getSettings, useSettings } from '../../store/domain/settingsStore';
import {
  clearDiscoveredAiModels,
  getAiPrefsValues,
  patchBulkSummaryStore,
  patchPrefsForm,
  reloadApiKeyStore,
  setAiSchemaStore,
  setAiConnectionTestState,
  setDiscoveredAiModels,
  setPrefsAiProvidersStore,
  setScanningModelsStore,
  setSelectedAiProviderStore,
  useActivePrefsTab,
  useAiConnectionTestState,
  useAiSchema,
  useApiKeyRevision,
  useBulkSummary,
  useDiscoveredAiModels,
  useExternalAgentPrompt,
  useIsScanningModels,
  usePrefsAiProviders,
  usePrefsForm,
} from '../../store/prefsStore';

function renderPrefsAiProviderIcon(providerId: string): React.ReactNode {
  switch (providerId) {
    case 'lmstudio':
      return <MonitorIcon size={18} />;
    case 'ollama':
      return <CodeIcon size={18} />;
    case 'openai':
      return <CloudIcon size={18} />;
    case 'anthropic':
      return <BrainIcon size={18} />;
    case 'google':
      return <SparklesIcon size={18} />;
    case 'groq':
      return <ZapIcon size={18} />;
    default:
      return <LayersIcon size={18} />;
  }
}

/** The same picture as `togglePassVisibility` in js/app-prefs.js. */
function EyeOffIcon(): React.ReactElement {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  );
}

const readApiKey = (): string => getSettings()?.ai?.apiKey || '';

/**
 * Preferences AI Assistant section (`#prefs-sec-ai`):
 * provider presets, endpoint/model discovery, API key input with eye toggle,
 * connection test, agent language/preset, JSON schema, and bulk summaries.
 */
export function PrefsAISection(): React.ReactElement {
  const { t } = useI18n();
  const aiTestState = useAiConnectionTestState();
  const discoveredModels = useDiscoveredAiModels();
  const { providers, selectedProvider } = usePrefsAiProviders();
  const [copiedError, setCopiedError] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const activeTab = useActivePrefsTab();
  const form = usePrefsForm();
  const isSuggestWorkstreamsOn = useSettings()?.ai?.suggestWorkstreams !== false;
  const isScanning = useIsScanningModels();
  const schema = useAiSchema();
  const agentPrompt = useExternalAgentPrompt();
  const bulkSummary = useBulkSummary();
  const [bulkWeeks, setBulkWeeks] = useState('4');

  // The key stays in the settings and in this component; no store gets a copy.
  const [apiKey, setApiKey] = useState(readApiKey);
  const [isKeyVisible, setIsKeyVisible] = useState(false);
  const apiKeyRevision = useApiKeyRevision();
  const [shownKeyRevision, setShownKeyRevision] = useState(apiKeyRevision);
  if (shownKeyRevision !== apiKeyRevision) {
    setShownKeyRevision(apiKeyRevision);
    setApiKey(readApiKey());
  }
  const toggleKeyTitle = t('common.togglePasswordVisibility', 'Toggle password visibility');

  /** Saves the form as shown, with the change the user just made. */
  const saveChange = (change: AiPrefsValues): void => {
    window.prefsAiSettingChanged?.({ ...getAiPrefsValues(), ...change });
  };

  const getConnection = () => ({
    provider: form.aiProvider,
    endpoint: form.aiEndpoint,
    model: form.aiModel,
    apiKey,
  });

  useLayoutEffect(() => {
    window.__secretaryPrefsAiBridge = {
      setTestState: setAiConnectionTestState,
      setDiscoveredModels: setDiscoveredAiModels,
      clearDiscoveredModels: clearDiscoveredAiModels,
      setProviders: (nextProviders, nextSelected) =>
        setPrefsAiProvidersStore(nextProviders, nextSelected),
      setSelectedProvider: (nextSelected) => setSelectedAiProviderStore(nextSelected),
      reloadApiKey: reloadApiKeyStore,
      setScanning: setScanningModelsStore,
      setSchema: setAiSchemaStore,
      patchBulkSummary: patchBulkSummaryStore,
    };

    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      delete window.__secretaryPrefsAiBridge;
    };
  }, []);

  useEffect(() => {
    setCopiedError(false);
  }, [aiTestState]);

  const handleSelectDiscoveredModel = (modelName: string): void => {
    patchPrefsForm({ aiModel: modelName });
    saveChange({ model: modelName });
    clearDiscoveredAiModels();
  };

  const handleCopyTestError = (): void => {
    const details = aiTestState.errorDetails || '';
    if (!details) return;
    navigator.clipboard
      ?.writeText(details)
      .then(() => {
        notifyToast(t('llm.errorCopied', 'Error copied to clipboard!'));
        setCopiedError(true);
        if (copyTimerRef.current !== null) {
          window.clearTimeout(copyTimerRef.current);
        }
        copyTimerRef.current = window.setTimeout(() => {
          copyTimerRef.current = null;
          setCopiedError(false);
        }, 2000);
      })
      .catch(() => {
        notifyToast(t('llm.errorCopied', 'Error copied to clipboard!'));
      });
  };

  const isTesting = aiTestState.status === 'testing';
  const statusBadgeClass =
    aiTestState.status === 'testing'
      ? 'prefs-ai-status-badge prefs-ai-status-badge--testing'
      : aiTestState.status === 'success'
        ? 'prefs-ai-status-badge prefs-ai-status-badge--success'
        : aiTestState.status === 'error'
          ? 'prefs-ai-status-badge prefs-ai-status-badge--error'
          : 'setup-wizard-test-badge';

  return (
    <PrefsSection
      id="prefs-sec-ai"
      style={{ display: activeTab === 'ai' ? 'block' : 'none' }}
      title={t('prefs.tabAi', 'AI Assistant')}
      titleI18n="prefs.tabAi"
    >
      <p className="setup-wizard-step-intro" style={{ marginBottom: '1rem' }} data-i18n="setupWizard.step3Desc">
        {t(
          'setupWizard.step3Desc',
          'Connect a local or cloud AI provider for smart summaries, task extraction, and chat.',
        )}
      </p>

      {/* Enable Switch Row */}
      <div className="setup-wizard-toggle-row" style={{ marginBottom: '1.25rem' }}>
        <label className="setup-wizard-toggle-label" htmlFor="prefs-ai-enabled">
          <input
            id="prefs-ai-enabled"
            name="prefs-ai-enabled"
            type="checkbox"
            className="setup-wizard-checkbox"
            checked={form.aiEnabled}
            onChange={(e) => {
              patchPrefsForm({ aiEnabled: e.target.checked });
              saveChange({ enabled: e.target.checked });
            }}
            title={t('setupWizard.enableAiTooltip', 'Toggle AI Assistant features in workspace')}
          />
          <span className="setup-wizard-toggle-slider" />
          <span className="setup-wizard-toggle-text" data-i18n="setupWizard.enableAiLabel">
            {t('setupWizard.enableAiLabel', 'Enable AI Assistant')}
          </span>
        </label>
      </div>

      {/* Providers Container */}
      <div
        id="prefs-ai-providers-container"
        className={`setup-wizard-providers-container${form.aiEnabled ? '' : ' is-disabled'}`}
      >
        <label
          className="setup-wizard-label"
          htmlFor="prefs-ai-provider"
          data-i18n="setupWizard.providerLabel"
        >
          {t('setupWizard.providerLabel', 'AI Provider')}
        </label>

        <div id="prefs-ai-providers-grid" className="setup-wizard-providers-grid">
          {providers.map((provider) => {
            const isSelected = selectedProvider === provider.id;
            const descText = provider.descKey
              ? t(provider.descKey, provider.name)
              : provider.name;
            const portalBtnText = t('setupWizard.providerLinkBtn', 'Provider Portal');
            const portalTooltip = t(
              'setupWizard.providerLinkTooltip',
              'Open provider website in a new tab',
            );
            return (
              <div
                key={provider.id}
                className={`setup-wizard-provider-card${isSelected ? ' selected' : ''}`}
                data-provider-id={provider.id}
                onClick={() => {
                  setSelectedAiProviderStore(provider.id);
                  window.selectPrefsAiProvider?.(provider.id);
                }}
                title={descText}
              >
                <div className="setup-wizard-provider-header">
                  <span className="setup-wizard-provider-icon">
                    {renderPrefsAiProviderIcon(provider.id)}
                  </span>
                  <div className="setup-wizard-provider-info">
                    <span className="setup-wizard-provider-name">{provider.name}</span>
                    <span className="setup-wizard-provider-tag">{provider.tag}</span>
                  </div>
                  {isSelected ? (
                    <span className="setup-wizard-provider-check">
                      <CheckIcon size={12} />
                    </span>
                  ) : null}
                </div>
                <p className="setup-wizard-provider-desc">{descText}</p>
                <div className="setup-wizard-provider-footer">
                  <button
                    type="button"
                    className="setup-wizard-provider-link"
                    onClick={(e) => {
                      e.stopPropagation();
                      window.openAiProviderLink?.(provider.id);
                    }}
                    title={portalTooltip}
                  >
                    <span>{portalBtnText}</span>
                    <ExternalLinkIcon size={11} style={{ marginLeft: '4px', verticalAlign: 'middle' }} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <select
          id="prefs-ai-provider"
          name="prefs-ai-provider"
          style={{ display: 'none' }}
          value={form.aiProvider}
          onChange={(e) => {
            patchPrefsForm({ aiProvider: e.target.value });
            window.prefsAiProviderChanged?.(e.target.value);
          }}
          title={t(
            'setupWizard.providerTooltip',
            'Choose a provider preset for your local LLM endpoint',
          )}
        >
          <option value="custom">{t('prefs.aiProviderCustom', 'Custom OpenAI-compatible')}</option>
          <option value="lmstudio">{t('prefs.aiProviderLmStudio', 'LM Studio')}</option>
          <option value="ollama">Ollama</option>
          <option value="openai">OpenAI</option>
          <option value="anthropic">Anthropic</option>
          <option value="groq">Groq</option>
          <option value="google">Google Gemini</option>
        </select>

        <div className="setup-wizard-form-row" style={{ marginTop: '0.75rem' }}>
          <div className="setup-wizard-form-group" style={{ flex: 2 }}>
            <label
              className="setup-wizard-label"
              htmlFor="prefs-ai-endpoint"
              data-i18n="setupWizard.endpointLabel"
            >
              {t('setupWizard.endpointLabel', 'API Endpoint')}
            </label>
            <input
              id="prefs-ai-endpoint"
              name="prefs-ai-endpoint"
              type="text"
              className="setup-wizard-input"
              value={form.aiEndpoint}
              onChange={(e) => {
                patchPrefsForm({ aiEndpoint: e.target.value });
                saveChange({ endpoint: e.target.value });
              }}
              placeholder={t('setupWizard.endpointPlaceholder', 'e.g. http://127.0.0.1:1234/v1')}
              title={t(
                'setupWizard.endpointTooltip',
                'Base URL of the OpenAI-compatible API endpoint',
              )}
            />
          </div>
          <div className="setup-wizard-form-group" style={{ flex: 1 }}>
            <label
              className="setup-wizard-label"
              htmlFor="prefs-ai-model"
              data-i18n="setupWizard.modelLabel"
            >
              {t('setupWizard.modelLabel', 'Model Name')}
            </label>
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
              <input
                id="prefs-ai-model"
                name="prefs-ai-model"
                type="text"
                className="setup-wizard-input"
                style={{ flex: 1 }}
                value={form.aiModel}
                onChange={(e) => {
                  patchPrefsForm({ aiModel: e.target.value });
                  saveChange({ model: e.target.value });
                }}
                placeholder={t('setupWizard.modelPlaceholder', 'e.g. qwen2.5-coder-7b-instruct')}
                title={t('setupWizard.modelTooltip', 'Model identifier to send with requests')}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                id="btn-scan-models"
                disabled={isScanning}
                onClick={() => window.scanLocalModelsFromUI?.(getConnection())}
                title={t('setupWizard.scanModelsTooltip', 'Auto-discover models from local endpoint')}
                data-i18n-title="setupWizard.scanModelsTooltip"
                data-i18n="setupWizard.scanModels"
              >
                {t('setupWizard.scanModels', 'Scan')}
              </button>
            </div>
            <div
              id="prefs-ai-model-list"
              style={{
                display: discoveredModels && discoveredModels.length > 0 ? 'block' : 'none',
                marginTop: '4px',
                maxHeight: '100px',
                overflowY: 'auto',
                border: '1px solid var(--card-border)',
                borderRadius: '4px',
                padding: '4px',
                background: 'var(--card-bg-alt)',
              }}
            >
              {discoveredModels?.map((modelName) => (
                <button
                  key={modelName}
                  type="button"
                  className="prefs-ai-discovered-model-item"
                  onClick={() => handleSelectDiscoveredModel(modelName)}
                  title={t(
                    'setupWizard.selectDiscoveredModelTooltip',
                    'Use discovered model {model}',
                  ).replace('{model}', modelName)}
                  style={{
                    display: 'block',
                    width: '100%',
                    textAlign: 'left',
                    border: 'none',
                    background: 'transparent',
                    color: 'inherit',
                    padding: '3px 6px',
                    cursor: 'pointer',
                    fontSize: '0.78rem',
                    borderRadius: '3px',
                  }}
                >
                  {modelName}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="setup-wizard-form-group">
          <label
            className="setup-wizard-label"
            htmlFor="prefs-ai-key"
            data-i18n="setupWizard.apiKeyLabel"
          >
            {t('setupWizard.apiKeyLabel', 'API Key / Token')}
          </label>
          <div className="sc-modal-password-wrap">
            <input
              id="prefs-ai-key"
              name="prefs-ai-key"
              type={isKeyVisible ? 'text' : 'password'}
              autoComplete="off"
              className="setup-wizard-input"
              placeholder={t('setupWizard.apiKeyPlaceholder', 'Enter API key if required...')}
              title={t('setupWizard.apiKeyTooltip', 'API key for authentication with this provider')}
              value={apiKey}
              onChange={(e) => {
                setApiKey(e.target.value);
                saveChange({ apiKey: e.target.value });
              }}
            />
            <button
              type="button"
              className="sc-modal-eye-btn"
              onClick={() => setIsKeyVisible(!isKeyVisible)}
              title={toggleKeyTitle}
              data-i18n-title="common.togglePasswordVisibility"
              aria-label={toggleKeyTitle}
            >
              {isKeyVisible ? <EyeOffIcon /> : <EyeIcon size={15} />}
            </button>
          </div>
        </div>

        <div className="setup-wizard-test-row" style={{ marginTop: '0.5rem' }}>
          <button
            type="button"
            id="btn-test-ai-connection"
            className="setup-wizard-btn setup-wizard-btn-test"
            disabled={isTesting}
            onClick={() => window.testLocalLLMConnection?.(getConnection())}
            title={t(
              'setupWizard.testConnectionTooltip',
              'Send a ping request to check if Secretary can communicate with the AI endpoint',
            )}
          >
            {isTesting ? (
              <span>{t('llm.testStatusTesting', 'Testing...')}</span>
            ) : (
              <>
                <ZapIcon size={13} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                <span data-i18n="setupWizard.testConnectionBtn">
                  {t('setupWizard.testConnectionBtn', 'Test Connection')}
                </span>
              </>
            )}
          </button>
          <span
            id="prefs-ai-test-status"
            className={statusBadgeClass}
            style={{ display: aiTestState.status === 'idle' ? 'none' : undefined }}
          >
            {aiTestState.status === 'testing' && t('llm.testStatusTesting', 'Testing...')}
            {aiTestState.status === 'success' && (
              <>
                <CheckIcon size={12} style={{ marginRight: '4px' }} />
                {t('llm.connectionOkMs', 'OK in {ms} ms').replace(
                  '{ms}',
                  String(aiTestState.elapsedMs ?? 0),
                )}
              </>
            )}
            {aiTestState.status === 'error' && (
              <>
                <CloseIcon size={12} style={{ marginRight: '4px' }} />
                {t('llm.testStatusFailed', 'Connection failed')}
              </>
            )}
          </span>
        </div>
        <div
          id="prefs-ai-test-result"
          style={{
            display:
              aiTestState.status === 'success' || aiTestState.status === 'error' ? 'block' : 'none',
            width: '100%',
            marginTop: '0.5rem',
          }}
        >
          {aiTestState.status === 'success' && (
            <div className="prefs-ai-test-card prefs-ai-test-card--success">
              <div className="prefs-ai-test-card-header">
                <div className="prefs-ai-test-card-title">
                  <CheckIcon size={14} />
                  <span>{t('llm.testSuccessTitle', 'Connection Successful')}</span>
                </div>
                <span className="prefs-ai-test-card-badge">{aiTestState.elapsedMs ?? 0} ms</span>
              </div>
              <div className="prefs-ai-test-card-grid">
                <span className="grid-label">{t('llm.testEndpoint', 'Endpoint')}:</span>
                <span className="grid-value">{aiTestState.endpoint || '-'}</span>
                <span className="grid-label">{t('llm.testModel', 'Model')}:</span>
                <span className="grid-value">{aiTestState.model || '-'}</span>
                <span className="grid-label">{t('llm.testProvider', 'Provider')}:</span>
                <span className="grid-value">{aiTestState.provider || '-'}</span>
                {aiTestState.reply ? (
                  <>
                    <span className="grid-label">{t('llm.testReply', 'Response')}:</span>
                    <span className="grid-value">"{aiTestState.reply.slice(0, 150)}"</span>
                  </>
                ) : null}
              </div>
            </div>
          )}
          {aiTestState.status === 'error' && (
            <div className="prefs-ai-test-card prefs-ai-test-card--error">
              <div className="prefs-ai-test-card-header">
                <div className="prefs-ai-test-card-title">
                  <CloseIcon size={14} />
                  <span>{t('llm.testFailedTitle', 'Connection Error')}</span>
                </div>
                {aiTestState.httpStatus ? (
                  <span className="prefs-ai-test-card-badge">HTTP {String(aiTestState.httpStatus)}</span>
                ) : null}
              </div>
              <div className="prefs-ai-test-error-box">{aiTestState.errorMsg || ''}</div>
              <div className="prefs-ai-test-card-grid">
                <span className="grid-label">{t('llm.testEndpoint', 'Endpoint')}:</span>
                <span className="grid-value">{aiTestState.endpoint || '-'}</span>
                <span className="grid-label">{t('llm.testModel', 'Model')}:</span>
                <span className="grid-value">{aiTestState.model || '-'}</span>
              </div>
              {aiTestState.suggestionText ? (
                <div className="prefs-ai-test-suggestion">
                  <InfoCircleIcon size={14} />
                  <div>
                    <strong>{t('llm.suggestion', 'Suggestion')}:</strong> {aiTestState.suggestionText}
                  </div>
                </div>
              ) : null}
              <div className="prefs-ai-test-card-actions">
                <button
                  type="button"
                  className="btn"
                  id="btn-copy-ai-test-error"
                  onClick={handleCopyTestError}
                  title={t('llm.copyErrorTooltip', 'Copy error message and details to clipboard')}
                  style={{ padding: '.25rem .6rem', fontSize: '.74rem' }}
                >
                  {copiedError ? <CheckIcon size={12} /> : <CopyIcon size={12} />}{' '}
                  {copiedError
                    ? t('llm.errorCopied', 'Copied')
                    : t('llm.copyError', 'Copy error details')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Advanced AI Settings */}
      <div style={{ borderTop: '1px solid var(--card-border)', marginTop: '1.25rem', paddingTop: '1rem' }}>
        <div className="setup-wizard-form-row">
          <div className="setup-wizard-form-group" style={{ flex: 1 }}>
            <label
              className="setup-wizard-label"
              htmlFor="prefs-ai-language"
              id="prefs-ai-language-label"
            >
              {t('prefs.aiLanguage', 'Agent Language')}
            </label>
            <select
              id="prefs-ai-language"
              name="prefs-ai-language"
              className="setup-wizard-select"
              value={form.aiLanguage}
              onChange={(e) => {
                patchPrefsForm({ aiLanguage: e.target.value });
                saveChange({ language: e.target.value });
              }}
              title={t('prefs.aiLanguageHint', 'Choose the language constraint for the local AI agent')}
            >
              <option value="auto">
                {t('prefs.aiLanguageAuto', 'Auto (Note/Prompt language)')}
              </option>
              {getSupportedLanguages().map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div className="setup-wizard-form-group" style={{ flex: 1 }}>
            <label
              className="setup-wizard-label"
              htmlFor="prefs-ai-return-preset"
              id="prefs-ai-return-preset-label"
            >
              {t('prefs.aiReturnPreset', 'Return Preset')}
            </label>
            <select
              id="prefs-ai-return-preset"
              name="prefs-ai-return-preset"
              className="setup-wizard-select"
              value={form.aiReturnPreset}
              onChange={(e) => {
                patchPrefsForm({ aiReturnPreset: e.target.value });
                saveChange({ returnPreset: e.target.value });
              }}
              title={t('prefs.aiReturnPresetHint', 'Choose the return preset for the local AI agent')}
            >
              <option value="full">
                {t('prefs.aiPresetFull', 'Full Analysis (Summary, Tasks, Decisions, Corrections)')}
              </option>
              <option value="summary_actions">
                {t('prefs.aiPresetSummaryActions', 'Summary & Actions (Summary, Tasks, Decisions)')}
              </option>
              <option value="summary_only">{t('prefs.aiPresetSummaryOnly', 'Summary Only')}</option>
              <option value="actions_only">
                {t('prefs.aiPresetActionsOnly', 'Actions Only (Tasks & Decisions)')}
              </option>
              <option value="corrections_only">
                {t('prefs.aiPresetCorrectionsOnly', 'Corrections Only (Spelling & Grammar)')}
              </option>
            </select>
          </div>
        </div>

        <div className="setup-wizard-form-group" style={{ marginTop: '0.75rem' }}>
          <label className="setup-wizard-toggle-label" htmlFor="prefs-ai-suggest-workstreams">
            <input
              id="prefs-ai-suggest-workstreams"
              name="prefs-ai-suggest-workstreams"
              type="checkbox"
              className="setup-wizard-checkbox"
              checked={isSuggestWorkstreamsOn}
              onChange={(e) => saveChange({ suggestWorkstreams: e.target.checked })}
              title={t(
                'dailyreview.toggleSuggestWorkstreamsTooltip',
                'Toggle AI suggestions for workstream creation',
              )}
              data-i18n-title="dailyreview.toggleSuggestWorkstreamsTooltip"
            />
            <span className="setup-wizard-toggle-text" data-i18n="setupWizard.suggestWorkstreamsLabel">
              {t('setupWizard.suggestWorkstreamsLabel', 'Suggest Workstream creation')}
            </span>
          </label>
        </div>

        <div className="setup-wizard-form-group" style={{ marginTop: '0.75rem' }}>
          <label
            className="setup-wizard-label"
            id="prefs-ai-schema-label"
            htmlFor="prefs-ai-schema-display"
          >
            {t('prefs.aiSchemaLabel', 'Structured Output JSON Schema')}
          </label>
          <div style={{ position: 'relative', width: '100%' }}>
            <textarea
              id="prefs-ai-schema-display"
              name="prefs-ai-schema-display"
              readOnly
              value={schema}
              style={{
                fontFamily: "'Fira Code',monospace",
                fontSize: '.72rem',
                lineHeight: 1.35,
                height: '110px',
                width: '100%',
                background: 'var(--card-bg-alt)',
                border: '1px solid var(--card-border)',
                borderRadius: 'var(--radius-sm)',
                padding: '.5rem',
                paddingTop: '2.2rem',
                resize: 'vertical',
                boxSizing: 'border-box',
              }}
            />
            <button
              type="button"
              className="btn"
              id="btn-copy-ai-schema"
              onClick={() => window.copyAiJsonSchema?.(schema)}
              title={t(
                'prefs.copySchemaTooltip',
                'Copy AI structured output JSON schema to clipboard',
              )}
              data-i18n-title="prefs.copySchemaTooltip"
              style={{
                position: 'absolute',
                top: '6px',
                right: '6px',
                padding: '.2rem .55rem',
                fontSize: '.72rem',
                zIndex: 10,
                background: 'var(--card-bg)',
                border: '1px solid var(--card-border)',
                borderRadius: '4px',
              }}
            >
              <CopyIcon size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
              <span data-i18n="prefs.copySchema">{t('prefs.copySchema', 'Copy Schema')}</span>
            </button>
          </div>
        </div>

        {/* External Agent Mail-to-Planner Instructions */}
        <div
          className="setup-wizard-form-group"
          style={{
            marginTop: '0.85rem',
            borderTop: '1px dashed var(--card-border)',
            paddingTop: '0.85rem',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '4px',
              flexWrap: 'wrap',
              gap: '6px',
            }}
          >
            <label
              className="setup-wizard-label"
              id="prefs-external-agent-prompt-label"
              htmlFor="prefs-external-agent-prompt-ai"
              data-i18n="prefs.externalAgentPromptLabel"
            >
              {t('prefs.externalAgentPromptLabel', 'External Agent Guidelines (Mail & Calendar)')}
            </label>
            <button
              type="button"
              className="btn btn-subtle btn-sm"
              onClick={() => {
                window.switchPrefsTab?.('schedule');
                window.switchCalendarSyncTab?.('agent');
              }}
              title={t(
                'prefs.syncMethodAgentTooltip',
                'Open Calendar Synchronization settings in the Schedule tab',
              )}
              data-i18n-title="prefs.syncMethodAgentTooltip"
              style={{ fontSize: '0.72rem', padding: '2px 8px' }}
            >
              <span data-i18n="prefs.tabSchedule">{t('prefs.tabSchedule', 'Schedule')}</span>{' '}
              <ExternalLinkIcon size={11} style={{ verticalAlign: 'middle', marginLeft: '2px' }} />
            </button>
          </div>
          <small
            className="prefs-desc"
            style={{
              display: 'block',
              color: 'var(--text-muted)',
              fontSize: '0.78rem',
              marginBottom: '6px',
            }}
            data-i18n="prefs.externalAgentPromptDesc"
          >
            {t(
              'prefs.externalAgentPromptDesc',
              'Copy and paste these guidelines into an external AI agent or automation script to extract calendar events from your mail program into planner-proposals.json.',
            )}
          </small>
          <div style={{ position: 'relative', width: '100%' }}>
            <textarea
              id="prefs-external-agent-prompt-ai"
              name="prefs-external-agent-prompt-ai"
              readOnly
              value={agentPrompt}
              style={{
                fontFamily: "'Fira Code',monospace",
                fontSize: '.72rem',
                lineHeight: 1.35,
                height: '120px',
                width: '100%',
                background: 'var(--card-bg-alt)',
                border: '1px solid var(--card-border)',
                borderRadius: 'var(--radius-sm)',
                padding: '.5rem',
                paddingTop: '2.2rem',
                resize: 'vertical',
                boxSizing: 'border-box',
              }}
            />
            <button
              type="button"
              className="btn"
              id="btn-copy-agent-prompt-ai"
              onClick={() => window.copyExternalAgentPrompt?.(agentPrompt)}
              title={t(
                'prefs.copyAgentPromptTooltip',
                'Copy external agent mail-to-planner instructions to clipboard',
              )}
              data-i18n-title="prefs.copyAgentPromptTooltip"
              style={{
                position: 'absolute',
                top: '6px',
                right: '6px',
                padding: '.2rem .55rem',
                fontSize: '.72rem',
                zIndex: 10,
                background: 'var(--card-bg)',
                border: '1px solid var(--card-border)',
                borderRadius: '4px',
              }}
            >
              <CopyIcon size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
              <span data-i18n="prefs.copyAgentPromptBtn">
                {t('prefs.copyAgentPromptBtn', 'Copy Guidelines')}
              </span>
            </button>
          </div>
        </div>

        {/* Bulk Summaries Row */}
        <div
          className="setup-wizard-form-group"
          style={{
            borderTop: '1px dashed var(--card-border)',
            paddingTop: '0.85rem',
            marginTop: '0.85rem',
          }}
        >
          <label className="setup-wizard-label" htmlFor="bulk-summary-weeks" style={{ fontWeight: 600 }}>
            {t('prefs.bulkSummaryGroupLabel', 'Bulk summary generation')}
          </label>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '.6rem', flex: 1 }}>
            <div
              id="bulk-summary-controls"
              style={{
                display: bulkSummary.isRunning ? 'none' : 'flex',
                alignItems: 'center',
                gap: '.6rem',
                flexWrap: 'wrap',
              }}
            >
              <span style={{ fontSize: '.82rem' }}>
                {t('prefs.bulkSummaryPrefix', 'Generate AI meeting summaries from the last')}
              </span>
              <input
                id="bulk-summary-weeks"
                name="bulk-summary-weeks"
                type="number"
                value={bulkWeeks}
                onChange={(e) => setBulkWeeks(e.target.value)}
                min={1}
                max={52}
                style={{
                  width: '60px',
                  padding: '.35rem',
                  border: '1px solid var(--card-border)',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--card-bg)',
                  color: 'var(--text)',
                  fontSize: '.85rem',
                  textAlign: 'center',
                }}
                title={t('prefs.bulkSummaryWeeksTooltip', 'Number of weeks to scan for bulk summaries')}
              />
              <span style={{ fontSize: '.82rem' }}>{t('prefs.bulkSummaryWeeksSuffix', 'weeks')}</span>
              <button
                type="button"
                className="btn"
                id="btn-run-bulk-summaries"
                onClick={() => window.runBulkAISummaries?.({ weeks: bulkWeeks })}
                title={t(
                  'prefs.bulkSummaryRunTooltip',
                  'Automatically generate summaries for all notes from recent weeks',
                )}
              >
                {t('prefs.bulkSummaryRunBtn', 'Generate summaries')}
              </button>
            </div>
            <div
              id="bulk-summary-progress-container"
              style={{
                display: bulkSummary.isRunning ? 'flex' : 'none',
                flexDirection: 'column',
                gap: '.4rem',
                width: '100%',
                maxWidth: '400px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '.78rem',
                }}
              >
                <span id="bulk-summary-progress-text" style={{ fontWeight: 600 }}>
                  {bulkSummary.text || t('prefs.bulkSummaryProgress', 'Generating...')}
                </span>
                <button
                  type="button"
                  className="btn btn-danger"
                  id="btn-cancel-bulk-summaries"
                  onClick={() => window.cancelBulkAISummaries?.()}
                  title={t('prefs.bulkSummaryCancelTooltip', 'Cancel bulk AI summary generation')}
                  style={{ padding: '.2rem .5rem', fontSize: '.72rem' }}
                >
                  {t('prefs.bulkSummaryCancelBtn', 'Cancel')}
                </button>
              </div>
              <div className="progress-track" style={{ width: '100%' }}>
                <div
                  id="bulk-summary-progress-bar"
                  className="progress-fill"
                  style={{ width: `${bulkSummary.percent}%`, transition: 'width 0.2s ease' }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </PrefsSection>
  );
}
