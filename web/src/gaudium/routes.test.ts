import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Component } from 'vue';

import { useGaudiumPrefs } from './prefs';
import { pipelinePage, pipelineWrapper } from './routes';

// Each page is replaced by a stub that says which one it is.
const stub = vi.hoisted(() => async (text: string) => {
  const { defineComponent, h } = await import('vue');
  return { __esModule: true, default: defineComponent({ render: () => h('p', text) }) };
});
vi.mock('~/views/repo/pipeline/PipelineWrapper.vue', async () => stub('upstream wrapper'));
vi.mock('~/views/repo/pipeline/Pipeline.vue', async () => stub('upstream page'));
vi.mock('./views/PipelineWrapper.vue', async () => stub('gaudium wrapper'));
vi.mock('./views/PipelinePage.vue', async () => stub('gaudium page'));

async function rendered(component: Component) {
  const wrapper = mount(component);
  await vi.waitFor(async () => {
    await flushPromises();
    expect(wrapper.text()).not.toBe('');
  });
  return wrapper.text();
}

enableAutoUnmount(afterEach);

beforeEach(() => {
  useGaudiumPrefs().classicPipelinePage.value = false;
});

describe('pipeline routes', () => {
  it('render the Gaudium wrapper and page by default', async () => {
    expect(await rendered(pipelineWrapper)).toBe('gaudium wrapper');
    expect(await rendered(pipelinePage)).toBe('gaudium page');
  });

  it('render the upstream wrapper and page when the classic page is chosen', async () => {
    useGaudiumPrefs().classicPipelinePage.value = true;

    expect(await rendered(pipelineWrapper)).toBe('upstream wrapper');
    expect(await rendered(pipelinePage)).toBe('upstream page');
  });
});
