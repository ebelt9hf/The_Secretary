import { SELF, onAction, type ActionName } from '../services/inlineActions';
import { sanitizeAiHtml, sanitizeUntrustedHtml } from '../services/htmlSanitizer';
import {
  getUncertaintyPopoverElement,
  uncertaintyPopoverStoreBridge,
} from '../store/uncertaintyPopoverStore';
import {
  getRefactorPreviewPaneElement,
  getRefactorProposalHtmlElement,
  refactorModalStoreBridge,
} from '../store/refactorModalStore';
import {
  getMainEditorElement,
  getSummaryEditorElement,
} from '../store/noteEditorHostStore';
import { dailyReviewStoreBridge } from '../store/dailyReviewStore';
import { getNoteWorkstreamNames } from '../services/collabService';
import { noteEditorRepository } from '../store/ui/noteEditorRepository';
import { refactorRepository } from '../store/ui/refactorRepository';
import type { RefactorTabKey, UiValues } from '../types/secretary';
import { iconHtml } from '../services/iconHtml';
import { addTodos, changeTodo } from '../store/domain/todosStore';
import { changeNote } from '../store/domain/notesStore';

interface RefactorNoteItem {
  readonly id?: string;
  readonly path?: string;
  readonly title?: string;
  readonly content?: string;
  readonly mainHTML?: string;
  readonly summary?: string;
  readonly group?: string;
  readonly topic?: string;
  readonly group_tags?: readonly string[];
  readonly topic_tags?: readonly string[];
  readonly major_topic_tags?: readonly string[];
  readonly workstream?: string;
  readonly workstreams?: readonly string[];
  readonly [key: string]: unknown;
}

interface RefactorDecisionAction {
  text?: string;
  [key: string]: unknown;
}

interface RefactorTodoAction {
  title?: string;
  importance?: string;
  priority?: string;
  urgency?: string;
  owner?: string;
  [key: string]: unknown;
}

interface RefactorProposalActions {
  decisions?: RefactorDecisionAction[];
  todos?: RefactorTodoAction[];
  colleagues?: Array<string | { name?: string }>;
  notes?: Array<string | { title?: string }>;
}

interface RefactorTopicMemory {
  topicName?: string;
  majorTopic?: string;
  summary?: string;
  keyFacts?: unknown[];
  [key: string]: unknown;
}

interface RefactorTopicSplit {
  topicName?: string;
  initialSummary?: string;
  reason?: string;
}

interface RefactorClarificationQuestion {
  id?: string;
  question?: string;
  context?: string;
}

interface RefactorScratchpadLogEntry {
  step: number;
  title?: string;
  content?: unknown;
}

interface RefactorTodoManifestItem {
  readonly id: string;
  readonly title?: string;
  readonly priority?: string;
  readonly importance?: string;
  readonly urgency?: string;
  readonly owner?: string;
  readonly ownerId?: string;
  readonly status?: string;
  readonly date?: string;
  readonly modified?: string;
  readonly noteId?: string;
}

interface RefactorAgentLoopResult {
  status: string;
  scratchpad: string;
  scratchpadLog: RefactorScratchpadLogEntry[];
  topicMemories: RefactorTopicMemory[];
  questions?: RefactorClarificationQuestion[];
  proposalA: string;
  proposalB: string;
  meetingSummary?: string;
  meetingSummaryA?: string;
  meetingSummaryB?: string;
  proposedDecisionsA?: unknown;
  proposedTodosA?: unknown;
  proposedColleaguesA?: unknown;
  proposedNotesA?: unknown;
  proposedDecisionsB?: unknown;
  proposedTodosB?: unknown;
  proposedColleaguesB?: unknown;
  proposedNotesB?: unknown;
  proposedWorkstreams?: string[];
  proposedGroup?: string | null;
  proposedTopic?: string | null;
  tagChangeReason?: string;
}

interface RefactorWindow {
  acceptInlineUncertainty?: (target: unknown) => void;
  revertInlineUncertainty?: (target: unknown) => void;
  setupUncertaintyHoverCards?: (containerEl: HTMLElement | null) => void;
  _activeUncertainSpan?: HTMLElement | null;
  RefactorModalController?: typeof RefactorModalController;
  refactorCurrentNoteWithLLM?: typeof refactorCurrentNoteWithLLM;
  AppBridge?: {
    noteWindow?: {
      open: (noteId?: string, path?: string) => void;
    };
  };
}

const lrWin = (): RefactorWindow => window as unknown as RefactorWindow;

declare const currentNote: RefactorNoteItem | null | undefined;
declare let metadataCollapsed: boolean;
declare const todosManifest: RefactorTodoManifestItem[];

declare const settings: { username?: string; [key: string]: unknown } | undefined;
declare const DailyReviewController: {
  active?: boolean;
  currentStep: number;
  noteProposals?: Record<string, unknown>;
  renderStep3ListBadges?: () => void;
  renderIntegratedProposalView?: (path: string) => void;
  updateNoteSummaryBadge?: (notePath: string, summary: string) => void;
};
declare const StorageAPI: {
  saveSnapshot?: (path: string, content: string, reason: string) => Promise<void>;
};
declare const LLMService: {
  isEnabled: () => boolean;
  renderThinkingAccordionHTML?: (text: string, opts?: { isOpen?: boolean; title?: string }) => string;
  runRefactorAgentLoop: (
    note: RefactorNoteItem | null,
    content: string,
    opts: Record<string, unknown>,
  ) => Promise<RefactorAgentLoopResult>;
  refineAmendedProposal: (
    note: RefactorNoteItem | null,
    content: string,
    editedHtml: string,
    feedback: string,
    opts: { controller: AbortController },
  ) => Promise<{
    proposalC: string;
    meetingSummary?: string;
    proposedDecisions?: unknown;
    proposedTodos?: unknown;
    proposedColleagues?: unknown;
    proposedNotes?: unknown;
  }>;
  generateOptionCWithFeedback: (
    note: RefactorNoteItem | null,
    content: string,
    scratchpad: string,
    feedback: string,
    opts: { controller: AbortController },
  ) => Promise<{
    proposalC: string;
    meetingSummary?: string;
    proposedDecisions?: unknown;
    proposedTodos?: unknown;
    proposedColleagues?: unknown;
    proposedNotes?: unknown;
  }>;
};

declare function t(key: string, params?: Record<string, unknown>): string;
declare function toast(msg: string, isError?: boolean): void;
declare function escH(s: string): string;
declare function escA(s: string): string;
declare function llmText(key: string, fallback: string): string;
declare function getNoteWorkstreams(note: RefactorNoteItem): string[];
declare function assignNoteToWorkstream(ws: string): Promise<void>;
declare function populateTagEditor(id: string, tags: readonly string[], type: string): void;
declare function toggleMetadataCollapse(): void;
declare function _applyMetadataCollapseState(): void;
declare function getAiState(note: RefactorNoteItem): { controller?: AbortController } | null;
declare function setAiActionState(state: string): void;
declare function getCleanEditorText(): string;
declare function getDefaultMeLabel(): string;
declare function cleanProposalHtml(html: string): string;
declare function restoreOriginalImagesToProposal(origHtml: string, proposalHtml: string): string;
declare function cleanMeetingSummaryHtml(html: string, userName: string): string;
declare function extractProposedActionsFromProposal(
  html: string,
  extra?: Record<string, unknown>,
): RefactorProposalActions;
declare function attachRichTextShortcutsAndToolbar(el: HTMLElement): void;
declare function saveMajorTopicMemory(topicName: string, payload: Record<string, unknown>): Promise<void>;
declare function resolveNoteImagesSync(html: string): string;
declare function resolveNoteImages(html: string): Promise<string>;
declare function sanitizeHTML(html: string): string;
declare function setupUncertaintyHoverCards(containerEl: HTMLElement | null): void;
declare function resolveColleagueId(
  owner: string | undefined,
  opts?: { allowCreate?: boolean; allowMe?: boolean },
): string | null;
declare function stripCaptionHtml(html: string): string;
declare function formatRichTextInEditor(el: HTMLElement, cmd: string): void;
declare function autoSaveNote(opts?: { silent?: boolean }): void;
declare function saveCurrentNote(): void;
declare function syncPreview(): void;
declare function encodeTagListToStorage(tags: readonly string[]): string;
declare function readCollaboratorPicker(pickerId: string): string;
declare function getColleagueLabelById(id: string, fallback?: string): string;
declare function formatTodoTitleWithMetadata(title: string, ownerDisplay: string, urgency: string): string;
declare function getTodoMarkerTitleText(el: Element): string;
declare function saveTodosManifest(): void;
declare function formatLocalDateValue(date: Date): string;
declare function writeSummaryMetadataHTML(html: string): void;

// Extracted companion module from js/app-llm.js (lines 8512-10603)
/* ── 🌟 Inline Uncertainty Highlight & Hover Actions Engine ── */
lrWin().acceptInlineUncertainty = function(target: unknown): void {
  let span: HTMLElement | null = null;
  if (target && typeof target === 'object' && 'nodeType' in target && (target as Node).nodeType === 1) {
    const el = target as HTMLElement;
    span = el.classList.contains('inline-uncertain-text') ? el : el.closest<HTMLElement>('.inline-uncertain-text');
  } else if (typeof target === 'string') {
    span = getRefactorProposalHtmlElement()?.querySelector<HTMLElement>(target)
      || getMainEditorElement()?.querySelector<HTMLElement>(target)
      || null;
  }
  if (!span) return;
  const parent = span.parentNode;
  if (!parent) return;

  const text = span.textContent || '';
  const textNode = document.createTextNode(text);
  parent.replaceChild(textNode, span);
  parent.dispatchEvent(new Event('input', { bubbles: true }));

  if (typeof window !== 'undefined' && uncertaintyPopoverStoreBridge && typeof uncertaintyPopoverStoreBridge.hide === 'function') {
    uncertaintyPopoverStoreBridge.hide();
  }

  if (typeof toast === 'function') {
    toast(typeof t === 'function' ? (t('dailyreview.inferenceAcceptedToast') || 'Inférence acceptée.') : 'Inference accepted.');
  }
};

lrWin().revertInlineUncertainty = function(target: unknown): void {
  let span: HTMLElement | null = null;
  if (target && typeof target === 'object' && 'nodeType' in target && (target as Node).nodeType === 1) {
    const el = target as HTMLElement;
    span = el.classList.contains('inline-uncertain-text') ? el : el.closest<HTMLElement>('.inline-uncertain-text');
  } else if (typeof target === 'string') {
    span = getRefactorProposalHtmlElement()?.querySelector<HTMLElement>(target)
      || getMainEditorElement()?.querySelector<HTMLElement>(target)
      || null;
  }
  if (!span) return;
  const parent = span.parentNode;
  if (!parent) return;

  const origText = span.getAttribute('data-original-text') || '';
  if (origText && origText.trim() && origText.toLowerCase() !== 'omitted' && origText.toLowerCase() !== 'null') {
    const textNode = document.createTextNode(origText);
    parent.replaceChild(textNode, span);
  } else {
    span.remove();
  }
  parent.dispatchEvent(new Event('input', { bubbles: true }));

  if (typeof window !== 'undefined' && uncertaintyPopoverStoreBridge && typeof uncertaintyPopoverStoreBridge.hide === 'function') {
    uncertaintyPopoverStoreBridge.hide();
  }

  if (typeof toast === 'function') {
    toast(typeof t === 'function' ? (t('dailyreview.inferenceRevertedToast') || 'Rétabli selon la note brute.') : 'Reverted to raw note.');
  }
};

