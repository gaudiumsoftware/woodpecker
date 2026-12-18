<template>
  <div
    class="g-block"
    :class="[
      `g-block--${tone}`,
      {
        'g-block--on': highlight === 'on',
        'g-block--dim': highlight === 'dim',
        'g-block--selected': selected,
        'g-block--compact': compact,
        'g-block--reused': reusedText !== undefined,
      },
    ]"
    role="button"
    tabindex="0"
    :aria-pressed="selected ? 'true' : 'false'"
    :aria-label="ariaLabel"
    :title="reason ?? reusedText"
    :data-node="node.id"
    @click="emit('select', node)"
    @keydown.enter.prevent="emit('select', node)"
    @keydown.space.prevent="emit('select', node)"
  >
    <PipelineStatusIcon class="g-block__icon" :status="node.status" :service="isService" />
    <span class="g-block__name">{{ node.label }}</span>
    <!-- A short count leaves the name room next to a long status; the full text is in the title. -->
    <span v-if="variants > 0" class="g-block__variants" :title="variantsText">{{
      $t('gaudium.pipeline.variants_short', { count: variants })
    }}</span>
    <span class="g-block__time">{{
      node.reusedFrom !== undefined ? $t('gaudium.pipeline.reused_short', { number: node.reusedFrom }) : timeText
    }}</span>
    <span
      v-if="share !== undefined"
      class="g-block__bar"
      role="progressbar"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuenow="Math.round(share * 100)"
    >
      <span class="g-block__fill" :style="{ width: `${share * 100}%` }" />
    </span>
  </div>
</template>

<script lang="ts" setup>
import { useIntervalFn } from '@vueuse/core';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import PipelineStatusIcon from '~/components/repo/pipeline/PipelineStatusIcon.vue';
import { pipelineStatusColors } from '~/components/repo/pipeline/pipeline-status';
import { useDate } from '~/compositions/useDate';
import { StepType } from '~/lib/api/types';

import { useStatusText } from '../composables/useStatusText';
import { progress } from '../lib/history-stats';
import type { GraphNode, GStep, StepHistory } from '../lib/model';
import { isStarted } from '../lib/model';

const {
  node,
  history = undefined,
  highlight = 'none',
  selected = false,
  compact = false,
} = defineProps<{
  node: GraphNode;
  history?: StepHistory;
  highlight?: 'on' | 'dim' | 'none';
  selected?: boolean;
  compact?: boolean;
}>();

const emit = defineEmits<{
  select: [node: GraphNode];
}>();

const { t } = useI18n();
const { durationAsNumber } = useDate();
const statusText = useStatusText();

const now = ref(Date.now());
const running = computed(() => (node.status === 'running' || node.status === 'started') && isStarted(node));
const ticker = useIntervalFn(() => (now.value = Date.now()), 1000, { immediate: false });
watch(
  running,
  (isRunning) => {
    now.value = Date.now();
    if (isRunning) ticker.resume();
    else ticker.pause();
  },
  { immediate: true },
);

const tone = computed(() => pipelineStatusColors[node.status]);
const isService = computed(() => (node.ref as GStep).type === StepType.Service);
const variants = computed(() => node.variants?.length ?? 0);
const variantsText = computed(() =>
  variants.value > 0 ? t('gaudium.pipeline.variants', { count: variants.value }) : undefined,
);

const duration = computed(() => {
  const started = node.started ?? 0;
  if (running.value) return durationAsNumber(Math.max(0, now.value - started * 1000));
  if (started > 0 && (node.finished ?? 0) >= started) return durationAsNumber(((node.finished ?? 0) - started) * 1000);
  return undefined;
});

const timeText = computed(() => duration.value ?? statusText(node.status));

// The error the API sends when it stops a node (failed or canceled): shown on hover and read with the label.
const reason = computed(() => (node.ref.error ? node.ref.error : undefined));

// A partial restart takes this node over from an earlier pipeline; its time belongs to that run.
const reusedText = computed(() =>
  node.reusedFrom !== undefined ? t('gaudium.pipeline.reused', { number: node.reusedFrom }) : undefined,
);

const share = computed(() =>
  progress({ state: node.status, started: node.started }, history, Math.floor(now.value / 1000)),
);

const ariaLabel = computed(() =>
  [node.label, variantsText.value, statusText(node.status), reusedText.value ?? duration.value, reason.value]
    .filter((part) => part !== undefined)
    .join(', '),
);
</script>

<style scoped>
.g-block {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 100%;
  padding: 0 10px;
  overflow: hidden;
  border: 1px solid var(--g-border);
  border-left-width: 3px;
  border-radius: var(--g-radius-sm);
  background: var(--g-surface);
  color: var(--g-text);
  font-size: 13px;
  cursor: pointer;
  box-shadow: var(--g-shadow-sm);
  transition:
    opacity 150ms var(--g-ease),
    border-color 150ms var(--g-ease),
    box-shadow 150ms var(--g-ease);
}

.g-block:hover {
  background: var(--g-hover);
}

.g-block:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: 2px;
}

.g-block--green {
  border-left-color: var(--g-ok);
}
.g-block--red {
  border-left-color: var(--g-bad);
}
.g-block--blue {
  border-left-color: var(--g-run);
}
.g-block--orange {
  border-left-color: var(--g-warn);
}
.g-block--gray {
  border-left-color: var(--g-idle);
}

.g-block--on {
  border-color: var(--g-accent-line);
  box-shadow: var(--g-shadow);
}

.g-block--dim {
  opacity: 0.35;
}

.g-block--selected {
  border-color: var(--g-accent);
  background: var(--g-accent-soft);
}

.g-block--reused {
  border-style: dashed;
  background: var(--g-surface-2);
}

.g-block--compact {
  height: 28px;
  font-size: 12px;
  box-shadow: none;
}

.g-block__icon {
  flex: none;
  width: 18px;
  height: 18px;
}

.g-block__icon :deep(svg) {
  width: 18px;
  height: 18px;
}

.g-block__name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.g-block__variants {
  flex: none;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--g-surface-2);
  color: var(--g-text-2);
  font-size: 11px;
}

.g-block__time {
  flex: none;
  color: var(--g-text-2);
  font-family: var(--font-mono);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.g-block__bar {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  height: 3px;
  background: var(--g-run-track);
}

.g-block__fill {
  display: block;
  height: 100%;
  background: var(--g-run);
  transition: width 900ms linear;
}

@media (prefers-reduced-motion: reduce) {
  .g-block,
  .g-block__fill {
    transition: none;
  }
}
</style>
