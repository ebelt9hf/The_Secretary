/**
 * One-time callback ref to initialize an element as `display: none` without overwriting
 * subsequent imperative `element.style.display` toggles across React re-renders.
 */
export function initHiddenDisplay(el: HTMLElement | null): void {
  if (el && !el.dataset.reactDisplayInit) {
    el.dataset.reactDisplayInit = '1';
    el.style.display = 'none';
  }
}

/**
 * One-time callback ref to initialize metadata wrapper in collapsed state
 * without resetting imperative `.collapsed` toggles across React re-renders.
 */
export function initCollapsedClass(el: HTMLElement | null): void {
  if (el && !el.dataset.reactClassInit) {
    el.dataset.reactClassInit = '1';
    el.classList.add('collapsed');
  }
}

/**
 * One-time callback ref to initialize metadata toggle button in collapsed state.
 */
export function initCollapsedMetaButton(el: HTMLButtonElement | null): void {
  if (el && !el.dataset.reactClassInit) {
    el.dataset.reactClassInit = '1';
    el.classList.add('collapsed');
    el.setAttribute('aria-expanded', 'false');
  }
}
