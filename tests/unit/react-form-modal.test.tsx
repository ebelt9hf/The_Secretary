import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, cleanup } from '@testing-library/react';
import { FormModal } from '../../src/components/ui/FormModal';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `FormModal` portals a `.modal` card into `slotId`, renders `beforeForm`, `ModalHeader`,
 *      optional muted description with `data-i18n`, a `<form id={formId} noValidate>` wrapping
 *      fields and a `ModalFooter` action row, and calls `preventDefault()` + `onSubmit` on submit.
 * 2. Regression Target:
 *    - Fails if the form loses `id`/`noValidate`, submits without calling `preventDefault()`, omits
 *      the description or `ModalHeader`, drops `width`/`style` overrides, or omits footer actions.
 * 3. Coverage Overlap & Redundancy:
 *    - `react-cloud-account-modals.test.tsx` exercises concrete cloud modals; this isolates the
 *      shared `FormModal` contract directly.
 * 4. Production Code Footprint:
 *    - Zero test-only code; creates and cleans up its portal host per test.
 */

describe('FormModal', () => {
  afterEach(() => {
    cleanup();
    document.body.innerHTML = '';
  });

  it('portals ModalHeader, optional description, form fields, and footer actions with requested width', () => {
    const onSubmit = vi.fn();
    const onClose = vi.fn();

    render(
      <FormModal
        slotId="form-modal-host"
        width={480}
        header={{ title: 'Edit Account', titleId: 'fm-title', onClose }}
        description="Update your credentials."
        descriptionI18n="account.editDesc"
        beforeForm={<div id="pre-banner">Notice</div>}
        formId="my-form"
        onSubmit={onSubmit}
        actions={<button type="submit">Save</button>}
      >
        <input id="field-a" name="field-a" type="text" />
      </FormModal>,
    );

    const host = document.getElementById('form-modal-host') as HTMLElement;
    const panel = host.querySelector('.modal') as HTMLElement;
    expect(panel).not.toBeNull();
    expect(panel.getAttribute('data-react-modal')).toBe('true');
    expect(panel.style.maxWidth).toBe('480px');
    expect(host.querySelector('#pre-banner')?.textContent).toBe('Notice');
    expect(host.querySelector('#fm-title')?.textContent).toBe('Edit Account');

    const desc = host.querySelector('p[data-i18n="account.editDesc"]') as HTMLElement;
    expect(desc?.textContent).toBe('Update your credentials.');

    const form = host.querySelector('form#my-form') as HTMLFormElement;
    expect(form).not.toBeNull();
    expect(form.noValidate).toBe(true);
    expect(form.querySelector('#field-a')).not.toBeNull();
    expect(form.querySelector('.modal-actions button[type="submit"]')?.textContent).toBe('Save');

    fireEvent.click(host.querySelector('.modal-close-icon-btn')!);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('prevents default browser form submission and invokes onSubmit', () => {
    const onSubmit = vi.fn();

    render(
      <FormModal
        slotId="form-modal-host"
        header={{ title: 'Submit Test' }}
        formId="submit-form"
        onSubmit={onSubmit}
        actions={<button type="submit">Go</button>}
      >
        <input id="x" name="x" type="text" />
      </FormModal>,
    );

    const host = document.getElementById('form-modal-host') as HTMLElement;
    const form = host.querySelector('form#submit-form') as HTMLFormElement;
    const submitEvent = new Event('submit', { bubbles: true, cancelable: true });
    form.dispatchEvent(submitEvent);

    expect(submitEvent.defaultPrevented).toBe(true);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});
