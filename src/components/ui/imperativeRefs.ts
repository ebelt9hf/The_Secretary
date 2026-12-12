/**
 * Shared one-time callback refs for DOM attributes, display states, and classes
 * that legacy JS mutates imperatively after mount. Using `dataset.react*Init`
 * ensures React re-renders (such as `i18n:change`) never clobber runtime state.
 */

/** Initialize an element as `display: none` once without overwriting runtime toggles. */
export function initHiddenDisplay(el: HTMLElement | null): void {
  if (el && !el.dataset.reactDisplayInit) {
    el.dataset.reactDisplayInit = '1';
    el.style.display = 'none';
  }
}

/** Initialize an element with flex-column layout once without overwriting runtime toggles. */
export function initFlexColDisplay(el: HTMLElement | null): void {
  if (el && !el.dataset.reactDisplayInit) {
    el.dataset.reactDisplayInit = '1';
    el.style.display = 'flex';
    el.style.flexDirection = 'column';
  }
}

/** Initialize an input/textarea as `readOnly = true` once. */
export function initReadOnly(el: HTMLInputElement | HTMLTextAreaElement | null): void {
  if (el && !el.dataset.reactReadOnlyInit) {
    el.dataset.reactReadOnlyInit = '1';
    el.readOnly = true;
  }
}

/** Initialize a button/control as `disabled = true` once. */
export function initDisabled(el: HTMLButtonElement | HTMLInputElement | HTMLSelectElement | null): void {
  if (el && !el.dataset.reactDisabledInit) {
    el.dataset.reactDisabledInit = '1';
    el.disabled = true;
  }
}

/** Initialize an element with `contentEditable = "true"` once. */
export function initContentEditableTrue(el: HTMLElement | null): void {
  if (el && !el.dataset.reactEditableInit) {
    el.dataset.reactEditableInit = '1';
    el.contentEditable = 'true';
  }
}

/** Initialize an element with `contentEditable = "false"` once. */
export function initContentEditableFalse(el: HTMLElement | null): void {
  if (el && !el.dataset.reactEditableInit) {
    el.dataset.reactEditableInit = '1';
    el.contentEditable = 'false';
  }
}

/** Initialize a progress bar width at `0%` once. */
export function initZeroWidth(el: HTMLElement | null): void {
  if (el && !el.dataset.reactWidthInit) {
    el.dataset.reactWidthInit = '1';
    el.style.width = '0%';
  }
}

/** Initialize an element with `.selected` once. */
export function initSelectedCard(el: HTMLElement | null): void {
  if (el && !el.dataset.reactSelectedInit) {
    el.dataset.reactSelectedInit = '1';
    el.classList.add('selected');
  }
}

/** Initialize an element with `.active` once. */
export function initActiveTab(el: HTMLElement | null): void {
  if (el && !el.dataset.reactTabInit) {
    el.dataset.reactTabInit = '1';
    el.classList.add('active');
  }
}

/** Initialize metadata wrapper in collapsed state once. */
export function initCollapsedClass(el: HTMLElement | null): void {
  if (el && !el.dataset.reactClassInit) {
    el.dataset.reactClassInit = '1';
    el.classList.add('collapsed');
  }
}

/** Initialize metadata toggle button in collapsed state once. */
export function initCollapsedMetaButton(el: HTMLButtonElement | null): void {
  if (el && !el.dataset.reactClassInit) {
    el.dataset.reactClassInit = '1';
    el.classList.add('collapsed');
    el.setAttribute('aria-expanded', 'false');
  }
}

/** Create a one-time callback ref that sets `className = "${baseClass} active"` (or adds `active`). */
export function initActiveClass(baseClass?: string): (el: HTMLElement | null) => void {
  return (el: HTMLElement | null) => {
    if (el && !el.dataset.reactClassInit) {
      el.dataset.reactClassInit = '1';
      if (baseClass) {
        el.className = `${baseClass} active`;
      } else {
        el.classList.add('active');
      }
    }
  };
}

/** Create a one-time callback ref that sets an element's `className` once. */
export function initClassOnce(className: string): (el: HTMLElement | null) => void {
  return (el: HTMLElement | null) => {
    if (el && !el.dataset.reactClassInit) {
      el.dataset.reactClassInit = '1';
      el.className = className;
    }
  };
}

/** Create a one-time callback ref that sets an element's `textContent` once. */
export function initTextOnce(fallbackText: string): (el: HTMLElement | null) => void {
  return (el: HTMLElement | null) => {
    if (el && !el.dataset.reactTextInit) {
      el.dataset.reactTextInit = '1';
      el.textContent = fallbackText;
    }
  };
}

/** Combine multiple callback refs cleanly into one ref function. */
export function composeRefs<T extends HTMLElement>(
  ...refs: Array<((el: T | null) => void) | undefined>
): (el: T | null) => void {
  return (el: T | null) => {
    for (const ref of refs) {
      if (typeof ref === 'function') {
        ref(el);
      }
    }
  };
}
