import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { PrefsSection, SettingRow } from '../../src/components/ui/PrefsPrimitives';
import { UserIcon } from '../../src/components/ui/Icons';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `PrefsSection` renders `.prefs-section` with `id`, optional `sectionRef`, optional `<h3>`
 *      heading (with optional leading icon and `data-i18n`), and optional `.prefs-desc` paragraph.
 *    - `SettingRow` renders `.prefs-row` (and `.prefs-subsection` when `subsection` is true),
 *      `<label>` with `htmlFor` or `<span>` when `labelAsSpan` / no `htmlFor`, `{children}`, and
 *      optional muted `<small>` hint with `data-i18n`.
 * 2. Regression Target:
 *    - Fails if section `id`/`ref` or `data-i18n` attributes drop, `subsection` omits `.prefs-subsection`
 *      or `.prefs-subtitle`, `htmlFor` disconnects from the label, or `hint` fails to render.
 * 3. Coverage Overlap & Redundancy:
 *    - `react-prefs-panel.test.tsx` tests the composite Preferences panel; this isolates the shared
 *      `PrefsSection` and `SettingRow` primitives directly.
 * 4. Production Code Footprint:
 *    - Zero test-only code; cleans up mounted DOM in `afterEach`.
 */

describe('PrefsPrimitives (PrefsSection & SettingRow)', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders PrefsSection with id, ref, icon title, description, and children', () => {
    let capturedEl: HTMLElement | null = null;
    const { container } = render(
      <PrefsSection
        id="prefs-sec-test"
        sectionRef={(el) => {
          capturedEl = el;
        }}
        icon={<UserIcon size={16} />}
        title="Profile"
        titleI18n="prefs.profile"
        description="Manage profile settings."
        descriptionI18n="prefs.profileDesc"
      >
        <div id="sec-child">child</div>
      </PrefsSection>,
    );

    const section = container.querySelector('#prefs-sec-test.prefs-section') as HTMLElement;
    expect(section).not.toBeNull();
    expect(capturedEl).toBe(section);
    expect(section.querySelector('h3 svg')).not.toBeNull();
    expect(section.querySelector('h3 span[data-i18n="prefs.profile"]')?.textContent).toBe('Profile');
    expect(section.querySelector('p.prefs-desc[data-i18n="prefs.profileDesc"]')?.textContent).toBe(
      'Manage profile settings.',
    );
    expect(section.querySelector('#sec-child')?.textContent).toBe('child');
  });

  it('renders SettingRow variants (standard label, subsection, span label, and hint)', () => {
    const { container } = render(
      <div>
        <SettingRow
          id="row-1"
          subsection
          label="Accent Color"
          labelI18n="prefs.colors"
          htmlFor="inp-color"
          hint="Pick an accent color"
          hintI18n="prefs.colorsHint"
        >
          <input id="inp-color" name="inp-color" type="text" />
        </SettingRow>
        <SettingRow id="row-2" label="Auth Methods" labelAsSpan>
          <div id="auth-box" />
        </SettingRow>
      </div>,
    );

    const row1 = container.querySelector('#row-1') as HTMLElement;
    expect(row1.className).toBe('prefs-row prefs-subsection');
    const label1 = row1.querySelector('label') as HTMLLabelElement;
    expect(label1.className).toBe('prefs-label prefs-subtitle');
    expect(label1.htmlFor).toBe('inp-color');
    expect(label1.getAttribute('data-i18n')).toBe('prefs.colors');
    const hint1 = row1.querySelector('small') as HTMLElement;
    expect(hint1.textContent).toBe('Pick an accent color');
    expect(hint1.getAttribute('data-i18n')).toBe('prefs.colorsHint');

    const row2 = container.querySelector('#row-2') as HTMLElement;
    expect(row2.querySelector('label')).toBeNull();
    expect(row2.querySelector('span.prefs-label')?.textContent).toBe('Auth Methods');
    expect(row2.querySelector('#auth-box')).not.toBeNull();
  });
});
