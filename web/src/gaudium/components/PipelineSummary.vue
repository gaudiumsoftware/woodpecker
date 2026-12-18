<template>
  <section class="g-summary" :aria-label="$t('gaudium.pipeline.summary.title')">
    <dl class="g-summary__metrics">
      <div v-for="metric in metrics" :key="metric.key" class="g-summary__metric" :data-metric="metric.key">
        <dt>{{ metric.label }}</dt>
        <dd :class="{ 'g-summary__bad': metric.key === 'failures' && failures > 0 }">{{ metric.value }}</dd>
      </div>
      <div v-if="running" class="g-summary__metric" data-metric="eta">
        <dt>{{ $t('gaudium.pipeline.summary.eta') }}</dt>
        <dd>{{ eta !== undefined ? clock(eta) : $t('gaudium.pipeline.summary.no_eta') }}</dd>
      </div>
    </dl>
    <RouterLink
      v-if="firstFailure"
      class="g-summary__failure"
      replace
      :to="{ name: 'repo-pipeline', params: { stepId: `${firstFailure.pid}` } }"
    >
      {{ $t('gaudium.pipeline.summary.first_failure', { step: firstFailure.name }) }}
    </RouterLink>
  </section>
</template>

<script lang="ts" setup>
import { useIntervalFn } from '@vueuse/core';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import { useDate } from '~/compositions/useDate';
import type { Pipeline, PipelineStatus } from '~/lib/api/types';
import type { ReusedWorkflow } from '~/lib/pipeline';

import { buildWorkflowGraph } from '../lib/graph';

const {
  pipeline,
  eta = undefined,
  reused = [],
} = defineProps<{
  pipeline: Pipeline;
  eta?: number;
  // Workflows a partial restart took from the pipelines before it; the other counts leave them out.
  reused?: ReusedWorkflow[];
}>();

const { t, locale } = useI18n();
const { prettyDuration } = useDate();

const FAILED: PipelineStatus[] = ['failure', 'error'];
const RUNNING: PipelineStatus[] = ['pending', 'running', 'started'];

const running = computed(() => RUNNING.includes(pipeline.status));

const now = ref(Date.now() / 1000);
const ticker = useIntervalFn(() => (now.value = Date.now() / 1000), 1000, { immediate: false });
watch(
  running,
  (isRunning) => {
    now.value = Date.now() / 1000;
    if (isRunning) ticker.resume();
    else ticker.pause();
  },
  { immediate: true },
);

const steps = computed(() => (pipeline.workflows ?? []).flatMap((w) => w.children ?? []).sort((a, b) => a.pid - b.pid));
const failures = computed(() => steps.value.filter((s) => FAILED.includes(s.state)).length);
const firstFailure = computed(() => steps.value.find((s) => FAILED.includes(s.state)));

const metrics = computed(() => {
  const started = pipeline.started > 0 ? pipeline.started : undefined;
  const end = pipeline.finished > 0 ? pipeline.finished : now.value;
  const dash = '–';
  return [
    {
      key: 'duration',
      label: t('gaudium.pipeline.summary.duration'),
      value: started !== undefined ? prettyDuration((end - started) * 1000) : dash,
    },
    {
      key: 'queue',
      label: t('gaudium.pipeline.summary.queue'),
      value: started !== undefined ? prettyDuration((started - pipeline.created) * 1000) : dash,
    },
    {
      key: 'workflows',
      label: t('gaudium.pipeline.summary.workflows'),
      value: `${buildWorkflowGraph(pipeline).nodes.length}`,
    },
    ...(reused.length > 0
      ? [{ key: 'reused', label: t('gaudium.pipeline.summary.reused'), value: `${reused.length}` }]
      : []),
    { key: 'steps', label: t('gaudium.pipeline.summary.steps'), value: `${steps.value.length}` },
    { key: 'failures', label: t('gaudium.pipeline.summary.failures'), value: `${failures.value}` },
  ];
});

const clock = (seconds: number) =>
  new Date(seconds * 1000).toLocaleTimeString(locale.value, { hour: '2-digit', minute: '2-digit' });
</script>

<style scoped>
.g-summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border: 1px solid var(--g-border);
  border-radius: var(--g-radius);
  background: var(--g-surface);
}

.g-summary__metrics {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
  margin: 0;
}

.g-summary__metric dt {
  color: var(--g-text-3);
  font-size: 12px;
}

.g-summary__metric dd {
  margin: 2px 0 0;
  color: var(--g-text);
  font-size: 15px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.g-summary__metric dd.g-summary__bad {
  color: var(--g-bad-text);
}

.g-summary__failure {
  color: var(--g-bad-text);
  font-size: 13px;
  font-weight: 500;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.g-summary__failure:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: 2px;
}
</style>
