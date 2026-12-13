'use strict';

// ── Secretary: Retrospective & Analytics Mode ──

let selectedRetroDate = new Date();
window._lastScannedHighlights = [];
window._lastScannedVelocity = [];
window._lastScannedDebt = [];
window._lastRetroTimeStats = null;

// ── Helper Utilities ──

function retroHoursBetween(start, end) {
  const s = timeToMinutes(start || '00:00');
  const e = timeToMinutes(end || '00:00');
  if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return 0;
  return (e - s) / 60;
}

function retroCategorizeEvent(event) {
  const type = String(event?.type || '').toLowerCase();
  if (type === 'work' || type === 'deep') return 'deep';
  if (type === 'sync') return 'sync';
  if (type === 'call') return 'call';
  if (type === 'ooo') return 'ooo';
  return 'admin';
}

function retroComputeTimeAllocation(events) {
  const totals = { deep: 0, sync: 0, call: 0, ooo: 0, admin: 0 };
  (events || []).forEach(ev => {
    const bucket = retroCategorizeEvent(ev);
    totals[bucket] += retroHoursBetween(ev.startTime, ev.endTime);
  });
  const total = totals.deep + totals.sync + totals.call + totals.ooo + totals.admin;
  return { ...totals, total };
}

function getRetroWeekBounds(baseDate) {
  const d = new Date(baseDate);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  const weekMonday = new Date(d.setDate(diff));

  const weekSunday = new Date(weekMonday);
  weekSunday.setDate(weekMonday.getDate() + 6);
  weekSunday.setHours(23, 59, 59, 999);

  // Calculate Thursday for ISO Year accuracy
  const targetThursday = new Date(weekMonday);
  targetThursday.setDate(weekMonday.getDate() + 3);
  const year = targetThursday.getFullYear();

  const target = new Date(weekMonday.valueOf());
  const dayNr = (weekMonday.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNr + 3);
  const firstThursday = target.valueOf();
  target.setMonth(0, 1);
  if (target.getDay() !== 4) {
    target.setMonth(0, 1 + ((4 - target.getDay() + 7) % 7));
  }
  const weekNumber = 1 + Math.ceil((firstThursday - target) / 604800000);

  const locale = getAppLocale();
  const options = { day: 'numeric', month: 'long' };
  const startStr = new Intl.DateTimeFormat(locale, options).format(weekMonday);
  const endStr = new Intl.DateTimeFormat(locale, options).format(weekSunday);

  const weekStr = `${year}-W${String(weekNumber).padStart(2, '0')}`;
  const rangeLabel = t('retro.rangeLabel', { start: startStr, end: endStr }) || `Week of ${startStr} to ${endStr}`;
  const sundayDateStr = formatLocalDateValue(weekSunday);

  return { weekMonday, weekSunday, weekNumber, year, weekStr, startStr, endStr, rangeLabel, sundayDateStr };
}

function getPriorityBadgeClass(priority) {
  const p = String(priority || '').toLowerCase();
  if (p === 'p0' || p === 'urgent' || p === 'high') return 'sl-badge sl-badge-high';
  if (p === 'p1' || p === 'medium' || p === 'normal' || p === 'med') return 'sl-badge sl-badge-med';
  if (p === 'p2' || p === 'wip') return 'sl-badge sl-badge-wip';
  if (p === 'p3' || p === 'low') return 'sl-badge sl-badge-low';
  if (p === 'done') return 'sl-badge sl-badge-done';
  return 'sl-badge sl-badge-med';
}

