import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import type { Pipeline, Repo, RepoPermissions } from '~/lib/api/types';

import { testI18n } from '../../ui/test-i18n';
import PipelineDebugView from './PipelineDebugView.vue';

const getPipelineMetadata = vi.fn<(repoId: number, number: number) => Promise<unknown>>();
vi.mock('~/compositions/useApiClient', () => ({ default: () => ({ getPipelineMetadata }) }));

const notify = vi.fn();
vi.mock('~/compositions/useNotifications', () => ({ default: () => ({ notify }) }));

const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    {
      path: '/repos/:repoId/pipeline/:pipelineId/debug',
      name: 'repo-pipeline-debug',
      component: { template: '<div />' },
    },
  ],
});

function mountView(options: { push?: boolean; version?: string } = {}) {
  return mount(PipelineDebugView, {
    global: {
      plugins: [router, testI18n],
      provide: {
        repo: ref({ id: 7, full_name: 'acme/app' } as Repo),
        pipeline: ref({ number: 42, version: options.version ?? '3.0.0' } as Pipeline),
        'repo-permissions': ref({ pull: true, push: options.push ?? true, admin: false } as RepoPermissions),
      },
    },
  });
}

const createObjectURL = vi.fn(() => 'blob:metadata');
const revokeObjectURL = vi.fn();
const clicked: string[] = [];

enableAutoUnmount(afterEach);

beforeEach(async () => {
  vi.clearAllMocks();
  clicked.length = 0;
  window.URL.createObjectURL = createObjectURL;
  window.URL.revokeObjectURL = revokeObjectURL;
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    clicked.push(this.download);
  });
  await router.push('/repos/7/pipeline/42/debug');
});

describe('pipelineDebugView', () => {
  it('shows the CLI command to run the pipeline locally and the Woodpecker version', () => {
    const wrapper = mountView();

    expect(wrapper.find('[data-debug="command"] .g-code__text').text()).toBe(
      '# woodpecker-cli exec --metadata-file acme-app-pipeline-42-metadata.json',
    );
    expect(wrapper.find('[data-debug="version"]').text()).toBe('3.0.0');
    expect(wrapper.findAll('.g-card__title').map((t) => t.text())).toEqual([
      'Re-run pipeline locally',
      'Woodpecker version',
    ]);
  });

  it('hides the version when the pipeline has none', () => {
    expect(mountView({ version: '' }).find('[data-debug="version"]').exists()).toBe(false);
  });

  it('downloads the metadata with the same API call and file name as upstream', async () => {
    getPipelineMetadata.mockResolvedValue({ repo: { name: 'app' } });
    const wrapper = mountView();

    await wrapper.find('[data-debug="download"]').trigger('click');
    await flushPromises();

    expect(getPipelineMetadata).toHaveBeenCalledWith(7, 42);
    expect(clicked).toEqual(['acme-app-pipeline-42-metadata.json']);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:metadata');
    expect(notify).toHaveBeenCalledWith({ type: 'success', title: 'Metadata downloaded successfully' });
  });

  it('tells when the download fails', async () => {
    getPipelineMetadata.mockRejectedValue(new Error('500'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const wrapper = mountView();

    await wrapper.find('[data-debug="download"]').trigger('click');
    await flushPromises();

    expect(clicked).toEqual([]);
    expect(notify).toHaveBeenCalledWith({ type: 'error', title: 'Error downloading metadata' });
  });

  it('offers no action nor information without push permission', () => {
    const wrapper = mountView({ push: false });

    expect(wrapper.find('[data-debug="download"]').exists()).toBe(false);
    expect(wrapper.find('[data-debug="command"]').exists()).toBe(false);
    expect(wrapper.find('[data-debug="version"]').exists()).toBe(false);
    expect(wrapper.find('[data-debug="no-permission"]').text()).toBe(
      'You are not allowed to access the debug information',
    );
  });

  it('titles the tab as upstream', () => {
    mountView();

    expect(document.title).toBe('Debug · Pipeline #42 · acme/app · Woodpecker');
  });
});
