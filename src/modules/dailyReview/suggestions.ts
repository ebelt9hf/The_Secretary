import { getMainEditorElement } from '../../store/noteEditorHostStore';
import { dailyReviewStoreBridge } from '../../store/dailyReviewStore';
import { isPlannerEventModalOpen } from '../../store/plannerDialogsStore';
import { definePart } from './controller';
import { drWin } from './shared';
import type {
  DailyReviewNoteItem,
  DailyReviewPlannerEvent,
  DailyReviewTodoItem,
  DailyReviewSuggestionEntry,
  WorkstreamMemoryEngineShape,
  EisenhowerUtilsShape,
  TaskGraphEngineShape,
} from './types';
import { addPlannerEvents } from '../../store/domain/plannerDataStore';
import { addTodos, changeTodo } from '../../store/domain/todosStore';
import { changeNote } from '../../store/domain/notesStore';

declare const currentNote: DailyReviewNoteItem | null | undefined;
declare const plannerEvents: DailyReviewPlannerEvent[];
declare const todosManifest: DailyReviewTodoItem[];
declare const WorkstreamMemoryEngine: WorkstreamMemoryEngineShape | undefined;
declare const EisenhowerUtils: EisenhowerUtilsShape | undefined;
declare const TaskGraphEngine: TaskGraphEngineShape | undefined;
declare function t(key: string, params?: Record<string, unknown>): string;
declare function toast(msg: string, isError?: boolean): void;
declare function escH(s: string | null | undefined): string;
declare function formatLocalDateValue(value: Date | string): string;
declare function renderPlanner(): void;
declare function savePlanner(): Promise<void> | void;
declare function openPlanEventModal(opts?: Record<string, unknown>): void;
declare function saveTodosManifest(): Promise<void>;
declare function refreshTodoViews(): void;
declare function notifyDailyReviewNoteChanged(path: string, extra?: Record<string, unknown>): void;
declare function resolveColleagueId(name: string, opts?: Record<string, unknown>): string;
declare function timeToMinutes(tStr: string, isEnd?: boolean): number;
declare function formatMinutesToHHMM(mins: number): string;
declare function generateUniqueId(prefix: string): string;
declare function openTodoOverlay(todoId: string): void;
declare function openCreateWorkstreamModal(opts: Record<string, unknown>): void;
declare function saveLocalSettings(): void;
declare function saveFolderSettingsDebounced(): void;

