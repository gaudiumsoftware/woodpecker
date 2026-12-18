<template>
  <div class="g-insights">
    <section v-if="insights" class="g-insights__metrics" :aria-label="$t('gaudium.repo.insights.label')">
      <GMetric
        v-for="metric in metrics"
        :key="metric.key"
        :data-metric="metric.key"
        :label="metric.label"
        :value="metric.value"
        :support="metric.support"
        class="g-insights__metric"
      />
    </section>
    <div class="g-insights__body" :class="{ 'g-insights__body--aside': insights }">
      <div class="g-insights__main">
        <slot />
      </div>
      <GCard
        v-if="insights"
        :title="$t('gaudium.repo.insights.failing.title')"
        :description="$t('gaudium.repo.insights.failing.description')"
        class="g-insights__failing"
      >
        <ul v-if="failing.length > 0" class="g-insights__steps">
          <li
            v-for="step in failing"
            :key="step.name"
            class="g-insights__step"
            :title="$t('gaudium.repo.insights.failing.ratio', { failures: step.failures, runs: step.runs })"
          >
            <span class="g-insights__step-name">{{ step.name }}</span>
            <span class="g-insights__bar" aria-hidden="true">
              <i :style="{ width: `${(step.failures / Math.max(step.runs, 1)) * 100}%` }" />
            </span>
            <span class="g-insights__count">{{ `${step.failures}/${step.runs}` }}</span>
          </li>
        </ul>
        <p v-else class="g-insights__empty">{{ $t('gaudium.repo.insights.failing.empty') }}</p>
      </GCard>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import { formatDuration } from '../../lib/duration';
import type { RepoInsights } from '../../lib/gaudium-api';
import GCard from '../../ui/GCard.vue';
import GMetric from '../../ui/GMetric.vue';

// The health of a repository on the Pipelines tab: four metrics over the last 50 pipelines and
// the steps that failed the most over the last 20 finished ones, beside the list in the slot.
// Without `insights` (loading, or the endpoint failed) only the list shows.
const props = defineProps<{
  insights: RepoInsights | null;
}>();

const { t } = useI18n();

const WINDOW = 50;

const metrics = computed(() => {
  const data = props.insights;
  if (!data) return [];
  const ran = data.sample > 0;
  return [
    {
      key: 'success',
      label: t('gaudium.repo.insights.success', { count: ran ? data.sample : WINDOW }),
      value: data.success_rate === null ? null : `${Math.round(data.success_rate * 100)}%`,
      support: data.success_rate === null ? undefined : t('gaudium.repo.insights.failed', { count: data.failed_count }),
    },
    {
      key: 'median',
      label: t('gaudium.repo.insights.median'),
      value: formatDuration(data.median_success_duration),
      support:
        data.median_success_duration === null
          ? undefined
          : t('gaudium.repo.insights.median_of', { count: data.sample_success }),
    },
    {
      key: 'unstable',
      label: t('gaudium.repo.insights.unstable'),
      value: data.unstable_step?.name ?? null,
      support: data.unstable_step
        ? t('gaudium.repo.insights.unstable_support', {
            failures: data.unstable_step.failures,
            runs: data.unstable_step.runs,
          })
        : ran
          ? t('gaudium.repo.insights.no_failures')
          : undefined,
    },
    {
      key: 'queue',
      label: t('gaudium.repo.insights.queue'),
      value: formatDuration(data.median_queue_wait),
      support: data.median_queue_wait === null ? undefined : t('gaudium.repo.insights.queue_support'),
    },
  ];
});

const failing = computed(() => props.insights?.failing_steps.filter((step) => step.failures > 0) ?? []);
</script>

<style scoped>
.g-insights__metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  margin-bottom: 16px;
  overflow: hidden;
  border: 1px solid var(--g-border);
  border-radius: var(--g-radius-lg);
  background: var(--g-surface);
  box-shadow: var(--g-shadow-sm);
}

.g-insights__metric {
  border-right: 1px solid var(--g-border);
}

.g-insights__metric:last-child {
  border-right: 0;
}

.g-insights__body--aside {
  display: grid;
  grid-template-columns: minmax(0, 2.2fr) minmax(0, 1fr);
  align-items: start;
  gap: 16px;
}

.g-insights__main {
  min-width: 0;
}

.g-insights__steps {
  margin: 0;
  padding: 0;
  list-style: none;
}

.g-insights__step {
  display: grid;
  grid-template-columns: minmax(0, 110px) minmax(0, 1fr) 54px;
  align-items: center;
  gap: 12px;
  height: 34px;
  font-size: 13px;
}

.g-insights__step-name {
  overflow: hidden;
  font-family: var(--font-mono), monospace;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.g-insights__bar {
  height: 8px;
  overflow: hidden;
  border-radius: 4px;
  background: var(--g-surface-2);
}

.g-insights__bar i {
  display: block;
  height: 100%;
  border-radius: 4px;
  background: var(--g-bad);
}

.g-insights__count {
  color: var(--g-bad-text);
  font-family: var(--font-mono), monospace;
  text-align: right;
}

.g-insights__empty {
  margin: 0;
  color: var(--g-text-2);
  font-size: 13px;
}

@media (max-width: 1100px) {
  .g-insights__metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .g-insights__metric:nth-child(2n) {
    border-right: 0;
  }

  .g-insights__metric:nth-child(-n + 2) {
    border-bottom: 1px solid var(--g-border);
  }

  .g-insights__body--aside {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
