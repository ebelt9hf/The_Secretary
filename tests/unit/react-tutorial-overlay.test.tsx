/** The tour's window: it points at the highlighted element and passes the buttons on to the controller. */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, act, cleanup } from '@testing-library/react';
import { TutorialOverlay } from '../../src/components/TutorialOverlay';
import {
  registerTutorialTargetElement,
  resetTutorialStore,
  setTutorialOverlayState,
} from '../../src/store/tutorialStore';

describe('Tour window', () => {
  beforeEach(() => {
    resetTutorialStore();
    window.t = (k: string) => k;
    window.TutorialController = {
      skip: vi.fn(),
      next: vi.fn(),
      prev: vi.fn(),
      stop: vi.fn(),
      scheduleIntroBlock: vi.fn(),
      openIntroBlock: vi.fn(),
    };
    render(React.createElement(TutorialOverlay));
  });

  afterEach(() => {
    cleanup();
    resetTutorialStore();
    delete window.TutorialController;
    delete window.t;
    vi.restoreAllMocks();
  });

  it('renders spotlight ring when target is visible and dispatches step buttons', () => {
    const target = document.createElement('button');
    target.id = 'tab-planner';
    vi.spyOn(target, 'getBoundingClientRect').mockReturnValue({
      top: 20,
      left: 100,
      width: 120,
      height: 40,
      right: 220,
      bottom: 60,
      x: 100,
      y: 20,
      toJSON: () => ({}),
    });
    document.body.appendChild(target);
    registerTutorialTargetElement('#tab-planner', target);

    act(() => {
      setTutorialOverlayState({
        isActive: true,
        currentStep: 1,
        positionTick: 1,
        steps: [
          { id: 'welcome', titleKey: 'tutorial.step1Title', textKey: 'tutorial.step1Text', selector: null, tab: null },
          { id: 'planner-tab', titleKey: 'tutorial.step2Title', textKey: 'tutorial.step2Text', selector: '#tab-planner', tab: 'planner' },
          { id: 'createBlock', titleKey: 'tutorial.createBlock.title', textKey: 'tutorial.createBlock.text', selector: null, tab: 'planner' },
        ],
      });
    });

    const ring = document.body.querySelector('.tutorial-focus-ring') as HTMLElement | null;
    expect(ring).not.toBeNull();
    expect(ring?.style.display).toBe('block');
    expect(document.body.querySelector('.tutorial-popover-title')?.textContent).toBe('tutorial.step2Title');

    const nextBtn = document.body.querySelector('.tutorial-btn-primary') as HTMLButtonElement | null;
    nextBtn?.click();
    expect(window.TutorialController?.next).toHaveBeenCalledTimes(1);

    act(() => {
      setTutorialOverlayState({
        isActive: true,
        currentStep: 2,
        positionTick: 2,
        steps: [
          { id: 'welcome', titleKey: 'tutorial.step1Title', textKey: 'tutorial.step1Text', selector: null, tab: null },
          { id: 'planner-tab', titleKey: 'tutorial.step2Title', textKey: 'tutorial.step2Text', selector: '#tab-planner', tab: 'planner' },
          { id: 'createBlock', titleKey: 'tutorial.createBlock.title', textKey: 'tutorial.createBlock.text', selector: null, tab: 'planner' },
        ],
      });
    });

    const accentBtn = document.body.querySelector('.tutorial-btn-accent') as HTMLButtonElement | null;
    expect(accentBtn?.textContent).toBe('tutorial.scheduleBlockBtn');
    accentBtn?.click();
    expect(window.TutorialController?.scheduleIntroBlock).toHaveBeenCalledTimes(1);

    target.remove();
  });

  const showAt = (rect: { top: number; left: number; width: number; height: number }, opensMenu = false) => {
    const target = document.createElement('button');
    vi.spyOn(target, 'getBoundingClientRect').mockReturnValue(rect as DOMRect);
    registerTutorialTargetElement('#target', target);
    act(() => {
      setTutorialOverlayState({
        isActive: true,
        currentStep: 1,
        positionTick: 1,
        steps: [
          { id: 'welcome', titleKey: 'a', textKey: 'b', selector: null, tab: null },
          { id: 'x', titleKey: 'c', textKey: 'd', selector: '#target', tab: null, opensMenu },
          { id: 'finish', titleKey: 'e', textKey: 'f', selector: null, tab: null },
        ],
      });
    });
    return (document.querySelector('.tutorial-popover') as HTMLElement).style;
  };

  it('opens below a button, but in the corner when a menu opens there or the area is large', () => {
    const button = { top: 20, left: 100, width: 120, height: 40 };
    expect(showAt(button).top).toBe('72px');
    const corner = `${window.innerHeight - 180 - 16}px`;
    expect(showAt(button, true).top).toBe(corner);
    expect(showAt({ ...button, top: window.innerHeight - 50 }, true).top).toBe('16px');
    expect(showAt({ top: 0, left: 0, width: 700, height: window.innerHeight }).top).toBe(corner);
  });

  it('makes room in the corner when its button led to another screen', () => {
    act(() => {
      setTutorialOverlayState({
        isActive: true,
        currentStep: 0,
        positionTick: 1,
        steps: [{ id: 'calendar', titleKey: 'a', textKey: 'b', selector: '#gone', tab: null }],
      });
    });
    const popover = document.querySelector('.tutorial-popover') as HTMLElement;
    expect(popover.className).not.toContain('centered');
    expect(popover.style.right).toBe('16px');
    expect(popover.style.bottom).toBe('16px');
  });

  it('follows the highlighted part when the user scrolls', () => {
    const rect = { top: 200, left: 100, width: 120, height: 40 };
    showAt(rect);
    rect.top = 120;
    act(() => { document.body.dispatchEvent(new Event('scroll')); });
    expect((document.querySelector('.tutorial-focus-ring') as HTMLElement).style.top).toBe('114px');
  });
});
