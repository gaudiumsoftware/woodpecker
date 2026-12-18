import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { nextTick } from 'vue';

import { testI18n } from '../test-i18n';
import GKeyValueEditor from './GKeyValueEditor.vue';

// The same rules as the upstream KeyValueEditor.
function mountEditor(modelValue: Record<string, string> = {}) {
  const wrapper = mount(GKeyValueEditor, {
    props: { modelValue, keyPlaceholder: 'Name', valuePlaceholder: 'Value' },
    global: { plugins: [testI18n] },
  });
  const keys = () => wrapper.findAll<HTMLInputElement>('input[id*="-key-"]');
  const values = () => wrapper.findAll<HTMLInputElement>('input[id*="-value-"]');
  const lastValue = (event: string): unknown => wrapper.emitted(event)?.at(-1)?.[0];
  return { wrapper, keys, values, lastValue };
}

describe('gKeyValueEditor', () => {
  it('shows a row per entry plus an empty row for the next one', () => {
    const { keys, values } = mountEditor({ GOOS: 'linux', CGO: '0' });

    expect(keys().map((i) => i.element.value)).toEqual(['GOOS', 'CGO', '']);
    expect(values().map((i) => i.element.value)).toEqual(['linux', '0', '']);
    expect(keys()[0].attributes('aria-label')).toBe('Key');
    expect(values()[0].attributes('aria-label')).toBe('Value');
    expect(keys()[2].attributes('placeholder')).toBe('Name');
  });

  it('adds an entry when the empty row is filled, and opens a new empty row', async () => {
    const { keys, values, lastValue } = mountEditor({ GOOS: 'linux' });

    await keys()[1].setValue('ARCH');
    await values()[1].setValue('amd64');

    expect(lastValue('update:modelValue')).toEqual({ GOOS: 'linux', ARCH: 'amd64' });
    expect(lastValue('update:isValid')).toBe(true);
    expect(keys()).toHaveLength(3);
  });

  it('flags a repeated key, leaves it out and reports the editor invalid', async () => {
    const { keys, lastValue } = mountEditor({ GOOS: 'linux' });

    await keys()[1].setValue('GOOS');

    expect(lastValue('update:modelValue')).toEqual({});
    expect(lastValue('update:isValid')).toBe(false);
    expect(keys()[1].attributes('aria-invalid')).toBe('true');
    const error = keys()[1].element.closest('.g-kv__row')?.querySelector('.g-kv__error');
    expect(keys()[1].attributes('aria-describedby')).toBe(error?.id);
    expect(error?.textContent?.trim()).toBe('This key is already in the list.');
  });

  it('flags a key that was emptied and reports the editor invalid', async () => {
    const { wrapper, keys, lastValue } = mountEditor({ GOOS: 'linux', CGO: '0' });

    await keys()[0].setValue('');

    expect(lastValue('update:modelValue')).toEqual({ CGO: '0' });
    expect(lastValue('update:isValid')).toBe(false);
    expect(keys()[0].attributes('aria-invalid')).toBe('true');
    expect(wrapper.find('.g-kv__error').text()).toBe('The key cannot be empty.');
  });

  it('removes an entry with its button; the empty row has none', async () => {
    const { wrapper, keys, lastValue } = mountEditor({ GOOS: 'linux', CGO: '0' });
    const buttons = wrapper.findAll('button');

    expect(buttons).toHaveLength(2);
    expect(buttons[0].attributes('aria-label')).toBe('Delete');
    await buttons[0].trigger('click');
    await nextTick();

    expect(lastValue('update:modelValue')).toEqual({ CGO: '0' });
    expect(lastValue('update:isValid')).toBe(true);
    expect(keys().map((i) => i.element.value)).toEqual(['CGO', '']);
  });
});
