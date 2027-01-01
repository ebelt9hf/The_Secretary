import React, { useEffect, useRef, useState } from 'react';
import { useNoteBinder } from '../../services/noteSessions';
import { useI18n } from '../../bridge/useI18n';
import { CloseIcon } from '../ui/Icons';
import {
  getNoteContainerRefRegistrar,
  registerDateInputElement,
  registerTitleInputElement,
  registerWorkstreamChipSelectorElement,
  useNoteImageStrip,
} from '../../store/noteEditorHostStore';
import { useNoteEditorOverlaysState } from '../../store/noteEditorOverlaysStore';
import { thumbnailOf } from '../../modules/noteEditor/imagesWhileScrolling';
import type { NoteImageStripItem } from '../../types/secretary';
import { noteEditorRepository } from '../../store/ui/noteEditorRepository';
import {
  NoteAssociatedBlocksContent,
  NoteMainBlockContent,
  NoteWorkstreamSelectorContent,
} from './NoteEditorOverlaysHost';

interface StripImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  item: NoteImageStripItem;
  /** In a note with many pictures, which are not all loaded: a small copy, made once it is visible */
  isSmallCopy: boolean;
}

function StripImage({ item, isSmallCopy, ...rest }: StripImageProps): React.ReactElement {
  const ref = useRef<HTMLImageElement>(null);
  const [small, setSmall] = useState<string | null>(null);
  const path = isSmallCopy && typeof IntersectionObserver === 'function' ? item.assetPath : null;
  useEffect(() => {
    if (!path || !ref.current) return undefined;
    let isGone = false;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      void thumbnailOf(path).then((src) => { if (!isGone) setSmall(src); });
    });
    observer.observe(ref.current);
    return () => {
      isGone = true;
      observer.disconnect();
    };
  }, [path]);
  return <img ref={ref} className="edit-img-thumb" src={(path && small) || item.src} {...rest} />;
}

/**
 * Collapsible Note Metadata Section (`#edit-meta-wrap`).
 * Tag/chip containers stay childless in JSX so legacy tag editors manage them cleanly.
 */
