<template>
  <section v-if="stats && rows.length > 0" class="g-diagnosis" :aria-labelledby="titleId">
    <h3 :id="titleId" class="g-diagnosis__title">{{ $t('gaudium.pipeline.diagnosis.title') }}</h3>
    <ul class="g-diagnosis__rows">
      <li v-for="row in rows" :key="row.pid" class="g-diagnosis__row" :data-step="row.pid">
        <RouterLink replace class="g-diagnosis__link" :to="{ name: 'repo-pipeline', params: { stepId: `${row.pid}` } }">
          {{ row.name }}
        </RouterLink>
        <span v-if="row.runs > 0" class="g-diagnosis__count">
          {{ $t('gaudium.pipeline.diagnosis.count', { failures: row.failures, runs: row.runs }) }}
        </span>
        <span class="g-diagnosis__tag" :class="`g-diagnosis__tag--${row.kind ?? 'none'}`">{{ row.tag }}</span>
      </li>
    </ul>
  </section>
</template>

<script lang="ts" setup>
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';

import type { Pipeline, PipelineStatus } from '~/lib/api/types';

import { classifyFailure } from '../lib/history-stats';
import type { HistoryStats } from '../lib/model';
import { historyKey } from '../lib/model';

const { pipeline, stats = undefined } = defineProps<{
  pipeline: Pipeline;
  stats?: HistoryStats;
}>();

const FAILED: PipelineStatus[] = ['failure', 'error'];

const { t } = useI18n();
const titleId = useId();

const rows = computed(() => {
  if (!stats) return [];
  return (pipeline.workflows ?? [])
    .flatMap((workflow) =>
      (workflow.children ?? [])
        .filter((step) => FAILED.includes(step.state))
        .map((step) => {
          const key = historyKey(workflow, step);
          const entry = stats.get(key);
          const kind = classifyFailure(stats, key);
          const axis = Object.entries(workflow.environ ?? {})
            .map(([name, value]) => `${name}=${value}`)
            .join(' ');
          return {
            pid: step.pid,
            name: `${workflow.name}${axis ? ` (${axis})` : ''} / ${step.name}`,
            failures: entry?.failures ?? 0,
            runs: entry?.runs ?? 0,
            kind,
            tag:
              kind === 'unstable'
                ? t('gaudium.pipeline.diagnosis.unstable')
                : kind === 'regression'
                  ? t('gaudium.pipeline.diagnosis.regression')
                  : t('gaudium.pipeline.diagnosis.no_history'),
          };
        }),
    )
    .sort((a, b) => a.pid - b.pid);
});
</script>

<style scoped>
.g-diagnosis {
  padding: 12px 16px;
  border: 1px solid var(--g-bad-line);
  border-radius: var(--g-radius);
  background: var(--g-bad-soft);
}

.g-diagnosis__title {
  margin: 0 0 8px;
  color: var(--g-bad-text);
  font-size: 13px;
  font-weight: 600;
}

.g-diagnosis__rows {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.g-diagnosis__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}

.g-diagnosis__link {
  color: var(--g-text);
  font-weight: 500;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.g-diagnosis__link:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: 2px;
}

.g-diagnosis__count {
  color: var(--g-text-2);
}

.g-diagnosis__tag {
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
}

.g-diagnosis__tag--unstable {
  background: var(--g-warn-soft);
  color: var(--g-warn-text);
  box-shadow: inset 0 0 0 1px var(--g-warn-line);
}

.g-diagnosis__tag--regression {
  background: var(--g-surface);
  color: var(--g-bad-text);
  box-shadow: inset 0 0 0 1px var(--g-bad-line);
}

.g-diagnosis__tag--none {
  background: var(--g-surface);
  color: var(--g-text-2);
  box-shadow: inset 0 0 0 1px var(--g-border);
}
</style>
