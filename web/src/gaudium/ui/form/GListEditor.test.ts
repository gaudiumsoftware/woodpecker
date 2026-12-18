import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { defineComponent, h, nextTick, ref } from 'vue';

import { testI18n } from '../test-i18n';
import GListEditor from './GListEditor.vue';

// The same rules as the upstream ListEditor (web/src/components/form/ListEditor.test.ts).
async function mountEditor(initial: string[] = []) {
  const items = ref(initial);
  const editor = ref<{ commitPendingItem: () => void }>();
  const wrapper = mount(
    defineComponent({
      setup: () => () =>
        h(GListEditor, {
          ref: editor,
          label: 'Image',
          placeholder: 'alpine:3',
          modelValue: items.value,
          'onUpdate:modelValue': (value: string[]) => (items.value = value),
        }),
    }),
    { global: { plugins: [testI18n] } },
  );
  await nextTick();

  const inputs = () => wrapper.findAll('input');
  const newInput = () => inputs().at(-1)!;
  async function add(value: string, how: 'button' | 'enter' = 'button') {
    await newInput().setValue(value);
    if (how === 'enter') await newInput().trigger('keydown', { key: 'Enter' });
    else await wrapper.findAll('button').at(-1)!.trigger('click');
    await nextTick();
  }
  return { wrapper, items, inputs, newInput, add, editor };
}

describe('gListEditor', () => {
  it('shows the items read-only, plus an input for a new one with the placeholder', async () => {
    const { inputs, newInput } = await mountEditor(['alpine', 'golang']);

    expect(inputs().map((i) => i.element.value)).toEqual(['alpine', 'golang', '']);
    expect(inputs()[0].attributes('readonly')).toBeDefined();
    expect(newInput().attributes('readonly')).toBeUndefined();
    expect(newInput().attributes('placeholder')).toBe('alpine:3');
    expect(newInput().attributes('aria-label')).toBe('Image');
  });

  it('adds an item with the button or with Enter, trimmed, and clears the input', async () => {
    const { items, add, newInput } = await mountEditor(['alpine']);

    await add('  golang  ');
    expect(items.value).toEqual(['alpine', 'golang']);
    expect(newInput().element.value).toBe('');

    await add('node', 'enter');
    expect(items.value).toEqual(['alpine', 'golang', 'node']);
  });

  it('ignores a blank entry', async () => {
    const { wrapper, add } = await mountEditor(['alpine']);

    await add('   ');

    expect(wrapper.findComponent(GListEditor).emitted('update:modelValue')).toBeUndefined();
  });

  it('ignores a duplicate and keeps it in the input', async () => {
    const { items, add, newInput } = await mountEditor(['alpine']);

    await add(' alpine ');

    expect(items.value).toEqual(['alpine']);
    expect(newInput().element.value).toBe(' alpine ');
  });

  it('removes only the item whose button is pressed, which names it', async () => {
    const { wrapper, items } = await mountEditor(['alpine', 'golang', 'node']);
    const remove = wrapper.findAll('button')[1];

    expect(remove.attributes('aria-label')).toBe('Delete: golang');
    await remove.trigger('click');

    expect(items.value).toEqual(['alpine', 'node']);
  });

  it('uses type=button so it never submits the form around it', async () => {
    const { wrapper } = await mountEditor(['alpine']);

    expect(wrapper.findAll('button').every((b) => b.attributes('type') === 'button')).toBe(true);
    expect(wrapper.findAll('button').at(-1)?.attributes('aria-label')).toBe('Add');
  });

  it('commits the text the user did not confirm when the form asks', async () => {
    const { items, newInput, editor } = await mountEditor([]);

    await newInput().setValue('golang');
    editor.value?.commitPendingItem();
    await nextTick();

    expect(items.value).toEqual(['golang']);
  });
});
