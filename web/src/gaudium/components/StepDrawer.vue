<template>
  <aside v-if="found" ref="root" class="g-drawer" tabindex="-1" :aria-labelledby="titleId" :data-step="found.step.pid">
    <header class="g-drawer__head">
      <PipelineStatusIcon :status="found.step.state" class="g-drawer__icon" />
      <div class="g-drawer__heading">
        <h2 :id="titleId" class="g-drawer__name">{{ found.step.name }}</h2>
        <p class="g-drawer__workflow">{{ workflowLabel }}</p>
      </div>
      <IconButton
        class="g-drawer__close"
        icon="close"
        :title="$t('gaudium.pipeline.drawer.close')"
        @click="emit('close')"
      />
    </header>

    <dl class="g-drawer__facts">
      <div class="g-drawer__fact" data-fact="status">
        <dt>{{ $t('gaudium.pipeline.drawer.status') }}</dt>
        <dd>{{ statusText(found.step.state) }}</dd>
      </div>
      <div v-if="finished" class="g-drawer__fact" data-fact="exit_code">
        <dt>{{ $t('gaudium.pipeline.drawer.exit_code') }}</dt>
        <dd>{{ found.step.exit_code }}</dd>
      </div>
      <div v-if="startOffset" class="g-drawer__fact" data-fact="start">
        <dt>{{ $t('gaudium.pipeline.drawer.start') }}</dt>
        <dd>{{ startOffset }}</dd>
      </div>
      <div v-if="duration" class="g-drawer__fact" data-fact="duration">
        <dt>{{ $t('gaudium.pipeline.summary.duration') }}</dt>
        <dd>{{ duration }}</dd>
      </div>
    </dl>

    <section v-if="history" class="g-drawer__history" :aria-labelledby="`${titleId}-history`">
      <h3 :id="`${titleId}-history`" class="g-drawer__label">{{ $t('gaudium.pipeline.drawer.history') }}</h3>
      <ol class="g-drawer__strip">
        <li
          v-for="(state, index) in oldestFirst"
          :key="index"
          class="g-drawer__run"
          :class="`g-drawer__run--${pipelineStatusColors[state]}`"
          :title="statusText(state)"
          :data-state="state"
        >
          <span class="sr-only">{{ statusText(state) }}</span>
        </li>
      </ol>
      <p v-if="history.runs > 0" class="g-drawer__count">
        {{ $t('gaudium.pipeline.diagnosis.count', { failures: history.failures, runs: history.runs }) }}
      </p>
    </section>

    <details v-if="yamlBlock" class="g-drawer__yaml">
      <summary class="g-drawer__label">{{ $t('gaudium.pipeline.drawer.yaml') }}</summary>
      <pre class="g-drawer__code" data-yaml="step"><code>{{ yamlBlock.text }}</code></pre>
      <template v-if="yamlBlock.anchor">
        <p class="g-drawer__label">{{ $t('gaudium.pipeline.drawer.anchor') }}</p>
        <pre class="g-drawer__code" data-yaml="anchor"><code>{{ yamlBlock.anchor }}</code></pre>
      </template>
    </details>

    <div ref="logEl" class="g-drawer__log">
      <PipelineLog :pipeline="pipeline" :step-id="stepId" @update:step-id="(id) => emit('update:stepId', id)" />
    </div>
  </aside>
</template>

<script lang="ts" setup>
import { onKeyStroke, useIntervalFn, useMutationObserver } from '@vueuse/core';
import { computed, nextTick, onMounted, ref, useId, watch } from 'vue';
import { useRoute } from 'vue-router';

import IconButton from '~/components/atomic/IconButton.vue';
import PipelineLog from '~/components/repo/pipeline/PipelineLog.vue';
import PipelineStatusIcon from '~/components/repo/pipeline/PipelineStatusIcon.vue';
import { pipelineStatusColors } from '~/components/repo/pipeline/pipeline-status';
import { useDate } from '~/compositions/useDate';
import type { Pipeline } from '~/lib/api/types';

import { useStatusText } from '../composables/useStatusText';
import type { HistoryStats, StepYamlIndex } from '../lib/model';
import { historyKey, isStarted } from '../lib/model';
import { stepBlock } from '../lib/yaml-block';

const {
  pipeline,
  stepId,
  stats = undefined,
  yaml = undefined,
} = defineProps<{
  pipeline: Pipeline;
  stepId: number;
  stats?: HistoryStats;
  yaml?: StepYamlIndex;
}>();

const emit = defineEmits<{
  close: [];
  'update:stepId': [stepId: number | null];
}>();

const titleId = useId();
const root = ref<HTMLElement>();
const { durationAsNumber } = useDate();
const statusText = useStatusText();

const found = computed(() => {
  for (const workflow of pipeline.workflows ?? []) {
    const step = (workflow.children ?? []).find((child) => child.pid === stepId);
    if (step) return { workflow, step };
  }
  return undefined;
});

const workflowLabel = computed(() => {
  if (!found.value) return '';
  const axis = Object.entries(found.value.workflow.environ ?? {})
    .map(([name, value]) => `${name}=${value}`)
    .join(' ');
  return axis ? `${found.value.workflow.name} (${axis})` : found.value.workflow.name;
});

