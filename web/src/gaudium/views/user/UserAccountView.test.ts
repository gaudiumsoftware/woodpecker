import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';

import { testI18n } from '../../ui/test-i18n';
import UserAccountView from './UserAccountView.vue';

const setI18nLanguage = vi.fn<(lang: string) => Promise<void>>();
vi.mock('~/compositions/useI18n', () => ({ setI18nLanguage: async (lang: string) => setI18nLanguage(lang) }));

function mountAccount() {
  return mount(UserAccountView, { global: { plugins: [testI18n] }, attachTo: document.body });
}

enableAutoUnmount(afterEach);

beforeEach(() => {
  vi.clearAllMocks();
  setI18nLanguage.mockResolvedValue(undefined);
});

describe('userAccountView', () => {
  it('offers every upstream language by its own name', () => {
    const wrapper = mountAccount();
    const options = wrapper.findAll('[data-field="language"] option');

    expect(options.length).toBeGreaterThan(20);
    expect(options.find((o) => o.attributes('value') === 'pt')?.text()).toBe('português');
    expect(options.find((o) => o.attributes('value') === 'en')?.text()).toBe('English');
    expect(options.find((o) => o.attributes('value') === 'de')?.text()).toBe('Deutsch');
  });

  it('switches the interface language and keeps the choice in the browser', async () => {
    const wrapper = mountAccount();

    await wrapper.get('[data-field="language"]').setValue('pt');
    await flushPromises();

    expect(setI18nLanguage).toHaveBeenCalledWith('pt');
    expect(localStorage.getItem('woodpecker:locale')).toBe('pt');
    expect((wrapper.get('[data-field="language"]').element as HTMLSelectElement).value).toBe('pt');
  });

  it('offers Auto, Light and Dark and keeps the chosen theme in the browser', async () => {
    const wrapper = mountAccount();
    const radios = wrapper.findAll('[data-field="theme"] input[type="radio"]');

    expect(wrapper.findAll('[data-field="theme"] .g-radios__label').map((l) => l.text())).toEqual([
      'Auto',
      'Light',
      'Dark',
    ]);

    await radios[2].setValue(true);
    await nextTick();
    expect(localStorage.getItem('woodpecker:theme')).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');

    await radios[1].setValue(true);
    await nextTick();
    expect(localStorage.getItem('woodpecker:theme')).toBe('light');
  });

  it('collapses log groups by default and keeps the change in the user config', async () => {
    const wrapper = mountAccount();
    const collapse = wrapper.get('[data-field="collapse"] input[type="checkbox"]');

    expect((collapse.element as HTMLInputElement).checked).toBe(true);
    expect(wrapper.get('[data-field="collapse"]').text()).toContain('Collapse log groups by default');

    await collapse.setValue(false);
    await nextTick();

    const stored = JSON.parse(localStorage.getItem('woodpecker:user-config') ?? '{}') as Record<string, unknown>;
    expect(stored.collapseLogGroupsByDefault).toBe(false);
  });

  it('links to the translation platform and has no control for the classic pipeline page', () => {
    const wrapper = mountAccount();

    const weblate = wrapper.get('a[href="https://translate.woodpecker-ci.org/projects/woodpecker-ci/ui/"]');
    expect(weblate.text()).toBe('our Weblate');
    expect(weblate.attributes('target')).toBe('_blank');
    expect(wrapper.text().toLowerCase()).not.toContain('classic');
    expect(wrapper.findAll('input[type="checkbox"]')).toHaveLength(1);
  });
});
