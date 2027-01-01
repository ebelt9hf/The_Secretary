import React, { useEffect, useRef, useState } from 'react';
import { getActiveWindow } from '../../services/dialogWindows';
import { useI18n } from '../../bridge/useI18n';
import {
  registerLabelManagerHandlers,
  useBoardOverlaysState,
} from '../../store/boardOverlaysStore';
import type { LabelManagerSuggestionItem } from '../../types/secretary';

interface SuggestionDropdownState {
  inputId: string;
  suggestType: string;
  top: number;
  left: number;
  minWidth: number;
  maxWidth: number;
  query: string;
  currentValue: string;
  items: LabelManagerSuggestionItem[];
}

function getLabelTypeDisplay(
  type: string,
  t: (key: string, fallback?: string) => string,
): string {
  if (type === 'group') return t('week.group', 'Group');
  if (type === 'major') return t('week.major', 'Workstream');
  if (type === 'topic') return t('week.topic', 'Topic');
  return type;
}

/**
 * Declarative title for `#modal-label-manager` (`#label-manager-title`).
 */
export function LabelManagerTitle(): React.ReactElement {
  const { labelManager } = useBoardOverlaysState();
  const { t } = useI18n();
  return (
    <h2 id="label-manager-title">
      {labelManager
        ? `${labelManager.typeTitle}: ${labelManager.label}`
        : t('editor.labelManager', 'Label Manager')}
    </h2>
  );
}

/**
 * React body for #modal-label-manager (#label-manager-body), supporting Rename,
 * Merge, Promote, and Split tabs with inline suggestion picker dropdowns.
 */
