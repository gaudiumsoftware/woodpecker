<template>
  <div ref="rootEl" class="g-page">
    <PipelineSummary :pipeline="pipeline" :eta="eta" :reused="reused" />

    <SpecialStates v-if="special" :pipeline="pipeline" />

    <template v-if="special !== 'error'">
      <div class="g-page__insights">
        <CriticalPathBar :path="path" />
        <DiagnosisCard :pipeline="pipeline" :stats="stats" />
      </div>

      <section v-if="workflowGraph.nodes.length > 0" class="g-page__card" :aria-labelledby="headingId">
        <div class="g-page__card-head">
          <h2 :id="headingId" class="g-page__card-title">{{ $t('gaudium.pipeline.tab_workflows') }}</h2>
          <div class="g-page__seg" role="group" :aria-label="$t('gaudium.pipeline.view.label')">
            <button
              v-for="option in viewOptions"
              :key="option.view"
              type="button"
              class="g-page__seg-button"
              :aria-pressed="view === option.view ? 'true' : 'false'"
              :data-view="option.view"
              @click="setView(option.view)"
            >
              {{ option.label }}
            </button>
          </div>
        </div>

        <ListView
          v-if="view === 'list'"
          :pipeline="pipeline"
          :history-of="historyOf"
          :selected="openStep?.step.pid"
          :reused="reused"
          @select="openDrawer"
        />

        <template v-else>
          <div class="g-page__workflows">
            <DependencyGraph :graph="workflowGraph" :selected="workflowName" @select="selectWorkflow" />
          </div>

          <div v-if="variant" ref="stepsEl" class="g-page__steps" :data-workflow="workflowKey(variant)">
            <div class="g-page__steps-head">
              <h3 class="g-page__steps-title">{{ variant.name }}</h3>
              <div v-if="variants.length > 1" class="g-page__seg" role="group" :aria-label="variant.name">
                <button
                  v-for="item in variants"
                  :key="workflowKey(item)"
                  type="button"
                  class="g-page__seg-button"
                  :aria-pressed="workflowKey(item) === workflowKey(variant) ? 'true' : 'false'"
                  :data-variant="workflowKey(item)"
                  :title="
                    item.reusedFrom !== undefined
                      ? $t('gaudium.pipeline.reused', { number: item.reusedFrom })
                      : undefined
                  "
                  @click="variantKey = workflowKey(item)"
                >
                  {{ axis(item) }}
                  <span v-if="item.reusedFrom !== undefined" class="g-page__seg-note">{{
                    $t('gaudium.pipeline.reused_short', { number: item.reusedFrom })
                  }}</span>
                </button>
              </div>
            </div>
            <p v-if="variant.reusedFrom !== undefined" class="g-page__steps-reused" data-workflow-reused>
              {{ $t('gaudium.pipeline.reused', { number: variant.reusedFrom }) }}
              <router-link
                class="g-page__steps-link"
                :to="{ name: 'repo-pipeline', params: { pipelineId: `${variant.reusedFrom}`, stepId: '' } }"
              >
                {{ $t('gaudium.pipeline.reused_open', { number: variant.reusedFrom }) }}
              </router-link>
            </p>
            <p v-if="variant.error" class="g-page__steps-reason" data-workflow-reason>{{ variant.error }}</p>

            <DependencyGraph
              v-if="view === 'graph'"
              :graph="stepGraph!"
              :history-of="variantHistory"
              :selected="openStepOfVariant?.name"
              @select="(node) => selectStep(node.pid)"
            />
            <TimelineView
              v-else
              :pipeline="timelinePipeline"
              :workflow="variant"
              :history-of="variantHistory"
              :selected="openStepOfVariant?.pid"
              @select="selectStep"
            />
          </div>
        </template>
      </section>
    </template>

    <template v-if="openStep">
      <div class="g-page__scrim" aria-hidden="true" @click="closeDrawer" />
      <div class="g-page__drawer">
        <StepDrawer
          :pipeline="pipeline"
          :step-id="openStep.step.pid"
          :stats="stats"
          :yaml="yaml"
          @close="closeDrawer"
          @update:step-id="(id) => (id === null ? closeDrawer() : openDrawer(id))"
        />
      </div>
    </template>
  </div>
