import { enableAutoUnmount, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { ref } from 'vue';

import { WebhookEvents } from '~/lib/api/types';
import type { Pipeline, Repo } from '~/lib/api/types';

import { testI18n } from '../../ui/test-i18n';
import PipelineChangedFilesView from './PipelineChangedFilesView.vue';

function mountView(pipeline: Partial<Pipeline>) {
  return mount(PipelineChangedFilesView, {
    global: {
      plugins: [testI18n],
      provide: {
        repo: ref({ id: 7, full_name: 'acme/app' } as Repo),
        pipeline: ref({ number: 42, commit: '0123456789abcdef', event: 'push', ...pipeline } as Pipeline),
      },
    },
  });
}

const FILES = ['.woodpecker/test.yaml', '.woodpecker/images.yaml', 'infra/ci/step.sh', 'e2e/login.e2e.ts', 'README.md'];

enableAutoUnmount(afterEach);

describe('pipelineChangedFilesView', () => {
  it('lists the changed files as a tree, each folder with its number of files', () => {
    const wrapper = mountView({ changed_files: FILES });

    expect(wrapper.find('.g-card__title').text()).toBe('5 changed files');
    const folders = wrapper.findAll('.g-ftree__dir');
    expect(folders.map((f) => f.find('.g-ftree__name').text())).toEqual(['.woodpecker', 'infra/ci', 'e2e']);
    expect(folders.map((f) => f.find('[data-tree="count"]').text())).toEqual(['2', '1', '1']);
    expect(folders[0].find('[data-tree="count"]').attributes('title')).toBe('2 files');
    expect(
      wrapper
        .find('[data-path=".woodpecker"]')
        .findAll('.g-ftree__file')
        .map((f) => f.text()),
    ).toEqual(['test.yaml', 'images.yaml']);
    expect(wrapper.findAll('.g-ftree__file').map((f) => f.text())).toContain('README.md');
  });

  it('opens every folder and toggles one by click', async () => {
    const wrapper = mountView({ changed_files: FILES });
    const folder = wrapper.find('[data-path=".woodpecker"] > .g-ftree__dir');
    expect(folder.attributes('aria-expanded')).toBe('true');

    await folder.trigger('click');

    expect(folder.attributes('aria-expanded')).toBe('false');
    expect(wrapper.find('[data-path=".woodpecker"]').findAll('.g-ftree__file')).toHaveLength(0);
  });

  it('shows the empty state for an empty list', () => {
    const wrapper = mountView({ changed_files: [] });

    expect(wrapper.find('.g-empty__title').text()).toBe('No changed files');
    expect(wrapper.find('.g-ftree').exists()).toBe(false);
  });

  it('shows the empty state for an event without changed files, such as cron or manual', () => {
    for (const event of [WebhookEvents.Cron, WebhookEvents.Manual]) {
      const wrapper = mountView({ event, changed_files: undefined });

      expect(wrapper.find('.g-empty__title').text()).toBe('No changed files');
      expect(wrapper.find('.g-empty').text()).toContain('Cron and manual pipelines never have one.');
    }
  });

  it('titles the tab as upstream', () => {
    mountView({ changed_files: FILES });

    expect(document.title).toBe('Changed files · Pipeline #42 · acme/app · Woodpecker');
  });
});
