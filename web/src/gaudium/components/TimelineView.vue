<template>
  <div class="g-timeline" style="overflow-x: auto">
    <div class="g-timeline__scale" aria-hidden="true">
      <span>{{ durationAsNumber(0) }}</span>
      <span>{{ durationAsNumber((end - origin) * 1000) }}</span>
    </div>
    <ol class="g-timeline__rows">
      <li v-for="row in rows" :key="row.node.pid" class="g-timeline__row" :data-step="row.node.pid">
        <div class="g-timeline__label">
          <StatusBlock
            :node="row.node"
            :history="historyOf?.(row.node)"
            :selected="selected === row.node.pid"
            compact
            @select="emit('select', row.node.pid)"
          />
        </div>
        <div class="g-timeline__track">
          <span
            v-if="row.bar"
            class="g-timeline__bar"
            :class="`g-timeline__bar--${row.tone}`"
            :style="row.bar"
            @click="emit('select', row.node.pid)"
          />
        </div>
      </li>
    </ol>
  </div>
</template>

<script lang="ts" setup>
import { useIntervalFn } from '@vueuse/core';
import { computed, ref, watch } from 'vue';

import { pipelineStatusColors } from '~/components/repo/pipeline/pipeline-status';
import { useDate } from '~/compositions/useDate';
import type { Pipeline, PipelineWorkflow } from '~/lib/api/types';

import { stepNode } from '../lib/graph';
import type { GraphNode, GStep, StepHistory } from '../lib/model';
import { isStarted } from '../lib/model';
import StatusBlock from './StatusBlock.vue';

const {
  pipeline,
  workflow,
  historyOf = undefined,
  selected = undefined,
} = defineProps<{
  pipeline: Pipeline;
  workflow: PipelineWorkflow;
  historyOf?: (node: GraphNode) => StepHistory | undefined;
  selected?: number;
}>();

const emit = defineEmits<{
  select: [pid: number];
}>();

const { durationAsNumber } = useDate();

const isRunning = (step: { state: string; started?: number }) =>
  (step.state === 'running' || step.state === 'started') && isStarted(step);

const allSteps = computed(() => (pipeline.workflows ?? []).flatMap((w) => w.children ?? []));
const anyRunning = computed(() => allSteps.value.some(isRunning));

const now = ref(Date.now() / 1000);
const ticker = useIntervalFn(() => (now.value = Date.now() / 1000), 1000, { immediate: false });
watch(
  anyRunning,
  (running) => {
    now.value = Date.now() / 1000;
    if (running) ticker.resume();
    else ticker.pause();
  },
  { immediate: true },
);

const stepEnd = (step: { state: string; started?: number; finished?: number }) =>
  isRunning(step) ? Math.max(now.value, step.started ?? 0) : (step.finished ?? 0);

// One scale for the whole pipeline, so switching workflows keeps it.
const origin = computed(() => (pipeline.started > 0 ? pipeline.started : pipeline.created));
const end = computed(() =>
  Math.max(origin.value + 1, pipeline.finished, ...allSteps.value.filter(isStarted).map(stepEnd)),
);

const pct = (value: number) => `${(value * 100).toFixed(4)}%`;

const rows = computed(() =>
  [...(workflow.children ?? [])]
    .sort((a, b) => a.pid - b.pid)
    .map((step) => {
      const node = stepNode(step as GStep);
      const span = end.value - origin.value;
      const started = step.started ?? 0;
      const finish = stepEnd(step);
      const bar =
        isStarted(step) && finish >= started
          ? { left: pct((started - origin.value) / span), width: pct((finish - started) / span) }
          : undefined;
      return { node, bar, tone: pipelineStatusColors[step.state] };
    }),
);
</script>

<style scoped>
.g-timeline {
  max-width: 100%;
}

.g-timeline__scale {
  display: flex;
  justify-content: space-between;
  margin-left: 232px;
  color: var(--g-text-3);
  font-family: var(--font-mono);
  font-size: 11px;
}

.g-timeline__rows {
  min-width: 640px;
  margin: 4px 0 0;
  padding: 0;
  list-style: none;
}

.g-timeline__row {
  display: grid;
  grid-template-columns: 220px 1fr;
  gap: 12px;
  align-items: center;
  padding: 3px 0;
  border-bottom: 1px solid var(--g-grid);
}

.g-timeline__track {
  position: relative;
  height: 14px;
}

.g-timeline__bar {
  position: absolute;
  top: 2px;
  height: 10px;
  min-width: 2px;
  border-radius: 3px;
  cursor: pointer;
}

.g-timeline__bar--green {
  background: var(--g-ok);
}
.g-timeline__bar--red {
  background: var(--g-bad);
}
.g-timeline__bar--blue {
  background: var(--g-run);
}
.g-timeline__bar--orange {
  background: var(--g-warn);
}
.g-timeline__bar--gray {
  background: var(--g-idle);
}
</style>