async function scanWeekHighlights(notesThisWeek) {
  const highlights = [];
  let count = 0;

  for (const n of notesThisWeek) {
    try {
      const html = await StorageAPI.readNoteContent(n.path);
      const parsed = parseNoteHTML(html);
      const doc = new DOMParser().parseFromString(html || '', 'text/html');

      // Remove non-content elements before scanning
      doc.querySelectorAll('header, nav, script, style').forEach(el => el.remove());

      const items = [];
      const markElements = Array.from(doc.querySelectorAll('mark, .note-highlight'));
      markElements.forEach(m => {
        if (m.parentElement && m.parentElement.closest('mark, .note-highlight')) return;

        const lis = m.querySelectorAll('li');
        if (lis.length > 0) {
          const listItems = Array.from(lis).map(li => li.textContent.trim()).filter(Boolean);
          if (listItems.length > 0) {
            items.push({ type: 'mark-list', items: listItems, text: m.textContent.trim() });
          }
        } else {
          const text = m.textContent.trim();
          if (text) items.push({ type: 'mark', text });
        }
      });

      const textContent = doc.body ? (doc.body.textContent || '') : '';
      textContent.split('\n').forEach(line => {
        if (line.toLowerCase().includes('#important')) {
          const cleanLine = line.replace(/#important/gi, '').replace(/^[\s*\-\+\[\]\d\.]*(?:\[[ xX]\])?\s*/, '').trim();
          if (cleanLine) items.push({ type: 'important', text: cleanLine });
        }
      });

      if (items.length > 0) {
        highlights.push({
          noteTitle: n.title || parsed.title || n.path.split('/').pop().replace('.html', ''),
          notePath: n.path,
          date: n.date,
          items
        });
        count += items.length;
      }
    } catch(e) {
      console.warn('Failed to scan note for highlights', n.path, e);
    }
  }

  return { highlights, count };
}

// ── Action Handlers ──

window.getRetroWeekBounds = getRetroWeekBounds;
window.retroComputeTimeAllocation = retroComputeTimeAllocation;
window.retroCategorizeEvent = retroCategorizeEvent;
window.retroHoursBetween = retroHoursBetween;
window.scanWeekHighlights = scanWeekHighlights;
window.getRetroRuntimeSnapshot = function() {
  return {
    manifest: typeof manifest !== 'undefined' && Array.isArray(manifest) ? manifest : (window.manifest || []),
    todosManifest: typeof todosManifest !== 'undefined' && Array.isArray(todosManifest) ? todosManifest : (window.todosManifest || []),
    plannerEvents: typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents) ? plannerEvents : (window.plannerEvents || []),
    settings: typeof settings !== 'undefined' ? settings : (window.settings || null),
    getTodoQuadrant: typeof getTodoQuadrant === 'function' ? getTodoQuadrant : window.getTodoQuadrant,
    isDailyReviewDateReviewed: typeof isDailyReviewDateReviewed === 'function' ? isDailyReviewDateReviewed : window.isDailyReviewDateReviewed,
    getCoveringOooEvent: typeof getCoveringOooEvent === 'function' ? getCoveringOooEvent : window.getCoveringOooEvent,
    formatLocalDateValue: typeof formatLocalDateValue === 'function' ? formatLocalDateValue : window.formatLocalDateValue,
    parseNoteHTML: typeof parseNoteHTML === 'function' ? parseNoteHTML : window.parseNoteHTML,
    openTodoOverlay: typeof openTodoOverlay === 'function' ? openTodoOverlay : window.openTodoOverlay,
    openNoteOverlay: typeof openNoteOverlay === 'function' ? openNoteOverlay : window.openNoteOverlay,
    selectPlannerEvent: typeof selectPlannerEvent === 'function' ? selectPlannerEvent : window.selectPlannerEvent,
    _getDayCapacity: typeof _getDayCapacity === 'function' ? _getDayCapacity : window._getDayCapacity,
  };
};

window.renderRetroPanel = renderRetroPanel;
window.navigateRetroWeek = function(offset) {
  if (typeof window !== 'undefined' && window.__secretaryRetroBridge && typeof window.__secretaryRetroBridge.navigateRetroWeek === 'function') {
    window.__secretaryRetroBridge.navigateRetroWeek(offset);
    return;
  }
  if (offset === 0) {
    selectedRetroDate = new Date();
  } else {
    const nextDate = new Date(selectedRetroDate);
    nextDate.setDate(selectedRetroDate.getDate() + offset);
    selectedRetroDate = nextDate;
  }
  renderRetroPanel({ isWeekNavigation: true });
};