lrWin().setupUncertaintyHoverCards = function(containerEl: HTMLElement | null): void {
  if (!containerEl || typeof document === 'undefined') return;

  const spans = containerEl.querySelectorAll<HTMLElement & { _hasHoverListener?: boolean }>('.inline-uncertain-text');
  spans.forEach(span => {
    if (span._hasHoverListener) return;
    span._hasHoverListener = true;

    span.addEventListener('mouseenter', () => {
      const activeBridge = uncertaintyPopoverStoreBridge;
      const reason = span.getAttribute('data-uncertainty-reason') || ((typeof t === 'function' && t('dailyreview.uncertainDetail')) || 'Détail inféré / incertain');
      const orig = span.getAttribute('data-original-text') || '';

      let top = 0;
      let left = 0;
      if (typeof span.getBoundingClientRect === 'function') {
        const rect = span.getBoundingClientRect();
        const existingPop = getUncertaintyPopoverElement();
        const measured = existingPop && existingPop.getBoundingClientRect ? existingPop.getBoundingClientRect() : null;
        const popW = (measured && measured.width > 0) ? measured.width : 260;
        const popH = (measured && measured.height > 0) ? measured.height : 110;
        top = rect.bottom + 6;
        left = rect.left + (rect.width / 2) - (popW / 2);

        if (left < 10) left = 10;
        if (typeof window !== 'undefined' && left + popW > window.innerWidth - 10) {
          left = window.innerWidth - popW - 10;
        }
        if (typeof window !== 'undefined' && top + popH > window.innerHeight - 10) {
          top = rect.top - popH - 6;
        }
      }

      lrWin()._activeUncertainSpan = span;

      if (activeBridge && typeof activeBridge.show === 'function') {
        activeBridge.cancelHide?.();
        activeBridge.show({ reason, originalText: orig, top, left });
      }
    });

    span.addEventListener('mouseleave', () => {
      const activeBridge = uncertaintyPopoverStoreBridge;
      if (activeBridge && typeof activeBridge.scheduleHide === 'function') {
        activeBridge.scheduleHide(250);
      }
    });
  });
};

/* ── 🌟 Perfect Note Refactoring Controller & Modals ── */
// React renders the modals and the editor's progress banner from `refactorRepository`.
function refactorUIGet<K extends keyof UiValues['refactor']>(key: K): UiValues['refactor'][K] {
  return refactorRepository.get(key);
}
function refactorUISet<K extends keyof UiValues['refactor']>(key: K, value: UiValues['refactor'][K]): void {
  refactorRepository.set(key, value);
}

interface RefactorTagsBannerProposal {
  proposedWorkstreams?: string[];
  proposedGroup?: string | null;
  proposedTopic?: string | null;
  tagChangeReason?: string;
  acceptedTagChanges?: boolean;
}

