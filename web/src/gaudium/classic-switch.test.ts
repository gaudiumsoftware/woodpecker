import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, nextTick } from 'vue';

import { classicSwitch } from './classic-switch';
import { useGaudiumPrefs } from './prefs';

function page(name: string) {
  return defineComponent({
    name,
    props: { pipelineId: { type: String, default: '' } },
    setup(props, { slots }) {
      return () => h('div', { 'data-page': name }, [`${name} ${props.pipelineId}`, slots.default?.()]);
    },
  });
}
const Classic = page('classic');
const Modern = page('modern');

const prefs = useGaudiumPrefs();

beforeEach(() => {
  prefs.classicPipelinePage.value = false;
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

async function mountSwitch(modern: () => Promise<unknown> = async () => Modern) {
  const Switch = classicSwitch(async () => Classic, modern as () => Promise<typeof Modern>);
  const wrapper = mount(Switch, { attrs: { pipelineId: '42' }, slots: { default: () => 'tab content' } });
  await flushPromises();
  return wrapper;
}

describe('classicSwitch', () => {
  it('renders the Gaudium page while the classic page preference is off', async () => {
    const wrapper = await mountSwitch();

    expect(wrapper.find('[data-page]').attributes('data-page')).toBe('modern');
  });

  it('renders the upstream page when the preference is on', async () => {
    prefs.classicPipelinePage.value = true;
    const wrapper = await mountSwitch();

    expect(wrapper.find('[data-page]').attributes('data-page')).toBe('classic');
  });

  it('swaps the page in place when the preference changes', async () => {
    const wrapper = await mountSwitch();

    prefs.classicPipelinePage.value = true;
    await nextTick();
    await flushPromises();
    expect(wrapper.find('[data-page]').attributes('data-page')).toBe('classic');

    prefs.classicPipelinePage.value = false;
    await nextTick();
    expect(wrapper.find('[data-page]').attributes('data-page')).toBe('modern');
  });

  it('hands the route props and the slots to the chosen page', async () => {
    const wrapper = await mountSwitch();

    expect(wrapper.text()).toBe('modern 42tab content');
  });

  it('retries the Gaudium page once and then falls back to the upstream one', async () => {
    const loader = vi.fn(async () => {
      throw new Error('chunk failed');
    });
    const wrapper = await mountSwitch(loader);
    await flushPromises();

    expect(loader).toHaveBeenCalledTimes(2);
    expect(wrapper.find('[data-page]').attributes('data-page')).toBe('classic');
    expect(wrapper.text()).toBe('classic 42tab content');
  });

  it('keeps the Gaudium page when the second try loads', async () => {
    const loader = vi.fn().mockRejectedValueOnce(new Error('chunk failed')).mockResolvedValueOnce(Modern);
    const wrapper = await mountSwitch(loader);
    await flushPromises();

    expect(loader).toHaveBeenCalledTimes(2);
    expect(wrapper.find('[data-page]').attributes('data-page')).toBe('modern');
  });
});