</template>

<script lang="ts" setup>
import { useIntervalFn, useMediaQuery } from '@vueuse/core';
import { computed, nextTick, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';

import { requiredInject } from '~/compositions/useInjectProvide';
import useReusedWorkflows from '~/compositions/useReusedWorkflows';
import { useWPTitle } from '~/compositions/useWPTitle';
import type { Pipeline, PipelineWorkflow } from '~/lib/api/types';

import CriticalPathBar from '../components/CriticalPathBar.vue';
import DependencyGraph from '../components/DependencyGraph.vue';
import DiagnosisCard from '../components/DiagnosisCard.vue';
import ListView from '../components/ListView.vue';
import PipelineSummary from '../components/PipelineSummary.vue';
import SpecialStates from '../components/SpecialStates.vue';
import StepDrawer from '../components/StepDrawer.vue';
import TimelineView from '../components/TimelineView.vue';
import { usePipelineHistory } from '../composables/usePipelineHistory';
import { criticalPath } from '../lib/critical-path';
import { estimateFinish } from '../lib/estimate';
import { buildStepGraph, buildWorkflowGraph } from '../lib/graph';
import type { GraphNode, GStep, GWorkflow } from '../lib/model';
import { historyKey, workflowKey } from '../lib/model';
import { specialState } from '../lib/special-state';
import { indexStepBlocks } from '../lib/yaml-block';
import type { PipelineView } from '../prefs';
import { useGaudiumPrefs } from '../prefs';

// The route passes every param as a prop; only the step matters here.
const { stepId = undefined } = defineProps<{
  repoId?: string;
  pipelineId?: string;
  stepId?: string | null;
}>();

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const pipeline = requiredInject('pipeline');
const configs = requiredInject('pipeline-configs');
const repo = requiredInject('repo');
const prefs = useGaudiumPrefs();
const headingId = useId();

useWPTitle(
  computed(() => [
    t('repo.pipeline.tasks'),
    t('repo.pipeline.pipeline', { pipelineId: pipeline.value.number }),
    repo.value.full_name,
  ]),
);

const { stats } = usePipelineHistory(
  computed(() => repo.value.id),
  computed(() => pipeline.value),
);
const yaml = computed(() => indexStepBlocks(configs.value ?? []));
const special = computed(() => specialState(pipeline.value));
const path = computed(() => criticalPath(pipeline.value, { stats: stats.value, yaml: yaml.value }));

// The estimate moves with the pipeline and, between events, every 15 s.
const now = ref(Math.floor(Date.now() / 1000));
useIntervalFn(() => (now.value = Math.floor(Date.now() / 1000)), 15000);
const eta = computed(() =>
  stats.value
    ? estimateFinish(pipeline.value, stats.value, Math.max(now.value, pipeline.value.updated), yaml.value)
    : undefined,
);

const workflows = computed(() => [...(pipeline.value.workflows ?? [])].sort((a, b) => a.pid - b.pid));

// A partial restart takes the workflows that passed from the pipelines before it. They join the
// graph, the list and the summary; the critical path, the estimate and the drawer stay with the
// workflows that ran here.
const reused = useReusedWorkflows(
  computed(() => repo.value.id),
  computed(() => pipeline.value),
);
const candidates = computed<GWorkflow[]>(() => [
  ...workflows.value,
  ...reused.value.map(({ workflow, pipelineNumber }) => ({ ...workflow, reusedFrom: pipelineNumber })),
]);

function historyOf(node: GraphNode) {
  const step = node.ref as GStep;
  const workflow = workflows.value.find((w) => w.pid === step.ppid);
  return workflow && stats.value?.get(historyKey(workflow, step));
}

// The workflow that opens: the first that failed, else one that is running, else the first.
function pick<W extends PipelineWorkflow>(list: W[]): W | undefined {
  return (
    list.find((w) => w.state === 'failure' || w.state === 'error') ??
    list.find((w) => w.state === 'running' || w.state === 'started') ??
    list[0]
  );
}

const chosenName = ref<string>();
// Variants are told apart by workflowKey: a reused one can have the pid of one that ran here.
const variantKey = ref<string>();
const workflowGraph = computed(() => buildWorkflowGraph(pipeline.value, reused.value));
const workflowName = computed(() =>
  chosenName.value && candidates.value.some((w) => w.name === chosenName.value)
    ? chosenName.value
    : (pick(workflows.value) ?? pick(candidates.value))?.name,
);
// The variants that ran come first, so a mixed matrix opens on one of them.
const variants = computed(() => candidates.value.filter((w) => w.name === workflowName.value));
const variant = computed(() => variants.value.find((w) => workflowKey(w) === variantKey.value) ?? pick(variants.value));
const stepGraph = computed(() => (variant.value ? buildStepGraph(variant.value, yaml.value) : undefined));

function variantHistory(node: GraphNode) {
  return variant.value && stats.value?.get(historyKey(variant.value, node.ref as GStep));
}

// A reused workflow has its times in the pipeline it ran in, so its timeline spans only itself.
const timelinePipeline = computed<Pipeline>(() => {
  const shown = variant.value;
  if (shown?.reusedFrom === undefined) return pipeline.value;
  const started = shown.started ?? 0;
  return { ...pipeline.value, created: started, started, finished: shown.finished ?? 0, workflows: [shown] };
});

// A step of a reused workflow opens in the pipeline it ran in; the drawer only holds steps of this one.
async function selectStep(pid: number) {
  const from = variant.value?.reusedFrom;
  if (from === undefined) {
    await openDrawer(pid);
    return;
  }
  await router.push({ name: 'repo-pipeline', params: { pipelineId: `${from}`, stepId: `${pid}` } });
}

function selectWorkflow(node: GraphNode) {
  chosenName.value = node.id;
}

function axis(workflow: PipelineWorkflow): string {
  return Object.entries(workflow.environ ?? {})
    .map(([name, value]) => `${name}=${value}`)
    .join(' ');
}

// Views: the saved choice, except that a narrow screen opens in the list until the user picks one.
const narrow = useMediaQuery('(max-width: 719px)');
const picked = ref(false);
const view = computed<PipelineView>(() => (narrow.value && !picked.value ? 'list' : prefs.pipelineView.value));
const viewOptions = computed<{ view: PipelineView; label: string }[]>(() => [
  { view: 'graph', label: t('gaudium.pipeline.view.graph') },
  { view: 'timeline', label: t('gaudium.pipeline.view.timeline') },
  { view: 'list', label: t('gaudium.pipeline.view.list') },
]);

function setView(next: PipelineView) {
  picked.value = true;
  prefs.pipelineView.value = next;
}

// The drawer follows the route's stepId, the same pid the upstream page uses. A workflow pid
// opens its first step, as upstream does.
const openStep = computed(() => {
  const id = Number.parseInt(stepId ?? '', 10);
  if (Number.isNaN(id)) return undefined;
  for (const workflow of workflows.value) {
    const step = workflow.pid === id ? workflow.children?.[0] : workflow.children?.find((child) => child.pid === id);
    if (step) return { workflow, step };
  }
  return undefined;
});

// The open step, when it belongs to the variant on screen.
const openStepOfVariant = computed(() =>
  openStep.value && variant.value?.reusedFrom === undefined && openStep.value.workflow.pid === variant.value?.pid
    ? openStep.value.step
    : undefined,
);

watch(
  () => [stepId, pipeline.value.workflows] as const,
  async ([id, loaded]) => {
    if (id && loaded && !openStep.value) await router.replace({ params: { ...route.params, stepId: '' } });
  },
  { immediate: true },
);

// A step opened from a link shows its own workflow.
watch(
  openStep,
  (open) => {
    if (!open) return;
    chosenName.value = open.workflow.name;
    variantKey.value = workflowKey(open.workflow);
  },
  { immediate: true },
);

const rootEl = ref<HTMLElement>();
const stepsEl = ref<HTMLElement>();

async function openDrawer(pid: number) {
  await router.replace({ params: { ...route.params, stepId: `${pid}` } });
}

// The step's own block: its row in the list or the timeline, or its block in the graph.
function blockOf(step: { pid: number; name: string }): HTMLElement | undefined {
  const inRow = rootEl.value?.querySelector<HTMLElement>(`[data-step="${step.pid}"] .g-block`);
  if (inRow) return inRow;
  return [...(stepsEl.value?.querySelectorAll<HTMLElement>('.g-block') ?? [])].find(
    (block) => block.dataset.node === step.name,
  );
}

// Closing hands the focus back to the step's block, whether a click or a link opened it.
async function closeDrawer() {
  const closing = openStep.value?.step;
  await router.replace({ params: { ...route.params, stepId: '' } });
  await nextTick();
  if (closing) blockOf(closing)?.focus();
}
</script>

<style scoped>
.g-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.g-page__insights {
  display: grid;
  grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr);
  gap: 16px;
}

