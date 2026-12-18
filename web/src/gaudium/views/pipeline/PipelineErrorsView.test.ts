import { enableAutoUnmount, mount, RouterLinkStub } from '@vue/test-utils';
import { encode } from 'js-base64';
import { afterEach, describe, expect, it } from 'vitest';
import { ref } from 'vue';

import type { Pipeline, PipelineConfig, PipelineError, PipelineWorkflow, Repo } from '~/lib/api/types';

import { testI18n } from '../../ui/test-i18n';
import PipelineErrorsView from './PipelineErrorsView.vue';

const CONFIG = 'steps:\n  e2e-1:\n    image: node\n    depends_on: [sim-4]\n';

function mountView(pipeline: Partial<Pipeline>, configs: PipelineConfig[] = []) {
  return mount(PipelineErrorsView, {
    global: {
      plugins: [testI18n],
      provide: {
        repo: ref({ id: 7, full_name: 'acme/app' } as Repo),
        pipeline: ref({ number: 42, ...pipeline } as Pipeline),
        'pipeline-configs': ref(configs),
      },
      stubs: { RouterLink: RouterLinkStub },
    },
  });
}

const compiler: PipelineError = {
  type: 'compiler',
  message: 'Step `sim-4` does not exist.',
  is_warning: false,
  data: { file: '.woodpecker/test.yaml', field: 'steps.e2e-1.depends_on' },
};
const deprecation: PipelineError = {
  type: 'deprecation',
  message: 'Use `steps` instead.',
  is_warning: true,
  data: {
    file: '.woodpecker/old.yaml',
    field: 'pipeline',
    docs: 'https://woodpecker-ci.org/docs/usage/workflow-syntax',
  },
};
const generic: PipelineError = { type: 'generic', message: 'Something broke.', is_warning: false };

enableAutoUnmount(afterEach);

describe('pipelineErrorsView', () => {
  it('lists each parse error and warning with its type, location and message, told apart', () => {
    const wrapper = mountView({ errors: [compiler, deprecation] });
    const rows = wrapper.findAll('[data-error="parse"]');

    expect(rows.map((r) => r.attributes('data-kind'))).toEqual(['error', 'warning']);
    expect(rows.map((r) => r.find('.g-badge').text())).toEqual(['Error', 'Warning']);
    expect(rows[0].find('.g-badge').classes()).toContain('g-badge--bad');
    expect(rows[1].find('.g-badge').classes()).toContain('g-badge--warn');
    expect(rows.map((r) => r.find('[data-field="type"]').text())).toEqual(['compiler', 'deprecation']);
    expect(
      rows[0]
        .find('[data-field="location"]')
        .findAll('.g-perrors__mono')
        .map((p) => p.text()),
    ).toEqual(['.woodpecker/test.yaml', 'steps.e2e-1.depends_on']);
    expect(rows[0].find('.g-perrors__message').text()).toBe('Step sim-4 does not exist.');
    expect(wrapper.find('.g-card__title').text()).toBe('Parse errors');
  });

  it('links an entry with a location to its line of the Config tab', () => {
    const wrapper = mountView({ errors: [compiler, deprecation] }, [
      { hash: 'a', name: '.woodpecker/test.yaml', data: encode(CONFIG) },
    ]);
    const links = wrapper.findAll('[data-field="open-config"]');

    expect(links).toHaveLength(2);
    expect(links[0].getComponent(RouterLinkStub).props('to')).toEqual({
      name: 'repo-pipeline-config',
      hash: '#.woodpecker/test.yaml:L4',
    });
    // The file is not among the configs of the pipeline: its first line.
    expect(links[1].getComponent(RouterLinkStub).props('to')).toEqual({
      name: 'repo-pipeline-config',
      hash: '#.woodpecker/old.yaml:L1',
    });
  });

  it('gives no link to an error without a location', () => {
    const wrapper = mountView({ errors: [generic, { ...compiler, data: { field: 'steps' } }] });

    expect(wrapper.findAll('[data-field="open-config"]')).toHaveLength(0);
    expect(wrapper.findAll('[data-error="parse"]')[0].find('[data-field="location"]').exists()).toBe(false);
  });

  it('links the docs of a deprecation as upstream', () => {
    const wrapper = mountView({ errors: [deprecation] });

    expect(wrapper.find('[data-error="parse"] a[target="_blank"]').attributes('href')).toBe(
      'https://woodpecker-ci.org/docs/usage/workflow-syntax',
    );
  });

  it('puts the runtime errors of the workflows first', () => {
    const workflows = [
      { id: 1, name: 'build', error: 'no agent matched the labels' },
      { id: 2, name: 'test', error: '' },
    ] as PipelineWorkflow[];
    const wrapper = mountView({ workflows, errors: [deprecation] });

    expect(wrapper.findAll('.g-card__title').map((t) => t.text())).toEqual(['Runtime errors', 'Parse errors']);
    const runtime = wrapper.findAll('[data-error="runtime"]');
    expect(runtime).toHaveLength(1);
    expect(runtime[0].find('code').text()).toBe('build');
    expect(runtime[0].find('pre').text()).toBe('no agent matched the labels');
    expect(document.title).toBe('Errors · Pipeline #42 · acme/app · Woodpecker');
  });

  it('titles the tab Warnings when there are only warnings, and shows an empty state without any', () => {
    mountView({ errors: [deprecation] });
    expect(document.title).toBe('Warnings · Pipeline #42 · acme/app · Woodpecker');

    const wrapper = mountView({ errors: [] });
    expect(wrapper.find('.g-empty__title').text()).toBe('No errors or warnings');
  });
});