window.freezeRetroAction = async function(year, week, startStr, endStr, sundayDateStr) {
  const weekStr = `${year}-W${String(week).padStart(2, '0')}`;
  const existingPath = `notes/retro-${weekStr}.html`;
  const noteId = `retro-${weekStr}`;

  const alreadyExists = (typeof manifest !== 'undefined' && Array.isArray(manifest))
    ? manifest.some(n => n.id === noteId || n.path === existingPath)
    : false;

  const confirmMsg = alreadyExists
    ? (t('retro.freezeConfirmReplace', { week: weekStr }) || `A retrospective note already exists for week ${weekStr}. Replace it?`)
    : (t('retro.freezeConfirmNew', { week: weekStr }) || `Do you want to freeze the retrospective for week ${weekStr}?`);

  if (typeof showConfirmModal === 'function') {
    const ok = await showConfirmModal({
      title: t('retro.freezeConfirmLabel') || 'Freeze',
      message: confirmMsg,
      confirmText: t('retro.freezeConfirmLabel') || 'Freeze',
      cancelText: t('common.cancel') || 'Cancel'
    });
    if (!ok) return;
  } else if (!window.confirm(confirmMsg)) {
    return;
  }

  const rangeLabel = t('retro.rangeLabel', { start: startStr, end: endStr }) || `Week of ${startStr} to ${endStr}`;
  const cleanTabRetro = (t('topbar.retro') || 'Retrospective').replace('📊', '').trim();
  const downloadFilename = sanitizeFilename(`${cleanTabRetro} - ${rangeLabel}`) + '.md';

  let fileHandle = null;
  if (typeof window.showSaveFilePicker === 'function') {
    try {
      fileHandle = await window.showSaveFilePicker({
        suggestedName: downloadFilename,
        types: [{ description: 'Markdown Files', accept: { 'text/markdown': ['.md'] } }]
      });
    } catch (err) {
      console.log('Save picker cancelled by user:', err);
      return;
    }
  }

  let md = '';
  let note = null;

  const steps = [
    {
      label: t('retro.progressScanning') || 'Scanning notes and velocity...',
      percentage: 35,
      duration: 400,
      action: async () => {}
    },
    {
      label: t('retro.progressGenerating') || 'Generating Markdown report...',
      percentage: 70,
      duration: 450,
      action: async () => {
        md = (t('retro.reportTitle', { week: weekStr, start: startStr, end: endStr }) || `# Retrospective - Week ${weekStr} (${startStr} to ${endStr})`) + '\n\n';

        const stats = window._lastRetroTimeStats || { allocation: { deep: 0, sync: 0, call: 0, ooo: 0, admin: 0, total: 0 }, focusRate: 0, interruptionIndex: 0, stashEntriesWeek: 0 };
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
        const activeHighlights = window._lastScannedHighlights || [];
        if (activeHighlights.length === 0) {
          md += `${t('retro.noHighlights') || 'No highlights for this week.'}\n\n`;
        } else {
          activeHighlights.forEach(h => {
            md += `### ${h.noteTitle} (${h.date})\n`;
            h.items.forEach(item => {
              if (item.type === 'mark-list') {
                item.items.forEach(sub => {
                  md += `  - ==${sub}==\n`;
                });
              } else if (item.type === 'mark') {
                md += `- ==${item.text}==\n`;
              } else {
                md += `- ⚠️ ${item.text}\n`;
              }
            });
            md += `\n`;
          });
        }

        md += `## ${t('retro.reportSummaries') || 'Daily Summaries'}\n`;
        const weekSunday = new Date(sundayDateStr + 'T23:59:59.999');
        const weekMonday = new Date(weekSunday);
        weekMonday.setDate(weekSunday.getDate() - 6);
        weekMonday.setHours(0, 0, 0, 0);

        const dailySummariesThisWeek = manifest.filter(n => {
          if (!n.date || !(n.major_topic_tags || []).includes("Daily Summary")) return false;
          const noteDate = new Date(n.date + 'T00:00:00');
          return noteDate >= weekMonday && noteDate <= weekSunday;
        });

        const dayNames = t('week.dayNames') || ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
        let summariesReport = '';

        for (let i = 0; i < 7; i++) {
          const colDate = new Date(weekMonday);
          colDate.setDate(weekMonday.getDate() + i);
          const colDateStr = formatLocalDateValue(colDate);
          const jsDay = colDate.getDay();
          const isWorkingDay = (window.settings?.ui?.workingDays || [1, 2, 3, 4, 5]).includes(jsDay);
          const summaryNote = dailySummariesThisWeek.find(n => n.date === colDateStr);
          const hasBlockSchedule = plannerEvents.some(ev => ev.date === colDateStr);

          if (!isWorkingDay && !hasBlockSchedule) continue;

          const dayName = dayNames[jsDay === 0 ? 6 : jsDay - 1] || '';
          if (summaryNote) {
            summariesReport += `### ${dayName} (${summaryNote.date}) - ${summaryNote.title}\n`;
            try {
              const html = await StorageAPI.readNoteContent(summaryNote.path);
              const text = new DOMParser().parseFromString(parseNoteHTML(html).mainHTML || '', 'text/html').body.textContent || '';
              summariesReport += `${text.trim()}\n\n`;
            } catch (err) {
              summariesReport += `*Error reading summary: ${err.message}*\n\n`;
            }
          } else {
            summariesReport += `### ${dayName} (${colDateStr})\n*${t('retro.noSummaries') || 'No daily summary.'}*\n\n`;
          }
        }
        md += summariesReport || `*${t('retro.noSummaries') || 'No daily summaries for this week.'}*\n\n`;

        md += `## ${t('retro.reportVelocity') || 'Velocity'}\n`;
        const activeVelocity = window._lastScannedVelocity || [];
        if (activeVelocity.length === 0) {
          md += `${t('retro.noVelocity') || 'No tasks completed this week.'}\n`;
        } else {
          activeVelocity.forEach(todo => { md += `- [x] ${todo.title} (${todo.priority})\n`; });
        }

        md += `\n## ${t('retro.reportDebt') || 'Debt'}\n`;
        const activeDebt = window._lastScannedDebt || [];
        if (activeDebt.length === 0) {
          md += `${t('retro.noDebt') || 'No active debt.'}\n`;
        } else {
          activeDebt.forEach(todo => { md += `- [ ] ${todo.title} (${t('todo.priority') || 'Priority'}: ${todo.priority})\n`; });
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
          mainHTML: mdToPreviewHTML(md)
        };
      }
    },
    {
      label: t('retro.progressSaving') || 'Saving retrospective note...',
      percentage: 100,
      duration: 400,
      action: async () => {
        if (!note) return;
        const html = buildNewNoteHTML(note);
        await StorageAPI.writeNoteContent(existingPath, html);
        upsertManifest(note);
        await saveManifest();
        await rebuildIndexHTML();

        if (fileHandle) {
          try {
            const writable = await fileHandle.createWritable();
            await writable.write(md);
            await writable.close();
          } catch (err) {
            console.error('Failed to write file handle:', err);
            toast(t('retro.writeMarkdownError') || 'Error while writing the Markdown file.', true);
          }
        } else {
          downloadTextFile(downloadFilename, md);
        }
      }
    }
  ];

  try {
    await showProgressDialog(t('retro.progressTitle') || 'Freeze Retrospective', steps);
    toast(t('common.noteSaved') || 'Retrospective frozen successfully!');
    if (typeof renderBoard === 'function') renderBoard();
  } catch(e) {
    toast((t('common.saveFailed', { message: e.message }) || 'Error while saving: ' + e.message), true);
  }
};

