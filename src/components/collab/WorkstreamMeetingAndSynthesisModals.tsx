import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../../bridge/useI18n';
import type {
  MeetingPrepBriefingModalState,
  PostMeetingSyncModalState,
  ScheduleMeetingModalState,
  WorkstreamSynthesisModalState,
} from '../../types/secretary';
import {
  AlertTriangleIcon,
  BrainIcon,
  BriefcaseIcon,
  BulletListIcon,
  CalendarIcon,
  CheckCircleIcon,
  ChecklistIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  CodeIcon,
  CopyIcon,
  DocIcon,
  DownloadIcon,
  HelpCircleIcon,
  InfoCircleIcon,
  LinkIcon,
  PinIcon,
  RefreshIcon,
  RotateCcwIcon,
  ScaleIcon,
  SettingsIcon,
  SparklesIcon,
  StarIcon,
  ZapIcon,
} from '../ui/Icons';
import { CollabModalBackdrop } from './CollabModals';
import { minutesToTime, parseTimeToMinutes } from '../../services/dateTime';

const minsToTimeStr = (mins: number) => minutesToTime(mins, 1439);
const parseTimeStrToMins = (timeStr: string) => parseTimeToMinutes(timeStr) || 0;

/**
 * 4-step interactive Workstream AI Synthesis modal with progress bar, streaming activity log,
 * strategy selector, scoping questionnaire checkboxes, and completion metrics.
 */