const now = ref(Date.now());
const running = computed(
  () => !!found.value && ['running', 'started'].includes(found.value.step.state) && isStarted(found.value.step),
);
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

const finished = computed(() => (found.value?.step.finished ?? 0) > 0);

const startOffset = computed(() => {
  const started = found.value?.step.started ?? 0;
  if (started <= 0 || (pipeline.started ?? 0) <= 0) return undefined;
  return `+${durationAsNumber(Math.max(0, started - pipeline.started) * 1000)}`;
});

const duration = computed(() => {
  const started = found.value?.step.started ?? 0;
  if (started <= 0) return undefined;
  if (running.value) return durationAsNumber(Math.max(0, now.value - started * 1000));
  const end = found.value?.step.finished ?? 0;
  return end >= started ? durationAsNumber((end - started) * 1000) : undefined;
});

const history = computed(() => {
  if (!stats || !found.value) return undefined;
  return stats.get(historyKey(found.value.workflow, found.value.step));
});
// Stats keep the newest run first; the strip reads left to right, oldest to newest.
const oldestFirst = computed(() => [...(history.value?.states ?? [])].reverse());

const yamlBlock = computed(() =>
  yaml && found.value ? stepBlock(yaml, found.value.workflow.name, found.value.step.name) : undefined,
);

// The error of a failed step sits near the end of its log, so the drawer shows the end once the
// lines arrive. A URL that points at a line keeps the upstream behaviour: it scrolls to that line.
const route = useRoute();
const logEl = ref<HTMLElement>();
let toLogEnd = false;
watch(
  () => stepId,
  () => (toLogEnd = ['failure', 'error'].includes(found.value?.step.state ?? '')),
  { immediate: true },
);
useMutationObserver(
  logEl,
  () => {
    if (!toLogEnd) return;
    const lines = logEl.value?.querySelectorAll('a[id^="L"]') ?? [];
    if (lines.length === 0) return;
    toLogEnd = false;
    if (!route.hash) lines[lines.length - 1].scrollIntoView({ block: 'nearest' });
  },
  { childList: true, subtree: true },
);

onKeyStroke('Escape', () => emit('close'));

// Keyboard users land in the drawer when it opens or shows another step.
onMounted(() => root.value?.focus());
watch(
  () => stepId,
  async () => {
    await nextTick();
    root.value?.focus();
  },
);
</script>

<style scoped>
.g-drawer {
  display: flex;
  flex-direction: column;
  gap: 12px;
  height: 100%;
  min-height: 0;
  padding: 16px;
  border-left: 1px solid var(--g-border);
  background: var(--g-surface);
  box-shadow: var(--g-shadow-lg);
  overflow-y: auto;
}

.g-drawer:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: -2px;
}

.g-drawer__head {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.g-drawer__icon {
  flex-shrink: 0;
  margin-top: 2px;
}

.g-drawer__heading {
  flex: 1;
  min-width: 0;
}

.g-drawer__name {
  margin: 0;
  overflow: hidden;
  color: var(--g-text);
  font-size: 16px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.g-drawer__workflow {
  margin: 2px 0 0;
  color: var(--g-text-3);
  font-size: 12px;
}

.g-drawer__close {
  flex-shrink: 0;
}

.g-drawer__facts {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 20px;
  margin: 0;
}

.g-drawer__fact dt {
  color: var(--g-text-3);
  font-size: 11px;
  letter-spacing: 0.02em;
  text-transform: uppercase;
}

.g-drawer__fact dd {
  margin: 2px 0 0;
  color: var(--g-text);
  font-family: var(--font-mono);
  font-size: 13px;
}

.g-drawer__label {
  margin: 0 0 6px;
  color: var(--g-text-2);
  font-size: 12px;
  font-weight: 600;
}

.g-drawer__strip {
  display: flex;
  gap: 3px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.g-drawer__run {
  width: 10px;
  height: 18px;
  border-radius: var(--g-radius-sm);
  background: var(--g-idle);
}

.g-drawer__run--green {
  background: var(--g-ok);
}
.g-drawer__run--red {
  background: var(--g-bad);
}
.g-drawer__run--blue {
  background: var(--g-run);
}
.g-drawer__run--orange {
  background: var(--g-warn);
}

.g-drawer__count {
  margin: 6px 0 0;
  color: var(--g-text-2);
  font-size: 12px;
}

.g-drawer__yaml summary {
  cursor: pointer;
}

.g-drawer__code {
  margin: 0 0 8px;
  padding: 10px 12px;
  overflow-x: auto;
  border: 1px solid var(--g-border);
  border-radius: var(--g-radius-sm);
  background: var(--g-surface-2);
  color: var(--g-text);
  font-family: var(--font-mono);
  font-size: 12px;
  line-height: 1.5;
}

/* The upstream log positions itself absolutely inside its parent on wide screens. */
.g-drawer__log {
  position: relative;
  flex: 1;
  min-height: 320px;
}
</style>
