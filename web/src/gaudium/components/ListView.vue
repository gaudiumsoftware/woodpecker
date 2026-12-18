<template>
  <div class="g-list" :aria-label="$t('gaudium.pipeline.list')" role="group">
    <section v-for="workflow in workflows" :key="workflow.pid" class="g-list__workflow" :data-workflow="workflow.pid">
      <header class="g-list__header">
        <PipelineStatusIcon class="g-list__icon" :status="workflow.state" />
        <span class="g-list__name">{{ workflow.name }}</span>
        <span v-if="workflow.axis" class="g-list__axis">{{ workflow.axis }}</span>
        <span class="g-list__time">{{ workflow.time }}</span>
      </header>
      <ul class="g-list__steps">
        <li v-for="step in workflow.steps" :key="step.pid" :data-step="step.pid">
          <StatusBlock
            :node="step"
            :history="historyOf?.(step)"
            :selected="selected === step.pid"
            compact
            @select="emit('select', step.pid)"
          />
        </li>
      </ul>
    </section>

    <section
      v-for="group in reusedGroups"
      :key="`reused-${group.number}`"
      class="g-list__workflow g-list__workflow--reused"
      :data-reused="group.number"
    >
      <h3 class="g-list__header g-list__group">
        <router-link
          class="g-list__group-link"
          :to="{ name: 'repo-pipeline', params: { pipelineId: `${group.number}`, stepId: '' } }"
        >
          {{ $t('gaudium.pipeline.reused', { number: group.number }) }}
        </router-link>
      </h3>
      <ul class="g-list__steps">
        <li v-for="row in group.rows" :key="row.pid" :data-reused-workflow="row.pid">
          <router-link class="g-list__reused" :to="row.to">
            <PipelineStatusIcon class="g-list__icon" :status="row.state" />
            <span class="g-list__name">{{ row.name }}</span>
            <span v-if="row.axis" class="g-list__axis">{{ row.axis }}</span>
            <span class="g-list__time">{{ row.time }}</span>
          </router-link>
        </li>
      </ul>
    </section>
  </div>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import type { RouteLocationRaw } from 'vue-router';

import PipelineStatusIcon from '~/components/repo/pipeline/PipelineStatusIcon.vue';
import { useDate } from '~/compositions/useDate';
import type { Pipeline, PipelineWorkflow } from '~/lib/api/types';
import type { ReusedWorkflow } from '~/lib/pipeline';

import { useStatusText } from '../composables/useStatusText';
import { buildWorkflowGraph, stepNode } from '../lib/graph';
import type { GraphNode, GStep, StepHistory } from '../lib/model';
import StatusBlock from './StatusBlock.vue';

const {
  pipeline,
  historyOf = undefined,
  selected = undefined,
  reused = [],
} = defineProps<{
  pipeline: Pipeline;
  historyOf?: (node: GraphNode) => StepHistory | undefined;
  selected?: number;
  // Workflows a partial restart took from the pipelines before it.
  reused?: ReusedWorkflow[];
}>();

const emit = defineEmits<{
  select: [pid: number];
}>();

const { durationAsNumber } = useDate();
const statusText = useStatusText();

function time(workflow: PipelineWorkflow): string {
  const started = workflow.started ?? 0;
  const finished = workflow.finished ?? 0;
  return started > 0 && finished >= started
    ? durationAsNumber((finished - started) * 1000)
    : statusText(workflow.state);
}

function header(workflow: PipelineWorkflow) {
  return {
    pid: workflow.pid,
    name: workflow.name,
    state: workflow.state,
    axis: Object.entries(workflow.environ ?? {})
      .map(([key, value]) => `${key}=${value}`)
      .join(' '),
    time: time(workflow),
  };
}

function sortedSteps(workflow: PipelineWorkflow) {
  return [...(workflow.children ?? [])].sort((a, b) => a.pid - b.pid);
}

// Workflows in pid order, the variants of a matrix next to each other.
const workflows = computed(() =>
  buildWorkflowGraph(pipeline).nodes.flatMap((node) =>
    (node.variants ?? [node.ref as PipelineWorkflow]).map((workflow) => ({
      ...header(workflow),
      steps: sortedSteps(workflow).map((step) => stepNode(step as GStep)),
    })),
  ),
);

// One group per pipeline the reused workflows passed in, each row opening the
// workflow's first step in that pipeline.
const reusedGroups = computed(() => {
  const groups = new Map<number, (ReturnType<typeof header> & { to: RouteLocationRaw })[]>();
  for (const { workflow, pipelineNumber } of reused) {
    const firstStep = sortedSteps(workflow)[0];
    const rows = groups.get(pipelineNumber) ?? [];
    rows.push({
      ...header(workflow),
      to: {
        name: 'repo-pipeline',
        params: { pipelineId: `${pipelineNumber}`, stepId: firstStep ? `${firstStep.pid}` : '' },
      },
    });
    groups.set(pipelineNumber, rows);
  }
  return [...groups].map(([number, rows]) => ({ number, rows }));
});
</script>

<style scoped>
.g-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.g-list__workflow {
  border: 1px solid var(--g-border);
  border-radius: var(--g-radius);
  background: var(--g-surface);
}

.g-list__header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--g-border);
  font-size: 13px;
  font-weight: 600;
}

.g-list__icon :deep(svg) {
  width: 18px;
  height: 18px;
}

.g-list__name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.g-list__axis {
  color: var(--g-text-2);
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 400;
}

.g-list__time {
  color: var(--g-text-2);
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 400;
}

.g-list__workflow--reused {
  border-style: dashed;
  background: var(--g-surface-2);
}

.g-list__group {
  margin: 0;
}

.g-list__group-link {
  color: var(--g-text);
}

.g-list__group-link:hover {
  text-decoration: underline;
}

.g-list__reused {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 8px;
  border-radius: var(--g-radius-sm);
  color: var(--g-text);
  font-size: 13px;
}

.g-list__reused:hover {
  background: var(--g-surface);
}

.g-list__group-link:focus-visible,
.g-list__reused:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: 2px;
}

.g-list__steps {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 0;
  padding: 8px;
  list-style: none;
}
</style>
