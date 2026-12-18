import { enableAutoUnmount, flushPromises, mount, RouterLinkStub } from '@vue/test-utils';
import { encode } from 'js-base64';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick, reactive, ref } from 'vue';
import { createI18n } from 'vue-i18n';

import upstreamEn from '~/assets/locales/en.json';
import PipelineLog from '~/components/repo/pipeline/PipelineLog.vue';
import type { PipelineLog as ApiLog, Pipeline, Repo, RepoPermissions } from '~/lib/api/types';

import { buildPipeline } from '../lib/fixtures';
import type { HistoryStats, StepHistory } from '../lib/model';
import { indexStepBlocks } from '../lib/yaml-block';
import gaudiumEn from '../locales/en.json';
import StepDrawer from './StepDrawer.vue';

const route = reactive({ params: {}, query: {}, hash: '' });
const getLogs = vi.fn<() => Promise<ApiLog[]>>();
const streamLogs = vi.fn(() => ({ close: vi.fn() }));

vi.mock('vue-router', () => ({ useRoute: () => route }));
vi.mock('~/compositions/useApiClient', () => ({ default: () => ({ getLogs, streamLogs }) }));

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en: { ...upstreamEn, ...gaudiumEn } } });

// Workflow pid 1; `clone` is pid 2, `unit` pid 3 and `deploy` pid 4.
function pipelineWith(unit: { state: Pipeline['status']; started?: number; finished?: number; exit_code?: number }) {
  return buildPipeline({ started: 1000, finished: 1200, status: 'failure' }, [
    {
      name: 'test',
      environ: { GO: '1.22' },
      steps: [
        { name: 'clone', state: 'success', started: 1005, finished: 1010 },
        { name: 'unit', ...unit },
        { name: 'deploy', state: 'pending', started: undefined, finished: undefined },
      ],
    },
  ]);
}
const failed = () => pipelineWith({ state: 'failure', started: 1010, finished: 1098, exit_code: 2 });

const YAML = `x-go: &go
  image: golang:1.22
steps:
  unit:
    <<: *go
    commands: go test ./...
`;
const yamlIndex = indexStepBlocks([{ hash: 'h', name: '.woodpecker/test.yaml', data: encode(YAML) }]);

function history(states: StepHistory['states'], failures: number): HistoryStats {
  return new Map([['test[GO=1.22]/unit', { durations: [80], median: 80, states, failures, runs: states.length }]]);
}

function mountDrawer(props: { pipeline: Pipeline; stepId: number; stats?: HistoryStats; yaml?: typeof yamlIndex }) {
  return mount(StepDrawer, {
    props,
    attachTo: document.body,
    global: {
      plugins: [i18n],
      provide: {
        repo: ref({ id: 7, owner: 'acme', name: 'app', full_name: 'acme/app' } as Repo),
        'repo-permissions': ref({ pull: true, push: true, admin: false } as RepoPermissions),
      },
      stubs: { RouterLink: RouterLinkStub, PipelineWorkflowAgent: true },
    },
  });
}

type Wrapper = ReturnType<typeof mountDrawer>;
const logLines = (count: number): ApiLog[] =>
  Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    step_id: 3,
    time: i,
    line: i,
    data: encode(`line ${i + 1}`),
    type: 0,
  }));
const scrolledTo = vi.fn<(this: Element) => void>();
// Lets the upstream log fetch its lines and flush them (it waits 500 ms).
async function loadLog() {
  await flushPromises();
  await vi.advanceTimersByTimeAsync(600);
  await flushPromises();
}
const fact = (wrapper: Wrapper, name: string) => wrapper.find(`[data-fact="${name}"] dd`);

enableAutoUnmount(afterEach);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(1030 * 1000);
  getLogs.mockReset().mockResolvedValue([]);
  streamLogs.mockClear();
  route.hash = '';
  scrolledTo.mockReset();
  Element.prototype.scrollIntoView = scrolledTo;
});

afterEach(() => {
  vi.useRealTimers();
});

