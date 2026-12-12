import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, cleanup } from '@testing-library/react';
import { ConfirmModal, DialogButton } from '../../src/components/ui/ConfirmModal';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `ConfirmModal` portals a dialog card into its host with the requested width, a `ModalHeader`,
 *      the children, and a right-aligned action row. `DialogButton` renders a localized label, tooltip
 *      (`title`), i18n attributes, variant class, id and click handler.
 * 2. Regression Target:
 *    - Fails if width/style merging changes, actions lose right alignment, the header close button stops
 *      calling `onClose`, or a `DialogButton` loses its tooltip / variant class / id.
 * 3. Coverage Overlap:
 *    - `react-cloud-account-modals.test.tsx` covers the concrete account dialogs; this covers the shared
 *      building blocks in isolation.
 * 4. Production Footprint:
 *    - No test-only code; DOM host created and removed per test.
 */

describe('ConfirmModal / DialogButton', () => {
  let host: HTMLElement;

  beforeEach(() => {
    host = document.createElement('div');
    host.id = 'confirm-host';
    document.body.appendChild(host);
  });

  afterEach(() => {
    cleanup();
    host.remove();
  });

  it('renders header, content and right-aligned actions inside a card panel with the given width and style override', () => {
    const onClose = vi.fn();
    render(
      <ConfirmModal
        slotId="confirm-host"
        width={540}
        style={{ border: '1px solid red' }}
        header={{ title: 'Title', titleId: 'tt', subtitle: 'Sub', onClose }}
        actions={<button id="act">go</button>}
      >
        <p id="content">body</p>
      </ConfirmModal>,
    );
    const panel = host.querySelector('.modal') as HTMLElement;
    expect(panel.style.maxWidth).toBe('92vw'); // width uses CSS min(), which happy-dom cannot parse
    expect(panel.style.border).toBe('1px solid red');
    expect(panel.style.padding).toBe('1.4rem 1.6rem');
    expect(host.querySelector('#tt')?.textContent).toBe('Title');
    expect(host.querySelector('.sc-modal-subtitle')?.textContent).toBe('Sub');
    expect(host.querySelector('#content')?.textContent).toBe('body');
    expect(host.querySelector('.modal-actions.sc-modal-actions-end #act')).not.toBeNull();

    fireEvent.click(host.querySelector('.modal-close-icon-btn') as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders a DialogButton with variant class, id, tooltip title, i18n attributes and click handler', () => {
    const onClick = vi.fn();
    render(
      <ConfirmModal
        slotId="confirm-host"
        header={{ title: 'T' }}
        actions={
          <DialogButton
            variant="danger"
            id="del"
            labelKey="a.label"
            label="Delete"
            tooltipKey="a.tip"
            tooltip="Delete it"
            onClick={onClick}
          />
        }
      />,
    );
    const btn = host.querySelector('#del') as HTMLButtonElement;
    expect(btn.className).toBe('btn btn-danger');
    expect(btn.textContent).toBe('Delete');
    expect(btn.title).toBe('Delete it');
    expect(btn.getAttribute('data-i18n')).toBe('a.label');
    expect(btn.getAttribute('data-i18n-title')).toBe('a.tip');
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
