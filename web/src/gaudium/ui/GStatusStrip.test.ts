import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import GStatusStrip from './GStatusStrip.vue';
import type { StripItem } from './tone';

const items: StripItem[] = [
  { status: 'success', title: '#1 success' },
  { status: 'failure', title: '#2 failure' },
  { status: 'running', title: '#3 running' },
  { status: 'pending', title: '#4 pending' },
  { status: 'killed', title: '#5 killed' },
];

describe('gStatusStrip', () => {
  it('draws one item per status, in order, with its title', () => {
    const wrapper = mount(GStatusStrip, { props: { items, label: 'Last 5 pipelines' } });
    const drawn = wrapper.findAll('[role="listitem"]');

    expect(wrapper.attributes('aria-label')).toBe('Last 5 pipelines');
    expect(drawn.map((i) => i.attributes('title'))).toEqual(items.map((i) => i.title));
    expect(drawn.map((i) => i.attributes('aria-label'))).toEqual(items.map((i) => i.title));
    expect(drawn.map((i) => i.classes().find((c) => c.startsWith('g-strip__item--')))).toEqual([
      'g-strip__item--ok',
      'g-strip__item--bad',
      'g-strip__item--run',
      'g-strip__item--warn',
      'g-strip__item--idle',
    ]);
  });

  it('fills the start with empty slots when there are fewer items than the length', () => {
    const wrapper = mount(GStatusStrip, { props: { items: items.slice(0, 3), length: 10, label: 'Last 10' } });
    const all = wrapper.findAll('i');

    expect(all).toHaveLength(10);
    expect(all.slice(0, 7).every((i) => i.classes('g-strip__item--empty'))).toBe(true);
    expect(all.slice(0, 7).every((i) => i.attributes('aria-hidden') === 'true')).toBe(true);
    expect(all.slice(7).map((i) => i.attributes('title'))).toEqual(['#1 success', '#2 failure', '#3 running']);
  });

  it('draws only empty slots when there is no item', () => {
    const wrapper = mount(GStatusStrip, { props: { items: [], length: 4, label: 'Last 4' } });

    expect(wrapper.findAll('i.g-strip__item--empty')).toHaveLength(4);
    expect(wrapper.findAll('[role="listitem"]')).toHaveLength(0);
  });

  it('draws squares when asked', () => {
    const wrapper = mount(GStatusStrip, { props: { items, label: 'Workflows', shape: 'square' } });

    expect(wrapper.classes()).toContain('g-strip--square');
  });
});
