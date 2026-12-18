import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { encode } from 'js-base64';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ref } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import type { Pipeline, PipelineConfig, Repo } from '~/lib/api/types';

import { testI18n } from '../../ui/test-i18n';
import PipelineConfigView from './PipelineConfigView.vue';

const view = { template: '<div />' };
const router = createRouter({
  history: createMemoryHistory(),
  routes: [{ path: '/repos/:repoId/pipeline/:pipelineId/config', name: 'repo-pipeline-config', component: view }],
});

const BUILD = 'steps:\n  build:\n    image: golang\n';
const TEST = 'steps:\n  test:\n    image: node\n';

function mountView(configs: PipelineConfig[] | undefined) {
  return mount(PipelineConfigView, {
    global: {
      plugins: [router, testI18n],
      provide: {
        repo: ref({ id: 7, full_name: 'acme/app' } as Repo),
        pipeline: ref({ number: 42, commit: '0123456789abcdef' } as Pipeline),
        'pipeline-configs': ref(configs),
      },
    },
  });
}

enableAutoUnmount(afterEach);

beforeEach(async () => {
  Element.prototype.scrollIntoView = () => {};
  await router.push('/repos/7/pipeline/42/config');
});

describe('pipelineConfigView', () => {
  it('shows one block per configuration file, named, with its decoded content', () => {
    const wrapper = mountView([
      { hash: 'a', name: '.woodpecker/build.yaml', data: encode(BUILD) },
      { hash: 'b', name: '.woodpecker/test.yaml', data: encode(TEST) },
    ]);

    const blocks = wrapper.findAll('.g-code');
    expect(blocks.map((b) => b.find('.g-code__title').text())).toEqual([
      '.woodpecker/build.yaml',
      '.woodpecker/test.yaml',
    ]);
    expect(blocks[0].findAll('.g-code__text').map((l) => l.text())).toEqual(['steps:', 'build:', 'image: golang']);
    expect(blocks[1].findAll('.g-code__text')[1].text()).toBe('test:');
    expect(blocks[1].find('[data-code="copy"]').exists()).toBe(true);
    expect(wrapper.find('.g-pconfig__note').text()).toContain('0123456789');
  });

  it('marks the line of the file the anchor names', async () => {
    await router.push('/repos/7/pipeline/42/config#.woodpecker/test.yaml:L3');
    const wrapper = mountView([
      { hash: 'a', name: '.woodpecker/build.yaml', data: encode(BUILD) },
      { hash: 'b', name: '.woodpecker/test.yaml', data: encode(TEST) },
    ]);
    await flushPromises();

    const marked = wrapper.findAll('.g-code__line--marked');
    expect(marked).toHaveLength(1);
    expect(marked[0].text()).toContain('image: node');
  });

  it('shows the empty state for a pipeline without configuration', () => {
    const wrapper = mountView([]);

    expect(wrapper.find('.g-empty__title').text()).toBe('No configuration files');
    expect(wrapper.find('.g-code').exists()).toBe(false);
  });

  it('shows nothing while the files load', () => {
    const wrapper = mountView(undefined);

    expect(wrapper.find('.g-empty').exists()).toBe(false);
    expect(wrapper.find('.g-code').exists()).toBe(false);
  });

  it('titles the tab as upstream', () => {
    mountView([]);

    expect(document.title).toBe('Config · Pipeline #42 · acme/app · Woodpecker');
  });
});
