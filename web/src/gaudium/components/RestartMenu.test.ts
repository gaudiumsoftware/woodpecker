import { enableAutoUnmount, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import { createI18n } from 'vue-i18n';

import gaudiumEn from '../locales/en.json';
import RestartMenu from './RestartMenu.vue';

const i18n = createI18n({
  legacy: false,
  locale: 'en',
  missingWarn: false,
  fallbackWarn: false,
  messages: { en: gaudiumEn },
});

function mountMenu(props: { canRestartFailed: boolean; isRestarting?: boolean; isRestartingFailed?: boolean }) {
  return mount(RestartMenu, { props, global: { plugins: [i18n] }, attachTo: document.body });
}

// onClickOutside handles one click per tick, so a click right after another is dropped.
async function nextMacrotask() {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

enableAutoUnmount(afterEach);

describe('restartMenu', () => {
  it('is only the restart button when nothing failed', async () => {
    const wrapper = mountMenu({ canRestartFailed: false });

    expect(wrapper.find('[data-test="restart-options"]').exists()).toBe(false);
    expect(wrapper.find('[role="menu"]').exists()).toBe(false);

    await wrapper.get('[data-test="restart"]').trigger('click');
    expect(wrapper.emitted('restart')).toHaveLength(1);
  });

  it('opens a menu with the option to restart only the failed workflows', async () => {
    const wrapper = mountMenu({ canRestartFailed: true });
    const toggle = wrapper.get('[data-test="restart-options"]');

    expect(toggle.attributes('aria-haspopup')).toBe('menu');
    expect(toggle.attributes('aria-expanded')).toBe('false');
    expect(toggle.attributes('aria-label')).toBe('More restart options');
    expect(wrapper.find('[role="menu"]').exists()).toBe(false);

    await toggle.trigger('click');

    expect(toggle.attributes('aria-expanded')).toBe('true');
    const item = wrapper.get('[role="menu"] [role="menuitem"]');
    expect(item.text()).toContain('Restart only the failed workflows');
    expect(item.text()).toContain('What passed is not run again.');
  });

  it('emits restartFailed and closes when the option is picked', async () => {
    const wrapper = mountMenu({ canRestartFailed: true });

    await wrapper.get('[data-test="restart-options"]').trigger('click');
    await wrapper.get('[role="menuitem"]').trigger('click');

    expect(wrapper.emitted('restartFailed')).toHaveLength(1);
    expect(wrapper.emitted('restart')).toBeUndefined();
    expect(wrapper.find('[role="menu"]').exists()).toBe(false);
  });

  it('emits restart from the main button without opening the menu', async () => {
    const wrapper = mountMenu({ canRestartFailed: true });

    await wrapper.get('[data-test="restart"]').trigger('click');

    expect(wrapper.emitted('restart')).toHaveLength(1);
    expect(wrapper.emitted('restartFailed')).toBeUndefined();
    expect(wrapper.find('[role="menu"]').exists()).toBe(false);
  });

  it('moves focus into the menu when it opens', async () => {
    const wrapper = mountMenu({ canRestartFailed: true });

    await wrapper.get('[data-test="restart-options"]').trigger('click');
    await nextTick();

    expect(document.activeElement).toBe(wrapper.get('[role="menuitem"]').element);
  });

  it('opens with the down arrow on the toggle', async () => {
    const wrapper = mountMenu({ canRestartFailed: true });

    await wrapper.get('[data-test="restart-options"]').trigger('keydown', { key: 'ArrowDown' });
    await nextTick();

    expect(wrapper.find('[role="menu"]').exists()).toBe(true);
    expect(document.activeElement).toBe(wrapper.get('[role="menuitem"]').element);
  });

  it('closes on escape and gives focus back to the toggle', async () => {
    const wrapper = mountMenu({ canRestartFailed: true });
    const toggle = wrapper.get('[data-test="restart-options"]');

    await toggle.trigger('click');
    await nextTick();
    await wrapper.get('[role="menuitem"]').trigger('keydown', { key: 'Escape' });

    expect(wrapper.find('[role="menu"]').exists()).toBe(false);
    expect(toggle.attributes('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(toggle.element);
  });

  it('closes on a click outside', async () => {
    const wrapper = mountMenu({ canRestartFailed: true });

    await wrapper.get('[data-test="restart-options"]').trigger('click');
    expect(wrapper.find('[role="menu"]').exists()).toBe(true);

    await nextMacrotask();
    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await nextTick();

    expect(wrapper.find('[role="menu"]').exists()).toBe(false);
  });

  it('closes when focus leaves it for another control', async () => {
    const outside = document.createElement('button');
    document.body.append(outside);
    const wrapper = mountMenu({ canRestartFailed: true });

    await wrapper.get('[data-test="restart-options"]').trigger('click');
    await nextTick();
    await wrapper.get('[role="menuitem"]').trigger('focusout', { relatedTarget: outside });

    expect(wrapper.find('[role="menu"]').exists()).toBe(false);
    outside.remove();
  });

  it('disables the toggle while the whole pipeline restarts', () => {
    const wrapper = mountMenu({ canRestartFailed: true, isRestarting: true });

    expect(wrapper.get('[data-test="restart-options"]').attributes('disabled')).toBeDefined();
    expect(wrapper.get('[data-test="restart"]').attributes('disabled')).toBeUndefined();
  });

  it('disables the main button while the failed workflows restart', () => {
    const wrapper = mountMenu({ canRestartFailed: true, isRestartingFailed: true });

    expect(wrapper.get('[data-test="restart"]').attributes('disabled')).toBeDefined();
    expect(wrapper.get('[data-test="restart-options"]').attributes('disabled')).toBeUndefined();
  });
});