export function LabelManagerContent(): React.ReactElement | null {
  const { labelManager } = useBoardOverlaysState();
  const { t } = useI18n();
  const shellRef = useRef<HTMLDivElement | null>(null);
  const activeInputRef = useRef<HTMLInputElement | null>(null);
  const renameInputRef = useRef<HTMLInputElement | null>(null);
  const mergeInputRef = useRef<HTMLInputElement | null>(null);
  const promoteTypeRef = useRef<HTMLSelectElement | null>(null);
  const promoteLabelRef = useRef<HTMLInputElement | null>(null);
  const splitInputsRef = useRef<Map<string, HTMLInputElement>>(new Map());
  const dirtyInputsRef = useRef<Record<string, boolean>>({});
  const [dropdown, setDropdown] = useState<SuggestionDropdownState | null>(null);

  useEffect(() => {
    dirtyInputsRef.current = {};
    activeInputRef.current = null;
    setDropdown(null);
  }, [labelManager]);

  useEffect(() => {
    if (!labelManager) {
      registerLabelManagerHandlers(null);
      return;
    }
    registerLabelManagerHandlers({
      readFormValues: () => {
        const splitMappings: Record<string, string> = {};
        splitInputsRef.current.forEach((input, bucket) => {
          splitMappings[bucket || '(Untagged)'] = input.value.trim();
        });
        return {
          renameTarget: renameInputRef.current?.value.trim() ?? '',
          mergeTarget: mergeInputRef.current?.value.trim() ?? '',
          promoteType: promoteTypeRef.current?.value ?? labelManager.promoteType,
          promoteLabel: promoteLabelRef.current?.value.trim() ?? '',
          splitMappings,
        };
      },
      focusPrimaryInput: () => {
        const target =
          shellRef.current?.querySelector<HTMLInputElement>('.lm-picker-input, .lm-split-target') ??
          null;
        if (target && typeof target.focus === 'function') {
          target.focus();
          if (typeof target.select === 'function') target.select();
        }
      },
      pickSuggestion: (nextLabel: string, inputId?: string) => {
        let target: HTMLInputElement | null = null;
        if (inputId === 'lm-rename-target') target = renameInputRef.current;
        else if (inputId === 'lm-merge-target') target = mergeInputRef.current;
        else if (inputId === 'lm-promote-label') target = promoteLabelRef.current;
        else if (inputId) {
          splitInputsRef.current.forEach((el) => {
            if (el.id === inputId) target = el;
          });
        }
        if (!target) return;
        target.value = nextLabel;
        target.dispatchEvent(new Event('input', { bubbles: true }));
        target.focus();
        if (typeof target.select === 'function') target.select();
      },
      closeDropdown: () => {
        setDropdown(null);
      },
    });
    return () => registerLabelManagerHandlers(null);
  }, [labelManager]);

  useEffect(() => {
    if (!labelManager || labelManager.tab !== 'merge') return;
    if (labelManager.mergeTargetValue === undefined) return;
    const input = mergeInputRef.current;
    if (!input) return;
    input.value = labelManager.mergeTargetValue;
    input.focus();
    if (typeof input.select === 'function') input.select();
  }, [labelManager?.tab, labelManager?.mergeTargetValue, labelManager?.mergeTargetNonce]);

  useEffect(() => {
    if (!dropdown) return;
    const onMouseDownOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('#lm-label-picker-dropdown')) return;
      if (target?.closest('.lm-picker-input, .lm-split-target')) return;
      setDropdown(null);
    };
    const doc = getActiveWindow().document;
    doc.addEventListener('mousedown', onMouseDownOutside);
    return () => doc.removeEventListener('mousedown', onMouseDownOutside);
  }, [dropdown]);

  if (!labelManager) return null;

  const {
    type,
    typeTitle,
    label,
    tab,
    summaryText,
    badgeBg,
    badgeText,
    promoteType,
    promoteOptions,
    partitionType,
    partitionOptions,
    splitBuckets,
  } = labelManager;

  const openSuggestionsForInput = (inputEl: HTMLInputElement, isInputEvent = false) => {
    activeInputRef.current = inputEl;
    const inputId = inputEl.id || inputEl.name || 'lm-input';
    if (isInputEvent) {
      dirtyInputsRef.current[inputId] = true;
    }
    const isDirty = Boolean(dirtyInputsRef.current[inputId]);
    const suggestType =
      inputEl.dataset.suggestType || (tab === 'promote' ? promoteType : type) || 'topic';
    const query = isDirty ? String(inputEl.value || '').trim().toLowerCase() : '';
    const rect = inputEl.getBoundingClientRect();
    const items = labelManager.getSuggestions(suggestType, query);

    setDropdown({
      inputId,
      suggestType,
      top: rect.bottom + 4,
      left: rect.left,
      minWidth: Math.max(260, Math.round(rect.width)),
      maxWidth: Math.min(420, Math.max(260, getActiveWindow().innerWidth - rect.left - 16)),
      query,
      currentValue: inputEl.value.trim(),
      items,
    });
  };

  const pickSuggestion = (e: React.MouseEvent, tag: string, inputId: string) => {
    e.preventDefault();
    const inputEl = activeInputRef.current;
    if (inputEl) {
      inputEl.value = tag;
      dirtyInputsRef.current[inputId] = false;
      inputEl.focus();
    }
    setDropdown(null);
  };

  const applyTitle =
    tab === 'rename'
      ? t('editor.labelManagerRenameHint', `Rename ${typeTitle.toLowerCase()} across notes`, {
          type: typeTitle.toLowerCase(),
        })
      : tab === 'merge'
        ? t('editor.labelManagerMergeHint', 'Merge this label into an existing one')
        : tab === 'promote'
          ? t('editor.labelManagerPromoteHint', 'Promote or move this label to another level')
          : t('editor.labelManagerSplitHint', `Split ${typeTitle.toLowerCase()} by another label`, {
              type: typeTitle.toLowerCase(),
            });

  const applyLabel =
    tab === 'rename'
      ? t('editor.labelManagerRename', 'Rename')
      : tab === 'merge'
        ? t('editor.labelManagerMerge', 'Merge')
        : tab === 'promote'
          ? t('editor.labelManagerPromote', 'Promote')
          : t('editor.labelManagerApplySplit', 'Apply Split');

  const fieldKeyPrefix = `${type}:${label}:${tab}`;

  return (
    <div ref={shellRef} className="lm-shell" data-react-label-manager="true">
      <div className="lm-main">
        <div className="lm-hero">
          <div>
            <div className="lm-kicker">{t('editor.labelManager', 'Label Manager')}</div>
            <div className="lm-title-row">
              <span
                className="lm-type-chip"
                style={{ background: badgeBg, color: badgeText }}
              >
                {typeTitle}
              </span>
              <span className="lm-current-label">{label}</span>
            </div>
            <div className="lm-summary">{summaryText}</div>
          </div>
          <div className="lm-hero-tip">
            {t('editor.labelManagerHeroTip', 'Update labels across all matching notes at once.')}
          </div>
        </div>

        <div className="lm-tabs" role="tablist">
          <button
            type="button"
            className={`pane-btn lm-tab${tab === 'rename' ? ' on' : ''}`}
            title={t('editor.labelManagerRename', 'Rename')}
            onClick={() => labelManager.onSetTab('rename')}
          >
            {t('editor.labelManagerRename', 'Rename')}
          </button>
          <button
            type="button"
            className={`pane-btn lm-tab${tab === 'merge' ? ' on' : ''}`}
            title={t('editor.labelManagerMerge', 'Merge')}
            onClick={() => labelManager.onSetTab('merge')}
          >
            {t('editor.labelManagerMerge', 'Merge')}
          </button>
          <button
            type="button"
            className={`pane-btn lm-tab${tab === 'promote' ? ' on' : ''}`}
            title={t('editor.labelManagerPromote', 'Promote')}
            onClick={() => labelManager.onSetTab('promote')}
          >
            {t('editor.labelManagerPromote', 'Promote')}
          </button>
          <button
            type="button"
            className={`pane-btn lm-tab${tab === 'split' ? ' on' : ''}`}
            title={t('editor.labelManagerSplitTooltip', 'Split by another dimension')}
            onClick={() => labelManager.onSetTab('split')}
          >
            {t('editor.labelManagerSplit', 'Split')}
          </button>
        </div>

        <div className="lm-panel">
          {tab === 'rename' ? (
            <div className="lm-field-card">
              <label className="lm-field-label" htmlFor="lm-rename-target">
                {t('editor.labelManagerRenameTo', 'New label name')}
              </label>
              <input
                key={`${fieldKeyPrefix}:rename`}
                ref={renameInputRef}
                className="lm-input lm-picker-input"
                id="lm-rename-target"
                name="lm-rename-target"
                data-suggest-type={type}
                data-lm-role="rename"
                type="text"
                defaultValue={label}
                placeholder={t('common.typeOrClickSuggestion', 'Type or pick a suggestion...')}
                title={t('common.typeOrClickSuggestion', 'Type or pick a suggestion...')}
                autoComplete="off"
                spellCheck={false}
                autoCapitalize="off"
                onFocus={(e) => openSuggestionsForInput(e.currentTarget, false)}
                onInput={(e) => openSuggestionsForInput(e.currentTarget, true)}
              />
              <div className="lm-field-hint">
                {t(
                  'editor.labelManagerRenameHint',
                  `Rename ${typeTitle.toLowerCase()} across all notes.`,
                  { type: typeTitle.toLowerCase() },
                )}
              </div>
            </div>
          ) : null}

          {tab === 'merge' ? (
            <div className="lm-field-card">
              <label className="lm-field-label" htmlFor="lm-merge-target">
                {t('editor.labelManagerMergeInto', 'Merge into existing label')}
              </label>
              <input
                key={`${fieldKeyPrefix}:merge:${labelManager.mergeTargetNonce ?? 0}`}
                ref={mergeInputRef}
                className="lm-input lm-picker-input"
                id="lm-merge-target"
                name="lm-merge-target"
                data-suggest-type={type}
                data-lm-role="merge"
                type="text"
                defaultValue={labelManager.mergeTargetValue ?? ''}
                placeholder={t('common.typeOrClickSuggestion', 'Type or pick a suggestion...')}
                title={t('common.typeOrClickSuggestion', 'Type or pick a suggestion...')}
                autoComplete="off"
                spellCheck={false}
                autoCapitalize="off"
                onFocus={(e) => openSuggestionsForInput(e.currentTarget, false)}
                onInput={(e) => openSuggestionsForInput(e.currentTarget, true)}
              />
              <div className="lm-field-hint">
                {t('editor.labelManagerMergeHint', 'Replaces this label with the chosen target.')}
              </div>
            </div>
          ) : null}

          {tab === 'promote' ? (
            <>
              <div className="lm-field-card">
                <label className="lm-field-label" htmlFor="lm-promote-type">
                  {t('editor.labelManagerPromoteToType', 'Target type')}
                </label>
                <select
                  key={`${fieldKeyPrefix}:promote-type`}
                  ref={promoteTypeRef}
                  className="lm-input"
                  id="lm-promote-type"
                  name="lm-promote-type"
                  value={promoteType}
                  title={t('editor.labelManagerPromoteToType', 'Target type')}
                  onChange={(e) => labelManager.onSetPromoteType(e.target.value)}
                >
                  {promoteOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <div className="lm-field-hint">
                  {t('editor.labelManagerPromoteHint', 'Move this label into another level.')}
                </div>
              </div>

              <div className="lm-field-card">
                <label className="lm-field-label" htmlFor="lm-promote-label">
                  {t('editor.labelManagerTargetLabel', 'Target label name')}
                </label>
                <input
                  key={`${fieldKeyPrefix}:promote-label:${promoteType}`}
                  ref={promoteLabelRef}
                  className="lm-input lm-picker-input"
                  id="lm-promote-label"
                  name="lm-promote-label"
                  data-suggest-type={promoteType}
                  data-lm-role="promote"
                  type="text"
                  defaultValue={label}
                  placeholder={t('common.typeOrClickSuggestion', 'Type or pick a suggestion...')}
                  title={t('common.typeOrClickSuggestion', 'Type or pick a suggestion...')}
                  autoComplete="off"
                  spellCheck={false}
                  autoCapitalize="off"
                  onFocus={(e) => openSuggestionsForInput(e.currentTarget, false)}
                  onInput={(e) => openSuggestionsForInput(e.currentTarget, true)}
                />
                <div className="lm-field-hint">
                  {t(
                    'editor.labelManagerPromoteSuggestions',
                    'Suggestions update automatically when target type changes.',
                  )}
                </div>
              </div>
            </>
          ) : null}

          {tab === 'split' ? (
            <>
              <div className="lm-field-card">
                <label className="lm-field-label" htmlFor="lm-split-partition">
                  {t('editor.labelManagerSplitBy', 'Split by')}
                </label>
                <select
                  key={`${fieldKeyPrefix}:split-partition`}
                  className="lm-input"
                  id="lm-split-partition"
                  name="lm-split-partition"
                  value={partitionType}
                  title={t('editor.labelManagerSplitBy', 'Split by')}
                  onChange={(e) => labelManager.onSetPartitionType(e.target.value)}
                >
                  {partitionOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <div className="lm-field-hint">
                  {t(
                    'editor.labelManagerSplitHint',
                    `Reassign ${typeTitle.toLowerCase()} per bucket.`,
                    { type: typeTitle.toLowerCase() },
                  )}
                </div>
              </div>

              <div className="lm-split-table">
                {splitBuckets.length > 0 ? (
                  splitBuckets.map((b) => (
                    <div key={`${b.safeId}-${b.bucket}`} className="lm-split-row">
                      <div className="lm-split-bucket">
                        <div className="lm-split-bucket-name">{b.bucket}</div>
                        <div className="lm-split-bucket-count">
                          {t('common.notes', 'Notes')}: {b.count}
                        </div>
                      </div>
                      <input
                        id={b.safeId}
                        name={b.safeId}
                        className="lm-input lm-picker-input lm-split-target"
                        data-bucket={b.bucket}
                        data-suggest-type={type}
                        type="text"
                        defaultValue={label}
                        ref={(el) => {
                          if (el) splitInputsRef.current.set(b.bucket, el);
                          else splitInputsRef.current.delete(b.bucket);
                        }}
                        placeholder={t(
                          'common.typeOrClickSuggestion',
                          'Type or pick a suggestion...',
                        )}
                        title={t('common.typeOrClickSuggestion', 'Type or pick a suggestion...')}
                        autoComplete="off"
                        spellCheck={false}
                        autoCapitalize="off"
                        onFocus={(e) => openSuggestionsForInput(e.currentTarget, false)}
                        onInput={(e) => openSuggestionsForInput(e.currentTarget, true)}
                      />
                    </div>
                  ))
                ) : (
                  <div className="lm-empty">
                    {t('board.noNotesMatchFilter', 'No notes match this label.')}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>

        <div className="modal-actions">
          <button
            type="button"
            className="btn"
            title={t('board.cancel', 'Cancel')}
            onClick={() => labelManager.onClose()}
          >
            {t('board.cancel', 'Cancel')}
          </button>
          <button
            type="button"
            className="btn btn-danger"
            title={t('editor.labelManagerRemove', 'Remove')}
            onClick={() => {
              void labelManager.onRemove();
            }}
          >
            {t('editor.labelManagerRemove', 'Remove')}
          </button>
          <button
            type="button"
            className="btn btn-save"
            title={applyTitle}
            onClick={() => {
              void labelManager.onApply();
            }}
          >
            {applyLabel}
          </button>
        </div>
      </div>

      <div className="lm-side">
        <div className="lm-side-title">{t('editor.labelManagerHowItWorks', 'How it works')}</div>
        <p className="lm-side-copy">
          {t('editor.labelManagerHint1', 'Rename or merge updates all matching notes.')}
        </p>
        <p className="lm-side-copy">
          {t('editor.labelManagerHint2', 'Promote and split preserve existing note history.')}
        </p>
      </div>

      {dropdown ? (
        <div
          id="lm-label-picker-dropdown"
          className="tag-suggest-dropdown lm-label-picker-dropdown"
          style={{
            position: 'fixed',
            top: `${dropdown.top}px`,
            left: `${dropdown.left}px`,
            minWidth: `${dropdown.minWidth}px`,
            maxWidth: `${dropdown.maxWidth}px`,
            zIndex: 10050,
          }}
        >
          <div className="tag-suggest-section">
            {t('common.existingLabels', `Existing ${getLabelTypeDisplay(dropdown.suggestType, t)}`, {
              type: getLabelTypeDisplay(dropdown.suggestType, t),
            })}
          </div>

          {dropdown.items.length > 0 ? (
            <div className="tag-suggest-chips">
              {dropdown.items.map((item) => (
                <button
                  key={item.tag}
                  type="button"
                  className={`tag-suggest-chip${item.tag === dropdown.currentValue ? ' assigned' : ''}`}
                  style={{ background: item.bg, color: item.text }}
                  title={t('common.clickToFillFieldWith', `Use ${item.tag}`, { tag: item.tag })}
                  onMouseDown={(e) => pickSuggestion(e, item.tag, dropdown.inputId)}
                >
                  {item.tag}
                </button>
              ))}
            </div>
          ) : (
            <>
              <div className="tag-suggest-empty">
                {dropdown.query
                  ? t(
                      'common.noLabelsMatch',
                      `No ${getLabelTypeDisplay(dropdown.suggestType, t)} match "${dropdown.currentValue}"`,
                      {
                        type: getLabelTypeDisplay(dropdown.suggestType, t),
                        value: dropdown.currentValue,
                      },
                    )
                  : t(
                      'common.noLabelsYet',
                      `No ${getLabelTypeDisplay(dropdown.suggestType, t)} yet`,
                      { type: getLabelTypeDisplay(dropdown.suggestType, t) },
                    )}
              </div>
              <div className="tag-suggest-empty">
                {t('common.pressEnterKeep', 'Press Enter or Apply to keep typed value.')}
              </div>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
