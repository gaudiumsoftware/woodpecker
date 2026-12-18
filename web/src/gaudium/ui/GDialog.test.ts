import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { defineComponent, h, ref } from 'vue';

import GDialog from './GDialog.vue';
import { testI18n } from './test-i18n';

// A page with a button that opens the dialog, as the screens use it.
function mountPage() {
  const open = ref(false);
  const Page = defineComponent({
    setup: () => () => [
      h('button', { id: 'trigger', onClick: () => (open.value = true) }, 'Delete'),
      h(
        GDialog,
        { open: open.value, title: 'Delete secret?', 'onUpdate:open': (value: boolean) => (open.value = value) },
        {
          default: () => [h('p', 'It cannot be undone.'), h('input', { id: 'confirm-name' })],
          footer: () => [h('button', { id: 'cancel' }, 'Cancel'), h('button', { id: 'confirm' }, 'Delete')],
        },
      ),
    ],
  });
  const wrapper = mount(Page, { attachTo: document.body, global: { plugins: [testI18n] } });
  return { wrapper, open };
}

const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
const byId = (id: string) => document.getElementById(id) as HTMLElement;
function press(key: string, shiftKey = false) {
  (document.activeElement ?? document.body).dispatchEvent(
    new KeyboardEvent('keydown', { key, shiftKey, bubbles: true }),
  );
}

async function openDialog() {
  const page = mountPage();
  byId('trigger').focus();
  byId('trigger').click();
  await flushPromises();
  return page;
}

enableAutoUnmount(afterEach);

describe('gDialog', () => {
  it('is closed until opened, then shows the title as its accessible name', async () => {
    const page = mountPage();
    expect(dialog()).toBeNull();

    byId('trigger').click();
    await flushPromises();

    expect(dialog()?.getAttribute('aria-modal')).toBe('true');
    expect(byId(dialog()?.getAttribute('aria-labelledby') ?? '').textContent).toBe('Delete secret?');
    expect(dialog()?.textContent).toContain('It cannot be undone.');
    expect(page.open.value).toBe(true);
  });

  it('moves focus into the dialog, on the first field', async () => {
    await openDialog();

    expect(document.activeElement).toBe(byId('confirm-name'));
  });

  it('closes with Esc and gives the focus back to the button that opened it', async () => {
    const { open } = await openDialog();

    press('Escape');
    await flushPromises();

    expect(open.value).toBe(false);
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(byId('trigger'));
  });

  it('closes with the close button, which has an accessible name', async () => {
    const { open } = await openDialog();
    const close = dialog()?.querySelector<HTMLButtonElement>('[data-dialog-close]');

    expect(close?.getAttribute('aria-label')).toBe('Close');
    close?.click();
    await flushPromises();

    expect(open.value).toBe(false);
    expect(document.activeElement).toBe(byId('trigger'));
  });

  it('closes when the backdrop is pressed, not when the dialog is', async () => {
    const { open } = await openDialog();

    dialog()?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    await flushPromises();
    expect(open.value).toBe(true);

    dialog()?.parentElement?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    await flushPromises();
    expect(open.value).toBe(false);
  });

  it('keeps Tab and Shift+Tab inside the dialog', async () => {
    await openDialog();
    const closeButton = dialog()?.querySelector<HTMLElement>('[data-dialog-close]');

    byId('confirm').focus();
    press('Tab');
    expect(document.activeElement).toBe(closeButton);

    press('Tab', true);
    expect(document.activeElement).toBe(byId('confirm'));
  });
});
