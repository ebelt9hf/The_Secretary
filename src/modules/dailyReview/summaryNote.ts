import {
  getMainEditorElement,
  getNoteEditorHostContainer,
  noteEditorStoreBridge,
} from '../../store/noteEditorHostStore';
import { setNoteInspectorCollapsed } from '../../store/noteInspectorStore';
import { dailyReviewStoreBridge } from '../../store/dailyReviewStore';
import { definePart } from './controller';
import { _stripHtml, _plainText } from './shared';
import type { DailyReviewNoteItem, DailyReviewPlannerEvent, DailyReviewParsedNote, StorageAPIShape } from './types';
import { changeNote, setNotes } from '../../store/domain/notesStore';

declare const manifest: DailyReviewNoteItem[];
declare const currentNote: DailyReviewNoteItem | null | undefined;
declare const plannerEvents: DailyReviewPlannerEvent[];
declare let relatedNotesOpen: boolean | null | undefined;
declare let metadataCollapsed: boolean;
declare const StorageAPI: StorageAPIShape;
declare function t(key: string, params?: Record<string, unknown>): string;
declare function toast(msg: string, isError?: boolean): void;
declare function escH(s: string | null | undefined): string;
declare function parseNoteHTML(html: string): DailyReviewParsedNote;
declare function saveManifest(opts?: { force?: boolean }): Promise<void>;
declare function openNoteOverlay(
  path: string,
  a?: unknown,
  b?: unknown,
  c?: boolean,
  d?: unknown,
  opts?: Record<string, unknown>,
): Promise<void>;
declare function setOverlayViewMode(viewMode: boolean): void;
declare function _applyMetadataCollapseState(): void;
declare function _updateMetaTitlePreview(): void;
declare function getDefaultNoteTemplateHTML(): string;
declare function rebuildIndexHTML(): Promise<void>;
declare function htmlToPlainText(html: string): string;
declare function notifyDailyReviewNoteChanged(path: string, extra?: Record<string, unknown>): void;