// ── Main Render Delegation (React RetroPanel) ──

async function renderRetroPanel(options = {}) {
  if (typeof window !== 'undefined' && window.__secretaryRetroBridge && typeof window.__secretaryRetroBridge.renderRetroPanel === 'function') {
    return window.__secretaryRetroBridge.renderRetroPanel(options);
  }
}

// ── Secretary: Daily Review Adaptive Time Tracker & End-Of-Day Notification ──

window.DailyReviewTimeTracker = {
  STORAGE_KEY: 'secretary_daily_review_time_history',

  getHistory() {
    try {
      const raw = localStorage.getItem(this.STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (_e) {
      return [];
    }
  },

  recordSession(dateStr, durationMinutes, noteCount) {
    if (typeof durationMinutes !== 'number' || durationMinutes <= 0 || !Number.isFinite(durationMinutes)) return;
    const history = this.getHistory();
    const cleanNoteCount = Math.max(0, parseInt(noteCount, 10) || 0);
    const timePerNote = cleanNoteCount > 0 ? (durationMinutes / cleanNoteCount) : durationMinutes;

    const existingIndex = history.findIndex(h => h.date === dateStr);
    const entry = {
      date: dateStr,
      durationMinutes: parseFloat(durationMinutes.toFixed(2)),
      noteCount: cleanNoteCount,
      timePerNote: parseFloat(timePerNote.toFixed(2)),
      timestamp: Date.now()
    };

    if (existingIndex >= 0) {
      history[existingIndex] = entry;
    } else {
      history.push(entry);
    }

    try {
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(history.slice(-50)));
    } catch (_e) {}

    if (typeof window.updateRetroFlashAndHoverState === 'function') {
      window.updateRetroFlashAndHoverState();
    }
  },

  getEstimate(todayNoteCount = 0) {
    const rawHistory = this.getHistory();
    if (!rawHistory || rawHistory.length < 3) {
      return null;
    }

    // Filter valid positive entries
    let validEntries = rawHistory.filter(e => typeof e.durationMinutes === 'number' && e.durationMinutes >= 0.2);

    // Outlier removal when enough data points exist:
    // If the user takes more than 30 minutes, he was probably doing something else when he started,
    // so remove outliers when there are enough data points (e.g. >= 4 entries with at least 3 <= 30 mins).
    const countUnder30 = validEntries.filter(e => e.durationMinutes <= 30).length;
    if (validEntries.length >= 4 && countUnder30 >= 3) {
      validEntries = validEntries.filter(e => e.durationMinutes <= 30);
    }

    if (validEntries.length < 3) {
      return null;
    }

    // Check variance of time rate per note
    const rates = validEntries.map(e => {
      const n = Math.max(1, e.noteCount || 1);
      return e.durationMinutes / n;
    });

    const meanRate = rates.reduce((sum, val) => sum + val, 0) / rates.length;
    const variance = rates.reduce((sum, val) => sum + Math.pow(val - meanRate, 2), 0) / rates.length;
    const stdDev = Math.sqrt(variance);
    const cv = meanRate > 0 ? (stdDev / meanRate) : 0;

    // If variance is too extreme (e.g. CV > 1.25 and stdDev > 10 min), do not show estimate yet
    if (cv > 1.25 && stdDev > 10) {
      return null;
    }

    const notesCount = Math.max(0, parseInt(todayNoteCount, 10) || 0);
    let estimatedMinutes = 0;

    if (notesCount > 0) {
      // Divide total time by number of notes and adapt estimated time based on current notes count
      estimatedMinutes = Math.round(meanRate * notesCount);
      if (estimatedMinutes < 1) estimatedMinutes = 1;
    } else {
      const avgTotalDuration = validEntries.reduce((sum, e) => sum + e.durationMinutes, 0) / validEntries.length;
      const zeroNoteSessions = validEntries.filter(e => e.noteCount === 0);
      if (zeroNoteSessions.length > 0) {
        estimatedMinutes = Math.round(zeroNoteSessions.reduce((s, e) => s + e.durationMinutes, 0) / zeroNoteSessions.length);
      } else {
        estimatedMinutes = Math.max(1, Math.round(avgTotalDuration * 0.4));
      }
    }

    // User rule: "dont show the estimate if it is bigger than 30 minutes"
    if (estimatedMinutes > 30) {
      return null;
    }

    return {
      minutes: estimatedMinutes,
      sampleCount: validEntries.length,
      meanRate: parseFloat(meanRate.toFixed(2))
    };
  }
};

window.isEndOfDayReviewWindow = function() {
  // Do not show pulse while currently inside Daily Review
  if (typeof activeTab !== 'undefined' && activeTab === 'daily-review') {
    return false;
  }
  const drOverlay = document.getElementById('daily-review-overlay');
  if (drOverlay && drOverlay.style.display !== 'none' && window.DailyReviewController && DailyReviewController.currentStep > 0) {
    return false;
  }

  const now = new Date();
  const todayStr = formatLocalDateValue(now);
  if (typeof isDailyReviewDateReviewed === 'function' && isDailyReviewDateReviewed(todayStr)) {
    return false;
  }

  // Collect today's reviewable notes
  let todayNotes = [];
  if (typeof window.DailyReviewController !== 'undefined' && typeof window.DailyReviewController.collectTodayNotes === 'function') {
    todayNotes = window.DailyReviewController.collectTodayNotes(todayStr);
  } else {
    todayNotes = (typeof manifest !== 'undefined' && Array.isArray(manifest) ? manifest : [])
      .filter(n => n && n.date === todayStr && !String(n.id || '').startsWith('retro-') && !String(n.id || '').startsWith('summary-'));
  }

  // Count unreviewed notes
  const unreviewedNotes = todayNotes.filter(n => !n.reviewed);

  // If there are no notes to review for today, do not pulse/blink the retrospective tab
  if (todayNotes.length === 0 || unreviewedNotes.length === 0) {
    return false;
  }

  // Check working day: on a non-working day, do not pulse
  const workingDays = (window.settings?.ui?.workingDays || (typeof plannerWorkingDays !== 'undefined' ? plannerWorkingDays : [1, 2, 3, 4, 5]));
  const isWorkingDay = Array.isArray(workingDays) ? workingDays.includes(now.getDay()) : true;
  if (!isWorkingDay) {
    return false;
  }

  const workEndStr = (window.settings?.ui?.workEndTime || (typeof workEndTime !== 'undefined' ? workEndTime : '18:30'));
  const workEndMins = (typeof timeToMinutes === 'function') ? timeToMinutes(workEndStr) : 1110;
  if (!Number.isFinite(workEndMins)) return false;

  const windowStartMins = Math.max(0, workEndMins - 60); // 1 hour before closing
  const currentMins = now.getHours() * 60 + now.getMinutes();

  return currentMins >= windowStartMins;
};

let _retroHoverCardHideTimer = null;

window.updateRetroFlashAndHoverState = function() {
  const tabBtn = document.getElementById('tab-retro');
  const hoverCard = document.getElementById('retro-hover-card');
  if (!tabBtn) return;

  const inWindow = window.isEndOfDayReviewWindow();

  if (inWindow) {
    tabBtn.classList.add('retro-flash-active');
  } else {
    tabBtn.classList.remove('retro-flash-active');
    if (window.__secretaryRetroHoverBridge?.hide) {
      window.__secretaryRetroHoverBridge.hide();
    } else if (hoverCard && hoverCard.style.display !== 'none') {
      hoverCard.style.display = 'none';
    }
  }
};

window.showRetroHoverCard = function() {
  if (_retroHoverCardHideTimer) {
    clearTimeout(_retroHoverCardHideTimer);
    _retroHoverCardHideTimer = null;
  }

  const tabBtn = document.getElementById('tab-retro');
  const hoverCard = document.getElementById('retro-hover-card');
  if (!tabBtn || !hoverCard) return;

  if (!window.isEndOfDayReviewWindow()) {
    if (window.__secretaryRetroHoverBridge?.hide) {
      window.__secretaryRetroHoverBridge.hide();
    } else {
      hoverCard.style.display = 'none';
    }
    return;
  }

  const todayStr = formatLocalDateValue(new Date());
  let todayNotes = [];
  if (typeof window.DailyReviewController !== 'undefined' && typeof window.DailyReviewController.collectTodayNotes === 'function') {
    todayNotes = window.DailyReviewController.collectTodayNotes(todayStr);
  } else {
    todayNotes = (typeof manifest !== 'undefined' && Array.isArray(manifest) ? manifest : [])
      .filter(n => n && n.date === todayStr && !String(n.id || '').startsWith('retro-') && !String(n.id || '').startsWith('summary-'));
  }
  const unreviewedNotes = todayNotes.filter(n => !n.reviewed);
  const estimate = window.DailyReviewTimeTracker.getEstimate(unreviewedNotes.length);

  const rect = tabBtn.getBoundingClientRect();
  const cardWidth = hoverCard.offsetWidth || 300;
  const clampedLeft = Math.max(10, Math.min(window.innerWidth - cardWidth - 10, Math.round(rect.left)));
  const top = Math.round(rect.bottom + 8);

  if (window.__secretaryRetroHoverBridge?.show) {
    window.__secretaryRetroHoverBridge.show({
      top,
      left: clampedLeft,
      todayStr,
      unreviewedCount: unreviewedNotes.length,
      estimateMinutes: estimate && typeof estimate.minutes === 'number' ? estimate.minutes : null,
    });
    return;
  }

  const titleText = t('retro.reviewTodayHoverTitle') || 'Review Today';
  const descText = t('retro.reviewTodayHoverDesc') || 'Complete your end-of-day walkthrough & organize thoughts';
  const notesText = unreviewedNotes.length > 0
    ? (t('retro.notesToReviewCount', { count: unreviewedNotes.length }) || `${unreviewedNotes.length} note(s) to review today`)
    : (t('retro.noNotesToReview') || 'No notes to review today');
  const ctaText = t('retro.startDailyReviewBtn') || 'Review Today';
  const ctaTooltip = t('retro.startDailyReviewBtnTooltip') || 'Launch the end-of-day Daily Review wizard for today';

  let estimateHtml = '';
  if (estimate && typeof estimate.minutes === 'number' && estimate.minutes <= 30) {
    const estText = t('retro.estimatedTimeMin', { count: estimate.minutes }) || `⏱️ ~${estimate.minutes} min`;
    estimateHtml = `<span class="retro-hover-badge estimate-badge" title="${escA(estText)}">${escH(estText)}</span>`;
  }

  hoverCard.innerHTML = `
    <div class="retro-hover-header">
      <div class="retro-hover-title"><span>🌙</span><span>${escH(titleText)}</span></div>
      ${estimateHtml}
    </div>
    <div class="retro-hover-desc">${escH(descText)}</div>
    <div class="retro-hover-meta">
      <span class="retro-hover-badge" title="${escA(notesText)}">📝 ${escH(notesText)}</span>
    </div>
    <button class="retro-hover-cta-btn" onclick="event.stopPropagation(); window.startDailyReview('${todayStr}');" title="${escA(ctaTooltip)}">
      <span>${escH(ctaText)}</span>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
    </button>
  `;

  hoverCard.style.top = top + 'px';
  hoverCard.style.left = clampedLeft + 'px';
  hoverCard.style.display = 'flex';
};

window.hideRetroHoverCard = function() {
  if (_retroHoverCardHideTimer) clearTimeout(_retroHoverCardHideTimer);
  _retroHoverCardHideTimer = setTimeout(() => {
    if (window.__secretaryRetroHoverBridge?.hide) {
      window.__secretaryRetroHoverBridge.hide();
      return;
    }
    const hoverCard = document.getElementById('retro-hover-card');
    if (hoverCard) hoverCard.style.display = 'none';
  }, 220);
};

// ─── Retrospective Interactive Items & Targeted Note Synchronization ───

function handleRetroItemActivation(e, isDblClick = false) {
  const container = e.target?.closest ? e.target.closest('.retro-summary-full-html') : null;
  if (!container) return;

  // 1. Todo marker / chip: .note-todo, .note-todo-link, [data-todo-id]
  const todoEl = e.target.closest('.note-todo, .note-todo-link, [data-todo-id]');
  if (todoEl) {
    e.preventDefault();
    e.stopPropagation();
    let id = todoEl.getAttribute('data-todo-id');
    if (!id && todoEl.tagName === 'A') {
      const href = todoEl.getAttribute('href') || '';
      if (href.startsWith('#todo-')) id = href.replace('#todo-', '');
    }
    if (id) {
      if (typeof openTodoOverlay === 'function') {
        openTodoOverlay(id);
      } else if (typeof openTodoFromMarker === 'function') {
        openTodoFromMarker(id);
      }
      return;
    }
  }

  // 2. Decision marker: .note-decision-wrapper, .note-decision-badge, .pill-decision, [data-decision-id]
  const decisionEl = e.target.closest('.note-decision-wrapper, .note-decision-badge, .pill-decision, [data-decision-id]');
  if (decisionEl) {
    e.preventDefault();
    e.stopPropagation();
    const wrapper = decisionEl.closest('.note-decision-wrapper') || decisionEl;
    if (typeof handleDecisionClick === 'function') {
      handleDecisionClick(wrapper, e);
      return;
    }
  }

  // 3. Note link: .note-link, .wiki-link, [data-note-path], [data-note-id]
  const linkEl = e.target.closest('a, .wiki-link, .note-link');
  if (linkEl) {
    const isNoteLink = linkEl.classList.contains('note-link') ||
                       linkEl.classList.contains('wiki-link') ||
                       linkEl.hasAttribute('data-note-id') ||
                       linkEl.hasAttribute('data-note-path');
    if (isNoteLink) {
      e.preventDefault();
      e.stopPropagation();
      if (typeof openNoteFromLink === 'function') {
        openNoteFromLink(linkEl);
      } else {
        const path = linkEl.getAttribute('data-note-path') || linkEl.getAttribute('data-note-id');
        if (path && typeof openNoteOverlay === 'function') openNoteOverlay(path);
      }
      return;
    }

    const href = linkEl.getAttribute('href');
    if (href && href !== '#' && !/^(?:javascript|data|vbscript):/i.test(href.trim())) {
      if (isDblClick || e.metaKey || e.ctrlKey || linkEl.classList.contains('retro-open-link')) {
        e.preventDefault();
        e.stopPropagation();
        if (/^https?:\/\//i.test(href)) {
          if (typeof openExternalLink === 'function') {
            openExternalLink(href);
          } else if (window.AppBridge?.isElectron && window.AppBridge?.shell?.openExternal) {
            window.AppBridge.shell.openExternal(href);
          } else {
            window.open(href, '_blank');
          }
        } else if (/\.html($|\?|#)/i.test(href) || href.startsWith('notes/')) {
          if (typeof openNoteOverlay === 'function') openNoteOverlay(href);
        } else if (typeof openExternalLink === 'function') {
          openExternalLink(href);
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

function notifyDailyReviewNoteChanged(pathOrId, detail = {}) {
  if (!pathOrId) return;
  const path = (typeof pathOrId === 'string') ? pathOrId : (pathOrId.path || null);
  const noteId = (typeof pathOrId === 'string' && !pathOrId.includes('/')) ? pathOrId : (pathOrId.id || null);

  let isDaily = false;
  if (path && (/daily-summary-\d{4}-\d{2}-\d{2}\.html$/.test(path) || /daily-review-\d{4}-\d{2}-\d{2}\.html$/.test(path) || /summary-\d{4}-\d{2}-\d{2}\.html$/.test(path))) {
    isDaily = true;
  }
  if (noteId && (noteId.startsWith('summary-') || noteId.startsWith('daily-summary-'))) {
    isDaily = true;
  }
  if (!isDaily && typeof manifest !== 'undefined' && Array.isArray(manifest)) {
    const meta = manifest.find(m => (path && m.path === path) || (noteId && m.id === noteId));
    if (meta && typeof isDailySummaryNote === 'function' && isDailySummaryNote(meta)) {
      isDaily = true;
    }
  }

  if (isDaily && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent('daily-review-note-changed', {
      detail: { path, noteId, ...detail }
    }));
  }
}

let _retroDailyReviewNoteChangeListenerAttached = false;

function attachRetroDailyReviewNoteChangeListener() {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  if (_retroDailyReviewNoteChangeListenerAttached) return;
  _retroDailyReviewNoteChangeListenerAttached = true;

  // Single-click and double-click delegation on retrospective items
  document.addEventListener('dblclick', e => handleRetroItemActivation(e, true));
  document.addEventListener('click', e => handleRetroItemActivation(e, false));

  // Targeted listener: updates only the specific daily review note card when changed
  window.addEventListener('daily-review-note-changed', async (event) => {
    const detail = event?.detail || {};
    const changedPath = detail.path;
    const changedNoteId = detail.noteId;
    const changedDate = detail.date || detail.reviewDate;

    if (!changedPath && !changedNoteId && !changedDate) return;

    const cards = document.querySelectorAll('.retro-day-summary-card.has-note');
    if (!cards || cards.length === 0) return;

    for (const card of cards) {
      const cardPath = card.getAttribute('data-note-path');
      const cardNoteId = card.getAttribute('data-note-id');
      const cardDate = card.getAttribute('data-date');

      const isMatch = (changedPath && cardPath && (changedPath === cardPath || changedPath.endsWith(cardPath) || cardPath.endsWith(changedPath)))
        || (changedNoteId && cardNoteId && changedNoteId === cardNoteId)
        || (changedDate && cardDate && changedDate === cardDate);

      if (isMatch && cardPath) {
        try {
          let raw = '';
          if (typeof StorageAPI !== 'undefined' && typeof StorageAPI.readNoteContent === 'function') {
            raw = await StorageAPI.readNoteContent(cardPath);
          }
          if (raw) {
            let noteFullHtml = '';
            if (typeof parseNoteHTML === 'function') {
              const parsed = parseNoteHTML(raw);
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

window.notifyDailyReviewNoteChanged = notifyDailyReviewNoteChanged;
window.handleRetroItemActivation = handleRetroItemActivation;
window.attachRetroDailyReviewNoteChangeListener = attachRetroDailyReviewNoteChangeListener;

// Bind hover and periodic state checker
(function initRetroFlashEvents() {
  function setup() {
    if (typeof document === 'undefined') return;
    const wrapper = document.getElementById('tab-retro-wrapper');
    const hoverCard = document.getElementById('retro-hover-card');
    const tabBtn = document.getElementById('tab-retro');

    if (wrapper) {
      wrapper.addEventListener('mouseenter', () => window.showRetroHoverCard());
      wrapper.addEventListener('mouseleave', () => window.hideRetroHoverCard());
    } else if (tabBtn) {
      tabBtn.addEventListener('mouseenter', () => window.showRetroHoverCard());
      tabBtn.addEventListener('mouseleave', () => window.hideRetroHoverCard());
    }

    if (hoverCard) {
      hoverCard.addEventListener('mouseenter', () => {
        if (_retroHoverCardHideTimer) {
          clearTimeout(_retroHoverCardHideTimer);
          _retroHoverCardHideTimer = null;
        }
      });
      hoverCard.addEventListener('mouseleave', () => window.hideRetroHoverCard());
    }

    attachRetroDailyReviewNoteChangeListener();
    window.updateRetroFlashAndHoverState();
  }

  if (typeof document === 'undefined') return;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', setup);
  } else {
    setTimeout(setup, 100);
  }

  // Check state periodically (every 30 seconds)
  setInterval(() => {
    if (typeof document === 'undefined') return;
    try { window.updateRetroFlashAndHoverState(); } catch(_e) {}
  }, 30000);
})();