const RefactorModalController = {
  activeNote: null as RefactorNoteItem | null,
  activeNoteContent: '',
  originalHtmlSnapshot: '',
  originalHtml: '',
  activeTab: null as RefactorTabKey | null,
  proposalA: '',
  proposalB: '',
  proposalC: '',
  proposalActionsA: null as RefactorProposalActions | null,
  proposalActionsB: null as RefactorProposalActions | null,
  proposalActionsC: null as RefactorProposalActions | null,
  meetingSummary: '',
  meetingSummaryA: '',
  meetingSummaryB: '',
  meetingSummaryC: '',
  proposedWorkstreams: [] as string[],
  proposedGroup: null as string | null,
  proposedTopic: null as string | null,
  tagChangeReason: '',
  acceptedTagChanges: false,
  tabBaselineHtml: { A: '', B: '', C: '', original: '' } as Record<'A' | 'B' | 'C' | 'original', string>,
  hasUserEditedTab: { A: false, B: false, C: false, original: false } as Record<'A' | 'B' | 'C' | 'original', boolean>,
  lastAppliedSnapshot: null as { notePath: string; html: string; timestamp: number } | null,
  _actionsReviewId: 0,
  scratchpad: '',
  scratchpadLog: [] as RefactorScratchpadLogEntry[],
  topicMemories: [] as RefactorTopicMemory[],
  proposedTopicSplits: [] as RefactorTopicSplit[],
  clarificationQuestions: [] as RefactorClarificationQuestion[],
  clarificationAnswers: {} as Record<string, string>,
  currentAbortController: null as AbortController | null,
  _boundKeyHandler: null as ((e: KeyboardEvent) => void) | null,

  toggleAcceptTags(): void {
    this.acceptedTagChanges = !this.acceptedTagChanges;
    const bridge = refactorModalStoreBridge;
    if (bridge && typeof bridge.setTagsAccepted === 'function') {
      bridge.setTagsAccepted(this.acceptedTagChanges);
    }
    if (this.acceptedTagChanges) {
      toast(typeof t === 'function' ? (t('dailyreview.tagsAcceptedToast') || 'Suggestions de dossiers et tags sélectionnées pour validation') : 'Workstream & tag suggestions selected');
    }
  },

  _currentNoteTags(note: RefactorNoteItem | null | undefined): {
    currentWorkstreams: string[];
    currentGroup: string;
    currentTopic: string;
  } {
    const currentWorkstreams = (typeof getNoteWorkstreams === 'function' && note)
      ? getNoteWorkstreams(note)
      : (note ? getNoteWorkstreamNames(note as Parameters<typeof getNoteWorkstreamNames>[0]) : []);
    const currentGroup = note?.group || (Array.isArray(note?.group_tags) && note.group_tags.length ? note.group_tags.join(', ') : '') || '';
    const currentTopic = note?.topic || (Array.isArray(note?.topic_tags) && note.topic_tags.length ? note.topic_tags.join(', ') : '') || '';
    return { currentWorkstreams, currentGroup, currentTopic };
  },

  /** The tags banner of the proposals modal (React renders it from the bridge store). */
  _syncModalTagsBanner(
    note: RefactorNoteItem | null | undefined,
    proposal?: RefactorTagsBannerProposal,
    isAccepted?: boolean,
  ): void {
    const bridge = refactorModalStoreBridge;
    if (!bridge || typeof bridge.syncTagsBanner !== 'function') return;
    const p = proposal ?? this;
    const accepted = isAccepted ?? this.acceptedTagChanges;
    const proposedWorkstreams = Array.isArray(p.proposedWorkstreams) ? p.proposedWorkstreams : [];
    const proposedGroup = p.proposedGroup || null;
    const proposedTopic = p.proposedTopic || null;
    if (proposedWorkstreams.length === 0 && !proposedGroup && !proposedTopic) {
      bridge.syncTagsBanner(null);
      return;
    }
    const { currentWorkstreams, currentGroup, currentTopic } = this._currentNoteTags(note);
    bridge.syncTagsBanner({
      currentWorkstreams: Array.isArray(currentWorkstreams) ? [...currentWorkstreams] : [],
      currentGroup,
      currentTopic,
      proposedWorkstreams: [...proposedWorkstreams],
      proposedGroup,
      proposedTopic,
      tagChangeReason: p.tagChangeReason || '',
      accepted: !!accepted,
    });
  },

  renderTagsBanner(
    container: HTMLElement | null,
    options: {
      note?: RefactorNoteItem | null;
      proposal?: RefactorTagsBannerProposal;
      accepted?: boolean;
      onToggle?: ActionName | ((btn: HTMLElement, e: MouseEvent) => void);
    } = {},
  ): void {
    if (!container) return;
    const note = options.note || this.activeNote || (typeof currentNote !== 'undefined' ? currentNote : null);
    const proposal = options.proposal || this;
    const isAccepted = !!(options.accepted ?? proposal.acceptedTagChanges ?? this.acceptedTagChanges);
    const onToggle = options.onToggle || 'RefactorModalController.toggleAcceptTags';

    const proposedWorkstreams = Array.isArray(proposal.proposedWorkstreams) ? proposal.proposedWorkstreams : [];
    const proposedGroup = proposal.proposedGroup || null;
    const proposedTopic = proposal.proposedTopic || null;
    const tagChangeReason = proposal.tagChangeReason || '';

    if (container.id === 'refactor-tags-container') {
      this._syncModalTagsBanner(note, proposal, isAccepted);
      return;
    }

    const { currentWorkstreams, currentGroup, currentTopic } = this._currentNoteTags(note);

    if (proposedWorkstreams.length === 0 && !proposedGroup && !proposedTopic) {
      dailyReviewStoreBridge?.patchView?.({ integratedTagsBannerVisible: false });
      container.innerHTML = '';
      return;
    }

    dailyReviewStoreBridge?.patchView?.({ integratedTagsBannerVisible: true });

    const noneLabel = (typeof t === 'function' && t('refactor.noTagsAssigned')) || 'None';
    const currentLabel = (typeof t === 'function' && t('refactor.currentTags')) || 'Currently Assigned';
    const proposedLabel = (typeof t === 'function' && t('refactor.proposedTags')) || 'Proposed Changes';
    const groupLabel = (typeof t === 'function' && t('refactor.groupLabel')) || 'Group';
    const topicLabel = (typeof t === 'function' && t('refactor.topicLabel')) || 'Topic';

    // Current tags layout
    const currentWsHtml = currentWorkstreams.length > 0
      ? currentWorkstreams.map(w => `<span class="workstream-chip" style="font-size:var(--font-size-caption); opacity:0.85;">${escH(w)}</span>`).join(' ')
      : `<span style="color:var(--text-muted); font-size:var(--font-size-small);">${escH(noneLabel)}</span>`;

    const currentMetaParts: string[] = [];
    if (currentGroup) currentMetaParts.push(`${escH(groupLabel)}: <strong>${escH(currentGroup)}</strong>`);
    if (currentTopic) currentMetaParts.push(`${escH(topicLabel)}: <strong>${escH(currentTopic)}</strong>`);
    const currentMetaHtml = currentMetaParts.length ? currentMetaParts.join(' • ') : '';

    // Proposed tags layout
    const proposedWsHtml = proposedWorkstreams.length > 0
      ? proposedWorkstreams.map(w => `<span class="workstream-chip active-workstream-chip" style="font-size:var(--font-size-small); font-weight:600;">${escH(w)}</span>`).join(' ')
      : `<span style="color:var(--text-muted); font-size:var(--font-size-small);">${escH(noneLabel)}</span>`;

    const proposedMetaParts: string[] = [];
    if (proposedGroup) proposedMetaParts.push(`${escH(groupLabel)}: <strong>${escH(proposedGroup)}</strong>`);
    if (proposedTopic) proposedMetaParts.push(`${escH(topicLabel)}: <strong>${escH(proposedTopic)}</strong>`);
    const proposedMetaHtml = proposedMetaParts.join(' • ');

    const toggleHandlerAttr = typeof onToggle === 'function' ? '' : onAction('click', [onToggle, SELF]);

    container.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex-wrap:wrap;">
        <div style="flex:1; min-width:240px; display:flex; flex-direction:column; gap:4px;">
          <div style="display:flex; align-items:center; gap:8px; font-size:var(--font-size-small); flex-wrap:wrap;">
            <div style="display:inline-flex; align-items:center; gap:4px; color:var(--text-muted);">
              <span style="font-weight:600;">${escH(currentLabel)}:</span>
              <span style="display:inline-flex; gap:3px; align-items:center;">${currentWsHtml}</span>
              ${currentMetaHtml ? `<span style="font-size:var(--font-size-caption);">(${currentMetaHtml})</span>` : ''}
            </div>
            <span style="color:var(--accent); font-weight:700; opacity:0.8;">➔</span>
            <div style="display:inline-flex; align-items:center; gap:4px;">
              <span style="font-weight:700; color:var(--accent);">${iconHtml('tag', 12)} ${escH(proposedLabel)}:</span>
              <span style="display:inline-flex; gap:3px; align-items:center;">${proposedWsHtml}</span>
              ${proposedMetaHtml ? `<span style="font-size:var(--font-size-small); color:var(--text-muted);">(${proposedMetaHtml})</span>` : ''}
            </div>
          </div>
          ${tagChangeReason ? `<div style="font-size:var(--font-size-small); color:var(--text-muted); font-style:italic; line-height:1.3; margin-top:2px;">"${escH(tagChangeReason)}"</div>` : ''}
        </div>
        <button type="button" class="btn ${isAccepted ? 'btn-primary' : 'btn-secondary'} refactor-accept-tags-btn" style="font-size:var(--font-size-caption); padding:4px 10px; white-space:nowrap; align-self:center;" ${toggleHandlerAttr} title="${escA((typeof t === 'function' && t('dailyreview.acceptTagSuggestions')) || 'Accept Workstream & Tag suggestions')}">
          ${isAccepted ? '✓ ' + ((typeof t === 'function' && t('common.accepted')) || 'Accepted') : '+ ' + ((typeof t === 'function' && t('dailyreview.acceptTagSuggestions')) || 'Accept Suggestions')}
        </button>
      </div>
    `;

    if (typeof onToggle === 'function') {
      const btn = container.querySelector<HTMLButtonElement>('.refactor-accept-tags-btn');
      if (btn) btn.onclick = (e: MouseEvent) => onToggle(btn, e);
    }
  },

  async commitWorkstreamAndTagChanges(
    note: RefactorNoteItem | null | undefined,
    proposal: RefactorTagsBannerProposal | null | undefined,
  ): Promise<void> {
    if (!proposal) return;
    const isAccepted = proposal.acceptedTagChanges ?? this.acceptedTagChanges;
    if (!isAccepted) return;

    const targetNote = note || this.activeNote || (typeof currentNote !== 'undefined' ? currentNote : null);
    const proposedWorkstreams = Array.isArray(proposal.proposedWorkstreams) ? proposal.proposedWorkstreams : (this.proposedWorkstreams || []);
    const proposedGroup = proposal.proposedGroup || this.proposedGroup;
    const proposedTopic = proposal.proposedTopic || this.proposedTopic;

    if (Array.isArray(proposedWorkstreams) && proposedWorkstreams.length > 0) {
      for (const ws of proposedWorkstreams) {
        if (typeof assignNoteToWorkstream === 'function') {
          try { await assignNoteToWorkstream(ws); } catch (e) { console.warn('Failed to assign note to workstream', e); }
        }
      }
    }

    if (proposedGroup && typeof populateTagEditor === 'function') {
      populateTagEditor('editor-group', [proposedGroup], 'group');
      if (typeof currentNote !== 'undefined' && currentNote) changeNote(currentNote, { group_tags: [proposedGroup] });
      if (targetNote) changeNote(targetNote, { group_tags: [proposedGroup] });
    }

    if (proposedTopic && typeof populateTagEditor === 'function') {
      populateTagEditor('editor-topic', [proposedTopic], 'topic');
      if (typeof currentNote !== 'undefined' && currentNote) changeNote(currentNote, { topic_tags: [proposedTopic] });
      if (targetNote) changeNote(targetNote, { topic_tags: [proposedTopic] });
    }

    if (targetNote && Array.isArray(proposedWorkstreams) && proposedWorkstreams.length > 0) {
      changeNote(targetNote, { workstreams: [...proposedWorkstreams], workstream: proposedWorkstreams.join(', ') });
    }
  },

  popoutAuxiliaryWindow(): void {
    const note = this.activeNote || (typeof currentNote !== 'undefined' ? currentNote : null);
    if (note && lrWin().AppBridge?.noteWindow) {
      lrWin().AppBridge?.noteWindow?.open(note.id, note.path);
    }
  },

  setRefactorLockState(locked: boolean): void {
    const editor = getMainEditorElement();
    if (editor && typeof editor.setAttribute === 'function') {
      if (locked) {
        editor.setAttribute('contenteditable', 'false');
        if (editor.classList && typeof editor.classList.add === 'function') editor.classList.add('editor-locked');
      } else {
        editor.setAttribute('contenteditable', 'true');
        if (editor.classList && typeof editor.classList.remove === 'function') editor.classList.remove('editor-locked');
      }
    }
    const summaryEditor = getSummaryEditorElement();
    if (summaryEditor && typeof summaryEditor.setAttribute === 'function') {
      if (locked) {
        summaryEditor.setAttribute('contenteditable', 'false');
        if (summaryEditor.classList && typeof summaryEditor.classList.add === 'function') summaryEditor.classList.add('editor-locked');
      } else {
        summaryEditor.setAttribute('contenteditable', 'true');
        if (summaryEditor.classList && typeof summaryEditor.classList.remove === 'function') summaryEditor.classList.remove('editor-locked');
      }
    }
    noteEditorRepository.set('isRefactorLocked', Boolean(locked));

    // When calling an agent in the perfect note, the info tab can be hidden
    if (locked) {
      if (typeof metadataCollapsed !== 'undefined' && !metadataCollapsed) {
        if (typeof toggleMetadataCollapse === 'function') {
          toggleMetadataCollapse();
        } else if (typeof _applyMetadataCollapseState === 'function') {
          metadataCollapsed = true;
          _applyMetadataCollapseState();
        }
      }
    }

    const isStep1OrInactive = typeof DailyReviewController !== 'undefined' ? DailyReviewController.currentStep <= 1 : true;
    dailyReviewStoreBridge?.setButtonsDisabled?.(Boolean(locked || isStep1OrInactive), Boolean(locked));
  },

  /**
   * Shows the agent's progress: in the proposals modal while it is open, else in the note editor
   * (both rendered by React from `progress`).
   */
  updateRefactorProgress(
    pct: number | false | null,
    statusMsg?: string,
    thinkingText = '',
    customTitle: string | null = null,
  ): void {
    const isModalVisible = !!refactorUIGet('isProposalsOpen');

    if (pct === false || pct === null) {
      refactorUISet('progress', null);
      return;
    }

    const clampedPct = Math.max(0, Math.min(100, Math.round(pct)));
    const titleText = customTitle || t('refactor.refactoringInProgress') || "Restructuration en cours par l'IA (Perfect Note)...";

    let thinkingHtml = '';
    if (!isModalVisible && thinkingText && String(thinkingText).trim()) {
      thinkingHtml = (typeof LLMService !== 'undefined' && typeof LLMService.renderThinkingAccordionHTML === 'function')
        ? LLMService.renderThinkingAccordionHTML(thinkingText, {
            isOpen: false,
            title: t('chat.thinkingProcess') || 'Thought process'
          })
        : escH(String(thinkingText));
    }
    const previous = refactorUIGet('progress');
    refactorUISet('progress', {
      pct: clampedPct,
      title: titleText,
      status: statusMsg || (previous && previous.status) || '',
      thinkingHtml,
    });
  },

  cancelRefactor(): void {
    if (this.currentAbortController) {
      try {
        this.currentAbortController.abort();
      } catch {}
    }
    if (typeof currentNote !== 'undefined' && currentNote) {
      const activeAiState = typeof getAiState === 'function' ? getAiState(currentNote) : null;
      if (activeAiState && activeAiState.controller) {
        try { activeAiState.controller.abort(); } catch {}
      }
    }
    this.closeClarificationsModal();
    this.closeProposalsModal();
    this.setRefactorLockState(false);
    this.updateRefactorProgress(false);
    if (typeof setAiActionState === 'function') {
      setAiActionState('idle');
    }
    toast(t('refactor.generationStopped') || 'Generation stopped.');
  },

  async startRefactor(note: RefactorNoteItem | null | undefined = currentNote): Promise<void> {
    if (!LLMService.isEnabled()) {
      toast(llmText('llm.disabledToast', 'Local LLM is disabled. Enable it in Preferences first.'), true);
      return;
    }
    if (!note) {
      toast(llmText('llm.noActiveNote', 'No active note to analyze.'), true);
      return;
    }

    const editor = getMainEditorElement();
    this.originalHtmlSnapshot = editor ? editor.innerHTML : '';
    this.originalHtml = this.originalHtmlSnapshot;
    this.activeNote = note;
    this.activeNoteContent = getCleanEditorText();
    if (!this.activeNoteContent || this.activeNoteContent.trim().length < 3) {
      toast(t('refactor.noteTooShort') || 'Note is too short to refactor.', true);
      return;
    }

    const currentUserName = (typeof settings !== 'undefined' && settings && settings.username) ? settings.username : (typeof getDefaultMeLabel === 'function' ? getDefaultMeLabel() : 'Me');

    this.activeTab = null;
    this.proposalA = '';
    this.proposalB = '';
    this.proposalC = '';
    this.proposalActionsA = null;
    this.proposalActionsB = null;
    this.proposalActionsC = null;
    this.meetingSummary = '';
    this.meetingSummaryA = '';
    this.meetingSummaryB = '';
    this.meetingSummaryC = '';
    this.scratchpad = '';
    this.scratchpadLog = [];
    this.topicMemories = [];
    this.proposedTopicSplits = [];
    this.clarificationQuestions = [];
    this.clarificationAnswers = {};

    refactorUISet('feedbackText', '');
    this.toggleFeedbackDrawer(false);

    // The proposal itself stays a rich text area that the browser edits.
    const pEl = getRefactorProposalHtmlElement();
    if (pEl) pEl.innerHTML = '';

    refactorUISet('isOptionCAvailable', false);

    if (this.currentAbortController) {
      this.currentAbortController.abort();
    }
    this.currentAbortController = new AbortController();

    this.setRefactorLockState(true);
    if (typeof setAiActionState === 'function') {
      setAiActionState('refactoring');
    }
    this.updateRefactorProgress(15, t('refactor.stepIngest') || 'Analyse de la note et contexte...');

    try {
      toast(`${t('refactor.refactoringInProgress') || 'Analyzing note...'}`);
      const result = await LLMService.runRefactorAgentLoop(note, this.activeNoteContent, {
        noteHtml: this.originalHtmlSnapshot || note?.content || '',
        controller: this.currentAbortController,
        onProgress: (pct: number, msg: string) => this.updateRefactorProgress(pct, msg)
      });

      if (result.status === 'clarifications_needed') {
        this.scratchpad = result.scratchpad;
        this.scratchpadLog = result.scratchpadLog;
        this.topicMemories = result.topicMemories;
        this.showClarificationsModal(result.questions);
      } else if (result.status === 'proposals_ready') {
        const rawA = cleanProposalHtml(result.proposalA);
        const rawB = cleanProposalHtml(result.proposalB);
        const hasImagesA = (this.originalHtmlSnapshot && (this.originalHtmlSnapshot.includes('<img') || this.originalHtmlSnapshot.includes('NIMGTK') || this.originalHtmlSnapshot.includes('!['))) || /\[\s*IMAGE[_\s]\d+/i.test(rawA);
        const hasImagesB = (this.originalHtmlSnapshot && (this.originalHtmlSnapshot.includes('<img') || this.originalHtmlSnapshot.includes('NIMGTK') || this.originalHtmlSnapshot.includes('!['))) || /\[\s*IMAGE[_\s]\d+/i.test(rawB);
        this.proposalA = hasImagesA
          ? restoreOriginalImagesToProposal(this.originalHtmlSnapshot, rawA)
          : rawA;
        this.proposalB = hasImagesB
          ? restoreOriginalImagesToProposal(this.originalHtmlSnapshot, rawB)
          : rawB;
        this.meetingSummary = cleanMeetingSummaryHtml(result.meetingSummary || '', currentUserName);
        this.meetingSummaryA = cleanMeetingSummaryHtml(result.meetingSummaryA || this.meetingSummary, currentUserName);
        this.meetingSummaryB = cleanMeetingSummaryHtml(result.meetingSummaryB || this.meetingSummary, currentUserName);
        this.meetingSummaryC = '';
        this.proposalActionsA = extractProposedActionsFromProposal(this.proposalA, { proposed_decisions: result.proposedDecisionsA, proposed_todos: result.proposedTodosA, proposed_colleague_links: result.proposedColleaguesA, proposed_note_links: result.proposedNotesA });
        this.proposalActionsB = extractProposedActionsFromProposal(this.proposalB, { proposed_decisions: result.proposedDecisionsB, proposed_todos: result.proposedTodosB, proposed_colleague_links: result.proposedColleaguesB, proposed_note_links: result.proposedNotesB });
        this.scratchpad = result.scratchpad;
        this.scratchpadLog = result.scratchpadLog;
        this.topicMemories = result.topicMemories;
        this.proposedWorkstreams = result.proposedWorkstreams || [];
        this.proposedGroup = result.proposedGroup || null;
        this.proposedTopic = result.proposedTopic || null;
        this.tagChangeReason = result.tagChangeReason || '';
        this.acceptedTagChanges = false;
        this._presentProposals(note);
      }
    } catch (err: unknown) {
      if (err && typeof err === 'object' && 'name' in err && (err as { name?: unknown }).name === 'AbortError') {
        toast(t('refactor.generationStopped') || 'Generation stopped.');
        if (typeof setAiActionState === 'function') setAiActionState('idle');
        return;
      }
      console.error('Refactor failed', err);
      const msg = err instanceof Error ? err.message : String(err ?? '');
      toast(t('refactor.failed', { message: msg }), true);
      if (typeof setAiActionState === 'function') setAiActionState('idle');
    } finally {
      const isModalActive = !!refactorUIGet('isProposalsOpen') || !!refactorUIGet('isClarificationsOpen');
      if (!isModalActive) {
        this.setRefactorLockState(false);
      }
      this.updateRefactorProgress(false);
    }
  },

  _presentProposals(note?: RefactorNoteItem | null): void {
    const targetNote = note || this.activeNote || (typeof currentNote !== 'undefined' ? currentNote : null);
    const isInsideDailyReview = typeof DailyReviewController !== 'undefined' &&
                                DailyReviewController.active &&
                                DailyReviewController.currentStep === 3 &&
                                targetNote?.path;
    if (isInsideDailyReview && targetNote?.path) {
      if (!DailyReviewController.noteProposals) DailyReviewController.noteProposals = {};
      DailyReviewController.noteProposals[targetNote.path] = {
        status: 'ready',
        note: targetNote,
        originalHtml: this.originalHtmlSnapshot || targetNote.content || '',
        originalHtmlSnapshot: this.originalHtmlSnapshot || targetNote.content || '',
        proposalA: this.proposalA,
        proposalB: this.proposalB,
        proposalC: this.proposalC || '',
        proposalActionsA: this.proposalActionsA,
        proposalActionsB: this.proposalActionsB,
        proposalActionsC: this.proposalActionsC || null,
        meetingSummary: this.meetingSummary,
        meetingSummaryA: this.meetingSummaryA,
        meetingSummaryB: this.meetingSummaryB,
        meetingSummaryC: this.meetingSummaryC || '',
        scratchpad: this.scratchpad,
        scratchpadLog: this.scratchpadLog,
        topicMemories: this.topicMemories,
        proposedWorkstreams: this.proposedWorkstreams,
        proposedGroup: this.proposedGroup,
        proposedTopic: this.proposedTopic,
        tagChangeReason: this.tagChangeReason,
        acceptedTagChanges: this.acceptedTagChanges || false,
        questions: this.clarificationQuestions || [],
        activeTab: 'A'
      };
      if (typeof DailyReviewController.renderStep3ListBadges === 'function') {
        DailyReviewController.renderStep3ListBadges();
      }
      if (typeof DailyReviewController.renderIntegratedProposalView === 'function') {
        DailyReviewController.renderIntegratedProposalView(targetNote.path);
      }
    } else {
      this.showProposalsModal();
    }
  },

  showClarificationsModal(questions: RefactorClarificationQuestion[] | undefined): void {
    this.clarificationQuestions = Array.isArray(questions) ? questions : [];
    const bridge = refactorModalStoreBridge;

    if (bridge && typeof bridge.syncClarificationQuestions === 'function') {
      bridge.syncClarificationQuestions(
        this.clarificationQuestions
          .filter(Boolean)
          .map((q, idx) => ({
            id: q.id || `q_${idx}`,
            question: q.question || '',
            context: q.context || '',
          })),
      );
    }

    refactorUISet('clarificationAnswers', {});
    refactorUISet('isClarificationsOpen', true);
    this._bindModalKeys('clarifications', () => { void this.submitClarifications(); });
  },

  closeClarificationsModal(): void {
    refactorUISet('isClarificationsOpen', false);
    this._unbindModalKeys();
    if (!refactorUIGet('isProposalsOpen')) {
      this.setRefactorLockState(false);
    }
  },

  async submitClarifications(): Promise<void> {
    const answers: Record<string, string> = {};
    Object.entries(refactorUIGet('clarificationAnswers') || {}).forEach(([qId, value]) => {
      const val = String(value || '').trim();
      if (qId && val) answers[qId] = val;
    });

    this.closeClarificationsModal();
    toast(`${t('refactor.refactoringInProgress') || 'Refactoring with your answers...'}`);

    this.setRefactorLockState(true);
    if (typeof setAiActionState === 'function') {
      setAiActionState('refactoring');
    }
    this.updateRefactorProgress(35, t('refactor.stepScratchpad') || 'Intégration des réponses...');

    const currentUserName = (typeof settings !== 'undefined' && settings && settings.username) ? settings.username : (typeof getDefaultMeLabel === 'function' ? getDefaultMeLabel() : 'Me');
    this.currentAbortController = new AbortController();
    try {
      const result = await LLMService.runRefactorAgentLoop(this.activeNote, this.activeNoteContent, {
        noteHtml: this.originalHtmlSnapshot || this.activeNote?.content || '',
        controller: this.currentAbortController,
        initialScratchpad: this.scratchpad,
        initialLog: this.scratchpadLog,
        clarificationAnswers: answers,
        skipClarifications: true,
        onProgress: (pct: number, msg: string) => this.updateRefactorProgress(pct, msg)
      });

      this.proposalA = cleanProposalHtml(result.proposalA);
      this.proposalB = cleanProposalHtml(result.proposalB);
      this.meetingSummary = cleanMeetingSummaryHtml(result.meetingSummary || '', currentUserName);
      this.meetingSummaryA = cleanMeetingSummaryHtml(result.meetingSummaryA || this.meetingSummary, currentUserName);
      this.meetingSummaryB = cleanMeetingSummaryHtml(result.meetingSummaryB || this.meetingSummary, currentUserName);
      this.meetingSummaryC = '';
      this.proposalActionsA = extractProposedActionsFromProposal(this.proposalA, { proposed_decisions: result.proposedDecisionsA, proposed_todos: result.proposedTodosA, proposed_colleague_links: result.proposedColleaguesA, proposed_note_links: result.proposedNotesA });
      this.proposalActionsB = extractProposedActionsFromProposal(this.proposalB, { proposed_decisions: result.proposedDecisionsB, proposed_todos: result.proposedTodosB, proposed_colleague_links: result.proposedColleaguesB, proposed_note_links: result.proposedNotesB });
      this.scratchpad = result.scratchpad;
      this.scratchpadLog = result.scratchpadLog;
      this.topicMemories = result.topicMemories;
      this.proposedWorkstreams = result.proposedWorkstreams || [];
      this.proposedGroup = result.proposedGroup || null;
      this.proposedTopic = result.proposedTopic || null;
      this.tagChangeReason = result.tagChangeReason || '';
      this.acceptedTagChanges = false;
      this._presentProposals(this.activeNote);
    } catch (err: unknown) {
      if (err && typeof err === 'object' && 'name' in err && (err as { name?: unknown }).name === 'AbortError') return;
      console.error('Error submitting clarifications', err);
      const msg = err instanceof Error ? err.message : String(err ?? '');
      toast(t('refactor.failed', { message: msg }), true);
    } finally {
      this.setRefactorLockState(false);
      this.updateRefactorProgress(false);
      if (typeof setAiActionState === 'function') {
        setAiActionState('idle');
      }
    }
  },

  async skipClarifications(): Promise<void> {
    this.closeClarificationsModal();
    toast(`${t('refactor.refactoringInProgress') || 'Refactoring directly...'}`);

    this.setRefactorLockState(true);
    if (typeof setAiActionState === 'function') {
      setAiActionState('refactoring');
    }
    this.updateRefactorProgress(35, t('refactor.stepScratchpad') || 'Finalisation directe...');

    const currentUserName = (typeof settings !== 'undefined' && settings && settings.username) ? settings.username : (typeof getDefaultMeLabel === 'function' ? getDefaultMeLabel() : 'Me');
    this.currentAbortController = new AbortController();
    try {
      const result = await LLMService.runRefactorAgentLoop(this.activeNote, this.activeNoteContent, {
        noteHtml: this.originalHtmlSnapshot || this.activeNote?.content || '',
        controller: this.currentAbortController,
        initialScratchpad: this.scratchpad,
        initialLog: this.scratchpadLog,
        skipClarifications: true,
        onProgress: (pct: number, msg: string) => this.updateRefactorProgress(pct, msg)
      });

      this.proposalA = cleanProposalHtml(result.proposalA);
      this.proposalB = cleanProposalHtml(result.proposalB);
      this.meetingSummary = cleanMeetingSummaryHtml(result.meetingSummary || '', currentUserName);
      this.meetingSummaryA = cleanMeetingSummaryHtml(result.meetingSummaryA || this.meetingSummary, currentUserName);
      this.meetingSummaryB = cleanMeetingSummaryHtml(result.meetingSummaryB || this.meetingSummary, currentUserName);
      this.meetingSummaryC = '';
      this.proposalActionsA = extractProposedActionsFromProposal(this.proposalA, { proposed_decisions: result.proposedDecisionsA, proposed_todos: result.proposedTodosA, proposed_colleague_links: result.proposedColleaguesA, proposed_note_links: result.proposedNotesA });
      this.proposalActionsB = extractProposedActionsFromProposal(this.proposalB, { proposed_decisions: result.proposedDecisionsB, proposed_todos: result.proposedTodosB, proposed_colleague_links: result.proposedColleaguesB, proposed_note_links: result.proposedNotesB });
      this.scratchpad = result.scratchpad;
      this.scratchpadLog = result.scratchpadLog;
      this.topicMemories = result.topicMemories;
      this.proposedWorkstreams = result.proposedWorkstreams || [];
      this.proposedGroup = result.proposedGroup || null;
      this.proposedTopic = result.proposedTopic || null;
      this.tagChangeReason = result.tagChangeReason || '';
      this.acceptedTagChanges = false;
      this._presentProposals(this.activeNote);
    } catch (err: unknown) {
      if (err && typeof err === 'object' && 'name' in err && (err as { name?: unknown }).name === 'AbortError') return;
      console.error('Error skipping clarifications', err);
      const msg = err instanceof Error ? err.message : String(err ?? '');
      toast(t('refactor.failed', { message: msg }), true);
    } finally {
      this.setRefactorLockState(false);
      this.updateRefactorProgress(false);
      if (typeof setAiActionState === 'function') {
        setAiActionState('idle');
      }
    }
  },

  showProposalsModal(): void {
    const refactorBridge = refactorModalStoreBridge;

    // Set topic memory badge
    if (refactorBridge && typeof refactorBridge.syncTopicMemoryNames === 'function') {
      refactorBridge.syncTopicMemoryNames(
        this.topicMemories && this.topicMemories.length > 0
          ? this.topicMemories.map(m => m.topicName || m.majorTopic || '').filter(Boolean).join(', ')
          : null,
      );
    }

    // Render Proposed Workstream & Tags Recommendations Banner
    this._syncModalTagsBanner(this.activeNote, this, this.acceptedTagChanges);

    // Render New Topic Split Callout Banner if detected
    if (refactorBridge && typeof refactorBridge.syncTopicSplits === 'function') {
      refactorBridge.syncTopicSplits(
        this.proposedTopicSplits && this.proposedTopicSplits.length > 0
          ? this.proposedTopicSplits
              .filter((s): s is RefactorTopicSplit & { topicName: string } => Boolean(s && s.topicName))
              .map(s => ({
                topicName: s.topicName,
                initialSummary: s.initialSummary || '',
                reason: s.reason || '',
              }))
          : null,
      );
    }

    refactorUISet('isOptionCAvailable', !!this.proposalC);

    const previewPane = getRefactorPreviewPaneElement() as (HTMLElement & { _boundRefactorInput?: boolean }) | null;
    if (previewPane && !previewPane._boundRefactorInput) {
      previewPane._boundRefactorInput = true;
      previewPane.addEventListener('input', () => {
        if (this.hasUserEditedTab && this.activeTab && this.activeTab !== 'scratchpad') {
          this.hasUserEditedTab[this.activeTab] = true;
        }
        const htmlContainer = getRefactorProposalHtmlElement();
        const html = htmlContainer ? htmlContainer.innerHTML : previewPane.innerHTML;
        if (this.activeTab === 'A') this.proposalA = html;
        else if (this.activeTab === 'B') this.proposalB = html;
        else if (this.activeTab === 'C') this.proposalC = html;
        else if (this.activeTab === 'original') this.originalHtml = html;
        this.updateReperfectButtonState();
      });
      if (typeof attachRichTextShortcutsAndToolbar === 'function') {
        attachRichTextShortcutsAndToolbar(previewPane);
      }
    }

    this.hasUserEditedTab = {
      A: false,
      B: false,
      C: false,
      original: false
    };

    this.tabBaselineHtml = {
      A: this.proposalA || '',
      B: this.proposalB || '',
      C: this.proposalC || '',
      original: this.originalHtmlSnapshot || ''
    };

    this.activeTab = null;
    this.toggleFeedbackDrawer(false);
    this.switchTab('A');
    refactorUISet('isProposalsOpen', true);
    this._bindModalKeys('proposals', () => { void this.applyCurrentProposal(); });
  },

  async confirmCreateTopicSplit(topicName: string, initialSummary?: string): Promise<void> {
    if (!topicName || typeof saveMajorTopicMemory !== 'function') return;
    await saveMajorTopicMemory(topicName, {
      summary: initialSummary || `${t('refactor.workstreamCreatedFromNote') || 'Workstream created from note'} "${this.activeNote?.title || 'Note'}"`,
      status: 'active',
      lastNoteId: this.activeNote?.id || '',
      lastNoteTitle: this.activeNote?.title || ''
    });
    toast(`${t('refactor.topicMemoryCreated') || 'Workstream Memory created'}: "${topicName}"`);
    this.proposedTopicSplits = (this.proposedTopicSplits || []).filter(s => s.topicName !== topicName);
    this.showProposalsModal();
  },

  async reperfectWithEdits(): Promise<void> {
    const htmlContainer = getRefactorProposalHtmlElement() || getRefactorPreviewPaneElement();
    const editedHtml = htmlContainer ? htmlContainer.innerHTML : '';
    if (!editedHtml || !editedHtml.trim()) {
      toast(t('refactor.noProposalSelected') || 'No content to refine.', true);
      return;
    }

    const feedback = String(refactorUIGet('feedbackText') || '').trim();

    refactorUISet('busyAction', 'reperfect');

    toast(`${t('refactor.refiningAmended') || 'Re-perfecting proposal with your edits...'}`);
    this.setRefactorLockState(true);
    this.updateRefactorProgress(45, t('refactor.refiningAmended') || 'Re-perfecting proposal with your edits...');

    const currentUserName = (typeof settings !== 'undefined' && settings && settings.username) ? settings.username : (typeof getDefaultMeLabel === 'function' ? getDefaultMeLabel() : 'Me');
    if (this.currentAbortController) this.currentAbortController.abort();
    this.currentAbortController = new AbortController();

    try {
      const result = await LLMService.refineAmendedProposal(
        this.activeNote,
        this.activeNoteContent,
        editedHtml,
        feedback,
        { controller: this.currentAbortController }
      );

      this.proposalC = cleanProposalHtml(result.proposalC);
      this.meetingSummaryC = cleanMeetingSummaryHtml(result.meetingSummary || this.meetingSummary, currentUserName);
      this.proposalActionsC = extractProposedActionsFromProposal(this.proposalC, { proposed_decisions: result.proposedDecisions, proposed_todos: result.proposedTodos, proposed_colleague_links: result.proposedColleagues, proposed_note_links: result.proposedNotes });
      this.scratchpadLog.push({ step: this.scratchpadLog.length + 1, title: t('refactor.stepReperfect') || 'Proposal Re-perfected', content: 'Incorporated direct user manual edits and feedback.' });

      if (this.tabBaselineHtml) {
        this.tabBaselineHtml.C = this.proposalC;
      }
      if (this.hasUserEditedTab) {
        this.hasUserEditedTab.C = false;
      }

      refactorUISet('isOptionCAvailable', true);

      this.toggleFeedbackDrawer(false);
      this.switchTab('C');
      toast(t('refactor.reperfectReady') || 'Proposal re-perfected with edits!');
    } catch (err: unknown) {
      if (err && typeof err === 'object' && 'name' in err && (err as { name?: unknown }).name === 'AbortError') return;
      console.error('Failed to re-perfect proposal', err);
      const msg = err instanceof Error ? err.message : String(err ?? '');
      toast(`${t('common.error') || 'Error'}: ${msg}`, true);
    } finally {
      this.setRefactorLockState(false);
      this.updateRefactorProgress(false);
      refactorUISet('busyAction', null);
      this.updateReperfectButtonState();
    }
  },

  closeProposalsModal(): void {
    if (this.currentAbortController) {
      try { this.currentAbortController.abort(); } catch {}
    }
    this._unbindModalKeys();
    refactorUISet('isProposalsOpen', false);
    refactorUISet('feedbackText', '');
    this.toggleFeedbackDrawer(false);
    this.proposalC = '';
    this.proposalActionsC = null;
    this.meetingSummary = '';
    this.meetingSummaryA = '';
    this.meetingSummaryB = '';
    this.meetingSummaryC = '';
    this.hasUserEditedTab = { A: false, B: false, C: false, original: false };
    refactorUISet('isOptionCAvailable', false);

    const pEl = getRefactorProposalHtmlElement();
    if (pEl) pEl.innerHTML = '';
    this.activeTab = null;
    refactorUISet('activeTab', null);
    refactorUISet('isPreviewVisible', false);
    refactorUISet('isTabEdited', false);
    refactorUISet('actionsReview', null);
    this.setRefactorLockState(false);
    if (typeof setAiActionState === 'function') {
      setAiActionState('idle');
    }
  },

  /**
   * Keyboard shortcuts of the open modal: Ctrl+Enter, and the tab keys of the proposals modal.
   * The modal itself closes on Escape and on a click on its backdrop (see RefactorModals.tsx).
   */
  _bindModalKeys(kind: 'clarifications' | 'proposals', onCtrlEnter: () => void): void {
    this._unbindModalKeys();
    this._boundKeyHandler = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return; // e.g. Ctrl+Enter in a clarification answer submits once
      const target = e.target as HTMLElement | null;
      const isEditing = Boolean(target?.isContentEditable || (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)));

      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        if (onCtrlEnter) onCtrlEnter();
      } else if (kind === 'proposals' && !isEditing) {
        if (e.key === '1' || e.key === 'a' || e.key === 'A') {
          this.switchTab('A');
        } else if (e.key === '2' || e.key === 'b' || e.key === 'B') {
          this.switchTab('B');
        } else if ((e.key === '3' || e.key === 'c' || e.key === 'C') && this.proposalC) {
          this.switchTab('C');
        } else if (e.key === '0' || e.key === 'o' || e.key === 'O') {
          this.switchTab('original');
        } else if (e.key === 's' || e.key === 'S') {
          this.switchTab('scratchpad');
        }
      }
    };
    window.addEventListener('keydown', this._boundKeyHandler);
  },

  _unbindModalKeys(): void {
    if (this._boundKeyHandler) {
      window.removeEventListener('keydown', this._boundKeyHandler);
      this._boundKeyHandler = null;
    }
  },

  isCurrentTabEdited(): boolean {
    if (!this.activeTab || this.activeTab === 'scratchpad') return false;
    if (!this.hasUserEditedTab || !this.hasUserEditedTab[this.activeTab]) return false;
    const currentContainer = getRefactorProposalHtmlElement() || getRefactorPreviewPaneElement();
    const currentHtml = currentContainer ? currentContainer.innerHTML : '';
    let baseline = '';
    if (this.tabBaselineHtml && typeof this.tabBaselineHtml === 'object') {
      baseline = this.tabBaselineHtml[this.activeTab] || '';
    }
    return (currentHtml || '').trim() !== (baseline || '').trim();
  },

  /** "Re-perfect with Edits" shows, and "Keep Original" becomes "Apply Original", once the shown tab is edited. */
  updateReperfectButtonState(): void {
    refactorUISet('isTabEdited', this.activeTab !== 'scratchpad' && this.isCurrentTabEdited());
  },

  switchTab(tabKey: RefactorTabKey): void {
    // Preserve any manual edits made to the current preview HTML before switching
    const currentHtmlContainer = getRefactorProposalHtmlElement() || getRefactorPreviewPaneElement();
    if (currentHtmlContainer && this.activeTab && this.activeTab !== 'scratchpad') {
      if (this.activeTab === 'A') this.proposalA = currentHtmlContainer.innerHTML;
      else if (this.activeTab === 'B') this.proposalB = currentHtmlContainer.innerHTML;
      else if (this.activeTab === 'C') this.proposalC = currentHtmlContainer.innerHTML;
      else if (this.activeTab === 'original') this.originalHtml = currentHtmlContainer.innerHTML;
    }

    this.activeTab = tabKey;
    refactorUISet('activeTab', tabKey);
    refactorUISet('isPreviewVisible', tabKey !== 'scratchpad');

    const previewPane = getRefactorPreviewPaneElement();

    if (tabKey === 'scratchpad') {
      refactorUISet('tabMetrics', null);
      this.updateReperfectButtonState();
      this.renderScratchpadView();
    } else {
      let html = '';
      if (tabKey === 'A') {
        html = this.proposalA;
      } else if (tabKey === 'B') {
        html = this.proposalB;
      } else if (tabKey === 'C') {
        html = this.proposalC;
      } else if (tabKey === 'original') {
        html = this.originalHtml !== undefined && this.originalHtml !== null ? this.originalHtml : this.originalHtmlSnapshot;
      }

      // Populate HTML into container
      const htmlContainer = getRefactorProposalHtmlElement();
      if (htmlContainer) {
        html = sanitizeAiHtml(html, this.originalHtmlSnapshot || '');
        const syncResolved = (typeof resolveNoteImagesSync === 'function') ? resolveNoteImagesSync(html) : html;
        htmlContainer.innerHTML = (typeof sanitizeHTML === 'function') ? sanitizeHTML(syncResolved) : syncResolved;

        // If user hasn't edited this tab, establish exact DOM baseline
        if (!this.hasUserEditedTab?.[tabKey] && this.tabBaselineHtml) {
          this.tabBaselineHtml[tabKey] = htmlContainer.innerHTML;
        }

        if (typeof resolveNoteImages === 'function' && html && html.includes('_assets/')) {
          resolveNoteImages(html).then(resolved => {
            if (htmlContainer && this.activeTab === tabKey) {
              htmlContainer.innerHTML = resolved;
              if (!this.hasUserEditedTab?.[tabKey] && this.tabBaselineHtml) {
                this.tabBaselineHtml[tabKey] = resolved;
              }
              if (typeof setupUncertaintyHoverCards === 'function') {
                setupUncertaintyHoverCards(previewPane || htmlContainer);
              }
            }
          });
        }
      }

      this.updateReperfectButtonState();

      // Compute word count comparison metrics
      const rawWords = (this.activeNoteContent || '').trim().split(/\s+/).filter(Boolean).length;
      const strippedProposal = (html || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
      const proposalWords = strippedProposal ? strippedProposal.split(' ').filter(Boolean).length : 0;
      const diffPercent = rawWords > 0 ? Math.round(((proposalWords - rawWords) / rawWords) * 100) : 0;
      const readMin = Math.max(1, Math.round(proposalWords / 200));
      refactorUISet('tabMetrics', { words: proposalWords, diffPercent, readMinutes: readMin });

      if (typeof setupUncertaintyHoverCards === 'function') {
        setupUncertaintyHoverCards(previewPane || htmlContainer);
      }

      this.renderActionsReviewPanel(tabKey);
    }
  },

  /** The proposed decisions, todos and links under the proposal, which the user reviews before applying. */
  renderActionsReviewPanel(tabKey: RefactorTabKey): void {
    if (tabKey === 'original' || tabKey === 'scratchpad') {
      refactorUISet('actionsReview', null);
      return;
    }

    let actions: RefactorProposalActions | null = null;
    if (tabKey === 'A') actions = this.proposalActionsA;
    else if (tabKey === 'B') actions = this.proposalActionsB;
    else if (tabKey === 'C') actions = this.proposalActionsC;

    if (!actions) {
      const html = tabKey === 'A' ? this.proposalA : (tabKey === 'B' ? this.proposalB : this.proposalC);
      actions = extractProposedActionsFromProposal(html);
      if (tabKey === 'A') this.proposalActionsA = actions;
      else if (tabKey === 'B') this.proposalActionsB = actions;
      else if (tabKey === 'C') this.proposalActionsC = actions;
    }

    const { decisions = [], todos = [], colleagues = [], notes = [] } = actions || {};

    if (decisions.length === 0 && todos.length === 0 && colleagues.length === 0 && notes.length === 0) {
      refactorUISet('actionsReview', null);
      return;
    }

    // As in a select without a matching option, an unknown level becomes the first one.
    const toLevel = (value: string | undefined): string => (value && ['High', 'Medium', 'Low'].includes(value) ? value : 'High');
    this._actionsReviewId = (this._actionsReviewId || 0) + 1;
    refactorUISet('actionsReview', {
      id: this._actionsReviewId, // new rows (and owner pickers) for each list, also on the same tab
      tabKey,
      decisions: decisions.map(dec => ({ text: dec.text || '', checked: true })),
      todos: todos.map(todo => ({
        title: todo.title || '',
        importance: toLevel(todo.importance || todo.priority || 'Medium'),
        urgency: toLevel(todo.urgency || 'Medium'),
        owner: (typeof resolveColleagueId === 'function')
          ? (resolveColleagueId(todo.owner, { allowCreate: false, allowMe: true }) || 'me')
          : (todo.owner || 'me'),
        checked: true,
      })),
      colleagues: colleagues.map(c => String((typeof c === 'string' ? c : c?.name) || '').replace(/^@/, '')).filter(Boolean),
      notes: notes.map(n => String((typeof n === 'string' ? n : n?.title) || '')).filter(Boolean),
    });
  },

  renderScratchpadView(): void {
    const bridge = refactorModalStoreBridge;
    if (bridge && typeof bridge.syncScratchpad === 'function') {
      const thinkingHtml =
        this.scratchpad && typeof LLMService !== 'undefined' && typeof LLMService.renderThinkingAccordionHTML === 'function'
          ? LLMService.renderThinkingAccordionHTML(this.scratchpad, { isOpen: true, title: t('chat.thinkingProcess') || 'Thought Process' })
          : '';
      const topicMemories = Array.isArray(this.topicMemories)
        ? this.topicMemories.filter(Boolean).map(tm => ({
            majorTopic: tm.majorTopic || '',
            summary: tm.summary || '',
            keyFactsText: Array.isArray(tm.keyFacts)
              ? tm.keyFacts.map(f => (typeof f === 'string' ? f : JSON.stringify(f))).join(' • ')
              : '',
          }))
        : [];
      const logs = Array.isArray(this.scratchpadLog)
        ? this.scratchpadLog.filter(Boolean).map(log => ({
            step: log.step,
            title: log.title || '',
            content: typeof log.content === 'string' ? log.content : JSON.stringify(log.content, null, 2),
          }))
        : [];
      bridge.syncScratchpad({
        thinkingHtml,
        topicMemories,
        logs,
        rawScratchpad: this.scratchpad || '',
      });
    }
  },

  copyScratchpadBuffer(): void {
    if (!this.scratchpad) return;
    navigator.clipboard.writeText(this.scratchpad).then(() => {
      toast(t('common.copied'));
    }).catch(err => {
      console.error('Failed copying scratchpad', err);
    });
  },

  copyCurrentProposal(): void {
    const htmlContainer = getRefactorProposalHtmlElement();
    const html = htmlContainer ? htmlContainer.innerHTML : (this.activeTab === 'A' ? this.proposalA : (this.activeTab === 'B' ? this.proposalB : this.proposalC));
    if (!html) return;

    if (navigator.clipboard && navigator.clipboard.write) {
      const blob = new Blob([html], { type: 'text/html' });
      const textBlob = new Blob([stripCaptionHtml(html)], { type: 'text/plain' });
      const item = new ClipboardItem({ 'text/html': blob, 'text/plain': textBlob });
      navigator.clipboard.write([item]).then(() => {
        toast(t('common.copied') || 'Proposal copied to clipboard!');
      }).catch(() => {
        void navigator.clipboard.writeText(html);
        toast(t('common.copied') || 'Proposal copied to clipboard!');
      });
    } else if (navigator.clipboard && navigator.clipboard.writeText) {
      void navigator.clipboard.writeText(html);
      toast(t('common.copied') || 'Proposal copied to clipboard!');
    }
  },

  toggleFeedbackDrawer(show?: boolean): void {
    const isOpen = show === undefined ? !refactorUIGet('isFeedbackDrawerOpen') : !!show;
    refactorUISet('isFeedbackDrawerOpen', isOpen);
  },

  onFeedbackPresetSelected(presetValue: string): void {
    if (!presetValue) return;
    const current = String(refactorUIGet('feedbackText') || '').trim();
    if (!current) {
      refactorUISet('feedbackText', presetValue);
    } else if (!current.includes(presetValue)) {
      refactorUISet('feedbackText', `${current}, ${presetValue}`);
    }
  },

  async generateOptionC(): Promise<void> {
    const feedback = String(refactorUIGet('feedbackText') || '').trim();
    if (!feedback) {
      toast(t('refactor.enterFeedbackPrompt') || 'Please enter some feedback or select guidance chips.', true);
      return;
    }

    refactorUISet('busyAction', 'optionC');

    if (this.currentAbortController) {
      this.currentAbortController.abort();
    }
    this.currentAbortController = new AbortController();

    this.setRefactorLockState(true);
    this.updateRefactorProgress(40, t('refactor.generatingOptionC') || 'Generating Option C...');

    const currentUserName = (typeof settings !== 'undefined' && settings && settings.username) ? settings.username : (typeof getDefaultMeLabel === 'function' ? getDefaultMeLabel() : 'Me');
    try {
      toast(`${t('refactor.refactoringInProgress') || 'Generating Option C...'}`);
      const result = await LLMService.generateOptionCWithFeedback(
        this.activeNote,
        this.activeNoteContent,
        this.scratchpad,
        feedback,
        { controller: this.currentAbortController }
      );

      const rawC = cleanProposalHtml(result.proposalC);
      const hasImagesC = (this.originalHtmlSnapshot && (this.originalHtmlSnapshot.includes('<img') || this.originalHtmlSnapshot.includes('NIMGTK') || this.originalHtmlSnapshot.includes('!['))) || /\[\s*IMAGE[_\s]\d+/i.test(rawC);
      this.proposalC = hasImagesC
        ? restoreOriginalImagesToProposal(this.originalHtmlSnapshot, rawC)
        : rawC;
      this.meetingSummaryC = cleanMeetingSummaryHtml(result.meetingSummary || this.meetingSummary, currentUserName);
      this.proposalActionsC = extractProposedActionsFromProposal(this.proposalC, { proposed_decisions: result.proposedDecisions, proposed_todos: result.proposedTodos, proposed_colleague_links: result.proposedColleagues, proposed_note_links: result.proposedNotes });
      this.scratchpadLog.push({ step: this.scratchpadLog.length + 1, title: t('refactor.stepOptionC') || 'Option C Generated', content: `Generated custom proposal based on feedback: "${feedback}"` });

      if (this.tabBaselineHtml) {
        this.tabBaselineHtml.C = this.proposalC;
      }

      refactorUISet('isOptionCAvailable', true);

      this.toggleFeedbackDrawer(false);
      refactorUISet('feedbackText', '');
      this.switchTab('C');
      toast(t('refactor.optionCReady'));
    } catch (err: unknown) {
      if (err && typeof err === 'object' && 'name' in err && (err as { name?: unknown }).name === 'AbortError') return;
      console.error('Failed generating Option C', err);
      const msg = err instanceof Error ? err.message : String(err ?? '');
      toast(t('refactor.optionCFailed', { message: msg }), true);
    } finally {
      this.setRefactorLockState(false);
      this.updateRefactorProgress(false);
      refactorUISet('busyAction', null);
      this.updateReperfectButtonState();
    }
  },

  formatProposal(cmd: string): void {
    const previewPane = getRefactorPreviewPaneElement();
    if (!previewPane) return;
    if (typeof formatRichTextInEditor === 'function') {
      formatRichTextInEditor(previewPane, cmd);
      if (this.hasUserEditedTab && this.activeTab && this.activeTab !== 'scratchpad') {
        this.hasUserEditedTab[this.activeTab] = true;
      }
      const htmlContainer = getRefactorProposalHtmlElement();
      const html = htmlContainer ? htmlContainer.innerHTML : previewPane.innerHTML;
      if (this.activeTab === 'A') this.proposalA = html;
      else if (this.activeTab === 'B') this.proposalB = html;
      else if (this.activeTab === 'C') this.proposalC = html;
      else if (this.activeTab === 'original') this.originalHtml = html;
      this.updateReperfectButtonState();
    }
  },

  async applyCurrentProposal(): Promise<void> {
    let chosenHtml = '';
    const htmlContainer = getRefactorProposalHtmlElement();
    if (htmlContainer && htmlContainer.innerHTML) {
      chosenHtml = htmlContainer.innerHTML;
      if (this.activeTab === 'A') this.proposalA = chosenHtml;
      else if (this.activeTab === 'B') this.proposalB = chosenHtml;
      else if (this.activeTab === 'C') this.proposalC = chosenHtml;
      else if (this.activeTab === 'original') this.originalHtml = chosenHtml;
    } else {
      if (this.activeTab === 'A') chosenHtml = this.proposalA;
      else if (this.activeTab === 'B') chosenHtml = this.proposalB;
      else if (this.activeTab === 'C') chosenHtml = this.proposalC;
      else if (this.activeTab === 'original') chosenHtml = this.originalHtml || this.originalHtmlSnapshot;
    }

    if (this.activeTab === 'original') {
      const isModified = (chosenHtml || '').trim() !== (this.originalHtmlSnapshot || '').trim();
      if (!isModified) {
        toast(t('refactor.keptOriginal') || 'Kept original note.');
        this.closeProposalsModal();
        return;
      }
    }

    // Auto-save pre-refactor snapshot in .history/
    if (typeof currentNote !== 'undefined' && currentNote && currentNote.path && typeof StorageAPI !== 'undefined' && StorageAPI.saveSnapshot) {
      try {
        const preContent = this.originalHtmlSnapshot || (currentNote && currentNote.mainHTML) || '';
        if (preContent) {
          await StorageAPI.saveSnapshot(currentNote.path, preContent, 'pre-ai-refactor');
        }
      } catch {}
    }

    if (!chosenHtml || !chosenHtml.trim()) {
      toast(t('refactor.noProposalSelected') || 'No proposal selected.', true);
      return;
    }

    if (this.activeNote?.path && typeof currentNote !== 'undefined' && currentNote?.path && this.activeNote.path !== currentNote.path) {
      toast(t('refactor.noteChanged'), true);
      this.closeProposalsModal();
      return;
    }

    const editor = getMainEditorElement();
    if (editor) {
      this.lastAppliedSnapshot = {
        notePath: this.activeNote?.path || (typeof currentNote !== 'undefined' ? currentNote?.path : '') || '',
        html: editor.innerHTML,
        timestamp: Date.now()
      };

      if ((this.originalHtmlSnapshot && (this.originalHtmlSnapshot.includes('<img') || this.originalHtmlSnapshot.includes('NIMGTK') || this.originalHtmlSnapshot.includes('!['))) || /\[\s*IMAGE[_\s]\d+/i.test(chosenHtml)) {
        chosenHtml = restoreOriginalImagesToProposal(this.originalHtmlSnapshot, chosenHtml);
      }

      if (this.activeTab === 'original') {
        editor.innerHTML = sanitizeAiHtml(chosenHtml, this.originalHtmlSnapshot || '');
        editor.dispatchEvent(new Event('input', { bubbles: true }));

        if (typeof autoSaveNote === 'function') {
          autoSaveNote({ silent: false });
        } else if (typeof saveCurrentNote === 'function') {
          saveCurrentNote();
        }

        if (typeof syncPreview === 'function') {
          syncPreview();
        }

        toast(`${t('refactor.originalAppliedWithEdits') || 'Original note applied with edits!'}`);
        this.closeProposalsModal();
        return;
      }

      // Convert decisions and todos into interactive DOM elements inside chosenHtml
      const safeChosenHtml = sanitizeAiHtml(chosenHtml, this.originalHtmlSnapshot || '');
      const parser = new DOMParser();
      const doc = parser.parseFromString(`<div>${safeChosenHtml}</div>`, 'text/html');
      const rootDiv = doc.body.firstElementChild || doc.body;

      // Process user-reviewed Decisions and Todos from current proposal tab
      let createdDecisionsCount = 0;
      let createdTodosCount = 0;

      const noteMajorTags = Array.isArray(this.activeNote?.major_topic_tags) ? this.activeNote.major_topic_tags : (typeof currentNote !== 'undefined' && Array.isArray(currentNote?.major_topic_tags) ? currentNote.major_topic_tags : []);
      const majorAttr = (typeof encodeTagListToStorage === 'function' && noteMajorTags.length) ? encodeTagListToStorage(noteMajorTags) : noteMajorTags.join(', ');
      const primaryTopic = noteMajorTags[0] || (this.topicMemories && this.topicMemories[0]?.majorTopic) || '';

      // What the user kept and edited in the review panel under the proposal
      const review = refactorUIGet('actionsReview');
      const reviewed = review && review.tabKey === this.activeTab ? review : { decisions: [], todos: [] };

      reviewed.decisions.forEach(dec => {
        if (!dec.checked) return;
        const decText = String(dec.text || '').trim();
        if (decText) {
          createdDecisionsCount++;
          const chipHtml = `<span class="note-decision-wrapper note-decision-draft" data-decision-status="active" data-decision-text="${escA(decText)}"${majorAttr ? ` data-decision-major="${escA(majorAttr)}"` : ''}${primaryTopic ? ` data-decision-topic="${escA(primaryTopic)}"` : ''} contenteditable="false"><strong class="pill-decision pill-decision-active" contenteditable="false">!decision:active</strong> <span class="note-decision-text" contenteditable="true">${escH(decText)}</span></span>`;

          // Check if an existing decision wrapper exists
          const existingWrapper = Array.from(rootDiv.querySelectorAll('.note-decision-wrapper')).find(w => {
            const txt = (w.querySelector('.note-decision-text')?.textContent || w.getAttribute('data-decision-text') || '').trim();
            return txt === decText || txt.toLowerCase() === decText.toLowerCase();
          });

          if (existingWrapper) {
            existingWrapper.outerHTML = chipHtml;
          } else {
            // Find a matching <li> or <p> whose text matches or contains decText
            const allItems = Array.from(rootDiv.querySelectorAll('li, p'));
            const matchingItem = allItems.find(el => {
              const elText = (el.textContent || '').trim();
              return elText === decText || (elText.length < decText.length + 40 && elText.includes(decText));
            });

            if (matchingItem) {
              matchingItem.innerHTML = chipHtml;
            } else {
              // Look for decisions section header
              const headers = Array.from(rootDiv.querySelectorAll('h2, h3, h4'));
              const decHeader = headers.find(h => /decisions|décisions|entscheidungen|decisiones/i.test(h.textContent || ''));
              if (decHeader && decHeader.nextElementSibling && (decHeader.nextElementSibling.tagName === 'UL' || decHeader.nextElementSibling.tagName === 'OL')) {
                const li = doc.createElement('li');
                li.innerHTML = chipHtml;
                decHeader.nextElementSibling.appendChild(li);
              } else {
                const p = doc.createElement('p');
                p.innerHTML = chipHtml;
                rootDiv.appendChild(p);
              }
            }
          }
        }
      });

      reviewed.todos.forEach((todo, idx) => {
        if (!todo.checked) return;
        // The owner picker is a shared widget (js/app-overlay.js) that keeps its own value.
        const pickerContainerId = `refactor-todo-owner-picker-${this.activeTab}-${idx}`;
        const ownerVal = (typeof readCollaboratorPicker === 'function') ? readCollaboratorPicker(pickerContainerId) : '';
        const ownerRaw = ownerVal || todo.owner || 'me';

        const rawTitle = String(todo.title || '').trim();
        if (rawTitle) {
          createdTodosCount++;
          const ownerId = (typeof resolveColleagueId === 'function') ? (resolveColleagueId(ownerRaw, { allowCreate: false, allowMe: true }) || 'me') : ownerRaw;
          const ownerDisplayName = (typeof getColleagueLabelById === 'function') ? getColleagueLabelById(ownerId, ownerId === 'me' ? 'me' : ownerRaw) : (ownerId === 'me' ? 'me' : ownerRaw);
          const ownerBadgeLabel = ownerDisplayName ? (ownerDisplayName === 'me' ? '@me' : `@${ownerDisplayName.replace(/^@/, '')}`) : '';

          const imp = todo.importance || 'Medium';
          const urg = todo.urgency || 'Medium';
          const title = formatTodoTitleWithMetadata(rawTitle, ownerDisplayName, urg);
          // Check if an existing open todo already matches by ID or clean title
          let matchedManifestTodo: RefactorTodoManifestItem | null = null;
          if (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) {
            const rawClean = (rawTitle || '').trim().toLowerCase();
            matchedManifestTodo = todosManifest.find(td =>
              td && td.priority !== 'Done' && (
                (td.title && td.title.trim().toLowerCase() === rawClean)
              )
            ) || null;
          }
          const todoId = matchedManifestTodo ? matchedManifestTodo.id : `td_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

          const impClass = imp.toLowerCase();
          const urgClass = urg.toLowerCase();

          const todoChipHtml = `<span class="note-todo" data-todo-id="${escA(todoId)}" data-importance="${escA(imp)}" data-urgency="${escA(urg)}" data-owner="${escA(ownerDisplayName)}" data-owner-id="${escA(ownerId)}" data-todo-priority="${escA(imp)}" contenteditable="false">` +
            `<span class="note-todo-badge imp-${escA(impClass)}" contenteditable="false" title="Importance: ${escA(imp)}">⚡ ${escH(imp)}</span> ` +
            `<span class="note-todo-badge urg-${escA(urgClass)}" contenteditable="false" title="Urgency: ${escA(urg)}">⏳ ${escH(urg)}</span> ` +
            (ownerBadgeLabel ? `<span class="note-todo-badge owner-tag inline-reassign-owner" contenteditable="false" title="${escA(t('todo.reassignColleagueTooltip') || 'Click to reassign colleague')}">👤 ${escH(ownerBadgeLabel)}</span> ` : '') +
            `<span class="note-todo-text" contenteditable="true">${escH(title)}</span>` +
            `</span>`;

          // Check if an existing todo element exists with matching ID or text
          const existingTodo = Array.from(rootDiv.querySelectorAll('.note-todo')).find(td => {
            const txt = (typeof getTodoMarkerTitleText === 'function') ? getTodoMarkerTitleText(td) : (td.querySelector('.note-todo-text')?.textContent || td.textContent || '').trim();
            return txt === title || txt.toLowerCase() === title.toLowerCase();
          });

          if (existingTodo) {
            existingTodo.outerHTML = todoChipHtml;
          } else {
            // Find a matching <li> or <p> whose text matches or contains title / owner
            const allItems = Array.from(rootDiv.querySelectorAll('li, p'));
            const matchingItem = allItems.find(el => {
              if (el.querySelector('.note-decision-wrapper')) return false;
              const elText = (el.textContent || '').trim();
              return elText === title || elText.includes(title) || (ownerDisplayName && elText.includes(`@${ownerDisplayName}`) && elText.includes(title.slice(0, 15)));
            });

            if (matchingItem) {
              matchingItem.innerHTML = todoChipHtml;
            } else {
              // Look for Next Steps / Action Items section header
              const headers = Array.from(rootDiv.querySelectorAll('h2, h3, h4'));
              const actionHeader = headers.find(h => /next steps|action items|actions|prochaines étapes|nächste schritte|aufgaben/i.test(h.textContent || ''));
              if (actionHeader && actionHeader.nextElementSibling && (actionHeader.nextElementSibling.tagName === 'UL' || actionHeader.nextElementSibling.tagName === 'OL')) {
                const li = doc.createElement('li');
                li.innerHTML = todoChipHtml;
                actionHeader.nextElementSibling.appendChild(li);
              } else {
                const p = doc.createElement('p');
                p.innerHTML = todoChipHtml;
                rootDiv.appendChild(p);
              }
            }
          }

          if (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) {
            if (matchedManifestTodo) {
              changeTodo(matchedManifestTodo, {
                importance: imp,
                priority: imp,
                urgency: urg,
                owner: ownerDisplayName || matchedManifestTodo.owner || 'me',
                ownerId: ownerId || matchedManifestTodo.ownerId || 'me',
                modified: formatLocalDateValue(new Date()),
              });
              if (typeof saveTodosManifest === 'function') {
                saveTodosManifest();
              }
            } else if (!todosManifest.some(td => td.id === todoId)) {
              addTodos({
                id: todoId,
                title: title,
                owner: ownerDisplayName || 'me',
                ownerId: ownerId || 'me',
                importance: imp,
                urgency: urg,
                priority: imp,
                status: 'Pending',
                date: formatLocalDateValue(new Date()),
                noteId: this.activeNote?.id || ''
              });
              if (typeof saveTodosManifest === 'function') {
                saveTodosManifest();
              }
            }
          }
        }
      });

      // Unroll any lingering uncertainty spans before saving so note stays clean
      chosenHtml = rootDiv.innerHTML.replace(/<span class="inline-uncertain-text"[^>]*>(.*?)<\/span>/gi, '$1');

      editor.innerHTML = sanitizeAiHtml(chosenHtml, this.originalHtmlSnapshot || '');
      editor.dispatchEvent(new Event('input', { bubbles: true }));

      // Populate meeting summary in the respective field directly from the perfect note agent
      const chosenSummary = (this.activeTab === 'A' ? this.meetingSummaryA : this.activeTab === 'B' ? this.meetingSummaryB : this.activeTab === 'C' ? this.meetingSummaryC : this.meetingSummary) || this.meetingSummary;
      if (chosenSummary) {
        if (typeof writeSummaryMetadataHTML === 'function') {
          writeSummaryMetadataHTML(chosenSummary);
        } else {
          const summaryEl = getSummaryEditorElement();
          if (summaryEl) {
            summaryEl.innerHTML = sanitizeAiHtml(chosenSummary);
            summaryEl.dispatchEvent(new Event('input', { bubbles: true }));
          }
        }
        if (this.activeNote) {
          changeNote(this.activeNote, { summary: chosenSummary });
        }
        if (typeof currentNote !== 'undefined' && currentNote) {
          changeNote(currentNote, { summary: chosenSummary });
        }
        const notePath = this.activeNote?.path || (typeof currentNote !== 'undefined' && currentNote?.path) || '';
        if (typeof DailyReviewController !== 'undefined' && typeof DailyReviewController.updateNoteSummaryBadge === 'function') {
          DailyReviewController.updateNoteSummaryBadge(notePath, chosenSummary);
        }
      }

      if (typeof autoSaveNote === 'function') {
        autoSaveNote({ silent: false });
      } else if (typeof saveCurrentNote === 'function') {
        saveCurrentNote();
      }

      if (typeof syncPreview === 'function') {
        syncPreview();
      }

      // Commit Workstream & Tag changes if accepted by the user
      await this.commitWorkstreamAndTagChanges(this.activeNote, this);

      // Commit Workstream Memory updates to disk upon apply
      const majorTags = Array.isArray(this.activeNote?.major_topic_tags) ? this.activeNote.major_topic_tags : [];
      for (const mt of majorTags) {
        if (typeof saveMajorTopicMemory === 'function') {
          await saveMajorTopicMemory(mt, {
            status: 'active',
            lastNoteId: this.activeNote?.id || '',
            lastNoteTitle: this.activeNote?.title || ''
          });
        }
      }

      // Remove the proposal entry and update badges so "Ready" tag is removed
      const notePath = this.activeNote?.path || (typeof currentNote !== 'undefined' && currentNote?.path) || '';
      if (typeof DailyReviewController !== 'undefined') {
        if (DailyReviewController.noteProposals && notePath) {
          delete DailyReviewController.noteProposals[notePath];
        }
        if (typeof DailyReviewController.renderStep3ListBadges === 'function') {
          DailyReviewController.renderStep3ListBadges();
        }
      }

      toast(`${(typeof t === 'function' ? t('refactor.successToast') : null) || 'Note successfully refactored!'}${createdDecisionsCount > 0 || createdTodosCount > 0 ? ` (Created ${createdDecisionsCount} decisions, ${createdTodosCount} action items)` : ''}`);
    }

    this.closeProposalsModal();
  },

  revertLastRefactor(): void {
    if (!this.lastAppliedSnapshot || !this.lastAppliedSnapshot.html) {
      toast(t('refactor.noSnapshotFound') || 'No previous snapshot found to revert.', true);
      return;
    }

    if (this.lastAppliedSnapshot.notePath && typeof currentNote !== 'undefined' && currentNote?.path && this.lastAppliedSnapshot.notePath !== currentNote.path) {
      toast(t('refactor.snapshotOtherNote'), true);
      return;
    }

    const editor = getMainEditorElement();
    if (editor) {
      editor.innerHTML = sanitizeUntrustedHtml(this.lastAppliedSnapshot.html);
      editor.dispatchEvent(new Event('input', { bubbles: true }));
      if (typeof autoSaveNote === 'function') autoSaveNote({ silent: false });
      if (typeof syncPreview === 'function') syncPreview();
      toast(t('refactor.revertedToast') || 'Reverted to previous version before refactoring.');
    }
  }
};

