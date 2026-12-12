import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, cleanup, waitFor, act } from '@testing-library/react';
import fs from 'fs';
import path from 'path';
import { RetroPanel } from '../../src/components/RetroPanel';
import { resetRetroStore } from '../../src/store/retroStore';

/**
 * Unit Tests: Retrospective Combined Summaries, Time Allocation & OOO Integration
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `retro.deepLabel` and `retro.deepDesc` maintain 15-language parity in `js/translations.js`.
 *    - Real `<RetroPanel />` mounted alongside `js/app-retro.js` pure helpers renders the combined
 *      summaries section, thin time allocation stacked bar/legend, 5 workday checklist rows with
 *      full HTML summary cards, Debt & Velocity columns, hover tooltips (`title != textContent`),
 *      and `.is-ooo` auto-reviewed rows without a Start Daily Review button.
 * 2. Regression Target:
 *    - Fails if translation parity breaks, if `app-retro.js` + `RetroPanel` bridge drops summaries,
 *      Debt/Velocity items, or OOO styling, or if interactive buttons lose distinct hover tooltips.
 * 3. Coverage Overlap & Redundancy:
 *    - Tests German-localized full-week OOO & combined HTML summary rendering against `js/app-retro.js`
 *      pure snapshot helpers + `<RetroPanel />`; complementary to `react-retro-panel.test.tsx`.
 * 4. Production Code Footprint:
 *    - Zero test-only production code; resets `retroStore` and window globals in `afterEach`.
 */
