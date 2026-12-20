import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { CollabOverlaysHost } from '../../src/components/collab/CollabOverlaysHost';
import { resetCollabOverlaysStore } from '../../src/store/collabOverlaysStore';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `WorkstreamScratchpadModal` (hosted in `CollabOverlaysHost` via
 *      `__secretaryCollabOverlaysBridge.openScratchpadModal`/`closeScratchpadModal`) renders Visual
 *      and Code editors, attaches rich-text handlers once, syncs HTML across Visual <-> Code toggles,
 *      inserts 2-space indentation on Tab in `#scratchpad-modal-content`, enforces `id`/`name` and
 *      distinct localized tooltips, saves via `onSave(finalHtml)`, and dismisses on Cancel / Escape.
 *    - `WorkstreamSynthesisModal`, `MeetingPrepBriefingModal`, `ScheduleMeetingModal`, `PostMeetingSyncModal`
 *      and `AssignTagGroupModal` render typed bridge state (steps, loading/ready, collision warning, checked
 *      indices, wildcard warning) and dismiss on Escape / backdrop click.
 * 2. Regression Target:
 *    - Fails if Visual <-> Code sync loses edits, Tab stops inserting spaces, scoping answers / mode are not
 *      forwarded to `onSynthesize`, collisions are not flagged, or unchecked items are applied.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole unit suite covering the scratchpad and workstream React modals hosted by `CollabOverlaysHost`.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets `collabOverlaysStore`, DOM, and mocks in `afterEach`.
 */
