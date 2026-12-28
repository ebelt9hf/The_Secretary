import { getDrElement } from '../../store/dailyReviewStore';
import { noteEditorRepository } from '../../store/ui/noteEditorRepository';
import { definePart } from './controller';
import type { LLMServiceShape } from './types';

declare const LLMService: LLMServiceShape;
declare function t(key: string, params?: Record<string, unknown>): string;

/** Step 3: the size and visibility of its panes. */
export const notesLayoutPart = definePart({
  setStep3OverlayActionMode(reviewMode: boolean): void {
    noteEditorRepository.set('isValidateVisible', Boolean(reviewMode));
    noteEditorRepository.set('isCloseVisible', !reviewMode);
  },

  revealStep3NotePreviewPane(): void {},
  hideStep3NotePreviewPane(): void {},

  getStep3NotePaneDefaultWidth(): number {
    return 320;
  },

  getStep3NotePaneBounds(splitWidth: number): { minW: number; maxW: number } {
    const safeWidth = Math.max(360, Math.floor(splitWidth || 0));
    const minW = 0;
    const maxByRatio = Math.floor(safeWidth * 0.48);
    const maxByContainer = Math.max(0, safeWidth - 360);
    const maxW = Math.max(minW, Math.min(maxByRatio, maxByContainer));
    return { minW, maxW };
  },

  loadStep3NotePaneWidth(): number {
    try {
      const stored = localStorage.getItem('secretary_dr_step3_left_width');
      if (stored) {
        const val = parseInt(stored, 10);
        if (!isNaN(val) && val >= 180 && val <= 600) return val;
      }
    } catch (_e) {}
    const sess = typeof sessionStorage !== 'undefined' ? parseInt(sessionStorage.getItem('secretaryDailyReviewStep3NotePaneWidth') || '', 10) : NaN;
    return (Number.isFinite(sess) && sess >= 180 && sess <= 600) ? sess : this.getStep3NotePaneDefaultWidth();
  },

  saveStep3NotePaneWidth(width: number): void {
    const numericWidth = Math.round(width);
    if (!Number.isFinite(numericWidth) || numericWidth < 180 || numericWidth > 600) return;
    this.step3NotePaneWidth = numericWidth;
    try {
      localStorage.setItem('secretary_dr_step3_left_width', String(numericWidth));
      sessionStorage.setItem('secretaryDailyReviewStep3NotePaneWidth', String(numericWidth));
    } catch (e) {}
  },

  setStepTitle(stepNum: number): void {
    const titleKeys: Record<number, string> = {
      1: 'dailyreview.step1Title',
      2: 'dailyreview.step2Title',
      3: 'dailyreview.step3Title',
      4: 'dailyreview.step4Title',
      5: 'dailyreview.stepAITitle'
    };

    const key = titleKeys[stepNum];
    let title = '';
    if (key === 'dailyreview.stepAITitle') {
      const isAIEnabled = typeof LLMService !== 'undefined' && LLMService.isEnabled();
      title = isAIEnabled ? (t('dailyreview.stepAITitle') || 'Résumé quotidien (IA)') : (t('dailyreview.stepManualSummaryTitle') || 'Résumé quotidien');
    } else {
      title = t(key || 'dailyreview.dateTitle', { date: this.getReviewDateDisplay() });
    }
    this.setView({ stepTitle: title || '' });
  },

  applyStep3NotePaneWidth(): void {
    const visible = this.step3NotePaneVisible !== false;
    this.setView({ step3NotePaneVisible: visible });
    if (!visible) return;

    const split = getDrElement('step3SplitContainer');
    const bodyWidth = split ? split.getBoundingClientRect().width : 0;
    if (!bodyWidth) return;
    const desiredWidth = this.step3NotePaneWidth || this.getStep3NotePaneDefaultWidth();
    const bounds = this.getStep3NotePaneBounds(bodyWidth);
    const clampedWidth = Math.max(bounds.minW, Math.min(bounds.maxW, desiredWidth));
    this.step3NotePaneWidth = clampedWidth;
    this.setView({ step3NotePaneWidth: clampedWidth });
  },

  /** Starts dragging the Step 3 resize handle (called by React on mousedown). */
  startStep3Resize(event: MouseEvent | null | undefined): void {
    if (this.step3NotePaneVisible === false || !event) return;
    const pane = getDrElement('step3NotesPane');
    const split = getDrElement('step3SplitContainer');
    if (!pane || !split) return;

    this.bindStep3ResizeListeners();
    this._step3Resize = {
      startX: event.clientX,
      startWidth: pane.getBoundingClientRect().width
    };
    this.setView({ step3ResizeDragging: true });
    document.body.classList.add('dr-step3-resizing');
    if (typeof event.preventDefault === 'function') event.preventDefault();
  },

  moveStep3Resize(event: MouseEvent): void {
    const drag = this._step3Resize;
    if (!drag) return;
    const split = getDrElement('step3SplitContainer');
    if (!split) return;

    const splitWidth = split.getBoundingClientRect().width;
    const bounds = this.getStep3NotePaneBounds(splitWidth);
    const nextWidth = Math.max(bounds.minW, Math.min(bounds.maxW, drag.startWidth + (event.clientX - drag.startX)));
    this.step3NotePaneWidth = nextWidth;
    this.setView({ step3NotePaneWidth: nextWidth });
  },

  endStep3Resize(): void {
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.remove('dr-step3-resizing');
    }
    if (!this._step3Resize) return;
    this._step3Resize = null;
    this.setView({ step3ResizeDragging: false });
    const pane = getDrElement('step3NotesPane');
    const width = pane ? pane.getBoundingClientRect().width : 0;
    if (width > 0) this.saveStep3NotePaneWidth(width);
  },

  bindStep3ResizeListeners(): void {
    if (this._step3ResizeBound || typeof document === 'undefined') return;
    document.addEventListener('mousemove', (event) => this.moveStep3Resize(event));
    document.addEventListener('mouseup', () => this.endStep3Resize());
    this._step3ResizeBound = true;
  },

  toggleStep3EditorPane(forceVisible: boolean | null = null): void {
    const visible = forceVisible === null ? !this.step3NotePaneVisible : !!forceVisible;
    this.step3NotePaneVisible = visible;
    this.applyStep3NotePaneWidth();
  },

  ensureStep3EditorPaneVisible(): void {
    if (this.step3NotePaneVisible === false) {
      this.step3NotePaneVisible = true;
    }
    this.applyStep3NotePaneWidth();
  },

  // The Step 3 planner sidebar was removed from the wizard; these stay as safe no-ops
  renderStep3PlannerSidebar(): void {
    this.step3PlannerVisible = false;
  },

  toggleStep3PlannerSidebar(): void {
    this.step3PlannerVisible = false;
  },
});