export function NoteEditorMetadata(): React.ReactElement {
  const bind = useNoteBinder();
  const { t } = useI18n();
  const imageStrip = useNoteImageStrip();
  const { plannerBlocks } = useNoteEditorOverlaysState();
  const isMetaCollapsed = noteEditorRepository.useValue('isMetaCollapsed');
  const isMetaNoAnim = noteEditorRepository.useValue('isMetaNoAnim');
  const isExternalLocked = noteEditorRepository.useValue('isExternalLocked');
  const isRefactorLocked = noteEditorRepository.useValue('isRefactorLocked');
  const title = noteEditorRepository.useValue('title');
  const date = noteEditorRepository.useValue('date');
  const wrapClassName = ['edit-meta-wrap', isMetaCollapsed ? 'collapsed' : '', isMetaNoAnim ? 'no-anim' : '']
    .filter(Boolean)
    .join(' ');
  // Associated blocks show while the planner loads and when the note has some.
  const showPlannerBlocks =
    !!plannerBlocks && (!plannerBlocks.ready || plannerBlocks.associatedBlocks.length > 0);
  const showImages = imageStrip.synced && imageStrip.items.length > 0;

  return (
    <div className={wrapClassName} id="edit-meta-wrap">
      <div className="edit-fields" id="edit-fields-collapsible">
        <div className="field-row">
          <span className="field-label" id="label-edit-title">
            {t('editor.titleLabel', 'Title')}
          </span>
          <input
            ref={bind(registerTitleInputElement)}
            className="field-input"
            id="edit-title"
            name="edit-title"
            type="text"
            value={title}
            readOnly={isExternalLocked}
            disabled={isRefactorLocked || isExternalLocked}
            onChange={(e) => noteEditorRepository.set('title', e.currentTarget.value)}
            placeholder={t('omnibar.placeholderNote', 'Note title...')}
            title={t('editor.clickAndTypeTitle', 'Click and type the note title')}
          />
        </div>

        {/* Always hidden since titles no longer rename the file; kept for its id. */}
        <div
          id="title-rename-hint"
          style={{ display: 'none', paddingLeft: 'calc(75px + .8rem)', marginTop: '-2px', marginBottom: '2px' }}
        >
          <span
            style={{
              fontSize: 'var(--font-size-caption)',
              color: 'var(--color-medium-text)',
              background: 'var(--color-medium-bg)',
              border: '1px solid var(--color-medium-border)',
              borderRadius: 'var(--radius-xs)',
              padding: '2px 8px',
              display: 'inline-block',
            }}
          >
            {t('editor.titleRenameHint', 'Labels are global metadata; the file path stays stable.')}
          </span>
        </div>

        <div className="field-row field-row-split" id="row-date-main-block">
          <div className="field-col field-col-left">
            <span className="field-label" id="label-edit-date">
              {t('editor.dateLabel', 'Date')}
            </span>
            <input
              ref={bind(registerDateInputElement)}
              className="field-input"
              id="edit-date"
              name="edit-date"
              type="date"
              value={date}
              disabled={isRefactorLocked}
              onChange={(e) => noteEditorRepository.set('date', e.currentTarget.value)}
              style={{ maxWidth: '160px' }}
              title={t('editor.clickAndChooseDate', 'Click to choose the note date')}
            />
          </div>
          <div className="field-col field-col-right" id="main-block-field-col">
            <span className="field-label" id="label-edit-main-block">
              {t('editor.mainBlockLabel', 'Main Block')}
            </span>
            <div className="main-block-container" id="editor-main-block-container">
              <NoteMainBlockContent />
            </div>
          </div>
        </div>

        <div className="field-row field-row-split" id="row-group-workstream">
          <div className="field-col field-col-left">
            <span className="field-label" id="label-edit-group">
              {t('editor.groupLabel', 'Group')}
            </span>
            <div
              ref={bind(getNoteContainerRefRegistrar('editor-group'))}
              className="tags-editor"
              id="editor-group"
              data-type="group"
            />
          </div>
          <div className="field-col field-col-right">
            <span className="field-label" id="label-edit-workstream">
              {t('editor.workstreamLabel', 'Workstream')}
            </span>
            <div className="workstream-editor-box" id="editor-workstream-box">
              <div
                ref={bind(registerWorkstreamChipSelectorElement)}
                className="workstream-chip-selector"
                id="workstream-chip-selector"
              >
                <NoteWorkstreamSelectorContent />
              </div>
            </div>
          </div>
        </div>

        <div className="field-row">
          <span className="field-label" id="label-edit-major">
            {t('editor.majorLabel', 'Major')}
          </span>
          <div
            ref={bind(getNoteContainerRefRegistrar('editor-major'))}
            className="tags-editor"
            id="editor-major"
            data-type="major"
          />
        </div>

        <div className="field-row">
          <span className="field-label" id="label-edit-topic">
            {t('editor.topicLabel', 'Topic')}
          </span>
          <div
            ref={bind(getNoteContainerRefRegistrar('editor-topic'))}
            className="tags-editor"
            id="editor-topic"
            data-type="topic"
          />
        </div>

        <div
          className="field-row"
          id="overlay-planner-blocks-row"
          style={{
            display: showPlannerBlocks ? 'flex' : 'none',
            alignItems: 'flex-start',
            marginTop: '0.6rem',
          }}
        >
          <span className="field-label" id="label-edit-associated-blocks" style={{ marginTop: '4px' }}>
            {t('editor.associatedBlocksLabel', 'Associated Blocks')}
          </span>
          <div
            id="overlay-planner-blocks"
            className="overlay-planner-blocks"
            style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', flex: 1 }}
          >
            <NoteAssociatedBlocksContent />
          </div>
        </div>

        <div
          className="field-row"
          id="overlay-images-row"
          style={{
            display: showImages ? 'flex' : 'none',
            alignItems: 'flex-start',
            marginTop: '0.6rem',
            paddingTop: '0.6rem',
            borderTop: '1px solid var(--card-border)',
          }}
        >
          <span className="field-label" id="label-edit-images" style={{ marginTop: '4px' }}>
            {t('editor.imagesLabel', 'Images')}
          </span>
          <div
            id="overlay-images-strip"
            className="overlay-images-strip"
            style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', alignItems: 'center', flex: 1 }}
          >
            {imageStrip.items.map((item, idx) => (
              <div key={item.id || item.assetPath || `${item.src}-${idx}`} className="edit-img-thumb-wrap">
                <StripImage
                  item={item}
                  isSmallCopy={imageStrip.items.length > 8}
                  alt={t('editor.imagePreview', 'Image preview')}
                  title={t('editor.locateImageTooltip', 'Scroll to and select image in note')}
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    window.focusNoteImageFromStrip?.(item);
                  }}
                />
                <button
                  type="button"
                  className="edit-img-thumb-del"
                  title={t('editor.removeImageTooltip', 'Remove this image from note')}
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    window.removeNoteImageFromStrip?.(item);
                  }}
                >
                  <CloseIcon size={9} strokeWidth={3} />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* editor-extra hidden from UI but kept for programmatic access */}
        <div className="field-row" style={{ display: 'none' }}>
          <span className="field-label">{t('editor.extra', 'Extra')}</span>
          <div
            ref={bind(getNoteContainerRefRegistrar('editor-extra'))}
            className="tags-editor"
            id="editor-extra"
            data-type="extra"
          />
        </div>
      </div>
    </div>
  );
}
