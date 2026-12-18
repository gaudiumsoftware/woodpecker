import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import GEmptyState from './GEmptyState.vue';

describe('gEmptyState', () => {
  it('shows the icon, the text and the action', () => {
    const wrapper = mount(GEmptyState, {
      props: { icon: 'secret', title: 'No secrets yet', description: 'Add one to use it in a pipeline.' },
      slots: { action: '<button>Add secret</button>' },
    });

    expect(wrapper.find('.g-empty__icon svg').exists()).toBe(true);
    expect(wrapper.find('.g-empty__icon').attributes('aria-hidden')).toBe('true');
    expect(wrapper.find('h3').text()).toBe('No secrets yet');
    expect(wrapper.find('p').text()).toBe('Add one to use it in a pipeline.');
    expect(wrapper.find('.g-empty__action button').text()).toBe('Add secret');
  });

  it('shows only the title when nothing else is given', () => {
    const wrapper = mount(GEmptyState, { props: { title: 'Nothing here' } });

    expect(wrapper.text()).toBe('Nothing here');
    expect(wrapper.find('.g-empty__icon').exists()).toBe(false);
    expect(wrapper.find('.g-empty__action').exists()).toBe(false);
  });
});
