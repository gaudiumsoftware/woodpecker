import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import GCard from './GCard.vue';

describe('gCard', () => {
  it('shows the title, description, actions, body and footer', () => {
    const wrapper = mount(GCard, {
      props: { title: 'Secrets', description: 'Available to every pipeline' },
      slots: { actions: '<button>Add</button>', default: '<p>body</p>', footer: '<button>Save</button>' },
    });

    expect(wrapper.find('h2').text()).toBe('Secrets');
    expect(wrapper.find('section').attributes('aria-labelledby')).toBe(wrapper.find('h2').attributes('id'));
    expect(wrapper.find('.g-card__desc').text()).toBe('Available to every pipeline');
    expect(wrapper.find('.g-card__actions').text()).toBe('Add');
    expect(wrapper.find('.g-card__body').text()).toBe('body');
    expect(wrapper.find('footer').text()).toBe('Save');
  });

  it('has no header or footer when not given', () => {
    const wrapper = mount(GCard, { slots: { default: 'only body' } });

    expect(wrapper.find('header').exists()).toBe(false);
    expect(wrapper.find('footer').exists()).toBe(false);
    expect(wrapper.find('section').attributes('aria-labelledby')).toBeUndefined();
  });

  it('drops the body padding when flush', () => {
    const wrapper = mount(GCard, { props: { flush: true }, slots: { default: '<table />' } });

    expect(wrapper.find('.g-card__body').classes()).toContain('g-card__body--flush');
  });
});
