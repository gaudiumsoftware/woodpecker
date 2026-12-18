<template>
  <section v-if="path" class="g-critical" :aria-labelledby="titleId">
    <h3 :id="titleId" class="g-critical__title">
      {{ $t('gaudium.pipeline.critical.title') }}
      <span class="g-critical__total">{{ durationAsNumber((path.end - path.start) * 1000) }}</span>
    </h3>
    <div class="g-critical__bar" aria-hidden="true">
      <span
        v-for="item in items"
        :key="item.key"
        class="g-critical__segment"
        :class="`g-critical__segment--${item.kind}`"
        :style="{ width: `${item.share * 100}%` }"
        :title="`${item.label} · ${item.duration}`"
      >
        <span v-if="item.share >= MIN_LABEL_SHARE" class="g-critical__label">{{ item.label }} {{ item.duration }}</span>
      </span>
    </div>
    <ol class="g-critical__legend">
      <li v-for="item in items" :key="item.key" class="g-critical__item">
        <span class="g-critical__swatch" :class="`g-critical__segment--${item.kind}`" aria-hidden="true" />
        <RouterLink
          v-if="item.pid !== undefined"
          replace
          class="g-critical__name g-critical__link"
          :to="{ name: 'repo-pipeline', params: { stepId: `${item.pid}` } }"
        >
          {{ item.label }}
        </RouterLink>
        <span v-else class="g-critical__name">{{ item.label }}</span>
        <span class="g-critical__duration">{{ item.duration }}</span>
        <span v-if="item.ratio !== undefined" class="g-critical__slow">
          {{ $t('gaudium.pipeline.critical.slow', { ratio: item.ratio }) }}
        </span>
      </li>
    </ol>
  </section>
</template>

<script lang="ts" setup>
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';

import { useDate } from '~/compositions/useDate';

import type { CriticalPath } from '../lib/model';

const { path = undefined } = defineProps<{
  path?: CriticalPath;
}>();

// Below this share of the bar a segment keeps its label in the legend only.
const MIN_LABEL_SHARE = 0.08;

const { t, locale } = useI18n();
const { durationAsNumber } = useDate();
const titleId = useId();

const items = computed(() => {
  if (!path) return [];
  const total = Math.max(1, path.end - path.start);
  const ratio = new Intl.NumberFormat(locale.value, { maximumFractionDigits: 1, minimumFractionDigits: 1 });
  return path.segments.map((segment, index) => {
    const label =
      segment.kind === 'queue'
        ? t('gaudium.pipeline.critical.queue')
        : segment.kind === 'wait'
          ? t('gaudium.pipeline.critical.wait')
          : `${segment.workflow ?? ''} / ${segment.label}`;
    return {
      key: `${index}-${segment.kind}-${segment.pid ?? ''}`,
      kind: segment.kind,
      label,
      pid: segment.pid,
      share: (segment.end - segment.start) / total,
      duration: durationAsNumber((segment.end - segment.start) * 1000),
      ratio: segment.ratio !== undefined ? ratio.format(segment.ratio) : undefined,
    };
  });
});
</script>

<style scoped>
.g-critical {
  padding: 12px 16px;
  border: 1px solid var(--g-border);
  border-radius: var(--g-radius);
  background: var(--g-surface);
}

.g-critical__title {
  display: flex;
  gap: 8px;
  align-items: baseline;
  margin: 0 0 8px;
  font-size: 13px;
  font-weight: 600;
}

.g-critical__total {
  color: var(--g-text-2);
  font-family: var(--font-mono);
  font-weight: 400;
}

.g-critical__bar {
  display: flex;
  height: 24px;
  overflow: hidden;
  border-radius: var(--g-radius-sm);
  background: var(--g-surface-2);
}

.g-critical__segment {
  display: flex;
  align-items: center;
  min-width: 1px;
  overflow: hidden;
  border-right: 1px solid var(--g-surface);
}

.g-critical__segment--queue {
  background: var(--g-queue);
}

.g-critical__segment--wait {
  background: repeating-linear-gradient(
    45deg,
    var(--g-grid),
    var(--g-grid) 4px,
    var(--g-surface-2) 4px,
    var(--g-surface-2) 8px
  );
}

.g-critical__segment--step {
  background: var(--g-accent-soft);
  box-shadow: inset 0 -3px 0 var(--g-accent);
}

.g-critical__label {
  padding: 0 6px;
  overflow: hidden;
  color: var(--g-text);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.g-critical__legend {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 4px 16px;
  margin: 10px 0 0;
  padding: 0;
  list-style: none;
  font-size: 12px;
}

.g-critical__item {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.g-critical__swatch {
  flex: none;
  width: 10px;
  height: 10px;
  border-radius: 2px;
}

.g-critical__name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--g-text);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.g-critical__link:hover {
  text-decoration: underline;
}

.g-critical__duration {
  color: var(--g-text-2);
  font-family: var(--font-mono);
}

.g-critical__slow {
  padding: 0 6px;
  border-radius: 999px;
  background: var(--g-warn-soft);
  color: var(--g-warn-text);
  font-weight: 600;
}
</style>
