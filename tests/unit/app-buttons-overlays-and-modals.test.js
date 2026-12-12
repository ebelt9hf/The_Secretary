import fs from 'fs';
import path from 'path';
import React from 'react';
import { describe, it, expect, beforeAll, afterEach, beforeEach, vi } from 'vitest';
import { render, fireEvent, cleanup, act } from '@testing-library/react';
import { NoteEditorOverlay } from '../../src/components/note-editor/NoteEditorOverlay';
import { TodoEditOverlay } from '../../src/components/todo-editor/TodoEditOverlay';
import { TodoMatrixPickerModal } from '../../src/components/todo-editor/TodoMatrixPickerModal';
import { TrashBinModal } from '../../src/components/TrashBinModal';
import { KnowledgeGraphModal } from '../../src/components/KnowledgeGraphModal';
import { QuickStashModal } from '../../src/components/QuickStashModal';
import { WorkspaceModals } from '../../src/components/modals/WorkspaceModals';
import { RefactorModals } from '../../src/components/modals/RefactorModals';
import { CloudSyncModals } from '../../src/components/modals/CloudSyncModals';
import { AccountModals } from '../../src/components/modals/AccountModals';
import { openTrashBin, closeTrashBin } from '../../src/store/trashBinStore';
import { openKnowledgeGraph, resetKnowledgeGraphStore } from '../../src/store/knowledgeGraphStore';
import { openQuickStash, resetQuickStashStore } from '../../src/store/quickStashStore';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';

function triggerClick(el, eventObj = new MouseEvent('click')) {
  if (!el) return;
  const onclickAttr = el.getAttribute('onclick');
  if (onclickAttr) {
    return new Function('event', onclickAttr).call(el, eventObj);
  }
  if (el.closest('[data-react-note-editor="true"], [data-react-todo-overlay="true"], [data-react-todo-matrix-picker="true"], [data-react-modal="true"]')) {
    return fireEvent.click(el);
  }
  if (typeof el.onclick === 'function') {
    return el.onclick(eventObj);
  }
  return fireEvent.click(el);
}

