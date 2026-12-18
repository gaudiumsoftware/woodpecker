import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import GNote from './GNote.vue';

describe('gNote', () => {
  it('shows a warning or an information with its text', () => {
    const warn = mount(GNote, { props: { text: 'Visible to everyone' } });
    const info = mount(GNote, { props: { tone: 'info' }, slots: { default: 'From the server' } });

    expect(warn.classes()).toContain('g-note--warn');
    expect(warn.attributes('role')).toBe('note');
    expect(warn.text()).toBe('Visible to everyone');
    expect(info.classes()).toContain('g-note--info');
    expect(info.text()).toBe('From the server');
  });
});
