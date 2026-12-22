import { appChromeStoreBridge } from '../store/appChromeStore';
/**
 * Retrospective, Daily Review adaptive time tracker, and hover card module.
 * Replaces legacy `js/app-retro.js`.
 */

import {
  retroHoursBetween,
  retroCategorizeEvent,
  retroComputeTimeAllocation,
  computeRetroWeekBounds,
} from '../services/retroService';
import { navigateRetroWeekStore, requestRetroRefresh } from '../store/retroStore';
import { showRetroHover, hideRetroHover } from '../store/retroHoverStore';

// Legacy globals from unmigrated scripts (retired progressively in 3.8c-3.8h)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const host = (): Record<string, any> => window as unknown as Record<string, any>;

function getRetroWeekBounds(baseDate: Date) {
  const w = host();
  return computeRetroWeekBounds(baseDate, {
    locale: w.currentLang || 'en',
    formatDate: (d: Date) =>
      typeof w.formatLocalDateValue === 'function'
        ? w.formatLocalDateValue(d)
        : d.toISOString().split('T')[0],
    formatRangeLabel: (startStr: string, endStr: string) => {
      const t = w.t;
      return (typeof t === 'function' ? t('retro.rangeLabel', { start: startStr, end: endStr }) : '') || `${startStr} – ${endStr}`;
    },
  });
}

