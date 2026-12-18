import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import GButton from './GButton.vue';

const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', component: { template: '<div />' } },
    { path: '/repos/:repoId/manual', name: 'repo-manual', component: { template: '<div />' } },
  ],
});

describe('gButton', () => {
  it.each(['primary', 'secondary', 'danger', 'ghost'] as const)('renders the %s variant', (variant) => {
    const wrapper = mount(GButton, { props: { variant, text: 'Save' } });

    expect(wrapper.classes()).toContain(`g-btn--${variant}`);
    expect(wrapper.text()).toBe('Save');
  });

  it('is a secondary button of type button by default', () => {
    const wrapper = mount(GButton, { slots: { default: 'Cancel' } });

    expect(wrapper.find('button').exists()).toBe(true);
    expect(wrapper.attributes('type')).toBe('button');
    expect(wrapper.classes()).toContain('g-btn--secondary');
    expect(wrapper.text()).toBe('Cancel');
  });

  it('emits click when pressed', async () => {
    const wrapper = mount(GButton, { props: { text: 'Save' } });

    await wrapper.trigger('click');

    expect(wrapper.emitted('click')).toHaveLength(1);
  });

  it('is disabled and does not emit click when disabled', async () => {
    const wrapper = mount(GButton, { props: { text: 'Save', disabled: true } });

    await wrapper.trigger('click');

    expect(wrapper.attributes('disabled')).toBeDefined();
    expect(wrapper.emitted('click')).toBeUndefined();
  });

  it('shows a spinner, is busy and cannot be pressed while loading', async () => {
    const wrapper = mount(GButton, { props: { text: 'Save', icon: 'plus', loading: true } });

    await wrapper.trigger('click');

    expect(wrapper.attributes('aria-busy')).toBe('true');
    expect(wrapper.attributes('disabled')).toBeDefined();
    expect(wrapper.emitted('click')).toBeUndefined();
    expect(wrapper.findAll('svg')).toHaveLength(1);
    expect(wrapper.text()).toBe('Save');
  });

  it('shows the start icon next to the text', () => {
    const wrapper = mount(GButton, { props: { text: 'Add', icon: 'plus' } });

    expect(wrapper.find('svg.g-btn__icon').exists()).toBe(true);
    expect(wrapper.attributes('aria-busy')).toBeUndefined();
  });

  it('is a link to a route when given `to`', async () => {
    await router.push('/');
    const wrapper = mount(GButton, {
      props: { text: 'Run pipeline', to: { name: 'repo-manual', params: { repoId: 7 } } },
      global: { plugins: [router] },
    });

    expect(wrapper.find('a').exists()).toBe(true);
    expect(wrapper.attributes('href')).toBe('/repos/7/manual');
    expect(wrapper.attributes('type')).toBeUndefined();
  });

  it('is a plain link when given `href`, marked disabled for assistive technology', () => {
    const wrapper = mount(GButton, {
      props: { text: 'Forge', href: 'https://forge.example/acme/app', disabled: true },
    });

    expect(wrapper.find('a').exists()).toBe(true);
    expect(wrapper.attributes('href')).toBe('https://forge.example/acme/app');
    expect(wrapper.attributes('aria-disabled')).toBe('true');
  });
});
