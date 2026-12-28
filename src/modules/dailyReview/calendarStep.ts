import { getDrElement } from '../../store/dailyReviewStore';
import { getPlannerPanelElement, setPlannerEmbeddedInDailyReview } from '../../store/plannerStore';
import { iconHtml } from '../../services/iconHtml';
import { definePart } from './controller';
import type { DailyReviewNoteItem, DailyReviewPlannerEvent, StorageAPIShape } from './types';
import { changePlannerEvent } from '../../store/domain/plannerDataStore';

declare const manifest: DailyReviewNoteItem[];
declare const plannerEvents: DailyReviewPlannerEvent[];
declare let plannerRightSidebarCollapsed: boolean | undefined;
declare const StorageAPI: StorageAPIShape;
declare function t(key: string, params?: Record<string, unknown>): string;
declare function toast(msg: string, isError?: boolean): void;
declare function escH(s: string | null | undefined): string;
declare function formatLocalDateValue(value: Date | string): string;
declare function showConfirmDialog(msg: string, opts?: Record<string, unknown>): Promise<boolean>;
declare function setPlannerViewMode(mode: string): void;
declare function renderPlanner(): void;
declare function savePlanner(): Promise<void> | void;
declare function saveManifest(opts?: { force?: boolean }): Promise<void>;
declare function upsertManifest(entry: Record<string, unknown>): void;
declare function openNoteOverlay(
  path: string,
  a?: unknown,
  b?: unknown,
  c?: boolean,
  d?: unknown,
  opts?: Record<string, unknown>,
): Promise<void>;
declare function generateNoteId(): string;
declare function getCanonicalNotePath(noteId: string): string;
declare function generateEventNoteMarkdown(event: DailyReviewPlannerEvent, type?: string): Promise<string>;
declare function mdToPreviewHTML(md: string): string;
declare function buildNewNoteHTML(note: DailyReviewNoteItem): string;
declare function rebuildIndexHTML(): Promise<void>;
declare function applyNoteEdits(html: string, changes: Record<string, unknown>): string;
declare function syncTagsBetweenBlocAndNote(event: DailyReviewPlannerEvent, note: DailyReviewNoteItem): Promise<void>;

