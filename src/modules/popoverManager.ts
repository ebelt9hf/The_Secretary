/**
 * Unified Popover & Modal Manager (ES module migrated from `js/app-popover-manager.js`).
 */

export interface PopoverOptions {
  onClose?: (() => void) | null;
  onSave?: (() => void) | null;
  closingClass?: string | null;
  closingDuration?: number;
  ignoreElements?: Array<string | HTMLElement | null>;
}

interface ActivePopoverEntry {
  element: HTMLElement;
  onClose: (() => void) | null;
  onSave: (() => void) | null;
  closingClass: string | null;
  closingDuration: number;
  ignoreElements: Array<string | HTMLElement | null>;
}

export class PopoverManager {
  activePopovers = new Map<string, ActivePopoverEntry>();
  private listenersBound = false;

  constructor() {
    this.initListeners();
  }

  initListeners(): void {
    if (this.listenersBound || typeof document === 'undefined') return;
    this.listenersBound = true;
    document.addEventListener('click', (e) => this.handleOutsideClick(e), true);
    document.addEventListener('keydown', (e) => this.handleKeyDown(e), true);
  }

  register(id: string, element: HTMLElement | null, options: PopoverOptions = {}): void {
    if (!element) return;
    this.activePopovers.set(id, {
      element,
      onClose: options.onClose || null,
      onSave: options.onSave || null,
      closingClass: options.closingClass || null,
      closingDuration: options.closingDuration || 0,
      ignoreElements: options.ignoreElements || [],
    });
  }

  unregister(id: string): void {
    this.activePopovers.delete(id);
  }

  close(id: string): void {
    const popover = this.activePopovers.get(id);
    if (!popover) return;

    this.unregister(id);

    if (typeof popover.onSave === 'function') {
      try {
        popover.onSave();
      } catch (err) {
        console.error('Error in popover onSave:', err);
      }
    }
    if (typeof popover.onClose === 'function') {
      try {
        popover.onClose();
      } catch (err) {
        console.error('Error in popover onClose:', err);
      }
    } else if (popover.element) {
      if (popover.closingClass && popover.closingDuration > 0) {
        popover.element.classList.add(popover.closingClass);
        const closingClass = popover.closingClass;
        setTimeout(() => {
          if (popover.element) {
            popover.element.style.display = 'none';
            popover.element.classList.remove(closingClass);
          }
        }, popover.closingDuration);
      } else {
        popover.element.style.display = 'none';
      }
    }
  }

  closeAll(): void {
    const ids = Array.from(this.activePopovers.keys());
    ids.forEach((id) => this.close(id));
  }

  handleOutsideClick(e: Event): void {
    if (this.activePopovers.size === 0) return;

    const rawTarget = e.target as Node | null;
    const targetEl = (
      rawTarget && rawTarget.nodeType === 1 ? rawTarget : rawTarget?.parentNode
    ) as HTMLElement | null;
    if (!targetEl || typeof targetEl.closest !== 'function') return;

    this.activePopovers.forEach((popover, id) => {
      if (!popover.element || !popover.element.isConnected) {
        this.unregister(id);
        return;
      }

      const isInsidePopover = popover.element.contains(targetEl);
      const isIgnored = popover.ignoreElements.some((el) => {
        if (typeof el === 'string') {
          return targetEl.closest(el) !== null;
        }
        return Boolean(el && typeof el.contains === 'function' && el.contains(targetEl));
      });

      if (!isInsidePopover && !isIgnored) {
        this.close(id);
      }
    });
  }

  handleKeyDown(e: KeyboardEvent): void {
    if (e.key === 'Escape' && this.activePopovers.size > 0) {
      e.preventDefault();
      e.stopPropagation();
      this.closeAll();
    }
  }
}

export function installPopoverManager(): PopoverManager {
  const manager = new PopoverManager();
  if (typeof window !== 'undefined') {
    (window as unknown as { PopoverManager: PopoverManager }).PopoverManager = manager;
  }
  return manager;
}