describe('Collab Workstream Modals (Scratchpad, Synthesis, Prep Briefing, Schedule, Post-Sync, Assign Tag)', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    resetCollabOverlaysStore();
    window.t = (
      key: string,
      fallbackOrVars?: Record<string, string | number> | string,
      params?: Record<string, string | number>,
    ) => {
      const template =
        typeof fallbackOrVars === 'string'
          ? fallbackOrVars
          : fallbackOrVars &&
              typeof fallbackOrVars === 'object' &&
              typeof fallbackOrVars.fallback === 'string'
            ? fallbackOrVars.fallback
            : key;
      const vars =
        params ||
        (fallbackOrVars && typeof fallbackOrVars === 'object' ? fallbackOrVars : undefined);
      if (!vars) return template;
      return Object.entries(vars).reduce(
        (acc, [k, v]) => acc.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v)),
        template,
      );
    };
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    resetCollabOverlaysStore();
    delete window.__secretaryCollabOverlaysBridge;
  });

  it('opens WorkstreamScratchpadModal, syncs Visual <-> Code modes, handles Tab indentation, and saves cleanly', async () => {
    const onAttachRichText = vi.fn();
    const onSave = vi.fn(async () => {});
    const sanitizeHtml = vi.fn((raw: string) => raw);

    render(<CollabOverlaysHost />);

    act(() => {
      window.__secretaryCollabOverlaysBridge?.openScratchpadModal({
        topicName: 'API V2',
        initialHtml: '<p>Initial note</p>',
        sanitizeHtml,
        onAttachRichText,
        onSave,
      });
    });

    const modal = document.getElementById('modal-edit-scratchpad');
    expect(modal).not.toBeNull();
    expect(onAttachRichText).toHaveBeenCalledTimes(1);

    const visualEditor = document.getElementById('scratchpad-modal-editor') as HTMLElement;
    expect(visualEditor.innerHTML).toBe('<p>Initial note</p>');
    visualEditor.innerHTML = '<p>Edited visually</p>';

    // Switch to Code mode
    const codeBtn = document.getElementById('btn-scratchpad-mode-code') as HTMLButtonElement;
    expect(codeBtn.getAttribute('title')).toBe('Switch between visual and HTML source editing modes');
    expect(codeBtn.getAttribute('title')).not.toBe(codeBtn.textContent);
    fireEvent.click(codeBtn);

    const textarea = document.getElementById('scratchpad-modal-content') as HTMLTextAreaElement;
    expect(textarea.name).toBe('scratchpad-modal-content');
    expect(textarea.value).toBe('<p>Edited visually</p>');

    // Tab inserts 2 spaces at caret position 0
    textarea.selectionStart = 0;
    textarea.selectionEnd = 0;
    fireEvent.keyDown(textarea, { key: 'Tab' });
    expect(textarea.value).toBe('  <p>Edited visually</p>');
    expect(textarea.selectionStart).toBe(2);

    // Edit code and switch back to Visual
    fireEvent.change(textarea, { target: { value: '<p>Updated code</p>' } });
    fireEvent.click(document.getElementById('btn-scratchpad-mode-visual') as HTMLButtonElement);
    expect(visualEditor.innerHTML).toBe('<p>Updated code</p>');

    const saveBtn = document.getElementById('btn-scratchpad-save') as HTMLButtonElement;
    expect(saveBtn.getAttribute('title')).toBe('Save changes to agent scratchpad memory');
    await act(async () => {
      fireEvent.click(saveBtn);
    });
    expect(onSave).toHaveBeenCalledWith('<p>Updated code</p>');
    expect(document.getElementById('modal-edit-scratchpad')).toBeNull();

    // Open again and verify Escape closes without saving
    act(() => {
      window.__secretaryCollabOverlaysBridge?.openScratchpadModal({
        topicName: 'API V2',
        initialHtml: '',
        sanitizeHtml,
        onSave,
      });
    });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(document.getElementById('modal-edit-scratchpad')).toBeNull();
  });

  it('renders WorkstreamSynthesisModal steps from store updates and submits scoping answers once', async () => {
    const onSynthesize = vi.fn(async () => {});
    render(<CollabOverlaysHost />);

    act(() => {
      window.__secretaryCollabOverlaysBridge?.openWorkstreamSynthesisModal({
        topicName: 'API V2',
        step: 1,
        progressPercent: 15,
        progressStageLabel: 'Scanning',
        consoleLogs: [{ id: 'l1', timestamp: '10:00:00', text: 'Init scan', type: 'active' }],
        hasExistingMemory: false,
        isQuestionsFromAi: false,
        scopingQuestions: [],
        initialPrompt: 'Seed prompt',
        onSynthesize,
      });
    });

    expect(document.getElementById('modal-workstream-synthesis')).not.toBeNull();
    expect(document.getElementById('ws-progress-percent')?.textContent).toBe('15%');
    expect(document.getElementById('ws-synthesis-console-stream')?.textContent).toContain('Init scan');
    expect(document.getElementById('ws-step-1')?.classList.contains('active')).toBe(true);

    act(() => {
      window.__secretaryCollabOverlaysBridge?.updateWorkstreamSynthesisModal({
        step: 2,
        scopingQuestions: [
          {
            id: 'q1',
            question: 'Scope?',
            options: [
              { id: 'a', label: 'Deliverables', selectedByDefault: true },
              { id: 'b', label: 'Stakeholders', selectedByDefault: false },
            ],
          },
        ],
      });
    });

    expect(document.getElementById('ws-step-1')?.classList.contains('done')).toBe(true);
    expect((document.getElementById('ws-synthesis-freetext') as HTMLTextAreaElement).value).toBe('Seed prompt');
    fireEvent.click(document.getElementById('ws_q_0_1') as HTMLInputElement);
    fireEvent.click(document.getElementById('ws_synthesis_mode_reset') as HTMLInputElement);
    await act(async () => {
      fireEvent.click(document.getElementById('btn-synthesis-submit') as HTMLButtonElement);
    });

    expect(onSynthesize).toHaveBeenCalledTimes(1);
    expect(onSynthesize).toHaveBeenCalledWith({
      focusDimensions: ['Deliverables', 'Stakeholders'],
      userInstructions: 'Seed prompt',
      selectedMode: 'reset',
      quick: false,
    });
  });

  it('renders MeetingPrepBriefingModal loading then ready briefing and wires copy action', () => {
    const onCopyAgenda = vi.fn();
    render(<CollabOverlaysHost />);

    act(() => {
      window.__secretaryCollabOverlaysBridge?.openMeetingPrepBriefingModal({
        status: 'loading',
        briefing: null,
        onCopyAgenda,
        onInjectPlannerDesc: vi.fn(),
        onInjectPrepNote: vi.fn(),
      });
    });
    expect((document.getElementById('btn-copy-agenda') as HTMLButtonElement).disabled).toBe(true);

    const briefing = {
      title: 'Kickoff',
      date: '2026-12-16',
      startTime: '10:00',
      endTime: '11:00',
      participants: ['Alice'],
      objective: 'Align roadmap',
      talkingPoints: ['Point A'],
      decisionsToValidate: ['Pick vendor'],
      criticalTasksOrRisks: [],
    };
    act(() => {
      window.__secretaryCollabOverlaysBridge?.updateMeetingPrepBriefingModal({ status: 'ready', briefing });
    });

    expect(document.getElementById('prep-briefing-body')?.textContent).toContain('Align roadmap');
    expect(document.getElementById('prep-briefing-body')?.textContent).toContain('Pick vendor');
    fireEvent.click(document.getElementById('btn-copy-agenda') as HTMLButtonElement);
    expect(onCopyAgenda).toHaveBeenCalledWith(briefing);
  });

  it('ScheduleMeetingModal warns on collisions and confirms with selected prep and duration', async () => {
    const onConfirm = vi.fn(async () => {});
    render(<CollabOverlaysHost />);

    act(() => {
      window.__secretaryCollabOverlaysBridge?.openScheduleMeetingModal({
        topicName: 'API V2',
        todayStr: '2026-12-15',
        tomorrowStr: '2026-12-16',
        initialTitle: 'Sync',
        initialDate: '2026-12-16',
        initialStartMins: 600,
        initialDurationMins: 30,
        initialParticipants: 'Alice',
        initialAgenda: 'Agenda',
        getDayEvents: () => [{ id: 'e1', title: 'Busy', startTime: '10:15', endTime: '11:00' }],
        formatDisplayDate: (d: string) => d,
        onConfirm,
      });
    });

    expect((document.getElementById('sch-collision-warning') as HTMLElement).style.display).toBe('flex');
    expect(document.getElementById('sch-collision-text')?.textContent).toContain('Busy');

    fireEvent.change(document.getElementById('sch-time') as HTMLInputElement, { target: { value: '12:00' } });
    expect((document.getElementById('sch-collision-warning') as HTMLElement).style.display).toBe('none');

    fireEvent.click(document.getElementById('sch-prep-toggle') as HTMLInputElement);
    fireEvent.click(document.querySelector('.btn-prep-dur[data-mins="45"]') as HTMLButtonElement);
    await act(async () => {
      fireEvent.click(document.getElementById('btn-confirm-schedule') as HTMLButtonElement);
    });

    expect(onConfirm).toHaveBeenCalledWith({
      title: 'Sync',
      dateStr: '2026-12-16',
      startTime: '12:00',
      durationMins: 30,
      hasPrep: true,
      prepDurationMins: 45,
      participantsRaw: 'Alice',
      agendaRaw: 'Agenda',
    });
  });

  it.each(['Europe/Paris', 'America/New_York'])('ScheduleMeetingModal moves by one day in %s', (timezone) => {
    vi.stubEnv('TZ', timezone);
    render(<CollabOverlaysHost />);
    act(() => {
      window.__secretaryCollabOverlaysBridge?.openScheduleMeetingModal({
        topicName: 'API V2',
        todayStr: '2026-12-15',
        tomorrowStr: '2026-12-16',
        initialTitle: 'Sync',
        initialDate: '2026-12-16',
        initialStartMins: 600,
        initialDurationMins: 30,
        initialParticipants: '',
        initialAgenda: '',
        getDayEvents: () => [],
        formatDisplayDate: (d: string) => d,
        onConfirm: vi.fn(async () => {}),
      });
    });

    const date = document.getElementById('sch-date') as HTMLInputElement;
    fireEvent.click(document.getElementById('btn-date-next') as HTMLButtonElement);
    expect(date.value).toBe('2026-12-17');
    fireEvent.click(document.getElementById('btn-date-prev') as HTMLButtonElement);
    expect(date.value).toBe('2026-12-16');
    vi.unstubAllEnvs();
  });

  it('PostMeetingSyncModal applies only checked indices and closes on Escape', async () => {
    const onApply = vi.fn(async () => {});
    render(<CollabOverlaysHost />);

    act(() => {
      window.__secretaryCollabOverlaysBridge?.openPostMeetingSyncModal({
        status: 'ready',
        onApply,
        data: {
          meetingTitle: 'Kickoff',
          linkedNotes: [],
          resolvedThreads: ['Thread 1'],
          validatedDecisions: [],
          newFacts: ['Fact 1', 'Fact 2'],
          newTasks: [{ title: 'Task 1' }],
        },
      });
    });

    fireEvent.click(document.getElementById('chk-sync-fact-1') as HTMLInputElement);
    await act(async () => {
      fireEvent.click(document.getElementById('btn-apply-post-sync') as HTMLButtonElement);
    });
    expect(onApply).toHaveBeenCalledWith({
      resolvedThreadIndices: [0],
      validatedDecisionIndices: [],
      newFactIndices: [0],
      newTaskIndices: [0],
    });

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(document.getElementById('modal-post-meeting-sync')).toBeNull();
  });

  it('AssignTagGroupModal shows wildcard warning for empty selection and closes on backdrop click', () => {
    render(<CollabOverlaysHost />);
    act(() => {
      window.__secretaryCollabOverlaysBridge?.openAssignTagGroupModal({
        topicName: 'API V2',
        isEditMode: false,
        initialTags: { group: '', major: '', topic: '' },
        getKnownTags: () => [],
        evaluateSelection: () => ({
          isAllEmpty: true,
          isWildcardAll: true,
          hierarchy: null,
          notesCount: 0,
          decisionsCount: 0,
          tasksCount: 0,
          totalCovered: 0,
          previewNotes: [],
          previewDecisions: [],
          previewTasks: [],
        }),
        onSave: async () => true,
      });
    });
    const overlay = document.getElementById('modal-assign-tag') as HTMLElement;
    expect(overlay).not.toBeNull();
    expect((document.getElementById('ws-wildcard-warning-box') as HTMLElement).style.display).toBe('flex');
    fireEvent.click(overlay);
    expect(document.getElementById('modal-assign-tag')).toBeNull();
  });
});