/** The suggested todos, calendar blocks and workstreams. */
export const suggestionsPart = definePart({
  _syncStep5SuggestionsToReact(mode: 'empty' | 'regenerate-prompt' | 'list' = 'list'): boolean {
    const bridge = dailyReviewStoreBridge;
    if (!bridge || typeof bridge.syncStep5Suggestions !== 'function') return false;

    const showWorkstreams = mode === 'regenerate-prompt'
      ? false
      : (drWin().settings?.ai?.suggestWorkstreams !== false);

    bridge.syncStep5Suggestions({
      mode,
      showWorkstreams,
      suggestedWorkstreams: Array.isArray(this.suggestedWorkstreams)
        ? this.suggestedWorkstreams.map((wsItem) => {
            const tags = wsItem.tags || {};
            const tagDisplay = [tags.group, tags.major, tags.topic].filter(Boolean).join(' / ');
            return {
              topicName: wsItem.createdName || wsItem.topic_name || wsItem.workstream || wsItem.title || 'Workstream',
              reason: wsItem.reason || '',
              scope: wsItem.scope || '',
              tagDisplay,
              created: Boolean(wsItem.created),
              createdName: wsItem.createdName || undefined,
            };
          })
        : [],
      suggestions: Array.isArray(this.currentSuggestions)
        ? this.currentSuggestions.map((item) => ({
            title: item.title || '',
            duration: item.duration || 0,
            priority: item.priority || 'Medium',
            isUpdate: Boolean(item.isUpdate),
            dependsOn: item.dependsOn || '',
            reason: item.reason || '',
            actionState: item._actionState || undefined,
          }))
        : [],
    });
    return true;
  },

  renderAISuggestionsList(): void {
    this._syncStep5SuggestionsToReact('list');
  },

  appendSuggestionToSummaryText(title: string, type: string): void {
    const editArea = getMainEditorElement();

    const html = this.aiSummaryHtml || '';
    
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = html;

    const headings = Array.from(tempDiv.querySelectorAll('h3, h4, h2, p strong, p b, strong, b'));
    let pendingHeading: Element | null = null;
    
    for (const h of headings) {
      const text = (h.textContent || '').toLowerCase();
      if (text.includes(t('dailyreview.summarySectionPending').toLowerCase()) ||
          text.includes('pending/new topics') || 
          text.includes('sujets en attente') || 
          text.includes('offene/neue themen') || 
          text.includes('en attente/nouveaux') ||
          text.includes('topics to tackle')) {
        pendingHeading = h;
        break;
      }
    }

    const typeLabelKeys: Record<string, string> = { workstream: 'todo.workstreamLabel', session: 'dailyreview.workSession' };
    const typeLabel = t(typeLabelKeys[type] || 'team.taskFallback');

    const newListItemHtml = `<li><strong>${escH(typeLabel)}</strong> : ${escH(title)}</li>`;

    if (pendingHeading) {
      let nextSibling = pendingHeading.nextElementSibling;
      if (!nextSibling && pendingHeading.parentElement && pendingHeading.parentElement !== tempDiv) {
        nextSibling = pendingHeading.parentElement.nextElementSibling;
      }

      let listEl: Element | null = null;
      let siblingToCheck = nextSibling;
      for (let i = 0; i < 3 && siblingToCheck; i++) {
        if (siblingToCheck.tagName === 'UL' || siblingToCheck.tagName === 'OL') {
          listEl = siblingToCheck;
          break;
        }
        siblingToCheck = siblingToCheck.nextElementSibling;
      }

      if (listEl) {
        listEl.innerHTML += `\n${newListItemHtml}`;
      } else {
        const newList = document.createElement('ul');
        newList.innerHTML = newListItemHtml;
        pendingHeading.insertAdjacentElement('afterend', newList);
      }
    } else {
      const sectionHeading = t('dailyreview.summarySectionPending');
      
      const newSection = document.createElement('div');
      newSection.innerHTML = `<h3 style="margin-top: 1rem; margin-bottom: 0.5rem;">${sectionHeading}</h3><ul>${newListItemHtml}</ul>`;
      tempDiv.appendChild(newSection);
    }

    const updatedHTML = tempDiv.innerHTML;
    this.setAISummaryContent(updatedHTML);
    if (editArea) editArea.innerHTML = updatedHTML;
    const reviewDateStr = this.getReviewDateValue();
    const isCurrentNoteSummary = (typeof currentNote !== 'undefined' && currentNote && 
      (currentNote.id === `summary-${reviewDateStr}` || currentNote.path === `notes/daily-summary-${reviewDateStr}.html`));
    if (isCurrentNoteSummary && currentNote) {
      changeNote(currentNote, { mainHTML: updatedHTML });
    }
    this.scheduleAutosaveAISummaryNote();
  },

  async createTodoFromSuggestion(index: number): Promise<void> {
    if (!Array.isArray(this.currentSuggestions) || !this.currentSuggestions[index]) return;
    const item = this.currentSuggestions[index];
    const date = formatLocalDateValue(new Date());
    const cleanTitle = (item.title || '').trim();
    const cleanTitleLow = cleanTitle.toLowerCase();

    // Check if a matching open todo already exists in the manifest
    const existingTodo = todosManifest.find(todoItem =>
      todoItem && todoItem.priority !== 'Done' && (
        (item.targetTodoId && todoItem.id === item.targetTodoId) ||
        (item.todoId && todoItem.id === item.todoId) ||
        (todoItem.title && todoItem.title.trim().toLowerCase() === cleanTitleLow)
      )
    );

    if (existingTodo) {
      item.todoId = existingTodo.id;
      changeTodo(existingTodo, { priority: 'High', eisenhowerQuadrant: 'Q1' });
      if (typeof existingTodo.eisenhowerY === 'number') {
        changeTodo(existingTodo, { eisenhowerY: Math.min(existingTodo.eisenhowerY, 25) });
      }
      // Add dependency if specified and not circular
      if (item.dependsOn) {
        const dependsOn = Array.isArray(existingTodo.depends_on) ? existingTodo.depends_on : [];
        const candidatePrereqId = item.dependsOn;
        let isValid = true;
        if (typeof TaskGraphEngine !== 'undefined' && typeof TaskGraphEngine.validateNoCircularDependency === 'function') {
          const res = TaskGraphEngine.validateNoCircularDependency(existingTodo.id, candidatePrereqId);
          if (res && res.valid === false) isValid = false;
        }
        if (isValid && !dependsOn.includes(candidatePrereqId)) {
          changeTodo(existingTodo, { depends_on: [...dependsOn, candidatePrereqId] });
        }
      }
      changeTodo(existingTodo, { modified: date });
      if (typeof saveTodosManifest === 'function') await saveTodosManifest();
      if (typeof refreshTodoViews === 'function') refreshTodoViews();

      // Trigger targeted event that daily review note / item changed
      const reviewDateStr = this.getReviewDateValue();
      const summaryPath = `notes/daily-summary-${reviewDateStr}.html`;
      if (typeof notifyDailyReviewNoteChanged === 'function') {
        notifyDailyReviewNoteChanged(summaryPath, { todoId: existingTodo.id, date: reviewDateStr });
      }

      const elevatedLabel = t('dailyreview.aiSuggestionUpdated') || '✓ Priority Elevated';
      item._actionState = {
        kind: 'todo-elevated',
        label: elevatedLabel,
        displayText: existingTodo.title || item.title || '',
        todoId: existingTodo.id,
      };
      this._syncStep5SuggestionsToReact('list');
      toast(t('dailyreview.aiSuggestionUpdatedToast', { title: existingTodo.title }) || `Importance & priority elevated for: ${existingTodo.title}`);
      this.appendSuggestionToSummaryText(existingTodo.title, 'todo');
      return;
    }
    
    const todoId = item.todoId || 'todo-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
    item.todoId = todoId;

    let x: number | null = null;
    let y: number | null = null;

    if (typeof item.eisenhowerX === 'number' && Number.isFinite(item.eisenhowerX)) {
      x = Math.max(0, Math.min(100, item.eisenhowerX));
    } else if (typeof item.urgencyPct === 'number' && Number.isFinite(item.urgencyPct)) {
      x = Math.max(0, Math.min(100, 100 - item.urgencyPct));
    }

    if (typeof item.eisenhowerY === 'number' && Number.isFinite(item.eisenhowerY)) {
      y = Math.max(0, Math.min(100, item.eisenhowerY));
    } else if (typeof item.importancePct === 'number' && Number.isFinite(item.importancePct)) {
      y = Math.max(0, Math.min(100, 100 - item.importancePct));
    }

    let quadrant = item.quadrant || item.eisenhowerQuadrant;
    if (!quadrant && x !== null && y !== null && typeof EisenhowerUtils !== 'undefined' && EisenhowerUtils.getQuadrantFromCoords) {
      quadrant = EisenhowerUtils.getQuadrantFromCoords(x, y);
    }
    if (!quadrant) quadrant = (item.priority === "High" ? "Q1" : (item.askedBy ? "Q2" : (item.priority === "Low" ? "Q3" : "Q2")));

    if (x === null || y === null) {
      const def = (typeof EisenhowerUtils !== 'undefined' && EisenhowerUtils.getDefaultCoordsForQuadrant)
        ? EisenhowerUtils.getDefaultCoordsForQuadrant(quadrant, todoId || item.title)
        : { x: quadrant === 'Q1' || quadrant === 'Q3' ? 25 : 75, y: quadrant === 'Q1' || quadrant === 'Q2' ? 25 : 75 };
      if (x === null) x = def.x;
      if (y === null) y = def.y;
    }

    const priority = (typeof EisenhowerUtils !== 'undefined' && EisenhowerUtils.getPriorityForQuadrant)
      ? EisenhowerUtils.getPriorityForQuadrant(quadrant)
      : (item.priority || "Medium");

    const ownerUser = item.owner || item.assignee || drWin().settings?.username || 'me';
    const reporterUser = item.askedBy || item.reporter || '';

    const todo: DailyReviewTodoItem = {
      id: todoId,
      title: (item.title || '').slice(0, 120),
      priority: priority,
      eisenhowerQuadrant: quadrant,
      eisenhowerX: Math.round(x * 10) / 10,
      eisenhowerY: Math.round(y * 10) / 10,
      ownerId: (typeof resolveColleagueId === 'function' ? resolveColleagueId(ownerUser, { allowMe: true }) : 'me') || "me",
      owner: ownerUser,
      askedById: (typeof resolveColleagueId === 'function' ? resolveColleagueId(reporterUser) : '') || "",
      askedBy: reporterUser,
      dueDate: item.dueDate || "",
      noteId: item.noteId || "",
      noteTodoMarkerId: todoId,
      depends_on: item.dependsOn ? [item.dependsOn] : [],
      context: item.context || "Daily review suggestion",
      created: date,
      modified: date
    };
    
    try {
      if (!todosManifest.some(todoItem => todoItem && todoItem.id === todoId)) {
        addTodos(todo);
        if (typeof saveTodosManifest === 'function') await saveTodosManifest();
      }
      if (typeof refreshTodoViews === 'function') refreshTodoViews();
      
      const reviewDateStr = this.getReviewDateValue();
      const summaryPath = `notes/daily-summary-${reviewDateStr}.html`;
      if (typeof notifyDailyReviewNoteChanged === 'function') {
        notifyDailyReviewNoteChanged(summaryPath, { todoId: todo.id, date: reviewDateStr });
      }
      
      // Replace action buttons with an interactive task chip
      const createdLabel = t('dailyreview.aiSuggestionCreated') || '✓ Created';
      item._actionState = {
        kind: 'todo-created',
        label: createdLabel,
        displayText: item.title || '',
        todoId: item.todoId,
      };
      this._syncStep5SuggestionsToReact('list');
      toast(t('dailyreview.aiSuggestionBoardBtn') ? (t('dailyreview.aiSuggestionCreated') + ' — ' + item.title).slice(0, 80) : '✓ Task added to Board');
      this.appendSuggestionToSummaryText(item.title, 'todo');
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), true);
    }
  },
  
  async planTimeFromSuggestion(index: number): Promise<void> {
    if (!Array.isArray(this.currentSuggestions) || !this.currentSuggestions[index]) return;
    const item = this.currentSuggestions[index];
    const date = formatLocalDateValue(new Date());
    const cleanTitle = (item.title || '').trim();
    const cleanTitleLow = cleanTitle.toLowerCase();

    try {
      const targetDate = new Date(this.getReviewDateValue());
      targetDate.setDate(targetDate.getDate() + 1);
      
      const jsDay = targetDate.getDay();
      if (jsDay === 6) targetDate.setDate(targetDate.getDate() + 2);
      else if (jsDay === 0) targetDate.setDate(targetDate.getDate() + 1);
      
      const dateStr = formatLocalDateValue(targetDate);
      
      const workStart = drWin().settings?.ui?.workStartTime || "09:00";
      const workEnd = drWin().settings?.ui?.workEndTime || "17:00";
      
      const [startH, startM] = workStart.split(':').map(Number);
      const [endH, endM] = workEnd.split(':').map(Number);
      
      const startMin = (startH || 9) * 60 + (startM || 0);
      const endMin = (endH || 17) * 60 + (endM || 0);
      const durationMinutes = item.duration || 30;
      
      const dayEvents = plannerEvents.filter(e => e && e.date === dateStr);
      
      const parseMin = (tStr: string | undefined, isEnd = false): number => {
        if (typeof timeToMinutes === 'function' && tStr) return timeToMinutes(tStr, isEnd);
        if (!tStr) return NaN;
        const parts = tStr.split(':').map(Number);
        return parts[0] * 60 + (parts[1] || 0);
      };

      const busySlots = dayEvents.map(e => {
        const start = parseMin(e.startTime);
        const end = (isNaN(parseMin(e.endTime, true)) ? start + Number(e.duration || 30) : parseMin(e.endTime, true));
        return { start, end };
      }).filter(s => !isNaN(s.start) && !isNaN(s.end))
        .sort((a, b) => a.start - b.start);
      
      let chosenStart = startMin;
      for (const slot of busySlots) {
        if (chosenStart + durationMinutes <= slot.start) {
          break;
        }
        chosenStart = Math.max(chosenStart, slot.end);
      }
      
      if (chosenStart + durationMinutes > endMin) {
        chosenStart = busySlots.length > 0 ? busySlots[busySlots.length - 1].end : startMin;
      }
      
      const startTime = formatMinutesToHHMM(chosenStart);
      const endTime = formatMinutesToHHMM(chosenStart + durationMinutes);
      
      // Check if a matching open todo already exists in the manifest
      const existingTodo = todosManifest.find(todoItem =>
        todoItem && todoItem.priority !== 'Done' && (
          (item.todoId && todoItem.id === item.todoId) ||
          (todoItem.title && todoItem.title.trim().toLowerCase() === cleanTitleLow)
        )
      );

      let todoId: string;
      if (existingTodo) {
        changeTodo(existingTodo, { priority: 'High', eisenhowerQuadrant: 'Q1' });
        if (typeof existingTodo.eisenhowerY === 'number') {
          changeTodo(existingTodo, { eisenhowerY: Math.min(existingTodo.eisenhowerY, 25) });
        }
        changeTodo(existingTodo, { dueDate: dateStr, modified: date });
        if (typeof saveTodosManifest === 'function') await saveTodosManifest();
        if (typeof refreshTodoViews === 'function') refreshTodoViews();
        todoId = existingTodo.id;
        item.todoId = todoId;
      } else {
        todoId = item.todoId || (typeof generateUniqueId === 'function' ? generateUniqueId('todo') : ('todo-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6)));
        item.todoId = todoId;

        const quadrant = item.quadrant || item.eisenhowerQuadrant || (item.priority === "High" ? "Q1" : "Q2");
        const priority = (typeof EisenhowerUtils !== 'undefined' && EisenhowerUtils.getPriorityForQuadrant)
          ? EisenhowerUtils.getPriorityForQuadrant(quadrant)
          : (item.priority || "Medium");

        const ownerUser = item.owner || item.assignee || drWin().settings?.username || 'me';
        const reporterUser = item.askedBy || item.reporter || '';

        const todo: DailyReviewTodoItem = {
          id: todoId,
          title: (item.title || '').slice(0, 120),
          priority: priority,
          eisenhowerQuadrant: quadrant,
          ownerId: (typeof resolveColleagueId === 'function' ? resolveColleagueId(ownerUser, { allowMe: true }) : 'me') || "me",
          owner: ownerUser,
          askedById: (typeof resolveColleagueId === 'function' ? resolveColleagueId(reporterUser) : '') || "",
          askedBy: reporterUser,
          dueDate: dateStr,
          noteId: item.noteId || "",
          noteTodoMarkerId: todoId,
          context: item.context || "Daily review suggestion",
          created: date,
          modified: date
        };

        if (!todosManifest.some(todoItem => todoItem && todoItem.id === todoId)) {
          addTodos(todo);
          if (typeof saveTodosManifest === 'function') await saveTodosManifest();
        }
        if (typeof refreshTodoViews === 'function') refreshTodoViews();
      }

      const newEvent: DailyReviewPlannerEvent = {
        id: 'evt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        type: 'todo',
        title: item.title,
        date: dateStr,
        startTime: startTime,
        endTime: endTime,
        duration: durationMinutes,
        description: 'Suggested action from Daily Review.',
        todoId: todoId
      };
      item.eventId = newEvent.id;
      
      addPlannerEvents(newEvent);
      if (typeof savePlanner === 'function') await savePlanner();
      if (typeof renderPlanner === 'function') renderPlanner();

      // Replace action buttons with a planner confirmation chip
      const createdLabel = existingTodo ? (t('dailyreview.aiSuggestionUpdated') || '✓ Priority Elevated') : (t('dailyreview.aiSuggestionCreated') || '✓ Created');
      item._actionState = {
        kind: 'planned',
        label: createdLabel,
        displayText: `${startTime}–${endTime}: ${item.title}`,
        eventId: newEvent.id,
        todoId: item.todoId || '',
      };
      this._syncStep5SuggestionsToReact('list');
      toast(t('dailyreview.plannedToast', { date: dateStr, start: startTime, end: endTime }));
      this.appendSuggestionToSummaryText(item.title, 'session');
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), true);
    }
  },

  openPlanEventFromSuggestion(eventId: string, todoId?: string, index?: number): void {
    if (!eventId) {
      if (todoId && typeof openTodoOverlay === 'function') {
        openTodoOverlay(todoId);
      }
      return;
    }
    const ev = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents))
      ? plannerEvents.find(e => e && e.id === eventId)
      : null;
    if (ev && typeof openPlanEventModal === 'function') {
      openPlanEventModal(ev);
      if (index !== undefined && index !== null) {
        const checkInterval = setInterval(() => {
          if (!isPlannerEventModalOpen()) {
            clearInterval(checkInterval);
            const updatedEv = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents))
              ? plannerEvents.find(e => e && e.id === eventId)
              : null;
            if (updatedEv) {
              const sTime = updatedEv.startTime || '';
              const eTime = updatedEv.endTime || '';
              const timing = (sTime && eTime) ? `${sTime}–${eTime}: ` : '';
              const actionState = this.currentSuggestions?.[index]?._actionState;
              if (actionState) {
                actionState.displayText = `${timing}${updatedEv.title || ''}`;
              }
              this._syncStep5SuggestionsToReact('list');
            }
          }
        }, 400);
      }
      return;
    }
    if (todoId && typeof openTodoOverlay === 'function') {
      openTodoOverlay(todoId);
    }
  },

  openCreateWorkstreamFromSuggestion(index: number): void {
    if (!Array.isArray(this.suggestedWorkstreams) || !this.suggestedWorkstreams[index]) return;
    const item = this.suggestedWorkstreams[index];
    const initialData = {
      topicName: item.topic_name || item.workstream || item.title || '',
      scope: item.scope || '',
      tags: item.tags || {},
      onCreated: (createdName?: string) => this.onWorkstreamCreatedFromSuggestion(index, createdName)
    };
    if (typeof openCreateWorkstreamModal === 'function') {
      openCreateWorkstreamModal(initialData);
    } else {
      console.warn('openCreateWorkstreamModal function not found');
    }
  },

  onWorkstreamCreatedFromSuggestion(index: number, createdName?: string): void {
    if (!Array.isArray(this.suggestedWorkstreams) || !this.suggestedWorkstreams[index]) return;
    const item = this.suggestedWorkstreams[index];
    const finalName = createdName || item.topic_name || item.workstream || item.title || 'Workstream';
    item.created = true;
    item.createdName = finalName;

    // 1. Refresh suggestion card to interactive confirmation chip
    this._syncStep5SuggestionsToReact('list');

    // 2. Append to daily review summary text
    this.appendSuggestionToSummaryText(finalName, 'workstream');

    // 3. Refresh Step 5 Workstreams tab & count badge
    if (!this.workstreamUpdateStatuses) {
      this.workstreamUpdateStatuses = [];
    }
    const alreadyPresent = this.workstreamUpdateStatuses.some(w => (w.workstream || w.name) === finalName);
    if (!alreadyPresent) {
      this.workstreamUpdateStatuses.push({
        workstream: finalName,
        status: 'synced',
        summary: item.scope || `Workstream created from daily review suggestion.`
      });
    }
    this.renderStep5WorkstreamUpdatesList();

    // 4. Force reload topic memory catalogs
    if (typeof WorkstreamMemoryEngine !== 'undefined' && typeof WorkstreamMemoryEngine.getTopicMemoriesCatalog === 'function') {
      WorkstreamMemoryEngine.getTopicMemoriesCatalog({ force: true }).catch(() => {});
    }
  },

  async createTodoForWorkstream(wsName: string): Promise<void> {
    if (!wsName) return;
    const todoId = 'todo_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    const date = formatLocalDateValue(new Date());
    const title = `${wsName}: Follow-up`;
    const todo: DailyReviewTodoItem = {
      id: todoId,
      title: title,
      priority: 'Medium',
      eisenhowerQuadrant: 'Q2',
      eisenhowerX: 75,
      eisenhowerY: 25,
      ownerId: (typeof resolveColleagueId === 'function' ? resolveColleagueId('me', { allowMe: true }) : 'me') || "me",
      owner: drWin().settings?.username || 'me',
      askedById: '',
      askedBy: '',
      dueDate: '',
      context: `Workstream: ${wsName}`,
      created: date,
      modified: date
    };
    addTodos(todo);
    if (typeof saveTodosManifest === 'function') await saveTodosManifest();
    if (typeof refreshTodoViews === 'function') refreshTodoViews();
    toast(`✓ ${t('dailyreview.aiSuggestionCreated') || 'Task created'}: "${title}"`);
    if (typeof openTodoOverlay === 'function') {
      openTodoOverlay(todoId);
    }
  },

  async planEventForWorkstream(wsName: string): Promise<void> {
    if (!wsName) return;
    const item: DailyReviewSuggestionEntry = {
      title: `${wsName}: ${t('retro.deepLabel')}`,
      duration: 45,
      priority: 'High',
      quadrant: 'Q2',
      workstream: wsName
    };
    if (!this.currentSuggestions) this.currentSuggestions = [];
    const idx = this.currentSuggestions.length;
    this.currentSuggestions.push(item);
    await this.planTimeFromSuggestion(idx);
  },

  toggleSuggestWorkstreams(enabled: boolean): void {
    const win = drWin();
    if (!win.settings) win.settings = {};
    if (!win.settings.ai) win.settings.ai = {};
    win.settings.ai.suggestWorkstreams = !!enabled;

    this.setView({ suggestWorkstreamsChecked: !!enabled });

    const drBridgeWs = dailyReviewStoreBridge;
    drBridgeWs?.setRegenSuggestWorkstreams?.(!!enabled);

    const hasStep5Content =
      (Array.isArray(this.suggestedWorkstreams) && this.suggestedWorkstreams.length > 0) ||
      (Array.isArray(this.currentSuggestions) && this.currentSuggestions.length > 0);
    if (hasStep5Content) {
      this._syncStep5SuggestionsToReact('list');
    }

    if (typeof saveLocalSettings === 'function') saveLocalSettings();
    if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
  },
});
