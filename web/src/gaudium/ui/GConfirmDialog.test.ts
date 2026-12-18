import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';

import GConfirmDialog from './GConfirmDialog.vue';
import { testI18n } from './test-i18n';

enableAutoUnmount(afterEach);

const button = (name: string) => document.querySelector<HTMLButtonElement>(`[data-confirm="${name}"]`);

async function mountConfirm(props: Record<string, unknown> = {}) {
  const wrapper = mount(GConfirmDialog, {
    props: { open: true, title: 'Delete secret', confirmText: 'Delete', message: 'Really?', ...props },
    global: { plugins: [testI18n] },
    attachTo: document.body,
  });
  await flushPromises();
  return wrapper;
}

describe('gConfirmDialog', () => {
  it('asks the question and emits confirm on the action button', async () => {
    const wrapper = await mountConfirm();

    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Delete secret');
    expect(document.querySelector('.g-confirm__message')?.textContent).toBe('Really?');
    button('ok')?.click();
    expect(wrapper.emitted('confirm')).toHaveLength(1);
  });

  it('closes on Cancel without confirming', async () => {
    const wrapper = await mountConfirm();

    button('cancel')?.click();
    expect(wrapper.emitted('update:open')).toEqual([[false]]);
    expect(wrapper.emitted('confirm')).toBeUndefined();
  });

  it('keeps the action disabled while asked to', async () => {
    await mountConfirm({ confirmDisabled: true });
    expect(button('ok')?.disabled).toBe(true);
  });

  it('shows nothing while closed', async () => {
    await mountConfirm({ open: false });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
});