.g-page__insights:empty {
  display: none;
}

@media (max-width: 960px) {
  .g-page__insights {
    grid-template-columns: minmax(0, 1fr);
  }
}

.g-page__card {
  min-width: 0;
  border: 1px solid var(--g-border);
  border-radius: var(--g-radius-lg);
  background: var(--g-surface);
  box-shadow: var(--g-shadow-sm);
}

.g-page__card-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 14px 18px;
  border-bottom: 1px solid var(--g-border);
}

.g-page__card-title {
  margin: 0;
  color: var(--g-text);
  font-size: 15px;
  font-weight: 600;
}

.g-page__seg {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 2px;
  padding: 3px;
  border: 1px solid var(--g-border);
  border-radius: var(--g-radius);
  background: var(--g-surface-2);
}

.g-page__seg-button {
  padding: 4px 10px;
  border-radius: var(--g-radius-sm);
  color: var(--g-text-2);
  font-size: 13px;
  font-weight: 500;
}

.g-page__seg-button:hover {
  color: var(--g-text);
}

.g-page__seg-button[aria-pressed='true'] {
  background: var(--g-surface);
  box-shadow: var(--g-shadow-sm);
  color: var(--g-text);
}

.g-page__seg-button:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: 1px;
}

.g-page__workflows {
  padding: 16px 18px;
  border-bottom: 1px solid var(--g-border);
  background: var(--g-bg);
}

