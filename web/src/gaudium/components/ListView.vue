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
  </div>
</template>

<script lang="ts" setup>
import { computed } from 'vue';

import PipelineStatusIcon from '~/components/repo/pipeline/PipelineStatusIcon.vue';
import { useDate } from '~/compositions/useDate';
import type { Pipeline, PipelineWorkflow } from '~/lib/api/types';

import { useStatusText } from '../composables/useStatusText';
import { buildWorkflowGraph, stepNode } from '../lib/graph';
import type { GraphNode, GStep, StepHistory } from '../lib/model';
import StatusBlock from './StatusBlock.vue';

const {
  pipeline,
  historyOf = undefined,
  selected = undefined,
} = defineProps<{
  pipeline: Pipeline;
  historyOf?: (node: GraphNode) => StepHistory | undefined;
  selected?: number;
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

// Workflows in pid order, the variants of a matrix next to each other.
const workflows = computed(() =>
  buildWorkflowGraph(pipeline).nodes.flatMap((node) =>
    (node.variants ?? [node.ref as PipelineWorkflow]).map((workflow) => ({
      pid: workflow.pid,
      name: workflow.name,
      state: workflow.state,
      axis: Object.entries(workflow.environ ?? {})
        .map(([key, value]) => `${key}=${value}`)
        .join(' '),
      time: time(workflow),
      steps: [...(workflow.children ?? [])].sort((a, b) => a.pid - b.pid).map((step) => stepNode(step as GStep)),
    })),
  ),
);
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

.g-list__steps {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 0;
  padding: 8px;
  list-style: none;
}
</style>