export function WorkstreamSynthesisModal({
  modal,
  onClose,
}: {
  modal: WorkstreamSynthesisModalState;
  onClose: () => void;
}): React.ReactElement {
  const { t } = useI18n();
  const [synthesisMode, setSynthesisMode] = useState<'incremental' | 'reset'>('incremental');
  const [freeText, setFreeText] = useState(modal.initialPrompt || '');
  const [selectedMap, setSelectedMap] = useState<Record<string, boolean>>({});
  const consoleRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setFreeText(modal.initialPrompt || '');
  }, [modal.initialPrompt]);

  useEffect(() => {
    if (modal.step === 2) {
      const defaults: Record<string, boolean> = {};
      modal.scopingQuestions.forEach((q, qIdx) => {
        (q.options || []).forEach((opt, optIdx) => {
          defaults[`${qIdx}:${optIdx}`] = Boolean(opt.selectedByDefault);
        });
      });
      setSelectedMap(defaults);
    }
  }, [modal.step, modal.scopingQuestions]);

  useEffect(() => {
    if (consoleRef.current) {
      consoleRef.current.scrollTop = consoleRef.current.scrollHeight;
    }
  }, [modal.consoleLogs.length]);

  const safePercent = Math.min(100, Math.max(0, Math.round(modal.progressPercent || 0)));

  const stepLabels = [
    { num: 1 as const, id: 'ws-step-1', label: t('workstream.synthesisStepScanning', '1. Scanning Notes') },
    { num: 2 as const, id: 'ws-step-2', label: t('workstream.synthesisStepQuestions', '2. Scope Clarifications') },
    { num: 3 as const, id: 'ws-step-3', label: t('workstream.synthesisStepSynthesizing', '3. Deep Synthesis') },
    { num: 4 as const, id: 'ws-step-4', label: t('workstream.synthesisStepComplete', '4. Memory Ready') },
  ];

  const handleTriggerSynthesis = (quick: boolean): void => {
    const chosen: string[] = [];
    modal.scopingQuestions.forEach((q, qIdx) => {
      (q.options || []).forEach((opt, optIdx) => {
        if (selectedMap[`${qIdx}:${optIdx}`]) {
          chosen.push(opt.label || opt.id);
        }
      });
    });
    void modal.onSynthesize({
      focusDimensions:
        chosen.length > 0
          ? chosen
          : ['Key deliverables', 'Strategic decisions', 'Cross-workstream dependencies'],
      userInstructions: freeText.trim(),
      selectedMode: synthesisMode,
      quick,
    });
  };

  return (
    <CollabModalBackdrop
      id="modal-workstream-synthesis"
      maxWidth="820px"
      maxHeight="90vh"
      ariaLabelledBy="ws-synth-modal-title"
      onClose={onClose}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '18px 22px 14px 22px',
          borderBottom: '1px solid var(--card-border)',
          flexShrink: 0,
        }}
      >
        <h3
          id="ws-synth-modal-title"
          style={{
            margin: 0,
            fontSize: 'var(--font-size-lg)',
            fontWeight: 700,
            color: 'var(--text)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <BriefcaseIcon size={18} />
          <span>
            {t('workstream.synthesisModalTitle', 'Workstream AI Synthesis')}:{' '}
            <strong style={{ color: 'var(--accent-text)' }}>"{modal.topicName}"</strong>
          </span>
        </h3>
        <button
          type="button"
          className="btn-icon"
          id="close-ws-synthesis-modal"
          style={{
            background: 'none',
            border: 'none',
            color: 'var(--text-muted)',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            padding: '4px',
          }}
          onClick={onClose}
          title={t('workstream.closeTooltip', 'Close this dialog')}
        >
          <CloseIcon size={16} />
        </button>
      </div>

      <div style={{ padding: '14px 22px 0 22px', flexShrink: 0 }}>
        <div className="ws-synthesis-stepper" role="tablist">
          {stepLabels.map((step, idx) => {
            const isDone = step.num < modal.step || (modal.step === 4 && step.num === 4 && !modal.errorMessage);
            const isActive = step.num === modal.step && !isDone;
            const classes = [
              'ws-synthesis-step',
              step.num < modal.step ? 'done' : step.num === modal.step ? 'active' : '',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <React.Fragment key={step.id}>
                {idx > 0 ? <span style={{ color: 'var(--text-muted)', opacity: 0.4 }}>→</span> : null}
                <div className={classes} id={step.id} title={step.label}>
                  <span
                    className="ws-synthesis-step-dot"
                    aria-current={isActive ? 'step' : undefined}
                  >
                    {step.num}
                  </span>
                  <span>{step.label}</span>
                </div>
              </React.Fragment>
            );
          })}
        </div>
      </div>

      <div
        id="ws-synthesis-body"
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '8px 22px 18px 22px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
        <div
          id="ws-synthesis-dynamic-slot"
          style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
        >
          {modal.errorMessage ? (
            <div
              style={{
                color: 'var(--color-danger-text)',
                fontSize: 'var(--font-size-ui)',
                padding: '16px',
                background: 'rgba(239,68,68,0.08)',
                borderRadius: 'var(--radius-md)',
                border: '1px solid rgba(239,68,68,0.2)',
              }}
            >
              {modal.errorMessage}
            </div>
          ) : modal.step === 1 || modal.step === 3 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', width: '100%' }}>
              <div
                className="ws-synthesis-progress-container"
                role="progressbar"
                aria-valuenow={safePercent}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div className="ws-synthesis-progress-header">
                  <div className="ws-synthesis-progress-label">
                    <span className="ws-synthesis-spinner" aria-hidden="true" />
                    <span id="ws-progress-stage-label">{modal.progressStageLabel}</span>
                  </div>
                  <span className="ws-synthesis-progress-percent" id="ws-progress-percent">
                    {safePercent}%
                  </span>
                </div>
                <div className="ws-synthesis-progress-track">
                  <div
                    className="ws-synthesis-progress-fill"
                    id="ws-progress-bar-fill"
                    style={{ width: `${safePercent}%` }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div
                  style={{
                    fontSize: 'var(--font-size-caption)',
                    fontWeight: 700,
                    color: 'var(--text-muted)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <CodeIcon size={14} />
                  <span>{t('workstream.consoleLogTitle', 'Console Activity Log')}</span>
                </div>
                <div
                  ref={consoleRef}
                  className="ws-synthesis-console-box"
                  id="ws-synthesis-console-stream"
                >
                  {modal.consoleLogs.map((entry) => (
                    <div key={entry.id} className={`ws-console-line ${entry.type}`}>
                      <span className="ws-console-time">[{entry.timestamp}]</span>{' '}
                      {entry.type === 'thinking' ? (
                        <span
                          className="ws-console-text ws-thinking-text"
                          style={{
                            color: 'var(--accent-text)',
                            fontStyle: 'italic',
                            display: 'inline-flex',
                            alignItems: 'flex-start',
                            gap: '5px',
                            whiteSpace: 'pre-line',
                          }}
                        >
                          <BrainIcon size={13} style={{ flexShrink: 0, marginTop: '2px' }} />
                          <span>{entry.text}</span>
                        </span>
                      ) : (
                        <span className="ws-console-text">{entry.text}</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : modal.step === 2 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div
                className="ws-scope-question-card"
                style={{
                  border: '1px solid var(--accent)',
                  background: 'rgba(99, 102, 241, 0.04)',
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-md)',
                }}
              >
                <div
                  style={{
                    fontWeight: 700,
                    fontSize: 'var(--font-size-ui)',
                    color: 'var(--text)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <RefreshIcon size={16} />
                    <strong>
                      {t('workstream.regenStrategyTitle', 'Regeneration & Synthesis Mode')}
                    </strong>
                  </span>
                  <span
                    className="badge"
                    style={{
                      fontSize: 'var(--font-size-micro)',
                      background: 'var(--card-bg)',
                      border: '1px solid var(--card-border)',
                      padding: '2px 8px',
                    }}
                  >
                    {modal.hasExistingMemory
                      ? t('workstream.statusActive', 'Active Memory Baseline')
                      : t('workstream.statusNew', 'New Workstream')}
                  </span>
                </div>
                <div style={{ fontSize: 'var(--font-size-small)', color: 'var(--text-muted)', marginTop: '3px' }}>
                  {t(
                    'workstream.regenStrategySubtitle',
                    'How should the AI agent proceed when regenerating workstream memory?',
                  )}
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                    gap: '10px',
                    marginTop: '10px',
                  }}
                >
                  <label
                    className={`ws-scope-radio-card${synthesisMode === 'incremental' ? ' selected' : ''}`}
                    id="ws-mode-card-incremental"
                    title={t(
                      'workstream.regenModeIncrementalTooltip',
                      'Keep existing memory as baseline and review against new notes',
                    )}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        fontWeight: 700,
                        fontSize: 'var(--font-size-small)',
                        color: 'var(--text)',
                      }}
                    >
                      <input
                        id="ws_synthesis_mode_incremental"
                        type="radio"
                        name="ws_synthesis_mode"
                        value="incremental"
                        checked={synthesisMode === 'incremental'}
                        onChange={() => setSynthesisMode('incremental')}
                        style={{ accentColor: 'var(--accent)' }}
                      />
                      <RefreshIcon size={14} />
                      <span>
                        {t(
                          'workstream.regenModeIncrementalLabel',
                          'Use current state as base & review against notes',
                        )}
                      </span>
                    </div>
                    <div
                      style={{
                        fontSize: 'var(--font-size-caption)',
                        color: 'var(--text-muted)',
                        lineHeight: 1.4,
                        paddingLeft: '24px',
                      }}
                    >
                      {t(
                        'workstream.regenModeIncrementalDesc',
                        'The agent preserves existing facts & decisions, updating and merging new insights from notes.',
                      )}
                    </div>
                  </label>

                  <label
                    className={`ws-scope-radio-card${synthesisMode === 'reset' ? ' selected' : ''}`}
                    id="ws-mode-card-reset"
                    title={t(
                      'workstream.regenModeResetTooltip',
                      'Clear existing memory and generate clean from 0 using notes',
                    )}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        fontWeight: 700,
                        fontSize: 'var(--font-size-small)',
                        color: 'var(--text)',
                      }}
                    >
                      <input
                        id="ws_synthesis_mode_reset"
                        type="radio"
                        name="ws_synthesis_mode"
                        value="reset"
                        checked={synthesisMode === 'reset'}
                        onChange={() => setSynthesisMode('reset')}
                        style={{ accentColor: 'var(--accent)' }}
                      />
                      <RotateCcwIcon size={14} />
                      <span>
                        {t(
                          'workstream.regenModeResetLabel',
                          'Start from 0 (Rebuild clean from scratch)',
                        )}
                      </span>
                    </div>
                    <div
                      style={{
                        fontSize: 'var(--font-size-caption)',
                        color: 'var(--text-muted)',
                        lineHeight: 1.4,
                        paddingLeft: '24px',
                      }}
                    >
                      {t(
                        'workstream.regenModeResetDesc',
                        'The agent clears previous memory state and generates a fresh dossier solely from candidate notes and decisions.',
                      )}
                    </div>
                  </label>
                </div>
              </div>

              <div
                className={`ws-ai-source-banner ${modal.isQuestionsFromAi ? 'ai-generated' : 'default-template'}`}
                title={
                  modal.isQuestionsFromAi
                    ? t('workstream.questionsFromAi', 'Questions tailored by the AI')
                    : t('workstream.questionsFromTemplate', 'Standard questions from the template')
                }
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  {modal.isQuestionsFromAi ? <SparklesIcon size={14} /> : <DocIcon size={14} />}
                  <strong>
                    {modal.isQuestionsFromAi
                      ? t(
                          'workstream.questionsSourceAi',
                          'Clarifying Questions generated by Secretary AI Agent',
                        )
                      : t(
                          'workstream.questionsSourceDefault',
                          'Standard Scoping Template (AI Offline / Default Template)',
                        )}
                  </strong>
                </span>
                <span style={{ fontSize: 'var(--font-size-caption)', opacity: 0.8 }}>
                  {modal.isQuestionsFromAi ? t('workstream.tailoredToNotes', 'Based on the selected notes') : t('workstream.defaultFramework', 'Default questions')}
                </span>
              </div>

              {modal.scopingQuestions.map((q, qIdx) => (
                <div key={q.id || qIdx} className="ws-scope-question-card">
                  <div
                    style={{
                      fontWeight: 700,
                      fontSize: 'var(--font-size-ui)',
                      color: 'var(--text)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <HelpCircleIcon size={14} />
                    <span>{q.question}</span>
                  </div>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                      gap: '8px',
                      marginTop: '4px',
                    }}
                  >
                    {(q.options || []).map((opt, optIdx) => {
                      const key = `${qIdx}:${optIdx}`;
                      return (
                        <label
                          key={opt.id || optIdx}
                          className="ws-scope-checkbox-label"
                          title={opt.label}
                        >
                          <input
                            id={`ws_q_${qIdx}_${optIdx}`}
                            type="checkbox"
                            name={`ws_q_${qIdx}`}
                            value={opt.id || opt.label}
                            checked={Boolean(selectedMap[key])}
                            onChange={(e) =>
                              setSelectedMap((prev) => ({ ...prev, [key]: e.target.checked }))
                            }
                          />
                          <span>{opt.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '4px' }}>
                <label
                  htmlFor="ws-synthesis-freetext"
                  style={{ fontSize: 'var(--font-size-small)', fontWeight: 700, color: 'var(--text-muted)' }}
                >
                  {t(
                    'workstream.synthesisFreeTextLabel',
                    'Additional Scope Refinements & Instructions (Free text):',
                  )}
                </label>
                <textarea
                  id="ws-synthesis-freetext"
                  name="ws-synthesis-freetext"
                  className="field-input"
                  value={freeText}
                  onChange={(e) => setFreeText(e.target.value)}
                  style={{
                    width: '100%',
                    minHeight: '70px',
                    padding: '10px',
                    fontSize: 'var(--font-size-ui)',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--card-border)',
                    background: 'var(--field-bg)',
                    color: 'var(--field-text)',
                    lineHeight: 1.45,
                  }}
                  placeholder={t(
                    'workstream.synthesisFreeTextPlaceholder',
                    'Specify what is strictly in scope, non-goals, past incidents, or key priorities...',
                  )}
                  title={t(
                    'workstream.synthesisFreeTextLabel',
                    'Scope instructions and refinements',
                  )}
                />
              </div>
            </div>
          ) : (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '14px',
                padding: '16px',
                background: 'rgba(16, 185, 129, 0.08)',
                border: '1px solid rgba(16, 185, 129, 0.3)',
                borderRadius: 'var(--radius-lg)',
              }}
            >
              <div
                style={{
                  fontWeight: 700,
                  fontSize: 'var(--font-size-lg)',
                  color: 'var(--color-success-text)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <CheckCircleIcon size={18} />
                <span>
                  {t(
                    'workstream.generatedToast',
                    'Workstream memory synthesized successfully!',
                  )}
                </span>
              </div>
              <div style={{ fontSize: 'var(--font-size-ui)', color: 'var(--text)', lineHeight: 1.45 }}>
                {t(
                  'workstream.synthesisSuccessDesc',
                  'Memory dossier, key facts, milestones, decisions and deep scratchpad updated successfully.',
                )}
              </div>
              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginTop: '4px' }}>
                <span
                  className="badge"
                  style={{
                    background: 'var(--card-bg)',
                    border: '1px solid var(--card-border)',
                    padding: '4px 10px',
                    fontSize: 'var(--font-size-small)',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                  }}
                >
                  <PinIcon size={13} />
                  <span>
                    {modal.metrics?.keyFactsCount ?? 0}{' '}
                    {t('workstream.keyFactsMetric', 'Key Facts')}
                  </span>
                </span>
                <span
                  className="badge"
                  style={{
                    background: 'var(--card-bg)',
                    border: '1px solid var(--card-border)',
                    padding: '4px 10px',
                    fontSize: 'var(--font-size-small)',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                  }}
                >
                  <StarIcon size={13} />
                  <span>
                    {modal.metrics?.milestonesCount ?? 0}{' '}
                    {t('workstream.milestonesMetric', 'Milestones')}
                  </span>
                </span>
                <span
                  className="badge"
                  style={{
                    background: 'var(--card-bg)',
                    border: '1px solid var(--card-border)',
                    padding: '4px 10px',
                    fontSize: 'var(--font-size-small)',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                  }}
                >
                  <ScaleIcon size={13} />
                  <span>
                    {modal.metrics?.decisionsCount ?? 0}{' '}
                    {t('workstream.decisionsMetric', 'Decisions')}
                  </span>
                </span>
                <span
                  className="badge"
                  style={{
                    background: 'var(--card-bg)',
                    border: '1px solid var(--card-border)',
                    padding: '4px 10px',
                    fontSize: 'var(--font-size-small)',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                  }}
                >
                  <DocIcon size={13} />
                  <span>
                    {modal.metrics?.linkedNotesCount ?? 0}{' '}
                    {t('workstream.linkedNotesMetric', 'Linked Notes')}
                  </span>
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      <div
        id="ws-synthesis-footer"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '14px 22px',
          borderTop: '1px solid var(--card-border)',
          flexShrink: 0,
          background: 'var(--card-bg)',
        }}
      >
        <button
          type="button"
          className="btn btn-secondary"
          id="btn-synthesis-cancel"
          style={{ fontSize: 'var(--font-size-small)', padding: '6px 14px' }}
          onClick={onClose}
          title={t('common.cancelTooltip', 'Cancel and close synthesis dialog')}
        >
          {t('common.cancel', 'Cancel')}
        </button>

        <div
          id="ws-synthesis-footer-actions"
          style={{ display: 'flex', gap: '8px', alignItems: 'center' }}
        >
          {modal.errorMessage && modal.onRetry ? (
            <button
              type="button"
              className="btn btn-secondary"
              id="btn-synthesis-retry"
              style={{
                fontSize: 'var(--font-size-small)',
                padding: '6px 14px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
              }}
              onClick={() => void modal.onRetry?.()}
              title={t('workstream.retryTooltip', 'Rerun synthesis with AI agent')}
            >
              <RefreshIcon size={14} />
              <span>{t('workstream.retryBtn', 'Retry')}</span>
            </button>
          ) : modal.step === 3 ? (
            <span style={{ fontSize: 'var(--font-size-small)', color: 'var(--text-muted)', fontStyle: 'italic' }}>
              {t('workstream.synthesizing', 'Creating the summary, please wait...')}
            </span>
          ) : modal.step === 4 ? (
            <button
              type="button"
              className="btn btn-primary"
              id="btn-synthesis-view"
              style={{
                fontSize: 'var(--font-size-ui)',
                padding: '8px 22px',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
              }}
              onClick={() => {
                onClose();
                modal.onViewWorkstream?.();
              }}
              title={t('workstream.createTooltip', 'Open synthesized workstream dossier')}
            >
              <ChevronRightIcon size={14} />
              <span>{t('workstream.synthesisViewBtn', 'Open Workstream')}</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-secondary"
                id="btn-synthesis-quick"
                disabled={modal.step !== 2}
                style={{
                  fontSize: 'var(--font-size-small)',
                  padding: '6px 14px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                }}
                onClick={() => handleTriggerSynthesis(true)}
                title={t('workstream.generateWithAITooltip', 'Run fast synthesis without scoping changes')}
              >
                <ZapIcon size={14} />
                <span>{t('workstream.synthesisQuickBtn', 'Quick Synthesize')}</span>
              </button>
              <button
                type="button"
                className="btn btn-primary"
                id="btn-synthesis-submit"
                disabled={modal.step !== 2}
                style={{
                  fontSize: 'var(--font-size-small)',
                  padding: '6px 18px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                }}
                onClick={() => handleTriggerSynthesis(false)}
                title={t('workstream.createAndFillTooltip', 'Synthesize workstream dossier with selected scope')}
              >
                <SparklesIcon size={14} />
                <span>{t('workstream.synthesisConfirmBtn', 'Synthesize Workstream')}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </CollabModalBackdrop>
  );
}

/**
 * AI Meeting Preparation & Agenda Briefing dialog with copy, planner injection, and prep note creation.
 */
export function MeetingPrepBriefingModal({
  modal,
  onClose,
}: {
  modal: MeetingPrepBriefingModalState;
  onClose: () => void;
}): React.ReactElement {
  const { t } = useI18n();
  const [busyAction, setBusyAction] = useState<'desc' | 'note' | null>(null);
  const briefing = modal.briefing;

  const runAsync = async (
    kind: 'desc' | 'note',
    fn: (b: NonNullable<MeetingPrepBriefingModalState['briefing']>) => Promise<void> | void,
  ): Promise<void> => {
    if (!briefing || busyAction) return;
    setBusyAction(kind);
    try {
      await fn(briefing);
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <CollabModalBackdrop
      id="modal-meeting-prep-briefing"
      maxWidth="680px"
      maxHeight="88vh"
      ariaLabelledBy="ws-prep-briefing-title"
      onClose={onClose}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '16px 20px',
          borderBottom: '1px solid var(--card-border)',
          flexShrink: 0,
        }}
      >
        <h3
          id="ws-prep-briefing-title"
          style={{
            margin: 0,
            fontSize: 'var(--font-size-body)',
            fontWeight: 700,
            color: 'var(--text)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <SparklesIcon size={16} />
          <span>
            {t('workstream.agendaModalTitle', 'Préparation de Réunion & Ordre du Jour (IA)')}
          </span>
        </h3>
        <button
          type="button"
          className="btn-icon"
          id="close-prep-briefing-modal"
          style={{
            background: 'none',
            border: 'none',
            color: 'var(--text-muted)',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            padding: '4px',
          }}
          onClick={onClose}
          title={t('common.closeTooltip', 'Close dialog')}
        >
          <CloseIcon size={16} />
        </button>
      </div>

      <div
        id="prep-briefing-body"
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '18px 20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        {modal.status === 'loading' ? (
          <div
            style={{
              fontSize: 'var(--font-size-ui)',
              color: 'var(--text-muted)',
              fontStyle: 'italic',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <span className="spin" style={{ display: 'inline-flex' }}>
              <SettingsIcon size={15} />
            </span>
            <span>
              {t(
                'workstream.loadingSuggestions',
                "Analyse des participants et génération de l'ordre du jour...",
              )}
            </span>
          </div>
        ) : modal.status === 'error' || !briefing ? (
          <div style={{ color: 'var(--color-danger-text)', fontSize: 'var(--font-size-ui)' }}>
            {modal.errorMessage || t('workstream.briefingFailed', "Could not create the meeting briefing.")}
          </div>
        ) : (
          <>
            <div
              style={{
                background: 'var(--card-bg-alt)',
                border: '1px solid var(--card-border)',
                borderRadius: 'var(--radius-md)',
                padding: '12px 14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
              }}
            >
              <div
                style={{
                  fontWeight: 700,
                  fontSize: 'var(--font-size-body)',
                  color: 'var(--text)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <CalendarIcon size={14} />
                <span>{briefing.title}</span>
              </div>
              <div style={{ fontSize: 'var(--font-size-small)', color: 'var(--text-muted)' }}>
                <span>
                  {briefing.date} ({briefing.startTime} - {briefing.endTime})
                </span>{' '}
                ·{' '}
                <span>
                  {t('planner.collaborators', 'Participants')}:{' '}
                  <strong>{(briefing.participants || []).join(', ') || t('team.teamRole', 'Team')}</strong>
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div
                style={{
                  fontSize: 'var(--font-size-small)',
                  fontWeight: 700,
                  color: 'var(--accent-text)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px',
                }}
              >
                <InfoCircleIcon size={14} />
                <span>{t('workstream.meetingObjective', "Meeting objective")}:</span>
              </div>
              <div
                style={{
                  fontSize: 'var(--font-size-ui)',
                  color: 'var(--text)',
                  background: 'rgba(99,102,241,0.06)',
                  padding: '8px 12px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid rgba(99,102,241,0.2)',
                }}
              >
                {briefing.objective || t('workstream.strategicAlignment', "Strategic alignment")}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div
                style={{
                  fontSize: 'var(--font-size-small)',
                  fontWeight: 700,
                  color: 'var(--text)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px',
                }}
              >
                <BulletListIcon size={14} />
                <span>{t('workstream.agendaPoints', "Agenda and talking points")}:</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {(briefing.talkingPoints || []).map((pt, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '8px',
                      fontSize: 'var(--font-size-small)',
                      color: 'var(--text)',
                      lineHeight: 1.4,
                    }}
                  >
                    <span style={{ color: 'var(--accent-text)', fontWeight: 700 }}>•</span>
                    <span>{pt}</span>
                  </div>
                ))}
              </div>
            </div>

            {Array.isArray(briefing.decisionsToValidate) &&
            briefing.decisionsToValidate.length > 0 ? (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                  marginTop: '4px',
                }}
              >
                <div
                  style={{
                    fontSize: 'var(--font-size-small)',
                    fontWeight: 700,
                    color: 'var(--color-success-text)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                  }}
                >
                  <ScaleIcon size={14} />
                  <span>{t('workstream.decisionsToMake', "Decisions to make")}:</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {briefing.decisionsToValidate.map((dec, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '8px',
                        fontSize: 'var(--font-size-small)',
                        color: 'var(--text)',
                        lineHeight: 1.4,
                      }}
                    >
                      <span style={{ color: 'var(--color-success-text)', fontWeight: 700 }}>✓</span>
                      <span>{dec}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {Array.isArray(briefing.criticalTasksOrRisks) &&
            briefing.criticalTasksOrRisks.length > 0 ? (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                  marginTop: '4px',
                }}
              >
                <div
                  style={{
                    fontSize: 'var(--font-size-small)',
                    fontWeight: 700,
                    color: 'var(--color-warning-text)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                  }}
                >
                  <AlertTriangleIcon size={14} />
                  <span>{t('workstream.risksToWatch', "Risks and points to watch")}:</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {briefing.criticalTasksOrRisks.map((risk, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '8px',
                        fontSize: 'var(--font-size-small)',
                        color: 'var(--text)',
                        lineHeight: 1.4,
                      }}
                    >
                      <span style={{ color: 'var(--color-warning-text)', fontWeight: 700 }}>!</span>
                      <span>{risk}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </>
        )}
      </div>

      <div
        id="prep-briefing-footer"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '12px 20px',
          borderTop: '1px solid var(--card-border)',
          background: 'var(--card-bg-alt)',
          flexShrink: 0,
          flexWrap: 'wrap',
          gap: '8px',
        }}
      >
        <button
          type="button"
          className="btn btn-secondary"
          id="btn-copy-agenda"
          disabled={!briefing}
          style={{
            fontSize: 'var(--font-size-small)',
            padding: '6px 12px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
          }}
          onClick={() => briefing && modal.onCopyAgenda(briefing)}
          title={t('workstream.applyContextToMeetingTooltip', 'Copy agenda text to clipboard')}
        >
          <CopyIcon size={13} />
          <span>{t('workstream.copyAgenda', 'Copier')}</span>
        </button>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            type="button"
            className="btn btn-secondary"
            id="btn-inject-planner-desc"
            disabled={!briefing || busyAction !== null}
            style={{
              fontSize: 'var(--font-size-small)',
              padding: '6px 12px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
            }}
            onClick={() => void runAsync('desc', modal.onInjectPlannerDesc)}
            title={t('workstream.applyContextToMeeting', 'Insert agenda into Planner event description')}
          >
            <CalendarIcon size={13} />
            <span>{t('workstream.injectPlannerDesc', 'Description Planner')}</span>
          </button>
          <button
            type="button"
            className="btn btn-primary"
            id="btn-inject-prep-note"
            disabled={!briefing || busyAction !== null}
            style={{
              fontSize: 'var(--font-size-small)',
              padding: '6px 14px',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
            }}
            onClick={() => void runAsync('note', modal.onInjectPrepNote)}
            title={t('workstream.addNoteToWorkstreamTooltip', 'Create and link a preparation note for this meeting')}
          >
            <DocIcon size={13} />
            <span>
              {t('workstream.injectPrepNote', 'Créer / Mettre à jour Note de Prep')}
            </span>
          </button>
        </div>
      </div>
    </CollabModalBackdrop>
  );
}

const TIMELINE_START_MINS = 480;
const TIMELINE_END_MINS = 1200;
const TIMELINE_TOTAL_MINS = TIMELINE_END_MINS - TIMELINE_START_MINS;
const CANVAS_HEIGHT = 550;

function minToY(mins: number): number {
  const clamped = Math.max(TIMELINE_START_MINS, Math.min(TIMELINE_END_MINS, mins));
  return ((clamped - TIMELINE_START_MINS) / TIMELINE_TOTAL_MINS) * CANVAS_HEIGHT;
}

function yToMins(y: number): number {
  const ratio = Math.max(0, Math.min(1, y / CANVAS_HEIGHT));
  const raw = TIMELINE_START_MINS + ratio * TIMELINE_TOTAL_MINS;
  return Math.round(raw / 15) * 15;
}

/**
 * Interactive Workstream Meeting Scheduler with visual day timeline, collision checks,
 * free slot chips, preparation session toggle, and pointer drag-and-drop rescheduling.
 */
export function ScheduleMeetingModal({
  modal,
  onClose,
}: {
  modal: ScheduleMeetingModalState;
  onClose: () => void;
}): React.ReactElement {
  const { t } = useI18n();
  const [title, setTitle] = useState(modal.initialTitle);
  const [dateStr, setDateStr] = useState(modal.initialDate);
  const [startMins, setStartMins] = useState(modal.initialStartMins);
  const [durationMins, setDurationMins] = useState(modal.initialDurationMins);
  const [hasPrep, setHasPrep] = useState(false);
  const [prepDurationMins, setPrepDurationMins] = useState(30);
  const [participants, setParticipants] = useState(modal.initialParticipants);
  const [agenda, setAgenda] = useState(modal.initialAgenda);
  const [isDragging, setIsDragging] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);

  const timelineWrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const proposedMeetingRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{ startY: number; baseMins: number; moved: boolean } | null>(null);

  const dayEvents = useMemo(() => modal.getDayEvents(dateStr), [modal, dateStr]);
  const meetingEndMins = startMins + durationMins;
  const prepStartMins = startMins - prepDurationMins;
  const totalSlotStart = hasPrep ? prepStartMins : startMins;

  const collidingEvt = useMemo(
    () =>
      dayEvents.find((ev) => {
        const s = parseTimeStrToMins(ev.startTime);
        const e = parseTimeStrToMins(ev.endTime);
        return totalSlotStart < e && meetingEndMins > s;
      }) || null,
    [dayEvents, totalSlotStart, meetingEndMins],
  );

  const freeSlots = useMemo(() => {
    const neededSpan = durationMins + (hasPrep ? prepDurationMins : 0);
    const found: number[] = [];
    for (let s = 540; s + neededSpan <= 1110 && found.length < 5; s += 30) {
      const e = s + neededSpan;
      const overlap = dayEvents.some((ev) => {
        const evS = parseTimeStrToMins(ev.startTime);
        const evE = parseTimeStrToMins(ev.endTime);
        return s < evE && e > evS;
      });
      if (!overlap) {
        found.push(hasPrep ? s + prepDurationMins : s);
      }
    }
    return found;
  }, [dayEvents, durationMins, hasPrep, prepDurationMins]);

  const meetingTopY = minToY(startMins);
  const meetingHeight = Math.max(26, minToY(meetingEndMins) - meetingTopY);
  const prepTopY = minToY(prepStartMins);
  const prepHeight = Math.max(20, meetingTopY - prepTopY);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (timelineWrapperRef.current) {
        timelineWrapperRef.current.scrollTop = Math.max(0, meetingTopY - 80);
      }
    }, 60);
    return () => window.clearTimeout(timer);
    // Intentionally center only on initial open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const gridMarks = useMemo(() => {
    const marks: number[] = [];
    for (let m = TIMELINE_START_MINS; m <= TIMELINE_END_MINS; m += 30) {
      marks.push(m);
    }
    return marks;
  }, []);

  const clampStartMins = (candidate: number): number => {
    const minBound = hasPrep ? TIMELINE_START_MINS + prepDurationMins : TIMELINE_START_MINS;
    const maxBound = TIMELINE_END_MINS - durationMins;
    return Math.max(minBound, Math.min(maxBound, candidate));
  };

  const shiftDate = (deltaDays: number): void => {
    const d = new Date(`${dateStr}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + deltaDays);
    setDateStr(d.toISOString().slice(0, 10));
  };

  const handleConfirm = async (): Promise<void> => {
    if (isConfirming) return;
    setIsConfirming(true);
    try {
      await modal.onConfirm({
        title: title.trim() || t('workstream.pointTitle', 'Meeting: {topic}', { topic: modal.topicName }),
        dateStr,
        startTime: minsToTimeStr(startMins),
        durationMins,
        hasPrep,
        prepDurationMins,
        participantsRaw: participants,
        agendaRaw: agenda,
      });
    } finally {
      setIsConfirming(false);
    }
  };

  return (
    <CollabModalBackdrop
      id="modal-schedule-ws-meeting"
      maxWidth="880px"
      maxHeight="92vh"
      ariaLabelledBy="ws-schedule-modal-title"
      onClose={onClose}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '14px 20px',
          borderBottom: '1px solid var(--card-border)',
          flexShrink: 0,
        }}
      >
        <h3
          id="ws-schedule-modal-title"
          style={{
            margin: 0,
            fontSize: 'var(--font-size-body)',
            fontWeight: 700,
            color: 'var(--text)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <CalendarIcon size={16} />
          <span>{t('workstream.scheduleInPlanner', 'Planifier dans le Planner')}</span>
        </h3>
        <button
          type="button"
          className="btn-icon"
          id="close-schedule-modal"
          style={{
            background: 'none',
            border: 'none',
            color: 'var(--text-muted)',
            cursor: 'pointer',
            padding: '4px 8px',
            display: 'inline-flex',
            alignItems: 'center',
          }}
          onClick={onClose}
          title={t('common.closeTooltip', 'Close scheduling dialog')}
        >
          <CloseIcon size={16} />
        </button>
      </div>

      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '18px 20px',
          display: 'grid',
          gridTemplateColumns: '1.15fr 1fr',
          gap: '18px',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <label
              htmlFor="sch-title"
              style={{ fontSize: 'var(--font-size-small)', fontWeight: 600, color: 'var(--text-muted)' }}
            >
              {t('editor.title', 'Titre de la réunion')} :
            </label>
            <input
              type="text"
              id="sch-title"
              name="sch-title"
              className="field-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              title={t('editor.title', 'Meeting title')}
              style={{
                width: '100%',
                padding: '8px 10px',
                fontSize: 'var(--font-size-ui)',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--card-border)',
              }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label
                htmlFor="sch-date"
                style={{ fontSize: 'var(--font-size-small)', fontWeight: 600, color: 'var(--text-muted)' }}
              >
                {t('editor.date', 'Date')} :
              </label>
              <div style={{ display: 'flex', gap: '4px' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-quick-date"
                  data-date={modal.todayStr}
                  style={{ fontSize: 'var(--font-size-caption)', padding: '2px 7px' }}
                  onClick={() => setDateStr(modal.todayStr)}
                  title={t('planner.todayTooltip', 'Select today')}
                >
                  {t('planner.today', "Aujourd'hui")}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-quick-date"
                  data-date={modal.tomorrowStr}
                  style={{ fontSize: 'var(--font-size-caption)', padding: '2px 7px' }}
                  onClick={() => setDateStr(modal.tomorrowStr)}
                  title={t('planner.tomorrowTooltip', 'Select tomorrow')}
                >
                  {t('planner.tomorrow', 'Demain')}
                </button>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                id="btn-date-prev"
                style={{ padding: '7px 10px', display: 'inline-flex', alignItems: 'center' }}
                onClick={() => shiftDate(-1)}
                title={t('planner.prevDayTooltip', 'Previous day')}
              >
                <ChevronLeftIcon size={14} />
              </button>
              <input
                type="date"
                id="sch-date"
                name="sch-date"
                className="field-input"
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                title={t('editor.date', 'Meeting date')}
                style={{
                  flex: 1,
                  padding: '7px 10px',
                  fontSize: 'var(--font-size-ui)',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--card-border)',
                }}
              />
              <button
                type="button"
                className="btn btn-secondary"
                id="btn-date-next"
                style={{ padding: '7px 10px', display: 'inline-flex', alignItems: 'center' }}
                onClick={() => shiftDate(1)}
                title={t('planner.nextDayTooltip', 'Next day')}
              >
                <ChevronRightIcon size={14} />
              </button>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label
                htmlFor="sch-time"
                style={{ fontSize: 'var(--font-size-small)', fontWeight: 600, color: 'var(--text-muted)' }}
              >
                {t('planner.startTime', 'Heure de début')} :
              </label>
              <input
                type="time"
                id="sch-time"
                name="sch-time"
                className="field-input"
                value={minsToTimeStr(startMins)}
                onChange={(e) => setStartMins(parseTimeStrToMins(e.target.value))}
                title={t('planner.startTime', 'Meeting start time')}
                style={{
                  padding: '7px 10px',
                  fontSize: 'var(--font-size-ui)',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--card-border)',
                }}
              />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label
                htmlFor="sch-duration"
                style={{ fontSize: 'var(--font-size-small)', fontWeight: 600, color: 'var(--text-muted)' }}
              >
                {t('planner.durationLabel', 'Durée')} :
              </label>
              <select
                id="sch-duration"
                name="sch-duration"
                className="field-input"
                value={String(durationMins)}
                onChange={(e) => setDurationMins(parseInt(e.target.value, 10) || 30)}
                title={t('planner.durationLabel', 'Meeting duration')}
                style={{
                  padding: '7px 10px',
                  fontSize: 'var(--font-size-ui)',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--card-border)',
                }}
              >
                <option value="15">15 min</option>
                <option value="30">30 min</option>
                <option value="45">45 min</option>
                <option value="60">1h (60 min)</option>
                <option value="90">1h30 (90 min)</option>
              </select>
            </div>
          </div>

          <div
            style={{
              background: 'var(--card-bg-alt)',
              border: '1px solid var(--card-border)',
              borderRadius: 'var(--radius-md)',
              padding: '10px 12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                cursor: 'pointer',
                fontSize: 'var(--font-size-small)',
                fontWeight: 600,
                color: 'var(--text)',
                margin: 0,
              }}
            >
              <input
                type="checkbox"
                id="sch-prep-toggle"
                name="sch-prep-toggle"
                checked={hasPrep}
                onChange={(e) => setHasPrep(e.target.checked)}
                title={t('workstream.addPrepBefore', 'Schedule preparation block before meeting')}
                style={{
                  accentColor: 'var(--accent)',
                  cursor: 'pointer',
                  width: '15px',
                  height: '15px',
                }}
              />
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <SparklesIcon size={13} />
                <span>
                  {t('workstream.addPrepBefore', 'Ajouter une préparation avant')}
                </span>
              </span>
            </label>
            <div
              id="sch-prep-options"
              style={{
                display: hasPrep ? 'flex' : 'none',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
                paddingTop: '4px',
                borderTop: '1px dashed var(--card-border)',
                fontSize: 'var(--font-size-small)',
              }}
            >
              <span style={{ color: 'var(--text-muted)' }}>
                {t('workstream.prepDuration', 'Durée de préparation')} :
              </span>
              <div style={{ display: 'flex', gap: '4px' }}>
                {[15, 30, 45].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    className={`btn btn-secondary btn-prep-dur${prepDurationMins === mins ? ' btn-primary' : ''}`}
                    data-mins={mins}
                    style={{ padding: '2px 8px', fontSize: 'var(--font-size-caption)' }}
                    onClick={() => setPrepDurationMins(mins)}
                    title={`${t('workstream.prepDuration', 'Prep duration')}: ${mins} min`}
                  >
                    {mins} min
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <div style={{ fontSize: 'var(--font-size-caption)', fontWeight: 600, color: 'var(--text-muted)' }}>
              {t('workstream.freeSlots', 'Créneaux libres suggérés')} :
            </div>
            <div
              id="sch-free-slots-chips"
              style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', minHeight: '26px' }}
            >
              {freeSlots.length > 0 ? (
                freeSlots.map((sMins) => {
                  const label = minsToTimeStr(sMins);
                  return (
                    <button
                      key={sMins}
                      type="button"
                      className="btn btn-secondary"
                      style={{ fontSize: 'var(--font-size-caption)', padding: '2px 8px', fontWeight: 600 }}
                      onClick={() => setStartMins(sMins)}
                      title={`${t('planner.suggestionTimeTooltip', 'Choose this time slot')}: ${label}`}
                    >
                      {label}
                    </button>
                  );
                })
              ) : (
                <span style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                  {t('workstream.noFreeSlotsFound', 'Aucun créneau libre évident trouvé')}
                </span>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <label
              htmlFor="sch-participants"
              style={{ fontSize: 'var(--font-size-small)', fontWeight: 600, color: 'var(--text-muted)' }}
            >
              {t('planner.withWhom', 'Participants')} :
            </label>
            <input
              type="text"
              id="sch-participants"
              name="sch-participants"
              className="field-input"
              value={participants}
              onChange={(e) => setParticipants(e.target.value)}
              placeholder={t('workstream.participantsExample', 'E.g. Alice, Bob')}
              title={t('planner.withWhom', 'Participants')}
              style={{
                width: '100%',
                padding: '7px 10px',
                fontSize: 'var(--font-size-small)',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--card-border)',
              }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <label
              htmlFor="sch-agenda"
              style={{ fontSize: 'var(--font-size-small)', fontWeight: 600, color: 'var(--text-muted)' }}
            >
              {t('todo.description', 'Ordre du jour proposé')} :
            </label>
            <textarea
              id="sch-agenda"
              name="sch-agenda"
              className="field-input"
              value={agenda}
              onChange={(e) => setAgenda(e.target.value)}
              title={t('todo.description', 'Proposed agenda notes')}
              style={{
                width: '100%',
                minHeight: '64px',
                padding: '7px 10px',
                fontSize: 'var(--font-size-small)',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--card-border)',
                lineHeight: 1.4,
              }}
            />
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            background: 'var(--card-bg-alt)',
            border: '1px solid var(--card-border)',
            borderRadius: 'var(--radius-md)',
            padding: '12px',
            minHeight: '420px',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderBottom: '1px solid var(--card-border)',
              paddingBottom: '8px',
            }}
          >
            <div
              style={{
                fontWeight: 700,
                fontSize: 'var(--font-size-ui)',
                color: 'var(--text)',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <CalendarIcon size={14} />
              <span id="sch-visualizer-date-title">{modal.formatDisplayDate(dateStr)}</span>
            </div>
            <span style={{ fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)', fontStyle: 'italic' }}>
              {t('workstream.dragDropHint', 'Glissez pour déplacer')}
            </span>
          </div>

          <div
            id="sch-collision-warning"
            style={{
              display: collidingEvt ? 'flex' : 'none',
              padding: '4px 8px',
              borderRadius: 'var(--radius-sm)',
              background: 'rgba(239,68,68,0.12)',
              border: '1px solid rgba(239,68,68,0.3)',
              color: 'var(--color-danger-text)',
              fontSize: 'var(--font-size-caption)',
              fontWeight: 600,
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <AlertTriangleIcon size={13} />
            <span id="sch-collision-text">
              {collidingEvt
                ? `${t('workstream.timeConflictWarning', 'Chevauchement avec')} : "${collidingEvt.title || t('planner.event', 'Event')}" (${collidingEvt.startTime} - ${collidingEvt.endTime})`
                : ''}
            </span>
          </div>

          <div
            ref={timelineWrapperRef}
            id="sch-timeline-wrapper"
            style={{
              flex: 1,
              position: 'relative',
              overflowY: 'auto',
              maxHeight: '430px',
              userSelect: 'none',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--card-bg)',
              border: '1px solid var(--card-border)',
            }}
          >
            <div
              ref={canvasRef}
              id="sch-timeline-canvas"
              style={{ position: 'relative', width: '100%', height: `${CANVAS_HEIGHT}px`, minHeight: `${CANVAS_HEIGHT}px` }}
              onClick={(e) => {
                if (dragStateRef.current?.moved) return;
                if ((e.target as HTMLElement).closest('#sch-proposed-meeting')) return;
                const rect = canvasRef.current?.getBoundingClientRect();
                if (!rect) return;
                const clicked = clampStartMins(yToMins(e.clientY - rect.top));
                setStartMins(clicked);
              }}
            >
              <div
                id="sch-grid-lines"
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  pointerEvents: 'none',
                }}
              >
                {gridMarks.map((m) => {
                  const y = minToY(m);
                  const isHour = m % 60 === 0;
                  return (
                    <div
                      key={m}
                      style={{
                        position: 'absolute',
                        top: `${y}px`,
                        left: 0,
                        right: 0,
                        height: '1px',
                        background: isHour ? 'var(--card-border)' : 'rgba(255,255,255,0.04)',
                        display: 'flex',
                        alignItems: 'center',
                      }}
                    >
                      {isHour ? (
                        <span
                          style={{
                            position: 'absolute',
                            left: '6px',
                            top: '-8px',
                            fontSize: 'var(--font-size-micro)',
                            fontWeight: 600,
                            color: 'var(--text-muted)',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {minsToTimeStr(m)}
                        </span>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              <div
                id="sch-existing-events"
                style={{
                  position: 'absolute',
                  top: 0,
                  left: '52px',
                  right: '6px',
                  bottom: 0,
                  pointerEvents: 'none',
                }}
              >
                {dayEvents.map((evt) => {
                  const evStart = parseTimeStrToMins(evt.startTime || '09:00');
                  const evEnd = parseTimeStrToMins(evt.endTime || minsToTimeStr(evStart + 30));
                  if (evEnd <= TIMELINE_START_MINS || evStart >= TIMELINE_END_MINS) return null;
                  const topY = minToY(evStart);
                  const height = Math.max(18, minToY(evEnd) - topY);
                  return (
                    <div
                      key={evt.id}
                      style={{
                        position: 'absolute',
                        top: `${topY}px`,
                        height: `${height}px`,
                        left: 0,
                        right: 0,
                        background: 'rgba(255,255,255,0.06)',
                        border: '1px solid var(--card-border)',
                        borderRadius: 'var(--radius-sm)',
                        padding: '2px 8px',
                        fontSize: 'var(--font-size-caption)',
                        color: 'var(--text-muted)',
                        overflow: 'hidden',
                        boxSizing: 'border-box',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        opacity: 0.85,
                      }}
                    >
                      <span
                        style={{
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          fontWeight: 600,
                        }}
                      >
                        {evt.title || t('planner.event', 'Event')}
                      </span>
                      <span
                        style={{
                          fontSize: 'var(--font-size-micro)',
                          fontVariantNumeric: 'tabular-nums',
                          flexShrink: 0,
                          opacity: 0.8,
                        }}
                      >
                        {evt.startTime} - {evt.endTime}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div
                id="sch-proposed-prep"
                style={{
                  display: hasPrep ? 'block' : 'none',
                  position: 'absolute',
                  top: `${prepTopY}px`,
                  height: `${prepHeight}px`,
                  left: '56px',
                  right: '10px',
                  background: 'rgba(245,158,11,0.18)',
                  border: '1.5px dashed #f59e0b',
                  borderRadius: 'var(--radius-sm)',
                  color: 'var(--color-warning-text)',
                  padding: '4px 8px',
                  fontSize: 'var(--font-size-caption)',
                  fontWeight: 700,
                  zIndex: 5,
                  boxSizing: 'border-box',
                  transition: 'top 0.05s linear, height 0.05s linear',
                  pointerEvents: 'none',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <SparklesIcon size={12} />
                  <span>
                    {t('planner.prepHours', 'Prep')} (<span id="sch-prep-time-badge">{minsToTimeStr(prepStartMins)} - {minsToTimeStr(startMins)}</span>)
                  </span>
                </div>
              </div>

              <div
                ref={proposedMeetingRef}
                id="sch-proposed-meeting"
                style={{
                  position: 'absolute',
                  top: `${meetingTopY}px`,
                  height: `${meetingHeight}px`,
                  left: '54px',
                  right: '8px',
                  background: 'color-mix(in srgb, var(--accent) 22%, var(--card-bg))',
                  border: `2px solid ${collidingEvt ? '#ef4444' : 'var(--accent)'}`,
                  borderRadius: 'var(--radius-md)',
                  color: 'var(--text)',
                  padding: '6px 10px',
                  fontSize: 'var(--font-size-small)',
                  zIndex: 10,
                  boxShadow: 'var(--shadow-md)',
                  cursor: isDragging ? 'grabbing' : 'grab',
                  opacity: isDragging ? 0.92 : 1,
                  boxSizing: 'border-box',
                  touchAction: 'none',
                }}
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  e.preventDefault();
                  dragStateRef.current = { startY: e.clientY, baseMins: startMins, moved: false };
                  setIsDragging(true);
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch (_err) {
                    // Unsupported in synthetic test events
                  }
                }}
                onPointerMove={(e) => {
                  if (!isDragging || !dragStateRef.current) return;
                  const deltaY = e.clientY - dragStateRef.current.startY;
                  if (Math.abs(deltaY) > 2) dragStateRef.current.moved = true;
                  const deltaMins = (deltaY / CANVAS_HEIGHT) * TIMELINE_TOTAL_MINS;
                  const snapped = clampStartMins(
                    Math.round((dragStateRef.current.baseMins + deltaMins) / 15) * 15,
                  );
                  if (snapped !== startMins) setStartMins(snapped);
                }}
                onPointerUp={(e) => {
                  if (!isDragging) return;
                  setIsDragging(false);
                  try {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  } catch (_err) {
                    // Unsupported in synthetic test events
                  }
                  window.setTimeout(() => {
                    dragStateRef.current = null;
                  }, 0);
                }}
                onPointerCancel={() => {
                  setIsDragging(false);
                  dragStateRef.current = null;
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <span
                    id="sch-meeting-title-badge"
                    style={{
                      fontWeight: 700,
                      color: 'var(--accent-text)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px',
                    }}
                  >
                    <CalendarIcon size={13} />
                    <span className="badge-text">{title || t('workstream.pointTitle', 'Meeting: {topic}', { topic: modal.topicName })}</span>
                  </span>
                  <span
                    id="sch-meeting-time-badge"
                    className="badge"
                    style={{
                      fontSize: 'var(--font-size-micro)',
                      padding: '1px 6px',
                      background: 'var(--accent)',
                      color: '#fff',
                      fontWeight: 600,
                      flexShrink: 0,
                    }}
                  >
                    {minsToTimeStr(startMins)} - {minsToTimeStr(meetingEndMins)}
                  </span>
                </div>
                <div
                  style={{
                    fontSize: 'var(--font-size-micro)',
                    color: 'var(--text-muted)',
                    marginTop: '2px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <span>⇅ {t('workstream.dragDropHint', 'Glisser pour déplacer')}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '12px 20px',
          borderTop: '1px solid var(--card-border)',
          background: 'var(--card-bg-alt)',
          flexShrink: 0,
        }}
      >
        <div style={{ fontSize: 'var(--font-size-small)', color: 'var(--text-muted)' }} id="sch-summary-hint">
          <span
            id="sch-summary-time"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}
          >
            {hasPrep ? (
              <>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <SparklesIcon size={12} />
                  <strong>{t('planner.prepHours', 'Prep')}:</strong> {minsToTimeStr(totalSlotStart)} - {minsToTimeStr(startMins)}{' '}
                  ({prepDurationMins} min)
                </span>
                <span>|</span>
              </>
            ) : null}
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <CalendarIcon size={12} />
              <strong>{t('team.meetingLabel', 'Meeting')}:</strong> {minsToTimeStr(startMins)} -{' '}
              {minsToTimeStr(meetingEndMins)} ({durationMins} min)
            </span>
          </span>
        </div>

        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            type="button"
            className="btn btn-secondary"
            id="btn-cancel-schedule"
            style={{ fontSize: 'var(--font-size-small)', padding: '6px 14px' }}
            onClick={onClose}
            title={t('common.cancelTooltip', 'Cancel scheduling')}
          >
            {t('common.cancel', 'Cancel')}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            id="btn-confirm-schedule"
            disabled={isConfirming}
            style={{
              fontSize: 'var(--font-size-small)',
              padding: '6px 18px',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
            }}
            onClick={() => void handleConfirm()}
            title={t('workstream.createTooltip', 'Create meeting event in Planner')}
          >
            <CalendarIcon size={13} />
            <span>{t('workstream.scheduleInPlanner', 'Planifier dans le Planner')}</span>
          </button>
        </div>
      </div>
    </CollabModalBackdrop>
  );
}

/**
 * Post-Meeting Memory Synchronization dialog with selective checkboxes for resolved threads,
 * validated decisions, new key facts, and new tasks.
 */
export function PostMeetingSyncModal({
  modal,
  onClose,
}: {
  modal: PostMeetingSyncModalState;
  onClose: () => void;
}): React.ReactElement {
  const { t } = useI18n();
  const [threadChecked, setThreadChecked] = useState<Record<number, boolean>>({});
  const [decisionChecked, setDecisionChecked] = useState<Record<number, boolean>>({});
  const [factChecked, setFactChecked] = useState<Record<number, boolean>>({});
  const [taskChecked, setTaskChecked] = useState<Record<number, boolean>>({});
  const [isApplying, setIsApplying] = useState(false);

  const data = modal.data;

  useEffect(() => {
    if (modal.status !== 'ready' || !data) return;
    const tMap: Record<number, boolean> = {};
    data.resolvedThreads.forEach((_v, idx) => {
      tMap[idx] = true;
    });
    const dMap: Record<number, boolean> = {};
    data.validatedDecisions.forEach((_v, idx) => {
      dMap[idx] = true;
    });
    const fMap: Record<number, boolean> = {};
    data.newFacts.forEach((_v, idx) => {
      fMap[idx] = true;
    });
    const kMap: Record<number, boolean> = {};
    data.newTasks.forEach((_v, idx) => {
      kMap[idx] = true;
    });
    setThreadChecked(tMap);
    setDecisionChecked(dMap);
    setFactChecked(fMap);
    setTaskChecked(kMap);
  }, [modal.status, data]);

  const handleApply = async (): Promise<void> => {
    if (!data || isApplying) return;
    setIsApplying(true);
    try {
      await modal.onApply({
        resolvedThreadIndices: data.resolvedThreads
          .map((_v, i) => i)
          .filter((i) => threadChecked[i]),
        validatedDecisionIndices: data.validatedDecisions
          .map((_v, i) => i)
          .filter((i) => decisionChecked[i]),
        newFactIndices: data.newFacts.map((_v, i) => i).filter((i) => factChecked[i]),
        newTaskIndices: data.newTasks.map((_v, i) => i).filter((i) => taskChecked[i]),
      });
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <CollabModalBackdrop
      id="modal-post-meeting-sync"
      maxWidth="640px"
      maxHeight="88vh"
      ariaLabelledBy="ws-post-sync-title"
      onClose={onClose}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '16px 20px',
          borderBottom: '1px solid var(--card-border)',
        }}
      >
        <h3
          id="ws-post-sync-title"
          style={{
            margin: 0,
            fontSize: 'var(--font-size-body)',
            fontWeight: 700,
            color: 'var(--text)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <DownloadIcon size={16} />
          <span>
            {t('workstream.postMeetingSyncTitle', 'Synchronisation Post-Réunion & Mémoire (IA)')}
          </span>
        </h3>
        <button
          type="button"
          className="btn-icon"
          id="close-post-sync-modal"
          style={{
            background: 'none',
            border: 'none',
            color: 'var(--text-muted)',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            padding: '4px',
          }}
          onClick={onClose}
          title={t('common.closeTooltip', 'Close dialog')}
        >
          <CloseIcon size={16} />
        </button>
      </div>

      <div
        id="post-sync-body"
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '18px 20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        {modal.status === 'loading' ? (
          <div
            style={{
              fontSize: 'var(--font-size-ui)',
              color: 'var(--text-muted)',
              fontStyle: 'italic',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <span className="spin" style={{ display: 'inline-flex' }}>
              <SettingsIcon size={15} />
            </span>
            <span>{t('workstream.readingNotes', "Reading the meeting notes and looking for decisions...")}</span>
          </div>
        ) : modal.status === 'error' || !data ? (
          <div style={{ color: 'var(--color-danger-text)', fontSize: 'var(--font-size-ui)' }}>
            {modal.errorMessage || t('workstream.noUsableNotes', "No usable notes found for this meeting.")}
          </div>
        ) : (
          <>
            <div style={{ fontSize: 'var(--font-size-small)', color: 'var(--text-muted)', lineHeight: 1.4 }}>
              {t('workstream.syncProposalIntro', 'Changes suggested by the AI from the notes of "{title}":', {
                title: data.meetingTitle || t('team.meetingLabel', 'Meeting'),
              })}
            </div>

            {data.linkedNotes.length > 0 ? (
              <div
                style={{
                  fontSize: 'var(--font-size-caption)',
                  color: 'var(--text-muted)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  flexWrap: 'wrap',
                  marginBottom: '4px',
                }}
              >
                <span style={{ fontWeight: 600 }}>
                  {t('workstream.linkedNotesLabel', 'Notes liées')} :
                </span>
                {data.linkedNotes.map((n, idx) => (
                  <React.Fragment key={n.path || idx}>
                    {idx > 0 ? ', ' : null}
                    <span
                      style={{
                        color: 'var(--accent-text)',
                        fontWeight: 500,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '3px',
                      }}
                    >
                      <LinkIcon size={11} />
                      <span>{n.title || n.path}</span>
                    </span>
                  </React.Fragment>
                ))}
              </div>
            ) : null}

            {data.resolvedThreads.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '4px' }}>
                <div
                  style={{
                    fontSize: 'var(--font-size-small)',
                    fontWeight: 700,
                    color: 'var(--color-success-text)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                  }}
                >
                  <ChecklistIcon size={14} />
                  <span>{t('workstream.closeResolvedQuestions', "Close resolved questions")}:</span>
                </div>
                {data.resolvedThreads.map((item, idx) => (
                  <label
                    key={idx}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      fontSize: 'var(--font-size-small)',
                      color: 'var(--text)',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      id={`chk-sync-thread-${idx}`}
                      name={`chk-sync-thread-${idx}`}
                      className="chk-sync-thread"
                      checked={Boolean(threadChecked[idx])}
                      onChange={(e) =>
                        setThreadChecked((prev) => ({ ...prev, [idx]: e.target.checked }))
                      }
                      title={item}
                    />
                    <span>{item}</span>
                  </label>
                ))}
              </div>
            ) : null}

            {data.validatedDecisions.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '4px' }}>
                <div
                  style={{
                    fontSize: 'var(--font-size-small)',
                    fontWeight: 700,
                    color: 'var(--accent-text)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                  }}
                >
                  <ScaleIcon size={14} />
                  <span>{t('workstream.confirmDecisions', "Confirm decisions made (set to active)")}:</span>
                </div>
                {data.validatedDecisions.map((item, idx) => (
                  <label
                    key={idx}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      fontSize: 'var(--font-size-small)',
                      color: 'var(--text)',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      id={`chk-sync-decision-${idx}`}
                      name={`chk-sync-decision-${idx}`}
                      className="chk-sync-decision"
                      checked={Boolean(decisionChecked[idx])}
                      onChange={(e) =>
                        setDecisionChecked((prev) => ({ ...prev, [idx]: e.target.checked }))
                      }
                      title={item}
                    />
                    <span>{item}</span>
                  </label>
                ))}
              </div>
            ) : null}

            {data.newFacts.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '4px' }}>
                <div
                  style={{
                    fontSize: 'var(--font-size-small)',
                    fontWeight: 700,
                    color: 'var(--text)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                  }}
                >
                  <PinIcon size={14} />
                  <span>{t('workstream.newFacts', "New key facts to add")}:</span>
                </div>
                {data.newFacts.map((item, idx) => (
                  <label
                    key={idx}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      fontSize: 'var(--font-size-small)',
                      color: 'var(--text)',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      id={`chk-sync-fact-${idx}`}
                      name={`chk-sync-fact-${idx}`}
                      className="chk-sync-fact"
                      checked={Boolean(factChecked[idx])}
                      onChange={(e) =>
                        setFactChecked((prev) => ({ ...prev, [idx]: e.target.checked }))
                      }
                      title={item}
                    />
                    <span>{item}</span>
                  </label>
                ))}
              </div>
            ) : null}

            {data.newTasks.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '4px' }}>
                <div
                  style={{
                    fontSize: 'var(--font-size-small)',
                    fontWeight: 700,
                    color: 'var(--color-warning-text)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                  }}
                >
                  <ChecklistIcon size={14} />
                  <span>{t('workstream.newTasks', "New tasks to create")}:</span>
                </div>
                {data.newTasks.map((task, idx) => (
                  <label
                    key={idx}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      fontSize: 'var(--font-size-small)',
                      color: 'var(--text)',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      id={`chk-sync-task-${idx}`}
                      name={`chk-sync-task-${idx}`}
                      className="chk-sync-task"
                      checked={Boolean(taskChecked[idx])}
                      onChange={(e) =>
                        setTaskChecked((prev) => ({ ...prev, [idx]: e.target.checked }))
                      }
                      title={task.title}
                    />
                    <span>
                      {task.title} {task.assignee ? `(${task.assignee})` : ''}
                    </span>
                  </label>
                ))}
              </div>
            ) : null}
          </>
        )}
      </div>

      <div
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          gap: '8px',
          padding: '12px 20px',
          borderTop: '1px solid var(--card-border)',
          background: 'var(--card-bg-alt)',
        }}
      >
        <button
          type="button"
          className="btn btn-secondary"
          id="btn-cancel-post-sync"
          style={{ fontSize: 'var(--font-size-small)', padding: '6px 12px' }}
          onClick={onClose}
          title={t('common.cancelTooltip', 'Cancel synchronization')}
        >
          {t('common.cancel', 'Cancel')}
        </button>
        <button
          type="button"
          className="btn btn-primary"
          id="btn-apply-post-sync"
          disabled={modal.status !== 'ready' || !data || isApplying}
          style={{
            fontSize: 'var(--font-size-small)',
            padding: '6px 16px',
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
          }}
          onClick={() => void handleApply()}
          title={t('workstream.applyContextToMeetingTooltip', 'Apply selected memory and task updates')}
        >
          <DownloadIcon size={13} />
          <span>{t('workstream.applySyncUpdates', 'Appliquer les mises à jour')}</span>
        </button>
      </div>
    </CollabModalBackdrop>
  );
}