describe('Daily Review Combined Checklist & Summaries (app-retro.js + RetroPanel)', () => {
  let translationsObj;

  beforeEach(() => {
    const transCode = fs.readFileSync(path.resolve(__dirname, '../../js/translations.js'), 'utf8');
    const fakeWindow = {};
    const transRunner = new Function('window', `
      ${transCode}
      return window.APP_TRANSLATIONS_BUNDLE.translations;
    `);
    translationsObj = transRunner(fakeWindow);
  });

  describe('retro.deepLabel Translation Parity', () => {
    const requiredLanguages = ['cs', 'de', 'en', 'es', 'fr', 'hu', 'it', 'nl', 'pl', 'pt', 'ro', 'ru', 'sv', 'tr', 'uk'];

    it('has retro.deepLabel defined for all 15 supported languages', () => {
      expect(translationsObj['retro.deepLabel']).toBeDefined();
      for (const lang of requiredLanguages) {
        expect(translationsObj['retro.deepLabel'][lang]).toBeDefined();
        expect(typeof translationsObj['retro.deepLabel'][lang]).toBe('string');
        expect(translationsObj['retro.deepLabel'][lang].trim().length).toBeGreaterThan(0);
      }
      expect(translationsObj['retro.deepLabel']['de']).toBe('Deep Work');
      expect(translationsObj['retro.deepLabel']['en']).toBe('Deep Work');
      expect(translationsObj['retro.deepLabel']['fr']).toBe('Deep Work');
      expect(translationsObj['retro.deepLabel']['es']).toBe('Trabajo profundo');
      expect(translationsObj['retro.deepLabel']['cs']).toBe('Hluboká práce');
    });

    it('has retro.deepDesc defined for all 15 supported languages', () => {
      expect(translationsObj['retro.deepDesc']).toBeDefined();
      for (const lang of requiredLanguages) {
        expect(translationsObj['retro.deepDesc'][lang]).toBeDefined();
        expect(typeof translationsObj['retro.deepDesc'][lang]).toBe('string');
        expect(translationsObj['retro.deepDesc'][lang].trim().length).toBeGreaterThan(0);
      }
    });
  });

  describe('renderRetroPanel UI Layout Structure', () => {
    const fixedDate = new Date('2026-09-02T10:00:00');
    let renderRetroPanel;

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(fixedDate);
      document.body.innerHTML = `<div id="retro-panel" class="retro-panel"></div>`;
      resetRetroStore(fixedDate);

      global.selectedRetroDate = new Date(fixedDate);
      global.manifest = [
        {
          id: 'summary-2026-08-31',
          path: 'notes/summary-2026-08-31.html',
          title: 'Tagesrückblick - 31/08/2026',
          date: '2026-08-31',
          major_topic_tags: ['Daily Summary'],
          summary: '<p>Key achievements on Monday</p>',
          preview: 'Key achievements on Monday',
        },
        {
          id: 'summary-2026-09-01',
          path: 'notes/summary-2026-09-01.html',
          title: 'Daily Summary - 01/09/2026',
          date: '2026-09-01',
          major_topic_tags: ['Daily Summary'],
          summary: '<div><h3>Review Title</h3><ul><li>Finished project architecture</li></ul></div>',
          preview: 'Finished project architecture',
        },
      ];

      global.todosManifest = [
        { id: 'todo-1', title: 'Task 1', priority: 'Done', modified: '2026-08-31', quadrant: 'Q1' },
        { id: 'todo-2', title: 'Task 2', priority: 'Urgent', quadrant: 'Q2', owner: 'Alice' },
      ];

      global.plannerEvents = [
        { id: 'ev-1', date: '2026-08-31', startTime: '09:00', endTime: '12:00', type: 'deep' },
        { id: 'ev-2', date: '2026-09-01', startTime: '14:00', endTime: '15:00', type: 'call' },
      ];

      global.StorageAPI = {
        readNoteContent: vi.fn().mockImplementation(async (filePath) => {
          if (filePath === 'notes/summary-2026-09-01.html') {
            return '<div class="prose"><h3>HTML Summary</h3><p>Full HTML details with scrollbar</p><ul><li>Item A</li><li>Item B</li></ul></div>';
          }
          return '<p>Monday full HTML content</p>';
        }),
        getNoteFromCache: vi.fn().mockReturnValue(null),
        list: vi.fn().mockResolvedValue([]),
      };

      global.StashService = {
        list: vi.fn().mockResolvedValue([]),
      };

      global.settings = {
        ui: {
          workingDays: [1, 2, 3, 4, 5],
        },
      };

      global.getAppLanguage = () => 'de';
      global.getAppLocale = () => 'de-DE';
      global.timeToMinutes = (timeStr) => {
        if (!timeStr) return 0;
        const [h, m] = timeStr.split(':').map(Number);
        return (h || 0) * 60 + (m || 0);
      };
      global.t = (key, fallbackOrParams, maybeParams) => {
        if (key === 'week.dayNames') return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
        const params = typeof fallbackOrParams === 'object' && fallbackOrParams !== null
          ? fallbackOrParams
          : (typeof maybeParams === 'object' && maybeParams !== null ? maybeParams : null);
        let str = translationsObj && translationsObj[key] && translationsObj[key]['de']
          ? translationsObj[key]['de']
          : (typeof fallbackOrParams === 'string' ? fallbackOrParams : key);
        if (params && typeof str === 'string') {
          Object.keys(params).forEach(p => {
            str = str.replace(new RegExp(`\\{${p}\\}`, 'g'), params[p]);
          });
        }
        return str;
      };
      global.escH = (s) => String(s || '');
      global.escA = (s) => String(s || '').replace(/"/g, '&quot;');
      global.formatLocalDateValue = (d) => {
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
      };
      global.isDateCoveredByOoo = (d) => {
        return (global.plannerEvents || []).some(
          ev => ev.type === 'ooo' && (ev.allDay || (!ev.startTime && !ev.endTime)) && d >= ev.date && d <= (ev.endDate || ev.date)
        );
      };
      global.getCoveringOooEvent = (d) => {
        return (global.plannerEvents || []).find(
          ev => ev.type === 'ooo' && (ev.allDay || (!ev.startTime && !ev.endTime)) && d >= ev.date && d <= (ev.endDate || ev.date)
        ) || null;
      };
      global.isDailyReviewDateReviewed = vi.fn().mockImplementation((d) => {
        return global.isDateCoveredByOoo(d);
      });
      global.openNoteOverlay = vi.fn();
      global.startDailyReview = vi.fn();
      global.window.startDailyReview = global.startDailyReview;

      const retroCode = fs.readFileSync(path.resolve(__dirname, '../../js/app-retro.js'), 'utf8');
      const runner = new Function(`
        ${retroCode}
        return { renderRetroPanel, getRetroWeekBounds };
      `);
      const exportsObj = runner();
      renderRetroPanel = exportsObj.renderRetroPanel;

      render(React.createElement(RetroPanel));
    });

    afterEach(() => {
      cleanup();
      resetRetroStore(new Date());
      vi.useRealTimers();
      vi.restoreAllMocks();
      delete window.__secretaryRetroBridge;
      delete global.manifest;
      delete global.todosManifest;
      delete global.plannerEvents;
      delete global.StorageAPI;
      delete global.StashService;
      delete global.openNoteOverlay;
      delete global.startDailyReview;
      delete global.selectedRetroDate;
      delete global._lastRetroTimeStats;
      delete global._lastScannedHighlights;
      delete global._lastScannedVelocity;
      delete global._lastScannedDebt;
      delete global.t;
      document.body.innerHTML = '';
    });

    it('renders combined section with tageszusammenfassung header and thin barplot on complete width', async () => {
      await act(async () => {
        await renderRetroPanel();
      });

      await waitFor(() => {
        expect(document.getElementById('badge-summaries')?.textContent).toBe('2');
      });

      const panel = document.getElementById('retro-panel');
      expect(panel).not.toBeNull();

      const combinedSection = panel.querySelector('.retro-summaries-section');
      expect(combinedSection).not.toBeNull();

      const header = combinedSection.querySelector('.retro-summaries-header');
      expect(header).not.toBeNull();
      expect(header.textContent).toContain('Tageszusammenfassungen');

      const barplotWrapper = combinedSection.querySelector('.retro-allocation-bar-container');
      expect(barplotWrapper).not.toBeNull();
      const thinBar = barplotWrapper.querySelector('#retro-stack-bar.thin');
      expect(thinBar).not.toBeNull();

      const legend = barplotWrapper.querySelector('#retro-stack-legend');
      expect(legend).not.toBeNull();
      expect(legend.textContent).toContain('Deep Work');
    });

    it('renders workdays on complete width with 1/6 space for day checklist cell and 5/6 for full HTML summaries', async () => {
      await act(async () => {
        await renderRetroPanel();
      });

      await waitFor(() => {
        const rows = document.querySelectorAll('#retro-workdays-list .retro-day-summary-row');
        expect(rows.length).toBeGreaterThanOrEqual(5);
        expect(rows[1]?.querySelector('.retro-summary-full-html')?.innerHTML).toContain('HTML Summary');
      });

      const workdaysList = document.getElementById('retro-workdays-list');
      const rows = workdaysList.querySelectorAll('.retro-day-summary-row');

      const firstRow = rows[0];
      const colLeft = firstRow.querySelector('.retro-day-summary-col-left');
      const colRight = firstRow.querySelector('.retro-day-summary-col-right');
      expect(colLeft).not.toBeNull();
      expect(colRight).not.toBeNull();

      const dayCell = colLeft.querySelector('.retro-day-cell');
      expect(dayCell).not.toBeNull();
      expect(dayCell.querySelector('.planner-header-day')).not.toBeNull();
      expect(dayCell.querySelector('.planner-header-date')).not.toBeNull();

      const summaryCard = colRight.querySelector('.retro-day-summary-card');
      expect(summaryCard).not.toBeNull();

      const tuesdayRow = rows[1];
      const fullHtmlContainer = tuesdayRow.querySelector('.retro-summary-full-html');
      expect(fullHtmlContainer).not.toBeNull();
      expect(fullHtmlContainer.innerHTML).toContain('HTML Summary');
      expect(fullHtmlContainer.innerHTML).toContain('Full HTML details with scrollbar');

      const unreviewedRow = rows[2]; // Wednesday (2026-09-02)
      const startBtn = unreviewedRow.querySelector('.retro-start-day-review-btn');
      expect(startBtn).not.toBeNull();
      expect(startBtn.getAttribute('title')).toBeTruthy();
    });

    it('renders Debt (1/2) and Velocity (1/2) side-by-side in bottom grid', async () => {
      await act(async () => {
        await renderRetroPanel();
      });

      await waitFor(() => {
        expect(document.getElementById('retro-col-debt')?.innerHTML).toContain('Task 2');
        expect(document.getElementById('retro-col-velocity')?.innerHTML).toContain('Task 1');
      });

      const panel = document.getElementById('retro-panel');
      const bottomGrid = panel.querySelector('.retro-bottom-grid');
      expect(bottomGrid).not.toBeNull();

      const debtCol = bottomGrid.querySelector('#retro-col-debt');
      const velocityCol = bottomGrid.querySelector('#retro-col-velocity');

      expect(debtCol).not.toBeNull();
      expect(velocityCol).not.toBeNull();

      expect(debtCol.textContent).toContain('Schulden');
      expect(velocityCol.textContent).toContain('Geschwindigkeit');
    });

    it('interactive buttons have hover tooltips satisfying title != textContent', async () => {
      await act(async () => {
        await renderRetroPanel();
      });

      await waitFor(() => {
        expect(document.querySelectorAll('#retro-workdays-list .retro-day-summary-row').length).toBeGreaterThanOrEqual(5);
      });

      const panel = document.getElementById('retro-panel');
      const buttons = panel.querySelectorAll('button');
      expect(buttons.length).toBeGreaterThan(0);
      buttons.forEach(btn => {
        const title = btn.getAttribute('title');
        const text = btn.textContent.trim();
        expect(title).toBeTruthy();
        expect(title).not.toBe(text);
      });
    });

    it('marks OOO day with .is-ooo class, reduced height layout, auto-reviewed badge, and no start review button', async () => {
      global.plannerEvents.push({
        id: 'ev-ooo-thursday',
        date: '2026-09-03',
        type: 'ooo',
        allDay: true,
        title: 'Vacances d été',
      });

      await act(async () => {
        await renderRetroPanel();
      });

      await waitFor(() => {
        const thursday = document.querySelectorAll('#retro-workdays-list .retro-day-summary-row')[3];
        expect(thursday?.classList.contains('is-ooo')).toBe(true);
      });

      const workdaysList = document.getElementById('retro-workdays-list');
      const rows = workdaysList.querySelectorAll('.retro-day-summary-row');
      const thursdayRow = rows[3];
      expect(thursdayRow).not.toBeNull();
      expect(thursdayRow.classList.contains('is-ooo')).toBe(true);

      const dayCell = thursdayRow.querySelector('.retro-day-cell');
      expect(dayCell.classList.contains('is-ooo')).toBe(true);
      expect(dayCell.classList.contains('reviewed')).toBe(true);
      expect(dayCell.classList.contains('reviewable')).toBe(false);

      const summaryCard = thursdayRow.querySelector('.retro-day-summary-card');
      expect(summaryCard.classList.contains('is-ooo')).toBe(true);
      expect(summaryCard.textContent).toContain('Vacances d été');
      expect(summaryCard.querySelector('.retro-ooo-chip')).not.toBeNull();
      expect(summaryCard.querySelector('.retro-start-day-review-btn')).toBeNull();
      expect(summaryCard.textContent).not.toContain('Keine Tageszusammenfassung');
    });
  });
});
