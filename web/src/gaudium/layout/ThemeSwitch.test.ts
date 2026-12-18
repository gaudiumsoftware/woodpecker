import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';

import { testI18n } from '../ui/test-i18n';
import ThemeSwitch from './ThemeSwitch.vue';

enableAutoUnmount(afterEach);

async function mountSwitch() {
  const wrapper = mount(ThemeSwitch, { global: { plugins: [testI18n] }, attachTo: document.body });
  await wrapper.get('button[aria-haspopup="menu"]').trigger('click');
  return wrapper;
}

type Wrapper = Awaited<ReturnType<typeof mountSwitch>>;
const option = (wrapper: Wrapper, label: string) =>
  wrapper.findAll('[role="menuitemradio"]').find((item) => item.text() === label)!;

async function choose(label: string) {
  const wrapper = await mountSwitch();
  await option(wrapper, label).trigger('click');
  await flushPromises();
  return wrapper;
}

describe('themeSwitch', () => {
  it('offers light, dark and the system theme', async () => {
    const wrapper = await mountSwitch();
    expect(wrapper.get('button[aria-haspopup="menu"]').attributes('aria-label')).toBe('Theme');
    expect(wrapper.findAll('[role="menuitemradio"]').map((item) => item.text())).toEqual(['Light', 'Dark', 'System']);
  });

  it('dark: applies the class and remembers the choice', async () => {
    const wrapper = await choose('Dark');

    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem('woodpecker:theme')).toBe('dark');
    expect(wrapper.find('[role="menu"]').exists()).toBe(false);
  });

  it('light: applies the class and remembers the choice', async () => {
    await choose('Light');

    expect(document.documentElement.classList.contains('light')).toBe(true);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(localStorage.getItem('woodpecker:theme')).toBe('light');
  });

  it('system: remembers that the system decides', async () => {
    await choose('System');
    expect(localStorage.getItem('woodpecker:theme')).toBe('auto');
  });

  it('marks the remembered choice when opened again', async () => {
    (await choose('Dark')).unmount();

    const wrapper = await mountSwitch();
    expect(option(wrapper, 'Dark').attributes('aria-checked')).toBe('true');
    expect(option(wrapper, 'Light').attributes('aria-checked')).toBe('false');
  });
});
