import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import GBadge from './GBadge.vue';

describe('gBadge', () => {
  it.each(['ok', 'bad', 'warn', 'accent', 'muted'] as const)('renders the %s tone', (tone) => {
    const wrapper = mount(GBadge, { props: { tone, text: 'Failing' } });

    expect(wrapper.classes()).toContain(`g-badge--${tone}`);
    expect(wrapper.text()).toBe('Failing');
  });

  it('is muted by default and takes its content from the slot', () => {
    const wrapper = mount(GBadge, { slots: { default: 'private' } });

    expect(wrapper.classes()).toContain('g-badge--muted');
    expect(wrapper.text()).toBe('private');
    expect(wrapper.find('svg').exists()).toBe(false);
  });

  it('shows an icon before the text', () => {
    const wrapper = mount(GBadge, { props: { text: 'Success', tone: 'ok', icon: 'status-success' } });

    expect(wrapper.find('svg').exists()).toBe(true);
  });
});
