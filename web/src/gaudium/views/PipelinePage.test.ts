import { enableAutoUnmount, flushPromises, mount, RouterLinkStub } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, reactive, ref, shallowRef } from 'vue';
import { createI18n } from 'vue-i18n';

import upstreamEn from '~/assets/locales/en.json';
import type { Pipeline, Repo, RepoPermissions } from '~/lib/api/types';

import CriticalPathBar from '../components/CriticalPathBar.vue';
import DependencyGraph from '../components/DependencyGraph.vue';
import PipelineSummary from '../components/PipelineSummary.vue';
import SpecialStates from '../components/SpecialStates.vue';
import StepDrawer from '../components/StepDrawer.vue';
import {
  blockedPipeline,
  buildPipeline,
  errorPipeline,
  failedPipeline,
  finishedPartialRestartPipeline,
  finishedPipeline,
  partialRestartPipeline,
  runningPipeline,
} from '../lib/fixtures';
import { buildStats } from '../lib/history-stats';
import type { CriticalPath, HistoryStats, WorkflowGraph } from '../lib/model';
import gaudiumEn from '../locales/en.json';
import { useGaudiumPrefs } from '../prefs';
import PipelinePage from './PipelinePage.vue';

const route = reactive({ name: 'repo-pipeline', params: { repoId: '7', pipelineId: '41', stepId: '' } });
const replace = vi.fn(async (location: { params: typeof route.params }) => {
  route.params = location.params;
});
const push = vi.fn();
const stats = shallowRef<HistoryStats>();
// The pipelines before a partial restart, as the API gives them.
const getPipeline = vi.fn<(repoId: number, number: number) => Promise<Pipeline>>();

vi.mock('vue-router', () => ({ useRoute: () => route, useRouter: () => ({ replace, push }) }));
vi.mock('~/compositions/useApiClient', () => ({ default: () => ({ getPipeline }) }));
vi.mock('../composables/usePipelineHistory', () => ({
  usePipelineHistory: () => ({ stats, loading: ref(false) }),
}));
vi.mock('~/compositions/useWPTitle', () => ({ useWPTitle: vi.fn() }));

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en: { ...upstreamEn, ...gaudiumEn } } });
const prefs = useGaudiumPrefs();
// The pipeline of the page mounted last; each mount gets its own.
let pipeline = ref<Pipeline>(failedPipeline());

// The route hands the stepId param to the page as a prop.
const Host = defineComponent({ setup: () => () => h(PipelinePage, { stepId: route.params.stepId }) });

function mountPage(value: Pipeline = failedPipeline(), stepId = '') {
  pipeline = ref(value);
  route.params = { repoId: '7', pipelineId: `${value.number}`, stepId };
  return mount(Host, {
    attachTo: document.body,
    global: {
      plugins: [i18n],
      provide: {
        pipeline,
        'pipeline-configs': ref([]),
        repo: ref({ id: 7, full_name: 'acme/app' } as Repo),
        'repo-permissions': ref({ pull: true, push: true, admin: false } as RepoPermissions),
      },
      stubs: { RouterLink: RouterLinkStub, StepDrawer: true, SpecialStates: true },
    },
  });
}

type Wrapper = ReturnType<typeof mountPage>;
const stepsTitle = (wrapper: Wrapper) => wrapper.get('.g-page__steps-title').text();
const workflowBlock = (wrapper: Wrapper, name: string) => wrapper.get(`.g-page__workflows [data-node="${name}"]`);
const stepBlock = (wrapper: Wrapper, name: string) => wrapper.get(`.g-page__steps [data-node="${name}"]`);
const drawerStep = (wrapper: Wrapper) =>
  wrapper.findComponent(StepDrawer).exists() ? (wrapper.getComponent(StepDrawer).props('stepId') as number) : undefined;
function pid(value: Pipeline, workflow: string, step: string): number {
  const found = value.workflows?.find((w) => w.name === workflow)?.children?.find((c) => c.name === step);
  if (!found) throw new Error(`no step ${workflow}/${step}`);
  return found.pid;
}
const lastStepId = () => replace.mock.lastCall?.[0].params.stepId;
const closeFromDrawer = (wrapper: Wrapper) =>
  (wrapper.getComponent(StepDrawer).vm as unknown as { $emit: (event: 'close') => void }).$emit('close');