lrWin().RefactorModalController = RefactorModalController;

async function refactorCurrentNoteWithLLM(): Promise<void> {
  await RefactorModalController.startRefactor(currentNote);
}
lrWin().refactorCurrentNoteWithLLM = refactorCurrentNoteWithLLM;

export function installLlmRefactorModule(): void {
  const g: Record<string, unknown> = typeof window !== "undefined" ? (window as unknown as Record<string, unknown>) : (globalThis as unknown as Record<string, unknown>);
  const exportsObj: Record<string, unknown> = {
    refactorUIGet,
    refactorUISet,
    RefactorModalController,
    refactorCurrentNoteWithLLM,
    acceptInlineUncertainty: typeof window !== 'undefined' ? lrWin().acceptInlineUncertainty : undefined,
    revertInlineUncertainty: typeof window !== 'undefined' ? lrWin().revertInlineUncertainty : undefined,
    setupUncertaintyHoverCards: typeof window !== 'undefined' ? lrWin().setupUncertaintyHoverCards : undefined
  };
  for (const [k, v] of Object.entries(exportsObj)) {
    if (typeof v !== "undefined") {
      g[k] = v;
      if (typeof globalThis !== "undefined") {
        (globalThis as unknown as Record<string, unknown>)[k] = v;
      }
    }
  }
}
