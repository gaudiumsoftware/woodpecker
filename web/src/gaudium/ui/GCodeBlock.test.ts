import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import GCodeBlock from './GCodeBlock.vue';
import { testI18n } from './test-i18n';

const view = { template: '<div />' };
const router = createRouter({
  history: createMemoryHistory(),
  routes: [{ path: '/repos/:repoId/pipeline/:pipelineId/config', name: 'repo-pipeline-config', component: view }],
});

const CODE = Array.from({ length: 20 }, (_, i) => `key${i + 1}: value`).join('\n');

function mountBlock(props: { code?: string; title?: string; anchorPrefix?: string; numbered?: boolean } = {}) {
  return mount(GCodeBlock, {
    props: { code: CODE, ...props },
    attachTo: document.body,
    global: { plugins: [router, testI18n] },
  });
}

const writeText = vi.fn<(text: string) => Promise<void>>();
const scrollIntoView = vi.fn();

enableAutoUnmount(afterEach);

beforeEach(async () => {
  vi.clearAllMocks();
  writeText.mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  Element.prototype.scrollIntoView = scrollIntoView;
  await router.push('/repos/7/pipeline/42/config');
});

describe('gCodeBlock', () => {
  it('numbers every line and shows the title', () => {
    const wrapper = mountBlock({ title: '.woodpecker/build.yaml' });

    expect(wrapper.find('.g-code__title').text()).toBe('.woodpecker/build.yaml');
    expect(wrapper.findAll('.g-code__number').map((n) => n.text())).toEqual(
      Array.from({ length: 20 }, (_, i) => `${i + 1}`),
    );
    expect(wrapper.findAll('.g-code__text')[11].text()).toBe('key12: value');
  });

  it('copies the whole text to the clipboard', async () => {
    const wrapper = mountBlock();

    await wrapper.find('[data-code="copy"]').trigger('click');
    await flushPromises();

    expect(writeText).toHaveBeenCalledWith(CODE);
    expect(wrapper.find('[data-code="copy"]').text()).toBe('Copied');
    expect(wrapper.find('[role="status"]').text()).toBe('Copied');
  });

  it('scrolls to and marks the line of a #L12 anchor', async () => {
    await router.push('/repos/7/pipeline/42/config#L12');
    const wrapper = mountBlock();
    await flushPromises();

    const marked = wrapper.findAll('.g-code__line--marked');
    expect(marked).toHaveLength(1);
    expect(marked[0].attributes('id')).toBe('L12');
    expect(marked[0].attributes('aria-current')).toBe('location');
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView.mock.contexts[0]).toBe(marked[0].element);
  });

  it('links each line number to its own anchor and follows a new one', async () => {
    const wrapper = mountBlock();
    const number = wrapper.findAll('.g-code__number')[4];
    expect(number.attributes('href')).toBe('/repos/7/pipeline/42/config#L5');

    await number.trigger('click');
    await flushPromises();

    expect(router.currentRoute.value.hash).toBe('#L5');
    expect(wrapper.find('.g-code__line--marked').attributes('id')).toBe('L5');
  });

  it('keeps the anchors of a block apart with its prefix', async () => {
    await router.push('/repos/7/pipeline/42/config#build.yaml-L3');
    const plain = mountBlock();
    const prefixed = mountBlock({ anchorPrefix: 'build.yaml-' });
    await flushPromises();

    expect(plain.find('.g-code__line--marked').exists()).toBe(false);
    expect(prefixed.find('.g-code__line--marked').attributes('id')).toBe('build.yaml-L3');
  });

  it('highlights YAML keys, comments and secret names', () => {
    const wrapper = mountBlock({ code: '# build\nsteps:\n  token:\n    from_secret: gh_token' });

    expect(wrapper.findAll('.g-code__comment').map((t) => t.text())).toEqual(['# build']);
    expect(wrapper.findAll('.g-code__key').map((t) => t.text())).toEqual(['steps', 'token', 'from_secret']);
    expect(wrapper.findAll('.g-code__secret').map((t) => t.text())).toEqual(['gh_token']);
  });

  it('shows a short snippet without line numbers nor anchors when not numbered', async () => {
    await router.push('/repos/7/pipeline/42/config#L1');
    const wrapper = mountBlock({ code: 'woodpecker-cli exec', numbered: false });
    await flushPromises();

    expect(wrapper.find('.g-code__number').exists()).toBe(false);
    expect(wrapper.find('#L1').exists()).toBe(false);
    expect(wrapper.find('.g-code__line--marked').exists()).toBe(false);
    expect(wrapper.find('.g-code__text').text()).toBe('woodpecker-cli exec');
  });
});