// A viewport of the given width, answering `max-width` and `min-width` queries.
function setWidth(width: number) {
  const fits = (query: string) =>
    [...query.matchAll(/\((max|min)-width:\s*(\d+)px\)/g)].every(([, side, px]) =>
      side === 'max' ? width <= Number(px) : width >= Number(px),
    );
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({
      matches: fits(query),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }),
  });
}

enableAutoUnmount(afterEach);

beforeEach(() => {
  replace.mockClear();
  push.mockClear();
  getPipeline.mockReset();
  getPipeline.mockImplementation(async (_repoId, number) => {
    if (number === 41) return failedPipeline();
    throw new Error(`no pipeline #${number}`);
  });
  stats.value = undefined;
  prefs.pipelineView.value = 'graph';
  setWidth(1280);
});

describe('pipelinePage', () => {
  it('opens the first failed workflow, else a running one, else the first, and switches on a click', async () => {
    expect(stepsTitle(mountPage(failedPipeline()))).toBe('unit');
    expect(stepsTitle(mountPage(runningPipeline()))).toBe('unit');
    const runningAndFailed = runningPipeline();
    runningAndFailed.workflows!.find((w) => w.name === 'typecheck')!.state = 'failure';
    expect(stepsTitle(mountPage(runningAndFailed))).toBe('typecheck');
    const wrapper = mountPage(finishedPipeline());
    expect(stepsTitle(wrapper)).toBe('lint');

    await workflowBlock(wrapper, 'build').trigger('click');

    expect(stepsTitle(wrapper)).toBe('build');
    expect(wrapper.findAll('.g-page__steps [data-node]').map((b) => b.attributes('data-node'))).toEqual([
      'clone',
      'install',
      'compile',
    ]);
  });

  it('gives the error the API sends for the selected workflow', async () => {
    const value = failedPipeline();
    value.workflows!.find((w) => w.name === 'unit')!.error = 'agent lost the connection';
    const wrapper = mountPage(value);
    expect(wrapper.get('[data-workflow-reason]').text()).toBe('agent lost the connection');

    await workflowBlock(wrapper, 'build').trigger('click');

    expect(wrapper.find('[data-workflow-reason]').exists()).toBe(false);
  });

  it('falls back to the default workflow when the next pipeline lacks the chosen one', async () => {
    const wrapper = mountPage(finishedPipeline());
    await workflowBlock(wrapper, 'build').trigger('click');

    const next = failedPipeline();
    next.workflows = next.workflows?.filter((w) => w.name !== 'build');
    pipeline.value = next;
    await flushPromises();

    expect(stepsTitle(wrapper)).toBe('unit');
  });

  it('shows the failed variant of a matrix first and switches variants', async () => {
    const value = failedPipeline();
    const wrapper = mountPage(value);
    await workflowBlock(wrapper, 'test').trigger('click');

    const pressed = () => wrapper.get('[data-variant][aria-pressed="true"]').text();
    expect(pressed()).toBe('SHARD=3');

    await wrapper.get(`[data-variant]:not([aria-pressed="true"])`).trigger('click');
    expect(pressed()).not.toBe('SHARD=3');
  });

  it('saves the chosen view and opens the next pipeline in it', async () => {
    const wrapper = mountPage();
    await wrapper.get('[data-view="timeline"]').trigger('click');

    expect(prefs.pipelineView.value).toBe('timeline');
    expect(wrapper.find('.g-timeline').exists()).toBe(true);
    expect(mountPage(finishedPipeline()).find('.g-timeline').exists()).toBe(true);
  });

  it('opens in the saved view at 720px and wider', () => {
    setWidth(720);

    expect(mountPage().find('.g-list').exists()).toBe(false);
  });

  it('opens in the list below 720px without saving it', async () => {
    setWidth(719);
    const wrapper = mountPage();

    expect(wrapper.find('.g-list').exists()).toBe(true);
    expect(prefs.pipelineView.value).toBe('graph');

    await wrapper.get('[data-view="graph"]').trigger('click');
    expect(wrapper.find('.g-list').exists()).toBe(false);
  });

  it('puts the step in the route when a block is clicked, and the route opens the drawer', async () => {
    const value = failedPipeline();
    const wrapper = mountPage(value);
    expect(drawerStep(wrapper)).toBeUndefined();

    await stepBlock(wrapper, 'install').trigger('click');
    await flushPromises();

    const install = pid(value, 'unit', 'install');
    expect(lastStepId()).toBe(`${install}`);
    expect(drawerStep(wrapper)).toBe(install);
  });

  it('opens the drawer and its workflow straight from a link, and drops a step id it does not know', async () => {
    const value = finishedPipeline();
    const compile = pid(value, 'build', 'compile');
    const wrapper = mountPage(value, `${compile}`);
    expect(drawerStep(wrapper)).toBe(compile);
    expect(stepsTitle(wrapper)).toBe('build');

    const lint = value.workflows?.find((w) => w.name === 'lint');
    expect(drawerStep(mountPage(value, `${lint?.pid}`))).toBe(lint?.children?.[0]?.pid);

    mountPage(value, '999');
    await flushPromises();
    expect(lastStepId()).toBe('');
  });

  it('closes the drawer by dropping the step id and gives the focus back to the block that opened it', async () => {
    const wrapper = mountPage();
    const block = stepBlock(wrapper, 'install');
    (block.element as HTMLElement).focus();
    await block.trigger('click');
    await flushPromises();
    (document.activeElement as HTMLElement).blur();

    closeFromDrawer(wrapper);
    await flushPromises();

    expect(route.params.stepId).toBe('');
    expect(drawerStep(wrapper)).toBeUndefined();
    expect(document.activeElement).toBe(stepBlock(wrapper, 'install').element);
  });

  it('gives the focus to the step block when the drawer came from a link', async () => {
    const value = failedPipeline();
    const wrapper = mountPage(value, `${pid(value, 'unit', 'unit')}`);

    closeFromDrawer(wrapper);
    await flushPromises();

    expect(document.activeElement).toBe(stepBlock(wrapper, 'unit').element);
  });

  it('updates a block from a new pipeline object without moving any block', async () => {
    const wrapper = mountPage(runningPipeline());
    const positions = () => wrapper.findAll('.g-graph__node').map((node) => node.attributes('style'));
    const before = positions();
    expect(stepBlock(wrapper, 'unit').classes()).toContain('g-block--blue');

    const next = runningPipeline();
    const unit = next.workflows!.find((w) => w.name === 'unit')!;
    unit.children = (unit.children ?? []).map((s) =>
      s.name === 'unit' ? { ...s, state: 'success', finished: 1230 } : s,
    );
    pipeline.value = next;
    await flushPromises();

    expect(stepBlock(wrapper, 'unit').classes()).toContain('g-block--green');
    expect(positions()).toEqual(before);
  });

  it('shows the approval card above the workflows, and the errors alone when nothing ran', () => {
    const blocked = mountPage({ ...finishedPipeline(), status: 'blocked' });
    expect(blocked.findComponent(SpecialStates).exists()).toBe(true);
    expect(blocked.find('.g-page__card').exists()).toBe(true);
    expect(mountPage(blockedPipeline()).find('.g-page__card').exists()).toBe(false);

    const error = mountPage(errorPipeline());
    expect(error.findComponent(SpecialStates).exists()).toBe(true);
    expect(error.find('.g-page__card').exists()).toBe(false);
    expect(error.find('.g-page__insights').exists()).toBe(false);

    expect(mountPage(finishedPipeline()).findComponent(SpecialStates).exists()).toBe(false);
  });

  it('leaves progress, estimate and diagnosis out until there is history', async () => {
    const running = mountPage(runningPipeline());
    expect(running.find('[role="progressbar"]').exists()).toBe(false);
    expect(running.get('[data-metric="eta"]').text()).toContain('No estimate');
    expect(mountPage(failedPipeline()).find('.g-diagnosis').exists()).toBe(false);

    stats.value = buildStats([finishedPipeline()]);
    await flushPromises();

    expect(running.find('[role="progressbar"]').exists()).toBe(true);
    expect(running.get('[data-metric="eta"]').text()).not.toContain('No estimate');
    expect(mountPage(failedPipeline()).find('.g-diagnosis').exists()).toBe(true);
  });

  describe('with a partial restart', () => {
    // #43 reran unit, test SHARD=3 and integration; the rest passed in #41.
    async function mountRestart() {
      const wrapper = mountPage(partialRestartPipeline());
      await flushPromises();
      return wrapper;
    }
    const workflowGraph = (wrapper: Wrapper) => wrapper.getComponent(DependencyGraph).props('graph') as WorkflowGraph;

    it('shows the reused workflows as blocks passed in #41, linked to what depends on them', async () => {
      const wrapper = await mountRestart();

      expect(getPipeline).toHaveBeenCalledWith(7, 41);
      const build = workflowBlock(wrapper, 'build');
      expect(build.classes()).toContain('g-block--reused');
      expect(build.text()).toContain('in #41');
      expect(workflowBlock(wrapper, 'unit').classes()).not.toContain('g-block--reused');
      const edges = workflowGraph(wrapper).edges.map((edge) => `${edge.from}->${edge.to}`);
      expect(edges).toEqual(expect.arrayContaining(['build->unit', 'build->test', 'unit->integration']));
    });

    // After "restart failed" the router opens #43 and the page can stay mounted.
    it('shows the reused workflows of the restart it switches to', async () => {
      const wrapper = mountPage(failedPipeline());
      await flushPromises();
      expect(wrapper.findAll('.g-block--reused')).toHaveLength(0);

      pipeline.value = partialRestartPipeline();
      await flushPromises();

      expect(getPipeline).toHaveBeenCalledWith(7, 41);
      expect(workflowBlock(wrapper, 'build').classes()).toContain('g-block--reused');
      expect(workflowBlock(wrapper, 'build').text()).toContain('in #41');
    });

    it('opens a reused workflow with a link to #41, and a step click opens that step in #41', async () => {
      const wrapper = await mountRestart();
      await workflowBlock(wrapper, 'build').trigger('click');

      expect(stepsTitle(wrapper)).toBe('build');
      const notice = wrapper.get('[data-workflow-reused]');
      expect(notice.text()).toContain('Passed in #41, not run again');
      expect(notice.getComponent(RouterLinkStub).props('to')).toEqual({
        name: 'repo-pipeline',
        params: { pipelineId: '41', stepId: '' },
      });
      expect(wrapper.findAll('.g-page__steps [data-node]').map((b) => b.attributes('data-node'))).toEqual([
        'clone',
        'install',
        'compile',
      ]);

      replace.mockClear();
      await stepBlock(wrapper, 'install').trigger('click');

      expect(push).toHaveBeenCalledWith({
        name: 'repo-pipeline',
        params: { pipelineId: '41', stepId: `${pid(failedPipeline(), 'build', 'install')}` },
      });
      expect(replace).not.toHaveBeenCalled();
      expect(drawerStep(wrapper)).toBeUndefined();
    });

    it('opens a reused step in #41 from the timeline too', async () => {
      prefs.pipelineView.value = 'timeline';
      const wrapper = await mountRestart();
      await workflowBlock(wrapper, 'build').trigger('click');
      const install = pid(failedPipeline(), 'build', 'install');

      await wrapper.get(`.g-page__steps [data-step="${install}"] .g-block`).trigger('click');

      expect(push).toHaveBeenCalledWith({ name: 'repo-pipeline', params: { pipelineId: '41', stepId: `${install}` } });
      expect(replace).not.toHaveBeenCalled();
    });

    it('does not select a reused step that shares its pid with the open one', async () => {
      const restart = partialRestartPipeline();
      const clone = pid(restart, 'unit', 'clone');
      expect(pid(failedPipeline(), 'lint', 'clone')).toBe(clone);
      const wrapper = mountPage(restart, `${clone}`);
      await flushPromises();
      expect(drawerStep(wrapper)).toBe(clone);
      expect(stepBlock(wrapper, 'clone').attributes('aria-pressed')).toBe('true');

      await workflowBlock(wrapper, 'lint').trigger('click');

      expect(stepsTitle(wrapper)).toBe('lint');
      expect(stepBlock(wrapper, 'clone').attributes('aria-pressed')).toBe('false');
    });

    it('opens the variant that ran in a mixed matrix and marks the reused ones', async () => {
      const wrapper = await mountRestart();
      await workflowBlock(wrapper, 'test').trigger('click');
      const own = pid(partialRestartPipeline(), 'test', 'run') - 1;
      const variants = wrapper.findAll('[data-variant]');

      expect(variants.length).toBeGreaterThan(1);
      expect(wrapper.get(`[data-variant="${own}"]`).attributes('aria-pressed')).toBe('true');
      expect(wrapper.get(`[data-variant="${own}"]`).text()).toBe('SHARD=3');
      const reused = variants.filter((v) => v.attributes('data-variant') !== `${own}`);
      for (const variant of reused) {
        expect(variant.text()).toContain('in #41');
        expect(variant.attributes('aria-pressed')).toBe('false');
      }
      expect(wrapper.find('[data-workflow-reused]').exists()).toBe(false);

      await reused[0].trigger('click');

      expect(reused[0].attributes('aria-pressed')).toBe('true');
      expect(wrapper.get(`[data-variant="${own}"]`).attributes('aria-pressed')).toBe('false');
      expect(wrapper.find('[data-workflow-reused]').exists()).toBe(true);
    });

    it('tells a reused variant from the one that ran when they share a pid', async () => {
      const restart = partialRestartPipeline();
      const shard1 = failedPipeline().workflows!.find((w) => w.name === 'test' && w.environ?.SHARD === '1')!;
      const own = restart.workflows!.find((w) => w.name === 'test')!;
      own.pid = shard1.pid;
      for (const step of own.children!) step.ppid = shard1.pid;
      const wrapper = mountPage(restart);
      await flushPromises();
      await workflowBlock(wrapper, 'test').trigger('click');
      const ran = wrapper.get(`[data-variant="${shard1.pid}"]`);
      const passed = wrapper.get(`[data-variant="41:${shard1.pid}"]`);

      expect(ran.attributes('aria-pressed')).toBe('true');
      expect(passed.attributes('aria-pressed')).toBe('false');

      await passed.trigger('click');

      expect(passed.attributes('aria-pressed')).toBe('true');
      expect(ran.attributes('aria-pressed')).toBe('false');
      expect(wrapper.get('[data-workflow-reused]').text()).toContain('#41');
    });

    it('draws the timeline of a reused workflow over its own run in #41', async () => {
      prefs.pipelineView.value = 'timeline';
      const wrapper = await mountRestart();
      await workflowBlock(wrapper, 'build').trigger('click');
      const clone = pid(failedPipeline(), 'build', 'clone');

      // build ran from 1010 to 1100 in #41.
      expect(wrapper.get('.g-page__steps .g-timeline__scale').text()).toContain('01:30');
      expect(wrapper.get(`.g-page__steps [data-step="${clone}"] .g-timeline__bar`).attributes('style')).toMatch(
        /left: 0(\.0+)?%/,
      );
    });

    it('lists and counts the reused workflows', async () => {
      prefs.pipelineView.value = 'list';
      const wrapper = await mountRestart();

      expect(wrapper.find('[data-reused="41"]').exists()).toBe(true);
      // 10 workflows passed in #41 and were not rerun: lint, build, audit, docs, typecheck, package
      // and the test shards 1, 2, 4 and 5. Each matrix variant counts as one.
      expect(wrapper.get('[data-metric="reused"] dd').text()).toBe('10');
      expect(wrapper.getComponent(PipelineSummary).props('reused')).toHaveLength(10);

      // The other metrics count only what ran in #43, as the summary of #43 alone does.
      const alone = mount(PipelineSummary, {
        props: { pipeline: partialRestartPipeline() },
        global: { plugins: [i18n], stubs: { RouterLink: RouterLinkStub } },
      });
      for (const key of ['workflows', 'steps', 'failures']) {
        expect(wrapper.get(`[data-metric="${key}"] dd`).text()).toBe(alone.get(`[data-metric="${key}"] dd`).text());
      }
      expect(alone.get('[data-metric="workflows"] dd').text()).toBe('3');
    });

    // Mounts the same pipeline twice: once with #41 loaded, once with #41 gone.
    async function withAndWithoutReused(value: Pipeline) {
      const withReused = mountPage(value);
      await flushPromises();
      getPipeline.mockRejectedValue(new Error('gone'));
      const errorLog = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const without = mountPage(structuredClone(value));
      await flushPromises();
      errorLog.mockRestore();
      expect(withReused.findAll('.g-block--reused').length).toBeGreaterThan(0);
      expect(without.findAll('.g-block--reused')).toHaveLength(0);
      return { withReused, without };
    }

    it('keeps the estimate of the workflows that ran', async () => {
      vi.useFakeTimers({ now: 2060 * 1000, toFake: ['Date'] });
      try {
        stats.value = buildStats([finishedPipeline()]);
        const { withReused, without } = await withAndWithoutReused(partialRestartPipeline());

        expect(withReused.getComponent(PipelineSummary).props('eta')).toBeDefined();
        expect(withReused.getComponent(PipelineSummary).props('eta')).toBe(
          without.getComponent(PipelineSummary).props('eta'),
        );
      } finally {
        vi.useRealTimers();
      }
    });

    it('keeps the critical path of the workflows that ran once the restart finished', async () => {
      stats.value = buildStats([finishedPipeline()]);
      // Pids restart at 1 in every pipeline, and the path stops at a pid it has seen. Moving the
      // pids of #41 away from those of #43 keeps a path that wrongly walks into #41 from stopping.
      getPipeline.mockImplementation(async () => {
        const earlier = failedPipeline();
        for (const workflow of earlier.workflows!) {
          workflow.pid += 100;
          for (const step of workflow.children!) {
            step.pid += 100;
            step.ppid += 100;
          }
        }
        return earlier;
      });
      const { withReused, without } = await withAndWithoutReused(finishedPartialRestartPipeline());
      const path = withReused.getComponent(CriticalPathBar).props('path') as CriticalPath | undefined;

      expect(path).toBeDefined();
      expect(path).toEqual(without.getComponent(CriticalPathBar).props('path'));
      const steps = path!.segments
        .filter((segment) => segment.kind === 'step')
        .map((segment) => `${segment.workflow}/${segment.label}`);
      // build passed in #41 and is not on this pipeline's path.
      expect(steps).toEqual(['unit/clone', 'unit/unit', 'integration/clone']);
    });

    // #44 reran only integration, which failed again in #43; the rest passed in #43 or in #41.
    function secondRestart() {
      const p43 = finishedPartialRestartPipeline();
      p43.workflows!.find((w) => w.name === 'integration')!.state = 'failure';
      const p44 = buildPipeline(
        {
          number: 44,
          parent: 43,
          partial_restart: true,
          status: 'success',
          created: 2300,
          started: 2310,
          finished: 2400,
        },
        [
          {
            name: 'integration',
            depends_on: ['unit', 'test'],
            started: 2310,
            finished: 2400,
            steps: [{ name: 'clone', started: 2310, finished: 2400 }],
          },
        ],
      );
      return { p43: { ...p43, status: 'failure' as const }, p44 };
    }

    it('shows a chain of partial restarts, each workflow marked with the pipeline it passed in', async () => {
      const { p43, p44 } = secondRestart();
      getPipeline.mockImplementation(async (_repoId, number) => {
        if (number === 43) return p43;
        if (number === 41) return failedPipeline();
        throw new Error(`no pipeline #${number}`);
      });
      const wrapper = mountPage(p44);
      await flushPromises();

      expect(getPipeline.mock.calls).toEqual([
        [7, 43],
        [7, 41],
      ]);
      expect(workflowBlock(wrapper, 'unit').text()).toContain('in #43');
      expect(workflowBlock(wrapper, 'build').text()).toContain('in #41');
      expect(workflowBlock(wrapper, 'integration').classes()).not.toContain('g-block--reused');

      // Each reused workflow opens its steps in the pipeline it passed in.
      for (const [name, from, original] of [
        ['build', 41, failedPipeline()],
        ['unit', 43, p43],
      ] as const) {
        await workflowBlock(wrapper, name).trigger('click');
        const notice = wrapper.get('[data-workflow-reused]');
        expect(notice.text()).toContain(`Passed in #${from}, not run again`);
        expect(notice.getComponent(RouterLinkStub).props('to')).toEqual({
          name: 'repo-pipeline',
          params: { pipelineId: `${from}`, stepId: '' },
        });

        push.mockClear();
        await stepBlock(wrapper, 'clone').trigger('click');
        expect(push).toHaveBeenCalledWith({
          name: 'repo-pipeline',
          params: { pipelineId: `${from}`, stepId: `${pid(original, name, 'clone')}` },
        });
      }
    });

    it('keeps what #43 reused when #41 further up cannot be loaded', async () => {
      const { p43, p44 } = secondRestart();
      getPipeline.mockImplementation(async (_repoId, number) => {
        if (number === 43) return p43;
        throw new Error(`no pipeline #${number}`);
      });
      const errorLog = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const wrapper = mountPage(p44);
      await flushPromises();
      errorLog.mockRestore();

      expect(workflowGraph(wrapper).nodes.map((node) => node.id)).toEqual(['integration', 'unit', 'test']);
      expect(workflowBlock(wrapper, 'unit').text()).toContain('in #43');
    });

    it('opens with the workflows it has when #41 cannot be loaded', async () => {
      getPipeline.mockRejectedValue(new Error('gone'));
      const errorLog = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const wrapper = await mountRestart();
      errorLog.mockRestore();

      expect(workflowGraph(wrapper).nodes.map((node) => node.id)).toEqual(['unit', 'test', 'integration']);
      expect(wrapper.findAll('.g-block--reused')).toHaveLength(0);
      expect(stepsTitle(wrapper)).toBe('unit');
    });
  });
});