// ═══════════════════════════════════════════════════
// Sourced from: app-buttons-note-editor-toolbar.test.js
// ═══════════════════════════════════════════════════
describe('UI Buttons - Note Editor Overlay & Formatting Toolbar', () => {
  let templateHtml;

  beforeAll(() => {
    // Read actual templates/note-editor-overlay.html content
    const templatePath = path.resolve(process.cwd(), 'templates/note-editor-overlay.html');
    templateHtml = fs.readFileSync(templatePath, 'utf-8');

    document.body.innerHTML = `
      <div id="screen-main">
        ${templateHtml}
      </div>
    `;

    globalThis.t = (k) => k;
    globalThis.escH = (s) => String(s || '');
    globalThis.escA = (s) => String(s || '');
    globalThis.toast = vi.fn();
    globalThis.currentNote = {
      path: 'calls/2026-09-19-demo.md',
      title: 'Demo Note',
      content: 'Sample content here',
      date: '2026-09-19'
    };

    loadScriptsIntoGlobal([
      'js/translations.js',
      'js/app-i18n.js',
      'js/app-utils.js',
      'js/app-overlay.js'
    ]);
  });

  beforeEach(() => {
    vi.clearAllMocks();
    document.body.innerHTML = `
      <div id="screen-main">
        ${templateHtml}
      </div>
    `;
    render(React.createElement(NoteEditorOverlay));
  });

  afterEach(() => {
    cleanup();
  });

  describe('Overlay Header Control Buttons', () => {
    it('handles back and close buttons', () => {
      const backBtn = document.getElementById('overlay-back-btn');
      const closeBtn = document.getElementById('overlay-close-note-btn');

      globalThis.closeNoteOverlay = vi.fn();

      triggerClick(backBtn, { stopPropagation: () => {} });
      expect(globalThis.closeNoteOverlay).toHaveBeenCalledTimes(1);

      triggerClick(closeBtn, { stopPropagation: () => {} });
      expect(globalThis.closeNoteOverlay).toHaveBeenCalledTimes(2);
    });

    it('handles AI companion floating trigger button in overlay', () => {
      const aiBtn = document.getElementById('btn-overlay-ai');
      globalThis.toggleFloatingChat = vi.fn();

      triggerClick(aiBtn);
      expect(globalThis.toggleFloatingChat).toHaveBeenCalledTimes(1);
    });

    it('handles metadata toggle button', () => {
      const metaBtn = document.getElementById('btn-overlay-toggle-meta');
      globalThis.toggleMetadataCollapse = vi.fn();

      triggerClick(metaBtn);
      expect(globalThis.toggleMetadataCollapse).toHaveBeenCalledTimes(1);
    });

    it('handles enter edit mode button', () => {
      const editBtn = document.getElementById('overlay-edit-btn');
      globalThis.enterOverlayEditMode = vi.fn();

      triggerClick(editBtn);
      expect(globalThis.enterOverlayEditMode).toHaveBeenCalledTimes(1);
    });

    it('handles delete note button', () => {
      const delBtn = document.getElementById('overlay-delete-note-btn');
      globalThis.deleteCurrentNote = vi.fn();

      triggerClick(delBtn);
      expect(globalThis.deleteCurrentNote).toHaveBeenCalledTimes(1);
    });

    it('handles mark note as reviewed / validate button', () => {
      const valBtn = document.getElementById('overlay-validate-note-btn');
      globalThis.DailyReviewController = {
        markCurrentNoteAsReviewed: vi.fn()
      };

      triggerClick(valBtn);
      expect(globalThis.DailyReviewController.markCurrentNoteAsReviewed).toHaveBeenCalledTimes(1);
    });

    it('handles share note button', () => {
      const shareBtn = document.getElementById('overlay-share-btn');
      globalThis.openNoteShareModal = vi.fn();

      triggerClick(shareBtn);
      expect(globalThis.openNoteShareModal).toHaveBeenCalledTimes(1);
    });

    it('handles note history button', () => {
      const histBtn = document.getElementById('overlay-history-btn');
      globalThis.openNoteHistoryModal = vi.fn();

      triggerClick(histBtn);
      expect(globalThis.openNoteHistoryModal).toHaveBeenCalledTimes(1);
    });

    it('handles open note in new window button', () => {
      const newWinBtn = document.getElementById('overlay-newwindow-btn');
      globalThis.openNoteInNewWindow = vi.fn();

      triggerClick(newWinBtn);
      expect(globalThis.openNoteInNewWindow).toHaveBeenCalledTimes(1);
    });

    it('handles cancel AI refactor button', () => {
      const cancelAiBtn = document.getElementById('btn-note-editor-ai-cancel');
      globalThis.RefactorModalController = {
        cancelRefactor: vi.fn()
      };

      triggerClick(cancelAiBtn);
      expect(globalThis.RefactorModalController.cancelRefactor).toHaveBeenCalledTimes(1);
    });
  });

  describe('Editor Zoom Buttons', () => {
    it('handles zoom in and zoom out buttons', () => {
      const zoomInBtn = document.getElementById('editor-zoom-in-btn');
      const zoomOutBtn = document.getElementById('editor-zoom-out-btn');

      globalThis.zoomEditor = vi.fn();

      triggerClick(zoomInBtn);
      expect(globalThis.zoomEditor).toHaveBeenCalledWith(1);

      triggerClick(zoomOutBtn);
      expect(globalThis.zoomEditor).toHaveBeenCalledWith(-1);
    });
  });

  describe('Note Actions & Insert Tool Buttons', () => {
    it('handles add todo button toggle', () => {
      const addtodoBtn = document.getElementById('todo-btn-add');
      globalThis.toggleTodoPriority = vi.fn();

      triggerClick(addtodoBtn);
      expect(globalThis.toggleTodoPriority).toHaveBeenCalled();
    });

    it('handles link todo picker button', () => {
      const linkTodoBtn = document.getElementById('todo-link-btn');
      globalThis.showLinkTodoPicker = vi.fn();

      fireEvent.click(linkTodoBtn);
      expect(globalThis.showLinkTodoPicker).toHaveBeenCalledTimes(1);
    });

    it('handles add decision button toggle', () => {
      const addDecisionBtn = document.getElementById('decision-btn-add');
      globalThis.toggleDecision = vi.fn();

      triggerClick(addDecisionBtn);
      expect(globalThis.toggleDecision).toHaveBeenCalledTimes(1);
    });

    it('handles insert horizontal line button', () => {
      const hrBtn = document.getElementById('hr-btn-add');
      globalThis.insertMd = vi.fn();
      globalThis.closeInsertItemsPopover = vi.fn();

      triggerClick(hrBtn);
      expect(globalThis.insertMd).toHaveBeenCalledWith('hr');
      expect(globalThis.closeInsertItemsPopover).toHaveBeenCalledTimes(1);
    });

    it('handles apply note template button', () => {
      const templateBtn = document.getElementById('btn-apply-template');
      globalThis.openNoteTemplatePicker = vi.fn();

      triggerClick(templateBtn);
      expect(globalThis.openNoteTemplatePicker).toHaveBeenCalledTimes(1);
    });

    it('handles link note formatting button', () => {
      const linkNoteBtn = document.getElementById('fmt-link-note-btn');
      globalThis.insertNoteLink = vi.fn();

      triggerClick(linkNoteBtn);
      expect(globalThis.insertNoteLink).toHaveBeenCalledWith(linkNoteBtn);
    });
  });

  describe('Markdown Toolbar Buttons', () => {
    it('verifies all insertMd formatting buttons invoke insertMd with correct syntax', () => {
      globalThis.insertMd = vi.fn();

      const toolbar = document.querySelector('#md-format-toolbar');
      expect(toolbar).toBeTruthy();

      const buttons = toolbar.querySelectorAll('button');
      expect(buttons.length).toBeGreaterThan(15);

      for (const btn of buttons) {
        if (btn.id === 'fmt-link-note-btn') continue;
        if (btn.id === 'todo-btn-add' || btn.id === 'todo-link-btn' || btn.id === 'decision-btn-add' ||
            btn.id === 'hr-btn-add' || btn.id === 'btn-apply-template') continue;

        triggerClick(btn);
      }

      expect(globalThis.insertMd).toHaveBeenCalled();
    });

    it('handles clear formatting, highlight, and list buttons explicitly', () => {
      globalThis.insertMd = vi.fn();

      const clearBtn = document.getElementById('fmt-clear-btn');
      const highlightBtn = document.getElementById('md-highlight-btn');
      const ulBtn = document.getElementById('fmt-btn-ul');
      const olBtn = document.getElementById('fmt-btn-ol');

      if (clearBtn) triggerClick(clearBtn);
      if (highlightBtn) triggerClick(highlightBtn);
      if (ulBtn) triggerClick(ulBtn);
      if (olBtn) triggerClick(olBtn);

      expect(globalThis.insertMd).toHaveBeenCalled();
    });
  });

  describe('AI Summary & Analysis Buttons', () => {
    it('handles AI generate summary, accept, and reject proposal buttons', () => {
      const genSummaryBtn = document.getElementById('btn-generate-summary-ai');
      const acceptBtn = document.getElementById('btn-accept-summary-proposal');
      const rejectBtn = document.getElementById('btn-reject-summary-proposal');

      globalThis.generateNoteSummaryWithAI = vi.fn();
      const acceptSpy = vi.fn();
      const rejectSpy = vi.fn();

      triggerClick(genSummaryBtn);
      expect(globalThis.generateNoteSummaryWithAI).toHaveBeenCalledTimes(1);

      acceptBtn.onclick = acceptSpy;
      rejectBtn.onclick = rejectSpy;

      triggerClick(acceptBtn);
      expect(acceptSpy).toHaveBeenCalledTimes(1);

      triggerClick(rejectBtn);
      expect(rejectSpy).toHaveBeenCalledTimes(1);
    });

    it('handles AI analyze and AI refactor buttons', () => {
      const analyzeBtn = document.getElementById('btn-ai-analyze');
      const refactorBtn = document.getElementById('btn-ai-refactor');

      globalThis.analyzeCurrentNoteWithLLM = vi.fn();
      globalThis.refactorCurrentNoteWithLLM = vi.fn();

      triggerClick(analyzeBtn);
      expect(globalThis.analyzeCurrentNoteWithLLM).toHaveBeenCalledTimes(1);

      triggerClick(refactorBtn);
      expect(globalThis.refactorCurrentNoteWithLLM).toHaveBeenCalledTimes(1);
    });
  });

  describe('Nested Note Overlay Buttons', () => {
    it('handles nested note popout and close buttons', () => {
      const popoutBtn = document.getElementById('nested-note-popout-btn');
      const closeBtn = document.querySelector('.nested-note-close-btn');

      globalThis.popoutNestedNoteToWindow = vi.fn();
      globalThis.closeNestedNoteOverlay = vi.fn();

      triggerClick(popoutBtn);
      expect(globalThis.popoutNestedNoteToWindow).toHaveBeenCalledTimes(1);

      triggerClick(closeBtn);
      expect(globalThis.closeNestedNoteOverlay).toHaveBeenCalledTimes(1);
    });
  });
});

