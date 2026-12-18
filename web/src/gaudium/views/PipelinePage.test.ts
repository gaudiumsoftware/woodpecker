import { enableAutoUnmount, flushPromises, mount, RouterLinkStub } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, reactive, ref, shallowRef } from 'vue';
import { createI18n } from 'vue-i18n';

import upstreamEn from '~/assets/locales/en.json';
import type { Pipeline, Repo, RepoPermissions } from '~/lib/api/types';

import SpecialStates from '../components/SpecialStates.vue';
import StepDrawer from '../components/StepDrawer.vue';
import { blockedPipeline, errorPipeline, failedPipeline, finishedPipeline, runningPipeline } from '../lib/fixtures';
import { buildStats } from '../lib/history-stats';
import type { HistoryStats } from '../lib/model';
import gaudiumEn from '../locales/en.json';
import { useGaudiumPrefs } from '../prefs';
import PipelinePage from './PipelinePage.vue';

const route = reactive({ name: 'repo-pipeline', params: { repoId: '7', pipelineId: '41', stepId: '' } });
const replace = vi.fn(async (location: { params: typeof route.params }) => {
  route.params = location.params;
});
const stats = shallowRef<HistoryStats>();

vi.mock('vue-router', () => ({ useRoute: () => route, useRouter: () => ({ replace }) }));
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

  it('gives the reason a selected workflow was skipped, when the API sends one', async () => {
    const value = failedPipeline();
    value.workflows!.find((w) => w.name === 'integration')!.error = 'depends on a failed workflow';
    const wrapper = mountPage(value);
    expect(wrapper.find('[data-workflow-reason]').exists()).toBe(false);

    await workflowBlock(wrapper, 'integration').trigger('click');

    expect(wrapper.get('[data-workflow-reason]').text()).toBe('depends on a failed workflow');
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
});