.g-page__steps {
  padding: 16px 18px;
}

.g-page__steps-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}

.g-page__steps-title {
  margin: 0;
  color: var(--g-text);
  font-size: 14px;
  font-weight: 600;
}
.g-page__steps-reason {
  margin: -4px 0 12px;
  color: var(--g-text-2);
  font-size: 13px;
}

.g-page__seg-note {
  margin-left: 4px;
  font-weight: 400;
}

.g-page__steps-reused {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 8px;
  margin: -4px 0 12px;
  padding: 8px 12px;
  border: 1px dashed var(--g-border-2);
  border-radius: var(--g-radius-sm);
  background: var(--g-surface-2);
  color: var(--g-text-2);
  font-size: 13px;
}

.g-page__steps-link {
  color: var(--g-text);
  font-weight: 500;
  text-decoration: underline;
}

.g-page__steps-link:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: 2px;
}

.g-page__scrim {
  position: fixed;
  z-index: 40;
  inset: 0;
  background: var(--g-overlay);
}

.g-page__drawer {
  position: fixed;
  z-index: 41;
  top: 0;
  right: 0;
  bottom: 0;
  width: min(720px, 100vw);
}

@media (prefers-reduced-motion: no-preference) {
  .g-page__drawer {
    animation: g-slide-in 0.22s var(--g-ease);
  }
}

@keyframes g-slide-in {
  from {
    transform: translateX(24px);
    opacity: 0;
  }
}
</style>