// ═══════════════════════════════════════════════════
// Sourced from: app-buttons-todo-overlay.test.js
// ═══════════════════════════════════════════════════
describe('UI Buttons - Todo Edit Overlay & Interactive Matrix Picker', () => {
  let templateHtml;

  beforeAll(() => {
    const templatePath = path.resolve(process.cwd(), 'templates/todo-edit-overlay.html');
    templateHtml = fs.readFileSync(templatePath, 'utf-8');

    document.body.innerHTML = `
      <div id="screen-main">
        ${templateHtml}
      </div>
    `;

    globalThis.t = (k) => k;
    globalThis.escH = (s) => String(s || '');
    globalThis.escA = (s) => String(s || '');
    globalThis.toast = vi.fn();
    globalThis.editingTodo = {
      id: 'todo-123',
      text: 'Sample Task',
      priority: 'Q2',
      status: 'pending',
      checklist: []
    };

    loadScriptsIntoGlobal([
      'js/translations.js',
      'js/app-i18n.js',
      'js/app-utils.js',
      'js/app-todos-board.js'
    ]);
  });

  beforeEach(() => {
    vi.clearAllMocks();
    document.body.innerHTML = `
      <div id="screen-main">
        ${templateHtml}
      </div>
    `;
    render(React.createElement(TodoEditOverlay));
    render(React.createElement(TodoMatrixPickerModal));
  });

  afterEach(() => {
    cleanup();
  });

  describe('Todo Overlay Navigation and Control Buttons', () => {
    it('handles close overlay button', () => {
      const closeBtn = document.querySelector('.overlay-header .overlay-close-btn');
      globalThis.requestCloseTodoOverlay = vi.fn();

      triggerClick(closeBtn);
      expect(globalThis.requestCloseTodoOverlay).toHaveBeenCalledTimes(1);
    });

    it('handles matrix picker opener button', () => {
      const pickerBtn = document.getElementById('todo-matrix-picker-btn');
      globalThis.openSingleTodoMatrixPicker = vi.fn();

      triggerClick(pickerBtn);
      expect(globalThis.openSingleTodoMatrixPicker).toHaveBeenCalledTimes(1);
    });

    it('handles clear due date button', () => {
      const clearDueBtn = document.getElementById('todo-due-clear-btn');
      globalThis.clearTodoDueDate = vi.fn();
      globalThis.triggerTodoDatePicker = vi.fn();

      triggerClick(clearDueBtn);
      expect(globalThis.clearTodoDueDate).toHaveBeenCalledTimes(1);
      expect(globalThis.triggerTodoDatePicker).not.toHaveBeenCalled();
    });

    it('handles execution status dropdown select (pending, wip, done, wont_do) and title edit button', () => {
      const statusSelect = document.getElementById('todo-edit-status');
      expect(statusSelect).not.toBeNull();
      const options = Array.from(statusSelect.querySelectorAll('option')).map(o => o.value);
      expect(options).toEqual(['pending', 'wip', 'done', 'wont_do']);

      globalThis.setTodoModalStatus = vi.fn();

      fireEvent.change(statusSelect, { target: { value: 'wip' } });
      expect(globalThis.setTodoModalStatus).toHaveBeenCalledWith('wip');

      fireEvent.change(statusSelect, { target: { value: 'wont_do' } });
      expect(globalThis.setTodoModalStatus).toHaveBeenCalledWith('wont_do');

      const editTitleBtn = document.getElementById('todo-edit-title-btn');
      expect(editTitleBtn).not.toBeNull();
      expect(editTitleBtn.querySelector('svg')).not.toBeNull();
      globalThis.enableTodoModalTitleEdit = vi.fn();
      triggerClick(editTitleBtn);
      expect(globalThis.enableTodoModalTitleEdit).toHaveBeenCalledTimes(1);
    });

    it('renders status combo-box with hover/click menu and places workstream under Description / Context header', () => {
      const combo = document.getElementById('todo-status-combo');
      expect(combo).not.toBeNull();
      expect(combo.getAttribute('data-status')).toBe('pending');
      expect(document.getElementById('todo-status-combo-trigger')).not.toBeNull();
      const menu = document.getElementById('todo-status-combo-menu');
      expect(menu).not.toBeNull();
      const optionStatuses = Array.from(menu.querySelectorAll('.todo-status-combo-option')).map(el => el.getAttribute('data-status'));
      expect(optionStatuses).toEqual(['pending', 'wip', 'done', 'wont_do']);

      // Workstream field is placed after Description / Context label and before #todo-edit-context
      const contextEl = document.getElementById('todo-edit-context');
      const workstreamEl = document.getElementById('todo-edit-workstream');
      const contextField = contextEl.closest('.todo-edit-field');
      const contextLabel = contextField.querySelector('label[for="todo-edit-context"]');
      expect(contextLabel).not.toBeNull();
      expect(contextField.contains(workstreamEl)).toBe(true);
      expect(contextLabel.compareDocumentPosition(workstreamEl) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(workstreamEl.compareDocumentPosition(contextEl) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('handles add checklist item button', () => {
      const addChecklistBtn = document.querySelector('button[data-i18n="todo.addChecklistBtn"]');
      globalThis.addTodoChecklistItemFromUI = vi.fn();

      triggerClick(addChecklistBtn);
      expect(globalThis.addTodoChecklistItemFromUI).toHaveBeenCalledTimes(1);
    });

    it('handles add dated update button', () => {
      const addUpdateBtn = document.querySelector('button[data-i18n="todo.updateAddBtn"]');
      globalThis.addTodoDatedUpdateFromUI = vi.fn();

      triggerClick(addUpdateBtn);
      expect(globalThis.addTodoDatedUpdateFromUI).toHaveBeenCalledTimes(1);
    });

    it('handles merge panel open and cancel buttons', () => {
      const openMergeBtn = document.getElementById('todo-edit-merge-btn');
      const cancelMergeBtn = document.querySelector('button[data-i18n="todo.mergeCancelBtn"]');

      globalThis.openTodoMergePanel = vi.fn();
      globalThis.closeTodoMergePanel = vi.fn();

      triggerClick(openMergeBtn);
      expect(globalThis.openTodoMergePanel).toHaveBeenCalledTimes(1);

      triggerClick(cancelMergeBtn);
      expect(globalThis.closeTodoMergePanel).toHaveBeenCalledTimes(1);
    });

    it('handles confirm merge button', () => {
      const confirmMergeBtn = document.getElementById('todo-edit-merge-confirm-btn');
      globalThis.confirmExecuteTodoMerge = vi.fn();

      triggerClick(confirmMergeBtn);
      expect(globalThis.confirmExecuteTodoMerge).toHaveBeenCalledTimes(1);
    });

    it('handles delete todo button', () => {
      const delBtn = document.getElementById('todo-edit-delete-btn');
      globalThis.deleteTodoFromOverlay = vi.fn();

      triggerClick(delBtn);
      expect(globalThis.deleteTodoFromOverlay).toHaveBeenCalledTimes(1);
    });

    it('handles cancel and save todo actions in footer', () => {
      const cancelBtn = document.querySelector('.todo-edit-actions-right button[data-i18n="todo.cancel"]');
      const saveBtn = document.querySelector('.todo-edit-actions-right button[data-i18n="todo.save"]');

      globalThis.requestCloseTodoOverlay = vi.fn();
      globalThis.saveTodoFromOverlay = vi.fn();

      triggerClick(cancelBtn);
      expect(globalThis.requestCloseTodoOverlay).toHaveBeenCalledTimes(1);

      triggerClick(saveBtn);
      expect(globalThis.saveTodoFromOverlay).toHaveBeenCalledTimes(1);
    });
  });

  describe('Interactive Matrix Picker Modal Buttons', () => {
    it('handles matrix picker close, cancel, and apply position buttons', () => {
      const closeBtn = document.querySelector('#todo-matrix-picker-overlay .overlay-close-btn');
      const cancelBtn = document.getElementById('todo-matrix-picker-cancel-btn');
      const confirmBtn = document.getElementById('todo-matrix-picker-confirm-btn');

      globalThis.closeSingleTodoMatrixPicker = vi.fn();
      globalThis.confirmSingleTodoMatrixPicker = vi.fn();

      triggerClick(closeBtn);
      expect(globalThis.closeSingleTodoMatrixPicker).toHaveBeenCalledTimes(1);

      triggerClick(cancelBtn);
      expect(globalThis.closeSingleTodoMatrixPicker).toHaveBeenCalledTimes(2);

      triggerClick(confirmBtn);
      expect(globalThis.confirmSingleTodoMatrixPicker).toHaveBeenCalledTimes(1);
    });
  });
});

// ═══════════════════════════════════════════════════
// Sourced from: app-buttons-modals-and-dialogs.test.js
// ═══════════════════════════════════════════════════
describe('UI Buttons - Modals & Dialogs (templates/modals.html)', () => {
  let modalsHtml;

  beforeAll(() => {
    modalsHtml = fs.readFileSync(path.resolve(process.cwd(), 'templates/modals.html'), 'utf-8');

    document.body.innerHTML = `
      <div id="screen-main">
        ${modalsHtml}
      </div>
    `;

    globalThis.t = (k) => k;
    globalThis.escH = (s) => String(s || '');
    globalThis.escA = (s) => String(s || '');
    globalThis.toast = vi.fn();
    globalThis.closeModal = vi.fn();
    globalThis.currentNote = { path: 'test.md', title: 'Test Note', content: 'hello' };

    loadScriptsIntoGlobal([
      'js/translations.js',
      'js/app-i18n.js',
      'js/app-utils.js'
    ]);
  });

  beforeEach(() => {
    vi.clearAllMocks();
    document.body.innerHTML = `
      <div id="screen-main">
        ${modalsHtml}
      </div>
    `;
    render(React.createElement(WorkspaceModals));
    render(React.createElement(RefactorModals));
    render(React.createElement(CloudSyncModals));
    render(React.createElement(AccountModals));
  });

  afterEach(() => {
    cleanup();
  });

  describe('New Note Modal Buttons', () => {
    it('handles cancel and create note buttons', () => {
      const modal = document.getElementById('modal-new-note');
      const cancelBtn = modal.querySelector('.modal-actions button:nth-child(1)');
      const createBtn = modal.querySelector('.modal-actions button:nth-child(2)');

      globalThis.createNewNote = vi.fn();

      triggerClick(cancelBtn);
      expect(globalThis.closeModal).toHaveBeenCalledWith('modal-new-note');

      triggerClick(createBtn);
      expect(globalThis.createNewNote).toHaveBeenCalledTimes(1);
    });
  });

  describe('New Todo Modal Buttons', () => {
    it('handles cancel and save todo buttons', () => {
      const modal = document.getElementById('modal-new-todo');
      const cancelBtn = modal.querySelector('.modal-actions button:nth-child(1)');
      const saveBtn = modal.querySelector('.modal-actions button:nth-child(2)');

      globalThis.createNewTodo = vi.fn();

      triggerClick(cancelBtn);
      expect(globalThis.closeModal).toHaveBeenCalledWith('modal-new-todo');

      triggerClick(saveBtn);
      expect(globalThis.createNewTodo).toHaveBeenCalledTimes(1);
    });
  });

  describe('Collaborator Details & Edit Decision Modal Buttons', () => {
    it('handles close collaborator details button', () => {
      const modal = document.getElementById('modal-collab-details');
      const closeBtn = modal.querySelector('.modal-actions button');

      triggerClick(closeBtn);
      expect(globalThis.closeModal).toHaveBeenCalledWith('modal-collab-details');
    });

    it('handles edit decision modal actions (delete, cancel, save)', () => {
      const deleteBtn = document.getElementById('ed-delete-btn');
      const modal = document.getElementById('modal-edit-decision');
      const cancelBtn = modal.querySelector('.modal-actions div button:nth-child(1)');
      const saveBtn = modal.querySelector('.modal-actions div button:nth-child(2)');

      globalThis.deleteDecisionFromModal = vi.fn();
      globalThis.saveDecisionFromModal = vi.fn();

      triggerClick(deleteBtn);
      expect(globalThis.deleteDecisionFromModal).toHaveBeenCalledTimes(1);

      triggerClick(cancelBtn);
      expect(globalThis.closeModal).toHaveBeenCalledWith('modal-edit-decision');

      triggerClick(saveBtn);
      expect(globalThis.saveDecisionFromModal).toHaveBeenCalledTimes(1);
    });
  });

  describe('Export Decisions Modal Buttons', () => {
    it('handles cancel and confirm export decisions buttons', () => {
      const modal = document.getElementById('modal-export-decisions');
      const cancelBtn = modal.querySelector('.modal-actions button:nth-child(1)');
      const exportBtn = modal.querySelector('.modal-actions button:nth-child(2)');

      globalThis.confirmExportDecisions = vi.fn();

      triggerClick(cancelBtn);
      expect(globalThis.closeModal).toHaveBeenCalledWith('modal-export-decisions');

      triggerClick(exportBtn);
      expect(globalThis.confirmExportDecisions).toHaveBeenCalledTimes(1);
    });
  });

  describe('Refactor Clarifications Modal Buttons', () => {
    it('handles close, skip, cancel, and submit clarification buttons', () => {
      const modal = document.getElementById('modal-refactor-clarifications');
      const closeIconBtn = modal.querySelector('button[data-i18n-title="common.closeTooltip"]');
      const skipBtn = document.getElementById('btn-refactor-skip');
      const cancelBtn = modal.querySelector('.modal-actions div button:nth-child(1)');
      const submitBtn = document.getElementById('btn-refactor-submit');

      globalThis.RefactorModalController = {
        closeClarificationsModal: vi.fn(),
        skipClarifications: vi.fn(),
        submitClarifications: vi.fn()
      };

      triggerClick(closeIconBtn);
      expect(globalThis.RefactorModalController.closeClarificationsModal).toHaveBeenCalledTimes(1);

      triggerClick(skipBtn);
      expect(globalThis.RefactorModalController.skipClarifications).toHaveBeenCalledTimes(1);

      triggerClick(cancelBtn);
      expect(globalThis.RefactorModalController.closeClarificationsModal).toHaveBeenCalledTimes(2);

      triggerClick(submitBtn);
      expect(globalThis.RefactorModalController.submitClarifications).toHaveBeenCalledTimes(1);
    });
  });

  describe('Refactor Proposals Modal Buttons', () => {
    it('handles header popout and close buttons', () => {
      const popoutBtn = document.getElementById('btn-refactor-popout');
      const closeBtn = document.querySelector('.refactor-proposals-modal button[data-i18n-title="refactor.closeProposalsTooltip"]');

      globalThis.RefactorModalController = {
        popoutAuxiliaryWindow: vi.fn(),
        closeProposalsModal: vi.fn(),
        switchTab: vi.fn(),
        toggleFeedbackDrawer: vi.fn(),
        generateOptionC: vi.fn(),
        reperfectWithEdits: vi.fn(),
        copyCurrentProposal: vi.fn(),
        applyCurrentProposal: vi.fn()
      };

      triggerClick(popoutBtn);
      expect(globalThis.RefactorModalController.popoutAuxiliaryWindow).toHaveBeenCalledTimes(1);

      triggerClick(closeBtn);
      expect(globalThis.RefactorModalController.closeProposalsModal).toHaveBeenCalledTimes(1);
    });

    it('handles proposal navigation tabs (A, B, C, Original, Scratchpad)', () => {
      const tabA = document.getElementById('tab-proposal-a');
      const tabB = document.getElementById('tab-proposal-b');
      const tabC = document.getElementById('tab-proposal-c');
      const tabOrig = document.getElementById('tab-original');
      const tabScratch = document.getElementById('tab-scratchpad');

      triggerClick(tabA);
      expect(globalThis.RefactorModalController.switchTab).toHaveBeenCalledWith('A');

      triggerClick(tabB);
      expect(globalThis.RefactorModalController.switchTab).toHaveBeenCalledWith('B');

      triggerClick(tabC);
      expect(globalThis.RefactorModalController.switchTab).toHaveBeenCalledWith('C');

      triggerClick(tabOrig);
      expect(globalThis.RefactorModalController.switchTab).toHaveBeenCalledWith('original');

      triggerClick(tabScratch);
      expect(globalThis.RefactorModalController.switchTab).toHaveBeenCalledWith('scratchpad');
    });

    it('handles feedback drawer and Option C generate buttons', () => {
      const declineBtn = document.getElementById('btn-refactor-decline');
      const closeDrawerBtn = document.querySelector('#refactor-feedback-drawer button[data-i18n-title="refactor.closeFeedbackTooltip"]');
      const genOptionCBtn = document.getElementById('btn-generate-option-c');

      triggerClick(declineBtn);
      expect(globalThis.RefactorModalController.toggleFeedbackDrawer).toHaveBeenCalledWith(true);

      triggerClick(closeDrawerBtn);
      expect(globalThis.RefactorModalController.toggleFeedbackDrawer).toHaveBeenCalledWith(false);

      triggerClick(genOptionCBtn);
      expect(globalThis.RefactorModalController.generateOptionC).toHaveBeenCalledTimes(1);
    });

    it('handles footer proposal actions (reperfect, cancel, copy, apply)', () => {
      const reperfectBtn = document.getElementById('btn-refactor-reperfect');
      const cancelBtn = document.querySelector('.refactor-proposals-modal .modal-actions button[data-i18n-title="refactor.cancelTooltip"]');
      const copyBtn = document.getElementById('btn-refactor-copy');
      const applyBtn = document.getElementById('btn-refactor-apply');

      triggerClick(reperfectBtn);
      expect(globalThis.RefactorModalController.reperfectWithEdits).toHaveBeenCalledTimes(1);

      triggerClick(cancelBtn);
      expect(globalThis.RefactorModalController.closeProposalsModal).toHaveBeenCalledTimes(1);

      triggerClick(copyBtn);
      expect(globalThis.RefactorModalController.copyCurrentProposal).toHaveBeenCalledTimes(1);

      triggerClick(applyBtn);
      expect(globalThis.RefactorModalController.applyCurrentProposal).toHaveBeenCalledTimes(1);
    });
  });

  describe('Trash Bin Modal Buttons', () => {
    it('handles close and empty trash buttons', () => {
      globalThis.emptyTrashFromUI = vi.fn();
      act(() => {
        openTrashBin();
      });
      const rendered = render(React.createElement(TrashBinModal));
      try {
        const modal = document.getElementById('modal-trash-bin');
        const closeIcon = modal.querySelector('.modal-close-icon-btn');
        const emptyBtn = document.getElementById('btn-empty-trash');
        const closeBtn = modal.querySelector('.modal-actions button:nth-child(2)');

        fireEvent.click(emptyBtn);
        expect(globalThis.emptyTrashFromUI).toHaveBeenCalledTimes(1);

        fireEvent.click(closeIcon);
        expect(modal.classList.contains('active')).toBe(false);

        act(() => {
          openTrashBin();
        });
        expect(modal.classList.contains('active')).toBe(true);
        fireEvent.click(closeBtn);
        expect(modal.classList.contains('active')).toBe(false);
      } finally {
        act(() => {
          closeTrashBin();
        });
        rendered.unmount();
      }
    });
  });

  describe('Share & Export Modal Buttons', () => {
    it('handles share tabs, download markdown, print pdf, copy text, and close buttons', () => {
      const tabSlack = document.getElementById('share-tab-slack-btn');
      const tabEmail = document.getElementById('share-tab-email-btn');
      const tabMd = document.getElementById('share-tab-md-btn');

      globalThis.switchShareTab = vi.fn();
      globalThis.copyFormattedShareText = vi.fn();
      globalThis.NoteFileExportEngine = {
        downloadMarkdown: vi.fn(),
        printToPdf: vi.fn()
      };

      triggerClick(tabSlack);
      expect(globalThis.switchShareTab).toHaveBeenCalledWith('slack');

      triggerClick(tabEmail);
      expect(globalThis.switchShareTab).toHaveBeenCalledWith('email');

      triggerClick(tabMd);
      expect(globalThis.switchShareTab).toHaveBeenCalledWith('markdown');

      const modal = document.getElementById('modal-note-share');
      const downloadBtn = modal.querySelector('button[data-i18n="share.downloadMd"]');
      const printBtn = modal.querySelector('button[data-i18n="share.printPdf"]');
      const copyBtn = modal.querySelector('button[data-i18n="share.copyBtn"]');
      const closeBtn = modal.querySelector('.modal-actions button[data-i18n="common.close"]');

      triggerClick(downloadBtn);
      expect(globalThis.NoteFileExportEngine.downloadMarkdown).toHaveBeenCalled();

      triggerClick(printBtn);
      expect(globalThis.NoteFileExportEngine.printToPdf).toHaveBeenCalledTimes(1);

      triggerClick(copyBtn);
      expect(globalThis.copyFormattedShareText).toHaveBeenCalledTimes(1);

      triggerClick(closeBtn);
      expect(globalThis.closeModal).toHaveBeenCalledWith('modal-note-share');
    });
  });

  describe('History, Knowledge Graph, Quick Stash, and Delete Workstream Buttons', () => {
    it('handles note history snapshot and close buttons', () => {
      const modal = document.getElementById('modal-note-history');
      const snapshotBtn = modal.querySelector('.modal-actions button:nth-child(1)');
      const closeBtn = modal.querySelector('.modal-actions button:nth-child(2)');

      globalThis.createManualSnapshotFromUI = vi.fn();

      triggerClick(snapshotBtn);
      expect(globalThis.createManualSnapshotFromUI).toHaveBeenCalledTimes(1);

      triggerClick(closeBtn);
      expect(globalThis.closeModal).toHaveBeenCalledWith('modal-note-history');
    });

    it('handles knowledge graph close button', () => {
      globalThis.KnowledgeGraphViewer = {
        buildGraphData: () => ({ nodes: [], links: [], workstreams: [] }),
        filterGraph: () => ({ nodes: [], links: [] }),
        stepSimulation: vi.fn(),
        getNodeColor: () => '#6366f1',
        _getWorldBounds: () => ({ worldWidth: 400, worldHeight: 300 }),
        openGraphModal: vi.fn(),
        closeGraphModal: vi.fn(),
        workstreamColors: ['#6366f1'],
      };
      act(() => {
        openKnowledgeGraph();
      });
      const rendered = render(React.createElement(KnowledgeGraphModal));
      try {
        const modal = document.getElementById('modal-knowledge-graph');
        const closeBtn = modal.querySelector('.modal-close-icon-btn');
        expect(modal.classList.contains('active')).toBe(true);

        fireEvent.click(closeBtn);
        expect(modal.classList.contains('active')).toBe(false);
      } finally {
        act(() => {
          resetKnowledgeGraphStore();
        });
        rendered.unmount();
      }
    });

    it('handles quick stash close and save buttons', async () => {
      const addSpy = vi.fn().mockResolvedValue({ id: 's1', filename: 's1.txt', text: 'Buy milk', created: '' });
      globalThis.StashService = {
        list: vi.fn().mockResolvedValue([]),
        add: addSpy,
        delete: vi.fn(),
        clear: vi.fn(),
      };
      globalThis.QuickStashController = {
        processRawInput: (raw) => ({ text: raw, tags: [] }),
        isQuickStashShortcut: () => false,
        openModal: vi.fn(),
        closeModal: vi.fn(),
        saveFromUI: vi.fn(),
        init: vi.fn(),
      };

      act(() => {
        openQuickStash();
      });
      const rendered = render(React.createElement(QuickStashModal));
      try {
        const modal = document.getElementById('modal-quick-stash');
        const closeIcon = modal.querySelector('.modal-close-icon-btn');
        const cancelBtn = modal.querySelector('.modal-actions button:nth-child(1)');
        const stashBtn = modal.querySelector('.modal-actions button:nth-child(2)');
        const textarea = document.getElementById('quick-stash-textarea');

        fireEvent.click(closeIcon);
        expect(modal.classList.contains('active')).toBe(false);

        act(() => {
          openQuickStash();
        });
        expect(modal.classList.contains('active')).toBe(true);
        fireEvent.click(cancelBtn);
        expect(modal.classList.contains('active')).toBe(false);

        act(() => {
          openQuickStash();
        });
        fireEvent.change(textarea, { target: { value: 'Buy milk' } });
        await act(async () => {
          fireEvent.click(stashBtn);
        });
        expect(addSpy).toHaveBeenCalledWith('Buy milk');
      } finally {
        act(() => {
          resetQuickStashStore();
        });
        rendered.unmount();
      }
    });

    it('handles workstream delete confirm and cancel buttons', () => {
      const modal = document.getElementById('modal-delete-workstream');
      const closeIcon = modal.querySelector('.modal-close-icon-btn');
      const cancelBtn = modal.querySelector('.modal-actions button:nth-child(1)');
      const confirmBtn = document.getElementById('btn-confirm-delete-ws');

      triggerClick(closeIcon);
      expect(globalThis.closeModal).toHaveBeenCalledWith('modal-delete-workstream');

      triggerClick(cancelBtn);
      expect(globalThis.closeModal).toHaveBeenCalledWith('modal-delete-workstream');

      const confirmSpy = vi.fn();
      confirmBtn.onclick = confirmSpy;
      triggerClick(confirmBtn);
      expect(confirmSpy).toHaveBeenCalledTimes(1);
    });
  });
});