/** The note with the summary of the day: finding, filling, showing and saving it. */
export const summaryNotePart = definePart({
  getDefaultDailySummaryTitle(): string {
    const dateDisplay = this.getReviewDateDisplay();
    const prefix = (typeof t === 'function' ? t('notes.dailySummary') : null) || 'Résumé quotidien';
    return `${prefix} - ${dateDisplay}`;
  },

  isMeetingTitle(title: string | null | undefined): boolean {
    if (!title) return false;
    const norm = String(title).trim().toLowerCase();
    const notes = (this.todayNotes && this.todayNotes.length > 0) ? this.todayNotes : this.collectTodayNotes();
    return (notes || []).some(n => n && n.title && String(n.title).trim().toLowerCase() === norm);
  },

  collectTodayNotes(reviewDateStr?: string): DailyReviewNoteItem[] {
    const dateStr = reviewDateStr || this.getReviewDateValue();
    const allNotes = (typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest : [];

    // Collect all note IDs linked to today's planner events (primary or secondary)
    const linkedNoteIds = new Set<string>();
    const evToday = ((typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) ? plannerEvents : [])
      .filter(ev => ev && ev.date === dateStr && ev.type !== 'ooo');

    for (const ev of evToday) {
      if (ev.noteId) linkedNoteIds.add(String(ev.noteId).trim());
      if (Array.isArray(ev.linkedNoteIds)) {
        for (const id of ev.linkedNoteIds) {
          if (id) linkedNoteIds.add(String(id).trim());
        }
      }
    }

    const todayNotesRaw = allNotes.filter(note => {
      if (!note || !note.id) return false;
      const noteId = String(note.id).trim();
      const notePath = String(note.path || '');
      if (noteId.startsWith('retro-') || noteId.startsWith('summary-')) return false;
      if (notePath.startsWith('notes/daily-summary-') || notePath.startsWith('notes/summary-')) return false;
      if (Array.isArray(note.major_topic_tags) && note.major_topic_tags.includes("Daily Summary")) return false;
      if (Array.isArray(note.group_tags) && note.group_tags.includes("Summary")) return false;

      const isDateMatch = (note.date === dateStr);
      const isUpdatedToday = (typeof note.updatedAt === 'string' && note.updatedAt.startsWith(dateStr));
      const isModifiedToday = (typeof note.modified === 'string' && note.modified.startsWith(dateStr));
      const isLinkedToTodayEvent = linkedNoteIds.has(noteId);

      return isDateMatch || isUpdatedToday || isModifiedToday || isLinkedToTodayEvent;
    });

    const orderByNoteId = new Map<string, number>();
    evToday
      .slice()
      .sort((a, b) =>
        (a.date || '').localeCompare(b.date || '')
        || (a.startTime || '').localeCompare(b.startTime || '')
        || (a.endTime || '').localeCompare(b.endTime || '')
      )
      .forEach((ev, idx) => {
        if (ev.noteId && !orderByNoteId.has(String(ev.noteId).trim())) {
          orderByNoteId.set(String(ev.noteId).trim(), idx);
        }
        if (Array.isArray(ev.linkedNoteIds)) {
          for (const lid of ev.linkedNoteIds) {
            const trimmed = String(lid).trim();
            if (trimmed && !orderByNoteId.has(trimmed)) {
              orderByNoteId.set(trimmed, idx);
            }
          }
        }
      });

    return todayNotesRaw.slice().sort((a, b) => {
      const aId = String(a.id || '').trim();
      const bId = String(b.id || '').trim();
      const ia = orderByNoteId.has(aId) ? (orderByNoteId.get(aId) ?? Number.POSITIVE_INFINITY) : Number.POSITIVE_INFINITY;
      const ib = orderByNoteId.has(bId) ? (orderByNoteId.get(bId) ?? Number.POSITIVE_INFINITY) : Number.POSITIVE_INFINITY;
      if (ia !== ib) return ia - ib;
      return (a.title || '').localeCompare(b.title || '');
    });
  },

  async ensureDailySummaryNoteExists(): Promise<string> {
    const reviewDateStr = this.getReviewDateValue();
    const summaryPath = `notes/daily-summary-${reviewDateStr}.html`;
    const allNotes = typeof manifest !== 'undefined' ? manifest : [];
    const existing = allNotes.find(n => n.path === summaryPath || n.id === `summary-${reviewDateStr}`);
    const defaultTitle = this.getDefaultDailySummaryTitle();
    
    if (!existing) {
      let fileAlreadyOnDisk = false;
      try {
        if (typeof StorageAPI !== 'undefined' && typeof StorageAPI.readNoteContent === 'function') {
          const diskContent = await StorageAPI.readNoteContent(summaryPath);
          if (diskContent && diskContent.trim() && diskContent.trim() !== '<p><br></p>') {
            fileAlreadyOnDisk = true;
          }
        }
      } catch (e) {}

      if (!fileAlreadyOnDisk) {
        const defaultHTML = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="group-tags" content="Summary">
  <meta name="major-topic-tags" content="Daily Summary">
  <meta name="topic-tags" content="">
  <meta name="extra-tags" content="">
  <title>${defaultTitle}</title>
</head>
<body>
  <main>
    <p><br></p>
  </main>
</body>
</html>`;
        try {
          if (typeof StorageAPI !== 'undefined' && typeof StorageAPI.writeNoteContent === 'function') {
            await StorageAPI.writeNoteContent(summaryPath, defaultHTML);
          }
        } catch (err) {
          console.warn("Could not auto-create daily summary note", err);
        }
      }
      const manifestItem: DailyReviewNoteItem = {
        id: `summary-${reviewDateStr}`,
        path: summaryPath,
        title: defaultTitle,
        date: reviewDateStr,
        group_tags: ["Summary"],
        major_topic_tags: ["Daily Summary"],
        topic_tags: [],
        extra_tags: [],
        summary: "",
        preview: "",
        reviewed: true,
        updatedAt: new Date().toISOString()
      };
      if (typeof manifest !== 'undefined') {
        const idx = manifest.findIndex(m => m.path === summaryPath || m.id === `summary-${reviewDateStr}`);
        setNotes(idx !== -1
          ? manifest.map((item, i) => (i === idx ? manifestItem : item))
          : [...manifest, manifestItem]);
      }
    } else {
      // If summary note exists but has corrupted meeting title from prior title bleed, sanitize it back
      if (existing.title && this.isMeetingTitle(existing.title)) {
        changeNote(existing, { title: defaultTitle });
        if (typeof saveManifest === 'function') {
          saveManifest().catch(e => console.warn("Could not sanitize summary manifest title", e));
        }
      }
    }
    return summaryPath;
  },

  async compileManualDailySummary(): Promise<string> {
    const dateDisplay = this.getReviewDateDisplay();
    const notes = this.todayNotes || [];
    const summaryHeading = (typeof t === 'function' ? t('notes.dailySummary') : null) || 'Résumé quotidien';
    const daySecHeading = (typeof t === 'function' ? t('dailyreview.summarySectionDay') : null) || 'Résumé de la journée';
    const projSecHeading = (typeof t === 'function' ? t('dailyreview.summarySectionProjects') : null) || 'Progrès par projet';
    const pendSecHeading = (typeof t === 'function' ? t('dailyreview.summarySectionPending') : null) || 'Sujets en attente ou nouveaux à aborder';
    const reviewedNotesHeading = (typeof t === 'function' ? t('dailyreview.summarySectionReviewedNotes', { count: notes.length }) : null) || `Notes et activités révisées (${notes.length})`;
    const timeSpentHeading = (typeof t === 'function' ? t('dailyreview.summarySectionTimeSpent') : null) || 'Temps passé par sujet';
    const noNotesText = (typeof t === 'function' ? t('dailyreview.noNotesReviewedToday') : null) || 'Aucune note créée ou révisée aujourd\'hui.';
    const largeBlockText = (typeof t === 'function' ? t('dailyreview.summaryLargeBlockFlag') : null) || 'bloc de temps important';

    let html = `<h1>${summaryHeading} — ${dateDisplay}</h1>\n\n`;

    html += `<h2>${daySecHeading}</h2>\n<p></p>\n\n`;
    html += `<h2>${projSecHeading}</h2>\n<p></p>\n\n`;
    html += `<h2>${pendSecHeading}</h2>\n<ul>\n  <li></li>\n</ul>\n\n`;

    html += `<h2>${reviewedNotesHeading}</h2>\n`;
    if (notes.length === 0) {
      html += `<p><em>${noNotesText}</em></p>\n\n`;
    } else {
      html += `<ul>\n`;
      for (const n of notes) {
        let plainSummary = _plainText(n.summary).trim();
        let parsed: DailyReviewParsedNote | null = null;
        if (!plainSummary && n.path && typeof StorageAPI !== 'undefined' && typeof StorageAPI.readNoteContent === 'function') {
          try {
            const rawHtml = await StorageAPI.readNoteContent(n.path);
            parsed = (typeof parseNoteHTML === 'function') ? parseNoteHTML(rawHtml) : null;
            if (parsed && parsed.summary) {
              plainSummary = _plainText(parsed.summary).trim();
            }
            if (!plainSummary && parsed && parsed.mainHTML) {
              const text = _plainText(parsed.mainHTML).trim();
              if (text) plainSummary = text.slice(0, 300) + (text.length > 300 ? '...' : '');
            }
          } catch (e) {
            console.warn('Failed to load note summary for manual daily summary compile', e);
          }
        }
        const nId = n.id || (n.path ? n.path.replace(/^notes\//i, '').replace(/\.html$/i, '') : '');
        const isDummy = (titleStr: string | undefined, id: string) => !titleStr || titleStr === id || titleStr === 'Untitled' || titleStr === 'Untitled Note' || /^\d{4}-\d{2}-\d{2}(-\d+)?$/.test(titleStr) || /^note[-_]/.test(titleStr);
        const displayTitle = (!isDummy(n.title, nId) ? n.title : (parsed?.title && !isDummy(parsed.title, nId) ? parsed.title : (n.title || n.path))) || n.path;
        if (!plainSummary) {
          plainSummary = displayTitle;
        }
        html += `  <li><strong>${escH(displayTitle)}</strong>: ${escH(plainSummary)}</li>\n`;
      }
      html += `</ul>\n\n`;
    }

    // Time spent per topic (from planner blocs) — parity with the AI summary path.
    const reviewDateStr = this.getReviewDateValue();
    const parseHM = (s: string | undefined): number | null => { const m = /^(\d{1,2}):(\d{2})/.exec(String(s || '')); return m ? (parseInt(m[1], 10) * 60 + parseInt(m[2], 10)) : null; };
    const blocMinutes = (ev: DailyReviewPlannerEvent): number => { const a = parseHM(ev.startTime), b = parseHM(ev.endTime); if (a != null && b != null && b >= a) return b - a; const d = Number(ev.duration); return Number.isFinite(d) && d > 0 ? d : 0; };
    const fmtDur = (mins: number): string => { const h = Math.floor(mins / 60), m = mins % 60; return h > 0 ? (m > 0 ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`) : `${m}min`; };
    const evToday = ((typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) ? plannerEvents : []).filter(ev => ev && ev.date === reviewDateStr && ev.type !== 'ooo' && ev.type !== 'custom');
    const rowsByLabel = new Map<string, number>();
    for (const ev of evToday) {
      const note = ev.noteId ? notes.find(n => n.id === ev.noteId) : null;
      const noteId = note ? (note.id || (note.path ? note.path.replace(/^notes\//i, '').replace(/\.html$/i, '') : '')) : '';
      const isDummy = (titleStr: string | undefined, id: string) => !titleStr || titleStr === id || titleStr === 'Untitled' || titleStr === 'Untitled Note' || /^\d{4}-\d{2}-\d{2}(-\d+)?$/.test(titleStr) || /^note[-_]/.test(titleStr);
      const noteTitle = note ? (!isDummy(note.title, noteId) ? note.title : (note.title || note.path)) : null;
      const label = noteTitle || String(ev.title || ev.type || 'Untitled block').trim();
      rowsByLabel.set(label, (rowsByLabel.get(label) || 0) + blocMinutes(ev));
    }
    const timeRows = Array.from(rowsByLabel.entries()).filter(([, mins]) => mins > 0).sort((a, b) => b[1] - a[1]);
    if (timeRows.length) {
      html += `<h2>${timeSpentHeading}</h2>\n<ul>\n`;
      for (const [label, mins] of timeRows) {
        const flag = mins >= 90 ? ` — ${largeBlockText}` : '';
        html += `  <li><strong>${escH(label)}</strong>: ${escH(fmtDur(mins))}${escH(flag)}</li>\n`;
      }
      html += `</ul>\n`;
    }

    return html;
  },

  async mountStep5NoteEditor(): Promise<void> {
    const editorContainer = getNoteEditorHostContainer('daily-review-step5');
    if (!editorContainer) return;

    const noteEditorBridge = noteEditorStoreBridge;
    if (noteEditorBridge && noteEditorBridge.getHost() !== 'daily-review-step5') {
      noteEditorBridge.setHost('daily-review-step5');
    }

    if (typeof relatedNotesOpen !== 'undefined') {
      relatedNotesOpen = false;
    }
    setNoteInspectorCollapsed(true);
    this.setStep3OverlayActionMode(false);

    if (!this.todayNotes || this.todayNotes.length === 0) {
      this.todayNotes = this.collectTodayNotes();
    }

    // Ensure Daily Summary Note file exists before calling openNoteOverlay
    const reviewDateStr = this.getReviewDateValue();
    const summaryPath = await this.ensureDailySummaryNoteExists();
    if (typeof openNoteOverlay === 'function') {
      await openNoteOverlay(summaryPath, null, null, false, null, { sameWindow: true, embeddedInDailyReview: true });
      if (typeof setOverlayViewMode === 'function') setOverlayViewMode(false);
      if (typeof metadataCollapsed !== 'undefined') {
        metadataCollapsed = true;
        if (typeof _applyMetadataCollapseState === 'function') _applyMetadataCollapseState();
        if (typeof _updateMetaTitlePreview === 'function') _updateMetaTitlePreview();
      }
    }

    // Ensure validate button stays hidden after openNoteOverlay runs
    this.setStep3OverlayActionMode(false);

    // Auto-fill summary content if note is empty or AI is disabled
    const editArea = getMainEditorElement();
    const editText = editArea?.textContent || '';
    const isDefaultTemplate = editArea && (
      (typeof getDefaultNoteTemplateHTML === 'function' && editArea.innerHTML.trim() === getDefaultNoteTemplateHTML().trim()) ||
      (typeof getDefaultNoteTemplateHTML === 'function' && typeof DOMParser !== 'undefined' && (editText.replace(/\s+/g, ' ').trim() === (new DOMParser().parseFromString(getDefaultNoteTemplateHTML(), 'text/html').body.textContent || '').replace(/\s+/g, ' ').trim()))
    );
    const isCurrentEmpty = !editArea || !editText.trim() || editArea.innerHTML === '<p><br></p>' || editArea.innerHTML === '<p></p>' || isDefaultTemplate;

    const isCurrentNoteSummary = typeof currentNote !== 'undefined' && currentNote && 
      (currentNote.id === `summary-${reviewDateStr}` || currentNote.path === summaryPath);

    if (isCurrentEmpty && isCurrentNoteSummary) {
      const summaryHTML = await this.compileManualDailySummary();
      if (editArea) {
        editArea.innerHTML = summaryHTML;
      }
      this.setAISummaryContent(summaryHTML);
      if (currentNote) {
        changeNote(currentNote, { mainHTML: summaryHTML });
      }
      await this.autosaveAISummaryNote();
    }

    // Hide the standalone overlay popover dialog wrapper so it doesn't cover Step 5 as a white screen
    this.setNoteEditOverlayVisible(false);
  },

  async openStandaloneNoteReader(notePath: string): Promise<void> {
    if (!notePath || typeof openNoteOverlay !== 'function') return;
    await this.saveOpenNote();
    this.restoreStep3NoteEditor();
    await openNoteOverlay(notePath, null, null, false, null, { viewMode: true, sameWindow: true });
    if (typeof setOverlayViewMode === 'function') setOverlayViewMode(true);
    this.setNoteEditOverlayVisible(true);
  },

  async insertNoteIntoSummary(notePath: string): Promise<void> {
    if (!notePath) return;
    const note = (this.todayNotes || []).find(n => n.path === notePath) ||
      (typeof manifest !== 'undefined' && Array.isArray(manifest) ? manifest.find(n => n.path === notePath) : null);
    if (!note) return;

    let summaryText = _plainText(note.summary).trim();
    let parsed: DailyReviewParsedNote | null = null;
    if (!summaryText && note.path && typeof StorageAPI !== 'undefined' && typeof StorageAPI.readNoteContent === 'function') {
      try {
        const raw = await StorageAPI.readNoteContent(note.path);
        parsed = (typeof parseNoteHTML === 'function') ? parseNoteHTML(raw) : null;
        if (parsed?.summary) summaryText = _plainText(parsed.summary).trim();
        else if (parsed?.mainHTML) {
          const textVal = _plainText(parsed.mainHTML).trim();
          if (textVal) summaryText = textVal.slice(0, 300) + (textVal.length > 300 ? '...' : '');
        }
      } catch (e) {}
    }

    const editArea = getMainEditorElement();
    const noteId = note.id || (note.path ? note.path.replace(/^notes\//i, '').replace(/\.html$/i, '') : '');
    const isDummy = (titleStr: string | undefined, id: string) => !titleStr || titleStr === id || titleStr === 'Untitled' || titleStr === 'Untitled Note' || /^\d{4}-\d{2}-\d{2}(-\d+)?$/.test(titleStr) || /^note[-_]/.test(titleStr);
    const displayTitle = (!isDummy(note.title, noteId) ? note.title : (parsed?.title && !isDummy(parsed.title, noteId) ? parsed.title : (note.title || note.path))) || '';
    const itemHTML = `<li><strong>${escH(displayTitle)}</strong>: ${escH(summaryText || displayTitle || '')}</li>`;

    if (editArea) {
      const ul = editArea.querySelector('ul');
      if (ul) {
        ul.insertAdjacentHTML('beforeend', itemHTML);
      } else {
        editArea.insertAdjacentHTML('beforeend', `<ul>${itemHTML}</ul>`);
      }
    }
    const buffer = document.createElement('div');
    buffer.innerHTML = this.aiSummaryHtml || '';
    const ul = buffer.querySelector('ul');
    if (ul) {
      ul.insertAdjacentHTML('beforeend', itemHTML);
    } else {
      buffer.insertAdjacentHTML('beforeend', `<ul>${itemHTML}</ul>`);
    }
    this.setAISummaryContent(buffer.innerHTML);

    const reviewDateStr = this.getReviewDateValue();
    const isCurrentNoteSummary = (typeof currentNote !== 'undefined' && currentNote && 
      (currentNote.id === `summary-${reviewDateStr}` || currentNote.path === `notes/daily-summary-${reviewDateStr}.html`));
    if (isCurrentNoteSummary && currentNote && editArea) {
      changeNote(currentNote, { mainHTML: editArea.innerHTML });
    }

    await this.autosaveAISummaryNote();
    if (typeof toast === 'function') {
      toast(t('dailyreview.noteInsertedToast') || 'Note insérée dans le résumé');
    }
  },

  switchStep5Tab(tabName: string): void {
    if (tabName === 'note' || tabName === 'list' || tabName === 'workstreams') {
      this.step5ActiveTab = tabName;
      this.setView({ step5Tab: tabName });
    }

    if (tabName === 'note') {
      this.mountStep5NoteEditor();
    } else if (tabName === 'list') {
      this.refreshStep5SummariesList();
    } else if (tabName === 'workstreams') {
      this.renderStep5WorkstreamUpdatesList();
    }
  },

  async refreshStep5SummariesList(): Promise<void> {
    const bridge = dailyReviewStoreBridge;
    if (!bridge || typeof bridge.syncStep5MeetingSummaries !== 'function') return;

    const dateStr = this.getReviewDateValue();
    const targetNotes = this.collectTodayNotes(dateStr);
    this.todayNotes = targetNotes;

    const items = [];
    for (const n of targetNotes) {
      let summaryText = n.summary || '';
      if (!summaryText && n.path && typeof StorageAPI !== 'undefined' && typeof StorageAPI.readNoteContent === 'function') {
        try {
          const rawHtml = await StorageAPI.readNoteContent(n.path);
          const parsed = (typeof parseNoteHTML === 'function') ? parseNoteHTML(rawHtml) : null;
          if (parsed && parsed.summaryHTML) summaryText = parsed.summaryHTML;
          else if (parsed && parsed.previewText) summaryText = parsed.previewText;
        } catch (err) {}
      }
      items.push({
        path: n.path,
        title: n.title || (typeof t === 'function' ? t('common.untitled') : 'Sans titre'),
        group: n.group || undefined,
        summaryHtml: summaryText,
      });
    }
    bridge.syncStep5MeetingSummaries(items);
  },

  scheduleAutosaveAISummaryNote(delay = 1500): void {
    if (this._autosaveSummaryTimer) clearTimeout(this._autosaveSummaryTimer);
    this._autosaveSummaryTimer = setTimeout(() => {
      this._autosaveSummaryTimer = null;
      this.autosaveAISummaryNote();
    }, delay);
  },

  async autosaveAISummaryNote(): Promise<void> {
    const editArea = getMainEditorElement();
    
    const reviewDateStr = this.getReviewDateValue();
    const defaultTitle = this.getDefaultDailySummaryTitle();
    const isCurrentNoteSummary = (typeof currentNote !== 'undefined' && currentNote && 
      (currentNote.id === `summary-${reviewDateStr}` || currentNote.path === `notes/daily-summary-${reviewDateStr}.html`));

    const rawTitle = (this.aiSummaryTitle || '').trim()
      || (isCurrentNoteSummary && currentNote?.title ? currentNote.title : null)
      || defaultTitle;
    const title = this.isMeetingTitle(rawTitle) ? defaultTitle : rawTitle;

    const contentHTML = (editArea && editArea.innerHTML.trim()) 
      || (isCurrentNoteSummary && currentNote?.mainHTML ? currentNote.mainHTML : '')
      || (this.aiSummaryHtml || '').trim();
    
    if (!contentHTML || contentHTML === '<p><br></p>' || contentHTML === '<p></p>') {
      return;
    }

    try {
      const summaryPath = `notes/daily-summary-${reviewDateStr}.html`;
      
      const newHTML = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="group-tags" content="Summary">
  <meta name="major-topic-tags" content="Daily Summary">
  <meta name="topic-tags" content="">
  <meta name="extra-tags" content="">
  <title>${title}</title>
</head>
<body>
  <main>
    ${contentHTML}
  </main>
</body>
</html>`;

      if (typeof StorageAPI !== 'undefined' && typeof StorageAPI.writeNoteContent === 'function') {
        await StorageAPI.writeNoteContent(summaryPath, newHTML);
      }
      
      const manifestItem: DailyReviewNoteItem = {
        id: `summary-${reviewDateStr}`,
        path: summaryPath,
        title: title,
        date: reviewDateStr,
        group_tags: ["Summary"],
        major_topic_tags: ["Daily Summary"],
        topic_tags: [],
        extra_tags: [],
        summary: contentHTML.slice(0, 500),
        preview: (typeof htmlToPlainText === 'function' ? htmlToPlainText(contentHTML) : _stripHtml(contentHTML)).slice(0, 300),
        reviewed: true,
        modified: new Date().toISOString()
      };

      if (typeof manifest !== 'undefined' && Array.isArray(manifest)) {
        const mfIdx = manifest.findIndex(item => item.path === summaryPath);
        setNotes(mfIdx !== -1
          ? manifest.map((item, i) => (i === mfIdx ? { ...item, ...manifestItem } : item))
          : [...manifest, manifestItem]);
      }
      
      if (typeof saveManifest === 'function') {
        await saveManifest();
      }
    } catch (err) {
      console.warn('Autosave daily summary note failed:', err);
    }
  },

  async saveAISummaryNote(): Promise<boolean> {
    const editArea = getMainEditorElement();
    
    const reviewDateStr = this.getReviewDateValue();
    const defaultTitle = this.getDefaultDailySummaryTitle();
    const isCurrentNoteSummary = (typeof currentNote !== 'undefined' && currentNote && 
      (currentNote.id === `summary-${reviewDateStr}` || currentNote.path === `notes/daily-summary-${reviewDateStr}.html`));

    const rawTitle = (this.aiSummaryTitle || '').trim()
      || (isCurrentNoteSummary && currentNote?.title ? currentNote.title : null)
      || defaultTitle;
    const title = this.isMeetingTitle(rawTitle) ? defaultTitle : rawTitle;

    const contentHTML = (editArea && editArea.innerHTML.trim()) 
      || (isCurrentNoteSummary && currentNote?.mainHTML ? currentNote.mainHTML : '')
      || (this.aiSummaryHtml || '').trim();
    
    if (!contentHTML || contentHTML === '<p><br></p>' || contentHTML === '<p></p>') {
      toast(t('dailyreview.emptySummaryWarning') || "Veuillez saisir un contenu pour le résumé quotidien.", true);
      return false;
    }
    
    const summaryPath = `notes/daily-summary-${reviewDateStr}.html`;
    
    try {
      const newHTML = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="group-tags" content="Summary">
  <meta name="major-topic-tags" content="Daily Summary">
  <meta name="topic-tags" content="">
  <meta name="extra-tags" content="">
  <title>${title}</title>
</head>
<body>
  <main>
    ${contentHTML}
  </main>
</body>
</html>`;
      
      if (typeof StorageAPI !== 'undefined' && typeof StorageAPI.writeNoteContent === 'function') {
        await StorageAPI.writeNoteContent(summaryPath, newHTML);
      }
      
      const date = this.getReviewDateValue();
      const manifestItem: DailyReviewNoteItem = {
        id: `summary-${date}`,
        path: summaryPath,
        title: title,
        date: date,
        group_tags: ["Summary"],
        major_topic_tags: ["Daily Summary"],
        topic_tags: [],
        extra_tags: [],
        summary: contentHTML.slice(0, 500),
        preview: (typeof htmlToPlainText === 'function' ? htmlToPlainText(contentHTML) : _stripHtml(contentHTML)).slice(0, 300),
        reviewed: true,
        modified: new Date().toISOString()
      };
      
      const mfIdx = manifest.findIndex(item => item.path === summaryPath);
      setNotes(mfIdx !== -1
        ? manifest.map((item, i) => (i === mfIdx ? { ...item, ...manifestItem } : item))
        : [...manifest, manifestItem]);
      
      await saveManifest({ force: true });
      await rebuildIndexHTML();
      
      if (typeof notifyDailyReviewNoteChanged === 'function') {
        notifyDailyReviewNoteChanged(summaryPath, { date, noteId: manifestItem.id });
      }
      
      toast(t('dailyreview.summarySavedToast') || "Résumé quotidien enregistré avec succès !");
      return true;
    } catch (e) {
      console.error('Failed to save daily summary note', e);
      toast(t('common.saveFailed', { message: e instanceof Error ? e.message : String(e) }), true);
      return false;
    }
  },
});