describe('stepDrawer', () => {
  it('heads the drawer with the step name, status, exit code, start offset and duration', () => {
    const wrapper = mountDrawer({ pipeline: failed(), stepId: 3 });

    expect(wrapper.get('h2').text()).toBe('unit');
    expect(wrapper.text()).toContain('test (GO=1.22)');
    expect(fact(wrapper, 'status').text()).toBe('failure');
    expect(fact(wrapper, 'exit_code').text()).toBe('2');
    expect(fact(wrapper, 'start').text()).toBe('+00:10');
    expect(fact(wrapper, 'duration').text()).toBe('01:28');
  });

  it('counts a running step up by the second and gives it no exit code yet', async () => {
    const wrapper = mountDrawer({ pipeline: pipelineWith({ state: 'running', started: 1010 }), stepId: 3 });
    expect(fact(wrapper, 'duration').text()).toBe('00:20');
    expect(fact(wrapper, 'exit_code').exists()).toBe(false);

    await vi.advanceTimersByTimeAsync(2000);

    expect(fact(wrapper, 'duration').text()).toBe('00:22');
  });

  it('shows only the status of a step that has not started', () => {
    const wrapper = mountDrawer({ pipeline: failed(), stepId: 4 });

    expect(fact(wrapper, 'status').text()).toBe('pending');
    expect(wrapper.findAll('[data-fact]')).toHaveLength(1);
  });

  it('hands the pipeline and the step to the upstream log and passes its step changes on', async () => {
    const pipeline = failed();
    const wrapper = mountDrawer({ pipeline, stepId: 3 });
    await flushPromises();

    const log = wrapper.getComponent(PipelineLog);
    expect(log.props('pipeline')).toEqual(pipeline);
    expect(log.props('stepId')).toBe(3);
    expect(getLogs).toHaveBeenCalledWith(7, 42, 3);

    (log.vm as unknown as { $emit: (event: 'update:stepId', id: number | null) => void }).$emit('update:stepId', null);
    expect(wrapper.emitted('update:stepId')).toEqual([[null]]);
  });

  it('shows the step YAML with the anchor it inherits', () => {
    const wrapper = mountDrawer({ pipeline: failed(), stepId: 3, yaml: yamlIndex });

    expect(wrapper.get('[data-yaml="step"]').text()).toContain('commands: go test ./...');
    expect(wrapper.get('[data-yaml="anchor"]').text()).toContain('image: golang:1.22');
  });

  it('leaves the YAML out when the config does not define the step', () => {
    expect(mountDrawer({ pipeline: failed(), stepId: 2, yaml: yamlIndex }).find('[data-yaml]').exists()).toBe(false);
    expect(mountDrawer({ pipeline: failed(), stepId: 3 }).find('[data-yaml]').exists()).toBe(false);
  });

  it('lays the last runs out oldest first with the failure count', () => {
    const wrapper = mountDrawer({ pipeline: failed(), stepId: 3, stats: history(['failure', 'success', 'error'], 2) });

    expect(wrapper.findAll('[data-state]').map((run) => run.attributes('data-state'))).toEqual([
      'error',
      'success',
      'failure',
    ]);
    expect(wrapper.text()).toContain('failed in 2 of the last 3 runs');
  });

  it('leaves the run strip out without history for the step', () => {
    expect(mountDrawer({ pipeline: failed(), stepId: 3 }).find('ol').exists()).toBe(false);
    expect(
      mountDrawer({ pipeline: failed(), stepId: 2, stats: history(['success'], 0) })
        .find('ol')
        .exists(),
    ).toBe(false);
  });

  it('closes on Escape and on the close button', async () => {
    const wrapper = mountDrawer({ pipeline: failed(), stepId: 3 });

    wrapper.get('aside').element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await wrapper.get('button[aria-label="Close"]').trigger('click');

    expect(wrapper.emitted('close')).toHaveLength(2);
  });

  it('takes the focus when it opens and when it shows another step', async () => {
    const wrapper = mountDrawer({ pipeline: failed(), stepId: 3 });
    expect(document.activeElement).toBe(wrapper.get('aside').element);

    (document.activeElement as HTMLElement).blur();
    await wrapper.setProps({ stepId: 2 });
    await nextTick();

    expect(document.activeElement).toBe(wrapper.get('aside').element);
  });

  it.each(['failure', 'error'] as const)('opens the log of a step in %s at its last line', async (state) => {
    getLogs.mockResolvedValue(logLines(30));
    mountDrawer({ pipeline: pipelineWith({ state, started: 1010, finished: 1098, exit_code: 1 }), stepId: 3 });
    await loadLog();

    expect(scrolledTo).toHaveBeenCalledTimes(1);
    expect(scrolledTo.mock.contexts[0]).toBe(document.getElementById('L30'));
  });

  it('leaves a failed step with an empty log as it is', async () => {
    const wrapper = mountDrawer({ pipeline: failed(), stepId: 3 });
    await loadLog();

    expect(wrapper.find('.g-drawer__log').text()).toContain('No logs');
    expect(scrolledTo).not.toHaveBeenCalled();
  });

  it('scrolls to the end once, then leaves the log to the reader', async () => {
    getLogs.mockResolvedValue(logLines(30));
    const wrapper = mountDrawer({ pipeline: failed(), stepId: 3 });
    await loadLog();

    wrapper.get('.g-drawer__log').element.append(document.createElement('span'));
    await flushPromises();

    expect(scrolledTo).toHaveBeenCalledTimes(1);
  });

  it('does not carry the scroll of a failed step over to the next one', async () => {
    getLogs.mockReturnValueOnce(new Promise(() => {})).mockResolvedValue(logLines(30));
    const wrapper = mountDrawer({ pipeline: failed(), stepId: 3 });
    await flushPromises();
    await wrapper.setProps({ stepId: 2 });
    await loadLog();

    expect(getLogs).toHaveBeenLastCalledWith(7, 42, 2);
    expect(scrolledTo).not.toHaveBeenCalled();
  });

  it('opens the log of a passing step at the top', async () => {
    getLogs.mockResolvedValue(logLines(30));
    mountDrawer({ pipeline: failed(), stepId: 2 });
    await loadLog();

    expect(scrolledTo).not.toHaveBeenCalled();
  });

  it('leaves a link to a log line to the upstream log', async () => {
    route.hash = '#L5';
    getLogs.mockResolvedValue(logLines(30));
    mountDrawer({ pipeline: failed(), stepId: 3 });
    await loadLog();

    expect(scrolledTo.mock.contexts).not.toContain(document.getElementById('L30'));
  });

  it('renders nothing for a step that is not in the pipeline', () => {
    expect(mountDrawer({ pipeline: failed(), stepId: 99 }).find('aside').exists()).toBe(false);
  });
});
