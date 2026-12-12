import React, { useCallback, useEffect } from 'react';
import { PortalSlot } from '../PortalSlot';
import { useI18n } from '../../bridge/useI18n';

/**
 * React portals for Workspace, Note Action, Decision, Collaborator, Template, Share,
 * History, Workstream Deletion, and Image Lightbox modals.
 */
export function WorkspaceModals(): React.ReactElement {
  const { t } = useI18n();

  useEffect(() => {
    window.bindNoteEditorDomEvents?.();
  }, []);

  const initHiddenDisplay = useCallback((el: HTMLElement | null) => {
    if (el && !el.dataset.reactDisplayInit) {
      el.dataset.reactDisplayInit = '1';
      el.style.display = 'none';
    }
  }, []);

  const initReadOnly = useCallback((el: HTMLTextAreaElement | null) => {
    if (el && !el.dataset.reactReadOnlyInit) {
      el.dataset.reactReadOnlyInit = '1';
      el.readOnly = true;
    }
  }, []);

  const initActiveClass = useCallback((baseClass: string) => {
    return (el: HTMLElement | null) => {
      if (el && !el.dataset.reactClassInit) {
        el.dataset.reactClassInit = '1';
        el.className = `${baseClass} active`;
      }
    };
  }, []);

  const initTextOnce = useCallback((fallbackText: string) => {
    return (el: HTMLElement | null) => {
      if (el && !el.dataset.reactTextInit) {
        el.dataset.reactTextInit = '1';
        el.textContent = fallbackText;
      }
    };
  }, []);

  const optionalText = t('todo.optional', '(optional)');

  return (
    <>
      {/* New Note Modal */}
      <PortalSlot targetId="modal-new-note" clearOnMount>
        <div className="modal" data-react-modal="true">
          <h2 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <svg
              className="app-icon"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="16" y1="13" x2="8" y2="13" />
              <line x1="16" y1="17" x2="8" y2="17" />
            </svg>{' '}
            <span data-i18n="editor.newNoteTitle">{t('editor.newNoteTitle', 'New Note')}</span>
          </h2>
          <div className="form-field">
            <label htmlFor="nn-title">{t('editor.noteTitle', 'Title')}</label>
            <input
              id="nn-title"
              name="nn-title"
              type="text"
              placeholder={t('editor.clickAndTypeTitle', 'Meeting / topic title…')}
              title={t('editor.clickAndTypeTitle', 'Click and type the note title')}
            />
          </div>
          <div className="form-field">
            <label htmlFor="nn-date">{t('editor.noteDate', 'Date')}</label>
            <input
              id="nn-date"
              name="nn-date"
              type="date"
              title={t('editor.clickAndChooseDate', 'Click to choose the note date')}
            />
          </div>
          <div className="form-field">
            <label htmlFor="nn-group">{t('editor.groupTag', 'Group tag')}</label>
            <input
              id="nn-group"
              name="nn-group"
              type="text"
              list="list-groups"
              placeholder={t('editor.clickAndTypeGroup', 'e.g. Calls')}
              title={t('editor.clickAndTypeGroup', 'Click and type a group tag')}
            />
            <datalist id="list-groups" />
            <p className="form-hint">
              {t('editor.firstLevelFolder', 'First-level folder (e.g. Calls, Projects)')}
            </p>
          </div>
          <div className="form-field">
            <label htmlFor="nn-major">{t('editor.majorTopicTag', 'Major Topic tag')}</label>
            <input
              id="nn-major"
              name="nn-major"
              type="text"
              list="list-majors"
              placeholder={t('editor.clickAndTypeMajor', 'e.g. Strategy')}
              title={t('editor.clickAndTypeMajor', 'Click and type a major topic tag')}
            />
            <datalist id="list-majors" />
          </div>
          <div className="form-field">
            <label htmlFor="nn-topic">{t('editor.topicTag', 'Topic tag')}</label>
            <input
              id="nn-topic"
              name="nn-topic"
              type="text"
              list="list-topics"
              placeholder={t('editor.clickAndTypeTopic', 'e.g. Leadership-Meeting')}
              title={t('editor.clickAndTypeTopic', 'Click and type a topic tag')}
            />
            <datalist id="list-topics" />
            <p className="form-hint">{t('editor.secondLevelFolder', 'Second-level folder')}</p>
          </div>
          <div className="form-field">
            <label htmlFor="nn-content">{t('editor.content', 'Content')}</label>
            <span className="md-tab-hint" style={{ marginBottom: '6px', display: 'block' }}>
              **bold** &nbsp;*italic* &nbsp;- bullet &nbsp;# heading
            </span>
            <textarea
              id="nn-content"
              name="nn-content"
              placeholder={t(
                'editor.noteContentPlaceholder',
                '# Summary\n\n**Key decisions:**\n- Decision 1\n- Decision 2\n\n**Action items:**\n- [ ] Task for someone',
              )}
              title={t('editor.clickAndTypeContent', 'Click and type the note content')}
            />
          </div>
          <div className="modal-actions">
            <button
              type="button"
              className="btn"
              onClick={() => window.closeModal?.('modal-new-note')}
              data-i18n="common.cancel"
              data-i18n-title="editor.cancelNoteModalTooltip"
              title={t(
                'editor.cancelNoteModalTooltip',
                'Close this dialog without creating a note',
              )}
            >
              {t('common.cancel', 'Cancel')}
            </button>
            <button
              type="button"
              className="btn btn-save"
              onClick={() => window.createNewNote?.()}
              data-i18n="editor.createNote"
              data-i18n-title="editor.createNoteTooltip"
              title={t('editor.createNoteTooltip', 'Create the note')}
            >
              {t('editor.createNote', 'Create Note')}
            </button>
          </div>
        </div>
      </PortalSlot>

      {/* Label Manager Modal */}
      <PortalSlot targetId="modal-label-manager" clearOnMount>
        <div className="modal label-manager-modal" data-react-modal="true">
          <h2 id="label-manager-title">{t('editor.labelManager', 'Label Manager')}</h2>
          <div id="label-manager-body" />
        </div>
      </PortalSlot>

      {/* New Todo Modal */}
      <PortalSlot targetId="modal-new-todo" clearOnMount>
        <div className="modal" data-react-modal="true">
          <h2 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span
              id="nt-priority-pin"
              style={{
                color: 'var(--color-medium, #f59e0b)',
                display: 'inline-flex',
                alignItems: 'center',
              }}
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="12" y1="17" x2="12" y2="22" />
                <path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a1 1 0 0 0 1-1V3a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v2a1 1 0 0 0 1 1h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z" />
              </svg>
            </span>{' '}
            <span id="nt-dialog-title">{t('todo.newTodo', 'New Todo')}</span>
          </h2>
          <div className="form-field">
            <label htmlFor="nt-title">
              {t('todo.title', 'Title')}{' '}
              <span style={{ color: '#bbb', fontWeight: 'normal' }}>
                {t('todo.usedAsFileName', '(used as file name)')}
              </span>
            </label>
            <input
              id="nt-title"
              name="nt-title"
              type="text"
              placeholder={t('todo.todoTitlePlaceholder', 'Short title…')}
              title={t('todo.clickToTypeTitle', 'Click and type the todo title')}
            />
          </div>
          <div className="form-field">
            <label htmlFor="nt-text">{t('todo.description', 'Description')}</label>
            <input
              id="nt-text"
              name="nt-text"
              type="text"
              placeholder={t('todo.todoDescriptionPlaceholder', 'What needs to be done?')}
              title={t('todo.todoDescriptionPlaceholder', 'Click and type the todo description')}
            />
          </div>
          <div className="form-field">
            <label htmlFor="nt-priority">{t('todo.quadrant', 'Eisenhower Quadrant')}</label>
            <select
              id="nt-priority"
              name="nt-priority"
              defaultValue="Q2"
              title={t('todo.clickToChoosePriority', 'Click to choose Eisenhower Quadrant')}
              onChange={(e) => window.updateNewTodoPinColor?.(e.currentTarget.value)}
            >
              <option value="Q1">{`Q1 - ${t('todo.q1', 'Do First (Urgent & Important)')}`}</option>
              <option value="Q2">{`Q2 - ${t('todo.q2', 'Schedule (Important, Not Urgent)')}`}</option>
              <option value="Q3">{`Q3 - ${t('todo.q3', 'Delegate (Urgent, Not Important)')}`}</option>
              <option value="Q4">{`Q4 - ${t('todo.q4', 'Eliminate (Not Urgent & Not Important)')}`}</option>
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="nt-due-date">
              {t('todo.dueDate', 'Due date')}{' '}
              <span style={{ color: '#bbb', fontWeight: 'normal' }}>{optionalText}</span>
            </label>
            <input
              id="nt-due-date"
              name="nt-due-date"
              type="date"
              title={t('todo.todoDueDatePlaceholder', 'Click to choose a due date')}
            />
          </div>
          <div className="form-field">
            <div className="form-label">
              {t('todo.owner', 'Owner')}{' '}
              <span style={{ color: '#bbb', fontWeight: 'normal' }}>{optionalText}</span>
            </div>
            <div
              id="nt-owner-picker"
              className="tags-editor todo-owner-picker"
              data-type="topic"
              title={t('todo.clickToTypeOwner', 'Select collaborator')}
            />
          </div>
          <div className="form-field">
            <div className="form-label">
              {t('todo.requestedBy', 'Requested by')}{' '}
              <span style={{ color: '#bbb', fontWeight: 'normal' }}>{optionalText}</span>
            </div>
            <div
              id="nt-asked-by-picker"
              className="tags-editor todo-owner-picker"
              data-type="topic"
              title={t('todo.askedByPlaceholder', 'Select collaborator who requested this task')}
            />
          </div>
          <div className="form-field">
            <label htmlFor="nt-context">
              {t('todo.context', 'Context')}{' '}
              <span style={{ color: '#bbb', fontWeight: 'normal' }}>{optionalText}</span>
            </label>
            <input
              id="nt-context"
              name="nt-context"
              type="text"
              placeholder={t('todo.todoContextPlaceholder', 'Additional context…')}
              title={t('todo.clickToTypeContext', 'Click and type extra context')}
            />
          </div>
          <div className="form-field" id="nt-schedule-field">
            <label id="nt-schedule-label" htmlFor="nt-schedule">
              {t('todo.scheduleLabel', 'Planifier la tâche')}
            </label>
            <select
              id="nt-schedule"
              name="nt-schedule"
              defaultValue="next-slot"
              title={t('todo.scheduleWorkSession', "Planifier cette tâche dans l'agenda")}
            >
              <option value="next-slot">
                {t('todo.scheduleNextSlot', 'Prochain créneau disponible (30 min)')}
              </option>
              <option value="open-modal">
                {t('todo.scheduleOpenModal', "Ouvrir l'éditeur de bloc")}
              </option>
              <option value="none">{t('todo.scheduleNone', 'Ne pas planifier')}</option>
            </select>
          </div>
          <div className="modal-actions">
            <button
              type="button"
              className="btn"
              onClick={() => {
                if (
                  window.DailyReviewController &&
                  typeof window.DailyReviewController.cancelRoutedTodoCreation === 'function'
                ) {
                  window.DailyReviewController.cancelRoutedTodoCreation();
                }
                window.closeModal?.('modal-new-todo');
              }}
              data-i18n="common.cancel"
              data-i18n-title="todo.cancelTodoModalTooltip"
              title={t('todo.cancelTodoModalTooltip', 'Close this dialog without creating a todo')}
            >
              {t('common.cancel', 'Cancel')}
            </button>
            <button
              type="button"
              className="btn btn-save"
              onClick={() => window.createNewTodo?.()}
              data-i18n="common.save"
              data-i18n-title="todo.saveTodoModalTooltip"
              title={t('todo.saveTodoModalTooltip', 'Create the todo')}
            >
              {t('common.save', 'Save')}
            </button>
          </div>
        </div>
      </PortalSlot>

      {/* Attach Context Modal (empty imperative modal body) */}
      <PortalSlot targetId="modal-attach-context" clearOnMount>
        <div
          className="modal"
          id="attach-modal-content"
          data-react-modal="true"
          style={{
            width: 'min(580px, 98vw)',
            maxWidth: '98vw',
            maxHeight: '94vh',
            padding: '1.5rem',
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-3)',
          }}
        />
      </PortalSlot>

      {/* Collaborator Details Modal */}
      <PortalSlot targetId="modal-collab-details" clearOnMount>
        <div
          className="modal"
          data-react-modal="true"
          style={{ width: 'min(980px, 98vw)', maxWidth: '98vw', maxHeight: '94vh' }}
        >
          <div id="collab-details-modal-content" />
          <div
            className="modal-actions"
            style={{ marginTop: '1.2rem', display: 'flex', justifyContent: 'flex-end' }}
          >
            <button
              type="button"
              className="btn"
              onClick={() => window.closeModal?.('modal-collab-details')}
              data-i18n="common.close"
              data-i18n-title="team.closeCollabDetailsTooltip"
              title={t('team.closeCollabDetailsTooltip', 'Close collaborator details')}
            >
              {t('common.close', 'Close')}
            </button>
          </div>
        </div>
      </PortalSlot>

      {/* Decision Edit Modal */}
      <PortalSlot targetId="modal-edit-decision" clearOnMount>
        <div
          className="modal"
          data-react-modal="true"
          style={{ width: 'min(640px, 98vw)', maxWidth: '98vw', maxHeight: '94vh' }}
        >
          <h2 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <svg
              className="app-icon"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
              <path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
              <path d="M7 21h10" />
              <path d="M12 3v18" />
              <path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2" />
            </svg>{' '}
            <span id="ed-dialog-title" data-i18n="team.editDecisionModalTitle">
              {t('team.editDecisionModalTitle', 'Modifier la décision')}
            </span>
          </h2>
          <input type="hidden" id="ed-decision-id" name="ed-decision-id" />

          <div className="form-field">
            <label htmlFor="ed-text" data-i18n="decision.titleLabel">
              {t('decision.titleLabel', 'Décision')}
            </label>
            <input
              id="ed-text"
              name="ed-text"
              type="text"
              placeholder={t('decision.titlePlaceholder', 'Description de la décision…')}
              title={t('decision.titleInputTooltip', "Saisir l'intitulé de la décision")}
              data-i18n-placeholder="decision.titlePlaceholder"
              data-i18n-title="decision.titleInputTooltip"
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div className="form-field">
              <label htmlFor="ed-status" data-i18n="decision.statusLabel">
                {t('decision.statusLabel', 'Statut')}
              </label>
              <select
                id="ed-status"
                name="ed-status"
                title={t('decision.statusSelectTooltip', 'Sélectionner le statut de la décision')}
                data-i18n-title="decision.statusSelectTooltip"
              >
                <option value="active" data-i18n="team.statusActive">
                  {t('team.statusActive', 'Active')}
                </option>
                <option value="proposed" data-i18n="team.statusProposed">
                  {t('team.statusProposed', 'Proposée / À prendre')}
                </option>
                <option value="superseded" data-i18n="team.statusSuperseded">
                  {t('team.statusSuperseded', 'Remplacée')}
                </option>
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="ed-authority" data-i18n="decision.authorityLabel">
                {t('decision.authorityLabel', 'Autorité')}
              </label>
              <select
                id="ed-authority"
                name="ed-authority"
                title={t('decision.authoritySelectTooltip', "Sélectionner le niveau d'autorité")}
                data-i18n-title="decision.authoritySelectTooltip"
              >
                <option value="team" data-i18n="team.teamRole">
                  {t('team.teamRole', 'Équipe')}
                </option>
                <option value="manager" data-i18n="team.managerBadge">
                  {t('team.managerBadge', 'Manager / Direction')}
                </option>
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div className="form-field">
              <label htmlFor="ed-impact" data-i18n="decision.impactLabel">
                {t('decision.impactLabel', 'Impact')}
              </label>
              <select
                id="ed-impact"
                name="ed-impact"
                title={t('decision.impactSelectTooltip', "Sélectionner le niveau d'impact")}
                data-i18n-title="decision.impactSelectTooltip"
              >
                <option value="high" data-i18n="team.impactHigh">
                  {t('team.impactHigh', 'Impact Élevé')}
                </option>
                <option value="medium" data-i18n="team.impactMedium">
                  {t('team.impactMedium', 'Impact Moyen')}
                </option>
                <option value="low" data-i18n="team.impactLow">
                  {t('team.impactLow', 'Impact Faible')}
                </option>
              </select>
            </div>
            <div className="form-field">
              <div className="form-label" data-i18n="decision.majorTopicLabel">
                {t('decision.majorTopicLabel', 'Projet / Axe de travail')}
              </div>
              <div
                className="tags-editor"
                id="ed-major-topic"
                data-type="major"
                title={t(
                  'decision.majorTopicTooltip',
                  'Cliquer pour choisir un ou plusieurs projets ou axes de travail',
                )}
                data-i18n-title="decision.majorTopicTooltip"
              />
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="ed-rationale" data-i18n="decision.rationaleLabel">
              {t('decision.rationaleLabel', 'Contexte & Rationale')}
            </label>
            <textarea
              id="ed-rationale"
              name="ed-rationale"
              rows={3}
              style={{
                width: '100%',
                boxSizing: 'border-box',
                padding: '0.5rem',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--card-border)',
                background: 'var(--bg)',
                color: 'var(--text)',
              }}
              placeholder={t(
                'decision.rationalePlaceholder',
                'Notes explicatives, contexte, arbitrage...',
              )}
              title={t(
                'decision.rationaleTooltip',
                'Saisir le contexte ou les justifications de la décision',
              )}
              data-i18n-placeholder="decision.rationalePlaceholder"
              data-i18n-title="decision.rationaleTooltip"
            />
          </div>

          <div className="form-field" id="ed-assoc-notes-field">
            <label
              id="ed-assoc-notes-label"
              htmlFor="ed-linked-notes-search"
              data-i18n="decision.assocNotesLabel"
            >
              {t('decision.assocNotesLabel', 'Notes associées')}
            </label>
            <div
              id="ed-linked-notes-search-wrap"
              style={{ width: '100%', position: 'relative', marginBottom: '0.4rem' }}
            >
              <input
                id="ed-linked-notes-search"
                name="ed-linked-notes-search"
                type="text"
                className="field-input"
                autoComplete="off"
                placeholder={t('decision.assocNotesSearchPlaceholder', 'Associer une note...')}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '0.45rem 0.6rem',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--card-border)',
                  background: 'var(--bg)',
                  color: 'var(--text)',
                  fontSize: '0.85rem',
                }}
                title={t(
                  'decision.assocNotesSearchTooltip',
                  'Rechercher une note pour associer cette décision',
                )}
                data-i18n-placeholder="decision.assocNotesSearchPlaceholder"
                data-i18n-title="decision.assocNotesSearchTooltip"
              />
              <div
                id="ed-linked-notes-list"
                ref={initHiddenDisplay}
                className="planner-dropdown-list"
                style={{
                  position: 'absolute',
                  top: '100%',
                  left: 0,
                  right: 0,
                  maxHeight: '180px',
                  overflowY: 'auto',
                  background: 'var(--card-bg-alt)',
                  border: '1px solid var(--card-border)',
                  borderRadius: '6px',
                  zIndex: 10000,
                  boxShadow: 'var(--shadow-lg)',
                }}
              />
            </div>
            <div
              id="ed-assoc-notes-container"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
                maxHeight: '150px',
                overflowY: 'auto',
              }}
            />
          </div>

          <div
            className="modal-actions"
            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
          >
            <button
              type="button"
              className="btn btn-danger"
              id="ed-delete-btn"
              onClick={() => window.deleteDecisionFromModal?.()}
              title={t('decision.deleteTooltip', 'Supprimer cette décision')}
              data-i18n="common.delete"
              data-i18n-title="decision.deleteTooltip"
            >
              {t('common.delete', 'Supprimer')}
            </button>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                type="button"
                className="btn"
                onClick={() => window.closeModal?.('modal-edit-decision')}
                title={t('decision.cancelTooltip', 'Fermer sans enregistrer la décision')}
                data-i18n="common.cancel"
                data-i18n-title="decision.cancelTooltip"
              >
                {t('common.cancel', 'Annuler')}
              </button>
              <button
                type="button"
                className="btn btn-save btn-primary"
                onClick={() => window.saveDecisionFromModal?.()}
                title={t('decision.saveTooltip', 'Enregistrer la décision')}
                data-i18n="common.save"
                data-i18n-title="decision.saveTooltip"
              >
                {t('common.save', 'Enregistrer')}
              </button>
            </div>
          </div>
        </div>
      </PortalSlot>

      {/* Export Decisions Modal */}
      <PortalSlot targetId="modal-export-decisions" clearOnMount>
        <div
          className="modal"
          data-react-modal="true"
          style={{
            width: 'min(520px, 98vw)',
            maxWidth: '98vw',
            maxHeight: '94vh',
            padding: '1.5rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem',
          }}
        >
          <h2 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <svg
              className="app-icon"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>{' '}
            <span id="export-dialog-title" data-i18n="export.decisionsTitle">
              {t('export.decisionsTitle', 'Exporter le Registre des Décisions')}
            </span>
          </h2>
          <p
            style={{ fontSize: '0.88rem', color: 'var(--text-muted)', margin: 0 }}
            data-i18n="export.decisionsDesc"
          >
            {t(
              'export.decisionsDesc',
              "Choisissez le format d'exportation pour enregistrer l'ensemble des décisions répertoriées.",
            )}
          </p>

          <div
            style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', margin: '0.5rem 0' }}
          >
            <label
              className="decision-export-card"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.8rem',
                padding: '0.75rem 1rem',
                border: '1px solid var(--card-border)',
                borderRadius: '8px',
                cursor: 'pointer',
                background: 'var(--card-bg)',
                transition: 'all 0.15s ease',
              }}
              title={t('export.markdownTitle', 'Markdown (.md)')}
            >
              <input
                id="export-format-md"
                name="export-format"
                type="radio"
                value="md"
                defaultChecked
                style={{ accentColor: 'var(--accent)' }}
                title={t('export.markdownTitle', 'Markdown (.md)')}
              />
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                <strong
                  style={{
                    fontSize: '0.92rem',
                    color: 'var(--text)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <svg
                    className="app-icon"
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="16" y1="13" x2="8" y2="13" />
                    <line x1="16" y1="17" x2="8" y2="17" />
                  </svg>{' '}
                  <span data-i18n="export.markdownTitle">
                    {t('export.markdownTitle', 'Markdown (.md)')}
                  </span>
                </strong>
                <span
                  style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}
                  data-i18n="export.markdownDesc"
                >
                  {t(
                    'export.markdownDesc',
                    'Format structuré textuel idéal pour la documentation et GitHub',
                  )}
                </span>
              </div>
            </label>

            <label
              className="decision-export-card"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.8rem',
                padding: '0.75rem 1rem',
                border: '1px solid var(--card-border)',
                borderRadius: '8px',
                cursor: 'pointer',
                background: 'var(--card-bg)',
                transition: 'all 0.15s ease',
              }}
              title={t('export.jsonTitle', 'JSON (.json)')}
            >
              <input
                id="export-format-json"
                name="export-format"
                type="radio"
                value="json"
                style={{ accentColor: 'var(--accent)' }}
                title={t('export.jsonTitle', 'JSON (.json)')}
              />
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                <strong
                  style={{
                    fontSize: '0.92rem',
                    color: 'var(--text)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <svg
                    className="app-icon"
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <polyline points="16 18 22 12 16 6" />
                    <polyline points="8 6 2 12 8 18" />
                  </svg>{' '}
                  <span data-i18n="export.jsonTitle">{t('export.jsonTitle', 'JSON (.json)')}</span>
                </strong>
                <span
                  style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}
                  data-i18n="export.jsonDesc"
                >
                  {t(
                    'export.jsonDesc',
                    'Données brutes structurées avec métadonnées complètes',
                  )}
                </span>
              </div>
            </label>

            <label
              className="decision-export-card"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.8rem',
                padding: '0.75rem 1rem',
                border: '1px solid var(--card-border)',
                borderRadius: '8px',
                cursor: 'pointer',
                background: 'var(--card-bg)',
                transition: 'all 0.15s ease',
              }}
              title={t('export.csvTitle', 'CSV (.csv)')}
            >
              <input
                id="export-format-csv"
                name="export-format"
                type="radio"
                value="csv"
                style={{ accentColor: 'var(--accent)' }}
                title={t('export.csvTitle', 'CSV (.csv)')}
              />
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                <strong
                  style={{
                    fontSize: '0.92rem',
                    color: 'var(--text)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <svg
                    className="app-icon"
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <line x1="18" y1="20" x2="18" y2="10" />
                    <line x1="12" y1="20" x2="12" y2="4" />
                    <line x1="6" y1="20" x2="6" y2="14" />
                  </svg>{' '}
                  <span data-i18n="export.csvTitle">{t('export.csvTitle', 'CSV (.csv)')}</span>
                </strong>
                <span
                  style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}
                  data-i18n="export.csvDesc"
                >
                  {t(
                    'export.csvDesc',
                    'Tableau de données compatible avec Excel et Google Sheets',
                  )}
                </span>
              </div>
            </label>
          </div>

          <div
            className="modal-actions"
            style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}
          >
            <button
              type="button"
              className="btn"
              onClick={() => window.closeModal?.('modal-export-decisions')}
              title={t('export.cancelTooltip', "Annuler l'exportation")}
              data-i18n="common.cancel"
              data-i18n-title="export.cancelTooltip"
            >
              {t('common.cancel', 'Annuler')}
            </button>
            <button
              type="button"
              className="btn btn-save btn-primary"
              onClick={() => window.confirmExportDecisions?.()}
              title={t('export.confirmTooltip', "Télécharger le fichier d'export")}
              data-i18n="team.exportBtn"
              data-i18n-title="export.confirmTooltip"
            >
              {t('team.exportBtn', 'Exporter')}
            </button>
          </div>
        </div>
      </PortalSlot>

      {/* Note Template Picker Modal */}
      <PortalSlot targetId="modal-template-picker" clearOnMount>
        <div
          className="modal"
          data-react-modal="true"
          style={{ maxWidth: '720px', width: '92%', maxHeight: '85vh', display: 'flex', flexDirection: 'column' }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderBottom: '1px solid var(--card-border)',
              paddingBottom: '10px',
              marginBottom: '12px',
            }}
          >
            <h2 style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
              <svg
                className="app-icon"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="16" y1="13" x2="8" y2="13" />
                <line x1="16" y1="17" x2="8" y2="17" />
              </svg>{' '}
              <span data-i18n="templates.pickerTitle">
                {t('templates.pickerTitle', 'Choose Note Template')}
              </span>
            </h2>
            <button
              type="button"
              className="btn btn-secondary modal-close-icon-btn"
              onClick={() => window.closeModal?.('modal-template-picker')}
              title={t('common.close', 'Close dialog')}
              data-i18n-title="common.close"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '10px',
              marginBottom: '12px',
            }}
          >
            <p
              style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: 0 }}
              data-i18n="templates.pickerSubtitle"
            >
              {t(
                'templates.pickerSubtitle',
                'Start your note with a structured framework tailored to your meeting or project ritual.',
              )}
            </p>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <label
                htmlFor="template-picker-lang-select"
                style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-muted)' }}
                data-i18n="templates.languageLabel"
              >
                {t('templates.languageLabel', 'Language:')}
              </label>
              <select
                id="template-picker-lang-select"
                name="template-picker-lang-select"
                className="prefs-input"
                style={{ padding: '4px 8px', fontSize: '0.82rem', minWidth: '110px' }}
                onChange={(e) => window.onTemplatePickerLanguageChange?.(e.currentTarget.value)}
                title={t('templates.languageSelectTooltip', 'Choose the language for templates')}
                data-i18n-title="templates.languageSelectTooltip"
              >
                <option value="en">English</option>
                <option value="de">Deutsch</option>
                <option value="fr">Français</option>
                <option value="cs">Čeština</option>
                <option value="es">Español</option>
                <option value="hu">Magyar</option>
                <option value="it">Italiano</option>
                <option value="nl">Nederlands</option>
                <option value="pl">Polski</option>
                <option value="pt">Português</option>
                <option value="ro">Română</option>
                <option value="ru">Русский</option>
                <option value="sv">Svenska</option>
                <option value="tr">Türkçe</option>
                <option value="uk">Українська</option>
              </select>
            </div>
          </div>

          <div
            id="template-picker-grid"
            style={{
              flex: 1,
              overflowY: 'auto',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
              gap: '12px',
              marginBottom: '14px',
              paddingRight: '2px',
            }}
          />

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderTop: '1px solid var(--card-border)',
              paddingTop: '10px',
              flexWrap: 'wrap',
              gap: '8px',
            }}
          >
            <label
              id="template-picker-merge-container"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '0.82rem',
                cursor: 'pointer',
                color: 'var(--text)',
              }}
              title={t(
                'templates.mergeWithExistingTooltip',
                'Merge template sections into existing note content instead of overwriting',
              )}
              data-i18n-title="templates.mergeWithExistingTooltip"
            >
              <input
                id="template-picker-merge-checkbox"
                name="template-picker-merge-checkbox"
                type="checkbox"
                defaultChecked
                title={t(
                  'templates.mergeWithExistingTooltip',
                  'Merge template sections into existing note content instead of overwriting',
                )}
              />
              <span data-i18n="templates.mergeWithExisting">
                {t('templates.mergeWithExisting', 'Merge with existing note content')}
              </span>
            </label>
            <div className="modal-actions" style={{ margin: 0 }}>
              <button
                type="button"
                className="btn"
                onClick={() => window.closeModal?.('modal-template-picker')}
                title={t('common.cancel', 'Cancel and close dialog')}
                data-i18n-title="common.cancel"
                data-i18n="common.cancel"
              >
                {t('common.cancel', 'Cancel')}
              </button>
            </div>
          </div>
        </div>
      </PortalSlot>

      {/* Note Share / Export Modal */}
      <PortalSlot targetId="modal-note-share" clearOnMount>
        <div
          className="modal"
          data-react-modal="true"
          style={{
            maxWidth: '650px',
            width: '90%',
            maxHeight: '85vh',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderBottom: '1px solid var(--card-border)',
              paddingBottom: '10px',
              marginBottom: '12px',
            }}
          >
            <h2 style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
              <svg
                className="app-icon"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="18" cy="5" r="3" />
                <circle cx="6" cy="12" r="3" />
                <circle cx="18" cy="19" r="3" />
                <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
              </svg>{' '}
              <span data-i18n="share.modalTitle">
                {t('share.modalTitle', 'Share & Export Note')}
              </span>
            </h2>
            <button
              type="button"
              className="btn btn-secondary modal-close-icon-btn"
              onClick={() => window.closeModal?.('modal-note-share')}
              title={t('common.close', 'Close dialog')}
              data-i18n-title="common.close"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
          <div className="prefs-tabs" style={{ marginBottom: '12px' }}>
            <button
              type="button"
              ref={initActiveClass('prefs-tab-btn')}
              className="prefs-tab-btn"
              id="share-tab-slack-btn"
              onClick={() => window.switchShareTab?.('slack')}
              title={t('share.slackTabTooltip', 'Format for Slack and Microsoft Teams')}
              data-i18n="share.slackTab"
              data-i18n-title="share.slackTabTooltip"
            >
              {t('share.slackTab', 'Slack & Teams')}
            </button>
            <button
              type="button"
              className="prefs-tab-btn"
              id="share-tab-email-btn"
              onClick={() => window.switchShareTab?.('email')}
              title={t('share.emailTabTooltip', 'Format for Email')}
              data-i18n="share.emailTab"
              data-i18n-title="share.emailTabTooltip"
            >
              {t('share.emailTab', 'Email (Rich Text)')}
            </button>
            <button
              type="button"
              className="prefs-tab-btn"
              id="share-tab-md-btn"
              onClick={() => window.switchShareTab?.('markdown')}
              title={t('share.markdownTabTooltip', 'Format for clean Markdown')}
              data-i18n="share.markdownTab"
              data-i18n-title="share.markdownTabTooltip"
            >
              {t('share.markdownTab', 'Clean Markdown')}
            </button>
          </div>
          <div style={{ flex: 1, overflowY: 'auto', marginBottom: '14px' }}>
            <textarea
              id="share-export-text"
              name="share-export-text"
              ref={initReadOnly}
              title={t('share.modalTitle', 'Formatted note export text')}
              style={{
                width: '100%',
                height: '220px',
                fontFamily: 'var(--font-mono, monospace)',
                fontSize: '0.82rem',
                padding: '10px',
                borderRadius: '6px',
                border: '1px solid var(--card-border)',
                background: 'var(--card-bg-alt)',
                color: 'var(--text)',
                resize: 'none',
                boxSizing: 'border-box',
              }}
            />
            <div
              id="share-export-email-preview"
              ref={initHiddenDisplay}
              style={{
                width: '100%',
                height: '220px',
                overflowY: 'auto',
                padding: '12px',
                borderRadius: '6px',
                border: '1px solid var(--card-border)',
                background: 'var(--card-bg)',
                color: 'var(--text)',
                boxSizing: 'border-box',
              }}
            />
          </div>
          <div
            className="modal-actions"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '8px',
            }}
          >
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => window.NoteFileExportEngine?.downloadMarkdown?.(window.currentNote)}
                title={t('share.downloadMdTooltip', 'Download standalone .md file')}
                data-i18n-title="share.downloadMdTooltip"
                data-i18n="share.downloadMd"
              >
                {t('share.downloadMd', 'Download .md')}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => window.NoteFileExportEngine?.printToPdf?.()}
                title={t('share.printPdfTooltip', 'Print or save as PDF')}
                data-i18n-title="share.printPdfTooltip"
                data-i18n="share.printPdf"
              >
                {t('share.printPdf', 'Print / PDF')}
              </button>
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginLeft: 'auto' }}>
              <span
                id="share-copied-hint"
                ref={initHiddenDisplay}
                style={{ fontSize: '0.8rem', color: 'var(--accent)' }}
                data-i18n="share.copiedSuccess"
              >
                {t('share.copiedSuccess', 'Copied to clipboard!')}
              </span>
              <button
                type="button"
                className="btn"
                onClick={() => window.closeModal?.('modal-note-share')}
                title={t('common.close', 'Close dialog')}
                data-i18n-title="common.close"
                data-i18n="common.close"
              >
                {t('common.close', 'Close')}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => window.copyFormattedShareText?.()}
                title={t('share.copyTooltip', 'Copy formatted output to clipboard')}
                data-i18n-title="share.copyTooltip"
                data-i18n="share.copyBtn"
              >
                {t('share.copyBtn', 'Copy to Clipboard')}
              </button>
            </div>
          </div>
        </div>
      </PortalSlot>

      {/* Note Version History Modal */}
      <PortalSlot targetId="modal-note-history" clearOnMount>
        <div
          className="modal"
          data-react-modal="true"
          style={{
            maxWidth: '700px',
            width: '90%',
            maxHeight: '85vh',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderBottom: '1px solid var(--card-border)',
              paddingBottom: '10px',
              marginBottom: '12px',
            }}
          >
            <h2 style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
              <svg
                className="app-icon"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 14 14" />
                <path d="M4 12a8 8 0 0 1 8-8" />
              </svg>{' '}
              <span data-i18n="history.modalTitle">
                {t('history.modalTitle', 'Revision History')}
              </span>
            </h2>
            <button
              type="button"
              className="btn btn-secondary modal-close-icon-btn"
              onClick={() => window.closeModal?.('modal-note-history')}
              title={t('common.close', 'Close dialog')}
              data-i18n-title="common.close"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
          <div
            id="note-history-empty-hint"
            ref={initHiddenDisplay}
            style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}
            data-i18n="history.empty"
          >
            {t('history.empty', 'No prior snapshots recorded for this note yet.')}
          </div>
          <div
            id="note-history-list"
            style={{
              flex: 1,
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
              marginBottom: '12px',
              minHeight: '140px',
            }}
          />
          <div
            className="modal-actions"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderTop: '1px solid var(--card-border)',
              paddingTop: '10px',
            }}
          >
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => window.createManualSnapshotFromUI?.()}
              title={t('history.saveSnapshotTooltip', 'Save snapshot of current note state now')}
              data-i18n-title="history.saveSnapshotTooltip"
              data-i18n="history.saveSnapshotNow"
            >
              {t('history.saveSnapshotNow', '+ Save Current Snapshot')}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => window.closeModal?.('modal-note-history')}
              title={t('common.close', 'Close dialog')}
              data-i18n-title="common.close"
              data-i18n="common.close"
            >
              {t('common.close', 'Close')}
            </button>
          </div>
        </div>
      </PortalSlot>

      {/* Delete Workstream Confirmation Modal */}
      <PortalSlot targetId="modal-delete-workstream" clearOnMount>
        <div className="modal" data-react-modal="true" style={{ maxWidth: '480px', width: '90%' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '12px',
            }}
          >
            <h2
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                margin: 0,
                color: 'var(--color-high, #ef4444)',
              }}
            >
              <svg
                className="app-icon"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                <path d="M10 11v6" />
                <path d="M14 11v6" />
                <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
              </svg>
              <span data-i18n="workstream.deleteModalTitle">
                {t('workstream.deleteModalTitle', 'Delete Workstream')}
              </span>
            </h2>
            <button
              type="button"
              className="btn btn-secondary modal-close-icon-btn"
              onClick={() => window.closeModal?.('modal-delete-workstream')}
              title={t('common.close', 'Close dialog')}
              data-i18n-title="common.close"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
          <p
            id="delete-ws-confirm-msg"
            ref={initTextOnce('Are you sure you want to delete this workstream?')}
            style={{
              margin: '0.8rem 0 0.5rem 0',
              fontSize: '0.92rem',
              color: 'var(--text)',
              lineHeight: 1.5,
            }}
          />
          <p
            className="form-hint"
            style={{
              margin: '0 0 1.2rem 0',
              color: 'var(--text-muted)',
              fontSize: '0.82rem',
              lineHeight: 1.4,
            }}
            data-i18n="workstream.deleteModalWarning"
          >
            {t(
              'workstream.deleteModalWarning',
              'This will permanently delete the workstream memory dossier and remove it from your workspace. Associated notes and decisions will remain in their respective sections.',
            )}
          </p>
          <div
            className="modal-actions"
            style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}
          >
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => window.closeModal?.('modal-delete-workstream')}
              data-i18n="common.cancel"
              title={t('common.cancelTooltip', 'Cancel deletion')}
              data-i18n-title="common.cancelTooltip"
            >
              {t('common.cancel', 'Cancel')}
            </button>
            <button
              type="button"
              className="btn btn-danger"
              id="btn-confirm-delete-ws"
              data-i18n="common.delete"
              title={t(
                'workstream.deleteConfirmBtnTooltip',
                'Confirm permanent deletion of this workstream',
              )}
              data-i18n-title="workstream.deleteConfirmBtnTooltip"
            >
              {t('common.delete', 'Delete')}
            </button>
          </div>
        </div>
      </PortalSlot>

      {/* Note Image Lightbox Modal */}
      <PortalSlot targetId="note-image-lightbox" clearOnMount>
        <div
          className="note-image-lightbox-container"
          data-react-modal="true"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="note-image-lightbox-close"
            onClick={() => window.closeNoteImageLightbox?.()}
            title={t('common.close', 'Close (ESC)')}
            data-i18n-title="common.close"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
          <img
            id="note-image-lightbox-img"
            className="note-image-lightbox-img"
            alt="Full preview"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      </PortalSlot>
    </>
  );
}
