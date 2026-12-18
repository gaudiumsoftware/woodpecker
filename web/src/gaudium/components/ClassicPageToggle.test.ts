import { enableAutoUnmount, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import type { Component } from 'vue';
import { createI18n } from 'vue-i18n';

import gaudiumEn from '../locales/en.json';

const KEY = 'gaudium:prefs';
const i18n = createI18n({ legacy: false, locale: 'en', messages: { en: gaudiumEn } });

// The preferences are read from localStorage when their module loads, so each test loads it again.
async function mountToggle() {
  vi.resetModules();
  // The lint reads `import('x.vue')` from a .ts file as `any`.
  const loaded: unknown = await import('./ClassicPageToggle.vue');
  return mount((loaded as { default: Component }).default, { global: { plugins: [i18n] } });
}

enableAutoUnmount(afterEach);

beforeEach(() => {
  localStorage.clear();
});

describe('classicPageToggle', () => {
  it('starts unchecked, with a label that says what it does', async () => {
    const wrapper = await mountToggle();

    expect(wrapper.get<HTMLInputElement>('input[type="checkbox"]').element.checked).toBe(false);
    expect(wrapper.text()).toContain('Classic pipeline page');
    expect(wrapper.text()).toContain('Pipeline page');
    expect(wrapper.text()).toContain('Shows the original Woodpecker page');
  });

  it('saves the classic page in gaudium:prefs when checked', async () => {
    const wrapper = await mountToggle();

    await wrapper.get('input[type="checkbox"]').trigger('click');
    await nextTick();

    expect(JSON.parse(localStorage.getItem(KEY) ?? '{}')).toMatchObject({ classicPipelinePage: true });
    expect(wrapper.get<HTMLInputElement>('input[type="checkbox"]').element.checked).toBe(true);
  });

  it('shows a saved choice checked and clears it when unchecked', async () => {
    localStorage.setItem(KEY, JSON.stringify({ classicPipelinePage: true, pipelineView: 'list' }));
    const wrapper = await mountToggle();
    expect(wrapper.get<HTMLInputElement>('input[type="checkbox"]').element.checked).toBe(true);

    await wrapper.get('input[type="checkbox"]').trigger('click');
    await nextTick();

    expect(JSON.parse(localStorage.getItem(KEY) ?? '{}')).toEqual({ classicPipelinePage: false, pipelineView: 'list' });
  });
});
