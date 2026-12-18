import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import GIconButton from './GIconButton.vue';

describe('gIconButton', () => {
  it('names the button with its label, for screen readers and on hover', () => {
    const wrapper = mount(GIconButton, { props: { icon: 'trash', label: 'Delete secret' } });

    expect(wrapper.attributes('aria-label')).toBe('Delete secret');
    expect(wrapper.attributes('title')).toBe('Delete secret');
    expect(wrapper.attributes('type')).toBe('button');
    expect(wrapper.find('svg').exists()).toBe(true);
  });

  it('emits click when pressed', async () => {
    const wrapper = mount(GIconButton, { props: { icon: 'plus', label: 'Add' } });

    await wrapper.trigger('click');

    expect(wrapper.emitted('click')).toHaveLength(1);
  });

  it('does not emit click when disabled', async () => {
    const wrapper = mount(GIconButton, { props: { icon: 'plus', label: 'Add', disabled: true } });

    await wrapper.trigger('click');

    expect(wrapper.attributes('disabled')).toBeDefined();
    expect(wrapper.emitted('click')).toBeUndefined();
  });

  it('has the danger and bordered variants', () => {
    const wrapper = mount(GIconButton, { props: { icon: 'trash', label: 'Delete', danger: true, bordered: true } });

    expect(wrapper.classes()).toEqual(expect.arrayContaining(['g-ibtn--danger', 'g-ibtn--bordered']));
  });

  it('is a link to the route when given one', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/repos/:repoId', name: 'repo', component: { template: '<div />' } }],
    });
    const wrapper = mount(GIconButton, {
      props: { icon: 'chevron-right', label: 'View repository', to: { name: 'repo', params: { repoId: 7 } } },
      global: { plugins: [router] },
    });
    await router.isReady();

    expect(wrapper.html().startsWith('<a')).toBe(true);
    expect(wrapper.attributes('href')).toBe('/repos/7');
    expect(wrapper.attributes('aria-label')).toBe('View repository');
  });
});