async function scanWeekHighlights(monday: Date, sunday: Date) {
  const w = host();
  const start = new Date(monday);
  start.setHours(0, 0, 0, 0);
  const end = new Date(sunday);
  end.setHours(23, 59, 59, 999);

  const manifest = Array.isArray(window.manifest) ? window.manifest : [];
  const weekNotes = manifest.filter((n) => {
    if (!n.date) return false;
    if ((n.major_topic_tags || []).includes('Daily Summary')) return false;
    if ((n.group_tags || []).includes('Retrospective')) return false;
    const d = new Date(`${n.date}T00:00:00`);
    return d >= start && d <= end;
  });

  const highlights: Array<{
    noteTitle: string;
    notePath: string;
    date: string;
    items: Array<{ type: string; text: string; items?: string[] }>;
  }> = [];
  let count = 0;

  for (const n of weekNotes) {
    try {
      const raw = await w.StorageAPI.readNoteContent(n.path);
      const parsed = w.parseNoteHTML(raw);
      const contentHTML = parsed.mainHTML || '';
      if (!contentHTML) continue;

      const parser = new DOMParser();
      const doc = parser.parseFromString(contentHTML, 'text/html');
      doc.querySelectorAll('header, nav, script, style').forEach((el) => el.remove());

      const items: Array<{ type: string; text: string; items?: string[] }> = [];
      const markElements = Array.from(doc.querySelectorAll('mark, .note-highlight'));
      markElements.forEach((m) => {
        if (m.parentElement && m.parentElement.closest('mark, .note-highlight')) return;

        const lis = m.querySelectorAll('li');
        if (lis.length > 0) {
          const listItems = Array.from(lis).map((li) => (li.textContent || '').trim()).filter(Boolean);
          if (listItems.length > 0) {
            items.push({ type: 'mark-list', items: listItems, text: (m.textContent || '').trim() });
          }
        } else {
          const text = (m.textContent || '').trim();
          if (text) items.push({ type: 'mark', text });
        }
      });

      const textContent = doc.body ? doc.body.textContent || '' : '';
      textContent.split('\n').forEach((line) => {
        if (line.toLowerCase().includes('#important')) {
          const cleanLine = line
            .replace(/#important/gi, '')
            .replace(/^[\s*\-+[\]\d.]*(?:\[[ xX]\])?\s*/, '')
            .trim();
          if (cleanLine) items.push({ type: 'important', text: cleanLine });
        }
      });

      if (items.length > 0) {
        highlights.push({
          noteTitle: n.title || parsed.title || n.path.split('/').pop()?.replace('.html', '') || '',
          notePath: n.path,
          date: n.date || '',
          items,
        });
        count += items.length;
      }
    } catch (e) {
      console.warn('Failed to scan note for highlights', n.path, e);
    }
  }

  return { highlights, count };
}

function getRetroRuntimeSnapshot() {
  const w = host();
  return {
    getTodoQuadrant: w.getTodoQuadrant,
    isDailyReviewDateReviewed: w.isDailyReviewDateReviewed,
    getCoveringOooEvent: w.getCoveringOooEvent,
    formatLocalDateValue: w.formatLocalDateValue,
    parseNoteHTML: w.parseNoteHTML,
    openTodoOverlay: w.openTodoOverlay,
    openNoteOverlay: w.openNoteOverlay,
    selectPlannerEvent: w.selectPlannerEvent,
    _getDayCapacity: w._getDayCapacity,
  };
}

export async function renderRetroPanel(options: Record<string, unknown> = {}): Promise<void> {
  requestRetroRefresh(options);
}

function navigateRetroWeek(offset: number): void {
  navigateRetroWeekStore(offset);
}

async function freezeRetroAction(
  year: number | string,
  week: number | string,
  startStr: string,
  endStr: string,
  sundayDateStr: string,
): Promise<void> {
  const w = host();
  const t = w.t || ((k: string) => k);
  const weekStr = `${year}-W${String(week).padStart(2, '0')}`;
  const existingPath = `notes/retro-${weekStr}.html`;
  const noteId = `retro-${weekStr}`;
  const manifest = Array.isArray(window.manifest) ? window.manifest : [];

  const alreadyExists = manifest.some((n) => n.id === noteId || n.path === existingPath);

  const confirmMsg = alreadyExists
    ? t('retro.freezeConfirmReplace', { week: weekStr }) || `A retrospective note already exists for week ${weekStr}. Replace it?`
    : t('retro.freezeConfirmNew', { week: weekStr }) || `Do you want to freeze the retrospective for week ${weekStr}?`;

  if (typeof w.showConfirmModal === 'function') {
    const ok = await w.showConfirmModal({
      title: t('retro.freezeConfirmLabel') || 'Freeze',
      message: confirmMsg,
      confirmText: t('retro.freezeConfirmLabel') || 'Freeze',
      cancelText: t('common.cancel') || 'Cancel',
    });
    if (!ok) return;
  } else if (!window.confirm(confirmMsg)) {
    return;
  }

  const rangeLabel = t('retro.rangeLabel', { start: startStr, end: endStr }) || `Week of ${startStr} to ${endStr}`;
  const cleanTabRetro = (t('topbar.retro') || 'Retrospective').replace('📊', '').trim();
  const downloadFilename = `${w.sanitizeFilename(`${cleanTabRetro} - ${rangeLabel}`)}.md`;

  let fileHandle: FileSystemFileHandle | null = null;
  if (typeof w.showSaveFilePicker === 'function') {
    try {
      fileHandle = await w.showSaveFilePicker({
        suggestedName: downloadFilename,
        types: [{ description: 'Markdown Files', accept: { 'text/markdown': ['.md'] } }],
      });
    } catch (err) {
      console.log('Save picker cancelled by user:', err);
      return;
    }
  }

  let md = '';
  let note: Record<string, unknown> | null = null;

  const steps = [
    {
      label: t('retro.progressScanning') || 'Scanning notes and velocity...',
      percentage: 35,
      duration: 400,
      action: async () => {},
    },
    {
      label: t('retro.progressGenerating') || 'Generating Markdown report...',
      percentage: 70,
      duration: 450,
      action: async () => {
        md =
          (t('retro.reportTitle', { week: weekStr, start: startStr, end: endStr }) ||
            `# Retrospective - Week ${weekStr} (${startStr} to ${endStr})`) + '\n\n';

        const stats = window._lastRetroTimeStats || {
          allocation: { deep: 0, sync: 0, call: 0, ooo: 0, admin: 0, total: 0 },
          focusRate: 0,
          interruptionIndex: 0,
          stashEntriesWeek: 0,
        };
        md += `## ${t('retro.reportTimeAllocation') || 'Time Allocation'}\n`;
        md += `- ${t('retro.deepWorkLabel') || 'Deep Work'}: ${stats.allocation.deep.toFixed(1)}h\n`;
        md += `- ${t('retro.syncLabel') || 'Sync'}: ${stats.allocation.sync.toFixed(1)}h\n`;
        md += `- ${t('retro.callLabel') || 'Call/Meeting'}: ${stats.allocation.call.toFixed(1)}h\n`;
        md += `- ${t('retro.oooLabel') || 'OOO'}: ${stats.allocation.ooo.toFixed(1)}h\n`;
        md += `- ${t('retro.adminLabel') || 'Admin'}: ${stats.allocation.admin.toFixed(1)}h\n`;
        md += `- Total: ${stats.allocation.total.toFixed(1)}h\n\n`;

        md += `## ${t('retro.reportDerivedMetrics') || 'Derived Metrics'}\n`;
        md += `- ${t('retro.focusRate') || 'Focus Rate'}: ${stats.focusRate.toFixed(1)}%\n`;
        md += `- ${t('retro.interruptionIndex') || 'Interruption Index'}: ${stats.allocation.deep > 0 ? stats.interruptionIndex.toFixed(2) : 'n/a'}\n`;
        md += `- ${t('retro.stashEntries') || 'Stash Entries (week)'}: ${stats.stashEntriesWeek}\n\n`;

        md += `## ${t('retro.reportHighlights') || 'Highlights'}\n`;
        const activeHighlights = (window._lastScannedHighlights || []) as Array<{
          noteTitle: string;
          date: string;
          items: Array<{ type: string; text: string; items?: string[] }>;
        }>;
        if (activeHighlights.length === 0) {
          md += `${t('retro.noHighlights') || 'No highlights for this week.'}\n\n`;
        } else {
          activeHighlights.forEach((h) => {
            md += `### ${h.noteTitle} (${h.date})\n`;
            h.items.forEach((item) => {
              if (item.type === 'mark-list' && item.items) {
                item.items.forEach((sub) => {
                  md += `  - ==${sub}==\n`;
                });
              } else if (item.type === 'mark') {
                md += `- ==${item.text}==\n`;
              } else {
                md += `- ⚠️ ${item.text}\n`;
              }
            });
            md += '\n';
          });
        }

        md += `## ${t('retro.reportSummaries') || 'Daily Summaries'}\n`;
        const weekSunday = new Date(`${sundayDateStr}T23:59:59.999`);
        const weekMonday = new Date(weekSunday);
        weekMonday.setDate(weekSunday.getDate() - 6);
        weekMonday.setHours(0, 0, 0, 0);

        const dailySummariesThisWeek = manifest.filter((n) => {
          if (!n.date || !(n.major_topic_tags || []).includes('Daily Summary')) return false;
          const noteDate = new Date(`${n.date}T00:00:00`);
          return noteDate >= weekMonday && noteDate <= weekSunday;
        });

        const dayNames = (t('week.dayNames') as string[]) || [
          'Monday',
          'Tuesday',
          'Wednesday',
          'Thursday',
          'Friday',
          'Saturday',
          'Sunday',
        ];
        const plannerEvents = Array.isArray(window.plannerEvents) ? window.plannerEvents : [];
        let summariesReport = '';

        for (let i = 0; i < 7; i++) {
          const colDate = new Date(weekMonday);
          colDate.setDate(weekMonday.getDate() + i);
          const colDateStr = w.formatLocalDateValue(colDate);
          const jsDay = colDate.getDay();
          const isWorkingDay = (window.settings?.ui?.workingDays || [1, 2, 3, 4, 5]).includes(jsDay);
          const summaryNote = dailySummariesThisWeek.find((n) => n.date === colDateStr);
          const hasBlockSchedule = plannerEvents.some((ev) => ev.date === colDateStr);

          if (!isWorkingDay && !hasBlockSchedule) continue;

          const dayName = dayNames[jsDay === 0 ? 6 : jsDay - 1] || '';
          if (summaryNote) {
            summariesReport += `### ${dayName} (${summaryNote.date}) - ${summaryNote.title}\n`;
            try {
              const html = await w.StorageAPI.readNoteContent(summaryNote.path);
              const text =
                new DOMParser().parseFromString(w.parseNoteHTML(html).mainHTML || '', 'text/html').body.textContent ||
                '';
              summariesReport += `${text.trim()}\n\n`;
            } catch (err) {
              summariesReport += `*Error reading summary: ${(err as Error).message}*\n\n`;
            }
          } else {
            summariesReport += `### ${dayName} (${colDateStr})\n*${t('retro.noSummaries') || 'No daily summary.'}*\n\n`;
          }
        }
        md += summariesReport || `*${t('retro.noSummaries') || 'No daily summaries for this week.'}*\n\n`;

        md += `## ${t('retro.reportVelocity') || 'Velocity'}\n`;
        const activeVelocity = (window._lastScannedVelocity || []) as Array<{ title: string; priority: string }>;
        if (activeVelocity.length === 0) {
          md += `${t('retro.noVelocity') || 'No tasks completed this week.'}\n`;
        } else {
          activeVelocity.forEach((todo) => {
            md += `- [x] ${todo.title} (${todo.priority})\n`;
          });
        }

        md += `\n## ${t('retro.reportDebt') || 'Debt'}\n`;
        const activeDebt = (window._lastScannedDebt || []) as Array<{ title: string; priority: string }>;
        if (activeDebt.length === 0) {
          md += `${t('retro.noDebt') || 'No active debt.'}\n`;
        } else {
          activeDebt.forEach((todo) => {
            md += `- [ ] ${todo.title} (${t('todo.priority') || 'Priority'}: ${todo.priority})\n`;
          });
        }

        const defaultTitle = t('retro.defaultNoteTitle', { week: weekStr }) || `Retrospective - Week ${weekStr}`;
        note = {
          id: noteId,
          path: existingPath,
          title: defaultTitle,
          date: sundayDateStr,
          group_tags: ['Retrospective'],
          major_topic_tags: [],
          topic_tags: [],
          extra_tags: [],
          mainHTML: w.mdToPreviewHTML(md),
        };
      },
    },
    {
      label: t('retro.progressSaving') || 'Saving retrospective note...',
      percentage: 100,
      duration: 400,
      action: async () => {
        if (!note) return;
        const html = w.buildNewNoteHTML(note);
        await w.StorageAPI.writeNoteContent(existingPath, html);
        w.upsertManifest(note);
        await w.saveManifest();
        await w.rebuildIndexHTML();

        if (fileHandle) {
          try {
            const writable = await fileHandle.createWritable();
            await writable.write(md);
            await writable.close();
          } catch (err) {
            console.error('Failed to write file handle:', err);
            w.toast(t('retro.writeMarkdownError') || 'Error while writing the Markdown file.', true);
          }
        } else {
          w.downloadTextFile(downloadFilename, md);
        }
      },
    },
  ];

  try {
    await w.showProgressDialog(t('retro.progressTitle') || 'Freeze Retrospective', steps);
    w.toast(t('common.noteSaved') || 'Retrospective frozen successfully!');
    if (typeof w.renderBoard === 'function') w.renderBoard();
  } catch (e) {
    w.toast(t('common.saveFailed', { message: (e as Error).message }) || `Error while saving: ${(e as Error).message}`, true);
  }
}

interface DailyReviewTimeEntry {
  date: string;
  durationMinutes: number;
  noteCount: number;
  timePerNote: number;
  timestamp: number;
}

const DailyReviewTimeTracker = {
  STORAGE_KEY: 'secretary_daily_review_time_history',

  getHistory(): DailyReviewTimeEntry[] {
    try {
      const raw = localStorage.getItem(this.STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },

  recordSession(dateStr: string, durationMinutes: number, noteCount: number) {
    if (typeof durationMinutes !== 'number' || durationMinutes <= 0 || !Number.isFinite(durationMinutes)) return;
    const history = this.getHistory();
    const cleanNoteCount = Math.max(0, parseInt(String(noteCount), 10) || 0);
    const timePerNote = cleanNoteCount > 0 ? durationMinutes / cleanNoteCount : durationMinutes;

    const existingIndex = history.findIndex((h) => h.date === dateStr);
    const entry: DailyReviewTimeEntry = {
      date: dateStr,
      durationMinutes: parseFloat(durationMinutes.toFixed(2)),
      noteCount: cleanNoteCount,
      timePerNote: parseFloat(timePerNote.toFixed(2)),
      timestamp: Date.now(),
    };

    if (existingIndex >= 0) {
      history[existingIndex] = entry;
    } else {
      history.push(entry);
    }

    try {
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(history.slice(-50)));
    } catch {}

    updateRetroFlashAndHoverState();
  },

  getEstimate(todayNoteCount = 0) {
    const rawHistory = this.getHistory();
    if (!rawHistory || rawHistory.length < 3) {
      return null;
    }

    let validEntries = rawHistory.filter((e) => typeof e.durationMinutes === 'number' && e.durationMinutes >= 0.2);

    const countUnder30 = validEntries.filter((e) => e.durationMinutes <= 30).length;
    if (validEntries.length >= 4 && countUnder30 >= 3) {
      validEntries = validEntries.filter((e) => e.durationMinutes <= 30);
    }

    if (validEntries.length < 3) {
      return null;
    }

    const rates = validEntries.map((e) => {
      const n = Math.max(1, e.noteCount || 1);
      return e.durationMinutes / n;
    });

    const meanRate = rates.reduce((sum, val) => sum + val, 0) / rates.length;
    const variance = rates.reduce((sum, val) => sum + Math.pow(val - meanRate, 2), 0) / rates.length;
    const stdDev = Math.sqrt(variance);
    const cv = meanRate > 0 ? stdDev / meanRate : 0;

    if (cv > 1.25 && stdDev > 10) {
      return null;
    }

    const notesCount = Math.max(0, parseInt(String(todayNoteCount), 10) || 0);
    let estimatedMinutes = 0;

    if (notesCount > 0) {
      estimatedMinutes = Math.round(meanRate * notesCount);
      if (estimatedMinutes < 1) estimatedMinutes = 1;
    } else {
      const avgTotalDuration = validEntries.reduce((sum, e) => sum + e.durationMinutes, 0) / validEntries.length;
      const zeroNoteSessions = validEntries.filter((e) => e.noteCount === 0);
      if (zeroNoteSessions.length > 0) {
        estimatedMinutes = Math.round(
          zeroNoteSessions.reduce((s, e) => s + e.durationMinutes, 0) / zeroNoteSessions.length,
        );
      } else {
        estimatedMinutes = Math.max(1, Math.round(avgTotalDuration * 0.4));
      }
    }

    if (estimatedMinutes > 30) {
      return null;
    }

    return {
      minutes: estimatedMinutes,
      sampleCount: validEntries.length,
      meanRate: parseFloat(meanRate.toFixed(2)),
    };
  },
};

function isEndOfDayReviewWindow(): boolean {
  const w = host();
  if (w.activeTab === 'daily-review') {
    return false;
  }

  const drOpen = typeof w.SecretaryUI !== 'undefined' && w.SecretaryUI.overlays && w.SecretaryUI.overlays.get('dailyReview');
  if (drOpen && w.DailyReviewController && w.DailyReviewController.currentStep > 0) {
    return false;
  }

  const now = new Date();
  const todayStr = w.formatLocalDateValue(now);
  if (typeof w.isDailyReviewDateReviewed === 'function' && w.isDailyReviewDateReviewed(todayStr)) {
    return false;
  }

  let todayNotes: Array<{ reviewed?: boolean }> = [];
  if (typeof w.DailyReviewController !== 'undefined' && typeof w.DailyReviewController.collectTodayNotes === 'function') {
    todayNotes = w.DailyReviewController.collectTodayNotes(todayStr);
  } else {
    const manifest = Array.isArray(window.manifest) ? window.manifest : [];
    todayNotes = manifest.filter(
      (n) => n && n.date === todayStr && !String(n.id || '').startsWith('retro-') && !String(n.id || '').startsWith('summary-'),
    );
  }

  const unreviewedNotes = todayNotes.filter((n) => !n.reviewed);
  if (todayNotes.length === 0 || unreviewedNotes.length === 0) {
    return false;
  }

  const workingDays = window.settings?.ui?.workingDays || w.plannerWorkingDays || [1, 2, 3, 4, 5];
  const isWorkingDay = Array.isArray(workingDays) ? workingDays.includes(now.getDay()) : true;
  if (!isWorkingDay) {
    return false;
  }

  const workEndStr = window.settings?.ui?.workEndTime || w.workEndTime || '18:30';
  const workEndMins = typeof w.timeToMinutes === 'function' ? w.timeToMinutes(workEndStr) : 1110;
  if (!Number.isFinite(workEndMins)) return false;

  const windowStartMins = Math.max(0, workEndMins - 60);
  const currentMins = now.getHours() * 60 + now.getMinutes();

  return currentMins >= windowStartMins;
}

let _retroHoverCardHideTimer: ReturnType<typeof setTimeout> | null = null;

function updateRetroFlashAndHoverState(): void {
  const inWindow = isEndOfDayReviewWindow();
  appChromeStoreBridge?.setRetroFlashActive?.(inWindow);

  if (!inWindow) {
    hideRetroHover();
  }
}

function showRetroHoverCard(): void {
  const w = host();
  if (_retroHoverCardHideTimer) {
    clearTimeout(_retroHoverCardHideTimer);
    _retroHoverCardHideTimer = null;
  }

  const tabBtn = document.getElementById('tab-retro');
  if (!tabBtn) return;

  if (!isEndOfDayReviewWindow()) {
    hideRetroHover();
    return;
  }

  const now = new Date();
  const todayStr = w.formatLocalDateValue(now);
  let todayNotes: Array<{ reviewed?: boolean }> = [];
  if (typeof w.DailyReviewController !== 'undefined' && typeof w.DailyReviewController.collectTodayNotes === 'function') {
    todayNotes = w.DailyReviewController.collectTodayNotes(todayStr);
  } else {
    const manifest = Array.isArray(window.manifest) ? window.manifest : [];
    todayNotes = manifest.filter(
      (n) => n && n.date === todayStr && !String(n.id || '').startsWith('retro-') && !String(n.id || '').startsWith('summary-'),
    );
  }
  const unreviewedCount = todayNotes.filter((n) => !n.reviewed).length;
  const estimate = DailyReviewTimeTracker.getEstimate(unreviewedCount);
  const rect = tabBtn.getBoundingClientRect();

  showRetroHover({
    top: rect.bottom + 8,
    left: rect.left,
    todayStr,
    unreviewedCount,
    estimateMinutes: estimate ? estimate.minutes : null,
  });
}

function hideRetroHoverCard(): void {
  if (_retroHoverCardHideTimer) clearTimeout(_retroHoverCardHideTimer);
  _retroHoverCardHideTimer = setTimeout(() => {
    hideRetroHover();
  }, 220);
}

function cancelHideRetroHoverCard(): void {
  if (_retroHoverCardHideTimer) {
    clearTimeout(_retroHoverCardHideTimer);
    _retroHoverCardHideTimer = null;
  }
}

function initRetroFlashEvents(): void {
  const w = host();
  if (typeof document === 'undefined') return;
  const wrapper = document.getElementById('tab-retro-wrapper');
  const hoverCard = document.getElementById('retro-hover-card');
  const tabBtn = document.getElementById('tab-retro');

  if (wrapper) {
    wrapper.addEventListener('mouseenter', () => showRetroHoverCard());
    wrapper.addEventListener('mouseleave', () => hideRetroHoverCard());
  } else if (tabBtn) {
    tabBtn.addEventListener('mouseenter', () => showRetroHoverCard());
    tabBtn.addEventListener('mouseleave', () => hideRetroHoverCard());
  }

  if (hoverCard) {
    hoverCard.addEventListener('mouseenter', cancelHideRetroHoverCard);
    hoverCard.addEventListener('mouseleave', () => hideRetroHoverCard());
  }

  attachRetroDailyReviewNoteChangeListener();
  updateRetroFlashAndHoverState();

  if (w._retroFlashInterval) clearInterval(w._retroFlashInterval);
  w._retroFlashInterval = setInterval(() => {
    try {
      updateRetroFlashAndHoverState();
    } catch {}
  }, 30000);
}

export function handleRetroItemActivation(e: Event, isDblClick = false): void {
  const w = host();
  const target = e.target as Element | null;
  const container = target?.closest ? target.closest('.retro-summary-full-html') : null;
  if (!container || !target) return;

  // 1. Todo marker / chip: .note-todo, .note-todo-link, [data-todo-id]
  const todoEl = target.closest('.note-todo, .note-todo-link, [data-todo-id]');
  if (todoEl) {
    e.preventDefault();
    e.stopPropagation();
    let id = todoEl.getAttribute('data-todo-id');
    if (!id && todoEl.tagName === 'A') {
      const href = todoEl.getAttribute('href') || '';
      if (href.startsWith('#todo-')) id = href.replace('#todo-', '');
    }
    if (id) {
      if (typeof w.openTodoOverlay === 'function') {
        w.openTodoOverlay(id);
      } else if (typeof w.openTodoFromMarker === 'function') {
        w.openTodoFromMarker(id);
      }
      return;
    }
  }

  // 2. Decision marker: .note-decision-wrapper, .note-decision-badge, .pill-decision, [data-decision-id]
  const decisionEl = target.closest('.note-decision-wrapper, .note-decision-badge, .pill-decision, [data-decision-id]');
  if (decisionEl) {
    e.preventDefault();
    e.stopPropagation();
    const wrapper = decisionEl.closest('.note-decision-wrapper') || decisionEl;
    if (typeof w.handleDecisionClick === 'function') {
      w.handleDecisionClick(wrapper, e);
      return;
    }
  }

  // 3. Note link: .note-link, .wiki-link, [data-note-path], [data-note-id]
  const linkEl = target.closest('a, .wiki-link, .note-link');
  if (linkEl) {
    const isNoteLink =
      linkEl.classList.contains('note-link') ||
      linkEl.classList.contains('wiki-link') ||
      linkEl.hasAttribute('data-note-id') ||
      linkEl.hasAttribute('data-note-path');
    if (isNoteLink) {
      e.preventDefault();
      e.stopPropagation();
      if (typeof w.openNoteFromLink === 'function') {
        w.openNoteFromLink(linkEl);
      } else {
        const notePath = linkEl.getAttribute('data-note-path') || linkEl.getAttribute('data-note-id');
        if (notePath && typeof w.openNoteOverlay === 'function') w.openNoteOverlay(notePath);
      }
      return;
    }

    const href = linkEl.getAttribute('href');
    const mouseEvent = e as MouseEvent;
    if (href && href !== '#' && !/^(?:javascript|data|vbscript):/i.test(href.trim())) {
      if (isDblClick || mouseEvent.metaKey || mouseEvent.ctrlKey || linkEl.classList.contains('retro-open-link')) {
        e.preventDefault();
        e.stopPropagation();
        if (/^https?:\/\//i.test(href)) {
          if (typeof w.openExternalLink === 'function') {
            w.openExternalLink(href);
          } else if (w.AppBridge?.isElectron && w.AppBridge?.shell?.openExternal) {
            w.AppBridge.shell.openExternal(href);
          } else {
            window.open(href, '_blank');
          }
        } else if (/\.html($|\?|#)/i.test(href) || href.startsWith('notes/')) {
          if (typeof w.openNoteOverlay === 'function') w.openNoteOverlay(href);
        } else if (typeof w.openExternalLink === 'function') {
          w.openExternalLink(href);
        }
        return;
      }
    }
  }

  // Double clicking non-interactive text in retrospective: stop bubbling so it doesn't trigger card opening,
  // and do NOT open note editor (read-only in retrospective).
  if (isDblClick) {
    e.stopPropagation();
  }
}

export function notifyDailyReviewNoteChanged(
  pathOrId: string | { path?: string; id?: string } | null | undefined,
  detail: Record<string, unknown> = {},
): void {
  if (!pathOrId) return;
  const w = host();
  const notePath = typeof pathOrId === 'string' ? pathOrId : pathOrId.path || null;
  const noteId = typeof pathOrId === 'string' && !pathOrId.includes('/') ? pathOrId : (typeof pathOrId === 'object' ? pathOrId.id || null : null);

  let isDaily = false;
  if (
    notePath &&
    (/daily-summary-\d{4}-\d{2}-\d{2}\.html$/.test(notePath) ||
      /daily-review-\d{4}-\d{2}-\d{2}\.html$/.test(notePath) ||
      /summary-\d{4}-\d{2}-\d{2}\.html$/.test(notePath))
  ) {
    isDaily = true;
  }
  if (noteId && (noteId.startsWith('summary-') || noteId.startsWith('daily-summary-'))) {
    isDaily = true;
  }
  if (!isDaily && Array.isArray(window.manifest)) {
    const meta = window.manifest.find((m) => (notePath && m.path === notePath) || (noteId && m.id === noteId));
    if (meta && typeof w.isDailySummaryNote === 'function' && w.isDailySummaryNote(meta)) {
      isDaily = true;
    }
  }

  if (isDaily && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(
      new CustomEvent('daily-review-note-changed', {
        detail: { path: notePath, noteId, ...detail },
      }),
    );
  }
}

let retroDailyReviewChangeListenerAttached = false;
export function attachRetroDailyReviewNoteChangeListener(): void {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  if (retroDailyReviewChangeListenerAttached) return;
  retroDailyReviewChangeListenerAttached = true;

  document.addEventListener('dblclick', (e) => handleRetroItemActivation(e, true));
  document.addEventListener('click', (e) => handleRetroItemActivation(e, false));

  window.addEventListener('daily-review-note-changed', async (event) => {
    const w = host();
    const detail = (event as CustomEvent<{ path?: string; noteId?: string; date?: string; reviewDate?: string }>)?.detail || {};
    const changedPath = detail.path;
    const changedNoteId = detail.noteId;
    const changedDate = detail.date || detail.reviewDate;

    if (!changedPath && !changedNoteId && !changedDate) return;

    const cards = document.querySelectorAll('.retro-day-summary-card.has-note');
    if (!cards || cards.length === 0) return;

    for (const card of Array.from(cards)) {
      const cardPath = card.getAttribute('data-note-path');
      const cardNoteId = card.getAttribute('data-note-id');
      const cardDate = card.getAttribute('data-date');

      const isMatch =
        (changedPath &&
          cardPath &&
          (changedPath === cardPath || changedPath.endsWith(cardPath) || cardPath.endsWith(changedPath))) ||
        (changedNoteId && cardNoteId && changedNoteId === cardNoteId) ||
        (changedDate && cardDate && changedDate === cardDate);

      if (isMatch && cardPath) {
        try {
          let raw = '';
          if (typeof w.StorageAPI !== 'undefined' && typeof w.StorageAPI.readNoteContent === 'function') {
            raw = await w.StorageAPI.readNoteContent(cardPath);
          }
          if (raw) {
            let noteFullHtml = '';
            if (typeof w.parseNoteHTML === 'function') {
              const parsed = w.parseNoteHTML(raw);
              noteFullHtml = parsed.mainHTML || parsed.html || raw;
            } else {
              noteFullHtml = raw;
            }
            const htmlContainer = card.querySelector('.retro-summary-full-html');
            if (htmlContainer && noteFullHtml) {
              htmlContainer.innerHTML = noteFullHtml;
            }
          }
        } catch (err) {
          console.warn('Failed to dynamically refresh daily review note in retrospective', cardPath, err);
        }
      }
    }
  });
}

export function installRetroModule(): void {
  const w = host();
  w.getRetroWeekBounds = getRetroWeekBounds;
  w.retroComputeTimeAllocation = retroComputeTimeAllocation;
  w.retroCategorizeEvent = retroCategorizeEvent;
  w.retroHoursBetween = retroHoursBetween;
  w.scanWeekHighlights = scanWeekHighlights;
  w.getRetroRuntimeSnapshot = getRetroRuntimeSnapshot;
  w.renderRetroPanel = renderRetroPanel;
  w.navigateRetroWeek = navigateRetroWeek;
  w.freezeRetroAction = freezeRetroAction;
  w.DailyReviewTimeTracker = DailyReviewTimeTracker;
  w.isEndOfDayReviewWindow = isEndOfDayReviewWindow;
  w.updateRetroFlashAndHoverState = updateRetroFlashAndHoverState;
  w.showRetroHoverCard = showRetroHoverCard;
  w.hideRetroHoverCard = hideRetroHoverCard;
  w.cancelHideRetroHoverCard = cancelHideRetroHoverCard;
  w.initRetroFlashEvents = initRetroFlashEvents;
  w.handleRetroItemActivation = handleRetroItemActivation;
  w.notifyDailyReviewNoteChanged = notifyDailyReviewNoteChanged;
  w.attachRetroDailyReviewNoteChangeListener = attachRetroDailyReviewNoteChangeListener;

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        initRetroFlashEvents();
      });
    } else {
      initRetroFlashEvents();
    }
  }
}