/** Step 2: checking the calendar, and connecting its blocks with notes. */
export const calendarStepPart = definePart({
  buildPlannerQASignature(): string {
    const reviewDate = this.getReviewDate();
    const nextDate = new Date(reviewDate);
    nextDate.setDate(reviewDate.getDate() + 1);
    const daySet = new Set([formatLocalDateValue(reviewDate), formatLocalDateValue(nextDate)]);

    const relevant = (Array.isArray(plannerEvents) ? plannerEvents : [])
      .filter(ev => ev && ev.date && daySet.has(ev.date))
      .map(ev => ({
        id: ev.id || '',
        date: ev.date || '',
        start: ev.startTime || '',
        end: ev.endTime || '',
        type: ev.type || '',
        title: ev.title || '',
        todoId: ev.todoId || '',
        noteId: ev.noteId || '',
        prepForEventId: ev.prepForEventId || '',
        recurrenceId: ev.recurrenceId || ''
      }))
      .sort((a, b) =>
        a.date.localeCompare(b.date)
        || a.start.localeCompare(b.start)
        || a.end.localeCompare(b.end)
        || a.type.localeCompare(b.type)
        || a.title.localeCompare(b.title)
        || a.id.localeCompare(b.id)
      );

    return JSON.stringify(relevant);
  },

  updatePlannerQAStatusUI(): void {
    this.plannerQASignature = this.buildPlannerQASignature();
  },

  markPlannerQAComplete(): void {
    this.plannerQADoneSignature = this.buildPlannerQASignature();
    this.updatePlannerQAStatusUI();
    toast(t('dailyreview.plannerQaMarkedToast'));
  },

  isPlannerQASatisfied(): boolean {
    const currentSig = this.buildPlannerQASignature();
    return !!this.plannerQADoneSignature && this.plannerQADoneSignature === currentSig;
  },

  /**
   * Render Step 2: Calendar adjustments
   */
  renderStep2(): void {
    const container = getDrElement('plannerQaContent');
    const planner = getPlannerPanelElement();
    if (!container || !planner) return;

    // Move planner inside container
    setPlannerEmbeddedInDailyReview(true);
    container.appendChild(planner);
    planner.style.display = 'flex';
    planner.style.flex = '1 1 auto';
    planner.style.minHeight = '0';

    // Collapse right sidebar by default in Daily Review Step 3 for maximum calendar space
    if (typeof plannerRightSidebarCollapsed !== 'undefined') {
      plannerRightSidebarCollapsed = true;
    }

    // Switch planner view to 3 days and anchor on the selected review date.
    if (typeof setPlannerViewMode === 'function') {
      setPlannerViewMode('3days');
    }
    this.syncPlannerForReviewDate();
    if (typeof renderPlanner === 'function') {
      renderPlanner();
    }

    this.updatePlannerQAStatusUI();
  },

  async createNoteForUnassociatedBlock(eventId: string): Promise<void> {
    const event = (Array.isArray(plannerEvents) ? plannerEvents : []).find(e => e.id === eventId);
    if (!event) return;

    if (typeof generateNoteId !== 'function') {
      toast(t('common.error'), true);
      return;
    }

    const noteId = generateNoteId();
    const notePath = getCanonicalNotePath(noteId);
    const noteTitle = event.title || 'Untitled Session';

    const markdown = await generateEventNoteMarkdown(event, event.type);
    const mainHTML = mdToPreviewHTML(markdown);
    const note: DailyReviewNoteItem = {
      id: noteId,
      path: notePath,
      title: noteTitle,
      date: event.date,
      group_tags: [...(event.group_tags || [])],
      major_topic_tags: [...(event.major_topic_tags || [])],
      topic_tags: [...(event.topic_tags || [])],
      extra_tags: [],
      mainHTML
    };

    try {
      await StorageAPI.writeNoteContent(notePath, buildNewNoteHTML(note));
      upsertManifest(note);
      await saveManifest({ force: true });
      await rebuildIndexHTML();

      changePlannerEvent(event, { noteId });

      // Propagate noteId to linked prep events
      if (event.type === 'call' || event.type === 'sync') {
        (Array.isArray(plannerEvents) ? plannerEvents : []).forEach(pe => {
          if (pe.type === 'prep' && pe.prepForEventId === event.id) {
            changePlannerEvent(pe, { noteId });
          }
        });
      }

      savePlanner();
      if (typeof renderPlanner === 'function') renderPlanner();

      toast(t('common.saved') || 'Saved');
      await this.renderStep3();
    } catch (err) {
      console.error('Failed to create note for unassociated block:', err);
      toast(t('planner.createNoteFailed', { message: err instanceof Error ? err.message : String(err) }), true);
    }
  },

  async associateNoteToBlock(eventId: string, noteId: string): Promise<void> {
    const event = (Array.isArray(plannerEvents) ? plannerEvents : []).find(e => e.id === eventId);
    if (!event) return;

    // If unlinking, just save
    if (!noteId) {
      changePlannerEvent(event, { noteId: '' });
      savePlanner();
      if (typeof renderPlanner === 'function') renderPlanner();
      toast(t('common.saved') || 'Saved');
      await this.renderStep3();
      return;
    }

    // Warn if the note date differs from block date and align it
    const noteEntry = (typeof manifest !== 'undefined' ? manifest : []).find(n => n.id === noteId);
    if (noteEntry && event.date && noteEntry.date !== event.date) {
      const warningMsg = (t('dailyreview.assocModalDateWarning') || "The note's date will be updated to match the block date ({date}). Do you want to continue?")
        .replace('{date}', event.date);
      const confirmed = await showConfirmDialog(warningMsg, {
        confirmLabel: t('dailyreview.assocModalConfirmBtn') || 'Associate note',
      });
      if (!confirmed) return;

      // Update note date in HTML file
      try {
        const originalHTML = await StorageAPI.readNoteContent(noteEntry.path);
        const changes = {
          title: noteEntry.title ?? '',
          date: event.date,
          group_tags: noteEntry.group_tags ?? [],
          major_topic_tags: noteEntry.major_topic_tags ?? [],
          topic_tags: noteEntry.topic_tags ?? [],
          extra_tags: noteEntry.extra_tags ?? [],
          summary: noteEntry.summary ?? '',
        };
        const updatedHTML = applyNoteEdits(originalHTML, changes);
        await StorageAPI.writeNoteContent(noteEntry.path, updatedHTML);
        upsertManifest({ ...noteEntry, date: event.date, modified: new Date().toISOString() });
        await saveManifest({ force: true });
        toast((t('dailyreview.assocModalDateAdjusted') || 'Note date updated to {date}.').replace('{date}', event.date));
      } catch (err) {
        console.error('Failed to update note date:', err);
      }
    }

    changePlannerEvent(event, { noteId });
    if (noteEntry && typeof syncTagsBetweenBlocAndNote === 'function') {
      await syncTagsBetweenBlocAndNote(event, noteEntry);
    }
    savePlanner();
    if (typeof renderPlanner === 'function') renderPlanner();

    toast(t('common.saved') || 'Saved');
    await this.renderStep3();
  },

  openBlockAssociationModal(eventId: string): void {
    const event = (Array.isArray(plannerEvents) ? plannerEvents : []).find(e => e.id === eventId);
    if (!event) return;

    const overlay = document.createElement('div');
    overlay.className = 'dialog-overlay';
    overlay.style.zIndex = '2000';
    
    const box = document.createElement('div');
    box.className = 'dialog-box';
    box.style.width = '420px';
    box.style.maxWidth = '90vw';
    box.style.display = 'flex';
    box.style.flexDirection = 'column';
    box.style.gap = '1rem';
    box.style.padding = '1.5rem';
    
    const titleEl = document.createElement('h3');
    titleEl.style.margin = '0';
    titleEl.style.fontSize = 'var(--font-size-lg)';
    titleEl.style.fontWeight = '600';
    titleEl.textContent = t('dailyreview.assocModalTitle', { title: event.title || t('planner.event') }) || `Link note: ${event.title || t('planner.event')}`;
    box.appendChild(titleEl);
    
    const subtext = document.createElement('div');
    subtext.style.fontSize = 'var(--font-size-small)';
    subtext.style.color = 'var(--text-muted)';
    subtext.textContent = `${this.getReviewDateDisplay()} | ${event.startTime || ''} - ${event.endTime || ''}`;
    box.appendChild(subtext);

    // Option 1: Create Note Button
    const createBtn = document.createElement('button');
    createBtn.type = 'button';
    createBtn.className = 'btn btn-primary';
    createBtn.style.padding = '10px';
    createBtn.style.display = 'flex';
    createBtn.style.justifyContent = 'center';
    createBtn.style.alignItems = 'center';
    createBtn.style.gap = '8px';
    createBtn.innerHTML = `${iconHtml('doc')} ${t('dailyreview.assocModalCreateBtn') || 'Create a new note'}`;
    createBtn.onclick = async () => {
      overlay.remove();
      await this.createNoteForUnassociatedBlock(event.id);
    };
    box.appendChild(createBtn);

    // Option 2: Ignore Option
    const ignoreBtn = document.createElement('button');
    ignoreBtn.type = 'button';
    ignoreBtn.className = 'btn btn-secondary';
    ignoreBtn.style.padding = '10px';
    ignoreBtn.style.display = 'flex';
    ignoreBtn.style.justifyContent = 'center';
    ignoreBtn.style.alignItems = 'center';
    ignoreBtn.style.gap = '8px';
    ignoreBtn.innerHTML = `${iconHtml('slash')} ${t('dailyreview.assocModalIgnoreBtn') || 'Ignore (No note needed)'}`;
    ignoreBtn.onclick = () => {
      this.ignoredBlockIds.add(event.id);
      this.saveIgnoredBlocks();
      overlay.remove();
      this.renderStep3();
    };
    box.appendChild(ignoreBtn);

    const hr = document.createElement('hr');
    hr.style.border = '0';
    hr.style.borderTop = '1px solid var(--card-border)';
    hr.style.margin = '4px 0';
    box.appendChild(hr);

    // Option 3: Associate Existing Note Section
    const searchLabel = document.createElement('label');
    searchLabel.id = 'dr-modal-search-label';
    searchLabel.htmlFor = 'dr-modal-note-search';
    searchLabel.style.fontSize = 'var(--font-size-small)';
    searchLabel.style.fontWeight = '600';
    searchLabel.style.color = 'var(--text-muted)';
    searchLabel.textContent = t('dailyreview.assocModalSearchLabel') || 'Associate an existing note:';
    box.appendChild(searchLabel);

    // Positioned wrapper so dropdown sits flush below the input
    const searchWrap = document.createElement('div');
    searchWrap.className = 'dr-modal-search-wrap';
    box.appendChild(searchWrap);

    const searchInput = document.createElement('input');
    searchInput.type = 'text';
    searchInput.id = 'dr-modal-note-search';
    searchInput.name = 'dr-modal-note-search';
    searchInput.className = 'dr-modal-search-input';
    searchInput.placeholder = t('planner.searchNotePlaceholder') || 'Search note by title...';
    searchWrap.appendChild(searchInput);

    const resultsList = document.createElement('div');
    resultsList.className = 'planner-dropdown-list dr-modal-dropdown';
    resultsList.style.display = 'none';
    searchWrap.appendChild(resultsList);

    // Confirmation pill (hidden initially)
    const confirmPill = document.createElement('div');
    confirmPill.className = 'dr-assoc-confirm-pill';
    confirmPill.style.display = 'none';
    box.appendChild(confirmPill);

    // Find if any notes are already linked to other planner events (primary note check)
    const currentEventId = String(event.id || '').trim();
    const linkedNoteMap = new Map<string, DailyReviewPlannerEvent>(); // noteId -> event
    (Array.isArray(plannerEvents) ? plannerEvents : []).forEach(pe => {
      if (pe && pe.noteId && String(pe.id || '').trim() !== currentEventId) {
        linkedNoteMap.set(String(pe.noteId).trim(), pe);
      }
    });

    const reviewDateStr = this.getReviewDateValue
      ? this.getReviewDateValue()
      : (event.date || '');

    const showSearchView = () => {
      confirmPill.style.display = 'none';
      searchWrap.style.display = 'block';
      searchInput.value = '';
      resultsList.style.display = 'none';
      setTimeout(() => searchInput.focus(), 50);
    };

    const showConfirmView = (note: DailyReviewNoteItem) => {
      searchWrap.style.display = 'none';
      resultsList.style.display = 'none';

      confirmPill.innerHTML = '';
      confirmPill.style.display = 'flex';

      const confirmBtn = document.createElement('button');
      confirmBtn.type = 'button';
      confirmBtn.className = 'btn btn-primary dr-assoc-confirm-action';
      confirmBtn.innerHTML = `
        <span class="dr-assoc-confirm-label">${t('dailyreview.assocModalConfirmBtn') || 'Associate note'}</span>
        <span class="dr-assoc-confirm-title">${escH(note.title)}</span>
      `;
      confirmBtn.onclick = async () => {
        const noteIdKey = String(note.id || '').trim();
        const isLinked = noteIdKey ? linkedNoteMap.has(noteIdKey) : false;
        if (isLinked) {
          const ownerEvent = linkedNoteMap.get(noteIdKey);
          const ownerTitle = ownerEvent?.title || `Block ${ownerEvent?.id || ''}`;
          const msg = t('planner.noteAlreadyLinkedToOtherMeeting', {
            noteTitle: note.title || 'Untitled',
            blockTitle: ownerTitle,
            date: ownerEvent?.date || ''
          }) || `The note "${note.title || 'Untitled'}" is already linked as primary note to "${ownerTitle}" (${ownerEvent?.date || ''}). Unlink it from that block and use it here?`;

          const confirmed = await showConfirmDialog(msg, {
            confirmLabel: t('planner.unlinkFromOtherMeeting') || 'Unlink from other meeting',
          });
          if (!confirmed) return;

          if (ownerEvent) changePlannerEvent(ownerEvent, { noteId: '' });
          savePlanner();
        }

        overlay.remove();
        if (note.id) await this.associateNoteToBlock(event.id, note.id);
      };
      confirmPill.appendChild(confirmBtn);

      const clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.className = 'btn dr-assoc-confirm-clear';
      clearBtn.title = t('common.clearSelection') || 'Clear selection';
      clearBtn.textContent = '✕';
      clearBtn.onclick = () => showSearchView();
      confirmPill.appendChild(clearBtn);
    };

    const addSectionHeader = (text: string) => {
      const hdr = document.createElement('div');
      hdr.className = 'dr-dropdown-section-header';
      hdr.textContent = text;
      resultsList.appendChild(hdr);
    };

    const addNoteItem = (note: DailyReviewNoteItem) => {
      const item = document.createElement('div');
      item.className = 'planner-dropdown-item';
      item.style.flexDirection = 'column';
      item.style.alignItems = 'flex-start';
      item.style.gap = '2px';

      const noteIdKey = String(note.id || '').trim();
      const isLinked = noteIdKey ? linkedNoteMap.has(noteIdKey) : false;

      const rowDiv = document.createElement('div');
      rowDiv.style.cssText = 'display:flex; justify-content:space-between; align-items:center; width:100%;';

      const tSpan = document.createElement('span');
      tSpan.style.fontWeight = '500';
      tSpan.style.overflow = 'hidden';
      tSpan.style.textOverflow = 'ellipsis';
      tSpan.style.whiteSpace = 'nowrap';
      tSpan.textContent = note.title || '';
      rowDiv.appendChild(tSpan);

      if (isLinked) {
        const ownerEvent = linkedNoteMap.get(noteIdKey);
        const badge = document.createElement('span');
        badge.className = 'badge';
        badge.textContent = t('planner.linkedNote') || 'Linked';
        badge.title = t('planner.linkedTo', { title: ownerEvent?.title || ownerEvent?.id || '' });
        badge.style.cssText = 'background:var(--color-warning-bg); color:var(--color-warning-text); padding:2px 6px; border-radius:var(--radius-xs); font-size:var(--font-size-micro); font-weight:600; margin-left:8px; flex-shrink:0;';
        rowDiv.appendChild(badge);
        item.classList.add('linked');
      }
      item.appendChild(rowDiv);

      const dSpan = document.createElement('span');
      dSpan.style.fontSize = 'var(--font-size-micro)';
      dSpan.style.color = 'var(--text-muted)';
      dSpan.textContent = note.date || '';
      item.appendChild(dSpan);

      item.onclick = () => {
        resultsList.style.display = 'none';
        showConfirmView(note);
      };
      resultsList.appendChild(item);
    };

    const renderResults = (query = '') => {
      const q = query.toLowerCase().trim();
      const isSearching = q.length > 0;

      // 5-day cutoff for default view
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - 5);
      const cutoffStr = formatLocalDateValue(cutoffDate);

      let allNotes = (typeof manifest !== 'undefined' ? manifest : [])
        .filter(n => n.id && n.title && !n.id.startsWith('retro-') && !n.id.startsWith('summary-') && !(n.major_topic_tags || []).includes("Daily Summary"));

      if (isSearching) {
        allNotes = allNotes.filter(n => (n.title || '').toLowerCase().includes(q));
      } else {
        allNotes = allNotes.filter(n => !n.date || n.date >= cutoffStr);
      }

      allNotes.sort((a, b) => (b.date || '').localeCompare(a.date || ''));

      resultsList.innerHTML = '';

      if (allNotes.length === 0) {
        const empty = document.createElement('div');
        empty.style.cssText = 'padding:8px 12px; font-size:var(--font-size-small); color:var(--text-muted);';
        empty.textContent = t('common.noResults') || 'No results';
        resultsList.appendChild(empty);
        resultsList.style.display = 'block';
        return;
      }

      const todayNotes = allNotes.filter(n => n.date === reviewDateStr);
      const otherNotes = allNotes.filter(n => n.date !== reviewDateStr);

      if (todayNotes.length > 0) {
        addSectionHeader(t('dailyreview.assocModalTodaySection') || 'Today');
        todayNotes.forEach(addNoteItem);
      }

      if (otherNotes.length > 0) {
        const sectionLabel = isSearching
          ? (t('dailyreview.assocModalAllSection') || 'All notes')
          : (t('dailyreview.assocModalRecentSection') || 'Recent notes');
        addSectionHeader(sectionLabel);
        otherNotes.forEach(addNoteItem);
      }

      resultsList.style.display = 'block';
    };

    searchInput.onfocus = () => renderResults(searchInput.value);
    searchInput.oninput = () => renderResults(searchInput.value);

    // Close dropdown on outside click
    const outsideClickHandler = (e: MouseEvent) => {
      if (!searchWrap.contains(e.target as Node | null)) {
        resultsList.style.display = 'none';
      }
    };
    document.addEventListener('mousedown', outsideClickHandler);
    overlay.addEventListener('remove', () => document.removeEventListener('mousedown', outsideClickHandler));

    const actions = document.createElement('div');
    actions.className = 'dialog-actions';
    
    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'btn';
    cancelBtn.textContent = t('editor.cancel') || 'Cancel';
    cancelBtn.onclick = () => {
      overlay.remove();
    };
    actions.appendChild(cancelBtn);
    box.appendChild(actions);

    overlay.appendChild(box);
    document.body.appendChild(overlay);

    const keyHandler = (e: KeyboardEvent) => {
      const isBelowOther = (window.__secretaryEscapeStack?.length ?? 0) > 0;
      if (e.key === 'Escape' && !isBelowOther) {
        overlay.remove();
        document.removeEventListener('keydown', keyHandler);
      }
    };
    document.addEventListener('keydown', keyHandler);
  },

  async openAssociatedBlockNote(eventId: string): Promise<void> {
    const ev = (Array.isArray(plannerEvents) ? plannerEvents : []).find(e => e && e.id === eventId);
    if (!ev || !ev.noteId) return;
    const note = (typeof manifest !== 'undefined' && Array.isArray(manifest) ? manifest : []).find(n => n && n.id === ev.noteId);
    if (note && note.path) {
      if (typeof syncTagsBetweenBlocAndNote === 'function') {
        await syncTagsBetweenBlocAndNote(ev, note);
      }
      if (typeof openNoteOverlay === 'function') {
        openNoteOverlay(note.path, null, null, false, null, { collapseMetadata: true, fromBloc: true, sourceEvent: ev, sameWindow: true });
      }
    }
  },

  _buildStep3UnassociatedEvents(reviewDateStr: string): DailyReviewPlannerEvent[] {
    return (Array.isArray(plannerEvents) ? plannerEvents : [])
      .filter(ev => ev && ev.date === reviewDateStr && !ev.noteId && ev.type !== 'custom' && ev.type !== 'ooo');
  },
});
